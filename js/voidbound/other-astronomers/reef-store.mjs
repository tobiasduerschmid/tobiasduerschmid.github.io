// Reads what tools/models/reef_store.py has written: small files that become ordinary shapes here.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { fetchAsset } from './model-stream.mjs';
import { masterModel, sculptFor } from './assets.mjs';

const kinds = { uint8:Uint8Array, int8:Int8Array, uint16:Uint16Array, int16:Int16Array, uint32:Uint32Array };
const opened = new Map();

/** The named rows of numbers in a file, and "about", whatever else its maker has written down. REST lets the film draw a picture between two rows. */
export function unpacked(name, rest = async () => {}) {
  if (!opened.has(name)) opened.set(name, (async () => {
    const answer = await fetchAsset((fileRoot + 'models/') + name + '.bin');
    if (!answer.ok) throw Error(name + ' answered ' + answer.status);
    const data = new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), long = new DataView(data.buffer).getUint32(0, true);
    const { about, parts } = JSON.parse(new TextDecoder().decode(data.subarray(4, 4+long))), rows = {};
    let at = 4+long;
    for (const { name:part, type, count, steps } of parts) {
      const values = new kinds[type](count), wide = values.BYTES_PER_ELEMENT;
      if (wide === 1) values.set(new kinds[type](data.buffer, at, count));
      else for (let k = 0; k < wide; k++) for (let i = 0, from = at+k*count; i < count; i++) values[i] |= data[from+i] << 8*k;
      if (steps) for (let i = steps; i < count; i++) values[i] += values[i-steps];
      rows[part] = values;
      at += count*wide;
      await rest();
    }
    return { about, rows };
  })().catch(error => { opened.delete(name); throw error; }));
  return opened.get(name);
}

/** All shapes of a file by their names. REST lets the film draw a picture between two of them. */
export async function shapes(name, rest = async () => {}) {
  const master = masterModel(name);
  if (master) return master;
  const sculpt = sculptFor(name);
  const { about, rows } = await unpacked(name, rest), made = { about };
  for (const { name:title, low, size } of about.meshes) {
    const place = rows[title+' position'], fold = rows[title+' normal'], many = place.length/3, points = new Float32Array(many*3), normals = new Int8Array(many*4);
    for (let i = 0; i < many; i++) {
      if (i % 20000 === 19999) await rest();
      for (let k = 0; k < 3; k++) points[i*3+k] = low[k]+place[i*3+k]/65535*size;
      let x = fold[i*2]/127, y = fold[i*2+1]/127;
      const z = 1-Math.abs(x)-Math.abs(y);
      if (z < 0) [x, y] = [(1-Math.abs(y))*(x < 0 ? -1 : 1), (1-Math.abs(x))*(y < 0 ? -1 : 1)];
      const long = 127/Math.hypot(x, y, z);
      normals[i*4] = x*long; normals[i*4+1] = y*long; normals[i*4+2] = z*long;
    }
    const back = rows[title+' index'], index = new (many < 65536 ? Uint16Array : Uint32Array)(back.length);
    for (let i = 0, high = 0; i < back.length; i++) { index[i] = high-back[i]; if (!back[i]) high++; }
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.BufferAttribute(points, 3));
    shape.setAttribute('normal', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(normals, 4), 3, 0, true));
    for (const layer of about.layers) shape.setAttribute(layer, new T.BufferAttribute(rows[title+' '+layer], 4, true));
    shape.setIndex(new T.BufferAttribute(index, 1));
    shape.computeBoundingBox();
    shape.computeBoundingSphere();
    made[title] = shape;
    await rest();
  }
  return sculpt(made,rest);
}
