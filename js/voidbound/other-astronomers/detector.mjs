// The two observatories that lie far from the city: the telescope in the deep, to which one long dive leads, and the one under the ice of the pole.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createShaft, diveLights, lanternAbove, trenchLook } from './detector-dive.mjs';
import { createArray, HERO } from './detector-array.mjs';
import { recordingMirror } from './recording-mirror.mjs';
import { createIce } from './detector-ice.mjs';
import { plankton } from './sea.mjs';
import { diveCamera, diveMotion, iceCamera } from './detector-path.mjs';
import { extraAtWindow } from './edit.mjs';

/** Seconds of the dive that belong to the shot before the telescope. The dive is one take over both. */
const DESCENT = 9.5 - extraAtWindow;

export async function createDetector({ renderer, rest = async () => {} } = {}) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(39, 16/9, .12, 320);
  const mirror = await recordingMirror(renderer, { close:true }), toward = new T.Vector3();
  const [shaft, lantern, array, ice] = await Promise.all([createShaft(rest), lanternAbove(rest), createArray(rest, mirror.uniforms), createIce(rest, mirror.uniforms)]);
  const deep = new T.Group();
  deep.add(shaft.root, lantern.root, array.root);
  scene.add(deep, ice.root);
  scene.background = new T.Color(.0008, .0055, .0205);
  const iceLook = { exposure:1.02, clarity:.35, haze:0 };

  // The glass at which the dive ends mirrors all the others. That picture is taken once, while the set is being made.
  ice.root.visible = shaft.root.visible = lantern.root.visible = false;
  array.work(21);
  if (renderer) await array.mirror(renderer, scene, rest);
  const sparks = plankton(scene), drift = diveLights(deep, sparks);

  function dive(elapsed) {
    // Join both ends at full speed. Scale plankton trails by the derivative
    // of the same curve as the camera as it passes through open water.
    const span = 15.5 - extraAtWindow, u = T.MathUtils.clamp(elapsed/span, 0, 1);
    const seconds = elapsed + extraAtWindow*u*u*(3-2*u);
    const speed = 1 + extraAtWindow*6*u*(1-u)/span;
    diveCamera(camera, seconds);
    camera.fov = T.MathUtils.lerp(39, 49, T.MathUtils.smoothstep(seconds, 2, 13));
    camera.updateProjectionMatrix();
    camera.userData.focus = 14;
    camera.userData.aperture = 0;
    shaft.root.visible = camera.position.y > -335;
    lantern.show(seconds);
    if (shaft.root.visible) shaft.work(seconds);
    // The distant lamps emerge through the water as we approach the net.
    array.work(seconds);
    array.sort(camera);
    drift(seconds, diveMotion(Math.max(.02, seconds)).multiplyScalar(speed), drawn);
  }
  function pole(seconds) {
    // Let the eye adjust as the dark map gives way to sunlit ice.
    iceLook.exposure = .54 + .48*T.MathUtils.smoothstep(seconds, 0, 2.05);
    iceCamera(camera, seconds);
    camera.fov = 44;
    camera.updateProjectionMatrix();
    camera.userData.focus = 14;
    camera.userData.aperture = 0;
    ice.update(seconds);
    sparks(seconds, 1.15);
  }
  let drawn = 2;
  /** 2: everything. 1: the same with fewer details far away. 0: for computers without a graphics card of their own. */
  function refine(fineness) {
    if (fineness === drawn) return;
    drawn = fineness;
    for (const part of [shaft, lantern, array, ice]) part.refine(fineness);
  }
  function update({ name, seconds, fineness = 2 }) {
    refine(fineness);
    deep.visible = name !== 'ice';
    scene.userData.look = deep.visible ? trenchLook : iceLook;
    ice.root.visible = !deep.visible;
    if (deep.visible) dive(name === 'descent' ? seconds : seconds + DESCENT);
    else pole(seconds);
    if (deep.visible) {
      const range=toward.subVectors(camera.position,HERO).length();
      mirror.update(camera,seconds,1-T.MathUtils.smoothstep(range,1.50,3.8),range-.21,toward);
    } else {
      mirror.update(camera,seconds,.36,camera.userData.focus);
    }
  }
  return { scene, camera, update, dispose() { array.dispose(); mirror.dispose(); } };
}
