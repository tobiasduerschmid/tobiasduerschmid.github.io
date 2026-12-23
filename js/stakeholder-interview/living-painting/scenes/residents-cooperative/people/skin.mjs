import {cross, dot, minus, unit} from '../../../solid.mjs';

/**
 * A figure's bones, and the painted skin that follows them. A bone runs from one joint to another; `side`
 * fixes how it is turned about its own length. Joints and skin share one space, in whatever unit the caller
 * works in, and a skin whose bones stand at rest is exactly the painted figure.
 */

/** Three axes that move with a bone. */
function frame(from, to, side) {
  const along = unit(minus(to, from));
  const out = unit(cross(along, side));
  return [along, out, cross(out, along)];
}

const length = (from, to) => Math.hypot(...minus(to, from));

/** The transform that carries everything fixed to a bone from its rest place to its present one. */
function carry(rest, now) {
  const was = frame(rest.from, rest.to, rest.side);
  const is = frame(now.from, now.to, now.side ?? rest.side);
  const stretch = length(now.from, now.to) / length(rest.from, rest.to);
  const broad = now.broad ?? 1;
  const scale = [stretch, broad, broad];
  const matrix = [];
  for (let column = 0; column < 3; column++) {
    for (let row = 0; row < 3; row++) {
      matrix.push(is.reduce((sum, axis, k) => sum + axis[row] * was[k][column] * scale[k], 0));
    }
  }
  const [x, y, z] = rest.from;
  return [...matrix, ...now.from.map((value, i) => value - matrix[i] * x - matrix[i + 3] * y - matrix[i + 6] * z)];
}

const SLIGHT = .02;        // a bone that would move a point by less than this share is left out

function distance(point, {from, to}) {
  const line = minus(to, from);
  const reach = minus(point, from);
  const t = Math.min(1, Math.max(0, dot(reach, line) / dot(line, line)));
  return Math.hypot(...reach.map((value, i) => value - line[i] * t));
}

/** How strongly each bone holds a point: the nearest one leads, and neighbours share the joints. */
export function byNearness(bones, softness) {
  return point => bones.map(bone => 1 / (distance(point, bone) / (bone.reach ?? 1) + softness) ** 4);
}

/**
 * Bind points to bones. `hold(point)` lists the share of each bone. The result places every point for a list
 * of posed bones.
 */
export function createSkin(points, bones, hold) {
  const links = points.map(point => {
    const shares = hold(point);
    const total = shares.reduce((sum, share) => sum + share, 0);
    const kept = shares.map((share, bone) => ({bone, share: share / total})).filter(({share}) => share > SLIGHT);
    const left = kept.reduce((sum, {share}) => sum + share, 0);
    return kept.map(({bone, share}) => ({bone, share: share / left}));
  });
  return function place(posed, write) {
    const moves = bones.map((bone, i) => carry(bone, posed[i]));
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i];
      let px = 0, py = 0, pz = 0;
      for (const {bone, share} of links[i]) {
        const m = moves[bone];
        px += share * (m[0] * x + m[3] * y + m[6] * z + m[9]);
        py += share * (m[1] * x + m[4] * y + m[7] * z + m[10]);
        pz += share * (m[2] * x + m[5] * y + m[8] * z + m[11]);
      }
      write(px, py, pz, i);
    }
  };
}
