// The observatory of the builders at night, where the discovery is made.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { recordingMirror } from './recording-mirror.mjs';
import { keeper, writers } from './lantern-heads.mjs';
import { outside } from './lantern-outside.mjs';
import { nightWatch } from './night-watch.mjs';
import { planetarium } from './planetarium.mjs';
import { glassAt, rotunda } from './rotunda.mjs';
import { inGroup } from './set.mjs';
import { greatGlass, otherGlass, polished } from './spectrum.mjs';
import { createSwimmer } from './swimmer.mjs';
import { underWater } from './water.mjs';

/** The astronomer, and its picture in the great glass: a second one stands behind the glass the wrong way round, and the glass lets as much of it through as it would mirror. */
function astronomer(scene) {
  const self = createSwimmer({ marked:true, seed:0 }), mirrored = createSwimmer({ marked:true, seed:0 }), behind = inGroup(scene, [0, 0, 2*(glassAt + .06)]);
  behind.scale.z = -1; behind.add(mirrored.root); scene.add(self.root); self.root.traverse(part => { part.castShadow = part.receiveShadow = true; });
  return { fineness(level) { behind.visible = level > 0; }, pose(time, at, turn, pose) {
    for (const { root, swim } of [self, mirrored]) { root.position.set(...at); root.rotation.set(...turn, 'YXZ'); root.scale.setScalar(1.25); swim(time, pose); }
  } };
}

export async function createObservatory({ renderer, rest = async () => {} }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(39, 16/9, .05, 220);
  const sea = underWater(scene, { density:.013, snow:.25, light:'deep' }), room = await rotunda(scene, { renderer, rest });
  scene.userData.look = { haze:0, shade:.56, clarity:.78, exposure:1.13, bloom:1.09 };
  await rest();
  const operator = await recordingMirror(renderer);
  const glass = greatGlass(scene, room, operator.uniforms);
  const globe = polished(scene, room, glass, operator.uniforms);
  await rest();
  const other = otherGlass(scene, room, operator.uniforms);
  await rest();
  const sky = planetarium(scene), far = outside(scene), heads = writers(scene, room.heads, room.moving), keep = keeper(room.meshes.server, room.meshes['server-plate']);
  await rest();
  const watcher = astronomer(scene), watch = nightWatch({ scene, room, glass, other, sky, far, heads, keep, camera, swimmer:watcher.pose, renderer });
  let fine;
  function update(frame) {
    if (fine !== (fine = frame.fineness ?? 2)) for (const part of [room, glass, sky, watcher]) part.fineness(fine);
    sea(frame.time);
    room.turn(frame.time);
    watch(frame);
    const sphere = camera.position.distanceTo(globe.position);
    const page = camera.position.z - glassAt;
    // Keep the lettering clean as the room lights go out.
    const lit = frame.name === 'meaning' ? 1-T.MathUtils.smoothstep(frame.seconds,2.8,9.4) : 1;
    const range = T.MathUtils.lerp(sphere,page,T.MathUtils.smoothstep(frame.time,110,114));
    operator.update(camera, frame.time, lit, range);
  }
  return { scene, camera, update, dispose() { room.dispose(); operator.dispose(); } };
}
