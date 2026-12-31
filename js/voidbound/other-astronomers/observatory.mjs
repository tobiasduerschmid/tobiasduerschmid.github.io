// The observatory of the builders at night, where the discovery is made.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { keeper, writers } from './lantern-heads.mjs';
import { outside } from './lantern-outside.mjs';
import { nightWatch } from './night-watch.mjs';
import { planetarium } from './planetarium.mjs';
import { patched } from './reef-surface.mjs';
import { reflectionOn } from './reef-reflection.mjs';
import { glassAt, rotunda } from './rotunda.mjs';
import { inGroup } from './set.mjs';
import { greatGlass, ice, otherGlass, polished, rowsAt } from './spectrum.mjs';
import { play } from './builder-acting.mjs';
import { createSwimmer } from './swimmer.mjs';
import { underWater } from './water.mjs';

/** The astronomer, and its picture in the great glass: a second one stands behind the glass the wrong way round, and the glass lets as much of it through as it would mirror. */
function astronomer(scene) {
  const self = createSwimmer({ marked:true, seed:0, braced:true }), mirrored = createSwimmer({ marked:true, seed:0, braced:true }), behind = inGroup(scene, [0, 0, 2*(glassAt + .06)]);
  behind.scale.z = -1; behind.add(mirrored.root); scene.add(self.root); self.root.traverse(part => { part.castShadow = part.receiveShadow = true; });
  const graze = { value:0 };
  // The blue instrument grazes the edge of the first ivory mark. Follow
  // the pigment as the wing bends, including in the mirror image.
  for (const one of [self, mirrored]) {
    patched(one.mesh.material, 'pearl by the instrument', { uniforms:{ graze }, fragmentDeclare:'uniform float graze;\n', fragment:{ lights_fragment_end:`
      if (graze > 0. && vRest.z < .01 && vRest.x < -.28 && skin.limb < .5) {
        float edge = 1.-smoothstep(.025,.19,abs(spots(0.)-.93));
        float facing = smoothstep(-.425,-.34,vRest.x)*smoothstep(.05,.45,vUp);
        reflectedLight.indirectSpecular += vec3(.012,.13,.26)*graze*edge*facing;
      }` } });
  }
  const [hand, image] = [self, mirrored].map(one => reflectionOn(one.mesh.material, ice.toArray(), .54));
  function glassLight(x, y, z, power) {
    hand.set(x, y, z, power);
    // The second image is seen through the illuminated layer of the glass.
    image.set(x, y, behind.position.z-z, .28*power);
  }
  // The plate is as wide as a room. Its peaks light the whole side of whoever hangs before it, and shine round the edge of it.
  const broad = [self, mirrored].map(one => reflectionOn(one.mesh.material, [1, 1, 1], 2.6, 'plate', .08));
  function plateLight({ r, g, b }) {
    for (const [i, one] of broad.entries()) { one.set(0, .5, i ? behind.position.z - glassAt : glassAt, i ? .28 : 1); one.tint.set(r, g, b, one.tint.w); }
  }
  return { glassLight, plateLight, fineness(level) { behind.visible = level > 0; }, pose(time, at, turn, pose) {
    for (const { root, swim } of [self, mirrored]) { root.position.set(...at); root.rotation.set(...turn, 'YXZ'); root.scale.setScalar(1.25); swim(time, pose); }
  }, acts(shot, seconds, places) {
    graze.value = shot === 'watch' ? 1-T.MathUtils.smoothstep(seconds,1.1,3.2) : 0;
    for (const one of [self, mirrored]) play(shot, 'astronomer', one, seconds, places);
  } };
}

export async function createObservatory({ renderer, rest = async () => {} }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(39, 16/9, .05, 220);
  const sea = underWater(scene, { density:.013, snow:.25, light:'deep' }), room = await rotunda(scene, { renderer, rest });
  scene.userData.look = { haze:0, shade:.56, clarity:.78, exposure:1.13, bloom:1.09 };
  await rest();
  const glass = greatGlass(scene, room);
  polished(scene, room, glass);
  await rest();
  const other = otherGlass(scene, room);
  await rest();
  const sky = planetarium(scene), far = outside(scene), heads = writers(scene, room.heads, room.moving), keep = keeper(room.meshes.server, room.meshes['server-plate']);
  await rest();
  const watcher = astronomer(scene), watch = nightWatch({ scene, room, glass, other, sky, far, heads, keep, camera, swimmer:watcher.pose, glassLight:watcher.glassLight, plateLight:watcher.plateLight, renderer });
  // The five rows of peaks, from the pair at the top down to the eleven.
  const rows = Object.fromEntries(rowsAt.map((y, i) => ['row' + i, new T.Vector3(0, y, glassAt)]));
  // Where its hands are at work: at the rim, on the glass, and on the plate from the ice while that comes along.
  const hands = { ring:new T.Vector3(-3.75, -1.0, glassAt), palm:new T.Vector3(-2.65, -.41, glassAt) }, edge = new T.Vector3();
  let fine;
  function update(frame) {
    if (fine !== (fine = frame.fineness ?? 2)) for (const part of [room, glass, sky, watcher]) part.fineness(fine);
    sea(frame.time);
    room.turn(frame.time);
    watch(frame);
    watcher.acts(frame.name, frame.seconds, { ...rows, ...hands, edge:other.group.localToWorld(edge.set(-3.05, -.4, glassAt)) });
  }
  return { scene, camera, update, dispose() { room.dispose(); } };
}
