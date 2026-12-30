// The ground on which they kneel: the dust of the crater, the clear floor with the records that lie flat in it, and the dust on that floor, with their steps in it. While we watch, her glove wipes this layer away, stroke by stroke, and the clear patch grows under
// it. What the hand shoves aside, archive-dust-traces.mjs has worked out when the archive was loaded. How all this looks from below, against the light, is in archive-dust-below.mjs.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { onlyTellsTheLens, prepareBelow } from './archive-dust-below.mjs';
import { createCrumbs, createFlyingGrains, createStones } from './archive-dust-grains.mjs';
import { floorWide, preparePrints } from './archive-dust-prints.mjs';
import { strokesOf, touches } from './archive-dust-strokes.mjs';
import { createMoment, field, firstStrokes, preparePushing, pushDust } from './archive-dust-traces.mjs';
import { createClearFloor, createRecords } from './archive-records.mjs';
import { createFloorMirror } from './archive-floor-mirror.mjs';
import { programsReady, startPasses } from './archive-programs.mjs';
import { createPlain } from './archive-plain.mjs';
import { dustColour, readDust, regolith, regolithShadow } from './archive-regolith.mjs';
import { doorAt } from './glass-door.mjs';
import { begins, scenes, when } from './glass-scenes.mjs';
import { window_ } from './hall-measures.mjs';

/** When his right knee touches the dust, and where in the x and z of three.js, see glass-kneeling.mjs. */
const hisKnee = { lands:339.95-begins, at:[-.92, -.71], wide:.075 };
/** The strongest light of the lamp that the writing answers to. */
const calmest = 1.1;
const real = v => Number(v).toFixed(5), pair = v => `vec2(${v.map(real).join(',')})`;
/** For shaders: what the picture of the moment says of a place on the clear floor, where her hand is at work, and what that of the whole floor says, see `regolith`. */
const momentThere = `uniform sampler2D dustMoment; vec4 momentAt(vec2 p) { return texture2D(dustMoment,(p-${pair(field.middle)})/${pair(field.wide)}+.5); }`;
const nearRelief = `${momentThere} vec4 reliefAt(vec2 p) { vec4 m=momentAt(p); return vec4(m.r*.001,m.gb,m.a < 1.5 ? m.a : 0.); }`, floorRelief = `uniform sampler2D dustFloor; vec4 reliefAt(vec2 p) { vec4 m=texture2D(dustFloor,p/${real(floorWide)}+.5); return vec4(m.r*.001,m.gba); }`;

/** A net that lies flat in x and z around MIDDLE, WIDE and cut into so MANY pieces along x and z. HOLE is a rectangle inside of it, around its own middle, that stays empty. */
function flatNet(middle, wide, many, hole) {
  const places = [], index = [], [nx, nz] = many, at = (i, n, axis) => middle[axis]+(i/n-.5)*wide[axis];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) places.push(at(i, nx, 0), 0, at(j, nz, 1));
  const inHole = (x, z) => hole && Math.abs(x-hole.middle[0]) < hole.wide[0]/2 && Math.abs(z-hole.middle[1]) < hole.wide[1]/2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if ([[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => inHole(at(i+a, nx, 0), at(j+b, nz, 1)))) continue;
    const a = j*(nx+1)+i, b = a+nx+1;
    index.push(a, b, a+1, a+1, b, b+1);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute(places.map((_, i) => +(i%3 === 1)), 3));
  shape.setIndex(index);
  return shape;
}

/** KIT is that of archive-set.mjs. */
export async function createGround(kit) {
  const { renderer, rest, stagedAt, lamps } = kit;
  const root = new T.Group();
  /** Her right hand AFTER so many seconds: its wrist and its palm in three.js. */
  const handAt = after => { const v = stagedAt(after).people[0].pose.palms; return { w:[v[6], v[7], -v[8]], p:[v[9], v[10], -v[11]] }; };
  const strokes = strokesOf(handAt, 2, scenes.door-.05), pushing = preparePushing(), moment = createMoment(renderer), walked = preparePrints(), wiping = prepareBelow('dust', { handAt, from:when.found, to:scenes.door, touches }), kneeling = prepareBelow('door');
  // The graphics card builds all these programs beside each other while the tiles are on their way.
  startPasses(renderer, [...Object.values(pushing), ...[moment, walked, wiping, kneeling].flatMap(({ passes }) => passes)]);
  const tiles = await readDust(renderer);
  await programsReady(renderer);
  const pushed = await pushDust(renderer, pushing, { handAt, first:firstStrokes, parts:strokes.parts, rest });
  moment.shows(pushed);
  await rest();
  const prints = walked.paint(renderer), uniforms = { dustMoment:{ value:moment.texture }, dustFloor:{ value:prints.texture }, dustNear:{ value:tiles.near } }, whole = [2*window_.half, 2*window_.half];
  const layer = new T.Mesh(flatNet(field.middle, field.wide, [480, 300]), regolith({ tiles, relief:nearRelief, uniforms, thin:.00030 })), around = new T.Mesh(flatNet([0, 0], whole, [280, 280], { middle:field.middle, wide:field.wide.map(v => v-.012) }), regolith({ tiles, relief:floorRelief, uniforms }));
  const plain = createPlain({ tiles, half:window_.half-.02 }), below = wiping.hang(renderer, tiles), aroundDoor = kneeling.hang(renderer, tiles);
  layer.customDepthMaterial = regolithShadow({ relief:nearRelief, uniforms });
  layer.castShadow = true;
  for (const one of [layer, around]) Object.assign(one, { receiveShadow:true, frustumCulled:false });
  const mirror = createFloorMirror(kit, .5, window_.half), pane = createClearFloor({ relief:momentThere, uniforms, mirror }), records = createRecords(renderer, below.dustOver), wiped = (x, z) => Math.abs(x-field.middle[0]) < .50 && Math.abs(z-field.middle[1]) < .32;
  const stones = createStones(regolith({ tiles, strong:.5, tint:[1.1, 1.1, 1.08], stones:true }), wiped), crumbs = createCrumbs({ field, relief:nearRelief, uniforms, colour:dustColour }), grains = createFlyingGrains(strokes.moments, [hisKnee]), fromAbove = [layer, around, stones, crumbs, grains];
  // Faces and visors are drawn late, see archive-face.mjs. Whoever looks up through the pane sees its writing before them, too.
  onlyTellsTheLens(records).renderOrder = 12;
  pane.renderOrder = 13;
  root.add(plain.root, pane, records, below.root, aroundDoor.root, ...fromAbove);
  /** Shows what one sees AFTER so many seconds: the floor from above while she wipes, from below while they look for the door and open it, and clean when they come back. */
  function show(after) {
    const above = after < when.found, home = after >= when.home;
    for (const one of fromAbove) one.visible = above;
    below.root.visible = after < scenes.door && !above;
    aroundDoor.root.visible = after >= scenes.door && after < scenes.lock;
    records.visible = after < scenes.door;
    // Under the clear floor one sees nothing of the ground around it.
    plain.root.visible = above || home;
    // From above the lens has to be sharp on the glass. From below nothing may hide what is drawn behind it, neither faces nor suits.
    pane.material.depthWrite = above;
    // The writing says to the lens how sharp it is, but from above the pane does that.
    records.material.depthWrite = !above;
    Object.assign(pane.material.uniforms.smeared, { value:+home });
  }
  /** Lights the writing in the floor. From above we look flat over the glass, and the light of the lamp jumps out of every point. From below they are fine points before her suit as well as before the night. */
  function lightWriting(after, light) {
    const { soft, strong, before, lampAt, lamp } = records.material.uniforms, above = after < when.found, { trunk } = stagedAt(after).people[0].pose;
    soft.value = above ? 1 : 1.8;
    strong.value = above ? 2.3 : .6;
    before.value.set(trunk[6], trunk[7], -trunk[8], +!above);
    lampAt.value.copy(light.position);
    lamp.value = Math.min(light.intensity, calmest);
  }
  /** Lights the glass itself, and lets it mirror the two, the case, and the stones of the crater as soon as they have taken their places. */
  function lightPane(after, { light, halo }, camera) {
    const { lampAt, lamp, mirrors } = pane.material.uniforms, home = after >= when.home, shown = [kit.people, kit.case, kit.crater].filter(Boolean).map(one => one.root);
    // Beside the case her lamp points up, and only the light around its glass falls on the floor, on the smears that they have left there. While they open the door the floor is clean.
    lampAt.value.copy(home ? halo.position : light.position);
    lamp.value = home ? 6*halo.intensity : after < scenes.door ? light.intensity : 0;
    mirrors.value = +((after < when.found || home) && kit.people?.poses.length > 0);
    if (mirrors.value) mirror.take(camera, shown, kit.people.root);
  }
  /** From below the lens is sharp on the glass, on its writing and its dust, and the two behind it are a trace soft. So one sees that there is something between us and them. */
  function sharpOnTheGlass(camera) {
    const { y } = camera.getWorldDirection(new T.Vector3());
    Object.assign(camera.userData, { focus:-camera.position.y/Math.max(y, .2), aperture:.10 });
  }
  return {
    root,
    live(after, frame, camera) {
      root.visible = after < scenes.lock || after > when.goes+1.3;
      if (!root.visible) return;
      const [hers, his] = lamps;
      show(after);
      if (after < scenes.door) moment.at(after, strokes.edgeAt(after));
      if (after >= when.found && after < scenes.door) sharpOnTheGlass(camera);
      lightWriting(after, hers.light);
      lightPane(after, hers, camera);
      grains.live(after, renderer, [hers.light, his.light]);
      if (below.root.visible) below.live(after, hers.light);
      // The light of the lock rises under them when the door opens. It stands in for his lamp, see archive-light.mjs.
      if (aroundDoor.root.visible) aroundDoor.live(after, hers.light, doorAt(begins+after).lock > 0 ? his.light : undefined);
      // At the end the light of the monoliths dies, and with it that on the ground.
      plain.dark(T.MathUtils.smoothstep(after, when.called, when.end));
    },
    dispose() {
      for (const thing of [pushed, moment, prints, below, aroundDoor, plain, mirror]) thing.dispose();
      root.traverse(({ geometry, material, customDepthMaterial }) => { geometry?.dispose(); material?.dispose(); customDepthMaterial?.dispose(); });
    },
  };
}
