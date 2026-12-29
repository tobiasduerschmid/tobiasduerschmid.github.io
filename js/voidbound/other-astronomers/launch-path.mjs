// The camera and vehicle are sampled from absolute shot time. Metres above
// mean sea level are positive. The cut compresses the climb into orbit.
import { bankOffset, harbourBearing } from './launch-channel.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

// One clock for the hull, camera, wake and drops on the lens. Give the
// window and waterline a little longer. Spend the extra 1.8 seconds
// after ignition on the climb and the first look back at the planet.
// Easing both ends preserves the speed where the camera joins the crew.
export function flightTime(seconds, duration = 18.1) {
  const end = 12.7, approach = 16.3, extra = 1.8;
  const elapsed = seconds * (approach + extra) / duration;
  const climb = T.MathUtils.smoothstep(elapsed, 11.4, 16.8);
  const t = (elapsed - extra * climb) * end / approach;
  const watch = .19 * T.MathUtils.smoothstep(t, 0, 3.1);
  const surface = .20 * T.MathUtils.smoothstep(t, 6.9, 8.7);
  return t - (watch + surface) * (1 - T.MathUtils.smoothstep(t, 9.6, end));
}

/** The great moments: it is let go, the nose breaks through, the foot is free, the engines go out. */
export const moments = { free:5.0, nose:7.32, foot:0, out:10.35 };
// One unit along the assisted rise spans 4.8 real seconds. When the hull
// leaves the water it coasts under gravity until the main engines catch.
export const waterRate = 4.8, gravity = 9.81;
const halfLength = 45;
const rest = -90, wait = moments.nose - moments.free, steps = 100;
moments.foot = moments.free + wait*Math.cbrt(3);

const bump = (t, a, b, c, d) => T.MathUtils.smoothstep(t, a, b)*(1 - T.MathUtils.smoothstep(t, c, d));
/** By what share of itself the way behind the vessel grows in a second. It begins with what the third power has at that moment. */
const growth = t => 3/(moments.foot - moments.free)*(1 - T.MathUtils.smoothstep(t, 10, 11.2)) + 3.75*bump(t, moments.foot, 9.3, 9.8, 11.2) + .05*T.MathUtils.smoothstep(t, 10, 11.2);
const table = [135];
for (let i = 0; i < 600; i++) table.push(table[i]*Math.exp(growth(moments.foot + (i + .5)/steps)/steps));

const exitSpeed = 3*135 / ((moments.foot - moments.free)*waterRate);
const motorStart = 12, motorFull = 19;
const coast = seconds => (exitSpeed - .5*gravity*seconds)*seconds;
export const ignition = moments.foot + (exitSpeed - Math.sqrt(exitSpeed**2 - 2*gravity*motorStart))/(gravity*waterRate);

/** Height of the vessel's middle above the sea. */
export function heightAt(t) {
  if (t <= moments.free) return rest;
  if (t <= moments.foot) return rest + 45*((t - moments.free)/wait)**3;
  const x = Math.min((t - moments.foot)*steps, 599), i = Math.floor(x);
  const powered = rest + table[i]*(table[i + 1]/table[i])**(x - i);
  if (t >= ignition + .46) return powered;
  const ballistic = halfLength + coast(waterRate*(t - moments.foot));
  return T.MathUtils.lerp(ballistic, powered, T.MathUtils.smootherstep(t, ignition, ignition + .46));
}

// Measure from the actual bottom of the mesh. Both the hot plume and
// the light it casts wait until even the breaking collar is well below it.
export function thrustAt(t, bottom) {
  return T.MathUtils.smoothstep(heightAt(t) + bottom, motorStart, motorFull) *
    (1 - T.MathUtils.smoothstep(t, moments.out - .3, moments.out));
}

/** A curve through KEYS = [[time, value], …] without jumps in speed or force, at rest at both ends. */
function spline(keys) {
  const n = keys.length, x = keys.map(k => k[0]), y = keys.map(k => k[1]), a = [0], b = [2*(x[1] - x[0])], c = [x[1] - x[0]], d = [6*(y[1] - y[0])/(x[1] - x[0])];
  for (let i = 1; i < n - 1; i++) {
    a.push(x[i] - x[i - 1]); b.push(2*(x[i + 1] - x[i - 1])); c.push(x[i + 1] - x[i]);
    d.push(6*((y[i + 1] - y[i])/(x[i + 1] - x[i]) - (y[i] - y[i - 1])/(x[i] - x[i - 1])));
  }
  const last = x[n - 1] - x[n - 2];
  a.push(last); b.push(2*last); c.push(0); d.push(-6*(y[n - 1] - y[n - 2])/last);
  for (let i = 1; i < n; i++) { const w = a[i]/b[i - 1]; b[i] -= w*c[i - 1]; d[i] -= w*d[i - 1]; }
  const m = Array(n); m[n - 1] = d[n - 1]/b[n - 1];
  for (let i = n - 2; i >= 0; i--) m[i] = (d[i] - c[i]*m[i + 1])/b[i];
  return t => {
    if (t <= x[0]) return y[0];
    if (t >= x[n - 1]) return y[n - 1];
    const i = x.findIndex(v => v > t) - 1, h = x[i + 1] - x[i], p = (x[i + 1] - t)/h, q = 1 - p;
    return p*y[i] + q*y[i + 1] + ((p**3 - p)*m[i] + (q**3 - q)*m[i + 1])*h*h/6;
  };
}

// second, metres from the axis, degrees round it, height above the vessel's middle, then what the lens looks at: beside the axis and above the middle; opening of the lens in degrees
const stops = [
  [0,    92, 34, -52, -10, -24, 56],
  [3.2,  64, 29, -50, -5,  -38, 56],
  [4.8,  50, 25, -45, -3,  -36, 55],
  [5.5,  36, 19, -28, -3,  -20, 52],
  [6.25, 20, 12,  7,  -1.5, 13, 50],
  [6.7,  30,  6,  27, -3,   20, 50],
  [7.1,  58,  2,  57, -8,   43, 48],
  [7.32, 72,  0,  54, -14,  47, 47],
  [7.85, 86, -1,  21, -17,  26, 47],
  [8.35, 92, -3, -25, -19, -27, 47],
  [8.9,  88, -6, -12, -16, -44, 48],
  [9.5,  62, -10, 12, -9,  -14, 46],
  [10.3, 32, -20, 22, -4,   11, 42],
  [11.3, 24, -28, 18.5, -3, 12.6, 40],
  // It is still moving softly when the shot ends.
  [13.4, 20.5, -35, 16.8, -2.7, 12.4, 39],
];
const track = [1, 2, 3, 4, 5, 6].map(column => spline(stops.map(stop => [stop[0], stop[column]])));

// The eye leaves the lamp on the left, crosses the last two decks and
// glides out over the anchorage. These are metres in the harbour's frame,
// relative to the vessel. The eighth second keeps the sea crossing intact.
const approach = [
  // t     eye x,y,z         centre x,y         vertical angle
  [0,      -42,-3,252,        -102,-20,          57],
  [.75,    -40,-2,246,         -86,-21,          57],
  [1.4,    -34,-4,230,         -55,-21,          58],
  [2.2,    -17,-13,183,        -22,-22,          59],
  [3.1,      3,-33,111,         -8,-24,          58],
  [3.85,     4,-46,70,          -5,-34,          56],
  [4.42,    -1,-48,54,          -4,-37,          55],
  [5.28,    -7,-37,40,          -3,-28,          54],
];
const journey = approach[0].slice(1).map((_,i) => spline(approach.map(stop => [stop[0], stop[i+1]])));
function fromHarbour(t, follow) {
  if(t>=5.28) return follow;
  const [x,y,z,across,up,wide] = journey.map(curve=>curve(t));
  const through = T.MathUtils.smootherstep(t,3.7,5.28);
  const c=Math.cos(harbourBearing), s=Math.sin(harbourBearing);
  const turn = (a,b,h,end) => [a*c+h*s,b,h*c-a*s].map((v,i)=>T.MathUtils.lerp(v,end[i],through));
  // Accelerate only after the lens has cleared the two trains. Easing in
  // log distance keeps the apparent growth of the gantry smooth.
  const left = 1 - T.MathUtils.smootherstep(t,2.12,3.67);
  const channel = bankOffset[2];
  const extra = z*Math.expm1(left*Math.log1p(channel/z));
  const dx = bankOffset[0]*extra/channel;
  return { eye:turn(x+dx,y,z+extra,follow.eye), target:turn(across+dx,up,extra,follow.target),
    wide:T.MathUtils.lerp(wide,follow.wide,through) };
}

/** Eye and target in the vessel's own measure: its middle is zero, y points to its nose. */
export function cameraAt(t) {
  const [far, round, high, beside, above, wide] = track.map(curve => curve(t)), a = round*Math.PI/180;
  return fromHarbour(t,{ eye:[far*Math.sin(a), high, far*Math.cos(a)], target:[beside*Math.cos(a), above, -beside*Math.sin(a)], wide });
}
