// The screens.  Each screen function returns { el, update(snapshot), tick(serverNowMs) }:
//   update() is called whenever a new snapshot arrives, tick() about ten times a second.
import { SETTINGS_LABELS } from "./strings.js";
import { clock, h, medal, metres, replace } from "./ui.js";

const randomId = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());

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
    h(doc, "h1", { text: T.appName }),
    h(doc, "h2", { text: T.join.title }),
    codeInput, nameInput, error, button);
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
  const el = h(doc, "div", { class: "screen join" }, form, hostLink);
  return { el, update() {}, tick() {}, setError(text) { error.textContent = text || ""; } };
}

export function hostSetupScreen(doc, ctx, { name = "" } = {}) {
  const T = ctx.T;
  const error = h(doc, "div", { class: "error", role: "alert" });
  const keyInput = h(doc, "input", { type: "password", placeholder: T.host.key, autocomplete: "off", "aria-label": T.host.key });
  const nameInput = h(doc, "input", { type: "text", maxlength: 16, value: name, placeholder: T.host.name, "aria-label": T.host.name });
  const plays = h(doc, "input", { type: "checkbox", checked: true });
  const button = h(doc, "button", { class: "primary", type: "submit", text: T.host.create });
  const form = h(doc, "form", { class: "card" },
    h(doc, "h2", { text: T.host.title }), keyInput, nameInput,
    h(doc, "label", { class: "check" }, plays, " ", T.host.plays), error, button);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!keyInput.value || (plays.checked && !nameInput.value.trim())) { error.textContent = T.errors.name_required; return; }
    error.textContent = "";
    button.disabled = true;
    const problem = await ctx.createRoom({ hostKey: keyInput.value, name: nameInput.value.trim(), hostPlays: plays.checked });
    button.disabled = false;
    if (problem) error.textContent = problem;
  });
  const back = h(doc, "button", { class: "link", type: "button", text: T.host.back, onclick: () => ctx.showJoin() });
  return { el: h(doc, "div", { class: "screen join" }, form, back), update() {}, tick() {} };
}

// -- the lobby ---------------------------------------------------------------------------------------
export function lobbyScreen(doc, ctx) {
  const T = ctx.T;
  const codeBox = h(doc, "div", { class: "room-code", "aria-label": T.lobby.code });
  const link = h(doc, "div", { class: "muted small" });
  const players = h(doc, "ul", { class: "players" });
  const info = h(doc, "div", { class: "muted" });
  const errorBox = h(doc, "div", { class: "error", role: "alert" });
  const actions = h(doc, "div", { class: "actions" });
  const settingsBox = h(doc, "div", { class: "settings" });

  // controls (only the host can use them; everybody else sees a read-only summary)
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
  select("mode", [["maxdepth", T.mode.maxdepth], ["alternator", T.mode.alternator]]);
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
  const eligible = h(doc, "input", { type: "checkbox" });
  eligible.addEventListener("change", () => ctx.send({ type: "settings", settings: { alternatorOnlyEligible: eligible.checked } }));
  addRow("alternatorOnlyEligible", eligible);
  const summary = h(doc, "div", { class: "summary" });
  const modeHelp = h(doc, "p", { class: "muted" });

  const el = h(doc, "div", { class: "screen lobby" },
    h(doc, "div", { class: "card center" }, h(doc, "div", { class: "muted", text: T.lobby.code }), codeBox, link),
    h(doc, "div", { class: "card" }, h(doc, "h2", { text: T.lobby.players }), players),
    h(doc, "div", { class: "card" }, modeHelp, settingsBox, summary, info),
    errorBox, actions);

  function update(snap) {
    const host = snap.you.isHost;
    codeBox.textContent = snap.code;
    link.textContent = ctx.joinLink(snap.code);
    replace(doc, players, ...snap.players.map((p) => h(doc, "li", { class: p.connected ? "" : "offline" },
      h(doc, "span", { class: "dot" + (p.connected ? " on" : "") }), p.name, p.isHost ? h(doc, "span", { class: "tag", text: T.lobby.host }) : null,
      host && p.id !== snap.you.id ? h(doc, "button", { class: "small", type: "button", text: T.lobby.kick, onclick: () => ctx.send({ type: "kick", playerId: p.id }) }) : null)));
    const s = snap.settings;
    for (const [key, input] of Object.entries(inputs)) {
      if (doc.activeElement === input) continue;
      if (input.type === "checkbox") input.checked = !!s[key]; else input.value = s[key];
      input.disabled = !host;
    }
    const alt = s.mode === "alternator";
    const show = { mode: true, rounds: true, difficultyMin: true, difficultyMax: true, maxPlayers: true, strictness: true,
      promptSeconds: !alt, turnSeconds: alt, endKind: alt, endSeconds: alt && s.endKind === "time", endDepth: alt && s.endKind === "depth",
      maxSeconds: alt && s.endKind === "depth", alternatorOnlyEligible: alt };
    for (const [key, row] of Object.entries(rows)) row.style.display = show[key] ? "" : "none";
    modeHelp.textContent = T.modeHelp[s.mode];
    info.textContent = snap.lobby.total === 0 ? T.lobby.noLists : T.lobby.lists(snap.lobby.matching, snap.lobby.total);
    replace(doc, actions,
      host ? h(doc, "button", { class: "primary", type: "button", text: T.lobby.start, onclick: () => ctx.send({ type: "start" }) }) : h(doc, "div", { class: "muted", text: T.lobby.waiting }),
      host ? h(doc, "button", { type: "button", text: snap.locked ? T.lobby.unlock : T.lobby.lock, onclick: () => ctx.send({ type: "lock", locked: !snap.locked }) }) : h(doc, "button", { type: "button", class: "link", text: T.lobby.leave, onclick: () => ctx.leave() }));
  }
  return { el, update, tick() {}, showError(text) { errorBox.textContent = text || ""; } };
}

// -- a round (both modes) ----------------------------------------------------------------------------------
export function roundScreen(doc, ctx) {
  const T = ctx.T;
  let builtKey = null;
  let parts = null;
  let snap = null;
  let pending = null;
  let lastSeen = null;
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
    if (!text || !snap || send.disabled) return;
    const id = randomId();
    pending = { id, text };
    send.disabled = true;
    ctx.sendAnswer(id, text, snap.round.index);
    ctx.later(() => { send.disabled = false; applyInputState(); }, 4000);
  });

  function build(round) {
    const alt = round.mode === "alternator";
    parts = {
      title: h(doc, "div", { class: "round-title" }),
      list: h(doc, "h1", { class: "category" }),
      timerText: h(doc, "div", { class: "timer-text" }),
      bar: h(doc, "div", { class: "bar-fill" }),
      feedback: h(doc, "div", { class: "feedback", "aria-live": "polite" }),
      status: h(doc, "div", { class: "muted center" }),
      chips: h(doc, "div", { class: "chips" }),
      lanes: h(doc, "div", { class: "lanes" }),
      log: h(doc, "ul", { class: "log" }),
      banner: h(doc, "div", { class: "banner" }),
      roundTimer: h(doc, "div", { class: "muted center" }),
      results: h(doc, "div", { class: "card results" }),
      host: h(doc, "div", { class: "actions" }),
    };
    const timer = h(doc, "div", { class: "timer" }, parts.timerText, h(doc, "div", { class: "bar" }, parts.bar));
    replace(doc, root,
      h(doc, "div", { class: "card center" }, parts.title, parts.list, h(doc, "p", { class: "muted small", text: T.modeHelp[round.mode] })),
      timer,
      alt ? parts.banner : null,
      alt ? parts.lanes : parts.chips,
      form,
      parts.feedback, parts.status, alt ? parts.roundTimer : null, alt ? parts.log : null,
      parts.results, parts.host);
  }

  function applyInputState() {
    if (!snap) return;
    const r = snap.round;
    const now = ctx.serverNow();
    let can = false;
    if (snap.you.playing && !r.closed && now >= r.startAt) {
      if (r.mode === "maxdepth") can = now < r.deadline && !consumed(r.you.last);
      else can = r.turn && r.turn.pid === snap.you.id;
    }
    input.disabled = !can;
    keys.style.display = snap.you.playing && !r.closed ? "" : "none";
    form.style.display = snap.you.playing && !r.closed ? "" : "none";
    if (!send.disabled || !pending) send.disabled = !can;
  }

  function showFeedback(r) {
    const last = r.you.last;
    const f = T.feedback;
    if (!last) { parts.feedback.textContent = ""; return; }
    let text = "";
    let kind = "bad";
    if (last.verdict === "valid") {
      text = f.valid(last.display || last.text, last.gain);
      kind = "good";
      if (last.corrected) text += "  ·  " + f.corrected(last.corrected);
    } else if (last.verdict === "unknown") { text = f.unknown; kind = "info"; }
    else if (last.verdict === "nearmiss") { text = f.nearmiss; kind = "info"; }
    else text = f[last.verdict] || f.offcategory;
    parts.feedback.className = "feedback " + kind;
    parts.feedback.textContent = text;
    const key = (last.id ?? "timeout") + "|" + last.verdict + "|" + (r.log ? r.log.length : 0);
    if (key !== lastSeen) {
      lastSeen = key;
      if (pending && last.id === pending.id) {
        send.disabled = false;
        if (last.verdict === "unknown" || last.verdict === "nearmiss") { input.focus(); if (input.select) input.select(); }
        else input.value = "";
        pending = null;
      }
    }
  }

  function update(next) {
    snap = next;
    const r = next.round;
    const key = `${r.mode}-${r.index}`;
    if (key !== builtKey) { builtKey = key; build(r); pending = null; lastSeen = null; input.value = ""; send.disabled = false; }
    parts.title.textContent = T.round.round(r.index + 1, r.total);
    parts.list.textContent = r.list.name;
    showFeedback(r);
    if (r.mode === "maxdepth") renderMaxDepth(next, r); else renderAlternator(next, r);
    renderHost(next, r);
    applyInputState();
  }

  function renderMaxDepth(s, r) {
    replace(doc, parts.chips, ...s.players.map((p) => h(doc, "span", { class: "chip" + (r.answered.includes(p.id) ? " done" : "") + (p.connected ? "" : " offline") },
      p.name, r.answered.includes(p.id) ? " ✓" : "")));
    parts.status.textContent = s.you.playing ? (consumed(r.you.last) ? T.round.answered : "") : T.round.spectating;
    if (r.closed && r.results) {
      const rows = [...r.results].sort((a, b) => b.gain - a.gain);
      const totals = Object.fromEntries(s.players.map((p) => [p.id, p.total]));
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
    const names = Object.fromEntries(s.players.map((p) => [p.id, p]));
    const max = Math.max(0, ...Object.values(r.depths));
    const scale = r.endKind === "depth" ? r.endDepth : Math.max(1000, max * 1.25);
    replace(doc, parts.lanes, ...r.order.map((id) => {
      const p = names[id] || { name: "?", connected: false };
      const depth = r.depths[id] || 0;
      const top = Math.min(1, depth / scale) * 86;
      const active = r.turn && r.turn.pid === id;
      return h(doc, "div", { class: "lane" + (active ? " active" : "") + (id === s.you.id ? " you" : "") + (p.connected ? "" : " offline") },
        h(doc, "div", { class: "track" }, h(doc, "div", { class: "marker", style: { top: top + "%" }, text: (p.name || "?").slice(0, 1).toUpperCase() })),
        h(doc, "div", { class: "lane-name", text: p.name }), h(doc, "div", { class: "lane-depth", text: metres(depth) }));
    }));
    replace(doc, parts.log, ...[...r.log].reverse().map((e) => h(doc, "li", { class: e.verdict === "valid" ? "good" : "bad" },
      `${e.name}: `, e.verdict === "valid" ? `${e.display || e.text}  +${e.gain} m` : (e.verdict === "skipped" ? T.feedback.skipped : (e.text ? e.text + " – " : "") + (T.feedback[e.verdict] || e.verdict)))));
    if (r.closed && r.result) {
      const ranking = [...r.order].sort((a, b) => (r.depths[b] || 0) - (r.depths[a] || 0));
      replace(doc, parts.results, h(doc, "h2", { text: T.round.results }), h(doc, "p", { class: "muted", text: T.round.reasons[r.result.reason] || "" }),
        h(doc, "table", {}, ...ranking.map((id, i) => h(doc, "tr", {}, h(doc, "td", { text: medal(i) }), h(doc, "td", { text: names[id]?.name || "?" }),
          h(doc, "td", { class: "num", text: metres(r.depths[id] || 0) })))));
      parts.results.style.display = "";
    } else parts.results.style.display = "none";
    parts.status.textContent = s.you.playing ? "" : T.round.spectating;
    const turnName = r.turn ? (names[r.turn.pid]?.name || "?") : "";
    parts.banner.textContent = r.closed ? "" : (r.turn && r.turn.pid === s.you.id ? T.round.yourTurn : T.round.turnOf(turnName));
    parts.banner.className = "banner" + (r.turn && r.turn.pid === s.you.id && !r.closed ? " mine" : "");
  }

  function renderHost(s, r) {
    if (!s.you.isHost) { replace(doc, parts.host); return; }
    replace(doc, parts.host,
      r.closed ? h(doc, "button", { class: "primary", type: "button", text: T.round.skip, onclick: () => ctx.send({ type: "skip" }) }) : null,
      h(doc, "button", { type: "button", class: "link", text: T.final.end, onclick: () => ctx.send({ type: "end" }) }));
  }

  function tick(now) {
    if (!snap || !parts) return;
    const r = snap.round;
    const alt = r.mode === "alternator";
    if (r.closed) { parts.timerText.textContent = ""; parts.bar.style.width = "0%"; return; }
    if (now < r.startAt) {
      const n = Math.ceil((r.startAt - now) / 1000);
      parts.timerText.textContent = `${T.round.getReady}… ${n}`;
      parts.bar.style.width = "100%";
    } else if (!alt) {
      const left = r.deadline - now;
      parts.timerText.textContent = left > 0 ? `${T.round.timeLeft}: ${clock(left)}` : "⏱";
      parts.bar.style.width = Math.max(0, Math.min(100, (left / (r.deadline - r.startAt)) * 100)) + "%";
    } else if (r.turn) {
      const left = r.turn.deadline - now;
      const span = snap.settings.turnSeconds * 1000;
      parts.timerText.textContent = `${T.round.timeLeft}: ${clock(left)}`;
      parts.bar.style.width = Math.max(0, Math.min(100, (left / span) * 100)) + "%";
      parts.roundTimer.textContent = r.endKind === "time" ? `${clock(r.endsAt - now)}` : `Ziel: ${metres(r.endDepth)}`;
    }
    applyInputState();
  }

  return { el: root, update, tick };
}

const consumed = (last) => !!last && (last.verdict === "valid" || last.verdict === "offcategory");

// -- the end -----------------------------------------------------------------------------------------------
export function finalScreen(doc, ctx) {
  const T = ctx.T;
  const list = h(doc, "ol", { class: "ranking" });
  const actions = h(doc, "div", { class: "actions" });
  const el = h(doc, "div", { class: "screen final" },
    h(doc, "div", { class: "card center" }, h(doc, "h1", { text: T.final.title }), list, h(doc, "p", { class: "muted", text: T.final.thanks })), actions);
  function update(snap) {
    const ranking = (snap.final && snap.final.ranking) || [];
    replace(doc, list, ...ranking.map((r, i) => h(doc, "li", { class: i === 0 ? "winner" : "" }, h(doc, "span", { class: "medal", text: medal(i) }), h(doc, "span", { class: "name", text: r.name }), h(doc, "span", { class: "num", text: metres(r.total) }))));
    replace(doc, actions, snap.you.isHost ? h(doc, "button", { class: "primary", type: "button", text: T.final.again, onclick: () => ctx.send({ type: "reset" }) }) : h(doc, "button", { class: "link", type: "button", text: T.lobby.leave, onclick: () => ctx.leave() }));
  }
  return { el, update, tick() {} };
}
