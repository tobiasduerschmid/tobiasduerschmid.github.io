// Where the camera is. One long take from the lantern into the telescope, and one slow half circle under the ice.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** The softest curve through VALUES at TIMES, with given speeds at both ends (a natural cubic spline). Its speed never jumps, and neither does the change of its speed. */
export function curve(times, values, first = 0, last = 0) {
  const n = times.length, h = times.slice(1).map((t, i) => t - times[i]), rise = h.map((d, i) => (values[i+1] - values[i])/d);
  const a = [], b = [], bend = Array(n);
  for (let i = 0; i < n; i++) {
    const before = i ? h[i-1] : 0, after = i < n - 1 ? h[i] : 0;
    const wanted = 6*((i < n - 1 ? rise[i] : last) - (i ? rise[i-1] : first)), k = 2*(before + after) - (i ? before*a[i-1] : 0);
    a[i] = after/k;
    b[i] = (wanted - (i ? before*b[i-1] : 0))/k;
  }
  for (let i = n - 1; i >= 0; i--) bend[i] = b[i] - (i < n - 1 ? a[i]*bend[i+1] : 0);
  return time => {
    const t = Math.min(times[n-1], Math.max(times[0], time));
    let i = 0;
    while (i < n - 2 && t > times[i+1]) i++;
    const u = t - times[i], v = times[i+1] - t, d = h[i];
    return (bend[i]*v**3 + bend[i+1]*u**3)/(6*d) + (values[i]/d - bend[i]*d/6)*v + (values[i+1]/d - bend[i+1]*d/6)*u;
  };
}

const way = (first, last, ...stops) => curve(stops.map(stop => stop[0]), stops.map(stop => stop[1]), first, last);
const degrees = Math.PI/180;

/** Seconds count from the beginning of the dive. It starts as the shot before ends: at (0, -7.5, 5.6), sinking at 3 m/s. */
const dive = {
  y:way(-3, 0, [0, -7.5], [2, -17], [4, -50], [6, -108], [8, -183], [9.5, -241], [10.8, -284], [12, -313], [13, -331.5], [14, -342.8], [15.5, -345.7], [18, -346.4], [20.4, -346.53], [22.9, -346.32], [23.9, -346.32]),
  x:way(0, 0, [0, 0], [4, -.9], [8, -.6], [11, 1.5], [13, 4.1], [14, 4.95], [16, 5.05], [18, 4.95], [20.5, 5.35], [22.7, 5.72], [23.9, 5.8]),
  z:way(0, 0, [0, 5.6], [4, 5.9], [6.5, 7], [9, 20], [10.8, 40], [12, 52], [13, 56], [14, 55], [16, 52], [18.5, 46.9], [20.5, 42.6], [22.7, 39.35], [23.9, 39.26]),
  pitch:way(0, 0, [0, -73.2], [3, -77], [7, -76], [9.3, -64], [11, -48], [12.5, -28], [14, -9], [15.5, 0], [17.5, 3], [20.4, 2.7], [21.3, .3], [22.9, -16], [23.9, -17]),
  yaw:way(0, 0, [0, 0], [4, 7], [8, 9], [12, 2], [15, 0], [22.7, 2.5]),
};
/** How deep the camera is, in metres below the middle of the lantern. */
export const diveDepth = seconds => -dive.y(seconds);
export function diveCamera(camera, seconds) {
  camera.position.set(dive.x(seconds), dive.y(seconds), dive.z(seconds));
  camera.rotation.set(dive.pitch(seconds)*degrees, dive.yaw(seconds)*degrees, 0, 'YXZ');
  camera.updateMatrixWorld();
}
/** Metres that the camera moves in a second, for the length of the traces of drifting snow. */
export const diveMotion = seconds => new T.Vector3(...['x', 'y', 'z'].map(axis => (dive[axis](seconds + .02) - dive[axis](seconds - .02))/.04));

const ice = {
  angle:way(.05, .02, [0, .60], [3.5, .80], [7.8, .96]),
  far:way(-.25, 0, [0, 14.6], [7.8, 12.7]),
  y:way(-.02, 0, [0, -4.7], [7.8, -5.0]),
};
/** Circle the suspended observatory high enough to see the sensor rows through its sapphire dome. */
export function iceCamera(camera, seconds) {
  const a = ice.angle(seconds), r = ice.far(seconds);
  camera.position.set(r*Math.sin(a), ice.y(seconds), r*Math.cos(a));
  camera.lookAt(-1.6*Math.cos(a), -5.35, 1.6*Math.sin(a));
  camera.updateMatrixWorld();
}
