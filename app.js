// Puts the pieces together: which screen to show, the connection to the server, saved sessions
// (so a refresh or a dropped connection puts you straight back into your game), and the banner.
//
// Everything the browser provides (document, storage, fetch, WebSocket, timers) is passed in, so
// the same code runs in a real browser (main.js) and in the automated tests.
import { ApiError, checkRoom, Connection, createRoom } from "./net.js";
import { T } from "./strings.js";
import { h, replace } from "./ui.js";
import { finalScreen, hostSetupScreen, joinScreen, lobbyScreen, roundScreen } from "./views.js";

export function startApp(env) {
  const { doc, root, storage, fetchFn, WebSocketCtor, base, location, win, navigatorObj } = env;
  const nowFn = env.nowFn || (() => Date.now());
  const setTimeoutFn = env.setTimeoutFn || ((fn, ms) => setTimeout(fn, ms));
  const clearTimeoutFn = env.clearTimeoutFn || ((id) => clearTimeout(id));
  const setIntervalFn = env.setIntervalFn || ((fn, ms) => setInterval(fn, ms));

  let conn = null, screen = null, screenKind = null, snap = null, session = null, wakeLock = null;

  const banner = h(doc, "div", { class: "banner-conn", role: "status" });
  const toast = h(doc, "div", { class: "toast", role: "status" });
  const main = h(doc, "main", {});
  replace(doc, root, banner, main, toast);

  // -- saved sessions ------------------------------------------------------------------------------------
  const keyFor = (code) => `krillion.session.${code}`;
  const loadSession = (code) => { try { return JSON.parse(storage.getItem(keyFor(code)) || "null"); } catch { return null; } };
  const saveSession = () => { if (session) storage.setItem(keyFor(session.code), JSON.stringify(session)); };
  const forgetSession = (code) => { storage.removeItem(keyFor(code)); if (storage.getItem("krillion.last") === code) storage.removeItem("krillion.last"); };

  // -- helpers for the screens ---------------------------------------------------------------------------------
  const errorText = (e) => {
    if (e instanceof ApiError) {
      const entry = T.errors[e.code];
      return typeof entry === "function" ? entry(e.retryAfter || 600) : entry || T.errors.server_error;
    }
    return T.errors.server_error;
  };

  const ctx = {
    T,
    send: (message) => (conn ? conn.send(message) : false),
    sendAnswer: (id, text, roundIndex) => conn && conn.sendAnswer(id, text, roundIndex),
    serverNow: () => (conn ? conn.serverNow() : nowFn()),
    later: (fn, ms) => setTimeoutFn(fn, ms),
    joinLink: (code) => `${location.origin}${location.pathname}?code=${code}`,
    showJoin: () => showJoin(),
    showHostSetup: () => { setScreen("hostSetup", hostSetupScreen(doc, ctx, { name: storage.getItem("krillion.name") || "" })); },
    join,
    createRoom: createRoomFlow,
    leave,
  };

  function setScreen(kind, instance) {
    screenKind = kind;
    screen = instance;
    replace(doc, main, instance.el);
  }

  function showJoin(error = "") {
    const params = new URLSearchParams(location.search || "");
    setScreen("join", joinScreen(doc, ctx, { code: (params.get("code") || "").toUpperCase().slice(0, 4), name: storage.getItem("krillion.name") || "" }));
    if (error) screen.setError(error);
  }

  function say(text) {
    toast.textContent = text;
    toast.className = "toast show";
    setTimeoutFn(() => { toast.className = "toast"; }, 3500);
  }

  // -- the flows ------------------------------------------------------------------------------------------------------
  async function join(code, name) {
    let info;
    try { info = await checkRoom(fetchFn, base, code); } catch (e) { return errorText(e); }
    const saved = loadSession(code);
    const returning = saved && saved.playerId && saved.token;
    if (!returning) {
      if (info.started) return T.errors.started;
      if (info.locked) return T.errors.locked;
      if (info.full) return T.errors.full;
    }
    storage.setItem("krillion.name", name);
    connect(code, returning ? saved : { name });
    return null;
  }

  async function createRoomFlow({ hostKey, name, hostPlays }) {
    let made;
    try { made = await createRoom(fetchFn, base, hostKey, { name, hostPlays, settings: {} }); } catch (e) { return errorText(e); }
    storage.setItem("krillion.name", name);
    connect(made.code, { hostToken: made.hostToken, playerId: made.playerId, token: made.token, name: made.name });
    return null;
  }

  function connect(code, sess) {
    if (conn) conn.stop();
    session = { code, ...sess };
    saveSession();
    storage.setItem("krillion.last", code);
    snap = null;
    setScreen("connecting", { el: h(doc, "div", { class: "screen" }, h(doc, "div", { class: "card center", text: T.conn.connecting })), update() {}, tick() {} });
    conn = new Connection({
      base, code, WebSocketCtor, nowFn, setTimeoutFn, clearTimeoutFn,
      hello: () => {
        if (session.hostToken) return { type: "hello", hostToken: session.hostToken };
        if (session.playerId && session.token) return { type: "hello", playerId: session.playerId, token: session.token };
        return { type: "hello", name: session.name };
      },
      onWelcome: (msg) => {
        if (msg.token) { session.playerId = msg.playerId; session.token = msg.token; session.name = msg.name; saveSession(); }
        requestWakeLock();
      },
      onSnapshot: (s) => { snap = s; render(); },
      onStatus: (status) => {
        banner.textContent = status === "online" ? "" : (status === "offline" ? T.conn.offline : T.conn.connecting);
        banner.className = "banner-conn " + (status === "online" ? "" : status);
      },
      onFatal: (code2) => {
        const wasCode = session && session.code;
        conn = null;
        if (wasCode) forgetSession(wasCode);
        session = null;
        banner.textContent = ""; banner.className = "banner-conn";
        showJoin(T.errors[code2] || T.errors.server_error);
      },
      onRejected: (msg) => {
        const text = T.errors[msg.error];
        if (msg.error === "no_lists" || msg.error === "no_players") { if (screenKind === "lobby") screen.showError(text); else say(text); return; }
        if (text && msg.error !== "too_late" && msg.error !== "closed") say(text);
      },
    });
    conn.start();
  }

  function render() {
    if (!snap) return;
    const kind = snap.phase === "lobby" ? "lobby" : snap.phase === "final" ? "final" : "round";
    if (kind !== screenKind) {
      const factory = { lobby: lobbyScreen, final: finalScreen, round: roundScreen }[kind];
      setScreen(kind, factory(doc, ctx));
    }
    if (kind === "lobby") screen.showError("");
    screen.update(snap);
  }

  function leave() {
    if (conn) { conn.send({ type: "leave" }); conn.stop(); }
    if (session) forgetSession(session.code);
    conn = null; session = null; snap = null;
    banner.textContent = ""; banner.className = "banner-conn";
    showJoin();
  }

  async function requestWakeLock() {
    try {
      if (navigatorObj && navigatorObj.wakeLock && !wakeLock) {
        wakeLock = await navigatorObj.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => { wakeLock = null; });
      }
    } catch { /* not supported or refused: harmless */ }
  }

  // -- start ------------------------------------------------------------------------------------------------------------
  setIntervalFn(() => { if (screen && conn) screen.tick(conn.serverNow()); }, 100);
  doc.addEventListener("visibilitychange", () => {
    if (!doc.hidden && conn) { conn.nudge(); requestWakeLock(); }
  });
  if (win) win.addEventListener("online", () => { if (conn) conn.nudge(); });

  (async function resume() {
    const last = storage.getItem("krillion.last");
    const saved = last && loadSession(last);
    if (saved) {
      try {
        await checkRoom(fetchFn, base, last);
        connect(last, saved);
        return;
      } catch (e) {
        if (e instanceof ApiError && e.code === "no_such_room") forgetSession(last);
      }
    }
    showJoin();
  })();

  return { ctx, get conn() { return conn; }, get snap() { return snap; }, get screenKind() { return screenKind; }, get session() { return session; }, say };
}
