// Pixel art, drawn with CSS box-shadows: every pixel is one shadow of a tiny square, so it stays
// perfectly crisp at any size and needs no image files.

export const PLAYER_COLOURS = ["#c27a63", "#cfa94e", "#7e9a62", "#5b8a8a", "#8a6f86", "#a9c4bd", "#a65d4b", "#d8cba6"];
export const colourFor = (index) => PLAYER_COLOURS[((index % PLAYER_COLOURS.length) + PLAYER_COLOURS.length) % PLAYER_COLOURS.length];

// . = nothing, o = outline, a = main colour, b = light, c = dark, e = eye, p/s = potato, r/y = flame, w = water, g = gold
const ART = {
  krill: [
    "....ooooo....",
    "..ooaaaaaoo..",
    ".oaaabbbaaao.",
    "oaaaaaaaaaeoo",
    "oaaacaaaaaaoo",
    ".oocc.occ.oo.",
    "..o.o..o.o...",
  ],
  potato: [
    "...oooo...",
    ".oopppppo.",
    "oppsppppso",
    "opppppspoo",
    "oppsppppo.",
    ".oppppppo.",
    "..oooooo..",
  ],
  flame: [
    "..r...",
    ".rry..",
    ".rryy.",
    "rryyyr",
    "rryyyr",
    ".rrrr.",
  ],
  bubble: [
    ".wwww.",
    "w....w",
    "w.ww.w",
    "w....w",
    ".wwww.",
  ],
  crown: [
    "g.g.g.g.g",
    "ggggggggg",
    "gogggoggg",
    "ggggggggg",
    "ooooooooo",
  ],
  // small icons for the sound buttons (drawn in the outline colour)
  play: [
    "o.....",
    "oo....",
    "ooo...",
    "oooo..",
    "ooo...",
    "oo....",
    "o.....",
  ],
  pause: [
    "oo..oo",
    "oo..oo",
    "oo..oo",
    "oo..oo",
    "oo..oo",
    "oo..oo",
    "oo..oo",
  ],
  skip: [
    "o....oo",
    "oo...oo",
    "ooo..oo",
    "oooo.oo",
    "ooo..oo",
    "oo...oo",
    "o....oo",
  ],
  speaker: [
    "...o.......",
    "..oo.....o.",
    "ooooo.o...o",
    "ooooo.o...o",
    "ooooo.o...o",
    "..oo.....o.",
    "...o.......",
  ],
  muted: [
    "...o.......",
    "..oo..o...o",
    "ooooo..o.o.",
    "ooooo...o..",
    "ooooo..o.o.",
    "..oo..o...o",
    "...o.......",
  ],
  fish: [
    "...oooo....o",
    ".ooaaaaoo.oa",
    "oaaabaaaaooa",
    "oaeaaaaaaooa",
    ".ooaaaaoo.oa",
    "...oooo....o",
  ],
};

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift) => Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) + amount)));
  return "#" + [16, 8, 0].map((s) => part(s).toString(16).padStart(2, "0")).join("");
}

/** A pixel sprite as an element.  `colour` tints the creature; `scale` is the size of one pixel. */
export function sprite(doc, name, { colour = "#c27a63", scale = 4, flip = false } = {}) {
  const rows = ART[name];
  const colours = {
    o: "#1c2630", a: colour, b: shade(colour, 45), c: shade(colour, -45), e: "#1c2630",
    p: "#b8946a", s: "#8f6f4d", r: "#c2503f", y: "#e0b84c", w: "#cfe3dd", g: "#cfa94e",
  };
  const shadows = [];
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === "." || !colours[ch]) return;
      shadows.push(`${x * scale}px ${y * scale}px 0 ${colours[ch]}`);
    });
  });
  const width = rows[0].length * scale;
  const box = doc.createElement("span");
  box.className = "sprite";
  Object.assign(box.style, { width: width + "px", height: rows.length * scale + "px" });
  if (flip) box.style.transform = "scaleX(-1)";
  const dot = doc.createElement("i");
  Object.assign(dot.style, { width: scale + "px", height: scale + "px", boxShadow: shadows.join(",") });
  box.appendChild(dot);
  return box;
}
