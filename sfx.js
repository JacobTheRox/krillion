// Sound effects: short .mp3 files from the sfx folder next to index.html.
//
//   bubble_1.mp3          an answer is accepted (Sei Am Tiefsten!, So Viele Wie Möglich), and shared words pop in crazy mode
//   bubble_2.mp3          players descend into the depths
//   bubble_3.mp3          a round has ended and the results are on their way
//   button_click.mp3      any button is pressed
//   winner_tadaa.mp3      the winner is announced
//   typewriter_types.mp3  the credits: plays while a line is typed, then fades out
//   carriage_returns.mp3  the credits: between two lines
//
// The files are not part of the game: add the ones you have to the folder, under exactly these names.  A file
// that is missing is simply never played (the browser reports the error once and the game goes on).  Nothing
// here ever throws, so the game works with no sound files at all.
//
// The folder is called "sfx", without a dot: GitHub Pages does not publish folders whose names start with a
// dot unless the site has a .nojekyll file.  To use another name, change SFX_FOLDER (one line, below).

export const SFX_FOLDER = "sfx/";
export const SFX_NAMES = ["bubble_1", "bubble_2", "bubble_3", "button_click", "winner_tadaa", "typewriter_types", "carriage_returns"];

const VOLUMES = { button_click: 0.5, typewriter_types: 0.7, carriage_returns: 0.8 };

/**
 * @param {object} o
 *   AudioCtor      the browser's Audio (omit it and nothing is played, as in the automated tests)
 *   setTimeoutFn / clearTimeoutFn / setIntervalFn / clearIntervalFn   injectable timers
 */
export function createSfx(o = {}) {
  const AudioCtor = o.AudioCtor || (typeof Audio !== "undefined" ? Audio : null);
  const setTimeoutFn = o.setTimeoutFn || ((fn, ms) => setTimeout(fn, ms));
  const clearTimeoutFn = o.clearTimeoutFn || ((id) => clearTimeout(id));
  const setIntervalFn = o.setIntervalFn || ((fn, ms) => setInterval(fn, ms));
  const clearIntervalFn = o.clearIntervalFn || ((id) => clearInterval(id));
  const folder = o.folder || SFX_FOLDER;
  const missing = new Set();
  const protos = new Map();
  const live = new Set();
  let muted = !!o.muted;

  const volumeOf = (name, scale = 1) => Math.max(0, Math.min(1, (VOLUMES[name] ?? 1) * scale));

  function proto(name) {
    if (!AudioCtor || missing.has(name)) return null;
    let audio = protos.get(name);
    if (!audio) {
      try {
        audio = new AudioCtor(`${folder}${name}.mp3`);
        audio.preload = "auto";
        if (audio.addEventListener) audio.addEventListener("error", () => missing.add(name));
        protos.set(name, audio);
      } catch { missing.add(name); return null; }
    }
    return audio;
  }

  /** Start a copy of the clip (so sounds can overlap).  Returns the audio element, or null if nothing plays. */
  function start(name, { volume = 1, loop = false } = {}) {
    const base = proto(name);
    if (!base) return null;
    try {
      const audio = base.cloneNode ? base.cloneNode(true) : new AudioCtor(base.src);
      if (audio.addEventListener) audio.addEventListener("error", () => missing.add(name));
      audio.volume = volumeOf(name, volume);
      audio.loop = loop;
      audio.muted = muted;
      live.add(audio);
      const done = () => live.delete(audio);
      if (audio.addEventListener) audio.addEventListener("ended", done);
      const promise = audio.play();
      if (promise && promise.catch) promise.catch(() => { done(); });      // blocked until the first tap, or unsupported
      return audio;
    } catch { return null; }
  }

  function play(name, options) {
    if (muted) return null;
    return start(name, options);
  }

  /**
   * Play a clip for `ms` milliseconds (looping it if it is shorter), then fade it out over `fadeMs`.
   * Returns stop(), which ends it at once.
   */
  function playFor(name, ms, fadeMs = 250) {
    if (muted) return () => {};
    const audio = start(name, { loop: true });
    if (!audio) return () => {};
    let fade = null, timer = null, stopped = false;
    const full = audio.volume;
    const end = () => {
      if (stopped) return;
      stopped = true;
      if (timer !== null) clearTimeoutFn(timer);
      if (fade !== null) clearIntervalFn(fade);
      try { audio.pause(); } catch { /* ignore */ }
      live.delete(audio);
    };
    timer = setTimeoutFn(() => {
      if (stopped) return;
      const steps = Math.max(1, Math.round(fadeMs / 30));
      let step = 0;
      fade = setIntervalFn(() => {
        step += 1;
        try { audio.volume = Math.max(0, full * (1 - step / steps)); } catch { /* ignore */ }
        if (step >= steps) end();
      }, 30);
    }, Math.max(0, ms - fadeMs));
    return end;
  }

  function setMuted(value) {
    muted = !!value;
    for (const audio of live) { try { audio.muted = muted; } catch { /* ignore */ } }
  }

  function stopAll() {
    for (const audio of [...live]) { try { audio.pause(); } catch { /* ignore */ } live.delete(audio); }
  }

  return {
    play, playFor, setMuted, stopAll,
    isMuted: () => muted,
    isMissing: (name) => missing.has(name),
  };
}

/** A sfx object that does nothing: used where no sound is wanted (and in the automated tests). */
export const silentSfx = { play: () => null, playFor: () => () => {}, setMuted() {}, stopAll() {}, isMuted: () => false, isMissing: () => true };

/** button_click.mp3 for every button on the page (one listener, so buttons made later are covered too). */
export function installClickSound(doc, sfx) {
  doc.addEventListener("click", (event) => {
    const target = event && event.target;
    const button = target && target.closest ? target.closest("button") : null;
    if (button && !button.disabled) sfx.play("button_click");
  }, true);
}
