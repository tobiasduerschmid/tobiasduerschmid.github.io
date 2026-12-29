// Unpacks the models of the Stargazer and of her pods, assets/models/ship.bin and ship-pod.bin. These files are squeezed: every number is
// stored as its difference from the one before it, column by column, and of larger numbers all low bytes come before all high ones.
// tools/models/ship_squeeze.py writes them.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { masterModel, sculptFor } from './assets.mjs';

const breath = () => new Promise(resolve => setTimeout(resolve));

/** A reader that goes through DATA. ROOM is how many numbers a corner takes on the card, which likes multiples of four bytes. */
function reader(data) {
  let at = 0;
  return {
    bytes(count, columns, room, Kind) {
      const out = new Kind(count*room);
      for (let c = 0; c < columns; c++) for (let i = 0, v = 0; i < count; i++) out[i*room+c] = v = v+data[at++] & 255;
      return out;
    },
    words(count, columns, room, Kind) {
      const out = new Kind(count*room), high = count*columns;
      for (let c = 0; c < columns; c++) for (let i = 0, v = 0; i < count; i++, at++) out[i*room+c] = v = v+data[at]+(data[at+high]<<8) & 65535;
      at += high;
      return out;
    },
    /** An index is stored as its distance from the next corner that nobody has used yet. */
    indices(count, corners) {
      const out = new (corners > 65535 ? Uint32Array : Uint16Array)(count);
      for (let i = 0, fresh = 0; i < count; i++, at++) {
        const back = data[at]+(data[at+count]<<8);
        out[i] = fresh-back;
        if (!back) fresh++;
      }
      at += count;
      return out;
    },
  };
}

/** { about, parts }: what the maker of NAME has written down, and for each of about.meshes its geometry. MARKS names what else each corner knows. */
export async function squeezedModel(name, marks = []) {
  const master = await masterModel(name);
  if (master) return { about:master.about, parts:master.about.meshes.map((_,i) => master[i]) };
  const sculpt = sculptFor(name);
  const get = async file => { const answer = await fetch((fileRoot + 'models/')+file); if (!answer.ok) throw Error(file+' answered '+answer.status); return answer; };
  const [about, file] = await Promise.all([get(name+'.json').then(r => r.json()),get(name+'.bin')]);
  const read = reader(new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())), parts = [];
  for (const { corners, indices } of about.meshes) {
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
  return { about, parts:await sculpt(parts) };
}
