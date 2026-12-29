// The light of the bare star on what is near the camera: one hard warm light, its face in the bronze, and next to nothing from the other side.
// It also keeps the picture of the shell and the things before it together: both are seen by the same camera.
import { opticsSize } from './light-fineness.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** The star has a visible disc. Integrate its specular highlight over
 * the change of surface direction in one pixel of a curved fitting. */
export function broadSun(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `
      vec3 turnX = dFdx(nonPerturbedNormal), turnY = dFdy(nonPerturbedNormal);
      float variance = min(.22, dot(turnX, turnX) + dot(turnY, turnY));
      float alpha = roughnessFactor*roughnessFactor;
      roughnessFactor = sqrt(sqrt(alpha*alpha + .009 + .15*variance));
      #include <lights_physical_fragment>`);
  };
  material.customProgramCacheKey = () => key + ' under a broad sun';
  return material;
}

/** Lets only one of the two suns of a scene shine on MATERIAL: WHICH.value is 0 or 1, and -1 for both. Two who stand on both sides of a star each have it on their inner side. */
export function ownStar(material, which) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    const { lights_fragment_begin:lights } = T.ShaderChunk, info = 'getDirectionalLightInfo( directionalLight, directLight );';
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', () => lights).replace(info, info + `
      if (ownSun >= 0) directLight.color *= UNROLLED_LOOP_INDEX == ownSun ? 1. : 0.;`).replace('void main() {', 'uniform int ownSun;\nvoid main() {');
    shader.uniforms.ownSun = which;
  };
  material.customProgramCacheKey = () => key + ' with its own sun';
  return material;
}

/** How the axes of the shell lie in the scene of a being: turned so that the star stands where the light comes from. */
export function starScene(scene, renderer, { strong = 9 } = {}) {
  const star = { way:new T.Vector3(0,0,-1), wide:.5, colour:new T.Color(1,.70,.40).multiplyScalar(strong) };
  const sun = new T.DirectionalLight(new T.Color(1,.80,.56), 8.5), night = new T.HemisphereLight(0x719adf, 0x32365a, .94);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera, { left:-2.2, right:2.2, top:2.2, bottom:-2.2, near:1, far:30 });
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .006;
  // A second one from the same star, for who stands on the other side of the picture, see ownStar. Mostly it is out.
  const second = sun.clone();
  second.intensity = 0;
  sun.name = 'sun';
  second.name = 'second';
  scene.add(sun, sun.target, second, second.target, night);
  Object.assign(scene.userData, { sun, look:{ warmth:0, clarity:.48, vignette:0, haze:0, lampHaze:0, bloom:.5, shade:.6, reach:.25 } });

  // What the bronze mirrors: the star, and the night with a little blue in it. Painted once, with the star on -z, and turned.
  const around = new T.Scene(), face = new T.Mesh(new T.CircleGeometry(5.4, 48), new T.MeshBasicMaterial({ color:star.colour.clone().multiplyScalar(1.4) }));
  face.position.z = -10;
  around.background = new T.Color(.009,.022,.059);
  around.add(face);
  const painter = new T.PMREMGenerator(renderer);
  scene.environment = painter.fromScene(around, .02, .1, 100, { size:opticsSize(256,512) }).texture;
  painter.dispose();

  const away = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), turn = new T.Matrix4(), back = new T.Quaternion();
  /**
   * Paints the shell as CAMERA sees it. TURNS is the quaternion that turns a way in the scene into one of the shell, and EYE where the camera is there.
   * The light in the scene then comes from the star.
   */
  function follow(shell, camera, seconds, { eye = [.55,.62,1.35], turns = new T.Quaternion(), dim = 1, ...state }, at = camera.userData.target ?? new T.Vector3()) {
    camera.updateMatrixWorld();
    const axis = (v, k) => v.setFromMatrixColumn(camera.matrixWorld, k).applyQuaternion(turns).toArray();
    const look = [axis(right,0), axis(up,1), axis(away,2).map(v => -v)];
    shell.paint(seconds, { eye, look, focal:800/Math.tan(T.MathUtils.degToRad(camera.fov/2))/(16/9), ...state });
    star.way.set(...eye).negate().normalize().applyQuaternion(back.copy(turns).invert());
    star.wide = Math.asin(Math.min(1, .5063/Math.hypot(...eye)));
    sun.target.position.copy(at);
    sun.position.copy(at).addScaledVector(star.way, 12);
    sun.intensity = 8.5*dim;
    second.intensity = 0;
    scene.environmentRotation.setFromRotationMatrix(turn.lookAt(new T.Vector3(), star.way, new T.Vector3(0,1,.01)));
  }
  /** Lets the second sun shine from WAY on what stands round AT. */
  function both(way, at, dim) {
    second.target.position.copy(at);
    second.position.copy(at).addScaledVector(way, 12);
    second.intensity = 8.5*dim;
  }
  let cast;
  /** How much this computer can draw, as in frame.fineness: only a strong one gets the shadows of both suns, and a small one coarser ones. */
  function draw(level, seconds) {
    second.castShadow = level > 1;
    // Keep each exposure in sync with the moving arms and their harnesses.
    const now = opticsSize(Math.floor(seconds*[8, 15, 24][level]), seconds);
    for (const { shadow } of [sun, second]) {
      shadow.autoUpdate = false;
      shadow.needsUpdate ||= now !== cast;
    }
    cast = now;
  }
  return { star, sun, follow, both, draw };
}
