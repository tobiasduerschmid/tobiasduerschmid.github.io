import {smoothstep} from '../../../solid.mjs';

/**
 * How a leaf in the bed gives way to the air. The stalk is held in its root and bends most where it is thin. The blade
 * sits on its end and catches the air. Every point of the leaf goes along with the part of the rib that carries it, so
 * the leaf keeps its shape. A leaf that arches over and hangs is moved most below its bend, by the same rule.
 */
const AIR = [.97, .2];              // from the vents on the left, a little downwards
const RIB_POINTS = 24;
const THINNING = .75;               // how much thinner the rib is at the tip than at the root
export const STAGES = 4;            // the air reaches the tip in so many steps, one after the other
const TURN = 4 * Math.PI / 180;     // how far a blade turns about its rib at the most
const RISE = .32;                   // how steeply the two halves of a blade rise from the rib
const GLOW = {both: .045, facing: .05};   // how much brighter a leaf gets as it turns, and the half that faces the sun

const cross = ([ax, ay], [bx, by]) => ax * by - ay * bx;
const minus = ([ax, ay], [bx, by]) => [ax - bx, ay - by];

/** A smooth curve through the points of the rib. */
function ribCurve(points) {
  const at = i => points[Math.min(points.length - 1, Math.max(0, i))];
  return Array.from({length: RIB_POINTS + 1}, (_, k) => {
    const reached = k / RIB_POINTS * (points.length - 1), i = Math.min(points.length - 2, Math.floor(reached)), t = reached - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return [0, 1].map(axis => .5 * (2 * b[axis] + (c[axis] - a[axis]) * t
      + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t ** 2 + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t ** 3));
  });
}

/** Where a point goes when the rib bends by `angles[k]` at its k-th point and carries it from `share` of the way on. */
function carried(rib, angles, point, share, stage) {
  let x = 0, y = 0;
  for (let k = 0; k < RIB_POINTS; k++) {
    if (stage !== undefined && Math.floor(k / RIB_POINTS * STAGES) !== stage) continue;
    const beyond = Math.min(1, Math.max(0, share * RIB_POINTS - k));
    const [fromX, fromY] = minus(point, rib[k]);
    x -= fromY * angles[k] * beyond;
    y += fromX * angles[k] * beyond;
  }
  return [x, y];
}

/** The angle by which the rib bends at each of its points, so that no part of it moves by more than `gives` pixels. */
function bends(rib, gives, stalk) {
  const angles = rib.map((root, k) => {
    const pressed = rib.slice(k + 1).reduce((sum, point, i) =>
      sum + cross(minus(point, root), AIR) * smoothstep(.2, .6, (k + 1 + i) / RIB_POINTS), 0);
    const freely = stalk + (1 - stalk) * smoothstep(.45, .65, k / RIB_POINTS);
    return freely * pressed / (1 - THINNING * k / RIB_POINTS) ** 2;
  });
  const most = Math.max(...rib.map((point, k) => Math.hypot(...carried(rib, angles, point, k / RIB_POINTS))));
  return angles.map(angle => angle * gives / most);
}

/** Which part of the rib carries a point, 0 at the root and 1 at the tip. It changes smoothly across the blade. */
function carriedFrom(rib, point) {
  let sum = 0, all = 0;
  rib.forEach((place, k) => {
    const weight = 1 / (Math.hypot(...minus(point, place)) ** 2 + 4) ** 2;
    sum += weight * k / RIB_POINTS;
    all += weight;
  });
  return sum / all;
}

/**
 * For one leaf, a function from a painted point to what the full air does to it: an offset for each stage of the air,
 * and how much brighter it gets.
 */
export function bendingLeaf({rib: points, gives, stalk = 1}) {
  const rib = ribCurve(points), angles = bends(rib, gives, stalk);
  const halfWidth = .25 * Math.hypot(...minus(rib[RIB_POINTS], rib[0]));
  return point => {
    const share = carriedFrom(rib, point), k = Math.min(RIB_POINTS - 1, Math.floor(share * RIB_POINTS));
    const [alongX, alongY] = minus(rib[k + 1], rib[k]), length = Math.hypot(alongX, alongY);
    const across = [-alongY / length, alongX / length];
    const [fromX, fromY] = minus(point, rib[k]), side = fromX * across[0] + fromY * across[1];
    const offsets = Array.from({length: STAGES}, (_, stage) => carried(rib, angles, point, share, stage));
    // A small turn shows a little more of one half of the blade and a little less of the other.
    const blade = smoothstep(.25, .6, share), turned = Math.abs(side) * RISE * TURN * blade;
    offsets[STAGES - 1][0] += across[0] * turned;
    offsets[STAGES - 1][1] += across[1] * turned;
    return {offsets, glow: blade * (GLOW.both + GLOW.facing * Math.min(1, Math.max(-1, side / halfWidth)))};
  };
}
