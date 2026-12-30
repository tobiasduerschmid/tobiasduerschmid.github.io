// What the clear floor mirrors: the scene once more, seen from the place that lies as far under the floor as our lens stands over it. It is taken at a share of the size, because in glass one sees it dim and a little soft.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas } from '../other-astronomers/light-pass.mjs';

const upsideDown = new T.Matrix4().makeScale(1, -1, 1);

/** Lets bodies be drawn in a coarser grade while DRAW is at work: in glass nobody sees the finest folds. A part of a body says in `userData.grade` in which one it is drawn, see archive-people.mjs. */
export function inFewerFolds(root, draw) {
  const parts = [];
  root?.traverse(one => { if (one.userData.grade !== undefined) parts.push(one); });
  for (const { userData } of parts) userData.grade++;
  draw();
  for (const { userData } of parts) userData.grade--;
}

/** SHARE is how large the picture is beside the one that we draw, and HALF half the width of the floor. */
export function createFloorMirror({ renderer, scene }, share, half) {
  const picture = canvas({ depthBuffer:true, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter }), eye = Object.assign(new T.PerspectiveCamera(), { matrixAutoUpdate:false, matrixWorldAutoUpdate:false }), toMirror = new T.Matrix4(), floor = new T.Plane(), rim = new T.Vector4(), corner = new T.Vector4(), at = new T.Vector4();
  /** Nothing below the floor may stand before the picture, so the floor itself is the near end of what this eye sees. That changes only how deep things are, not where. */
  function endAtFloor({ elements }) {
    floor.set(new T.Vector3(0, 1, 0), 0).applyMatrix4(eye.matrixWorldInverse);
    rim.set(...floor.normal, floor.constant);
    corner.set((Math.sign(rim.x)+elements[8])/elements[0], (Math.sign(rim.y)+elements[9])/elements[5], -1, (1+elements[10])/elements[14]);
    rim.multiplyScalar(2/rim.dot(corner));
    [elements[2], elements[6], elements[10], elements[14]] = [rim.x, rim.y, rim.z+1, rim.w];
  }
  /** From which row on the floor lies in the picture. In the mirror up is down, so it begins at the row in which our lens sees its far end, and goes on to the last one. */
  function firstRow(high) {
    let lowest = 1;
    for (const x of [-half, half]) for (const z of [-half, half]) { at.set(x, 0, z, 1).applyMatrix4(toMirror); if (at.w > .05) lowest = Math.min(lowest, at.y/at.w); }
    return Math.max(0, Math.floor((.5+.5*lowest)*high)-4);
  }
  return {
    texture:picture.texture, toMirror,
    /** Takes it for a CAMERA. Only the things of SHOWN and the lights are in it, and of these BODIES in a coarser grade. */
    take(camera, shown, bodies) {
      const { width, height } = renderer.domElement, into = renderer.getRenderTarget(), hidden = scene.children.filter(one => one.visible && !one.isLight && !shown.includes(one));
      picture.setSize(Math.round(width*share), Math.round(height*share));
      camera.updateMatrixWorld();
      // Turned upside down twice, once with the world and once in itself, so right and left stay what they are for the graphics card.
      eye.matrixWorld.copy(upsideDown).multiply(camera.matrixWorld).multiply(upsideDown);
      eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
      eye.projectionMatrix.copy(camera.projectionMatrix);
      toMirror.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      endAtFloor(eye.projectionMatrix);
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      for (const one of hidden) one.visible = false;
      // The shadows are those of the picture before; to draw them twice would cost as much as all the rest.
      renderer.shadowMap.autoUpdate = false;
      const row = firstRow(picture.height);
      picture.scissor.set(0, row, picture.width, picture.height-row);
      picture.scissorTest = true;
      renderer.setRenderTarget(picture);
      renderer.clear();
      inFewerFolds(bodies, () => renderer.render(scene, eye));
      renderer.setRenderTarget(into);
      renderer.shadowMap.autoUpdate = true;
      for (const one of hidden) one.visible = true;
    },
    dispose:() => picture.dispose(),
  };
}
