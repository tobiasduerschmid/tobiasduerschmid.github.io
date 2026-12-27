// The way of a camera through its stops. Between two stops it goes along a smooth curve and never faster than it has to, and at the first and the last it stands still or passes, as the stops say.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/**
 * STOPS are rows of [time, ...numbers]. The answer is a function from a time to the numbers at that time. Speeds at the stops follow from their neighbours, without overshooting: a number that
 * stays the same between two stops does not move.
 */
export function track(stops) {
  const times = stops.map(([time]) => time), values = stops.map(([, ...row]) => row), many = stops.length;
  const slope = (i, k) => (values[i+1][k]-values[i][k])/(times[i+1]-times[i]);
  const speeds = values.map((row, i) => row.map((_, k) => {
    if (i === 0 || i === many-1) return 0;
    const before = slope(i-1, k), after = slope(i, k);
    if (before*after <= 0) return 0;
    const a = times[i]-times[i-1], b = times[i+1]-times[i];
    return 3*(a+b)/((2*b+a)/before+(b+2*a)/after);
  }));
  return time => {
    if (time <= times[0]) return values[0];
    if (time >= times[many-1]) return values[many-1];
    const i = times.findIndex(next => next > time)-1, long = times[i+1]-times[i], t = (time-times[i])/long, u = 1-t;
    return values[i].map((from, k) => u*u*(1+2*t)*from+t*t*(3-2*t)*values[i+1][k]+long*(t*u*u*speeds[i][k]-t*t*u*speeds[i+1][k]));
  };
}

const at = new T.Vector3(), to = new T.Vector3(), up = new T.Vector3();
/** Puts the camera where a row of a track says: three numbers for its place, three for what it looks at and has in focus, then its angle of view, the opening of its lens in millimetres, and its roll. MATRIX is the frame in which the places are meant. */
export function stand(camera, [x, y, z, a, b, c, angle, opening, roll = 0], matrix) {
  at.set(x, y, z).applyMatrix4(matrix);
  to.set(a, b, c).applyMatrix4(matrix);
  camera.up.copy(up.set(0, 1, 0).transformDirection(matrix));
  camera.position.copy(at);
  camera.lookAt(to);
  camera.rotateZ(roll);
  camera.fov = angle;
  Object.assign(camera.userData, { focus:at.distanceTo(to), opening:opening/1000, aperture:0 });
  camera.near = Math.max(.0002, camera.userData.focus*.04);
  camera.updateProjectionMatrix();
}
