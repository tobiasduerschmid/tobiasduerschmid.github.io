// Models and surfaces that were made in Blender: tools/models/<name>.py builds them, tools/models/pack.py writes them.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { rests } from './light-prepare.mjs';

const arrays = { float32:Float32Array, int16:Int16Array, uint16:Uint16Array, uint32:Uint32Array, int8:Int8Array, uint8:Uint8Array };
const loaded = new Map();
const once = (key, load) => {
  if (!loaded.has(key)) loaded.set(key, load().catch(error => { loaded.delete(key); throw error; }));
  return loaded.get(key);
};
const later = seconds => new Promise(done => setTimeout(done, seconds*1000));
/** Asks again when a connection breaks off, as it does on trains and in full lecture halls. */
const asked = (url, more = 3) => fetch(url).catch(error => { if (!more) throw error; return later(.4*(4 - more)).then(() => asked(url, more - 1)); });
export const answer = async url => {
  const response = await asked(url);
  if (!response.ok) throw Error(url + ' answered ' + response.status);
  return response;
};

function geometry({ attributes, index }, bytes) {
  const shape = new T.BufferGeometry();
  const read = ({ type, offset, count, size = 1 }) => new arrays[type](bytes, offset, count*size);
  for (const [name, part] of Object.entries(attributes)) {
    // Four bytes to a corner keep the card fast. Only the first three of a normal count.
    const values = read(part), whole = part.type !== 'float32', size = name === 'normal' ? 3 : part.size;
    shape.setAttribute(name, size === part.size
      ? new T.BufferAttribute(values, size, whole)
      : new T.InterleavedBufferAttribute(new T.InterleavedBuffer(values, part.size), size, 0, whole));
  }
  shape.setIndex(new T.BufferAttribute(read(index), 1));
  shape.computeBoundingBox();
  shape.computeBoundingSphere();
  return shape;
}

/** All meshes of assets/models/NAME by their names, and as "about" whatever else its maker has written down. In metres, y up. */
export function model(name) {
  return once('model ' + name, async () => {
    const [about, bytes] = await Promise.all([
      answer((fileRoot + 'models/') + name + '.json').then(r => r.json()),
      answer((fileRoot + 'models/') + name + '.bin').then(r => r.arrayBuffer()),
    ]);
    // One shape after the other, with room for a picture of the film between them.
    const shapes = { about }, rest = rests();
    for (const mesh of about.meshes) { shapes[mesh.name] = geometry(mesh, bytes); await rest(); }
    return shapes;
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
