// Plays the background music chosen in music.js, and draws the pause / mute / skip buttons at the bottom right.
//
// The music is a YouTube video (so no song is ever stored in the repository).  A YouTube player is placed
// off to one side at 1 x 1 pixel, with its picture invisible, and the page controls it through YouTube's
// IFrame API.  Whenever a new situation begins (the menu, the lobby, a round of a mode, the leaderboard, the
// changelog page) one track is picked at random from that situation's list in music.js.  Staying in the same
// situation (the next round of the same mode) keeps the same track playing.
//
// Everything here is optional: no links, a broken link, a video that cannot be embedded, no internet, a
// blocked YouTube - the game carries on and that situation is just silent.  Nothing in this file throws.
//
// Browsers do not allow sound before the visitor has touched the page, so the first track starts muted and
// is un-muted by the first tap, click or key press.
import * as TRACKS from "./music.js";
import { h, replace } from "./ui.js";
import { sprite } from "./sprites.js";
import { T } from "./strings.js";

/** The situation (scene) names the game uses, and the list in music.js that belongs to each. */
export const SCENE_LISTS = {
  menu: "menuMusic",
  lobby: "lobbyMusic",
  changelog: "changelogMusic",
  maxdepth: "seiAmTiefstenMusic",
  alternator: "heißeKartoffelMusic",
  many: "soVielWieMöglichMusic",
  leaderboard: "leaderboardMusic",
  credits: "creditsMusic"
};

export const STORAGE_KEY = "krillion.audio";
const VOLUME = 35;

/** The 11-character video id of a YouTube address (watch, youtu.be, embed, shorts) or of a bare id; null if none. */
export function videoId(text) {
  if (typeof text !== "string") return null;
  const value = text.trim();
  const found = /(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(value);
  if (found) return found[1];
  return /^[A-Za-z0-9_-]{11}$/.test(value) ? value : null;
}

/** The playable video ids of a scene: names from music.js are looked up in section 2, anything unusable is dropped. */
export function tracksForScene(scene, source = TRACKS) {
  const list = source[SCENE_LISTS[scene]];
  if (!Array.isArray(list)) return [];
  const ids = [];
  for (const name of list) {
    const value = typeof source[name] === "string" ? source[name] : name;
    const id = videoId(value);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function loadYouTubeApi(win, doc) {
  if (win.YT && win.YT.Player) return Promise.resolve(win.YT);
  return new Promise((resolve, reject) => {
    const previous = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => { try { if (previous) previous(); } catch { /* ignore */ } resolve(win.YT); };
    const script = doc.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => reject(new Error("YouTube could not be loaded"));
    (doc.head || doc.body).appendChild(script);
  });
}

/**
 * @param {object} o
 *   doc, win, storage   the page (win needs YT or the ability to load it)
 *   sfx                 the sound effects, so that "mute" silences them as well
 *   source              the music.js module (replaced in tests)
 *   loadApi             () => Promise<YT>   (replaced in tests)
 *   random              () => number in [0, 1)
 */
export function createMusic(o) {
  const { doc, win, storage, sfx } = o;
  const source = o.source || TRACKS;
  const random = o.random || Math.random;
  const loadApi = o.loadApi || (() => loadYouTubeApi(win, doc));
  const L = T.audio;

  let prefs = { muted: false, paused: false };
  try { Object.assign(prefs, JSON.parse((storage && storage.getItem(STORAGE_KEY)) || "{}")); } catch { /* keep the defaults */ }
  const savePrefs = () => { try { if (storage) storage.setItem(STORAGE_KEY, JSON.stringify({ muted: !!prefs.muted, paused: !!prefs.paused })); } catch { /* ignore */ } };

  let scene = null, pool = [], current = null, pending = null;
  let player = null, ready = false, creating = false, failed = false, playing = false, gestured = false;
  const broken = new Set();
  if (sfx) sfx.setMuted(prefs.muted);

  // ---- the buttons
  const pauseButton = h(doc, "button", { class: "audio-btn", type: "button", onclick: () => togglePause() });
  const muteButton = h(doc, "button", { class: "audio-btn", type: "button", onclick: () => toggleMute() });
  const skipButton = h(doc, "button", { class: "audio-btn", type: "button", onclick: () => skip() });
  const holder = h(doc, "div", { class: "yt-holder", "aria-hidden": "true" }, h(doc, "div", { class: "yt-target" }));
  const el = h(doc, "div", { class: "audio-panel", role: "group", "aria-label": L.group }, pauseButton, muteButton, skipButton, holder);

  const live = () => pool.filter((id) => !broken.has(id));

  function paint() {
    const hasMusic = live().length > 0;
    const showPlay = prefs.paused;
    replace(doc, pauseButton, sprite(doc, showPlay ? "play" : "pause", { scale: 2 }));
    pauseButton.setAttribute("aria-label", showPlay ? L.resume : L.pause);
    pauseButton.setAttribute("title", showPlay ? L.resume : L.pause);
    pauseButton.disabled = !hasMusic;
    replace(doc, muteButton, sprite(doc, prefs.muted ? "muted" : "speaker", { scale: 2 }));
    muteButton.setAttribute("aria-label", prefs.muted ? L.unmute : L.mute);
    muteButton.setAttribute("title", prefs.muted ? L.unmute : L.mute);
    replace(doc, skipButton, sprite(doc, "skip", { scale: 2 }));
    skipButton.setAttribute("aria-label", L.skip);
    skipButton.setAttribute("title", L.skip);
    skipButton.disabled = live().length < 2;          // a one-track list has nothing to skip to
  }

  // ---- the player
  const call = (method, ...args) => { try { return player && player[method] ? player[method](...args) : undefined; } catch { return undefined; } };

  function applySound() {
    if (!ready) return;
    call("setVolume", VOLUME);
    if (prefs.muted || !gestured) call("mute"); else call("unMute");
  }

  function startPending() {
    if (!ready || pending === null) return;
    const id = pending;
    pending = null;
    applySound();
    call(prefs.paused ? "cueVideoById" : "loadVideoById", id);
  }

  function makePlayer() {
    if (player || creating || failed) return;
    creating = true;
    Promise.resolve().then(loadApi).then((YT) => {
      const target = holder.firstChild;
      player = new YT.Player(target, {
        width: 1, height: 1,
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, modestbranding: 1, playsinline: 1, rel: 0, iv_load_policy: 3,
          origin: win.location && win.location.origin },
        events: {
          onReady: () => { ready = true; startPending(); paint(); },
          onStateChange: (event) => onState(event && event.data),
          onError: () => onError(),
        },
      });
    }).catch(() => { failed = true; paint(); });
  }

  function onState(state) {
    playing = state === 1;
    if (state === 0) next(true);                       // the track ended
  }

  function onError() {                                 // not embeddable, removed, private ...: leave it out
    if (current) broken.add(current);
    if (live().length) next(false); else { current = null; playing = false; }
    paint();
  }

  function choose(excludeCurrent) {
    const options = live().filter((id) => !(excludeCurrent && id === current));
    const from = options.length ? options : live();
    return from.length ? from[Math.min(from.length - 1, Math.floor(random() * from.length))] : null;
  }

  function play(id) {
    current = id;
    if (id === null) return;
    pending = id;
    if (ready) startPending(); else makePlayer();
  }

  function next(ended) {
    const id = choose(true);
    if (id === null) return;
    if (id === current && ended && ready) { call("seekTo", 0, true); call("playVideo"); return; }   // a one-track list repeats
    play(id);
  }

  // ---- what the page calls
  function setScene(name) {
    if (!name || name === scene) return;
    scene = name;
    pool = tracksForScene(name, source);
    const id = choose(false);
    if (id === null) {                                  // nothing to play here: stop whatever played before
      current = null; pending = null; playing = false;
      if (ready) call("stopVideo");
    } else play(id);
    paint();
  }

  function togglePause() {
    if (!live().length) return;
    prefs.paused = !prefs.paused;
    savePrefs();
    if (prefs.paused) call("pauseVideo");
    else if (current) { if (ready && playing === false && !pending) call("playVideo"); }
    paint();
  }

  function toggleMute() {
    prefs.muted = !prefs.muted;
    savePrefs();
    if (sfx) sfx.setMuted(prefs.muted);
    applySound();
    paint();
  }

  function skip() {
    if (live().length < 2) return;
    const id = choose(true);
    if (id !== null) { prefs.paused = false; savePrefs(); play(id); paint(); }
  }

  function onGesture() {
    if (gestured) return;
    gestured = true;
    applySound();
    if (ready && current && !prefs.paused && !playing) call("playVideo");
  }
  for (const type of ["pointerdown", "keydown", "touchstart", "click"]) doc.addEventListener(type, onGesture);

  paint();
  return {
    el, setScene, togglePause, toggleMute, skip,
    state: () => ({ scene, pool: [...pool], current, paused: prefs.paused, muted: prefs.muted, playing }),
  };
}

/** A music controller that does nothing: for the automated tests and any page without music. */
export const silentMusic = { el: null, setScene() {}, togglePause() {}, toggleMute() {}, skip() {}, state: () => ({}) };
