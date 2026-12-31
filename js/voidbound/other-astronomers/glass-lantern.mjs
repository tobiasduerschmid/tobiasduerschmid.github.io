// Three pictures with glass in the lantern room: the calculating instrument (check), the three accounts in the archive (record), and the last page (question).
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model, picture } from './assets.mjs';
import { build } from './light-prepare.mjs';
import { macroLens, rehearse } from './glass-lens.mjs';
import { check } from './glass-machine.mjs';
import { worn } from './glass-metal.mjs';
import { roomSeenInTime } from './glass-mirror.mjs';
import { question } from './glass-question.mjs';
import { record } from './glass-record.mjs';
import { rotunda } from './rotunda.mjs';
import { createSwimmer } from './swimmer.mjs';
import { inGlass, recordingMirror } from './recording-mirror.mjs';

export async function createGlassLantern(options) {
  const { renderer, rest = async () => {} } = options;
  const world = new T.Scene(), panes = new T.Scene(), sparks = new T.Scene(), camera = new T.PerspectiveCamera(34, 16/9, .02, 40), ahead = [];
  world.background = new T.Color(.0006, .0016, .0018);
  const lens = macroLens({ world, panes, sparks, camera, before:renderer => ahead.forEach(work => work(renderer)) });
  // Only the images made in the lantern room can catch the swimmer taking the film.
  const operator = await recordingMirror(renderer, { close:true });
  lens.medium = 1.333;
  lens.operator = { inGlass, uniforms:operator.uniforms };
  const [room, grown, glass, touched, marks] = await Promise.all([rotunda(world, { renderer, rest }), model('glass-grown'), model('glass-plate'), picture('glass-touched'), picture('glass-metal')]);
  room.illuminate(new T.Color(1, .53, .17).multiplyScalar(.94), new T.Color(.004, .009, .010), new T.Color(.007, .102, .258));
  room.turn(0);
  // Keep the light between the distant shelves in the same exposure as
  // the shelves. The light on the hand and its shadow remain live.
  room.shafts(0, .14);
  // The room behind the glass is dark and never sharp, and has more triangles than everything else here together. So it becomes a picture of itself, taken once from where the camera stands.
  await rest();
  const tiny = new T.WebGLRenderTarget(16, 16, { type:T.HalfFloatType });
  await build(renderer, world, camera, tiny, rest);
  tiny.dispose();
  const backdrop = await roomSeenInTime(renderer, world, [-.8, -.8, 2.4], 1024, rest);
  room.shafts(0, 0);
  world.background = backdrop.texture;
  room.root.visible = false;
  const swimmer = createSwimmer({ seed:5 }), researcher = createSwimmer({ seed:5, braced:true }), astronomer = createSwimmer({ marked:true, seed:0, braced:true });
  world.add(swimmer.root, researcher.root, astronomer.root);
  const kit = { renderer, room, world, panes, sparks, camera, lens, grown, glass, touched, bronze:worn(marks, { rails:true }), swimmer, researcher, astronomer, ahead };
  // Nobody is at work yet, so nobody belongs in the picture of the room that each piece of glass keeps.
  for (const { root } of [swimmer, researcher, astronomer]) root.visible = false;
  const shots = {};
  for (const [name, make] of Object.entries({ question, record, check })) { await rest(); shots[name] = await make(kit); }
  lens.scene.userData.look = { shade:0, haze:0, lampHaze:0, exposure:1.24, clarity:.94, bloom:1.18 };
  const throwing = [];
  world.traverse(light => { if (light.isSpotLight && light.castShadow && light.visible) throwing.push(light); });
  function update(frame) {
    const { fineness = 2 } = frame;
    lens.fineness(fineness);
    for (const light of throwing) light.castShadow = fineness > 0;
    swimmer.root.visible = researcher.root.visible = astronomer.root.visible = false;
    for (const [name, shot] of Object.entries(shots)) shot.show(name === frame.name);
    const shot = shots[frame.name];
    world.backgroundIntensity = shot.update(frame) ?? 1;
    const distance = camera.userData.focus;
    const { strength, span, catchlight } = shot.reflection?.() ?? {};
    const visible = strength ?? world.backgroundIntensity*T.MathUtils.smoothstep(distance, .12, .74);
    operator.update(camera, frame.time, visible, distance, { span, catchlight });
  }
  function dispose() { operator.dispose(); lens.dispose(); room.dispose(); backdrop.dispose(); for (const shot of Object.values(shots)) shot.dispose(); }
  const set = { scene:lens.scene, inner:lens.inner, camera, update, dispose };
  const moments = [['check', .3, 0], ['record', .5, 0], ['question', .4, 0], ['check', .3, 2], ['check', .7, 2], ['record', .5, 2], ['question', .4, 2], ['question', .95, 2]];
  await rehearse(set, moments.map(([name, progress, fineness]) => ({ name, progress, fineness, seconds:12*progress, duration:12, time:200 })), options);
  return set;
}
