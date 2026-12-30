// The light with which the plates of the burning wall write one great word on the vault. For the hall it is one lamp in the middle of that wall that throws a picture: archive-writing gives the picture, patch by patch, and here is where the lamp stands and what
// throws its shade into it. Wall and vault never move, so the shade of ribs, girders and hoops is drawn once.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { inThree } from './archive-hall-shapes.mjs';
import { laysBays } from './archive-hall-set.mjs';
import { around, well } from './hall-measures.mjs';

const size = 2048, near = 8, far = 40;
/** Where the lamp stands while nobody has aimed it: at the wall of her bay, on which the star shines at the height of the music. Then it looks at the vault beside the window, where the word stands. */
const first = { at:new T.Vector3(...inThree(around(well.radius-.2, 2.7405, -19.3))), to:new T.Vector3(-9.25, -2.9, -7.45), fov:36 };

/** Nothing is written before somebody gives a picture and a light, but the shaders want something in their hands. */
export function wordUniforms() {
  const nothing = new T.DataTexture(new Uint8Array(4), 1, 1);
  nothing.needsUpdate = true;
  return { wordMap:{ value:nothing }, wordShade:{ value:null }, wordView:{ value:new T.Matrix4() }, wordAt:{ value:new T.Vector3() }, wordLight:{ value:new T.Color(0) } };
}
/** The lamp for the parts of the hall that are LAID, as { camera, map, light, aim(at, to, fov), dispose }: MAP and LIGHT are uniforms, see wordLook in archive-hall-light.mjs. */
export function createWord(renderer, laid, uniforms) {
  const camera = new T.PerspectiveCamera(first.fov, 1, near, far), depth = new T.DepthTexture(size, size, T.FloatType), target = new T.WebGLRenderTarget(size, size, { depthTexture:depth }), scene = new T.Scene(), frustum = new T.Frustum(), seen = new T.Matrix4();
  Object.assign(depth, { compareFunction:T.LessEqualCompare, minFilter:T.LinearFilter, magFilter:T.LinearFilter });
  const only = new T.ShaderMaterial({ uniforms:{ bays:uniforms.bays }, side:T.DoubleSide, colorWrite:false, vertexShader:laysBays+'\nvoid main() { float chance; vec4 field; layBay(position,chance,field); gl_Position=projectionMatrix*viewMatrix*vec4(bayPlace,1.); }', fragmentShader:'void main() { gl_FragColor=vec4(1.); }' });
  /** Everything between the lamp and the vault, drawn from where the lamp stands. */
  function drawShade() {
    const { root } = laid, home = root.parent, before = renderer.getRenderTarget(), materials = root.children.map(mesh => mesh.material);
    frustum.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // As if it were seen from near, so that every bar throws a shade of its own.
    laid.live(camera.position, frustum, 2400);
    root.children.forEach(mesh => { mesh.material = only; });
    scene.add(root);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    root.children.forEach((mesh, i) => { mesh.material = materials[i]; });
    home?.add(root);
  }
  function aim(at, to, fov = first.fov) {
    camera.position.copy(at);
    camera.up.set(0, 1, 0);
    camera.fov = fov;
    camera.lookAt(to);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    uniforms.wordView.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uniforms.wordAt.value.copy(at);
    drawShade();
  }
  uniforms.wordShade.value = depth;
  aim(first.at, first.to);
  const word = { camera, map:uniforms.wordMap, light:uniforms.wordLight, aim, dispose() { target.dispose(); depth.dispose(); only.dispose(); } };
  // For whoever wants to try a picture of his own.
  laid.root.userData.word = word;
  return word;
}
