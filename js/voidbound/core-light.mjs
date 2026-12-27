import { loudness, steps as perSecond } from './kite-loudness.mjs';
import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';

// The core of the coding agent has no face. Its light tells when it is off,
// awake, listening and speaking. All of it follows the clock of the voices.
const { starts, duration } = openingAudio.kite;
const onWord = word => starts[1] + openingPerformances['kite-1'][1][word]/100;

/**
 * It stands by until Mara says that she is bringing it online. Then the
 * innermost light comes on, the eye opens, the rings start and the hall answers.
 */
export const coreWakes = { start:onWord('online'), steps:[0,.35,.7,1], lasts:.9 };
/** The core is on, the last light of the hall included. */
export const coreAwake = coreWakes.start + coreWakes.steps.at(-1) + coreWakes.lasts;
const speaks = starts[2];
// Finish turning to Mara on the accent after its name (206.08 s).
// Let the next phrase take it back to centre before it answers (207.88 s).
const called = onWord('kite') + .15;

function ease(from, lasts, time) {
  const x = Math.max(0,Math.min(1,(time-from)/lasts));
  return x*x*(3-2*x);
}

function loudnessAt(time) {
  const at = (time-speaks)*perSecond, i = Math.floor(at);
  if (i < 0 || i >= loudness.length-1) return 0;
  return (loudness[i]+(loudness[i+1]-loudness[i])*(at-i))/99;
}

/**
 * How far the core is on, each part from 0 to 1, how loud it speaks, and how
 * far it has turned to Mara. Without voices it wakes soon after the scene begins.
 */
export function coreAt(voice, seconds) {
  const time = voice ?? seconds + coreWakes.start - .7;
  const [inner, eye, rings, hall] = coreWakes.steps.map(step => ease(coreWakes.start+step,coreWakes.lasts,time));
  const heard = voice != null && voice < duration + 1;
  return { inner, eye, rings, hall, speech:heard ? loudnessAt(time) : 0,
    attention:heard ? ease(called,.34,time)*(1-ease(speaks-.65,.51,time)) : 0 };
}
