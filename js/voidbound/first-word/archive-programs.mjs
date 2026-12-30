// Programs for the graphics card, built before anybody draws with them. The card builds many of them beside each other, but whoever draws with one that is not ready yet has to wait for it alone, and there are more than a hundred.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas } from '../other-astronomers/light-pass.mjs';

const pause = () => new Promise(done => setTimeout(done, 12));
/** Waits until every program that has been started is ready. */
export async function programsReady(renderer) {
  while (!renderer.info.programs.every(program => program.isReady())) await pause();
}
/** Starts the programs of some PASSES of light-pass.mjs, without drawing. */
export function startPasses(renderer, passes) {
  const { render } = renderer, into = renderer.getRenderTarget(), paper = canvas();
  renderer.render = (scene, camera) => renderer.compile(scene, camera);
  try { for (const one of passes) one.draw(renderer, paper); } finally {
    renderer.render = render;
    renderer.setRenderTarget(into);
    paper.dispose();
  }
}
/** Starts the programs of everything in a SCENE, also of what is hidden. TEACH may change a thing before that, and REST lets the film draw in between. */
export async function startThings({ renderer, rest, scene, camera }, teach) {
  const like = new T.WebGLRenderTarget(16, 16, { type:T.HalfFloatType }), things = [];
  scene.traverse(one => { if (one.material) things.push(one); });
  for (const one of things) {
    teach(one);
    renderer.setRenderTarget(like);
    renderer.compile(one, camera, scene);
    renderer.setRenderTarget(null);
    await rest();
  }
  like.dispose();
}
