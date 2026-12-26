import { cross, dot, mirrors, plus, scaled, starSize, unit } from './cathedral-shape.mjs';
import { floats, moonAfter, moonsPole } from './light-hall-places.mjs';

// The few mirrors of the shell that light the library: which ones they are, how they lean, and where each of them stands in the sky over the crater. The model of the shell in the hall has the same ones.
//
// The crater lies at a pole of its moon. The star is always on the horizon there, so its own light never comes in. A mirror lights the crater only if it stands higher than the rim, on the pole's side of the star,
// and the farther beside the star it stands, the farther its light reaches over the floor. So these stand in an arc over the star, from low on its one side to low on its other: there the light comes from as many
// different ways as it can, and reaches as far as it can.
//
// The arc is part of a ring around the way to the moon, 62 degrees from it as the star sees them. The edge of the shell, as the moon sees it, is at 73 degrees. There the light would have to graze over the
// neighbours, which are shut when it comes. From 62 degrees it gets away over them, and the arc is hardly less wide.
//
// A mirror turns only around its axle, so it cannot point exactly everywhere. It does not have to: the star is so near that it fills 61 degrees of what the mirror sees, and as long as the mirror shows the moon any
// place of the star, the moon has its full light. All of these do, wherever the moon is until the next count.

/** How the shell of the model hangs in the hall: the three axes of cathedral-shape.mjs there. It hangs so that along the whole arc there are mirrors whose axles lie well for this. */
export const hangs = (() => { const up = unit([.40499, -.89962, .16331]), one = [-.36201, -.32179, -.87487], right = unit(plus(one, up, -dot(one, up))); return [right, up, cross(right, up)]; })();
export const intoShell = v => hangs.map(axis => dot(axis, v)), intoHall = v => [0, 1, 2].map(k => hangs[0][k]*v[0]+hangs[1][k]*v[1]+hangs[2][k]*v[2]);
/** Their numbers in `mirrors`, along the arc. None stands right behind a rose window of the vault. */
export const leaning = [60769, 60777, 60811, 60420, 60429, 60459, 60346, 60031, 60060, 59912, 59967, 59611, 44064, 44091, 44098, 44074, 19144, 19204, 20242, 20249, 20277, 20259, 24751, 24709, 24716, 24695, 24898, 24906];

/** One mirror by its number, with its axle ALONG, the way OUT and the way from the axle to the side as it lies when shut. */
export function mirror(which) {
  const at = k => Array.from(mirrors.subarray(10*which+3*k, 10*which+3*k+3)), [tip, one, two] = [at(0), at(1), at(2)], middle = scaled(plus(plus(tip, one), two), 1/3), along = unit(plus(two, one, -1));
  let out = unit(cross(along, plus(tip, scaled(plus(one, two), .5), -1)));
  if (dot(out, middle) < 0) out = scaled(out, -1);
  return { which, tip, one, two, middle, along, out, side:cross(out, along) };
}
/** How far a mirror has to turn around its axle to throw the light of the star to a PLACE, in radii of the shell. */
export function leanTo({ middle, along, out, side }, place) {
  const aside = cross(along, plus(unit(plus(place, middle, -1)), unit(middle), -1)), turn = Math.atan2(dot(aside, out), dot(aside, side));
  return turn < 0 ? turn+Math.PI : turn;
}
/** From which place of the star the light comes that a mirror, turned by TURN, throws to a PLACE. Nothing if the place sees something else than the star in it. */
export function litFrom({ middle, along, out, side }, turn, place) {
  const normal = cross(plus(scaled(side, Math.cos(turn)), out, Math.sin(turn)), along), leaves = unit(plus(place, middle, -1)), comes = plus(leaves, normal, -2*dot(leaves, normal));
  const back = dot(middle, comes), beside = back*back-dot(middle, middle)+starSize*starSize;
  return back > 0 && beside > 0 ? plus(middle, comes, Math.sqrt(beside)-back) : undefined;
}
/** Where they stand in the sky over the crater after so many COUNTS: [how high over the horizon, how far beside the star], in radians. */
export function skyOver(counts) {
  const moon = moonAfter(counts), star = unit(plus(floats.shell.at, moon, -1)), beside = cross(moonsPole, star);
  return leaning.map(which => { const way = unit(plus(plus(floats.shell.at, intoHall(mirror(which).middle), floats.shell.radius), moon, -1)); return [Math.asin(dot(way, moonsPole)), Math.atan2(dot(way, beside), dot(way, star))]; });
}
