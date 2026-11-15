import { startApp } from "./app.js";
import { SERVER_URL } from "./config.js";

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
});
