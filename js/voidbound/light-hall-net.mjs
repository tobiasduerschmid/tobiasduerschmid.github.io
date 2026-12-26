import { intoHall, intoShell, leaning, mirror } from './cathedral-aims.mjs';
import { dot, frames, hubs, lights, plus, rows, scaled, unit } from './cathedral-shape.mjs';
import { floats } from './light-hall-places.mjs';

// The shell of cathedral-shape.mjs as the sculpture of light-hall.mjs wears it: single mirrors and places of its skeleton, in the hall.

/** A place counted from the star, in radii of the shell, as a place of the hall. */
export const placed = p => plus(floats.shell.at, intoHall(p), floats.shell.radius);
const inHall = ({ which, tip, one, two, middle, along, out, side }) => {
  // Every corner is given by how far it lies along the axle, and how far beside it.
  const corner = p => { const d = plus(p, middle, -1); return [dot(d, along)*floats.shell.radius, dot(d, side)*floats.shell.radius]; };
  return { which, corners:[one, two, tip].map(corner), middle:placed(middle), along:intoHall(along), out:intoHall(out), side:intoHall(side) };
};
/** The mirrors that lean, along their arc. OWN is each as cathedral-aims.mjs has it. */
export const leaners = leaning.map(mirror).map(own => ({ ...inHall(own), own }));
/** The three corners of a mirror that is turned so far around its axle, the tip last, and LARGER than it is if need be. */
export function cornersOf({ corners, middle, along, out, side }, turn, larger = 1) {
  const way = plus(scaled(side, Math.cos(turn)), out, Math.sin(turn));
  return corners.map(([x, y]) => plus(plus(middle, along, larger*x), way, larger*y));
}
const each = rows*rows, frameWays = frames.map(({ middle }) => unit(middle));
/** The mirror near a way from the star that looks most exactly at it, when it is shut. */
export function facingNear(way) {
  const p = intoShell(way), frame = frameWays.reduce((best, middle, i) => dot(middle, p) > dot(frameWays[best], p) ? i : best, 0);
  let best, least = Infinity;
  for (let i = 0; i < each; i++) { const one = mirror(frame*each+i), at = unit(one.middle), bad = 3*(1-dot(at, p))+(1-dot(at, one.out)); if (bad < least) [best, least] = [one, bad]; }
  return inHall(best);
}
/** Some place of the skeleton: one of its small lights, or a hub. PICK is a number between 0 and 1. */
export function onSkeleton(pick) {
  const count = lights.length/4, i = Math.floor(pick*(count+hubs.length)), p = i < count ? Array.from(lights.subarray(4*i, 4*i+3)) : hubs[i-count];
  return { at:placed(p), out:intoHall(unit(p)) };
}
