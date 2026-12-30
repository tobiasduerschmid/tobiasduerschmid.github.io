// Models and surfaces that were made in Blender: tools/models/<name>.py builds them, tools/models/pack.py writes them.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { rests } from './light-prepare.mjs';
import { fetchAsset } from './model-stream.mjs';
import { film } from './light-fineness.mjs';
import { applySculpt } from './surface-layer.mjs';

const arrays = { float32:Float32Array, int16:Int16Array, uint16:Uint16Array, uint32:Uint32Array, int8:Int8Array, uint8:Uint8Array };
const loaded = new Map();
const once = (key, load) => {
  if (!loaded.has(key)) loaded.set(key, load().catch(error => { loaded.delete(key); throw error; }));
  return loaded.get(key);
};
const later = seconds => new Promise(done => setTimeout(done, seconds*1000));
/** Asks again when a connection breaks off, as it does on trains and in full lecture halls. */
const asked = (url, more = 3) => fetchAsset(url).catch(error => { if (!more) throw error; return later(.4*(4 - more)).then(() => asked(url, more - 1)); });
export const answer = async url => {
  const response = await asked(url);
  if (!response.ok) throw Error(url + ' answered ' + response.status);
  return response;
};

function geometry({ name, attributes, index, grades }, bytes) {
  const shape = new T.BufferGeometry();
  shape.name = name;
  if (archive) shape.userData.master = true;
  if (grades) shape.userData.grades = grades;
  const read = ({ type, offset, count, size = 1 }) => new arrays[type](bytes, offset, count*size);
  for (const [name, part] of Object.entries(attributes)) {
    // Four bytes to a corner keep the card fast. Only the first three of a normal count.
    const values = read(part), whole = part.normalized ?? part.type !== 'float32', size = name === 'normal' ? 3 : part.size;
    shape.setAttribute(name, size === part.size
      ? new T.BufferAttribute(values, size, whole)
      : new T.InterleavedBufferAttribute(new T.InterleavedBuffer(values, part.size), size, 0, whole));
  }
  shape.setIndex(new T.BufferAttribute(read(index), 1));
  shape.computeBoundingBox();
  shape.computeBoundingSphere();
  return shape;
}

// Only the isolated recorder supplies an archive, before any set is built.
// The game loads compact control meshes and never requests the recording files.
let archive;
export function mountModels(folder) { archive = folder; }
export const masterPicture = name => archive && archive+'photos/'+name+'.jpg';
/** Normal, roughness and wear channels are measurements. Read them without
 * an image decoder multiplying the first three channels by the fourth. */
export async function masterTexture(name) {
  if (!archive) return null;
  return once(archive+'texture '+name,async () => {
    const bytes = await (await answer(archive+'textures/'+name+'.rgba')).arrayBuffer();
    const side = Math.sqrt(bytes.byteLength/4);
    if (!Number.isInteger(side) || side < 1 || (side & (side-1))) throw Error('Invalid texture size for '+name);
    const map = new T.DataTexture(new Uint8Array(bytes),side,side);
    map.name = name;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 16;
    map.needsUpdate = true;
    return map;
  });
}
export const masterModel = name => archive && readModel(archive+name);
export const model = name => masterModel(name) ?? readModel((fileRoot + 'models/') + name,name);
/** A model that the recorder draws from the same file as the film. Its fine relief is in the mesh already, so no sculpt is asked for. */
export const webModel = name => readModel((fileRoot + 'models/') + name);

/** Request only the compact sculpt for a player able to use it. Decompression
 * overlaps the control mesh fetch. The mesh remains playable on its own if
 * the optional detail file is missing, stale or too slow to arrive. */
export function sculptFor(name) {
  if (!film.sculpt || archive || !name || name==='glass-world' || !globalThis.DecompressionStream)
    return shapes => shapes;
  const url = (fileRoot + 'models/surface/') + name + '.bin';
  const wait = film.sculptWait;
  const request = new AbortController(), cancel = () => request.abort();
  // Also bound an orphaned transfer if the control mesh itself fails.
  const expiry = setTimeout(cancel,Math.max(5000,wait));
  const loaded = fetch(url,{ priority:'low', signal:request.signal })
    .then(response => response.ok && new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    .catch(() => null)
    .finally(() => clearTimeout(expiry));
  return async (shapes,rest=rests()) => {
    const deadline = setTimeout(cancel,wait);
    const layer = await loaded;
    clearTimeout(deadline);
    if (!layer) return shapes;
    try {
      return await applySculpt(shapes,layer,rest);
    } catch (error) {
      console.warn('Skipping sculpt on '+name,error);
      return shapes;
    }
  };
}

/** Named meshes and their original rig, placements and material data. */
function readModel(path,name) {
  return once('model ' + path, async () => {
    const sculpt = sculptFor(name);
    const [about, bytes] = await Promise.all([
      answer(path + '.json').then(r => r.json()),
      answer(path + '.bin').then(r => r.arrayBuffer()),
    ]);
    // One shape after the other, with room for a picture of the film between them.
    const shapes = { about:about.source ?? about }, rest = rests();
    for (const mesh of about.meshes) { shapes[mesh.name] = geometry(mesh, bytes); await rest(); }
    return sculpt(shapes,rest);
  });
}

/** A picture from any place of the film as a texture. It is decoded beside the film and turned over at the same time, because a finished bitmap cannot be turned. */
export async function bitmap(url, { color = false, flip = true } = {}) {
  const bytes = await answer(url).then(r => r.blob());
  const map = new T.Texture(await createImageBitmap(bytes, { imageOrientation:flip ? 'flipY' : 'none', colorSpaceConversion:'none', premultiplyAlpha:'none' }));
  map.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
  map.flipY = false;
  map.needsUpdate = true;
  return map;
}

/** A picture from assets/textures. COLOR says that it holds colours, not measurements. */
export function picture(name, { color = false, repeat = 1, flip = true } = {}) {
  return once(['picture', name, color, repeat, flip].join(' '), async () => {
    const map = await bitmap((fileRoot + 'textures/') + name + '.webp', { color, flip });
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(repeat, repeat);
    map.anisotropy = 8;
    return map;
  });
}
