// What stands behind a piece of glass, as a picture, so that the glass can bend it. It is taken without the glass, and small, because in the glass it is dim and soft.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas } from '../other-astronomers/light-pass.mjs';

/** SHARE: how large the picture is beside the one that we draw. */
export function createBehind({ renderer, scene }, share) {
  const picture = canvas({ depthBuffer:true, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter }), toScreen = new T.Matrix4();
  return {
    texture:picture.texture, toScreen,
    take(camera, glass) {
      const { width, height } = renderer.domElement, into = renderer.getRenderTarget();
      picture.setSize(Math.round(width*share), Math.round(height*share));
      camera.updateMatrixWorld();
      toScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      glass.visible = false;
      // The shadows are those of the picture before; to draw them twice would cost as much as all the rest.
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(picture); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(into);
      renderer.shadowMap.autoUpdate = true;
      glass.visible = true;
    },
    dispose:() => picture.dispose(),
  };
}
