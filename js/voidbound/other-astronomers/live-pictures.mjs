// The moving pictures as the game's player asks for them: open(time) gets a moment ready, show(time) draws it or says that it
// is not ready yet, rest() is told that the picture will stand for a while, and settle() that there is time to prepare.
import { createFilm } from './film.mjs';

export function createLivePictures(host, timeline) {
  const film = createFilm(host, timeline);
  let taken = false;
  host.querySelector('canvas').addEventListener('webglcontextlost', () => { taken = true; });

  /** The player builds the pictures anew, once, after an error that carries this mark. */
  const again = error => Object.assign(error, { again:true });
  function checkCard() {
    if (taken) throw again(Error('The graphics card was taken away'));
  }
  async function open(time) {
    checkCard();
    // A set that has failed to load stays failed for this film. A new one asks for it again.
    try { await film.open(time); }
    catch (error) { throw again(error); }
    checkCard();
  }
  return {
    open,
    show(time) {
      checkCard();
      if (!film.show(time)) return false;
      film.anticipate(time);
      return true;
    },
    rest:film.rest,
    /** Behind the title page: first the scenes that the film begins with, then all others that this computer has room for. */
    settle:film.settle,
    dispose:film.dispose,
  };
}
