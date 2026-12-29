import { shipColumns, shipSection } from '../ship-columns.mjs';
import { modelFile, unpack } from './ship-bytes.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { masterModel, sculptFor } from './assets.mjs';

const breath = () => new Promise(resolve => setTimeout(resolve));

// The bridge and hall already include their surface sculpt. Only the
// offline recording asks for the full set of subdivided control meshes.
export async function shipFittings() {
  const section = async name => {
    const { meshes,read } = shipSection(await unpack(name));
    return readParts(read,meshes,['marks','lamps']);
  };
  const [about,bridge,hall] = await Promise.all([
    modelFile('ship.json').then(r => r.json()),section('ship-bridge'),section('ship-hall'),
  ]);
  return { about,bridge,hall };
}

/** { about, parts }: what the maker of NAME has written down, and for each of about.meshes its geometry. MARKS names what else each corner knows. */
export async function squeezedModel(name, marks = []) {
  const master = await masterModel(name);
  if (master) return { about:master.about, parts:master.about.meshes.map((_,i) => master[i]) };
  const sculpt = sculptFor(name);
  const [about, bytes] = await Promise.all([modelFile(name+'.json').then(r => r.json()),unpack(name)]);
  const parts = await readParts(shipColumns(bytes),about.meshes,marks);
  return { about, parts:await sculpt(parts) };
}

async function readParts(read,meshes,marks) {
  const parts = [];
  for (const { corners, indices } of meshes) {
    const part = new T.BufferGeometry(), add = (name, values, size) => part.setAttribute(name,new T.BufferAttribute(values,size,true));
    add('position',read.words(corners,3,4,Int16Array),4);
    add('normal',read.bytes(corners,3,4,Int8Array),4);
    add('uv',read.words(corners,2,2,Uint16Array),2);
    for (const mark of marks) add(mark,read.bytes(corners,4,4,Uint8Array),4);
    part.setIndex(new T.BufferAttribute(read.indices(indices,corners),1));
    part.computeBoundingSphere();
    parts.push(part);
    await breath();
  }
  return parts;
}
