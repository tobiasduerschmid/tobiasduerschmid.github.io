// Metals need something to mirror, and shade needs light from every side. Each scene in the water is given its own surroundings,
// painted from its water and its lamps at the beginning of every shot, so that a second that is opened directly gets the same ones.
import { opticsSize } from './light-fineness.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const ball = new T.SphereGeometry(1, 12, 8);

function lampBalls(scene, eye) {
  const balls = [];
  scene.traverseVisible(light => {
    if (!light.isPointLight || !(light.intensity > 0) || light.userData.noMirror) return;
    const at = light.getWorldPosition(new T.Vector3()), far = at.distanceTo(eye);
    if (far > 45) return;
    // A ball large enough to be found by the painter, with as much light as the lamp gives.
    const radius = Math.max(.12, far*.07), glow = Math.min(light.intensity/(Math.PI*radius*radius), 40);
    const mesh = new T.Mesh(ball, new T.MeshBasicMaterial({ color:light.color.clone().multiplyScalar(glow) }));
    mesh.position.copy(at);
    mesh.scale.setScalar(radius);
    balls.push(mesh);
  });
  return balls;
}

/** What surrounds the place EYE in the water of SCENE, ready to be used as an environment. */
export function surroundings(renderer, scene, eye = new T.Vector3(), painter = new T.PMREMGenerator(renderer)) {
  const { water, sun } = scene.userData, around = new T.Scene(), balls = lampBalls(scene, eye);
  if (water) {
    around.add(water.dome());
    around.fog = scene.fog;
    around.onBeforeRender = water.apply;
    around.onAfterRender = water.leave;
  }
  if (balls.length) around.add(...balls);
  const target = painter.fromScene(around, 0, .05, 400, { size:opticsSize(128,512), position:eye });
  for (const { material } of balls) material.dispose();
  return target;
}

export function mirrors(renderer) {
  const painter = new T.PMREMGenerator(renderer), painted = new Map();
  // Its shaders are built here, behind the title page, not in the first picture that needs them.
  painter.fromScene(new T.Scene(), 0, .1, 10, { size:16 }).dispose();
  /** Paints the surroundings for the shot of FRAME if nobody has done it yet. The set stands at the beginning of that shot afterwards. */
  function paint(set, frame) {
    const { scene, camera } = set, { water } = scene.userData;
    if (!water || scene.userData.ownMirrors) return;
    if (!painted.has(set)) painted.set(set, new Map());
    const shots = painted.get(set);
    if (shots.has(frame.name)) return shots.get(frame.name);
    set.update({ ...frame, seconds:0, progress:0, time:frame.time - (frame.seconds ?? 0) });
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    const eye = camera.getWorldPosition(new T.Vector3()).lerp(new T.Vector3(0, 0, -(camera.userData.focus ?? 4)).applyMatrix4(camera.matrixWorld), .6);
    const one = { ...water.stand(eye), target:surroundings(renderer, scene, eye, painter) };
    shots.set(frame.name, one);
    return one;
  }
  return {
    paint,
    /** Hangs up the surroundings that belong to the shot of FRAME. */
    prepare(set, frame) {
      const one = paint(set, frame);
      if (!one) return;
      set.scene.environment = one.target.texture;
      set.scene.userData.water.painted(one);
    },
    forget(set) { for (const { target } of painted.get(set)?.values() ?? []) target.dispose(); painted.delete(set); },
    dispose() { for (const set of [...painted.keys()]) this.forget(set); painter.dispose(); },
  };
}
