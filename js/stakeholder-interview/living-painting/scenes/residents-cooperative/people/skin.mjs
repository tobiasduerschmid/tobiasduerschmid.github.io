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

const MOST_FIRM = 1.5;
const SLIGHT = .02;        // a bone that would move a point by less than this share is left out

const distance = (point, bone) => length(point, onBone(point, bone));

/** The place on a bone next to a point. */
function onBone(point, {from, to}) {
  const line = minus(to, from);
  const t = Math.min(1, Math.max(0, dot(minus(point, from), line) / dot(line, line)));
  return from.map((value, i) => value + line[i] * t);
}

/** How strongly each bone holds a point: the nearest one leads, and neighbours share the joints. */
export function byNearness(bones, softness) {
  return point => bones.map(bone => 1 / (distance(point, bone) / (bone.reach ?? 1) + softness) ** 4);
}

/**
 * Bind points to bones. `hold(point)` lists the share of each bone. The result places every point for a list
 * of posed bones. Between two bones at an angle a skin draws together; one that is `firm` keeps its breadth there.
 */
export function createSkin(points, bones, hold, {firm = false} = {}) {
  const links = points.map(point => {
    const shares = hold(point);
    const total = shares.reduce((sum, share) => sum + share, 0);
    const kept = shares.map((share, bone) => ({bone, share: share / total})).filter(({share}) => share > SLIGHT);
    const left = kept.reduce((sum, {share}) => sum + share, 0);
    return kept.map(({bone, share}) => ({bone, share: share / left}));
  });
  /** The middle of the limb beside each point, as its bones share it. */
  const cores = firm && points.map((point, i) => links[i].reduce((sum, {bone, share}) => onBone(point, bones[bone]).map((value, k) => sum[k] + share * value), [0, 0, 0]));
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
      if (cores && links[i].length > 1) {
        // Each bone would carry the point this far from the middle; the mixture of them comes out closer.
        const [cx, cy, cz] = cores[i], [ox, oy, oz] = [x - cx, y - cy, z - cz];
        let mx = 0, my = 0, mz = 0, wanted = 0;
        for (const {bone, share} of links[i]) {
          const m = moves[bone];
          const dx = m[0] * ox + m[3] * oy + m[6] * oz, dy = m[1] * ox + m[4] * oy + m[7] * oz, dz = m[2] * ox + m[5] * oy + m[8] * oz;
          mx += share * dx; my += share * dy; mz += share * dz;
          wanted += share * Math.hypot(dx, dy, dz);
        }
        const more = Math.min(MOST_FIRM, wanted / Math.max(Math.hypot(mx, my, mz), 1e-6)) - 1;
        px += mx * more; py += my * more; pz += mz * more;
      }
      write(px, py, pz, i);
    }
  };
}
