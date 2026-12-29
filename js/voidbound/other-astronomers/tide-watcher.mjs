// One of the Skeptics comes to look at the ridges: first its shadow, then itself. It opens both wings towards the sand, for wings are its eyes,
// and the hand that it stretches out comes to hang just over a crest.
import { ease } from './sea.mjs';
import { createSwimmer, signal } from './swimmer.mjs';
import { reflectionOn } from './reef-reflection.mjs';
import { between } from './tide-path.mjs';

// Seconds of the shot, place, and turn: round the upright axis, nose down, and to the side.
const course = [
  [12.0,  7.6,1.30,-1.75,  1.50,.03,.08],
  [15.2,  4.35,1.12,-1.45, 1.62,.02,.10],
  [18.0,  2.05,.90,-1.12,  1.98,-.12,.06],
  [21.0,  1.32,.58,-.95,   2.33,-.26,.19],
  [25.3,  1.26,.55,-.92,   2.37,-.27,.21],
];

const trace = seconds => ease(20.2, 24.6, seconds);
// Closest point on the crest to the outer long finger, in bed metres.
// Leave the disturbance here as the hand lifts and moves on.
export const handAt = seconds => {
  const age = seconds-21.8;
  return { x:.442, z:.547, age, hand:ease(-.24,2.63,age) };
};

export function createWatcher(scene) {
  const { root, swim, draw, mesh } = createSwimmer({ seed:5 });
  const bounce = reflectionOn(mesh.material,[1,.66,.29],.73);
  root.scale.setScalar(1.25);
  root.rotation.order = 'YXZ';
  scene.add(root);
  return (seconds, fineness) => {
    draw(fineness);
    root.visible = seconds > course[0][0];
    const [x, y, z, yaw, pitch, roll] = between(course, seconds), rests = ease(15.6, 18.6, seconds);
    root.position.set(x, y + .012*Math.sin(seconds*.9)*rests, z);
    root.rotation.set(pitch, yaw, roll);
    // The patch of sand just outside the moving shadow returns warm
    // grazing light to the leading edge and the pads above the crest.
    bounce.set(1.32,.02,.41,.59*rests);
    // Amber spreads as the watcher recognises the ridges, then ebbs as its fingers trace one.
    const curious = signal(seconds, 17.1, 1, .85, 6.6);
    // Keep the far hand tucked clear of the tail. Finish the near arm's
    // reach as the wing lifts, then tip the pads up to skim the crest.
    const opening = ease(16.4, 19.6, seconds), tracing = trace(seconds);
    swim(seconds, {
      ...curious, glide:rests, energy:.55, look:.79*opening,
      right:.11, left:.10 + .62*ease(11.5, 16, seconds) + .28*opening,
      palm:.26*tracing, spread:1 - .25*opening,
    });
  };
}
