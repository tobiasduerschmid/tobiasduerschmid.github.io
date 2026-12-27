// The builders' home, and the shots that play in it: 'reef', 'spots' and 'window' are one take, 'child' comes back to its end years later.
// 'crowd' is staged in gathering.mjs.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { buildCity } from './city.mjs';
import { createShaft } from './detector-dive.mjs';
import { audience, gathering } from './gathering.mjs';
import { lightWater } from './lighting.mjs';
import { reefGround } from './reef-ground.mjs';
import { reefLife } from './reef-life.mjs';
import { cameraAt, childAt, dayAt, elderAt, handover, opened, starts, wayOf, yearsLater } from './reef-journey.mjs';
import { reefLantern } from './reef-lantern.mjs';
import { withMind } from './reef-mind.mjs';
import { movingWater } from './reef-road.mjs';
import { shared } from './reef-surface.mjs';
import { createSwimmer } from './swimmer.mjs';
import { underWater, water } from './water.mjs';

const child = .6, adult = 1.25;
/** Everybody who has a part of his own. The child and the astronomer are the same being, years apart. */
function family(scene) {
  const cast = {
    child:createSwimmer({ marked:true, seed:0, young:1 }), astronomer:createSwimmer({ marked:true, seed:0 }),
    elder:createSwimmer({ seed:1 }), watcher:createSwimmer({ seed:2 }), little:createSwimmer({ seed:5, young:1 }),
  };
  scene.add(...Object.values(cast).map(one => one.root));
  // Whoever is not placed in a picture is not there.
  return (time, fineness, shadows) => {
    // Shadows that are kept for a while must not show somebody who has swum on.
    for (const [who, { root, mesh, draw }] of Object.entries(cast)) { root.visible = false; draw(who === 'child' ? fineness : Math.max(0, fineness-1)); mesh.castShadow = shadows; }
    return (who, at, turn, size, pose) => {
      const { root, swim } = cast[who];
      root.visible = true;
      root.scale.setScalar(size);
      root.position.set(...at);
      root.quaternion.copy(turn);
      swim(time, pose);
    };
  };
}

/** The one on duty behind the panes. */
const atWork = new T.Quaternion();
function onDuty(move, time) {
  atWork.setFromEuler(new T.Euler(.25, -2.6+.2*Math.sin(time*.17), .1, 'YXZ'));
  move('watcher', [-2.3+.2*Math.sin(time*.21), .35+.12*Math.sin(time*.33), 4.3], atWork, adult, { energy:.22, reach:.8 });
}

/** The shadows of the sun fall where the camera looks. They move in whole steps of their picture, so that their edges stand still. */
function followedBySun(sun, extent) {
  const right = new T.Vector3(), up = new T.Vector3(), towards = new T.Vector3(), middle = new T.Vector3(), sky = new T.Vector3(0,1,0), step = 2*extent/2048;
  const places = { city:new T.Vector3(0,-14,40), lantern:new T.Vector3(-6,-8,6) };
  let drawn;
  // STAYS names a place where the shadows are drawn once and kept. Without it they follow the camera. THRIFTY: then they are drawn anew only when the camera
  // has come four metres farther or the sun has sunk by a tenth of a degree. Otherwise they are drawn twenty times in a second, with everybody who swims.
  return (camera, stays, thrifty, time) => {
    towards.copy(sun.position).sub(sun.target.position).normalize();
    right.crossVectors(sky, towards).normalize();
    up.crossVectors(towards, right);
    if (stays) middle.copy(places[stays]); else camera.getWorldDirection(middle).multiplyScalar(extent*.72).add(camera.position);
    const wide = thrifty ? step*96 : step, a = Math.round(middle.dot(right)/wide)*wide, b = Math.round(middle.dot(up)/wide)*wide, c = thrifty ? Math.round(middle.dot(towards)/4)*4 : Math.round(middle.dot(towards));
    sun.target.position.set(0,0,0).addScaledVector(right,a).addScaledVector(up,b).addScaledVector(towards,c);
    sun.position.copy(sun.target.position).addScaledVector(towards,80);
    sun.target.updateMatrixWorld();
    const now = stays ?? (thrifty ? [a,b,c,...towards.toArray().map(v => Math.round(v*570))].join() : 'moving '+Math.floor(time*20));
    sun.shadow.autoUpdate = false;
    if (now && now !== drawn) sun.shadow.needsUpdate = true;
    drawn = now;
  };
}

function journey({ camera, move, time, take, name }) {
  const small = childAt(take, time), elder = elderAt(take, time);
  move('child', small.at, small.turn, child, { energy:T.MathUtils.lerp(.9, .14, Math.max(small.still, .7*small.glide)), reach:.12*small.still });
  if (elder.visible) move('elder', elder.at, elder.turn, adult, { energy:.8 });
  if (take > 20) onDuty(move, time);
  cameraAt(camera, take, name === 'reef');
}

function secondWindow({ camera, move, time, progress }) {
  const { grown, little } = yearsLater(progress, time);
  move('astronomer', grown.at, grown.turn, adult, { energy:.12+.35*grown.moving, reach:.1 });
  move('little', little.at, little.turn, child, { energy:T.MathUtils.lerp(.9, .14, little.still), reach:.12*little.still });
  onDuty(move, time);
  cameraAt(camera, T.MathUtils.lerp(30.3, 30.75, progress));
}

export async function createReef({ rest = async () => {} } = {}) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(39, 16/9, .1, 260);
  const sea = underWater(scene, { density:.034 }), familyAt = family(scene), town = new T.Group();
  scene.add(town);
  const city = await buildCity(town, rest);
  const [road, lantern, life, ground] = await Promise.all([movingWater(town, city.material, shared.seconds, rest), reefLantern(scene, rest), reefLife(town, rest), reefGround(town, rest)]);
  // The take ends on the way down into the trench, where the telescope's own set takes over. So the way down is already here.
  const shaft = await createShaft();
  scene.add(shaft.root);
  // The open water of the trench has the blue in which the way down begins (detector.mjs).
  const trench = new T.Mesh(new T.SphereGeometry(9, 24, 12), new T.ShaderMaterial({
    uniforms:{ opacity:{ value:0 } }, side:T.BackSide, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:'void main(){gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.)).xyww;}',
    fragmentShader:'uniform float opacity; void main(){gl_FragColor=vec4(vec3(.0010,.0088,.0215)*opacity,1.);}',
  }));
  trench.frustumCulled = false;
  trench.renderOrder = 901;
  scene.add(trench);
  // Nothing in the city changes its place as a whole.
  town.traverse(item => { item.updateMatrix(); item.matrixAutoUpdate = false; });
  const crowd = audience(scene);
  await crowd.ready;
  // In the afternoon the sun stands ahead of us, over the trench, a little to the left. Everything in the city has a bright edge and a dark side.
  const sun = scene.userData.sun;
  sun.position.set(-.30,.70,-.66);
  lightWater(scene, sun, 46);
  scene.traverse(item => { if ('throwsShadow' in item.userData) item.castShadow = item.userData.throwsShadow; });
  const white = new T.Color(1,.95,.86), throwShadows = followedBySun(sun, 46);

  // Pale sand throws the sun back up, so that whoever swims above it is not black from below.
  const bounce = new T.HemisphereLight(0x000000, new T.Color(.68,.60,.42), 1);
  scene.add(bounce);

  const view = new T.Frustum(), all = new T.Matrix4();
  let level = 2;
  /** For whoever adds to this place: PLACE moves the camera after the shot has been set, STEER, RIDE, FLOW, SHINE and VOICE change the road of moving water (reef-road.mjs),
   *  DAY replaces the hour of the take (dayAt() in reef-journey.mjs). */
  function update(frame, { place, steer, ride, flow, shine, voice, day:other } = {}) {
    const { name, seconds, duration, progress, time, fineness = 2 } = frame, moving = fineness === 2 && (name === 'spots' || name === 'mind'), move = familyAt(time, fineness, moving);
    const take = name === 'reef' ? seconds/duration*opened : name in starts ? starts[name]+seconds : name === 'mind' ? opened : 31.5, day = other ?? dayAt(take, name === 'reef');
    if (fineness !== level) ground.fine(level = fineness);
    shared.seconds.value = time;
    shared.day.value = day.sun;
    shared.relief_.value = [0,.35,1][fineness];
    if (name in starts) journey({ camera, move, time, take, name });
    if (name === 'child') secondWindow({ camera, move, time, progress });
    crowd(frame);
    if (name === 'crowd') gathering({ ...frame, camera, move });
    place?.(camera);
    sea(time, { hour:name === 'child' ? .835 : day.hour, light:day.light }, .85*day.clear);
    bounce.intensity = 2.6*day.sun;
    // The three spots are ivory, so the sun on them is a little whiter than on the city.
    sun.color.lerp(white, .28*(day.near ?? 0));
    sun.intensity *= 1+.7*day.sun;
    // At night, and on a small computer, one picture of the shadows has to do. Only where one is close to somebody who moves are they drawn for every picture.
    throwShadows(camera, fineness === 0 ? 'city' : day.hour > .84 || name === 'child' || name === 'crowd' ? 'lantern' : undefined, !moving, time);
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(all.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const seen = { eye:camera.position, way:wayOf(name), view, fineness };
    city.update({ ...seen, evening:day.bed });
    road({ time, light:day.sun, seen, steer, ride, flow, shine, voice });
    lantern.update({ time, glow:day.lantern, old:name === 'child', fineness, camera, way:wayOf(name) });
    life({ time, camera, way:seen.way, fineness });
    shaft.root.visible = take > 32 && name !== 'crowd';
    // From here the camera looks down along the wall of the trench, which is part of that set.
    // At the pane the lantern hides the city, and on the way down it lies behind the camera.
    town.visible = name !== 'child' && !(name === 'window' && take > 30.4);
    trench.visible = take > 33.4;
    trench.material.uniforms.opacity.value = T.MathUtils.smoothstep(take, 33.4, 35.6);
    if (shaft.root.visible) { shaft.refine(fineness); shaft.work(take-handover); }
    scene.userData.look = { exposure:1.3+.2*(day.near ?? 0), haze:.65-.15*day.clear, lampHaze:.28 };
  }
  return withMind({ scene, camera, update, share:.85 }, rest);
}
