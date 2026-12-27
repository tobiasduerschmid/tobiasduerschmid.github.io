// Where everything stands in the picture of the ship's telescope, and how the telescope and the camera move. In the last
// picture the camera looks along z, x is to the right and y up, away from the hull. One length is 2.25 metres.
import { sleeves } from './ship-telescope-sizes.mjs';

export const focal = 800, horizon = 560;
/** The direction that stands at a place of the last picture, 1600 x 900 from the upper left. */
export const wayTo = ([x, y]) => { const v = [(x-800)/focal, (horizon-y)/focal, 1], l = Math.hypot(...v); return v.map(k => k/l); };
/** The moon in the last picture. The tube ends up pointing exactly at it. */
export const moonAt = [190, 165];
/** The mount on the hull, and how high its bearings are. */
export const stationAt = { place:[7.43, 0, 18.57], high:6.3 };
const degree = Math.PI/180;
/** The way to the star: far to the right of the moon, as its thin crescent says, and high enough over the hull to light its decks. */
export const starWay = (() => { const a = 52*degree, h = 37*degree; return [Math.sin(a)*Math.cos(h), Math.sin(h), Math.cos(a)*Math.cos(h)]; })();

const soft = (x, a, b) => { const t = Math.min(1, Math.max(0, (x-a)/(b-a))); return t*t*t*(t*(6*t-15)+10); };
// The shot begins in the middle of the movement, and the zoom to the moon takes over before it has quite come to rest. Something so heavy gathers speed slowly, keeps it, and is
// braked for longer than it was pushed. The share of the way is the sum of its speed, and is 1 when the telescope points at the moon.
const steps = 640, lasts = 6.4, cut = 4.2;
function heavy(speed) {
  const way = [0], at = t => { const x = Math.min(steps, Math.max(0, t/lasts*steps)), i = Math.min(steps-1, Math.floor(x)); return way[i]+(way[i+1]-way[i])*(x-i); };
  for (let i = 1; i <= steps; i++) way.push(way[i-1]+speed((i-.5)*lasts/steps));
  return t => at(t)/at(cut);
}
const braked = (t, from) => .13+.87*(1-soft(t, from, cut+.3)), ends = t => 1-soft(t, cut, lasts);
// The telescope turns away later than the camera goes round it, so that one looks into the golden mirror for as long as possible.
const turnsBy = heavy(t => (.22+.78*soft(t, 0, 3.0))*braked(t, 2.2)*ends(t)), goesBy = heavy(t => (.72+.28*soft(t, 0, 1.6))*braked(t, 2.2)*ends(t));
const end = (([x, y, z]) => ({ aside:Math.atan2(x, z), up:Math.asin(y) }))(wayTo(moonAt));
// At first the camera stands so that one looks into the mouth of the telescope.
const seenFrom = -130*degree, away = 16, begin = { aside:seenFrom+17*degree, up:3*degree };
const mix = (a, b, s) => a+(b-a)*s;
/** The two angles of the telescope, in radians: around the track and between its arms. */
export function aimAt(seconds) { const s = turnsBy(seconds); return { aside:mix(begin.aside, end.aside, s), up:mix(begin.up, end.up, s) }; }
/** How far the two sleeves of the light shade have come out of the tube. */
export const slidesAt = seconds => [sleeves.out*soft(seconds, 1.6, 5.4), 2*sleeves.out*soft(seconds, 1.6, 5.4)];
/** Where the camera stands, and how far it is turned to the right. It goes round the telescope until the moon is in the picture. */
export function eyeAt(seconds) {
  const s = goesBy(seconds), [x, , z] = stationAt.place, last = Math.atan2(-x, -z), a = mix(seenFrom, last, s), d = mix(away, Math.hypot(x, z), s);
  return { place:[x+d*Math.sin(a), mix(5.9, 5, s)+.003*seconds, z+d*Math.cos(a)], aside:mix(seenFrom+Math.PI-Math.atan(50/focal), 0, s) };
}
/** How large the moon is in this picture, a radius in units. */
export const moonFromHere = 2;
/** How long the moon grows to us, in one even breath, until the next shot goes on with it at the same pace. */
// Start as the test light falls. The zoom gathers the most speed on
// the accent at 138.25, 4.69 seconds after the cut to the telescope.
export const zooms = [2.28, 7.1];
// It comes to its place sooner than to its size, and so the planet beside it slides out in time.
const pans = [2.8, 5.8];
/**
 * We follow the look of the telescope: the picture is enlarged around the moon until it stands where NEXT, its disc [x, y, radius] in the shot that follows, has it at that moment.
 * AROUND is the place that is enlarged, TO where it stands then, both from the upper left.
 */
export function zoomAt(seconds, next) {
  const share = soft(seconds, ...zooms), pan = soft(seconds, ...pans), { aside } = eyeAt(seconds), [x, y, z] = wayTo(moonAt), [c, s] = [Math.cos(aside), Math.sin(aside)], ahead = z*c+x*s;
  const around = [800+(x*c-z*s)/ahead*focal, horizon-y/ahead*focal]; if (!share) return { around, to:around, larger:1 };
  return { around, to:[0, 1].map(i => mix(around[i], next[i], pan)), larger:Math.exp(share*Math.log(next[2]/moonFromHere)) };
}
/** The band of the Milky Way as a frame: along it, across it and towards its middle. In the last picture it rises behind the telescope. */
export const band = (() => {
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], unit = v => v.map(k => k/Math.hypot(...v)), pole = unit(cross(wayTo([330, 520]), wayTo([1050, 20]))), to = wayTo([760, 220]), off = to.reduce((sum, v, i) => sum+v*pole[i], 0), middle = unit(to.map((v, i) => v-off*pole[i]));
  return [...cross(pole, middle), ...pole, ...middle];
})();
/** The test lamp before the great mirror goes out as the telescope turns away. */
export const floodAt = seconds => 1-soft(seconds, 2.6, 4.2);
