import { aimed, lightStands, soft } from './cold-plates-cameras.mjs';
import { undone } from './frames.mjs';
import { raised } from './orbit-view.mjs';

// Where everything stands in the first picture of the clip, the ship by night over the green world. For the world, lengths are its radii and its middle is
// the origin. The camera flies along with the ship, so the ground and the aurora pass below and the stars stand still. They only drift through the picture,
// because the camera turns to the one yellowish star, the Sun, until it stands where it has its place in the Captain's window.

export const focal = 1180;
const unit = v => { const l = Math.hypot(...v); return v.map(x => x/l); }, mix = (a, b, t) => a+(b-a)*t, plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** By then the Sun stands still, and everything else has begun to sink away. */
export const arrives = 8.4, sinks = [7.8, 9.17];
/** The camera flies so high, and so far along in a second. */
const high = .062, speed = .0021;
/** The way to the Sun, a little above the edge of the world. */
export const sunWay = unit([-.02, .062, 1]);
const sunFrom = [596, 236];
export const sunAt = time => sunFrom.map((v, i) => mix(v, lightStands[i], soft(time, -2.6, arrives)));
export function cameraAt(time) {
  const { look } = aimed([0, 0, 0], sunWay, sunAt(time), { focal, roll:mix(.150, .118, soft(time, -2, 10)) }), gone = speed*time;
  return { from:[gone*.55, Math.sqrt((1+high)**2-gone*gone*1.3), gone], look, focal };
}

// The ship is drawn in lengths of her own, about 1700 from stern to bow, in the frame of the picture: x to the right, y up, z away from us.
const from = [430, -330, 3650], heading = [.955, .035, .29];
export function shipView(time) {
  const middle = [from[0]-54*time+2.2*time*time, from[1]+7*time, from[2]+46*time], ahead = unit(heading), level = unit(cross([-.05, 1, 0], ahead)), above = cross(ahead, level), frame = [...level, ...above, ...ahead];
  const into = v => [0, 3, 6].map(k => frame[k]*v[0]+frame[k+1]*v[1]+frame[k+2]*v[2]);
  return { from:plus(into(middle.map(v => -v)), [0, 40, 830]), look:undone(frame), focal, raised, star:into(unit([.35, .75, -.55])), left:[0, 400, 300], home:[0, 0, -1], homeShines:0, moonShows:0, thrust:.12, lamp:0 };
}
/** The band of the Milky Way as a frame: along it, across it and towards its middle. It leads from the ship to the Sun. */
export const band = (() => {
  const { look } = cameraAt(5), way = ([x, y]) => { const v = [x-800, 450-y, focal]; return unit([0, 1, 2].map(i => look[i]*v[0]+look[i+3]*v[1]+look[i+6]*v[2])); };
  const a = way([330, 60]), b = way([1330, 560]), pole = unit(cross(a, b)), middle = unit(plus(way([905, 350]), pole, -way([905, 350]).reduce((s, v, i) => s+v*pole[i], 0)));
  return [...cross(pole, middle), ...pole, ...middle];
})();
