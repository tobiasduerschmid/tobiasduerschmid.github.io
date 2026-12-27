// How the vessel moves and where the camera goes, as pure functions of the seconds of the shot. Heights are metres above the surface of the sea.
// The vessel's own way is one single motion that only ever gets faster while it is watched from near: a third power of time in the water, and from
// the moment its foot is free of the sea a growth that swells softly and dies away when the engines go out.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** The great moments: it is let go, the nose breaks through, the foot is free, the engines go out. */
export const moments = { free:5.0, nose:7.32, foot:0, out:10.35 };
const rest = -90, wait = moments.nose - moments.free, steps = 100;
moments.foot = moments.free + wait*Math.cbrt(3);

const bump = (t, a, b, c, d) => T.MathUtils.smoothstep(t, a, b)*(1 - T.MathUtils.smoothstep(t, c, d));
/** By what share of itself the way behind the vessel grows in a second. It begins with what the third power has at that moment. */
const growth = t => 3/(moments.foot - moments.free)*(1 - T.MathUtils.smoothstep(t, 10, 11.2)) + 3.75*bump(t, moments.foot, 9.3, 9.8, 11.2) + .05*T.MathUtils.smoothstep(t, 10, 11.2);
const table = [135];
for (let i = 0; i < 600; i++) table.push(table[i]*Math.exp(growth(moments.foot + (i + .5)/steps)/steps));

/** Height of the vessel's middle above the sea. */
export function heightAt(t) {
  if (t <= moments.free) return rest;
  if (t <= moments.foot) return rest + 45*((t - moments.free)/wait)**3;
  const x = Math.min((t - moments.foot)*steps, 599), i = Math.floor(x);
  return rest + table[i]*(table[i + 1]/table[i])**(x - i);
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

/** Eye and target in the vessel's own measure: its middle is zero, y points to its nose. */
export function cameraAt(t) {
  const [far, round, high, beside, above, wide] = track.map(curve => curve(t)), a = round*Math.PI/180;
  return { eye:[far*Math.sin(a), high, far*Math.cos(a)], target:[beside*Math.cos(a), above, -beside*Math.sin(a)], wide };
}
