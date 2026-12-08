import { startApp } from "./app.js";
import { SERVER_URL } from "./config.js";
import { bootAudio } from "./page.js";

// Sound effects, the click sound and the music buttons (see sfx.js, music.js and playMusic.js).
// If anything about sound goes wrong the game still starts: these only add to it.
let audio = {};
try { audio = bootAudio({ doc: document, win: window, storage: window.localStorage }); } catch { /* play without sound */ }

startApp({
  doc: document,
  root: document.getElementById("app"),
  storage: window.localStorage,
  fetchFn: (...args) => fetch(...args),
  WebSocketCtor: WebSocket,
  base: SERVER_URL.replace(/\/+$/, ""),
  location: window.location,
  win: window,
  navigatorObj: navigator,
  sfx: audio.sfx,
  music: audio.music,
});
