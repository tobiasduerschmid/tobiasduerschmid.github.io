// Large bent surfaces, the wall of the trench and the ice of the pole, as tools/models/deep_grid.py stores them: a grid and what the bending changed.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { fetchAsset } from './model-stream.mjs';
import { masterModel, sculptFor } from './assets.mjs';

const answer = async url => {
  const response = await fetchAsset(url);
  if (!response.ok) throw Error(url + ' answered ' + response.status);
  return response;
};

/** Triangles that use every STEP-th row and column. */
function triangles(rows, columns, step) {
  const lines = count => [...Array.from({ length:Math.ceil((count - 1)/step) }, (_, i) => i*step), count - 1], down = lines(rows), across = lines(columns);
  const index = new Uint32Array(6*(down.length - 1)*(across.length - 1));
  let at = 0;
  for (let i = 0; i < down.length - 1; i++) for (let j = 0; j < across.length - 1; j++) {
    const a = down[i]*columns + across[j], b = down[i]*columns + across[j+1], c = down[i+1]*columns + across[j], d = down[i+1]*columns + across[j+1];
    index[at++] = a; index[at++] = b; index[at++] = c; index[at++] = b; index[at++] = d; index[at++] = c;
  }
  return new T.BufferAttribute(index, 1);
}

/** Gives { shape, about, coarse(yes) }: the surface, and a switch to a quarter of its triangles. REST lets the film go on in between. */
export async function ground(name, rest = async () => {}) {
  const master = await masterModel(name);
  if (master) return { shape:master.shape, about:master.about, coarse() {} };
  const sculpt = sculptFor(name);
  const [about, bytes] = await Promise.all([answer((fileRoot + 'models/') + name + '.json').then(r => r.json()), answer((fileRoot + 'models/') + name + '.bin').then(r => r.arrayBuffer())]);
  const { rows, columns, fields } = about, many = rows.places.length, wide = columns.places.length, count = many*wide, position = new Float32Array(3*count);
  const shifts = fields.map(({ axis, low, high }, i) => ({ axis, low, scale:(high - low)/65535, values:new Uint16Array(bytes, 2*count*i, count) }));
  for (let i = 0, k = 0; i < many; i++) {
    if (i % 64 === 0) await rest();
    for (let j = 0; j < wide; j++, k++) {
      position[3*k + rows.axis] += rows.places[i];
      position[3*k + columns.axis] += columns.places[j];
      for (const { axis, low, scale, values } of shifts) position[3*k + axis] += low + scale*values[k];
    }
  }
  const shape = new T.BufferGeometry(), begin = 2*count*fields.length;
  shape.setAttribute('position', new T.BufferAttribute(position, 3));
  shape.setAttribute('normal', new T.BufferAttribute(new Int8Array(bytes, begin, 3*count), 3, true));
  shape.setAttribute('surface', new T.BufferAttribute(new Uint8Array(bytes.slice(begin + 3*count)), 4, true));
  await rest();
  const fine = triangles(many, wide, 1);
  await rest();
  const rough = triangles(many, wide, 2);
  shape.setIndex(fine);
  await sculpt({ shape },rest);
  shape.computeBoundingSphere();
  return { shape, about, coarse(yes) { shape.setIndex(yes ? rough : fine); } };
}
