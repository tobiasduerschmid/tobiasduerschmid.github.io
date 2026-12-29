// What a plate knows of the room round it: the picture that its faces reflect, and the shadow that a hand throws into it.
import { opticsSize } from './light-fineness.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { build, rests } from './light-prepare.mjs';

/** The room as one sees it from a place AT, for the reflections. It is taken once. */
export function roomSeenFrom(renderer, world, at, size = 256) {
  const target = new T.WebGLCubeRenderTarget(opticsSize(size,Math.max(size,768)), { type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter }), before = renderer.getRenderTarget();
  const eyes = new T.CubeCamera(.16, 30, target);
  eyes.position.set(...at);
  eyes.update(renderer, world);
  renderer.setRenderTarget(before);
  return target;
}

/** The same, one side of the room after the other, with room for a picture of the film between them. */
export async function roomSeenInTime(renderer, world, at, size = 256, rest = rests()) {
  const target = new T.WebGLCubeRenderTarget(opticsSize(size,Math.max(size,768)), { type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter }), eyes = new T.CubeCamera(.16, 30, target);
  eyes.position.set(...at);
  eyes.coordinateSystem = renderer.coordinateSystem;
  eyes.updateCoordinateSystem();
  eyes.updateMatrixWorld(true);
  const tiny = new T.WebGLRenderTarget(16, 16, { type:T.HalfFloatType });
  await build(renderer, world, eyes.children[0], tiny, rest);
  tiny.dispose();
  for (const [i, eye] of eyes.children.entries()) {
    const before = renderer.getRenderTarget();
    target.texture.generateMipmaps = i === 5;
    renderer.setRenderTarget(target, i);
    renderer.clear();
    renderer.render(world, eye);
    renderer.setRenderTarget(before);
    await rest();
  }
  return target;
}

/** The shadow of somebody in the light of one lamp, as a soft picture: 1 where the lamp is seen. LAMP and TO are places in the world, ANGLE is as much as the lamp has to see. */
export function shadowOf(body, lamp, to, angle = 40) {
  const side = opticsSize(512,1536);
  const target = new T.WebGLRenderTarget(side, side, { generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter }), camera = new T.PerspectiveCamera(angle, 1, .2, 12), white = new T.Color(1, 1, 1), before = new T.Color();
  camera.position.set(...lamp);
  camera.lookAt(...to);
  camera.updateMatrixWorld();
  const toLamp = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  function draw(renderer) {
    const film = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(before);
    renderer.setClearColor(white, 1);
    renderer.setRenderTarget(target);
    renderer.clear();
    // Three skips hidden geometry but still rebuilds the soft shadow mipmaps.
    // A clear alone leaves the previous hand silhouette in those levels.
    renderer.render(body, camera);
    renderer.setRenderTarget(film);
    renderer.setClearColor(before, alpha);
  }
  return { get picture(){ return body.visible ? target.texture : null; }, toLamp, draw, dispose:() => target.dispose() };
}
