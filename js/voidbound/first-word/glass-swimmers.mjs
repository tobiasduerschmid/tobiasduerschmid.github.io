// Two paths in the frame of Sophia's aisle. The light itself and the
// directions in which the astronauts look have to agree on the positions.
import { contact } from './glass-edit.mjs';
import { smoothly } from './glass-curves.mjs';
import { soft } from '../cold-plates-cameras.mjs';

// The bodies coast to the spark. Spread the recovery over the whole
// bank so the turn doesn't whip past the camera. Both eyelines and
// the reflected light follow this clock. Fins keep beating through it.
export { contact };
export function strokeTime(seconds) {
  const delta = seconds-contact;
  const r = Math.min(1, Math.abs(delta)/3.5);
  return seconds-.937*delta*(1-r*r)**3/(1+.73*delta*delta);
}

// The larger one offers its left hand. The smaller answers a little
// later with its right, keeping the other arm low to steady the climb.
// Seconds from the spark, leading elbow and balancing elbow.
const offer = smoothly([
  [-6.17, .32, .24], [-4.55, .10, .04], [-3.35, .25, .13],
  [-2.40, .43, .29], [-1.47, .65, .47], [-.50, .94, .35],
  [0, .96, .26], [.53, .91, .16], [1.39, .54, .06],
  [2.65, .16, .12], [3.69, .06, .04], [5.06, .18, .11],
]);
const answer = smoothly([
  [-4.35, .14, .27], [-3.12, .24, .08], [-2.01, .45, .23],
  [-1.14, .64, .30], [-.32, .94, .14], [0, .96, .10],
  [.68, .83, .06], [1.98, .37, .16], [3.03, .07, .09],
  [4.00, .16, .04], [4.95, .09, .17],
]);

export function swimmingAt(seconds, young) {
  const d = seconds-contact;
  const [lead, free] = (young ? answer : offer)(d);
  const look = soft(d, young ? -2.31 : -2.86, -.64)*(1-soft(d, .12, young ? 1.60 : 1.96));
  const open = soft(d, young ? -1.38 : -1.86, -.14)*(1-soft(d, .17, 1.35));
  const reaching = { reach:lead, spread:.31+.52*open, palm:.12*open, look, point:0 };
  const balancing = { reach:free, spread:.17+.71*free, palm:.05, look, point:0 };
  const [right, left] = young ? [reaching, balancing] : [balancing, reaching];
  // A deep pull to leave the turn, then a quieter glide. The young
  // swimmer needs shorter, quicker strokes to keep up.
  const pull = soft(d, .21, 1.32)*(1-soft(d, 2.41, 3.85));
  const energy = .51+(young ? .72 : .84)*(1-look)+.45*pull;
  const phase = young ? 22.82+1.63*d : 22.735+1.16*d+.65*soft(d, .15, 2.20);
  return { phase, energy, cup:.67*look, right, left };
}

export const larger = smoothly([
  [0, -4, -8.65, -10.66],
  [1.6, -2.89, -7.23, -8.88],
  [3.15, -2.15, -5.88, -7.04],
  [4.2, -0.98, -5.18, -6.59],
  [5.32, -0.08, -5.5, -7.53],
  [6.15, -0.21, -5.92, -7.96],
  [7.17, -1.65, -6.38, -7.63],
  [8.56, -3.30, -7.08, -4.75],
  [9.95, -3.44, -6.69, -3.02],
  [11.23, -2.74, -5.45, -1.68],
]);
export const smaller = smoothly([
  [0, 1.72, -14.3, -13.79],
  [2.15, 1.31, -12.82, -12.73],
  [3.14, 1.11, -12, -12.28],
  [4.4, 0.96, -10.96, -11.45],
  [5.32, 0.78, -10.16, -10.86],
  [6.15, .328, -9.072, -10.389],
  // Duck under the departing tail before pulling up into its wake.
  [7.17, .34, -9.00, -9.78],
  [8.56, .19, -8.78, -8.61],
  [9.95, .20, -7.75, -6.34],
  [11.23, .32, -6.82, -4.73],
]);
