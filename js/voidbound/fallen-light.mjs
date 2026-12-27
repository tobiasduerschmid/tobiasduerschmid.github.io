import { inShot } from './clip-clock.mjs';
import { allShut, clipDim, clipDims, clipRuns } from './count.mjs';
import { blocked, bridgeSun } from './scene-sun.mjs';

// The light near the ringed planet, for everything that ringed-world.mjs shows. Lengths
// are in radii of the planet, whose middle is the origin and whose axis is y, so the
// ring lies in the plane y = 0.

// The picture leans, so that the star stands low over the ring.
const leaning = -.618;
const [c, s] = [Math.cos(leaning), Math.sin(leaning)];
const star = [bridgeSun[0]-800, bridgeSun[1]-450, 1260], far = Math.hypot(...star);
/** The way to the star from here. */
export const starHere = [star[0]*c-star[1]*s, star[0]*s+star[1]*c, star[2]].map(v => v/far);
/** Takes a direction from here to the space of the bridge window, which the sky is painted in. */
export const toSky = [c, -s, 0, s, c, 0, 0, 0, 1];
// She has come closer to the star, so it looks larger than from the ship.
export const nearerBy = 1.42;
/** Half the width of its disc, in radians. */
export const starHalf = 80*nearerBy/1260;

const dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
/** How much of the star the planet leaves free, seen from PLACE. WAY is the way to the star from there. */
export function starFree(place, way = starHere) {
  const along = dot(place, way);
  if (along > 0) return 1;
  // How far its middle stands above the edge, as a share of its own half width.
  const beyond = (Math.hypot(...place.map((v, i) => v-along*way[i]))-1)/-along/starHalf;
  const t = Math.min(1, Math.max(0, .5+.5*beyond));
  return t*t*(3-2*t);
}

// When the star begins to count again, by the clock of this shot.
const pulse = inShot('past-the-rings', clipRuns.at(-1).start);
/** How far the light of the star has fallen, as `lightLost` in count.mjs has it. */
export const shutAt = seconds => allShut*clipDim(seconds-pulse, 1);
// Light needs a tenth of a second for the radius of the planet, which is a little smaller than Saturn. So
// each dimming runs over the ring as a dark wave, close enough behind the star that one sees where it comes from.
// It begins at the edge towards the star as the plates shut. The time that the light needs from there to the lens is left out.
const lightNeeds = .12, reach = 2.34;
/** How far the light at PLACE has fallen. */
export const fallenAt = (seconds, place) => shutAt(seconds-lightNeeds*(reach-dot(place, starHere)));

export const vec = v => `vec3(${v.map(n => n.toFixed(5)).join(',')})`;
/** The light of the star at any place. It needs the uniform time. */
export const ringLight = `
const vec3 starWay = ${vec(starHere)};
// What the planet leaves of the starlight at a place near the ring. The farther behind
// it, the softer the edge of its shadow.
float starAt(vec3 at) {
  float behind = -dot(at,starWay), past = length(cross(at,starWay));
  float wide = .012+${starHalf.toFixed(4)}*max(0.,behind);
  return behind < 0. ? 1. : smoothstep(1.-wide,1.+wide,past);
}
// The dark waves with which each dimming of the star runs over everything here.
float shutAt(float t) {
  float since = t-${pulse.toFixed(3)}, own = mod(since,${clipDims.step.toFixed(3)});
  return since < 0. ? 0. : ${allShut.toFixed(3)}*smoothstep(0.,${clipDims.shuts.toFixed(3)},own)*smoothstep(${(clipDims.shuts+clipDims.stays+clipDims.opens).toFixed(3)},${(clipDims.shuts+clipDims.stays).toFixed(3)},own);
}
float passing(vec3 at) {
  float left = 1.-${blocked.toFixed(3)}*shutAt(time-${lightNeeds.toFixed(3)}*(${reach.toFixed(3)}-dot(at,starWay)));
  // As an amount of light, like lightLeft in scene-sun.mjs. The dark tones of the ring fall
  // steeper than those of a sky, so less of it makes both darken alike.
  return pow(left,1.6);
}`;
