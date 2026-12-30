// Two paths in the frame of Sophia's aisle. The light itself and the
// directions in which the astronauts look have to agree on the positions.
import { contact } from './glass-edit.mjs';
import { smoothly } from './glass-curves.mjs';

// Seconds into the apparition. Ease through the near-touch without
// freezing either skeleton, and come smoothly back to the original tempo.
// The rendered limbs, their bounce light and both eyelines use this clock.
export { contact };
export function strokeTime(seconds) {
  const delta = seconds-contact;
  const r = Math.min(1, Math.abs(delta)/(delta < 0 ? 1.52 : 1.78));
  return seconds-.937*delta*(1-r*r)**3;
}

export const larger = smoothly([
  [0, -4, -8.65, -10.66],
  [1.6, -3.12, -7.5, -8.99],
  [3.15, -2.15, -5.88, -7.04],
  [4.2, -0.98, -5.18, -6.59],
  [5.32, -0.08, -5.5, -7.53],
  [6.15, -0.21, -5.92, -7.96],
  [7.17, -1.65, -6.38, -7.63],
  [8.56, -3.30, -7.08, -5.57],
  [9.95, -3.44, -6.69, -3.62],
  [11.23, -2.74, -5.45, -1.92],
]);
export const smaller = smoothly([
  [0, 1.72, -14.3, -13.79],
  [2.15, 1.31, -12.82, -12.73],
  [3.14, 1.11, -12, -12.28],
  [4.4, 0.96, -10.96, -11.45],
  [5.32, 0.78, -10.16, -10.86],
  [6.15, .338, -9.080, -10.389],
  [7.17, .47, -8.89, -9.65],
  [8.56, .49, -8.28, -8.05],
  [9.95, .30, -7.53, -6.05],
  [11.23, .32, -6.82, -4.73],
]);
