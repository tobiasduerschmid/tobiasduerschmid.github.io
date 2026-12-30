// The two observatories that lie far from the city: the telescope in the deep, to which one long dive leads, and the one under the ice of the pole.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createShaft, diveLights, lanternAbove, trenchLook } from './detector-dive.mjs';
import { createArray, HERO } from './detector-array.mjs';
import { recordingMirror } from './recording-mirror.mjs';
import { createIce } from './detector-ice.mjs';
import { plankton } from './sea.mjs';
import { diveCamera, diveMotion, iceCamera } from './detector-path.mjs';
import { diveTime } from './dive-timing.mjs';

export async function createDetector({ renderer, rest = async () => {} } = {}) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(39, 16/9, .12, 320);
  const mirror = await recordingMirror(renderer, { close:true });
  const [shaft, lantern, array, ice] = await Promise.all([createShaft(rest), lanternAbove(rest), createArray(rest, mirror), createIce(rest, mirror.uniforms)]);
  const deep = new T.Group();
  deep.add(shaft.root, lantern.root, array.root);
  scene.add(deep, ice.root);
  scene.background = new T.Color(.0008, .0055, .0205);
  const iceLook = { exposure:1.02, clarity:.39, vibrance:.43, haze:0, bloom:1.38, warmth:1.15 };

  // The glass at which the dive ends mirrors all the others. That picture is taken once, while the set is being made.
  ice.root.visible = shaft.root.visible = lantern.root.visible = false;
  await array.plan(diveCamera, 11, 24, .25);
  array.work(21);
  if (renderer) await array.mirror(renderer, scene, rest);
  const sparks = plankton(scene), drift = diveLights(deep, sparks);

  function dive(elapsed, approach) {
    const seconds = diveTime(elapsed,approach);
    const speed = (diveTime(elapsed+.001,approach)-diveTime(elapsed-.001,approach))/.002;
    diveCamera(camera, seconds);
    camera.fov = T.MathUtils.lerp(39, 49, T.MathUtils.smoothstep(seconds, 2, 13));
    camera.updateProjectionMatrix();
    camera.userData.focus = 14;
    camera.userData.aperture = 0;
    shaft.root.visible = camera.position.y > -335;
    lantern.show(seconds);
    if (shaft.root.visible) shaft.work(seconds,camera);
    // The distant lamps emerge through the water as we approach the net.
    array.work(seconds);
    const motion = diveMotion(Math.max(.02, seconds)).multiplyScalar(speed);
    array.observe(camera,elapsed-approach,HERO,motion.length());
    drift(seconds, motion, drawn);
  }
  function pole(seconds) {
    // Let the eye adjust as the dark map gives way to sunlit ice.
    iceLook.exposure = .54 + .48*T.MathUtils.smoothstep(seconds, 0, 2.05);
    iceCamera(camera, seconds);
    camera.fov = 44;
    camera.updateProjectionMatrix();
    ice.update(seconds);
    camera.userData.focus = ice.focus(camera);
    camera.userData.aperture = .36;
    mirror.update(camera,seconds,.36,camera.userData.focus);
    sparks(seconds, 1.15);
  }
  let drawn = 2;
  /** 2: everything. 1: the same with fewer details far away. 0: for computers without a graphics card of their own. */
  function refine(fineness) {
    if (fineness === drawn) return;
    drawn = fineness;
    for (const part of [shaft, lantern, array, ice]) part.refine(fineness);
  }
  function update({ name, seconds, duration, approach, fineness = 2 }) {
    refine(fineness);
    deep.visible = name !== 'ice';
    scene.userData.look = deep.visible ? trenchLook : iceLook;
    ice.root.visible = !deep.visible;
    if (name === 'descent') dive(seconds,duration);
    else if (name === 'detector') dive(seconds+approach,approach);
    else pole(seconds);
  }
  return { scene, camera, update, dispose() { array.dispose(); mirror.dispose(); } };
}
