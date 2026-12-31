// The builders of the film in a test, without a browser: createBuilder() of js/pair-builder.mjs with its real bodies, strokes, face and lamps, and the places of everything it draws.
//
//   import { builderOnPaper, bodyOf, lampsOf, nearest } from './builders-on-paper.mjs';
//   const { points, index } = bodyOf(one, shape)       every corner of the body where the shader puts it, half a wing span long 1, without eyes and ears
//   lampsOf(one, eyes)                                 every lamp that is drawn for one of EYES: { i, middle, across, along, cup, glow }: a round lens, and how many of its radii its dark ring and its light reach
//   ring(lamp, 1.75)                                   places on a circle round it, so many of its radii wide
//   nearest(body)(point)                               how far a point lies from that skin
import './sets/lounge/modules.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { onPaper } from './shader-on-paper.mjs';

// What the modules of the film ask a browser for. Pictures are not looked at here, so any will do.
const roots = ['../', '../../borrowed/clip-4/'].map(folder => new URL(folder, import.meta.url)), ask = globalThis.fetch;
globalThis.fetch = async (path, ...how) => {
  if (!String(path).startsWith('/')) return ask(path, ...how);
  const file = roots.map(root => new URL(String(path).slice(1), root)).find(existsSync);
  return file ? new Response(readFileSync(file)) : new Response(null, { status:404 });
};
globalThis.location ??= new URL('http://localhost/');
globalThis.createImageBitmap ??= async () => ({ width:1, height:1, close() {} });
// The garden loads the water atlas tile by tile. Geometry checks use its
// camera and lamps only. Pixel comparisons run in the real studio.
const pen = new Proxy({
  createRadialGradient: () => ({ addColorStop() {} }),
  getImageData: (x,y,w,h) => ({data:new Uint8ClampedArray(w*h*4)})
}, { get:(target, name) => target[name] ?? (() => undefined), set:() => true });
globalThis.OffscreenCanvas ??= class { constructor(width, height) { Object.assign(this, { width, height }); } getContext() { return pen; } };
globalThis.document ??= { createElement:() => new OffscreenCanvas(1, 1) };

const T = await import('/three/three.module.js');
const { createBuilder, finest, shape } = await import('/js/pair-builder.mjs');
const { swimming } = await import('/js/pair-stroke.mjs');
export { T, createBuilder, finest, shape };

/** The attributes of a mesh as functions of the corner, filled up as the graphics card does it. */
const rows = ({ attributes }) => Object.fromEntries(Object.entries(attributes).map(([name, attribute]) => [name, i => [0, 1, 2, 3].map(k => k < attribute.itemSize ? attribute.getComponent(i, k) : +(k === 3))]));
const programs = new Map();
function program(text, gives) {
  // The same vertex program can be inspected for different outputs.
  const key = JSON.stringify([text, gives]);
  if (!programs.has(key)) programs.set(key, onPaper(text, { gives }));
  return programs.get(key);
}
const still = { modelMatrix:{ value:new T.Matrix4() }, viewMatrix:{ value:new T.Matrix4() }, projectionMatrix:{ value:new T.Matrix4() } };

/** Sample the actual posed eyes, eyelids and fin roots in the same coordinate system. */
export function faceOf(one, geometry) {
  const run = program(swimming + `
    varying vec3 place, facing;
    void main() { pose(position, normal, place, facing); }
  `, { place:3, facing:3, faceMark:4, irisAcross:3, irisUp:3 });
  return run({ ...still, ...one.skin.moving }, rows(geometry), geometry.attributes.position.count);
}

/** VERTEX: for bodies whose shader has been changed, as by js/film-free-wing.mjs. */
export function bodyOf(one, geometry, vertex = swimming) {
  // The CPU shader reader understands numeric conditionals. Match the
  // wrist lock of this skin before sampling a grip in world space.
  if (one.mesh.material.defines?.BRACED_WRISTS)
    vertex = vertex.replaceAll('#ifdef BRACED_WRISTS', '#if 1');
  const { position, bones, held } = geometry.attributes, count = position.count, run = program(vertex + '\nvarying vec3 place, facing;\nvoid main() { pose(position, normal, place, facing); }', { place:3 });
  const points = run({ ...still, ...one.skin.moving }, rows(geometry), count).place;
  // Eyeballs and ears are written into a share of the bones that the body never uses: partOf() in js/pair-face-form.mjs. What another bone holds is an arm.
  const skin = Array.from({ length:count }, (_, i) => held.getX(i) > .99 && bones.getX(i) < .002 && bones.getY(i) < .3), index = [];
  for (let t = 0; t < geometry.index.count; t += 3) { const corners = [0, 1, 2].map(k => geometry.index.getX(t + k)); if (corners.some(i => skin[i])) index.push(...corners); }
  return { points, index };
}

const near = 100;      // so large in the picture that every lamp is drawn as from close by
export function lampsOf(one, eyes) {
  const { geometry, material } = one.root.children.find(({ name }) => name === 'lamps'), many = geometry.attributes.position.count, corners = rows(geometry), found = new Map();
  const run = program(material.vertexShader, { gl_Position:4, inWing:1, spread:1 }), camera = new T.PerspectiveCamera(), projectionMatrix = { value:new T.Matrix4().makeScale(near, near, 1) };
  for (const eye of eyes) {
    camera.position.set(...eye); camera.up.set(0, .3, -1); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const { gl_Position:at, inWing, spread } = run({ ...still, ...material.uniforms, screen:{ value:1080 }, viewMatrix:{ value:camera.matrixWorldInverse }, projectionMatrix }, corners, many);
    for (let i = 0; i < many; i += 4) {
      if (found.has(i/4) || at[4*i] === 2 && at[4*i + 1] === 2) continue;
      const square = [0, 1, 2, 3].map(k => new T.Vector3(at[4*(i + k)]/near, at[4*(i + k) + 1]/near, at[4*(i + k) + 2])), before = square[0].clone().add(square[2]).multiplyScalar(.5).length();
      // The lamp is drawn eight thousandths before the skin. Take that back.
      const [a, b, c, d] = square.map(corner => corner.multiplyScalar((before + .008)/before).applyMatrix4(camera.matrixWorld)), half = .5/spread[i];
      found.set(i/4, { i:i/4, middle:a.clone().add(c).multiplyScalar(.5), across:b.clone().sub(a).multiplyScalar(half), along:d.clone().sub(a).multiplyScalar(half), cup:inWing[i] > .1 ? 1.75 : 1.06, glow:spread[i] });
    }
  }
  return [...found.values()];
}
/** Places on a circle round a lamp, so many of its radii wide. */
export const ring = ({ middle, across, along }, wide, many = 12) => Array.from({ length:many }, (_, k) => middle.clone().addScaledVector(across, wide*Math.cos(2*Math.PI*k/many)).addScaledVector(along, wide*Math.sin(2*Math.PI*k/many)));

const CELL = .03;
export function nearest({ points, index }) {
  const cells = new Map(), key = (x, y, z) => (x + 200)*160000 + (y + 200)*400 + z + 200, cell = x => Math.floor(x/CELL), corner = i => new T.Vector3().fromArray(points, 3*i), box = new T.Box3(), face = new T.Triangle(), on = new T.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    box.setFromPoints([0, 1, 2].map(k => corner(index[t + k])));
    for (let x = cell(box.min.x); x <= cell(box.max.x); x++) for (let y = cell(box.min.y); y <= cell(box.max.y); y++) for (let z = cell(box.min.z); z <= cell(box.max.z); z++) { const at = key(x, y, z); if (!cells.has(at)) cells.set(at, []); cells.get(at).push(t); }
  }
  /** Beyond the length of a cell it only says that nothing is near. */
  return point => {
    let least = CELL;
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const t of cells.get(key(cell(point.x) + x, cell(point.y) + y, cell(point.z) + z)) ?? []) {
      face.set(corner(index[t]), corner(index[t + 1]), corner(index[t + 2])).closestPointToPoint(point, on);
      least = Math.min(least, on.distanceTo(point));
    }
    return least;
  };
}
