import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bridgeQuads, hallQuads } from '../wanderer-bridge.mjs';
import { hallInset } from '../wanderer-fit.mjs';
import { prepareModel } from '../model-ahead.mjs';
import { exterior } from './ship-bytes.mjs';
import { shipFittings } from './ship-file.mjs';
import { masterModel } from './assets.mjs';
import { rests } from './light-prepare.mjs';

// The recording sculpt splits each triangle four ways. Its builder also
// removes collapsed faces in the chamber walls and wheelhouse. Their
// following borders still start at the same control vertex in both meshes.
const nextCorner = { 2:27758, 3:25323 };

function installedPart(shape,batch,[begin,end]) {
  const from = shape.index.array, stride = 24;
  const ids = new Uint32Array(shape.attributes.position.count), indices = [];
  let count = 0;
  const stop = nextCorner[batch] ? from.indexOf(nextCorner[batch])
    : Math.min(from.length,end*stride);
  if (stop <= begin*stride || stop%3) throw Error('Mismatched Stargazer model');
  for (let i=begin*stride; i<stop; i++) {
    const id = from[i];
    if (!ids[id]) ids[id] = ++count;
    indices.push(ids[id]-1);
  }
  const installed = new T.BufferGeometry();
  installed.setIndex(indices);
  installed.userData = { ...shape.userData };
  for (const [name,attr] of Object.entries(shape.attributes)) {
    const width = attr.itemSize, stride = attr.data?.stride ?? width, offset = attr.offset ?? 0;
    const values = new attr.array.constructor(count*width);
    for (let i=0; i<ids.length; i++) if (ids[i]) {
      const to = (ids[i]-1)*width;
      for (let k=0; k<width; k++) values[to+k] = attr.array[i*stride+offset+k];
    }
    installed.setAttribute(name,new T.BufferAttribute(values,width,attr.normalized));
  }
  installed.computeBoundingSphere();
  return installed;
}

// The lighter edition has the same cut and silhouette as the Blender
// exterior. Build the original flight hull locally and fit only the door.
async function compactHull() {
  const [points,door] = await Promise.all([
    prepareModel('boarding',new AbortController().signal), exterior('ship-berth'),
  ]);
  const base = points ?? (await import('./boarding-hull.mjs')).flightHull();
  const hull = new Float32Array(base.length+door.length);
  hull.set(base);
  hull.set(door,base.length);
  return hull;
}

async function skin(fine) {
  const points = await (fine ? exterior('ship-exterior').catch(compactHull) : compactHull());
  const interleaved = new T.InterleavedBuffer(points,6), shape = new T.BufferGeometry();
  shape.setAttribute('position',new T.InterleavedBufferAttribute(interleaved,3,0));
  shape.setAttribute('marks',new T.InterleavedBufferAttribute(interleaved,1,3));
  shape.setAttribute('uv',new T.InterleavedBufferAttribute(interleaved,2,4));
  shape.computeBoundingSphere();
  return shape;
}

// Windows and lights share material batches on the original sculpt. Cut
// them by section before setting the whole gallery back behind the door.
function place(part,ranges) {
  if (ranges !== hallQuads) return part;
  const [x,y,z] = part.middle;
  return { ...part,middle:[x,y,z-hallInset] };
}

async function fittings() {
  const archive = await masterModel('ship');
  if (!archive) {
    const { about,bridge,hall } = await shipFittings();
    const pieces = (shapes,ranges) => Object.keys(ranges).map((key,i) =>
      ({ part:place(about.meshes[key],ranges),geometry:shapes[i] }));
    return { about,sections:[...pieces(bridge,bridgeQuads),...pieces(hall,hallQuads)] };
  }
  const { about } = archive;
  const sections = [], rest = rests();
  for (const ranges of [bridgeQuads,hallQuads]) {
    for (const [key,range] of Object.entries(ranges)) {
      const part = place(about.meshes[key],ranges);
      const geometry = installedPart(archive[key],key,range);
      sections.push({ part,geometry });
      await rest();
    }
  }
  return { about, sections };
}

async function prepare(fine) {
  const [hull,parts] = await Promise.all([skin(fine),fittings()]);
  return { ...parts,skin:hull };
}

// Both the shuttle approach and the later construction scene use this
// rigid model. Retain the smaller selection so neither reloads the sculpt.
const models = new Map();
export function fittedShip(level = 2) {
  const fine = level === 2 && !globalThis.navigator?.connection?.saveData;
  if (!models.has(fine)) {
    models.set(fine,prepare(fine).catch(error => { models.delete(fine); throw error; }));
  }
  return models.get(fine);
}
