import { clipCues, entry, inShot } from './clip-clock.mjs';
import { nearerBy, starFree, starHere, toSky } from './fallen-light.mjs';
import { between, into, outOf, undone, within } from './frames.mjs';
import { nurbs } from './nurbs.mjs';
import { viewFrom } from './orbit-camera.mjs';
import { ringedLight, ringOpens, ringTilts } from './planet.mjs';

// The launch and the flight past the ringed planet are one shot in two scenes. The camera leaves
// the deck behind the buoy, falls with her towards the planet and passes it. Both scenes ask here,
// so nothing is to be seen of the change between them. The clock is that of the second scene,
// `rings`, and runs below zero while they are still in the first. Lengths are those of
// fallen-light.mjs, and so is the frame, unless it says otherwise.

const clamp = x => Math.max(0, Math.min(1, x));
const ease = (from, to, t) => { const u = clamp((t-from)/(to-from)); return u*u*(3-2*u); };
const mixed = (a, b, share) => a.map((v, i) => v+(b[i]-v)*share);
const unit = v => { const length = Math.hypot(...v); return v.map(x => x/length); };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];

/** The second of the launch in which `rings` begins. */
export const joined = clipCues['past-the-rings'].start-clipCues['buoy-away'].start;

// Where the ringed planet stands in the window of the bridge during the launch, as a direction.
export const ringedWay = unit([616-800, 688-450, 1260]);
// A frame with its y along AXIS, whose z looks to AHEAD as far as it can.
const upright = (axis, ahead) => { const right = unit(cross(axis, ahead)); return [...right, ...axis, ...cross(right, axis)]; };
// For the ship the ring lies otherwise to the star than for whoever passes the planet. This takes
// a direction from the frame of the planet into the sky of the bridge window as the ship has it.
const begins = -.059;
const fromShip = (() => {
  const right = unit(cross([0, 1, 0], ringedWay)), up = cross(ringedWay, right), flat = Math.sqrt(1-ringOpens**2);
  const axis = [0, 1, 2].map(i => flat*(Math.cos(ringTilts)*up[i]-Math.sin(ringTilts)*right[i])-ringOpens*ringedWay[i]);
  return within(upright(axis, ringedWay), undone(upright([0, 1, 0], [Math.sin(begins), 0, Math.cos(begins)])));
})();
/** The same at any second. The sky turns from the one to the other while the planet hides more and more of it. */
export const skyward = seconds => between(fromShip, toSky, ease(.6, 3.1, seconds));
const star = outOf(toSky, starHere), lightFromShip = [ringedLight[0]*Math.cos(begins)+ringedLight[2]*Math.sin(begins), ringedLight[1], ringedLight[2]*Math.cos(begins)-ringedLight[0]*Math.sin(begins)];

/**
 * What changes for the eye between the ship and the planet. From the look that the planet has in every
 * window it goes over to its own, dark one, as SETTLED goes from 0 to 1 and the star sets behind it.
 * AWAY says how far the buoy has left the light of the green world behind her.
 */
export function onTheWay(seconds) {
  const seen = skyward(seconds), here = into(seen, star);
  return { skyward:seen, star:here, nearer:1+(nearerBy-1)*ease(-4, 3, seconds), settled:ease(.5, 3.2, seconds), away:ease(-3.6, 2.6, seconds),
    light:unit(mixed(lightFromShip, starHere, ease(-3.5, 2.4, seconds))) };
}

/**
 * The camera. The planet comes nearer because the camera flies there: the lens stays the same. It
 * falls faster and faster and slows down over the night of the broken world, whose weight bends the
 * way around its edge. As Sophia says “now” the star comes out, and light runs over the ring. Then
 * low over the ring, leaning into the curve like the buoy ahead. As the star begins to count, the
 * camera rises, so that one sees each dark wave come all the way over the ring, past the small
 * moon, and at the end the ring is a road to the star.
 */
// Degree 5, see nurbs.mjs. Up to 0 it follows the flight closely, so that it holds level with the bridge.
// From there to the edge of the planet it is one wide arc without a turn back.
const camera = nurbs([-5.4, -4.4, -3.4, -2.4, -1.4, -0.4, 0.8, 2.4, 4, 5.6, 7.2, 8.8, 10.6, 12.6, 15], [
  // weight, place, where it looks to, roll, lens
  [1, 0.8727, 2.4126, -14.764, -0.0972, -0.316, 0.9438, -0.2972, 1316.47],
  [1, 0.8728, 2.4157, -14.7829, -0.0975, -0.301, 0.9487, -0.2971, 1328.79],
  [1, 0.8721, 2.4191, -14.8041, -0.0969, -0.2728, 0.9577, -0.2967, 1348.14],
  [1, 0.8898, 2.4412, -14.9406, -0.0923, -0.2358, 0.9676, -0.2959, 1355.32],
  [1, 0.7786, 2.19, -13.4075, -0.0891, -0.2197, 0.9717, -0.2956, 1345.87],
  [1, 0.6505, 1.7561, -10.7321, -0.089, -0.2107, 0.9732, -0.2948, 1352.38],
  [1, 0.442, 1.2861, -7.8918, -0.0826, -0.2081, 0.9752, -0.2952, 1348.43],
  [1, 0.3592, 0.8869, -5.4025, -0.0822, -0.2072, 0.9734, -0.2886, 1350.96],
  [1, 0.1622, 0.5988, -3.6717, -0.0951, -0.2083, 0.9785, -0.3164, 1353.42],
  [1.2, -0.3941, 0.3759, -2.8515, 0.1766, -0.1411, 0.9866, -0.0601, 1289.15],
  [1.4, 0.0326, 0.322, -2.4241, 0.23, -0.0954, 0.9661, 0.1145, 1229.82],
  [1.2, -0.1585, 0.3457, -2.4131, -0.0353, -0.0597, 1.017, -0.0413, 1264.98],
  [1, 0.5961, 0.1619, -1.9245, 0.25, -0.0254, 0.9723, -0.0413, 1258.26],
  [1, 0.9816, 0.0843, -1.3434, 0.2096, 0.0231, 0.9776, -0.2654, 1260.89],
  [1, 1.3762, -0.0507, -0.7868, 0.0949, 0.0512, 0.9984, -0.171, 1259.3],
  [1, 1.5432, 0.1833, -0.3456, 0.1327, -0.0318, 0.9897, -0.009, 1260.45],
  [1, 1.6056, 0.1613, -0.0982, 0.132, -0.0171, 0.9917, -0.0241, 1259.81],
  [1, 1.6473, 0.1727, 0.0454, 0.14, -0.0252, 0.9899, 0.0007, 1259.97],
  [1, 1.6669, 0.1776, 0.1177, 0.1431, -0.0291, 0.9891, 0.0143, 1260.06],
]);
// In the end the camera looks down a little, so that the star and the buoy rise in the picture. The
// next scene begins with the star at the same place, see dawnWatch in film-angles.mjs.
const looksDown = seconds => { const t = clamp((seconds-10.2)/4.6); return .0665*t*t*t*(t*(6*t-15)+10); };
export function chase(seconds) {
  const v = camera(seconds), from = v.slice(0, 3);
  v[4] -= looksDown(seconds);
  return viewFrom(from, from.map((x, i) => x+v[3+i]), { roll:v[6], focal:v[7] });
}

// Where the camera sees the buoy: right, up and ahead in her own lengths, another curve of the same
// kind. Behind her there is always the black planet or dark space: before the shell of the star
// her wings would look like its plates.
const places = nurbs([-5.4, -4.4, -3.2, -2, -0.8, 0.8, 2.6, 4.4, 6.4, 8.4, 10.4, 12.6, 15], [
  [1, 23.859, -22.9376, 469.542],
  [1, 24.6833, -28.8423, 470.079],
  [1, 25.852, -39.7987, 472.883],
  [1, 24.5108, -45.4226, 450.817],
  [1, 20.2312, -38.8958, 676.075],
  [1, 25.6441, 2.3419, 1526.8],
  [1, 32.5603, 53.3499, 2577.07],
  [1, 42.8807, 68.4724, 2901.79],
  [1, 100.023, 4.7563, 2327.16],
  [1, 66.0015, -56.8526, 1725.45],
  [1, -131.351, 6.2202, 1779.05],
  [1, -609.243, 127.899, 2012.99],
  [1, -460.941, 187.714, 1933.71],
  [1, -496.739, 208.705, 2278.17],
  [1, -514.226, 205.246, 2526.02],
  [1, -530.733, 206.026, 2723.68],
  [1, -539.762, 206.1, 2827.18],
]);
/** When her engine lights, on the big entry of the music. */
export const burns = inShot('buoy-away', entry);
// Her engine throws her ahead, and it takes the camera two seconds to come after her. So she gets
// smaller all the time until both fly equally fast.
const leap = 620, lags = 1.6;
export function placeOfHer(seconds) {
  const [right, up, ahead] = places(seconds), since = Math.max(0, seconds+joined-burns);
  return [right, up+ahead*looksDown(seconds), ahead+leap*(since/lags*Math.exp(1-since/lags))**2];
}

/** The camera and all that it finds on this way, by the second. */
export function chasing(seconds) {
  const view = chase(seconds), way = onTheWay(seconds);
  return { ...view, ...way, free:starFree(view.from, way.star), planet:view.from.map(v => -v) };
}
