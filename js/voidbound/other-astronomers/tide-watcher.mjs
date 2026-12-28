// One of the Skeptics comes to look at the ridges: first its shadow, then itself. It opens both wings towards the sand, for wings are its eyes,
// and the hand that it stretches out comes to hang just over a crest.
import { ease } from './sea.mjs';
import { createSwimmer, signal } from './swimmer.mjs';
import { between } from './tide-path.mjs';

// Seconds of the shot, place, and turn: round the upright axis, nose down, and to the side.
const course = [
  [12.0,  7.6,1.30,-1.75,  1.50,.03,.08],
  [15.2,  4.35,1.12,-1.45, 1.62,.02,.10],
  [18.0,  2.05,.90,-1.12,  1.98,-.12,.06],
  [21.0,  1.32,.58,-.95,   2.33,-.26,.19],
  [25.3,  1.26,.55,-.92,   2.37,-.27,.21],
];

/** Where the fingers of its lowered hand hang over the sand, and how far the water has drawn behind them. */
export const handAt = seconds => ({ x:.55, z:.60, hand:ease(20.2, 24.6, seconds) });

export function createWatcher(scene) {
  const { root, swim, draw } = createSwimmer({ seed:5 });
  root.scale.setScalar(1.25);
  root.rotation.order = 'YXZ';
  scene.add(root);
  return (seconds, fineness) => {
    draw(fineness);
    root.visible = seconds > course[0][0];
    const [x, y, z, yaw, pitch, roll] = between(course, seconds), rests = ease(15.6, 18.6, seconds);
    root.position.set(x, y + .012*Math.sin(seconds*.9)*rests, z);
    root.rotation.set(pitch, yaw, roll);
    // Amber spreads as the watcher recognises the ridges, then ebbs as its fingers trace one.
    const curious = signal(seconds, 17.1, 1, .85, 6.6);
    swim(seconds, { ...curious, glide:rests, energy:.55, look:.85*ease(16.4, 19.6, seconds), left:ease(11.5, 16, seconds), spread:.75 });
  };
}
