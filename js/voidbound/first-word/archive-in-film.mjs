// The archive in the running film. From the glove on the dust to the last burst a canvas of its own lies over the sheets of the film, with clip 4's lens in it, see archive-stage.mjs. It is made ready long before, in the moments that the film leaves free,
// it begins and ends with a cut, and after it the graphics card gets its memory back. A computer that cannot load or draw it shows the held picture of each of its scenes.
import { createWaiting } from './archive-waiting.mjs';
import { readHeads } from './crew-heads.mjs';
import { createFilmStills } from '../film-stills.mjs';
import { archive, begins, when } from './glass-scenes.mjs';
import { film as pace } from '../other-astronomers/light-fineness.mjs';

const { from, to } = archive;
/** So many seconds before the archive its preparation begins while the film runs, and for somebody who jumps close to it nothing else is shown until it is ready. */
const ahead = 150, close = 40;
/** So many seconds after the archive nobody goes back into it by an arrow key any more, and its memory is given back. */
const over = 6;
/** Whose heads the film shows. They are read from files, because to work one out would stop the picture. */
const people = ['captain', 'engineer', 'hana', 'pilot'];
/**
 * With each of its shots the film under the archive gets a later one ready, in small pieces between two pictures. What the scene after the archive needs is the most, and it would come in the single take along the shelves. So the film goes to its last covered shot
 * already while we draw back from the two.
 */
const drawsBack = begins+when.drawsBack+6.4, under = time => time < drawsBack ? time : to-.05;

/**
 * FILM is a live film, see live-film.mjs, in HOST. SHOTAT names the shot of a second, so that the film gets the shots after the archive ready while nobody sees it. SCENES are those of the clip, with their stills. On a SMALL computer nothing is loaded behind
 * the title page, because whoever skips the clip would have paid for it.
 */
export function withArchive(film, host, { shotAt, scenes, small = false }) {
  const layer = Object.assign(document.createElement('div'), { className:'film-archive' });
  host.append(layer);
  const waiting = createWaiting(host);
  // PICTURES are what shows the archive, once it is ready: the stage that draws it, or the stills. MAKING resolves when they are there.
  let making, stage, pictures, seen, stood, gone = false;
  const uncover = shown => { layer.classList.toggle('is-shown', shown); };
  /** While the film runs whoever prepares something may only use what is left of the time between two pictures. */
  function notePace(time) {
    if (seen !== undefined && time > seen && time-seen < .25) pace.moved = performance.now();
    seen = time;
  }

  async function make() {
    let mine;
    try {
      const { createArchiveStage } = await import('./archive-stage.mjs');
      if (gone) return;
      mine = stage = createArchiveStage(layer, { told:waiting.tell });
      await mine.prepare();
      // Meanwhile somebody can have jumped behind the archive, or left the film.
      if (stage === mine) pictures = mine;
    } catch (error) {
      if (gone || stage !== mine) return;
      console.warn('The archive shows stills:', error);
      mine?.dispose();
      stage = undefined;
      pictures = createFilmStills(layer, { scenes });
    }
  }
  /** Resolves when the archive can be shown, in one way or the other. */
  const prepare = () => making ??= make();
  /** Gives the graphics card its memory back. Whoever goes back into the archive waits for it again. */
  function letGo() {
    // Either of them can be missing, and mostly they are the same.
    for (const one of new Set([pictures, stage])) one?.dispose();
    making = stage = pictures = stood = undefined;
  }

  return {
    ...film,
    show(time) {
      notePace(time);
      if (time > from-ahead && time < to) void prepare();
      if (time < from || time >= to) {
        const complete = film.show(time);
        // The last picture of the archive stays until the film has its own.
        if (complete) {
          uncover(false);
          waiting.show(false);
          if (time > to+over && making) letGo();
        }
        return complete;
      }
      const complete = Boolean(pictures?.show(time));
      waiting.show(!complete);
      if (!complete) return false;
      uncover(true);
      const covered = under(time);
      if (stood !== shotAt(covered)) film.show(covered);
      stood = shotAt(covered);
      return true;
    },
    async open(time, signal) {
      await readHeads(people);
      await film.open(time, signal);
      if (signal?.aborted || time <= from-close || time >= to) return;
      waiting.show(!pictures);
      await prepare();
      if (signal?.aborted) return;
      waiting.show(false);
      await pictures?.open?.(time);
      // Whoever has jumped here has none of the crew's faces yet, and they must not be made while the scene plays.
      await film.open(to+.05, signal);
    },
    async settle(signal) {
      await film.settle(signal);
      if (!small && !signal?.aborted) await prepare();
    },
    dispose() {
      gone = true;
      letGo();
      waiting.dispose();
      layer.remove();
      film.dispose();
    },
  };
}
