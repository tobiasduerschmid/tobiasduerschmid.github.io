// The shot 'mind': the city is the builders' computer. Threads of living glass run through all of it, and light in them is how it thinks.
// A road of moving water is blocked. A builder lays a hand on the asking stone, the whole city looks for another way, one line of light is left, and the road takes its shape.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { unpacked } from './reef-store.mjs';
import { ease } from './sea.mjs';
import { dayAt, starts, track, windowTime } from './reef-journey.mjs';
import { beatAt, follow, lightNearThreads, thinking, thought, when } from './reef-mind-light.mjs';
import { newRoad, queue, relief, shine, slab, stream } from './reef-mind-road.mjs';
import { askingStone } from './reef-mind-stone.mjs';
import { stoneGesture, touched } from './reef-reach.mjs';
import { threads } from './reef-mind-threads.mjs';
import { reflectionOn } from './reef-reflection.mjs';
import { play } from './builder-acting.mjs';
import { createSwimmer } from './swimmer.mjs';

const lists = { float32:Float32Array, uint16:Uint16Array, uint32:Uint32Array, uint8:Uint8Array };
async function network() {
  const [about, bytes] = await Promise.all([fetch((fileRoot + 'models/mind.json')).then(r => r.json()), fetch((fileRoot + 'models/mind.bin')).then(r => r.arrayBuffer())]);
  return { about, ...Object.fromEntries(Object.entries(about.lists).map(([name, { type, offset, count, size }]) => [name, new lists[type](bytes, offset, count*size)])) };
}

const eye = track([[0, 15.0,-9.0,73.2], [1.7, 15.3,-9.15,72.6], [2.6, 14.4,-9.1,73.8], [3.8, 10.4,-7.6,77.8], [5.1, 6,-.4,82.8], [6.5, 2.7,8.4,87.2], [7.8, 1.5,13.6,88.9], [9.3, 2.8,10.4,86.6], [10.5, 4.6,4.8,82.8], [11.4, 5.6,1.4,80.2]], [0,0,0], [.5,-2,-1.4]);
const target = track([[0, 16.9,-9.9,66], [1.7, 17.1,-9.9,66], [2.6, 17,-10,65], [3.8, 15.8,-10.8,57.6], [5.1, 12.8,-12,48], [6.5, 11,-12,41.4], [7.8, 12.6,-10.4,40.5], [9.3, 17.2,-7,42], [10.5, 20,-3.6,43.4], [11.4, 21.4,-1.6,45]], [0,0,0], [.8,1,.8]);
function cameraAt(camera, s) {
  camera.position.set(...eye(s));
  camera.up.set(0,1,0);
  camera.lookAt(...target(s));
  const wide = T.MathUtils.lerp(38, 47, ease(2.3, 6.8, s));
  if (camera.fov !== wide) { camera.fov = wide; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
  camera.userData.aperture = T.MathUtils.lerp(T.MathUtils.lerp(.18, .34, ease(0, 1.4, s)), .1, ease(2.55, 4.45, s));
}

/** What it asks runs over its skin, from the back to the tips of the wings, in the same pulses that then run on in the stone. */
function sameRhythm(material) {
  const before = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'asking';
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, thinking);
    shader.fragmentShader = thought + `
      #define SKIN_WAVE(along, ray) beatsAt(mind.x*${follow.toFixed(2)}+(1.-(along))*1.5-.05*abs((ray)-5.))
    ` + shader.fragmentShader;
  };
}

/** The one who asks banks into reach, the other arm folded against its belly. */
function asking(scene, { touch, out }) {
  const one = createSwimmer({ seed:9, brace:{ side:'right' } }), { root, mesh, swim } = one, size = 1.25, away = new T.Vector3(...out), forward = new T.Vector3(), side = new T.Vector3(), back = new T.Vector3(), turned = new T.Matrix4();
  const up = new T.Vector3(0,1,0), along = new T.Vector3().crossVectors(up, away), reverse = new T.Vector3();
  const guide = away.clone().addScaledVector(up, .35);
  root.name = 'mind asking';
  root.scale.setScalar(size);
  scene.add(root);
  sameRhythm(mesh.material);
  // The luminous junction lies just under the carved face, at the hand's
  // offset along the stone. Light passes back through the thin finger pads.
  const offset = -.44, glint = reflectionOn(mesh.material, [1,.53,.14], .34);
  const junction = new T.Vector3(...touch).addScaledVector(along, offset).addScaledVector(away, -.23).addScaledVector(up, .16);
  const city = new T.Vector3(12, -9, 42);
  // The stone first shines through the lower edges of the pads. Keep the
  // actual point of interest at the centre of the carving.
  glint.set(junction.x, junction.y-.18, junction.z, 0);
  const ask = (seconds, time, seen) => {
    root.visible = seen && seconds < 30;
    if (!root.visible) return;
    // The broad return combines the first few pulses into one soft glint.
    const since = seconds-touched;
    glint.w = 2.2*ease(-.02, .10, since)*(1-ease(.40, 1.64, since));
    const release = ease(touched+when.home+.4, touched+when.home+2.3, seconds);
    const near = ease(-2, touched, seconds)-.36*release;
    // Approach obliquely from the open water. The spine stays above the reaching arm.
    forward.copy(along).multiplyScalar(.94).addScaledVector(away, -.50).addScaledVector(up, .31+.32*(1-near)).normalize();
    side.crossVectors(forward, guide).normalize();
    back.crossVectors(side, forward);
    root.quaternion.setFromRotationMatrix(turned.makeBasis(side, back, reverse.copy(forward).negate()));
    // Put the extended fingertips on the carved junction, with room behind them for the crown.
    root.position.set(...touch).addScaledVector(forward, -size*1.42-1.47*(1-near))
      .addScaledVector(side, -.47*size).addScaledVector(back, .12*size)
      .addScaledVector(away, -.093+.86*(1-near)).addScaledVector(along, offset).addScaledVector(up, -.45*(1-near));
    const speaks = 1.5*ease(.7, 1.3, seconds)*(1-.8*ease(3.4, 4.6, seconds));
    swim(time, { energy:.025+.44*(1-near), left:.05, ...stoneGesture(seconds, release), look:.08, speak:speaks, tone:1 });
    play('mind', 'asking', one, seconds, { junction, city });
  };
  const contact = new T.Vector3(...touch), point = new T.Vector3();
  function focus(camera, seconds) {
    // Hold the focal plane between the moving chest and the fingertips.
    // Pull out to the city in optical power, keeping both sharp at contact.
    const depth = -point.lerpVectors(root.position, contact, .31).applyMatrix4(camera.matrixWorldInverse).z;
    const held = T.MathUtils.lerp(7.6, depth, ease(0, .65, seconds));
    camera.userData.focus = 1/T.MathUtils.lerp(1/held, 1/40, ease(2.95, 5.15, seconds));
  }
  return Object.assign(ask, { skin:mesh.material, focus });
}

/** Adds the mind to the reef's SCENE. mind(…) plays it. Before the shot and after it only the faint light at rest is on. */
export async function createMind(scene, line, length, rest) {
  const { about, points, numbers, starts, field, stone:radii, shell } = await network();
  await rest();
  const glass = await threads(scene, points, numbers, starts, rest), stone = await askingStone(scene, about, radii, shell, rest), sinks = await slab(scene, line, length, rest);
  await rest();
  const ask = asking(scene, stone);
  await rest();
  const forget = lightNearThreads(scene, field, about, [stone.material, ask.skin]);
  return {
    /** CLOSE: the camera is somewhere from where one sees the stone. SEEN: it sees the city. */
    mind({ seconds, time, camera, fineness, close, seen, here }) {
      const s = seconds-touched;
      thinking.mind.value.set(s, Number(seen), .035, time);
      stone.glow((.15+1.1*beatAt(s*follow))*ease(touched-.2, touched+.1, seconds)*(1-.7*ease(touched+.8, touched+2.2, seconds))+1.6*ease(when.home-.3, when.home+.3, s));
      stone.draw(fineness);
      stone.mesh.visible = close;
      sinks(seconds, close);
      ask(seconds, time, close);
      if (here) ask.focus(camera, seconds);
      glass.mesh.visible = seen;
      if (seen) glass.draw(camera, fineness);
    },
    dispose:forget,
  };
}

/** It begins in the light in which 'reef' has ended. Then the sun leaves this side of the basin: the city is dark blue, and what shines is the thought. */
const before = { ...dayAt(7.84), light:1.7 }, shade = { hour:.70, sun:.55, bed:.2, lantern:.5, clear:1, near:0, light:1.6 };
const dayOf = seconds => Object.fromEntries(Object.keys(shade).map(name => [name, T.MathUtils.lerp(before[name], shade[name], ease(0, 4.2, seconds))]));

/** The reef with its mind. In 'reef' the road is already blocked, in 'mind' it finds its new way, and from then on it keeps it. */
/** REST lets the film draw a picture between two steps of the work. */
export async function withMind(reef, rest = async () => {}) {
  const { about } = await unpacked('reef-road', rest), riders = queue(about.length);
  await rest();
  const city = await createMind(reef.scene, about.line, about.length, rest), way = newRoad(about.line, about.length), { camera } = reef;
  // Carry the queue from 'spots' into 'window' on the film clock. The camera
  // banks ahead of the riders. At 26.1 seconds in the take the whole tunnel
  // is out of view and the sun has set, so regular traffic can resume.
  const long = 40, whole = 11.41, atWindow = whole + starts.window - starts.spots;
  function update(frame, options = {}) {
    const { name, time, fineness = 2 } = frame, here = name === 'mind';
    const take = name === 'window' ? windowTime(frame) : 0;
    const seconds = {
      reef:frame.seconds-frame.duration, mind:frame.seconds, spots:whole+frame.seconds,
      window:take < 26.1 ? atWindow+frame.seconds : long,
    }[name] ?? long;
    reef.update(frame, {
      steer:way(seconds), ...seconds < long && { ride:riders(seconds), flow:stream(seconds), shine:shine(seconds), voice:relief(seconds) },
      ...here && { place(own) { cameraAt(own, seconds); }, day:dayOf(seconds) }, ...options,
    });
    // At the end of 'window' the camera looks down into the trench, and the city is no longer there.
    const seen = name !== 'child' && take <= 33.96;
    city.mind({ seconds, time, camera, fineness, seen, here, close:['reef', 'mind', 'spots'].includes(name) });
    if (!here) return;
    const { look } = reef.scene.userData, from = { warmth:1, ...look }, to = { exposure:1.43, warmth:.45, haze:.11 };
    for (const name in to) look[name] = T.MathUtils.lerp(from[name], to[name], ease(0, 4, seconds));
  }
  return { ...reef, update };
}
