// The opening shot: over the crater of the library, and home to the Stargazer.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { flight } from './arrival-flight.mjs';

export async function createArrival({ renderer, fineness } = {}) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42,16/9,.5,4000), fly = await flight(scene,renderer,fineness);
  // Outside there is no air, and every corner already knows how much light reaches it.
  scene.userData.look = { shade:0, haze:0, clarity:.45, bloom:1.12 };
  return { scene, camera, update:frame => fly(camera,frame.seconds,frame.fineness), dispose:fly.dispose };
}
