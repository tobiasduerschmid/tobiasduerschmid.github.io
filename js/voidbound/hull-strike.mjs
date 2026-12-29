import { emerged, impact, secondsPerFilm } from './flight-time.mjs';
import { keelPoint } from './wanderer-frame.mjs';

// The rock that ends the jump, and what its push does to the ship. All of it
// is in keel space: along the keel to the bow, down, and out to starboard, as
// distances from the stern. Times are seconds of the viewer since the hit.

// The stream keeps its course across the drive. Only the boulder that
// strikes her passes farther aft, between the round lock and the aft ring.
const stream = keelPoint([844,394,78]);
/** Contact on the outside plating, aft of the shuttle bay, in keel space. */
export const strikePoint = [398.38,-15.34,103.04];
export const rockRadius = 50;
// She meets it from ahead, below and starboard. The ship does most of the
// flying, so all that hits her comes from ahead.
export const rockVelocity = [.52,.46,.72].map(share => -2230*share);
// The first ridge of the tumbling rock touches the side obliquely. Measured
// on rock 22320 at impact in asteroid.mjs, in fractions of its radius.
const contactRidge = [-.1724,-.2868,-.9918];
export const rockCentre = strikePoint.map((v,i) => v-rockRadius*contactRidge[i]);
// The rock is solid and the ship is mostly air, so it weighs a sixtieth of her.
const share = 1/60;
// Her engines and tanks are heavy, so she turns about a point aft of the
// middle. How hard she is to turn, as squared distances per unit of mass: a
// long hull rolls far more easily than it swings.
const balance = [330,0,0], inertia = [14000,85000,85000];

const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** How the ship drifts and turns once she is hit. In a vacuum nothing stops either. */
export const drift = rockVelocity.map(v => v*share);
export const tumble = cross(strikePoint.map((v,i) => v-balance[i]),drift).map((v,i) => v/inertia[i]);

/**
 * The camera draws near once the corridor is gone. Seen from it the hull grows
 * evenly, from its first distance to a nearer one. It steps aside too, so
 * that the whole ship stays in the picture and clear of the clock.
 */
export const closeIn = { from:emerged, lasts:1.35/secondsPerFilm, distance:2350, nearer:1.65, aside:[45,-95,0] };

const vec = v => `vec3(${v.map(n => n.toFixed(4)).join(',')})`;
// Needs jumpTravel.
export const hullStrike = `
const vec3 rockStream = ${vec(stream)}, rockCentre = ${vec(rockCentre)};
const float rockRadius = ${rockRadius.toFixed(1)};
const vec3 strikePoint = ${vec(strikePoint)}, rockVelocity = ${vec(rockVelocity)};
const vec3 balance = ${vec(balance)}, drift = ${vec(drift)}, tumble = ${vec(tumble)};
// Seconds since the hit, below zero before it.
float sinceHit(float t) { return (t-${impact.toFixed(1)})*${secondsPerFilm.toFixed(5)}; }
vec3 turnedBy(vec3 p, vec3 turn) {
  float angle = length(turn);
  if (angle == 0.) return p;
  vec3 axis = turn/angle;
  return p*cos(angle)+cross(axis,p)*sin(angle)+axis*dot(axis,p)*(1.-cos(angle));
}
// The impulse spreads through the frame over the first few hundredths of a second.
float pushed(float seconds) { return seconds <= 0. ? 0. : seconds-.06*(1.-exp(-seconds/.06)); }
vec3 knocked(vec3 keel, float seconds) {
  float s = pushed(seconds);
  return balance+turnedBy(keel-balance,tumble*s)+drift*s;
}
// How far she has come towards the camera along COURSE, and to the side.
vec3 closingIn(vec3 course, float t) {
  float near = smoothstep(${closeIn.from.toFixed(5)},${(closeIn.from+closeIn.lasts).toFixed(5)},t);
  return near*${vec(closeIn.aside)}-course*${closeIn.distance.toFixed(1)}*(1.-exp(-${Math.log(closeIn.nearer).toFixed(5)}*near));
}
`;
