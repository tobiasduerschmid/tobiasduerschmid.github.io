// One of the Skeptics comes to look at the ridges: first its shadow, then itself. It opens both wings towards the sand, for wings are its eyes,
// and the hand that it stretches out comes to hang just over a crest.
import { ease } from './sea.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { play } from './builder-acting.mjs';
import { signal } from './swimmer.mjs';
import { createSkeptic } from './builder-signs.mjs';
import { tieSeagrass } from './tide-seagrass.mjs';
import { reflectionOn } from './reef-reflection.mjs';
import { between } from './tide-path.mjs';

// Seconds of the shot, place, and turn: round the upright axis, nose down, and to the side.
const course = [
  [12.0,  7.6,1.30,-1.75,  1.50,.03,.08],
  [15.2,  4.35,1.12,-1.45, 1.62,.02,.10],
  [18.0,  2.22,.93,-1.01,  1.83,-.12,.11],
  [21.0,  1.69,.633,-.713, 2.03,-.26,.29],
  [25.3,  1.63,.603,-.683, 2.07,-.27,.31],
];

const trace = seconds => ease(20.2, 24.6, seconds);
// Closest point on the crest to the outer long finger, in bed metres.
// Leave the disturbance here as the hand lifts and moves on.
export const handAt = seconds => {
  const age = seconds-21.8;
  return { x:.442, z:.547, age, hand:ease(-.24,2.63,age) };
};

export function createWatcher(scene) {
  const watcher = createSkeptic({ seed:5 }), { root, swim, draw, mesh, moving } = watcher;
  tieSeagrass(watcher);
  const bounce = reflectionOn(mesh.material,[1,.66,.29],.73);
  root.scale.setScalar(1.25);
  root.rotation.order = 'YXZ';
  scene.add(root);
  // The ridges on its way, then the crest that its fingers trace, at the place right below its face, where both eyes can meet, and the next crest beside it.
  const alongCrest = new T.Vector3(-.92, 0, .39);
  const places = { crest:new T.Vector3(.2, 0, .6), next:new T.Vector3(-.12, 0, .42), hand:new T.Vector3(), pads:new T.Vector3(), finger:new T.Vector3() };
  [[3.4, -.9], [2.7, -.6], [2.0, -.3], [1.4, 0]].forEach(([x, z], i) => { places['ridge' + i] = new T.Vector3(x, 0, z); });
  const nose = new T.Vector3(), ahead = new T.Vector3(), faceTowards = new T.Vector3(-.736, .276, .618);
  return (seconds, fineness) => {
    draw(fineness);
    root.visible = seconds > course[0][0];
    const [x, y, z, yaw, pitch, roll] = between(course, seconds), rests = ease(15.6, 18.6, seconds);
    root.position.set(x, y + .012*Math.sin(seconds*.9)*rests, z);
    root.rotation.set(pitch, yaw, roll);
    // The sunlit sand below its face throws warm light up at snout, chin and lids, and at the pads above the crest.
    bounce.set(.3,.02,.4,2*rests);
    // Green light spreads as the watcher recognises the ridges, then ebbs as its fingers trace one.
    const curious = signal(seconds, 17.1, 1, .85, 6.6);
    // Keep the far hand tucked clear of the tail. Finish the near arm's
    // reach as the wing lifts, then tip the pads up to skim the crest.
    const opening = ease(16.4, 19.6, seconds), tracing = trace(seconds);
    swim(seconds, {
      ...curious, glide:rests, energy:.55, look:.6*opening,
      right:.11, left:.10 + .62*ease(11.5, 16, seconds) + .28*opening,
      palm:.26*tracing, spread:1 - .25*opening,
    });
    root.updateWorldMatrix(true, false);
    const [, wrist, tips] = moving.armsNow.value.slice(3);
    places.hand.lerpVectors(wrist, tips, .5).applyMatrix4(root.matrixWorld);
    places.finger.copy(places.crest).addScaledVector(alongCrest, .10 - .22*tracing);
    places.pads.lerpVectors(places.crest, places.hand, .35);
    // On its way it carries the head above the hand that goes before it. Then the body lies aside, but the face comes up and round to our side. Only the eyes go down to the sand.
    nose.copy(ahead.set(0, .42, -1).applyQuaternion(root.quaternion)).lerp(faceTowards, opening).normalize();
    play('tide', 'skeptic', watcher, seconds, places, { noseTo:nose });
  };
}
