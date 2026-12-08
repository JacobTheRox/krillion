// The credits page: credits.txt, typed out on a typewriter.
//
// Every character is added one at a time in a typewriter font.  At the end of a line the carriage returns
// and the paper moves up one line.  A line of credits.txt that is too long for the paper is broken at a word
// and carried on the next line, just as a typist would do it.
//
// credits.txt is written like a small markdown file:
//     # Title                 centred, in capitals, underlined with =
//     ## Heading              capitals, underlined with -
//     - item                  a bullet (a long one wraps under its first word)
//     plain text              a paragraph, wrapped
//     (blank line)            a blank line
//     **bold**, *italic*, `code` and [text](address) lose their marks (a typewriter has no bold)
//
// Sounds (see sfx.js): typewriter_types.mp3 plays while a line is typed, for as long as the typing takes
// (characters x typing speed), and fades out when the line is done; carriage_returns.mp3 plays between lines.
import { mountAddressBar } from "./address.js";
import { bootAudio } from "./page.js";
import { silentSfx } from "./sfx.js";
import { h } from "./ui.js";

/** How fast the typewriter goes (milliseconds). */
export const TYPING = {
  charMs: 60,        // per character: the typing rate
  returnMs: 450,     // from the end of a line until the next one starts (the carriage and the paper move)
  blankMs: 300,      // a blank line
  startMs: 900,      // before the first line
  fadeMs: 250,       // the typing sound fades out over this long at the end of a line
};

const FALLBACK_COLUMNS = 44;

/** Remove the markdown marks from a piece of text. */
export function plain(text) {
  return text
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

/** Break text into lines of at most `cols` characters, at spaces.  A word longer than a line is cut. */
export function wrap(text, cols, first = "", rest = " ".repeat(first.length)) {
  const out = [];
  let prefix = first, line = "";
  const flush = () => { out.push(prefix + line); prefix = rest; line = ""; };
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > Math.max(1, cols - prefix.length)) {
      if (line) flush();
      const take = Math.max(1, cols - prefix.length);
      out.push(prefix + word.slice(0, take));
      prefix = rest;
      word = word.slice(take);
    }
    if (!line) line = word;
    else if (prefix.length + line.length + 1 + word.length <= cols) line += " " + word;
    else { flush(); line = word; }
  }
  if (line || !out.length) flush();
  return out.map((l) => l.replace(/\s+$/, ""));
}

/** credits.txt -> the lines the typewriter types (strings; "" is a blank line). */
export function formatCredits(source, cols = FALLBACK_COLUMNS) {
  const out = [];
  const blank = () => { if (out.length && out[out.length - 1] !== "") out.push(""); };
  for (const raw of String(source).replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) { blank(); continue; }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const lines = wrap(plain(heading[2]).toUpperCase(), cols);
      const width = Math.max(...lines.map((l) => l.length));
      if (level <= 2) blank();
      for (const l of lines) out.push(level === 1 ? " ".repeat(Math.max(0, Math.floor((cols - l.length) / 2))) + l : l);
      if (level === 1) out.push(" ".repeat(Math.max(0, Math.floor((cols - width) / 2))) + "=".repeat(width));
      if (level === 2) out.push("-".repeat(width));
      if (level <= 2) blank();
    } else if (bullet) out.push(...wrap(plain(bullet[1]), cols, "- ", "  "));
    else out.push(...wrap(plain(line), cols));
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  while (out.length && out[0] === "") out.shift();
  return out;
}

/**
 * Types `lines` into `feed`, one character at a time.  Each line is its own element; when a new one starts,
 * the feed is restarted with the class "moving" (the stylesheet slides the paper up one line).
 */

export function createTypewriter({
  doc,
  feed,
  lines,
  sfx = silentSfx,
  setTimeoutFn = (f, ms) => setTimeout(f, ms),
  clearTimeoutFn = (id) => clearTimeout(id),
  timing = TYPING,
  onDone = () => {},
  keep = 60,
}) {
  let index = 0;
  let typed = 0;
  let timer = null;
  let current = null;
  let stopSound = null;
  let finished = false;
  let stopped = false;

  function cancelTimer() {
    if (timer !== null) {
      clearTimeoutFn(timer);
      timer = null;
    }
  }

  function schedule(fn, ms) {
    cancelTimer();
    timer = setTimeoutFn(() => {
      timer = null;
      if (!stopped && !finished) fn();
    }, ms);
  }

  function stopTypingSound() {
    if (stopSound) {
      stopSound();
      stopSound = null;
    }
  }

  function paperUp() {
    feed.className = "tw-feed";
    void feed.offsetHeight;
    feed.className = "tw-feed moving";
  }

  function addLine() {
    if (current) current.className = "tw-line";

    current = h(doc, "div", {
      class: "tw-line active",
    });

    feed.appendChild(current);

    while (feed.children.length > keep) {
      feed.removeChild(feed.firstChild);
    }

    paperUp();
    return current;
  }

  function done() {
    cancelTimer();
    finished = true;

    if (current) current.className = "tw-line";

    onDone();
  }

  function beginLine() {
    if (index >= lines.length) {
      done();
      return;
    }

    const text = lines[index];

    addLine();
    typed = 0;

    if (!text) {
      endLine();
      return;
    }

    stopSound = sfx.playFor(
      "typewriter_types",
      text.length * timing.charMs,
      timing.fadeMs
    );

    schedule(typeChar, timing.charMs);
  }

  function typeChar() {
    const text = lines[index];

    typed += 1;
    current.textContent = text.slice(0, typed);

    if (typed < text.length) {
      schedule(typeChar, timing.charMs);
    } else {
      endLine();
    }
  }

  function endLine() {
    index += 1;

    if (index >= lines.length) {
      done();
      return;
    }

    // One carriage return, regardless of whether the next line is blank.
    sfx.play("carriage_returns");

    // Blank lines occupy paper space but do not introduce another delay
    // or another carriage-return sound.
    while (index < lines.length && lines[index] === "") {
      addLine();
      index += 1;
    }

    if (index >= lines.length) {
      done();
      return;
    }

    schedule(beginLine, timing.returnMs);
  }

  function clearPaper() {
    while (feed.firstChild) {
      feed.removeChild(feed.firstChild);
    }
    current = null;
    feed.className = "tw-feed";
  }

  return {
    start() {
      cancelTimer();
      stopTypingSound();

      index = 0;
      typed = 0;
      finished = false;
      stopped = false;

      clearPaper();
      schedule(beginLine, timing.startMs);
    },

    skip() {
      if (finished || stopped) return;

      cancelTimer();
      stopTypingSound();

      if (current && index < lines.length) {
        current.textContent = lines[index];
      }

      index += current && index < lines.length ? 0 : 0;

      // Display every remaining line.
      while (index < lines.length) {
        const line = addLine();
        line.textContent = lines[index];
        index += 1;
      }

      feed.className = "tw-feed";
      done();
    },

    stop() {
      cancelTimer();
      stopTypingSound();
      stopped = true;
    },

    isDone: () => finished,
  };
}


// -- the page ------------------------------------------------------------------------------------------------------
async function loadCredits() {
  for (const name of ["credits.txt", "credits.md"]) {                  // either name works
    try {
      const reply = await fetch(name);
      if (reply.ok) return await reply.text();
    } catch { /* try the next one */ }
  }
  return null;
}

/** How many typewriter characters fit across the paper in this browser. */
function measureColumns(doc, paper) {
  try {
    const probe = h(doc, "span", { class: "tw-probe", text: "0".repeat(20) });
    paper.appendChild(probe);
    const charWidth = probe.getBoundingClientRect().width / 20;
    paper.removeChild(probe);
    const style = globalThis.getComputedStyle ? getComputedStyle(paper) : null;
    const inner = paper.clientWidth - (style ? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) : 0);
    const cols = Math.floor(inner / charWidth);
    return Number.isFinite(cols) && cols > 0 ? Math.max(20, Math.min(60, cols)) : FALLBACK_COLUMNS;
  } catch { return FALLBACK_COLUMNS; }
}

if (typeof document !== "undefined" && document.getElementById("typewriter")) {
  const target = document.getElementById("typewriter");
  let sfx = silentSfx;
  try {
    mountAddressBar(document, window.localStorage);
    sfx = bootAudio({ doc: document, win: window, storage: window.localStorage, scene: "credits" }).sfx;      // no music here; the buttons mute the typewriter
  } catch { /* the page works without them */ }

  const feed = h(document, "div", { class: "tw-feed" });
  const paper = h(document, "div", { class: "tw-paper" }, h(document, "div", { class: "tw-window", "aria-hidden": "true" }, feed));
  const readable = h(document, "div", { class: "sr-only" });                       // the whole text at once, for screen readers
  const action = h(document, "button", { class: "small", type: "button", text: "Überspringen" });
  const machine = h(document, "div", { class: "tw-machine" }, h(document, "div", { class: "tw-roller" }), h(document, "div", { class: "tw-keys" }, action));
  target.appendChild(h(document, "div", { class: "typewriter" }, paper, machine, readable));

  loadCredits().then((source) => {
    if (source === null) { paper.textContent = "Die Credits konnten nicht geladen werden."; return; }
    const lines = formatCredits(source, measureColumns(document, paper));
    readable.textContent = lines.join("\n");
    const writer = createTypewriter({ doc: document, feed, lines, sfx, onDone: () => { action.textContent = "Noch einmal"; } });
    action.addEventListener("click", () => {
      if (writer.isDone()) { action.textContent = "Überspringen"; writer.start(); } else writer.skip();
    });
    writer.start();
  });
}
