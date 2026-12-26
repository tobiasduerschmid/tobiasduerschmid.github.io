// The pictures of a film for those who want no motion or whose computer cannot draw it: one still for every scene.
import { sceneAt } from './film-in-words.mjs';

/** Works like the live pictures: open(time) gets a moment ready, show(time) puts it on the screen. */
export function createFilmStills(host, film) {
  const pictures = new Map();
  let shown;
  function picture(scene) {
    if (!pictures.has(scene)) {
      const still = new Image();
      still.src = scene.still;
      still.alt = '';
      // A still that does not come leaves the words and the voices, which carry the story.
      pictures.set(scene, { still, ready:still.decode().catch(() => {}) });
    }
    return pictures.get(scene);
  }
  return {
    open:time => picture(sceneAt(film, time)).ready,
    show(time) {
      const scene = sceneAt(film, time);
      if (scene === shown) return true;
      const { still } = picture(scene), next = film.scenes[film.scenes.indexOf(scene)+1];
      if (!still.complete) return false;
      host.replaceChildren(still);
      shown = scene;
      if (next) picture(next);
      return true;
    },
    dispose() { host.replaceChildren(); },
  };
}
