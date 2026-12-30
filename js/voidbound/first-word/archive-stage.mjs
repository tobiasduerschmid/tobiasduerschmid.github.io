// Clip 4's lens for the archive: a canvas of its own, the set in it, and what is needed to have both ready before the film gets there.
import { calmGas, hallAir } from './archive-air.mjs';
import { lens } from './archive-lens.mjs';
import { createArchiveSet } from './archive-set.mjs';
import { startPasses } from './archive-programs.mjs';
import { archive, begins, cameraCuts, scenes, when } from './glass-scenes.mjs';
import { rests } from '../other-astronomers/light-prepare.mjs';

const { from, to } = archive;
/** The parts of the scene as shots, by the names of what one sees. The lens watches over each of them how fast this computer is. */
const shots = [['find', from], ...Object.entries(scenes).map(([name, after]) => [name, begins+after])].map(([name, at], i, all) => ({ name:'archive '+name, from:at, duration:(all[i+1]?.[1] ?? to)-at }));
/** A second of the clip as the lens and the set want it. */
function frameAt(time) {
  const shot = shots.findLast(one => time >= one.from) ?? shots[0], seconds = time-shot.from;
  return { ...shot, time, seconds, progress:seconds/shot.duration, innerCuts:cameraCuts };
}

/**
 * The seconds that are rehearsed before the film gets there: one shortly after each mark of the scene, because there something new comes into the picture, one while the pane of the door goes aside and throws its shadow, and one every two and a half seconds
 * between them.
 */
const every = 2.5, rehearsed = [...Array.from({ length:Math.ceil((to-from)/every) }, (_, i) => from+i*every), ...Object.values(when).map(after => begins+after+.12), begins+scenes.lock-.6].filter(time => time >= from && time < to).sort((a, b) => a-b).filter((time, i, all) => !i || time-all[i-1] > .3);

/** Seconds that are drawn once as whole pictures, with gas and lens: over the clear floor, in the lock, in the gold and in the moonlight. The gas has a program of its own for each kind of light. */
const whole = [from+1, begins+when.gas+2, begins+when.smiles, begins+when.moonlit+1];

/** The share of the preparation that goes into building the parts. The rest is the rehearsal. */
const building = .5;

/** The stage in HOST. TOLD hears which share of the preparation is done, 0 to 1. */
export function createArchiveStage(host, { told = () => {}, capture } = {}) {
  const gas = calmGas(), lensOf = lens(host, capture, shots, () => hallAir(gas));
  const behind = { value:null };
  let previous;
  let set, making, ready = false, gone = false, lost = false;
  lensOf.renderer.domElement.addEventListener('webglcontextlost', () => { lost = !gone; });
  /**
   * Gets all of it ready, in small steps between the pictures of the film. It rehearses the whole scene and draws each of these moments small where nobody sees it. So every shape, picture and program is on the graphics card before
   * the film gets there, and nothing has to be made for the first time while it runs.
   */
  function prepare() {
    return making ??= (async () => {
      const rest = rests();
      // While the film runs the lens gets finer or coarser as this computer can follow, and then it takes other programs at once. So those for every fineness are started now.
      startPasses(lensOf.renderer, lensOf.passes());
      set = await createArchiveSet({ renderer:lensOf.renderer, rest, fineness:lensOf.best, gas, last:behind, told:share => told(building*share) });
      // Whoever has left meanwhile did not find the set.
      if (gone) return set.dispose();
      // A name of its own for each, because the lens draws a whole picture only once for each name.
      const moments = rehearsed.map((time, rehearsal) => { const frame = frameAt(time); return { ...frame, rehearsal, name:`${frame.name}, moment ${rehearsal}` }; });
      for (const [i, moment] of moments.entries()) {
        await lensOf.warm(set, [moment], rest, () => gone);
        if (gone) return;
        told(building+(1-building)*(i+1)/moments.length);
      }
      // Nobody sees these, because the canvas is covered until its scene begins.
      for (const time of whole) {
        if (gone) return;
        lensOf.project(set, frameAt(time), 1, undefined, time);
        await rest();
      }
      ready = !gone;
    })();
  }
  return {
    prepare, lens:lensOf,
    /** Shows a second of the clip. False as long as it is not ready. */
    show(time) {
      // The system takes a graphics card back, for instance after sleep. The player builds the film anew then.
      if (lost) throw Object.assign(new Error('The graphics card was taken away'), { again:true });
      if (!ready) return false;
      // A rounded glass edge may borrow light from the last picture of
      // the same shot. Never put another set in it after a cut or a seek.
      const continuous = time >= previous && time-previous <= .08 &&
        !cameraCuts.some(cut => previous < cut && cut <= time);
      behind.value = continuous ? lensOf.last.value : null;
      lensOf.project(set, frameAt(Math.min(to-.001, Math.max(from, time))), 1, undefined, time);
      previous = time;
      return true;
    },
    dispose() {
      gone = true;
      set?.dispose();
      lensOf.dispose();
    },
  };
}
