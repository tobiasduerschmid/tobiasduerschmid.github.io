// The dive and the last particle share this camera path, including when seeking.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { curve } from './cosmos-path.mjs';
import { ease } from './sea.mjs';

/** All moments are seconds since the beginning of the shot. At this one we go through the surface. */
export const surface = 14.75;
const vertical = 16.05, impact = 17.02;
const crossing = curve([surface-.1, surface, 15.1, 15.45, 15.75, 16, 16.25, 16.5, 16.75, 17.05, 17.6, 19.7], [44, 38, 27, 6, -23, -98, -253, -322, -342.3, -345.85, -346.32, -346.36]);
// During the speed ramp, average positions over a symmetric interval.
// A centred kernel preserves constant motion, has no lag and can be sought
// in either direction. Return to the original path before the eye fills
// the lens so its registration and the contact instant stay exact.
function height(t) {
  const width = .072*ease(14.74,15.54,t)*(1-ease(16.31,16.83,t));
  if (width===0) return crossing(t);
  return (crossing(t-2*width)+4*crossing(t-width)+6*crossing(t)+4*crossing(t+width)+crossing(t+2*width))/16;
}

// Ease into a long, nearly constant angular velocity and ease out again.
// This lets the eye follow the roofs when the view is turning fastest.
function tilt(t) {
  const progress = T.MathUtils.clamp((t-14.74)/(vertical-14.74),0,1);
  const edge = .275, p = Math.min(progress,1-progress);
  const u = Math.min(1,p/edge);
  const turn = (p<edge ? edge*u*u*u*(1-.5*u) : p-.5*edge)/(1-edge);
  return progress<.5 ? turn : 1-turn;
}
const beside = curve([surface, 16.3, 16.8, 17.3, 19.7], [.9, .9, .95, .98, .84]);

/** Aim a camera at shot time in seconds. The last leg follows the chosen glass eye. */
export function descentTo(caught, referenceHeight) {
  const sunk = caught.y-referenceHeight;
  const yAt = time => height(time)+sunk*ease(16.2,16.7,time);
  function aim(camera, time) {
    const y = yAt(time), out = beside(time), late = ease(16.3, 17.2, time);
    camera.position.set(caught.x+.36*out, y, caught.z+out*1.02);
    camera.up.set(0, late, -1+late).normalize();
    if (time < vertical) {
      const down = tilt(time);
      camera.rotation.set(T.MathUtils.lerp(-.12, -Math.PI/2, down), T.MathUtils.lerp(.34, 0, down), 0, 'YXZ');
    } else {
      // Start directly under the lens. Picking up the offset glass eye in
      // one frame shifts the whole field even this far above the net.
      const z = T.MathUtils.lerp(camera.position.z, caught.z, ease(vertical,16.3,time));
      camera.lookAt(caught.x-.44*late+.36*out*(1-late), Math.min(y-1e-3, caught.y+.02), z);
    }
    camera.updateMatrixWorld();
    return y;
  }

  const view = new T.PerspectiveCamera();
  aim(view,impact);
  const normal = view.position.clone().sub(caught).normalize();
  const point = caught.clone().addScaledVector(normal,.212);
  // Sample either side of a frame without moving the actual camera.
  function inView(time, out) {
    aim(view,time);
    return out.copy(point).applyMatrix4(view.matrixWorldInverse);
  }
  const speedAt = time => (yAt(time+.02)-yAt(time-.02))/.04;
  return { aim, contact:{ point, time:impact, inView }, speedAt };
}
