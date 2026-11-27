// Talking to the server: simple HTTP calls, and the WebSocket connection that keeps a game in sync
// even on poor wifi.
//
// The server sends a complete snapshot of the game after every change, and every snapshot has a
// version number, so a lost or late message is harmless: the next snapshot makes everything right.
// This file adds the rest: reconnecting automatically, resending answers that may not have arrived,
// and working out how far this device's clock is from the server's.

export class ApiError extends Error {
  constructor(code, status, extra = {}) {
    super(code);
    this.code = code;
    this.status = status;
    this.retryAfter = extra.retryAfter;
  }
}

async function call(fetchFn, base, path, options = {}) {
  let response;
  try {
    response = await fetchFn(base + path, options);
  } catch {
    throw new ApiError("network", 0);
  }
  let body = {};
  try { body = await response.json(); } catch { /* not JSON */ }
  if (!response.ok) throw new ApiError(body.error || "server_error", response.status, body);
  return body;
}

export const checkRoom = (fetchFn, base, code) => call(fetchFn, base, `/api/rooms/${encodeURIComponent(code)}`);

export const createRoom = (fetchFn, base, hostKey, body) =>
  call(fetchFn, base, "/api/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Host-Key": hostKey },
    body: JSON.stringify(body),
  });

const FATAL = new Set(["locked", "full", "started", "name_required", "no_such_room"]);

export class Connection {
  /**
   * @param {object} o
   *   base, code            the server address and room code
   *   hello()               returns the message that identifies us (re-read on every reconnect)
   *   WebSocketCtor, nowFn, setTimeoutFn, clearTimeoutFn   (injectable for tests)
   *   onSnapshot(snap), onWelcome(msg), onStatus(status), onFatal(code), onRejected(msg)
   */
  constructor(o) {
    Object.assign(this, o);
    this.nowFn = o.nowFn || (() => Date.now());
    this.setTimeoutFn = o.setTimeoutFn || ((fn, ms) => setTimeout(fn, ms));
    this.clearTimeoutFn = o.clearTimeoutFn || ((id) => clearTimeout(id));
    this.ws = null;
    this.stopped = false;
    this.status = "connecting";
    this.attempts = 0;
    this.offset = 0;
    this.bestRtt = Infinity;
    this.lastVersion = -1;
    this.lastMessageAt = 0;
    this.outbox = [];          // answers that have not been confirmed by a snapshot yet
    this.timers = new Set();
  }

  url() {
    return this.base.replace(/^http/, "ws") + "/ws/" + this.code;
  }

  serverNow() {
    return this.nowFn() + this.offset;
  }

  start() {
    this.stopped = false;
    this.open();
  }

  stop() {
    this.stopped = true;
    for (const id of this.timers) this.clearTimeoutFn(id);
    this.timers.clear();
    if (this.ws) { try { this.ws.close(); } catch { /* ignore */ } }
    this.ws = null;
  }

  after(ms, fn) {
    const id = this.setTimeoutFn(() => { this.timers.delete(id); if (!this.stopped) fn(); }, ms);
    this.timers.add(id);
    return id;
  }

  setStatus(status) {
    if (status !== this.status) {
      this.status = status;
      if (this.onStatus) this.onStatus(status);
    }
  }

  open() {
    if (this.stopped) return;
    this.setStatus(this.attempts === 0 && this.lastVersion < 0 ? "connecting" : "offline");
    let ws;
    try {
      ws = new this.WebSocketCtor(this.url());
    } catch {
      return this.scheduleReconnect();
    }
    this.ws = ws;
    ws.onopen = () => {
      if (ws !== this.ws) return;
      this.attempts = 0;
      this.lastMessageAt = this.nowFn();
      this.sendRaw(this.hello());
      this.bestRtt = Infinity;
      for (let i = 0; i < 4; i++) this.after(i * 300 + 50, () => this.sendRaw({ type: "time", t0: this.nowFn() }));
      this.schedulePing();
    };
    ws.onmessage = (event) => { if (ws === this.ws) this.receive(event.data); };
    ws.onclose = () => {
      if (ws !== this.ws) return;
      this.ws = null;
      if (!this.stopped) { this.setStatus("offline"); this.scheduleReconnect(); }
    };
    ws.onerror = () => { /* a close always follows */ };
  }

  scheduleReconnect() {
    const wait = Math.min(8000, 500 * 2 ** Math.min(this.attempts, 4));
    this.attempts += 1;
    this.after(wait, () => this.open());
  }

  /** Call when the page becomes visible again or the network comes back: phones put sockets to sleep. */
  nudge() {
    if (this.stopped) return;
    if (!this.ws || this.ws.readyState !== 1) {
      if (this.ws) { const old = this.ws; this.ws = null; try { old.close(); } catch { /* ignore */ } }
      this.attempts = 0;
      this.open();
    } else {
      this.sendRaw({ type: "time", t0: this.nowFn() });
    }
  }

  schedulePing() {
    this.after(20_000, () => {
      if (!this.ws || this.ws.readyState !== 1) return;
      if (this.nowFn() - this.lastMessageAt > 45_000) {          // silent for too long: the link is dead
        const old = this.ws; this.ws = null; try { old.close(); } catch { /* ignore */ }
        this.setStatus("offline");
        return this.scheduleReconnect();
      }
      try { this.ws.send("ping"); } catch { /* ignore */ }
      this.schedulePing();
    });
  }

  sendRaw(message) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try { this.ws.send(typeof message === "string" ? message : JSON.stringify(message)); return true; } catch { return false; }
  }

  send(message) {
    return this.sendRaw(message);
  }

  /** Send an answer; it is kept and resent after any reconnect until the server confirms it. */
  sendAnswer(id, text, roundIndex) {
    this.outbox.push({ id, text, roundIndex });
    this.sendRaw({ type: "answer", id, text });
  }

  receive(data) {
    this.lastMessageAt = this.nowFn();
    if (data === "pong") return;
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    switch (msg.type) {
      case "welcome":
        this.setStatus("online");
        for (const item of this.outbox) this.sendRaw({ type: "answer", id: item.id, text: item.text });   // resend after reconnect
        if (this.onWelcome) this.onWelcome(msg);
        break;
      case "time": {
        const now = this.nowFn();
        const rtt = now - msg.t0;
        if (rtt >= 0 && rtt < this.bestRtt) { this.bestRtt = rtt; this.offset = msg.server + rtt / 2 - now; }
        break;
      }
      case "snapshot": {
        if (msg.v < this.lastVersion) break;                     // an older snapshot overtaken by a newer one
        this.lastVersion = msg.v;
        const round = msg.round;
        this.outbox = this.outbox.filter((item) =>
          msg.phase === "round" && round && round.index === item.roundIndex && !(round.you.seenIds || []).includes(item.id));
        if (this.onSnapshot) this.onSnapshot(msg);
        break;
      }
      case "rejected":
        this.outbox = this.outbox.filter((item) => item.id !== msg.id);
        if (this.onRejected) this.onRejected(msg);
        break;
      case "error":
        if (FATAL.has(msg.error)) { this.stop(); if (this.onFatal) this.onFatal(msg.error); }
        else if (this.onRejected) this.onRejected(msg);
        break;
      case "kicked":
        this.stop();
        if (this.onFatal) this.onFatal("kicked");
        break;
      case "closed":
        this.stop();
        if (this.onFatal) this.onFatal("room_closed");
        break;
      default:
    }
  }
}
