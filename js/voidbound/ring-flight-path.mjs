import { starFree, starHere, toSky } from './fallen-light.mjs';
import { into, outOf, within } from './frames.mjs';
import { viewFrom } from './orbit-camera.mjs';
import { lightStands } from './cold-plates-cameras.mjs';
import { focal as windowFocal, windowStands } from './ring-shadow-path.mjs';

// Where everything stands on the flight across the rings, in the space of the ringed planet (fallen-light.mjs): lengths are its radii, its middle is
// the origin and the ring lies in the plane y = 0. The times are seconds after the cut at 236.10 s. The way of the ship and the moon are fixed in that
// space, and the camera is told from the ship: beside her, then behind her, then high over the ring.

export const lasts = 9.45;
const unit = v => { const l = Math.hypot(...v); return v.map(x => x/l); }, plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const soft = (x, a, b) => { const t = Math.min(1, Math.max(0, (x-a)/(b-a))); return t*t*t*(t*(6*t-15)+10); }, mix = (a, b, t) => a+(b-a)*t, degree = Math.PI/180;

// Places are easier to think of on a plan: towards the star along the ring, up, and to the left of that.
const level = Math.hypot(starHere[0], starHere[2]), [c, s] = [starHere[0]/level, starHere[2]/level];
const placed = ([ahead, up, left]) => [ahead*c-left*s, up, ahead*s+left*c];

/** The small moon, in the shadow of the planet: where the window of the bridge shows its light in the next shot, on the way that she flies on. */
export const moon = (() => { const { from, look } = windowStands(0); return { at:plus(from, unit(outOf(look, [lightStands[0]-800, 450-lightStands[1], windowFocal])), .95), size:.0175 }; })();

/** One unit of the drawing of the ship, which is 1655 of them long. */
export const shipUnit = .052/1655;
const begins = placed([-1.45, .088, -2.05]), speed = .096, step = .02, early = -1.2;
// She comes down to the ring, glides low over it, and then raises her bow until it points at the moon, so that her engines leave a line that leads there.
const wayThere = (([x, , z]) => unit([x, 0, z]))(plus(moon.at, begins, -1)), farAway = Math.hypot(moon.at[0]-begins[0], moon.at[2]-begins[2]);
// How high she is, every fiftieth of a second, from a little before the cut on.
const heights = [begins[1]+.008];
for (let i = 0; i < (lasts+1.5-early)/step; i++) {
  const t = early+i*step, y = heights[i], down = -.0125*soft(t, -1.6, .6)*(1-soft(t, 1.8, 4.6)), rises = soft(t, 4.0, 6.8);
  heights.push(y+step*mix(down, speed*(moon.at[1]-y)/(farAway-speed*t), rises));
}
const heightAt = t => { const x = Math.max(0, (t-early)/step), i = Math.min(heights.length-2, Math.floor(x)); return heights[i]+(heights[i+1]-heights[i])*(x-i); };
export const shipAt = t => { const [x, , z] = plus(begins, wayThere, speed*t); return [x, heightAt(t), z]; };
// At first she lies in a bank, with her deck towards the star, and she comes out of it on her way down to the ring.
const banks = t => 27*degree*(1-soft(t, .6, 4.4));
/** Her axes: to starboard, up, and along her keel to the bow. */
export const shipFrame = t => {
  const ahead = unit(plus(shipAt(t+.05), shipAt(t-.05), -1)), right = unit(cross([0, 1, 0], ahead)), up = cross(ahead, right), lean = Math.cos(banks(t)), over = Math.sin(banks(t));
  return [...plus(right.map(v => v*lean), up, -over), ...plus(up.map(v => v*lean), right, over), ...ahead];
};

// A curve through all marks [time, ...values], without a jump in its speed or in the change of it.
function through(marks) {
  const n = marks.length-1, step = i => marks[i+1][0]-marks[i][0], slope = (i, k) => (marks[i+1][k]-marks[i][k])/step(i);
  const bends = marks[0].map((_, k) => {
    if (!k) return [];
    const upper = [0], rest = [0], bend = Array(n+1).fill(0);
    for (let i = 1; i < n; i++) { const p = 2*(step(i-1)+step(i))-step(i-1)*upper[i-1]; upper[i] = step(i)/p; rest[i] = (6*(slope(i, k)-slope(i-1, k))-step(i-1)*rest[i-1])/p; }
    for (let i = n-1; i > 0; i--) bend[i] = rest[i]-upper[i]*bend[i+1];
    return bend;
  });
  return t => {
    let i = 0; while (i < n-1 && t > marks[i+1][0]) i++;
    const h = step(i), b = (t-marks[i][0])/h, a = 1-b;
    return marks[0].slice(1).map((_, j) => a*marks[i][j+1]+b*marks[i+1][j+1]+((a**3-a)*bends[j+1][i]+(b**3-b)*bends[j+1][i+1])*h*h/6);
  };
}
// Where the camera is, from the middle of her stern, in units of her drawing: to starboard, up, ahead. Where it looks: how far to starboard of her keel,
// how far up from it, and how much it leans, in degrees. The last is its focal length for a picture 1600 wide. All of it is told in her own frame.
const marks = [
  [-1, 212, 60, 1240, -78, 2, -5, 800],
  [0, 216, 64, 1110, -74, 1, -5, 800],
  [1.4, 236, 76, 815, -65, -1.5, -4.5, 800],
  [2.6, 285, 120, 110, -46, -4.5, -3, 795],
  [3.7, 360, 170, -640, -22, -5, 0, 785],
  [5.0, 430, 215, -1080, 1, -4.5, 1, 765],
  [6.3, 450, 420, -1230, 14, -10, 1, 730],
  [7.8, 420, 1130, -1590, 26, -19, 0, 675],
  [9.45, 370, 1960, -1930, 29.2, -26.8, 0, 640],
  [10.5, 360, 2280, -2050, 30, -27.6, 0, 632],
];
const camera = through(marks);
export function cameraAt(t) {
  const [aside, up, ahead, turned, rise, roll, focal] = camera(t), frame = shipFrame(t), at = [aside, up, ahead], high = rise*degree, way = turned*degree;
  const { look } = viewFrom(at, plus(at, [Math.sin(way)*Math.cos(high), Math.sin(high), Math.cos(way)*Math.cos(high)]), { roll:roll*degree });
  return { from:plus(shipAt(t), outOf(frame, at), shipUnit), look:within(frame, look), focal };
}
/** The clock of the stones and of the planet. */
export const clockAt = t => 4+t;
/** The camera for the planet, its ring and the stones. DIMS is how much of the star's light everything around it loses, PLATES how far its own plates are shut. */
export function flightView(t, dims = 0, plates = dims) {
  const { from, look, focal } = cameraAt(t);
  return { from, look, focal, dims, plates, glare:starFree(from)*(1-.88*plates), opened:0, skyward:toSky, star:starHere, planet:from.map(v => -v), nearer:1, free:1 };
}
// On her the starlight comes from farther ahead than the star stands, so that it grazes along her flank: her edges shine and her arches and masts throw long
// shadows. The bank gives her deck its share. Later, when we are behind her, it comes more and more from where the star is.
const lightFrom = t => { const [x, y, z] = into(shipFrame(t), starHere), later = soft(t, 2.2, 5); return unit([x*mix(.10, .55, later), y+mix(.02, .30, later), z+mix(1.0, .55, later)]); };
/** The camera in the space of the ship. */
export function shipView(t) {
  const { from, look, focal } = cameraAt(t), frame = shipFrame(t);
  return { from:into(frame, plus(from, shipAt(t), -1)).map(v => v/shipUnit), look:[0, 3, 6].flatMap(k => into(frame, look.slice(k, k+3))), focal, star:lightFrom(t) };
}
/** Where a PLACE stands in the picture of 1600 x 900, from the upper left, and how far away it is. */
export function inPicture(t, place) {
  const { from, look, focal } = cameraAt(t), [x, y, z] = into(look, plus(place, from, -1));
  return [800+focal*x/z, 450-focal*y/z, z, focal];
}
