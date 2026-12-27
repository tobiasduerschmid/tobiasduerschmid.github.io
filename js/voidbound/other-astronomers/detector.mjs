// The two observatories that lie far from the city: the telescope in the deep, to which one long dive leads, and the one under the ice of the pole.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createShaft, lanternAbove } from './detector-dive.mjs';
import { createArray } from './detector-array.mjs';
import { createIce } from './detector-ice.mjs';
import { snowfall } from './detector-water.mjs';
import { diveCamera, diveMotion, iceCamera } from './detector-path.mjs';

/** Seconds of the dive that belong to the shot before the telescope. The dive is one take over both. */
const DESCENT = 9.5;

export async function createDetector({ renderer, rest = async () => {} } = {}) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(39, 16/9, .12, 320);
  const [shaft, lantern, array, ice] = await Promise.all([createShaft(rest), lanternAbove(rest), createArray(rest), createIce(rest)]);
  const snow = snowfall(), deep = new T.Group();
  deep.add(shaft.root, lantern.root, array.root, snow.mesh);
  scene.add(deep, ice.root);
  scene.background = new T.Color(.0010, .0088, .0215);
  scene.userData.look = { haze:0 };

  scene.onBeforeRender = (drawing, _, eye) => {
    if (ice.root.visible && eye === camera) ice.reflect(drawing, scene, camera);
  };
  // The glass at which the dive ends mirrors all the others. That picture is taken once, while the set is being made.
  ice.root.visible = shaft.root.visible = lantern.root.visible = snow.mesh.visible = false;
  array.work(21);
  if (renderer) await array.mirror(renderer, scene, rest);
  snow.mesh.visible = true;

  function dive(seconds) {
    diveCamera(camera, seconds);
    camera.fov = T.MathUtils.lerp(39, 49, T.MathUtils.smoothstep(seconds, 2, 13));
    camera.updateProjectionMatrix();
    camera.userData.focus = 14;
    camera.userData.aperture = 0;
    shaft.root.visible = camera.position.y > -335;
    lantern.show(seconds);
    if (shaft.root.visible) shaft.work(seconds);
    // From far above nothing of the telescope is seen yet.
    array.root.visible = camera.position.y < -120;
    array.work(seconds);
    if (array.root.visible) array.sort(camera);
    snow.fall(seconds, diveMotion(seconds));
  }
  function pole(seconds) {
    iceCamera(camera, seconds);
    camera.fov = 44;
    camera.updateProjectionMatrix();
    camera.userData.focus = 14;
    camera.userData.aperture = 0;
    ice.update(seconds);
  }
  let drawn = 2;
  /** 2: everything. 1: the same with fewer details far away. 0: for computers without a graphics card of their own. */
  function refine(fineness) {
    if (fineness === drawn) return;
    drawn = fineness;
    snow.share([.35, .7, 1][fineness]);
    for (const part of [shaft, lantern, array, ice]) part.refine(fineness);
  }
  function update({ name, seconds, fineness = 2 }) {
    refine(fineness);
    deep.visible = name !== 'ice';
    ice.root.visible = !deep.visible;
    if (deep.visible) dive(name === 'descent' ? seconds : seconds + DESCENT);
    else pole(seconds);
  }
  return { scene, camera, update, dispose() { array.dispose(); ice.dispose(); } };
}
