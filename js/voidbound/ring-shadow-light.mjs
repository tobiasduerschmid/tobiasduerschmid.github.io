import { starHalf, starHere } from './fallen-light.mjs';

/** The light of the star near the ringed planet, as in fallen-light.mjs. But there the star begins to count again by the clock of clip 1. Here what its
 *  plates do comes from the clock of this clip. */
/** The part of its light that everything loses when the star shuts its plates. */
export const taken = .88;
const light = counted => `
const vec3 starWay = vec3(${starHere.map(v => v.toFixed(5)).join(',')});
// What the planet leaves of the starlight at a place near the ring. The farther behind it, the softer the edge of its shadow.
float starAt(vec3 at) {
  float behind = -dot(at,starWay), past = length(cross(at,starWay)), wide = .012+${starHalf.toFixed(4)}*max(0.,behind);
  return behind < 0. ? 1. : smoothstep(1.-wide,1.+wide,past);
}
${counted ? 'uniform float dims; // how far the plates of the star are shut' : ''}
float passing(vec3 at) { return ${counted ? '1.-'+taken+'*dims' : '1.'}; }`;
export const ringLight = light(false);
/** The same for what has no other way to learn how far the plates are shut. */
export const countedLight = light(true);
