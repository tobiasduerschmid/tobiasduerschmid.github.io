// Gets a set ready while the film runs: shaders are built beside it, pictures and shapes go to the card in small portions between two pictures.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { atWork, film, running } from './light-fineness.mjs';

const alone = 1 << 30, portion = 1.2e6;

/**
 * A rest that costs nothing while little time has been used, and otherwise waits for the next picture. It says whether it has waited. Where pictures
 * take long anyway, work may take more of the time between them, or the next scene would never be ready.
 */
export function rests(most = 5) {
  let began = performance.now(), gap = 16;
  return async () => {
    const now = performance.now(), used = now - began;
    if (used < (running() ? Math.max(most, Math.min(gap*.35, film.fineness ? 9 : 40)) : 24)) return false;
    if (used > 40) globalThis.heldUp?.(began, now, new Error().stack); // /lab/light-play.html listens
    await nextPicture();
    began = performance.now();
    gap = .6*gap + .4*(began - now);
    return true;
  };
}

/** Lets the running film draw its next picture. Where it stands, only the page takes a breath. */
export async function nextPicture() {
  atWork();
  do await new Promise(done => document.hidden || !running() ? setTimeout(done) : requestAnimationFrame(() => setTimeout(done)));
  while (film.quiet && running());
  atWork();
}

const drawn = item => item.isMesh || item.isPoints || item.isLine || item.isSprite;
const materialsOf = item => [item.material ?? [], item.customDepthMaterial ?? []].flat();
const bytesOf = ({ attributes, index }) => [...Object.values(attributes), index].reduce((sum, part) => sum + ((part?.data ?? part)?.array?.byteLength ?? 0), 0);

export function texturesOf(material) {
  const found = [], look = value => {
    if (value?.isTexture) { if (!value.isRenderTargetTexture && !value.isDepthTexture) found.push(value); }
    else if (Array.isArray(value)) value.forEach(look);
  };
  Object.values(material).forEach(look);
  Object.values(material.uniforms ?? {}).forEach(uniform => look(uniform?.value));
  return found;
}

function seen(scene) {
  const items = [];
  scene.traverseVisible(item => { if (drawn(item)) items.push(item); });
  return items;
}

/** Which lamps shine in the scene now, as far as the programs of its materials depend on it. */
function lampsIn(scene) {
  const count = {};
  scene.traverseVisible(item => { if (item.isLight) { const kind = item.type + (item.castShadow ? ' with shadows' : '') + (item.map ? ' with a picture' : ''); count[kind] = (count[kind] ?? 0) + 1; } });
  return JSON.stringify([Object.entries(count).sort(), !!scene.environment, !!scene.fog]);
}

/** Draws only ITEMS of the scene, wherever they are, so that their shapes and pipelines are ready. Leaves everything as it was. */
function drawAlone(renderer, scene, camera, items, target) {
  const restore = [], wanted = new Set(items), eyes = camera.layers.mask;
  scene.traverse(item => {
    const { layers, frustumCulled } = item, mask = layers.mask;
    if (!item.isLight && !wanted.has(item)) return;
    restore.push(() => { layers.mask = mask; item.frustumCulled = frustumCulled; });
    layers.mask |= alone;
    item.frustumCulled = false;
  });
  camera.layers.mask = alone;
  renderer.setRenderTarget(target);
  try { renderer.render(scene, camera); } finally {
    renderer.setRenderTarget(null);
    camera.layers.mask = eyes;
    for (const back of restore) back();
    // Shadows that are drawn only once have to be drawn again, with everything in them.
    scene.traverse(item => { if (item.shadow?.autoUpdate === false) item.shadow.needsUpdate = true; });
  }
}

/**
 * Sends what is visible in SCENE now to the card: pictures, then programs, which the card builds beside the film, then shapes. LIKE is a small target
 * of the same kind as the one that the scene will be drawn into. BEEN remembers what is there already. MOMENT puts the scene back to its moment.
 */
export async function build(renderer, scene, camera, like, rest, been = new Set(), moment = () => {}) {
  // With another number of lamps every material needs another program, so what has been built is remembered for each set of lamps.
  const all = seen(scene), light = lampsIn(scene), fresh = all.filter(item => !been.has(item)), programs = new Set();
  const wholeNew = thing => !been.has(thing) && been.add(thing);
  for (const item of fresh) for (const material of materialsOf(item)) for (const texture of texturesOf(material)) if (wholeNew(texture)) { renderer.initTexture(texture); await rest(); }
  for (const item of been.has(light) ? fresh : all) {
    // The same material can need another program on another kind of thing.
    const kind = [light, item.isInstancedMesh, item.isPoints, !!item.geometry?.attributes.color].join(), material = item.material;
    if (material && !Array.isArray(material) && !wholeNew(material.uuid + kind)) continue;
    renderer.setRenderTarget(like);
    const built = renderer.compile(item, camera, scene);
    renderer.setRenderTarget(null);
    for (const one of built) for (const program of renderer.properties.get(one).programs?.values() ?? []) if (wholeNew(program)) programs.add(program);
    await rest();
  }
  been.add(light);
  // Asking a finished program for the places of its inputs takes a while too, so that is done one by one.
  while (programs.size) {
    for (const program of programs) {
      // A material can be released during a yield. Three clears the handle on
      // destruction, but isReady() still closes over the deleted WebGLProgram.
      if (!program.program) { programs.delete(program); continue; }
      if (!program.isReady()) continue;
      programs.delete(program);
      program.getUniforms();
      program.getAttributes();
      await rest();
    }
    if (programs.size) await new Promise(done => setTimeout(done, 12));
  }
  // Only when the film has drawn in between can the scene have moved on.
  let moved = true;
  for (let i = 0; i < fresh.length;) {
    const some = []; let bytes = 0;
    while (i < fresh.length && some.length < 6 && (!some.length || bytes + bytesOf(fresh[i].geometry) < portion)) { bytes += bytesOf(fresh[i].geometry); been.add(fresh[i]); some.push(fresh[i++]); }
    if (moved) moment();
    drawAlone(renderer, scene, camera, some, like);
    moved = await rest();
  }
}

// What of a set is on the card already, for the fineness in which it was sent.
const sent = new WeakMap();

/** FRAMES are moments in which the set will be seen. */
export async function warm(renderer, set, frames, like, rest) {
  if (sent.get(set)?.fineness !== film.fineness) sent.set(set, { fineness:film.fineness, been:new Set() });
  const { been } = sent.get(set);
  for (const frame of frames) {
    const moment = () => set.update(frame);
    moment();
    await rest();
    await build(renderer, set.scene, set.camera, like, rest, been, moment);
    // Once as a whole at the beginning of a shot: glass and water that show what is behind them need more than their parts.
    const whole = 'whole ' + frame.name;
    if (been.has(whole)) continue;
    been.add(whole);
    moment();
    renderer.setRenderTarget(like);
    renderer.render(set.scene, set.camera);
    renderer.setRenderTarget(null);
    await rest();
  }
}

/** Frees what SET alone has on the card. What OTHERS use stays. */
export function strike(set, others) {
  const kept = new Set();
  const things = (scene, take) => scene.traverse(item => {
    if (item.geometry) take(item.geometry);
    for (const material of materialsOf(item)) { take(material); texturesOf(material).forEach(take); }
    if (item.shadow) take(item.shadow);
  });
  for (const { scene } of others) things(scene, thing => kept.add(thing));
  set.dispose?.();
  things(set.scene, thing => { if (!kept.has(thing)) thing.dispose?.(); });
}
