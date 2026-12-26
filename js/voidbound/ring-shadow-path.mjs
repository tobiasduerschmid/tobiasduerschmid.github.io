import { starHere, toSky } from './fallen-light.mjs';
import { into } from './frames.mjs';

// What one sees of the ringed planet from the bridge, in its shadow, in the space of clip 1's flight past the ringed planet
// (fallen-light.mjs): lengths are radii of the planet, its middle is the origin, the ring lies in the plane y = 0, and the
// star stands still at `starHere`. How she has come there: ring-flight-path.mjs.

export const focal = 866;
const degree = Math.PI/180, unit = v => { const l = Math.hypot(...v); return v.map(x => x/l); }, plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], dot = (a, b) => a.reduce((s, v, i) => s+v*b[i], 0);
const mix = (a, b, t) => a+(b-a)*t;
/** A direction in the picture, from a place of it, 1600 x 900 from the upper left. */
const rayAt = ([x, y]) => unit([x-800, 450-y, focal]);

const starAround = Math.atan2(starHere[0], starHere[2])/degree;
/** MIDDLE is the way to the middle of the planet in the picture. */
function frameOf(middle, distance, rise, around, roll) {
  const heading = (starAround+around)*degree, from = [-Math.sin(heading)*Math.cos(rise), Math.sin(rise), -Math.cos(heading)*Math.cos(rise)].map(v => v*distance);
  // The frame of the picture: the planet stands at MIDDLE, and its axis leans by ROLL.
  const ahead = unit(from.map(v => -v)), level = unit(cross([0, 1, 0], ahead)), above = cross(ahead, level), c = Math.cos(roll), s = Math.sin(roll);
  const right = plus(level.map(v => v*c), above, s), up = plus(above.map(v => v*c), level, -s);
  // RIGHT, UP and AHEAD belong to the middle of the planet, which does not stand in the middle of the picture.
  const side = unit(cross([0, 1, 0], middle)), high = cross(middle, side);
  const columns = [0, 1, 2].flatMap(i => [0, 1, 2].map(k => side[i]*right[k]+high[i]*up[k]+middle[i]*ahead[k]));
  return { from, look:columns, starInPicture:into(columns, starHere), middle };
}
/** The camera in the window of the bridge, in seconds after 245.55 s. The star stays behind the planet. Slowly the camera draws away and comes to rest. */
export function windowStands(seconds) {
  const go = seconds/24, away = 1-(1-Math.min(1, seconds/10.4))**2;
  return frameOf(rayAt([mix(1045, 1000, go), mix(208, 196, go)]), mix(2.34, 2.64, away), mix(7.4, 7.0, go)*degree, mix(10.5, 9, go), -13.5*degree);
}
/** The camera for the planet, its ring and the stones. DIMS is how much of the star's light is gone, and with it the ring, the haze and the edge of the planet go dark. PLATES is how far its own plates are shut. */
export function windowView(seconds, dims = 0, plates = dims) {
  const { from, look } = windowStands(seconds);
  return { from, look, focal, dims, plates, glare:0, opened:1, skyward:toSky, star:starHere, nearer:1, free:1, planet:from.map(v => -v) };
}
/** The clock of the stones and of the planet at the cut. */
export const engineClock = 13.45;
