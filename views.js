// The screens.  Each screen function returns { el, update(snapshot), tick(serverNowMs) }:
//   update() is called whenever a new snapshot arrives, tick() about ten times a second.
//
// The host never plays: the host's browser shows dashboards (lobby controls, then a summary of the
// game).  Players get the playing screens.  Both are built from the same renderers below.
import { SETTINGS_LABELS } from "./strings.js";
import { clock, h, medal, metres, replace } from "./ui.js";
import { colourFor, sprite } from "./sprites.js";

const randomId = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());

const playerIndex = (snap, id) => Math.max(0, snap.players.findIndex((p) => p.id === id));
const tiles = (doc, code) => h(doc, "div", { class: "room-code", "aria-label": "Raumcode" }, ...[...code].map((ch) => h(doc, "span", { class: "tile", text: ch })));

/** The little sea strip at the top of the first screens. */
function scene(doc) {
  return h(doc, "div", { class: "scene", "aria-hidden": "true" },
    h(doc, "span", { class: "swimmer a" }, sprite(doc, "krill", { colour: colourFor(0), scale: 4 })),
    h(doc, "span", { class: "swimmer b" }, sprite(doc, "fish", { colour: colourFor(3), scale: 4 })),
    h(doc, "span", { class: "swimmer c" }, sprite(doc, "krill", { colour: colourFor(1), scale: 3 })),
    h(doc, "span", { class: "bubble" }, sprite(doc, "bubble", { scale: 3 })));
}

/** A button that needs two clicks, so a room is not closed by accident. */
function confirmButton(doc, ctx, { label, sure, onConfirm, cls = "danger" }) {
  const button = h(doc, "button", { type: "button", class: cls, text: label });
  let armed = false;
  button.addEventListener("click", () => {
    if (!armed) {
      armed = true;
      button.textContent = sure;
      ctx.later(() => { armed = false; button.textContent = label; }, 4000);
    } else {
      armed = false;
      button.textContent = label;
      onConfirm();
    }
  });
  return button;
}

function playerList(doc, ctx, snap, canKick) {
  return snap.players.map((p, i) => h(doc, "li", { class: p.connected ? "" : "offline" },
    sprite(doc, "krill", { colour: colourFor(i), scale: 3 }),
    h(doc, "span", { class: "pname", text: p.name }),
    h(doc, "span", { class: "dot" + (p.connected ? " on" : "") }),
    canKick ? h(doc, "button", { class: "small", type: "button", text: ctx.T.lobby.kick, onclick: () => ctx.send({ type: "kick", playerId: p.id }) }) : null));
}

// -- joining ------------------------------------------------------------------------------------
export function joinScreen(doc, ctx, { code = "", name = "" } = {}) {
  const T = ctx.T;
  const error = h(doc, "div", { class: "error", role: "alert" });
  const codeInput = h(doc, "input", {
    class: "code-input", type: "text", maxlength: 4, value: code, placeholder: "ABCD",
    autocapitalize: "characters", autocomplete: "off", autocorrect: "off", spellcheck: "false", "aria-label": T.join.code,
  });
  const nameInput = h(doc, "input", { type: "text", maxlength: 16, value: name, placeholder: T.join.name, autocomplete: "nickname", "aria-label": T.join.name });
  const button = h(doc, "button", { class: "primary", type: "submit", text: T.join.button });
  const form = h(doc, "form", { class: "card" },
    h(doc, "h2", { text: T.join.title }), codeInput, nameInput, error, button);
  codeInput.addEventListener("input", () => { codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const c = codeInput.value.trim().toUpperCase();
    const n = nameInput.value.trim();
    if (c.length !== 4) { error.textContent = T.join.needCode; return; }
    if (!n) { error.textContent = T.join.needName; return; }
    error.textContent = "";
    button.disabled = true;
    button.textContent = T.join.checking;
    const problem = await ctx.join(c, n);
    button.disabled = false;
    button.textContent = T.join.button;
    if (problem) error.textContent = problem;
  });
  const hostLink = h(doc, "button", { class: "link", type: "button", text: T.join.host, onclick: () => ctx.showHostSetup() });
  const el = h(doc, "div", { class: "screen join" }, scene(doc), form, hostLink);
  return { el, update() {}, tick() {}, setError(text) { error.textContent = text || ""; },
    values: () => ({ code: codeInput.value, name: nameInput.value }) };
}

export function hostSetupScreen(doc, ctx, keep = null) {
  const T = ctx.T;
  const error = h(doc, "div", { class: "error", role: "alert" });
  const keyInput = h(doc, "input", { type: "password", placeholder: T.host.key, autocomplete: "off", "aria-label": T.host.key, value: (keep && keep.key) || "" });
  const button = h(doc, "button", { class: "primary", type: "submit", text: T.host.create });
  const form = h(doc, "form", { class: "card" },
    h(doc, "h2", { text: T.host.title }), h(doc, "p", { class: "muted small", text: T.host.note }), keyInput, error, button);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!keyInput.value) { error.textContent = T.errors.bad_host_key; return; }
    error.textContent = "";
    button.disabled = true;
    const problem = await ctx.createRoom({ hostKey: keyInput.value });
    button.disabled = false;
    if (problem) error.textContent = problem;
  });
  const back = h(doc, "button", { class: "link", type: "button", text: T.host.back, onclick: () => ctx.showJoin() });
  return { el: h(doc, "div", { class: "screen join" }, scene(doc), form, back), update() {}, tick() {}, values: () => ({ key: keyInput.value }) };
}

// -- the lobby -------------------------------------------------------------------------------------------
/** What a player sees while waiting: the room code and who is here.  No settings. */
function playerLobby(doc, ctx) {
  const T = ctx.T;
  const codeBox = h(doc, "div", {});
  const players = h(doc, "ul", { class: "players" });
  const actions = h(doc, "div", { class: "actions" });
  const el = h(doc, "div", { class: "screen lobby" },
    h(doc, "div", { class: "card center" }, h(doc, "div", { class: "muted", text: T.lobby.code }), codeBox, h(doc, "p", { class: "muted small", text: T.lobby.playerHint })),
    h(doc, "div", { class: "card" }, h(doc, "h2", { text: T.lobby.players }), players),
    actions);
  function update(snap) {
    replace(doc, codeBox, tiles(doc, snap.code));
    replace(doc, players, ...playerList(doc, ctx, snap, false));
    replace(doc, actions, h(doc, "div", { class: "muted", text: T.lobby.waiting }),
      h(doc, "button", { type: "button", class: "link", text: T.lobby.leave, onclick: () => ctx.leave() }));
  }
  return { el, update, tick() {}, showError() {} };
}

/** The host's lobby: the settings, who has joined, start, lock and close. */
function hostLobby(doc, ctx) {
  const T = ctx.T;
  const codeBox = h(doc, "div", {});
  const link = h(doc, "div", { class: "muted small" });
  const players = h(doc, "ul", { class: "players" });
  const info = h(doc, "div", { class: "muted" });
  const errorBox = h(doc, "div", { class: "error", role: "alert" });
  const actions = h(doc, "div", { class: "actions" });
  const settingsBox = h(doc, "div", { class: "settings" });
  const rows = {};
  const inputs = {};
  const addRow = (key, input) => {
    inputs[key] = input;
    rows[key] = h(doc, "label", { class: "row" }, h(doc, "span", { text: SETTINGS_LABELS[key] }), input);
    settingsBox.appendChild(rows[key]);
  };
  const number = (key, min, max, step = 1) => {
    const input = h(doc, "input", { type: "number", min, max, step, inputmode: "decimal" });
    input.addEventListener("change", () => ctx.send({ type: "settings", settings: { [key]: Number(input.value) } }));
    addRow(key, input);
  };
  const select = (key, options) => {
    const input = h(doc, "select", {}, ...options.map(([value, label]) => h(doc, "option", { value, text: label })));
    input.addEventListener("change", () => ctx.send({ type: "settings", settings: { [key]: input.value } }));
    addRow(key, input);
  };
  const checkbox = (key) => {
    const input = h(doc, "input", { type: "checkbox" });
    input.addEventListener("change", () => ctx.send({ type: "settings", settings: { [key]: input.checked } }));
    addRow(key, input);
  };
  select("mode", [["maxdepth", T.mode.maxdepth], ["alternator", T.mode.alternator], ["many", T.mode.many]]);
  select("manyKind", [["whole", "the items of a list"], ["forms", "the forms of one word"]]);
  number("manySeconds", 5, 300, 5);
  checkbox("crazy");
  number("rounds", 1, 20);
  number("difficultyMin", 0, 1, 0.05);
  number("difficultyMax", 0, 1, 0.05);
  number("promptSeconds", 5, 120);
  number("turnSeconds", 3, 60);
  select("endKind", [["time", "a time limit"], ["depth", "a depth threshold"]]);
  number("endSeconds", 20, 1800, 10);
  number("endDepth", 100, 100000, 100);
  number("maxSeconds", 60, 3600, 30);
  select("strictness", [["lenient", "Locker (typos and capitals forgiven)"], ["strict", "Streng (exact spelling)"]]);
  number("maxPlayers", 1, 20);
  checkbox("alternatorOnlyEligible");
  const modeHelp = h(doc, "p", { class: "muted" });
  const el = h(doc, "div", { class: "screen lobby" },
    h(doc, "div", { class: "card center" }, h(doc, "div", { class: "muted", text: T.lobby.code }), codeBox, link, h(doc, "p", { class: "muted small", text: T.lobby.hostHint })),
    h(doc, "div", { class: "card" }, h(doc, "h2", { text: T.lobby.players }), players),
    h(doc, "div", { class: "card" }, h(doc, "h2", { text: "Einstellungen" }), modeHelp, settingsBox, info),
    errorBox, actions);

  function update(snap) {
    replace(doc, codeBox, tiles(doc, snap.code));
    link.textContent = ctx.joinLink(snap.code);
    replace(doc, players, ...(snap.players.length ? playerList(doc, ctx, snap, true) : [h(doc, "li", { class: "muted", text: T.lobby.waiting })]));
    const s = snap.settings;
    for (const [key, input] of Object.entries(inputs)) {
      if (doc.activeElement === input) continue;
      if (input.type === "checkbox") input.checked = !!s[key]; else input.value = s[key];
    }
    const m = s.mode;
    const show = { mode: true, rounds: true, difficultyMin: true, difficultyMax: true, maxPlayers: true, strictness: true,
      promptSeconds: m === "maxdepth", turnSeconds: m === "alternator", endKind: m === "alternator",
      endSeconds: m === "alternator" && s.endKind === "time", endDepth: m === "alternator" && s.endKind === "depth",
      maxSeconds: m === "alternator" && s.endKind === "depth", alternatorOnlyEligible: m === "alternator",
      manySeconds: m === "many", manyKind: m === "many", crazy: m === "many" };
    for (const [key, row] of Object.entries(rows)) row.style.display = show[key] ? "" : "none";
    modeHelp.textContent = m === "many" ? (s.manyKind === "forms" ? T.modeHelp.manyForms : T.modeHelp.many) + (s.crazy ? " " + T.modeHelp.crazy : "") : T.modeHelp[m];
    info.textContent = snap.lobby.total === 0 ? T.lobby.noLists : T.lobby.lists(snap.lobby.matching, snap.lobby.total);
    replace(doc, actions,
      h(doc, "button", { class: "primary", type: "button", text: T.lobby.start, onclick: () => ctx.send({ type: "start" }) }),
      h(doc, "button", { type: "button", text: snap.locked ? T.lobby.unlock : T.lobby.lock, onclick: () => ctx.send({ type: "lock", locked: !snap.locked }) }),
      confirmButton(doc, ctx, { label: T.lobby.close, sure: T.lobby.closeSure, onConfirm: () => ctx.send({ type: "close" }) }));
  }
  return { el, update, tick() {}, showError(text) { errorBox.textContent = text || ""; } };
}

export function lobbyScreen(doc, ctx, snap) {
  return snap && snap.you.isHost ? hostLobby(doc, ctx) : playerLobby(doc, ctx);
}

// -- shared renderers for the rounds ----------------------------------------------------------------------------
/** One lane per player: the player's creature sinks as the depth grows.  The potato marks whose turn it is. */
function renderLanes(doc, container, { snap, ids, depths, scale, activeId, mode }) {
  replace(doc, container, ...ids.map((id) => {
    const p = snap.players.find((x) => x.id === id) || { name: "?", connected: false };
    const depth = depths[id] || 0;
    const top = Math.min(1, depth / scale) * 80;
    const active = activeId === id;
    return h(doc, "div", { class: "lane" + (active ? " active" : "") + (id === snap.you.id ? " you" : "") + (p.connected ? "" : " offline") },
      h(doc, "div", { class: "track" },
        h(doc, "div", { class: "marker", style: { top: top + "%" } }, sprite(doc, "krill", { colour: colourFor(playerIndex(snap, id)), scale: 3 })),
        active && mode === "alternator" ? h(doc, "div", { class: "potato" }, sprite(doc, "flame", { scale: 3 }), sprite(doc, "potato", { scale: 3 })) : null),
      h(doc, "div", { class: "lane-name", text: p.name }), h(doc, "div", { class: "lane-depth", text: metres(depth) }));
  }));
}

/** The end of a "So Viele Wie Möglich" round: one tank per player, full of words. */
function renderTanks(doc, container, { snap, round }) {
  const result = round.result;
  const tanks = [];
  replace(doc, container, ...snap.players.map((p, i) => {
    const r = result.players[p.id];
    if (!r) return null;
    const words = r.items.map((item) => {
      const el = h(doc, "span", { class: "word", text: item.display || item.text });
      return { el, shared: item.shared };
    });
    const score = h(doc, "div", { class: "tank-score" });
    const el = h(doc, "div", { class: "tank" + (p.id === snap.you.id ? " you" : "") },
      h(doc, "div", { class: "tank-head" }, sprite(doc, "krill", { colour: colourFor(i), scale: 3 }), h(doc, "span", { class: "pname", text: p.name })),
      h(doc, "div", { class: "words" }, ...words.map((w) => w.el)), score);
    tanks.push({ words, score, r });
    return el;
  }));
  return tanks;
}

function paintTanks(tanks, round, now, T) {
  const t = now - round.revealStart;
  const phase = !round.crazy ? 2 : t < 1500 ? 0 : t < 3500 ? 1 : 2;      // 0: words appear, 1: shared words pop, 2: scores
  for (const tank of tanks) {
    for (const w of tank.words) w.el.className = "word" + (w.shared && phase >= 1 ? " pop" : "") + (w.shared && phase >= 2 ? " gone" : "");
    tank.score.textContent = phase >= 2 ? `${T.round.count(round.crazy ? tank.r.kept : tank.r.count)} · ${metres(tank.r.points)}` : T.round.count(tank.r.count);   // after the pop only the surviving words count
  }
  return phase;
}

// -- a round (every mode, players and host) ---------------------------------------------------------------------------
export function roundScreen(doc, ctx) {
  const T = ctx.T;
  let builtKey = null;
  let parts = null;
  let snap = null;
  let pending = null;
  let lastSeen = null;
  let tanks = [];
  let lastDepths = null;     // for the "descending" sound: the depths at the previous look
  let wasClosed = false;     // for the "round has ended" sound
  let justClosed = false;
  let popped = false;        // the pops of crazy mode have been heard
  const root = h(doc, "div", { class: "screen round" });

  // The answer form is created once and kept, so the keyboard never closes while typing.
  const input = h(doc, "input", {
    type: "text", class: "answer", placeholder: T.round.placeholder, maxlength: 60,
    autocapitalize: "off", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "send", "aria-label": T.round.placeholder,
  });
  const send = h(doc, "button", { class: "primary", type: "submit", text: T.round.send });
  const keys = h(doc, "div", { class: "umlauts" }, ...["ä", "ö", "ü", "ß", "Ä", "Ö", "Ü"].map((ch) =>
    h(doc, "button", { type: "button", class: "key", text: ch, onclick: () => {
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? start;
      input.value = input.value.slice(0, start) + ch + input.value.slice(end);
      input.focus();
      if (input.setSelectionRange) input.setSelectionRange(start + 1, start + 1);
    } })));
  const form = h(doc, "form", { class: "answer-form" }, h(doc, "div", { class: "answer-row" }, input, send), keys);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || !snap || !snap.you.playing || send.disabled) return;
    const id = randomId();
    pending = { id, text };
    send.disabled = true;
    ctx.sendAnswer(id, text, snap.round.index);
    ctx.later(() => { send.disabled = false; applyInputState(); }, snap.round.mode === "many" ? 1500 : 4000);
  });

  const host = () => !!(snap && snap.you.isHost);

  function build(round) {
    const alt = round.mode === "alternator";
    parts = {
      title: h(doc, "div", { class: "round-title" }),
      list: h(doc, "h1", { class: "category" }),
      hint: h(doc, "p", { class: "muted small" }),
      timerText: h(doc, "div", { class: "timer-text" }),
      bar: h(doc, "div", { class: "bar-fill" }),
      feedback: h(doc, "div", { class: "feedback", "aria-live": "polite" }),
      status: h(doc, "div", { class: "muted center" }),
      chips: h(doc, "div", { class: "chips" }),
      lanes: h(doc, "div", { class: "lanes" }),
      log: h(doc, "ul", { class: "log" }),
      banner: h(doc, "div", { class: "banner" }),
      roundTimer: h(doc, "div", { class: "muted center" }),
      mine: h(doc, "div", { class: "mine-words" }),
      tanks: h(doc, "div", { class: "tanks" }),
      results: h(doc, "div", { class: "card results" }),
      host: h(doc, "div", { class: "actions" }),
    };
    const timer = h(doc, "div", { class: "timer" }, parts.timerText, h(doc, "div", { class: "bar" }, parts.bar));
    const live = round.mode === "maxdepth" ? [parts.lanes, parts.chips]
      : alt ? [parts.banner, parts.lanes] : [parts.tanks, parts.mine];
    replace(doc, root,
      h(doc, "div", { class: "card center" }, parts.title, parts.list, parts.hint),
      timer, ...live,
      host() ? null : form,
      parts.feedback, parts.status, alt ? parts.roundTimer : null, alt ? parts.log : null,
      parts.results, parts.host);
  }

  function applyInputState() {
    if (!snap || host()) return;
    const r = snap.round;
    const now = ctx.serverNow();
    let can = false;
    if (snap.you.playing && !r.closed && now >= r.startAt) {
      if (r.mode === "maxdepth") can = now < r.deadline && !consumed(r.you.last);
      else if (r.mode === "many") can = now < r.endsAt;
      else can = !!r.turn && r.turn.pid === snap.you.id;
    }
    input.disabled = !can;
    const visible = snap.you.playing && !r.closed;
    keys.style.display = visible ? "" : "none";
    form.style.display = visible ? "" : "none";
    if (!send.disabled || !pending) send.disabled = !can;
  }

  function showFeedback(r) {
    const last = r.you.last;
    const f = T.feedback;
    if (!last || host()) { parts.feedback.textContent = ""; return; }
    let text = "";
    let kind = "bad";
    if (last.verdict === "valid") {
      kind = "good";
      text = r.mode === "many" && r.crazy ? f.counted(last.display || last.text, last.count) : f.valid(last.display || last.text, last.gain);
      if (last.corrected) text += "  ·  " + f.corrected(last.corrected);
    } else if (last.verdict === "unknown") { text = f.unknown; kind = "info"; }
    else if (last.verdict === "nearmiss") { text = f.nearmiss; kind = "info"; }
    else if (last.verdict === "repeat") { text = r.mode === "many" ? f.repeatMany : f.repeat; kind = "info"; }
    else text = f[last.verdict] || f.offcategory;
    parts.feedback.className = "feedback " + kind;
    parts.feedback.textContent = text;
    const key = (last.id ?? "timeout") + "|" + last.verdict + "|" + (r.log ? r.log.length : 0) + "|" + (last.count || 0);
    if (key !== lastSeen) {
      lastSeen = key;
      if (pending && last.id === pending.id) {
        if (last.verdict === "valid" && (r.mode === "maxdepth" || r.mode === "many")) ctx.sfx.play("bubble_1");   // my answer was accepted
        send.disabled = false;
        if (last.verdict === "unknown" || last.verdict === "nearmiss") { input.focus(); if (input.select) input.select(); }
        else { input.value = ""; input.focus(); }
        pending = null;
      }
    }
  }

  function update(next) {
    snap = next;
    const r = next.round;
    const key = `${r.mode}-${r.index}`;
    if (key !== builtKey) {
      builtKey = key; build(r); pending = null; lastSeen = null; input.value = ""; send.disabled = false; tanks = [];
      lastDepths = null; popped = false; wasClosed = r.closed;      // a round that is already over (a reload) is not announced again
    }
    justClosed = r.closed && !wasClosed;
    parts.title.textContent = `${T.round.round(r.index + 1, r.total)} · ${T.mode[r.mode]}`;
    parts.list.textContent = r.list.name;
    parts.hint.textContent = r.mode === "many"
      ? (r.list.kind === "forms" ? T.hint.manyForms : T.hint.many) + (r.crazy ? " " + T.hint.crazy : "")
      : T.hint[r.mode];
    showFeedback(r);                                           // (my answer was accepted: bubble_1) ...
    if (justClosed) ctx.sfx.play("bubble_3");                   // ... then the round has ended and the results are on their way
    if (r.mode === "maxdepth") renderMaxDepth(next, r);
    else if (r.mode === "many") renderMany(next, r);
    else renderAlternator(next, r);
    renderHost(next, r);
    applyInputState();
    wasClosed = r.closed;
  }

  /** bubble_2: somebody has sunk deeper since the last look (a beat later when the round has just ended). */
  function noteDepths(depths) {
    const before = lastDepths;
    lastDepths = { ...depths };
    if (!before) return;
    if (Object.keys(depths).some((id) => (depths[id] || 0) > (before[id] || 0))) {
      if (justClosed) ctx.later(() => ctx.sfx.play("bubble_2"), 900);
      else ctx.sfx.play("bubble_2");
    }
  }

  /** bubble_1 for the shared words that pop in crazy mode: one pop per word, at most six, a moment apart. */
  function popSounds(phase, r, now) {
    if (popped || !r.crazy || phase < 1 || now - r.revealStart > 8000) return;
    popped = true;
    const words = new Set();
    for (const tank of tanks) for (const w of tank.words) if (w.shared) words.add(w.el.textContent.toLowerCase());
    for (let i = 0; i < Math.min(6, words.size); i += 1) ctx.later(() => ctx.sfx.play("bubble_1"), i * 110);
  }

  function renderMaxDepth(s, r) {
    const totals = Object.fromEntries(s.players.map((p) => [p.id, p.total]));
    const max = Math.max(0, ...Object.values(totals));
    noteDepths(totals);
    renderLanes(doc, parts.lanes, { snap: s, ids: s.players.map((p) => p.id), depths: totals, scale: Math.max(1000, max * 1.25), activeId: null, mode: "maxdepth" });
    replace(doc, parts.chips, ...s.players.map((p) => h(doc, "span", { class: "chip" + (r.answered.includes(p.id) ? " done" : "") + (p.connected ? "" : " offline") },
      p.name, r.answered.includes(p.id) ? " ✓" : "")));
    parts.status.textContent = host() ? "" : (s.you.playing ? (consumed(r.you.last) ? T.round.answered : "") : T.round.spectating);
    if (r.closed && r.results) {
      const rows = [...r.results].sort((a, b) => b.gain - a.gain);
      replace(doc, parts.results, h(doc, "h2", { text: T.round.results }),
        h(doc, "table", {}, ...rows.map((row) => h(doc, "tr", { class: row.verdict === "valid" ? "good" : "bad" },
          h(doc, "td", { text: row.name }),
          h(doc, "td", { text: row.verdict === "valid" ? row.display : (row.verdict === "none" ? T.feedback.none : row.text) }),
          h(doc, "td", { class: "num", text: row.verdict === "valid" ? "+" + metres(row.gain) : "–" }),
          h(doc, "td", { class: "num total", text: metres(totals[row.id] ?? 0) })))));
      parts.results.style.display = "";
    } else parts.results.style.display = "none";
  }

  function renderAlternator(s, r) {
    const max = Math.max(0, ...Object.values(r.depths));
    const scale = r.endKind === "depth" ? r.endDepth : Math.max(1000, max * 1.25);
    noteDepths(r.depths);
    renderLanes(doc, parts.lanes, { snap: s, ids: r.order, depths: r.depths, scale, activeId: r.turn ? r.turn.pid : null, mode: "alternator" });
    const names = Object.fromEntries(s.players.map((p) => [p.id, p]));
    replace(doc, parts.log, ...[...r.log].reverse().map((e) => h(doc, "li", { class: e.verdict === "valid" ? "good" : "bad" },
      `${e.name}: `, e.verdict === "valid" ? `${e.display || e.text}  +${e.gain} m`
        : (e.verdict === "skipped" ? T.feedback.skipped : (e.text ? e.text + " – " : "") + (e.verdict === "repeat" ? T.feedback.repeat : (T.feedback[e.verdict] || e.verdict))))));
    if (r.closed && r.result) {
      const ranking = [...r.order].sort((a, b) => (r.depths[b] || 0) - (r.depths[a] || 0));
      replace(doc, parts.results, h(doc, "h2", { text: T.round.results }), h(doc, "p", { class: "muted", text: T.round.reasons[r.result.reason] || "" }),
        h(doc, "table", {}, ...ranking.map((id, i) => h(doc, "tr", {}, h(doc, "td", { text: medal(i) }), h(doc, "td", { text: names[id]?.name || "?" }),
          h(doc, "td", { class: "num", text: metres(r.depths[id] || 0) })))));
      parts.results.style.display = "";
    } else parts.results.style.display = "none";
    parts.status.textContent = host() || s.you.playing ? "" : T.round.spectating;
    const turnName = r.turn ? (names[r.turn.pid]?.name || "?") : "";
    const mine = !host() && r.turn && r.turn.pid === s.you.id && !r.closed;
    parts.banner.textContent = r.closed ? "" : (host() ? T.round.onTurn(turnName) : (mine ? T.round.yourTurn : T.round.turnOf(turnName)));
    parts.banner.className = "banner" + (mine ? " mine" : "");
  }

  function renderMany(s, r) {
    parts.status.textContent = host() ? "" : (s.you.playing ? "" : T.round.spectating);
    if (r.closed && r.result) {
      tanks = renderTanks(doc, parts.tanks, { snap: s, round: r });
      parts.mine.style.display = "none";
      parts.results.style.display = "none";
      popSounds(paintTanks(tanks, r, ctx.serverNow(), T), r, ctx.serverNow());
      return;
    }
    tanks = [];
    parts.mine.style.display = "";
    if (host()) {
      // the dashboard: every player's progress at a glance
      replace(doc, parts.tanks, ...s.players.map((p, i) => h(doc, "div", { class: "tank live" + (p.connected ? "" : " offline") },
        h(doc, "div", { class: "tank-head" }, sprite(doc, "krill", { colour: colourFor(i), scale: 3 }), h(doc, "span", { class: "pname", text: p.name })),
        h(doc, "div", { class: "tank-count", text: String(r.counts[p.id] || 0) }),
        h(doc, "div", { class: "tank-score", text: r.crazy ? "…" : metres((r.points && r.points[p.id]) || 0) }))));
      replace(doc, parts.mine);
    } else {
      replace(doc, parts.tanks);
      const own = r.you;
      if (r.crazy) replace(doc, parts.mine, h(doc, "p", { class: "muted center", text: `${T.round.hidden} · ${T.round.count(own.count)}` }));
      else replace(doc, parts.mine, h(doc, "div", { class: "words" }, ...own.words.map((w) => h(doc, "span", { class: "word" }, `${w.display} `, h(doc, "b", { text: `+${w.gain}` })))),
        h(doc, "p", { class: "muted center", text: T.round.count(own.count) }));
    }
  }

  function renderHost(s, r) {
    if (!host()) { replace(doc, parts.host); return; }
    replace(doc, parts.host,
      r.closed ? h(doc, "button", { class: "primary", type: "button", text: T.round.skip, onclick: () => ctx.send({ type: "skip" }) }) : null,
      h(doc, "button", { type: "button", text: T.final.end, onclick: () => ctx.send({ type: "end" }) }),
      confirmButton(doc, ctx, { label: T.lobby.close, sure: T.lobby.closeSure, onConfirm: () => ctx.send({ type: "close" }) }));
  }

  function tick(now) {
    if (!snap || !parts) return;
    const r = snap.round;
    if (r.closed) {
      parts.timerText.textContent = "";
      parts.bar.style.width = "0%";
      if (r.mode === "many" && tanks.length) popSounds(paintTanks(tanks, r, now, T), r, now);
      return;
    }
    if (now < r.startAt) {
      parts.timerText.textContent = `${T.round.getReady}… ${Math.ceil((r.startAt - now) / 1000)}`;
      parts.bar.style.width = "100%";
    } else if (r.mode === "maxdepth") {
      const left = r.deadline - now;
      parts.timerText.textContent = left > 0 ? `${T.round.timeLeft}: ${clock(left)}` : "⏱";
      parts.bar.style.width = Math.max(0, Math.min(100, (left / (r.deadline - r.startAt)) * 100)) + "%";
    } else if (r.mode === "many") {
      const left = r.endsAt - now;
      parts.timerText.textContent = left > 0 ? `${T.round.timeLeft}: ${clock(left)}` : "⏱";
      parts.bar.style.width = Math.max(0, Math.min(100, (left / (r.endsAt - r.startAt)) * 100)) + "%";
    } else if (r.turn) {
      const left = r.turn.deadline - now;
      parts.timerText.textContent = `${T.round.timeLeft}: ${clock(left)}`;
      parts.bar.style.width = Math.max(0, Math.min(100, (left / (r.turnSeconds * 1000)) * 100)) + "%";
      parts.roundTimer.textContent = r.endKind === "time" ? `${clock(r.endsAt - now)}` : `Ziel: ${metres(r.endDepth)}`;
    }
    applyInputState();
  }

  return { el: root, update, tick, draft: () => input.value, setDraft: (text) => { input.value = text; } };
}

const consumed = (last) => !!last && (last.verdict === "valid" || last.verdict === "offcategory");

// -- the end -----------------------------------------------------------------------------------------------
/** When things happen on the leaderboard, in milliseconds after it appears. */
export const FINAL_TIMING = {
  first: 1300,          // the lowest of the top three is revealed
  gap: 1300,            // then the next one up
  winnerExtra: 1000,    // a longer pause before the winner
  restLead: 800,        // the rest of the ranking starts to appear after the winner
  restGap: 220,         // one row at a time
  count: 900,           // the score counts up over this long
};

/**
 * The leaderboard.  It builds up: a drum roll, then third place, second place, and after a longer pause the
 * winner (with the tadaa), then everybody else a row at a time.  With "reduce motion" switched on in the
 * visitor's system, the whole ranking is shown at once.
 */
export function finalScreen(doc, ctx) {
  const T = ctx.T;
  const timing = FINAL_TIMING;
  const startedAt = ctx.serverNow();
  let lastSnap = null, signature = null;
  let ranking = [], slots = [], schedule = [], restRows = [];
  let winnerAt = Infinity, restStart = Infinity;
  let announced = false;
  let lastT = ctx.reducedMotion() ? Infinity : 0;

  const drum = h(doc, "p", { class: "drumroll", "aria-live": "polite", text: T.final.drumroll });
  const podium = h(doc, "div", { class: "podium" });
  const rest = h(doc, "ol", { class: "ranking rest" });
  const actions = h(doc, "div", { class: "actions" });
  const el = h(doc, "div", { class: "screen final" },
    h(doc, "div", { class: "card center" }, h(doc, "h1", { text: T.final.title }), drum, podium, rest, h(doc, "p", { class: "muted", text: T.final.thanks })), actions);

  function makeSlot(place) {
    const entry = ranking[place];
    const figure = h(doc, "div", { class: "pod-figure" });
    const name = h(doc, "div", { class: "pod-name" });
    const score = h(doc, "div", { class: "pod-score" });
    const block = h(doc, "div", { class: "pod-block", text: String(place + 1) });
    const slot = h(doc, "div", { class: `pod-slot place-${place + 1} veiled` }, figure, name, score, block);
    return { place, entry, el: slot, figure, name, score, block, revealed: false, counted: false };
  }

  function build() {
    const top = ranking.slice(0, 3);
    schedule = [];
    top.map((_, place) => place).reverse().forEach((place, k) => {          // third, second, first
      schedule[place] = timing.first + k * timing.gap + (place === 0 ? timing.winnerExtra : 0);
    });
    winnerAt = top.length ? schedule[0] : Infinity;
    restStart = winnerAt + timing.restLead;
    slots = [1, 0, 2].filter((place) => place < top.length).map(makeSlot);   // on the podium: second, first, third
    replace(doc, podium, ...slots.map((slot) => slot.el));
    restRows = ranking.slice(3).map((entry, i) => h(doc, "li", { class: "rest-row" },
      h(doc, "span", { class: "medal", text: medal(i + 3) }),
      h(doc, "span", { class: "name", text: entry.name }), h(doc, "span", { class: "num", text: metres(entry.total) })));
    replace(doc, rest);
    announced = false;
    drum.className = "drumroll";
    drum.textContent = T.final.drumroll;
    if (!ranking.length) drum.textContent = "";
  }

  function reveal(slot) {
    slot.revealed = true;
    slot.el.className = `pod-slot place-${slot.place + 1} revealed`;
    const index = lastSnap ? Math.max(0, lastSnap.players.findIndex((p) => p.id === slot.entry.id)) : slot.place;
    replace(doc, slot.figure, slot.place === 0 ? sprite(doc, "crown", { scale: 3 }) : null, sprite(doc, "krill", { colour: colourFor(index), scale: 4 }));
    slot.name.textContent = `${medal(slot.place)} ${slot.entry.name}`;
    slot.block.textContent = "";
    if (slot.place === 0) {
      drum.className = "drumroll winner";
      drum.textContent = `${T.final.winner}: ${slot.entry.name}`;
      if (!announced) ctx.sfx.play("winner_tadaa");          // once, and not when the page is merely rebuilt
      announced = true;
    }
  }

  function paint(t) {
    lastT = t;
    for (const slot of slots) {
      const at = schedule[slot.place];
      if (!slot.revealed && t >= at) reveal(slot);
      if (slot.revealed && !slot.counted) {
        const progress = Math.min(1, (t - at) / timing.count);
        slot.score.textContent = metres(Math.round(slot.entry.total * progress));
        if (progress >= 1) slot.counted = true;
      }
    }
    const due = t >= restStart ? 1 + Math.floor((t - restStart) / timing.restGap) : 0;
    while (rest.children.length < Math.min(restRows.length, due)) rest.appendChild(restRows[rest.children.length]);
  }

  function update(snap) {
    lastSnap = snap;
    ranking = (snap.final && snap.final.ranking) || [];
    const sig = JSON.stringify(ranking.map((r) => [r.id, r.name, r.total]));
    if (sig !== signature) { signature = sig; build(); paint(lastT); }
    replace(doc, actions, snap.you.isHost
      ? [h(doc, "button", { class: "primary", type: "button", text: T.final.again, onclick: () => ctx.send({ type: "reset" }) }),
        confirmButton(doc, ctx, { label: T.lobby.close, sure: T.lobby.closeSure, onConfirm: () => ctx.send({ type: "close" }) })]
      : h(doc, "button", { class: "link", type: "button", text: T.lobby.leave, onclick: () => ctx.leave() }));
  }

  /** Show everything at once, silently (used when the page is rebuilt in another form of address). */
  function finish() { announced = true; paint(Infinity); }

  return { el, update, tick: (now) => paint(ctx.reducedMotion() ? Infinity : now - startedAt), finish };
}
