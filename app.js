// Puts the pieces together: which screen to show, the connection to the server, saved sessions
// (so a refresh or a dropped connection puts you straight back into your game), and the banner.
//
// Everything the browser provides (document, storage, fetch, WebSocket, timers) is passed in, so
// the same code runs in a real browser (main.js) and in the automated tests.
import { ApiError, checkRoom, Connection, createRoom } from "./net.js";
import { stringsFor } from "./strings.js";
import { ADDRESS, addressSwitch, readForm, saveForm } from "./address.js";
import { silentSfx } from "./sfx.js";
import { silentMusic } from "./playMusic.js";
import { GAME_NAME, VERSION } from "./version.js";
import { h, replace } from "./ui.js";
import { finalScreen, hostSetupScreen, joinScreen, lobbyScreen, roundScreen } from "./views.js";

export function startApp(env) {
  const { doc, root, storage, fetchFn, WebSocketCtor, base, location, win, navigatorObj } = env;
  const nowFn = env.nowFn || (() => Date.now());
  const setTimeoutFn = env.setTimeoutFn || ((fn, ms) => setTimeout(fn, ms));
  const clearTimeoutFn = env.clearTimeoutFn || ((id) => clearTimeout(id));
  const setIntervalFn = env.setIntervalFn || ((fn, ms) => setInterval(fn, ms));
  const sfx = env.sfx || silentSfx;                 // sound effects and music are optional: the tests and any
  const music = env.music || silentMusic;           // page without them run exactly the same
  const reducedMotion = () => !!(win && win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);

  let form = readForm(storage);                     // how the game addresses the player: du, sie or ihr
  let conn = null, screen = null, screenKind = null, snap = null, session = null, wakeLock = null;

  const switcher = addressSwitch(doc, { current: form, onChange: (id) => changeForm(id) });
  const topBar = h(doc, "div", { class: "top-bar" }, switcher.el);
  const brand = h(doc, "header", { class: "brand" }, h(doc, "span", { class: "brand-name", text: GAME_NAME }), h(doc, "span", { class: "brand-version", text: "v" + VERSION }),
    h(doc, "a", { class: "brand-link", href: "changelog.html", text: "Änderungen" }),
    h(doc, "a", { class: "brand-link", href: "credits.html", text: "Credits" }));
  const banner = h(doc, "div", { class: "banner-conn", role: "status" });
  const problem = h(doc, "div", { class: "problem", role: "alert" });
  const toast = h(doc, "div", { class: "toast", role: "status" });
  const main = h(doc, "main", {});
  replace(doc, root, topBar, brand, banner, problem, main, toast);

  // -- saved sessions ------------------------------------------------------------------------------------
  const keyFor = (code) => `krillion.session.${code}`;
  const loadSession = (code) => { try { return JSON.parse(storage.getItem(keyFor(code)) || "null"); } catch { return null; } };
  const saveSession = () => { if (session) storage.setItem(keyFor(session.code), JSON.stringify(session)); };
  const forgetSession = (code) => { storage.removeItem(keyFor(code)); if (storage.getItem("krillion.last") === code) storage.removeItem("krillion.last"); };

  // -- helpers for the screens ---------------------------------------------------------------------------------
  const errorText = (e) => {
    if (e instanceof ApiError) {
      const entry = ctx.T.errors[e.code];
      if (typeof entry === "function") return entry(e.code === "network" ? base : (e.retryAfter || 600));
      return entry || ctx.T.errors.server_error;
    }
    return ctx.T.errors.server_error;
  };

  const ctx = {
    T: stringsFor(form),
    sfx,
    reducedMotion,
    send: (message) => (conn ? conn.send(message) : false),
    sendAnswer: (id, text, roundIndex) => conn && conn.sendAnswer(id, text, roundIndex),
    serverNow: () => (conn ? conn.serverNow() : nowFn()),
    later: (fn, ms) => setTimeoutFn(fn, ms),
    joinLink: (code) => `${location.origin}${location.pathname}?code=${code}`,
    showJoin: () => showJoin(),
    showHostSetup: (keep) => { setScreen("hostSetup", hostSetupScreen(doc, ctx, keep)); },
    join,
    createRoom: createRoomFlow,
    leave,
  };

  // The music follows the situation: the menu, the lobby, a round of one of the modes, the leaderboard.
  const SCENES = { join: "menu", hostSetup: "menu", lobby: "lobby", final: "leaderboard" };

  function setScreen(kind, instance, scene = SCENES[kind]) {
    screenKind = kind;
    screen = instance;
    replace(doc, main, instance.el);
    if (scene) music.setScene(scene);
  }

  function showJoin(error = "", keep = null) {
    const params = new URLSearchParams(location.search || "");
    const fromAddress = (params.get("code") || "").toUpperCase().slice(0, 4);
    setScreen("join", joinScreen(doc, ctx, keep || { code: fromAddress, name: storage.getItem("krillion.name") || "" }));
    if (error) screen.setError(error);
  }

  const connectingScreen = () => ({ el: h(doc, "div", { class: "screen" }, h(doc, "div", { class: "card center", text: ctx.T.conn.connecting })), update() {}, tick() {} });

  /** Press one of the du / Sie / ihr buttons: every message is rebuilt in the new form of address. */
  function changeForm(id) {
    if (!ADDRESS[id] || id === form) { switcher.set(form); return; }
    form = id;
    saveForm(storage, id);
    switcher.set(id);
    ctx.T = stringsFor(id);
    paintStatus();
    paintProblem();
    const keep = screen && screen.values ? screen.values() : null;     // what was typed so far
    if (screenKind === "join") showJoin("", keep);
    else if (screenKind === "hostSetup") ctx.showHostSetup(keep);
    else if (screenKind === "connecting") setScreen("connecting", connectingScreen());
    else if (snap && ["lobby", "round", "final"].includes(screenKind)) {
      const draft = screen.draft ? screen.draft() : null;
      const factory = { lobby: lobbyScreen, final: finalScreen, round: roundScreen }[screenKind];
      setScreen(screenKind, factory(doc, ctx, snap), screenKind === "round" ? snap.round.mode : undefined);
      screen.update(snap);
      if (draft && screen.setDraft) screen.setDraft(draft);
      if (screenKind === "final" && screen.finish) screen.finish();    // do not replay the reveal
    }
  }

  let lastStatus = "online";
  function paintStatus() {
    const status = lastStatus;
    banner.textContent = status === "online" ? "" : (status === "offline" ? ctx.T.conn.offline : ctx.T.conn.connecting);
    banner.className = "banner-conn " + (status === "online" ? "" : status);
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
      if (info.started) return ctx.T.errors.started;
      if (info.locked) return ctx.T.errors.locked;
      if (info.full) return ctx.T.errors.full;
    }
    storage.setItem("krillion.name", name);
    connect(code, returning ? saved : { name });
    return null;
  }

  async function createRoomFlow({ hostKey }) {
    let made;
    try { made = await createRoom(fetchFn, base, hostKey, { settings: {} }); } catch (e) { return errorText(e); }
    connect(made.code, { hostToken: made.hostToken });       // the host is a dashboard, never a player
    return null;
  }

  function connect(code, sess) {
    if (conn) conn.stop();
    session = { code, ...sess };
    saveSession();
    storage.setItem("krillion.last", code);
    snap = null;
    setScreen("connecting", connectingScreen());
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
      onStatus: (status) => { lastStatus = status; paintStatus(); },
      onFatal: (code2) => {
        const wasCode = session && session.code;
        conn = null;
        if (wasCode) forgetSession(wasCode);
        session = null;
        banner.textContent = ""; banner.className = "banner-conn";
        showJoin(ctx.T.errors[code2] || ctx.T.errors.server_error);
      },
      onRejected: (msg) => {
        const text = ctx.T.errors[msg.error];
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
      setScreen(kind, factory(doc, ctx, snap), kind === "round" ? snap.round.mode : undefined);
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

  let problemKind = null;
  function paintProblem() {
    if (problemKind === "localhost") { problem.textContent = ctx.T.diag.localhost; problem.className = "problem show"; }
    else if (problemKind === "unreachable") { problem.textContent = ctx.T.diag.unreachable(base, location.origin || "?"); problem.className = "problem show"; }
    else problem.className = "problem";
  }

  /** Check, once, that this page can really talk to the server, and say plainly what is wrong if not. */
  async function diagnose() {
    const hostname = (location.hostname || "").toLowerCase();
    const localPage = hostname === "" || hostname === "localhost" || hostname === "127.0.0.1";
    if (/localhost|127\.0\.0\.1/.test(base) && !localPage) { problemKind = "localhost"; paintProblem(); return; }
    try {
      const reply = await fetchFn(base + "/api/health");
      if (!reply.ok) throw new Error("bad status");
      problemKind = null;
    } catch {
      problemKind = "unreachable";
    }
    paintProblem();
  }

  // -- start ------------------------------------------------------------------------------------------------------------
  setIntervalFn(() => { if (screen && conn) screen.tick(conn.serverNow()); }, 100);
  doc.addEventListener("visibilitychange", () => {
    if (!doc.hidden && conn) { conn.nudge(); requestWakeLock(); }
  });
  if (win) win.addEventListener("online", () => { if (conn) conn.nudge(); });

  diagnose();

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
