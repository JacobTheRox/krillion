// What every page does at start-up besides its own work: sound effects, the click sound on buttons, and the
// music buttons at the bottom right.  Used by the game page, the changelog and the credits.
import { createSfx, installClickSound } from "./sfx.js";
import { createMusic } from "./playMusic.js";

/**
 * Returns { sfx, music }.  scene: the music situation of this page ("changelog"), or null for a page without
 * music (the credits still get the buttons, so that the typewriter can be muted).
 */
export function bootAudio({ doc, win, storage, scene = null }) {
  const sfx = createSfx({});
  installClickSound(doc, sfx);
  const music = createMusic({ doc, win, storage, sfx });
  doc.body.appendChild(music.el);
  if (scene) music.setScene(scene);
  return { sfx, music };
}
