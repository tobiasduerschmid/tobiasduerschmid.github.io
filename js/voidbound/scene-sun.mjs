import { beat, dimLength, lastPrime } from './count.mjs';
import { prologue } from './narrative.mjs';
import { dockStop } from './edit.mjs';
import { launchBlock } from './launch-uniforms.mjs';
import { dockEarth, dockSun } from './light-places.mjs';
import { earthViews } from './earth-views.mjs';

// Longitude increases eastward on the map. Sample farther west at a
// fixed viewing angle so each coastline moves east with the globe.
export const earthDaySeconds = 86164.099;
export const earthMapTurnsPerSecond = -1 / earthDaySeconds;
// Native camera positions. The software player uses the baked exposure.
export const orbitExposure = 2.55;
export const bridgeExposure = 6.2;
// Geometry crops in the software camera's 1600 × 900 frame. A separate
// lighting pass carries the reflected light beyond the shutter itself.
export const shutterCrops = {
  lost: { x: 398, y: 36, width: 256, height: 256, grid: 3 },
  bridge: { x: 826, y: 0, width: 416, height: 396, grid: 4 },
};
export { dockSun };
// The window of the bridge, which the exercise's board draws too.
export { glassOutline } from './bridge-glass.mjs';
export const bridgeSun = [1030, 710];
// The collector's plates are opaque. At full closure they hide this
// fraction of the star's disc; the surface between them never changes.
// Everything the star lights, directly or by reflection from its lit
// planet, receives the light that still passes. Self-luminous sources
// (other stars, the nebula, screens, lamps, the night side) do not.
export const blocked = .5;
/** The fraction of the star's light still reaching the system, for a closure `count` from 0 to 1. */
export function sunlight(count) {
  return 1 - blocked * count;
}
/**
 * The same light for a material that is lit in amounts of light and turned into tones of the screen
 * afterwards. `sunlight` counts in those tones, which are a root of the light. So ship, dish and ring
 * darken as far as the sky and the clouds beside them.
 */
export const lightLeft = count => sunlight(count)**2.2;
/** The same transmission in a shader. `fallen` is mostly the closure, see lightLoss in count.mjs. */
export const sunlightShader = `uniform float fallen;
float sunlight() { return 1. - ${blocked.toFixed(4)} * fallen; }`;
// Portrait lighting still reads the earlier names of the same loss.
export const directLoss = blocked;
export const skyLoss = blocked;

// Keep only group boundaries, not millions of individual closures. The
// signal starts over after the last prime. Leave two empty beats between primes.
function primeGroups(limit) {
  const composite = new Uint8Array(limit + 1);
  const boundaries = [0];
  for (let prime = 2; prime <= limit; prime++) {
    if (composite[prime]) continue;
    for (let j = prime*prime; j <= limit; j += prime) composite[j] = 1;
    boundaries.push(boundaries.at(-1) + prime + 2);
  }
  return boundaries;
}

let groups;
const resumes = new Map(), lastSeen = prologue.findLast(shot => shot.scene === 'bridge' && shot.count)?.count.at(-1);
// The ship arrives mid-count. Play carries on with the prime after the LAST
// group that the film has shown, beginning with that group's rest.
function endOf(last, groups) {
  let prime = 0, i = 0;
  while (i < groups.length-1 && prime < last) prime = groups[i+1] - groups[i++] - 2;
  return prime === last ? groups[i] - 2 : 0;
}

// Outside the narrated film the shutters move at one third speed.
// Both the bridge and its interview frame pass the seconds since play began, and the LAST group
// that was seen before, which is that of the opening if nothing is said.
export function orbitShutter(seconds, last = lastSeen) {
  groups ??= primeGroups(lastPrime);
  if (!resumes.has(last)) resumes.set(last, endOf(last, groups));
  const position = (resumes.get(last) + seconds / (3*beat)) % groups.at(-1);
  let low = 0, high = groups.length-1;
  while (high-low > 1) {
    const mid = (low+high) >> 1;
    if (groups[mid] <= position) low = mid;
    else high = mid;
  }
  if (position >= groups[high]-2) return 0;
  const phase = (position - Math.floor(position) - .5) * beat/dimLength;
  return Math.abs(phase) < .5 ? Math.cos(Math.PI*phase) ** 2 : 0;
}
export const earthMotion = `
float earthTurns(float elapsed) { return elapsed * ${earthMapTurnsPerSecond}; }
vec2 cloudDrift(float elapsed) { return earthTurns(elapsed) * vec2(2.,-.25); }
`;

// Share the position of each luminous source between the sky, the hulls
// and their shadow passes. The orbit and dock cameras measure y down from
// the top, the bridge camera measures y up from the bottom.
export const orbitDawn = `
${launchBlock}
float dawn(float seconds) { return smoothstep(0.,31.,seconds); }
`;
export const orbitalSun = `
${orbitDawn}
// The disc of Earth in the two shots from an orbit, from the table of its views.
float orbitRadius(float launch) { return mix(${earthViews.departure.disc.radius.toFixed(1)},${earthViews.lost.disc.radius.toFixed(1)},launch); }
vec2 orbitCenter(float t, float launch) {
  // Ease into a hold. A reversing pan overwhelms the slow sidereal
  // rotation during the second half of the sunrise and on long holds.
  float pan = 52.*atan(t*.096);
  vec2 middle = mix(vec2(${earthViews.departure.disc.middle}),vec2(${earthViews.lost.disc.middle}),launch);
  return middle+vec2(pan,16.*cos(t*.115)-takeoff.horizon);
}
vec2 orbitSun(float t, float launch) {
  vec2 center = orbitCenter(t,launch);
  // During the count, keep Earth's own sun just beyond the gate.
  float x = 1394. - 34.*sin(t*.083) + launch*334.;
  float d = x-center.x;
  float radius = orbitRadius(launch);
  float limb = center.y-sqrt(radius*radius-d*d);
  // In the departure shot the disc rises relative to the limb even
  // while the camera shifts the whole horizon.
  float height = launch > .5 ? 10.+10.*sin(.14*t) : mix(-6.,30.,dawn(t))-24.*(1.-takeoff.sunrise);
  return vec2(x,limb-height);
}`;

export const rescueSun = `
vec2 planetHorizon(float shot, float t) {
  if (shot==3.) return vec2(1448.,526.);
  return shot>.5 ? vec2(1488.,605.) : vec2(1030.,627.);
}
vec2 planetSun(float shot, float t) {
  vec2 source = shot > .5 ? planetHorizon(shot,t)-vec2(0.,17.) : vec2(${bridgeSun.join(',')});
  return source + vec2(9.,5.)*sin(t*.068);
}`;

export const riftSource = `
const vec2 riftCenter = vec2(1392.,283.);`;

/** How far the crane has gone right and up when it stops, in dock units. */
export const dockTrack = [132, -31];

export const dockCamera = `
${launchBlock}
const vec2 dockCenter = vec2(836.,470.5);
const float dockFocal = 1480.;
const vec2 dockSun = vec2(${dockSun.join(',')});
const vec2 dockEarth = vec2(${dockEarth.join(',')});
vec3 skyDirection(vec2 pixel) {
  return normalize(vec3((pixel-dockCenter)*vec2(1.,-1.),dockFocal));
}
vec3 dockRay() {
  return skyDirection(dockSun);
}
// The dolly runs parallel to the focal plane. The Sun and Earth are at
// infinity, so only nearby structures shift as a function of depth.
vec2 dolly(float t) {
  // Track past the near gantry, passing through the original survey
  // position at 4.8. Ease the crane to a stop as the ship gets her name.
  float track = (t-4.8)/(${dockStop}-4.8);
  float travel = sin(1.57079633*clamp(track,-1.,1.));
  return vec2(${dockTrack})*travel;
}
vec3 dockEye(float t) { return vec3(dolly(t)+vec2(0.,takeoff.climb),0.); }
// Shift the lens rather than tilt the camera: distant and near things move alike.
vec4 shiftLens(vec4 clip) {
  clip.y -= takeoff.tilt/dockCenter.y*clip.w;
  return clip;
}
// She and whatever is fixed to her follow a mark of their own.
vec4 trimLens(vec4 clip) {
  clip.y -= takeoff.trim/dockCenter.y*clip.w;
  return clip;
}
vec3 dockView(vec3 world, float t) {
  // She and the crane share the climb. Leave it out, it grows without end.
  return world - vec3(dolly(t)-vec2(0.,takeoff.gain),0.);
}
vec4 dockClip(vec3 eye) {
  return vec4(eye.xy*dockFocal/dockCenter,eye.z-1550.,eye.z);
}`;

export const radioSun = `const vec2 windowSun = vec2(423.,164.);`;
