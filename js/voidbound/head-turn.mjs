// How somebody turns to something else: to another person, to the window, to whoever watches. One plan for every
// change of target, whoever turns, however far, also while they speak and before the last turn has ended.
//
// The eyes leap first. The head follows on its neck, slowly at first, fastest halfway, slowly at the end, and the
// farther it goes the longer it takes. The gaze names a place in the cabin, and the renderer takes the turn of the
// head off the eyes (sightline in pose-units.mjs), so they rest on their target while the head comes round.
//
// A turn is a layer. It knows nothing of words or feelings and is added to them. Nobody goes from one whole pose to
// another: then the mouth would fade in the middle of a word, and the eyes would glide.
//
// Every leg of the way is a movement of its own that begins and ends without speed, and the legs add up. So a turn
// that begins during another one takes up its place and its speed. A pose depends only on the time asked for.

import { gazeArc, globeRadius, headRadians } from '../face-engine/pose-units.mjs';

/** Whether everybody turns by such a plan, or only in the lines whose notes say `plannedTurns`. */
export const plannedEverywhere = false;

const degrees = 180/Math.PI;
// Degrees that the eyes turn with one unit of the gaze, to the side and down.
const eyeDegrees = { x:degrees*gazeArc.portraitX/globeRadius, y:degrees*gazeArc.portraitSideLit/globeRadius };
export const gazeDegrees = (a, b) => Math.hypot((b.gazeX-a.gazeX)*eyeDegrees.x,(b.gazeY-a.gazeY)*eyeDegrees.y);
export const headDegrees = (a, b) => degrees*Math.hypot((b.turn-a.turn)*headRadians.turn,(b.nod-a.nod)*headRadians.nod);

// Seconds from the leap of the eyes to the start of each part of the head. The chin and the side tilt come a little
// later than the turn.
const after = { turn:.05, nod:.08, incline:.10 };
// Seconds a head takes, whatever the way, and for each degree of it.
const takes = { least:.48, degree:.012 };
// Degrees a second that neither ever goes beyond, at the fastest moment. Two legs may overlap, so the head keeps to half.
const fastest = { eyes:450, head:70 };
// The eyes need this long on a target before they can leave it again.
const refractory = .16;
// So far a look takes a blink along.
const farLook = 9; // degrees

// The shoulders follow with a part of the turn, later and slower than the head.
const trunk = { share:.24, after:.17, slower:1.55 };

// The way of least jerk, from 0 to 1. Its speed is 1.875 at the middle, and it has no speed and no force at either end.
const peak = 1.875;
export const leastJerk = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*x*(10-15*x+6*x*x);

/**
 * `aims` are the places somebody looks at, in order, as { at, aim, pace }: `at` is the moment the eyes set off, `aim`
 * the place as { gazeX, gazeY, turn, nod, incline }, and `pace` how slowly the head goes, 1 for usual. The first one
 * has always been there.
 *
 * Returns (seconds) => { gazeX, gazeY, turn, nod, incline, trunk }. `trunk` is the turn of the shoulders. Its `legs` tell when the eyes leap, `at`, and `blinks`
 * the moments at which the lids are down on the way of a long one.
 */
export function planTurns(aims) {
  const start = { incline:0, ...aims[0]?.aim }, legs = [];
  let from = start, free = -Infinity;
  for (const { at, aim, pace = 1 } of aims.slice(1)) {
    if (!Number.isFinite(at)) continue;
    const to = { incline:0, ...aim }, far = gazeDegrees(from,to), way = headDegrees(from,to);
    if (far < .05 && way < .05 && Math.abs(to.incline-from.incline) < .01) continue;
    const leaves = Math.max(at,free), lasts = Math.max(.021+.0022*far,peak*far/fastest.eyes);
    legs.push({ at:leaves, lasts, far, way, from, to, seconds:Math.max((takes.least+takes.degree*way)*pace,peak*way/fastest.head) });
    free = leaves+lasts+refractory;
    from = to;
  }
  const sample = time => {
    const place = { gazeX:start.gazeX, gazeY:start.gazeY, turn:start.turn, nod:start.nod, incline:start.incline, trunk:trunk.share*start.turn };
    for (const { at, lasts, seconds, from, to } of legs) {
      if (time <= at) break;
      const leap = leastJerk((time-at)/lasts);
      for (const key of ['gazeX','gazeY']) place[key] += leap*(to[key]-from[key]);
      for (const key of ['turn','nod','incline']) place[key] += leastJerk((time-at-after[key])/seconds)*(to[key]-from[key]);
      place.trunk += trunk.share*leastJerk((time-at-trunk.after)/(trunk.slower*seconds))*(to.turn-from.turn);
    }
    return place;
  };
  sample.legs = legs;
  sample.blinks = legs.filter(({ far }) => far > farLook).map(({ at, lasts }) => at+lasts+.01);
  return sample;
}

// What hangs from a head goes on for a moment after the head has stopped, swings back and comes to rest. Hair that
// is pinned up swings little and is still after half a second.
const swing = { beats:1.7, damping:.42, reach:.9, steps:10 };
const swinging = (() => {
  const own = 2*Math.PI*swing.beats, damped = own*Math.sqrt(1-swing.damping**2);
  const shares = Array.from({ length:swing.steps },(_,i) => { const age = (i+.5)*swing.reach/swing.steps; return [age,Math.exp(-swing.damping*own*age)*Math.sin(damped*age)]; });
  const sum = shares.reduce((all,[,share]) => all+share,0);
  return shares.map(([age,share]) => [age,share/sum]);
})();
/** How far something loose lags behind `angle(time)`, in the units of the angle. Positive while the head is ahead. */
export const trailing = (angle, time) => angle(time)-swinging.reduce((sum,[age,share]) => sum+share*angle(time-age),0);
