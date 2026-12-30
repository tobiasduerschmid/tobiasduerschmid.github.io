// How the camera and the lens of the crew's takes get from one place to the next: from word to word, each step with a soft start and a soft end, and one step may begin before the last one has ended.
import { soft } from '../cold-plates-cameras.mjs';
import { isRehearsal } from '../first-draws.mjs';

export const mix = (a, b, way) => a+(b-a)*way;
// What is made once for several shots, for each graphics card: { name: { texture, wide } }, WIDE being the sheet for which it was made. The stage deletes a texture when it makes one of another width.
const madeFor = new WeakMap();
/** A picture that several shots show, one after the other. `once` of the stage forgets everything when a shot begins, and then the film would stop to make it anew. Its NAME must belong to nothing else. */
export function onceForAll(stage, name, make) {
  const gl = stage.scenery.getContext('webgl2'), { width:wide } = stage.scenery;
  // What a rehearsal makes is deleted right after it, so nothing of it may stay.
  if (isRehearsal(gl)) return stage.once(name, make);
  const made = madeFor.get(gl) ?? madeFor.set(gl, new Map()).get(gl);
  if (made.get(name)?.wide !== wide) { const texture = make(); if (!texture) return; made.set(name, { texture, wide }); }
  return made.get(name).texture;
}
// Until when somebody would see it if the film stopped for a moment.
let calmFrom = 0;
export const restlessFor = seconds => { calmFrom = performance.now()+1000*seconds; };
/** Resolves when the picture is calm enough for something large: some browsers stop for a third of a second when the graphics card gets it. */
export const calm = () => new Promise(resolve => setTimeout(resolve, Math.max(0, calmFrom-performance.now())));
/** Between two places. */
export const places = (a, b, way) => a.map((v, i) => mix(v, b[i], way));
/** Makes something when it is asked for the first time. The words of the clip may still change before that. */
export const lazily = make => { let made; return () => made ??= make(); };
/** Goes from value to value. Each of the STEPS is [begins, arrives, value], and BLEND says what lies between two values. */
export const going = (first, steps, blend = mix) => time => steps.reduce((now, [begins, arrives, value]) => { const way = soft(time, begins, arrives); return way > 0 ? blend(now, value, way) : now; }, first);
