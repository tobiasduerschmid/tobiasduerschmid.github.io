// From her out into the hall. We draw back from her slowly, and when the two push off from the shelf with their plates we float before them, close, the wall that burns behind them. With the next bar of the music we stay behind, and all the walls and the
// fans over them stand open before us, full of writing. From there archive-path.mjs leads us up to the two. Metres, and seconds after the first of these shots begins.
import { glide, smoothly } from './glass-curves.mjs';
import { herBay, inBay, levelAxes, towards, when } from './glass-scenes.mjs';
import { leaves, middle } from './glass-way-up.mjs';

const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), mixed = (a, b, share) => a.map((v, i) => v+(b[i]-v)*share);
/** The moments of this way, see glass-scenes.mjs. */
export const visit = when;
const { backs, answers } = visit;
/** Where we are when we have come up to them at the case. */
export const besideThem = [-1.66, .36, -1.52];

/** Her head at the shelf, from which we draw back, and what we hold in the picture: first her, then the two on their way. */
const her = inBay(herBay, [.50, -18.2, -21.8]), whom = after => mixed(her, plus(middle(after), [0, .3, 0]), glide(after, answers, leaves+1.1, 1.4, 1.4));
/**
 * Our place, seen from them: how far away, as a logarithm, so that they get smaller by the same part in every second; in which heading and how high, in degrees. Then the lens, as a logarithm, too, and how far our look goes up from them. They come towards us, so
 * we go back before them. Then we stay behind with the hall.
 */
const marks = () => [
  [backs-.4, 1.42, 147, 12, 1500, 0], [answers, 2.35, 143, 9, 1150, -1], [leaves, 4.1, 137, 5, 930, -4], [leaves+2.2, 5.2, 131, 3, 860, -4], [leaves+3.8, 9.2, 127, -2, 805, 0], [leaves+5.6, 15.0, 124.5, -6, 780, 3], [leaves+9, 17.5, 123, -8, 780, 4],
];
/** The curve through them. It is made when it is asked for first: glass-lift.mjs loads this file by way of glass-path.mjs before glass-way-up.mjs is ready. */
let curve;
const seenFromThem = after => (curve ??= smoothly(marks().map(([at, away, heading, rises, focal, over]) => [at, Math.log(away), heading, rises, Math.log(focal), over])))(after);
/** Our camera AFTER so many seconds: { from, axes, focal }. */
export function acrossTheHall(after) {
  const [away, heading, rises, focal, over] = seenFromThem(after), place = whom(after), from = plus(place, levelAxes(heading, rises)[2], Math.exp(away)), [ahead, up] = towards(from, place);
  return { from, axes:levelAxes(ahead, up+over), focal:Math.exp(focal) };
}
