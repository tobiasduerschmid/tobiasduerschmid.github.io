// Reads how the cloth has fallen on an arm or a leg, at any place of it and not only where the simulation had its points.
import { hers, his } from './glass-suit-folds-data.mjs';

/** The weights of four neighbours for a place at a SHARE of the way between the two in the middle, so that the curve through them is smooth. */
const weights = f => [.5*f*(f*(2-f)-1), .5*(f*f*(3*f-5)+2), .5*f*(f*(4-3*f)+1), .5*f*f*(f-1)];
/** One limb: { line, size, broad } as it lay in the simulation, `at(share, around)` for how far a point has moved along it, outwards and around it, and `open(share, around)` for how much light gets there: less between two folds. */
function readLimb({ rows, columns, line, size, broad, most, moved }) {
  const bytes = Uint8Array.from(atob(moved), c => c.charCodeAt(0)), value = (i, j, k) => (bytes[3*(Math.min(rows, Math.max(0, i))*columns+(j+columns)%columns)+k]-128)/127*most[k];
  const at = (share, around) => {
    const x = share*rows, y = around*columns, i = Math.floor(x), j = Math.floor(y), u = weights(x-i), v = weights(y-j), sum = [0, 0, 0];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let k = 0, w = u[a]*v[b]; k < 3; k++) sum[k] += w*value(i+a-1, j+b-1, k);
    return sum;
  };
  const outwards = (i, j) => value(i, j, 1);
  /** How high a point lies over its surroundings. */
  const over = (i, j) => outwards(i, j)-(outwards(i-3, j)+outwards(i+3, j)+outwards(i, j-3)+outwards(i, j+3)+outwards(i-2, j-2)+outwards(i+2, j+2)+outwards(i-2, j+2)+outwards(i+2, j-2))/8;
  return { line:[0, 3, 6, 9].map(k => line.slice(k, k+3)), size, broad, at, open:(share, around) => Math.min(1, Math.max(.25, .82+70*over(Math.round(share*rows), Math.round(around*columns)))) };
}
/** For each of the two people the left arm, the right arm, the left leg and the right leg. */
export const fallenCloth = { hers:hers.map(readLimb), his:his.map(readLimb) };
