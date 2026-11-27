// A tiny helper for building page elements, plus number/time formatting.

/** h("div", { class: "card", onclick: fn, style: { width: "10px" } }, "text", child, ...) */
export function h(doc, tag, attrs = {}, ...children) {
  const el = doc.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key === "style") Object.assign(el.style, value);
    else if (key === "value") el.value = value;
    else if (key === "checked") el.checked = !!value;
    else if (key === "disabled") el.disabled = !!value;
    else if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  append(doc, el, children);
  return el;
}

export function append(doc, el, children) {
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.appendChild(typeof child === "object" ? child : doc.createTextNode(String(child)));
  }
}

export function replace(doc, el, ...children) {
  while (el.firstChild) el.removeChild(el.firstChild);
  append(doc, el, children);
}

/** 83000 -> "1:23" */
export function clock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export const metres = (n) => `${Math.round(n).toLocaleString("de-DE")} m`;

export const medal = (index) => ["🥇", "🥈", "🥉"][index] || `${index + 1}.`;
