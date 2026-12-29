// Regenerate the bridge meshes and hangar from the fourth film's ship and sculpt:
// node scripts/voidbound-other-astronomers/flight-bridge.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptSimplifier } from '../../js/vendor/three/0.185.1/meshopt_simplifier.module.js';
import { decodeCompactModel, bridgeGrid } from '../../js/voidbound/wanderer-compact.mjs';
import { bridgeQuads, hallQuads } from '../../js/voidbound/wanderer-bridge.mjs';
import { applySculpt } from '../../js/voidbound/other-astronomers/surface-layer.mjs';
import { shipColumns } from '../../js/voidbound/ship-columns.mjs';
import { iron, lamp, amber, cavity } from '../../js/voidbound/other-astronomers/flight/wanderer-mesh.mjs';

const models = new URL('../../assets/voidbound/other-astronomers/models/',import.meta.url);
const read = file => readFileSync(new URL(file,models));
const { version, forward, across, panes, firstTone } = bridgeGrid;

// The optional fine sculpt uses the same signed, normalized attributes
// as the original ship. Read them without a scene graph in the worker.
function attribute(data, stride, scale) {
  return {
    count:data.length/stride,
    getX:i => data[i*stride]/scale,
    getY:i => data[i*stride+1]/scale,
    getZ:i => data[i*stride+2]/scale,
    setXYZ(i,x,y,z) {
      data[i*stride] = Math.round(x*scale);
      data[i*stride+1] = Math.round(y*scale);
      data[i*stride+2] = Math.round(z*scale);
    },
  };
}

async function sculptedShip() {
  const { meshes } = JSON.parse(read('ship.json'));
  const columns = shipColumns(gunzipSync(read('ship.bin')));
  const parts = meshes.map(mesh => {
    const { corners, indices } = mesh;
    return {
      ...mesh,
      position:columns.words(corners,3,3,Int16Array),
      normal:columns.bytes(corners,3,4,Int8Array),
      uv:columns.words(corners,2,2,Uint16Array),
      marks:columns.bytes(corners,4,4,Uint8Array),
      lamps:columns.bytes(corners,4,4,Uint8Array),
      order:columns.indices(indices,corners),
    };
  });
  const shapes = parts.map(({ position, normal }) => ({
    attributes:{ position:attribute(position,3,32767), normal:attribute(normal,4,127) },
  }));
  const sculpt = gunzipSync(read('surface/ship.bin'));
  await applySculpt(shapes,sculpt.buffer.slice(sculpt.byteOffset,sculpt.byteOffset+sculpt.byteLength),()=>{});
  return quads => Object.entries(quads).map(([index,[from,to]]) => {
    const batch = parts[index];
    return { ...batch, order:batch.order.subarray(6*from,6*to) };
  });
}

// Write the inverse of shipColumns. Keep the original quantization,
// normals, baked illumination and UVs, even on the smallest fittings.
function packedSections(parts) {
  const meshes = [], body = [];
  for (const { surface, reach, middle, half, position, normal, uv, marks, lamps, order } of parts) {
    const index = new Map(), source = [], distance = [];
    for (const v of order) {
      const seen = index.get(v);
      distance.push(seen===undefined ? 0 : index.size-seen);
      if (seen===undefined) {
        index.set(v,index.size);
        source.push(v);
      }
    }
    meshes.push({ surface, reach, middle, half, corners:index.size, indices:order.length });
    function planes(values) {
      body.push(Buffer.from(values),Buffer.from(values.map(v => v>>8)));
    }
    function differences(values,stride,count=stride) {
      const output = [];
      for (let c=0; c<count; c++) {
        let last = 0;
        for (const v of source) {
          const value = values[v*stride+c];
          output.push(value-last);
          last = value;
        }
      }
      if (values.BYTES_PER_ELEMENT===2) planes(output);
      else body.push(Buffer.from(output));
    }
    differences(position,3);
    differences(normal,4,3);
    differences(uv,2);
    differences(marks,4);
    differences(lamps,4);
    planes(distance);
  }
  return gzipSync(Buffer.concat([Buffer.from(JSON.stringify(meshes)+'\n'),...body]),{level:9});
}

function reduce(part,position) {
  const { order, normal, surface, marks } = part;
  if (surface==='glass') return order;
  if (surface==='lamp') {
    // Keep the luminous face of each lamp, including the strips around
    // the bridge. Its bevel and the sides of its box disappear at this scale.
    const bright = i => [38,64,178].includes(marks[4*i+1]);
    const fronts = [];
    for (let i=0; i<order.length; i+=3) {
      const a = order[i], b = order[i+1], c = order[i+2];
      if (bright(a) && bright(b) && bright(c)) fronts.push(a,b,c);
    }
    return fronts;
  }
  const normals = Float32Array.from(position,(_,i) => normal[4*Math.floor(i/3)+i%3]/127);
  // Keep the three slim masts at their exact heights and centres.
  const pins = Uint8Array.from({ length:position.length/3 },(_,i) => position[3*i+1]>170);
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(order),
    position,3,normals,3,[.14,.14,.14],pins,3*Math.floor(order.length/60),.62,
    ['ErrorAbsolute','Permissive','Prune']);
  return kept;
}

function finish({ surface, marks },i) {
  const tone = marks[4*i];
  switch (surface) {
    case 'works': return marks[4*i+2]>=128 ? cavity : iron;
    case 'lamp': return tone>128 ? amber : lamp;
    case 'plates': return firstTone+Math.round(tone*(255-firstTone)/255);
    default: throw Error('Unexpected surface '+surface);
  }
}

// Reindex after removing the sculpt's normal, lighting and material
// seams. A separate glass index keeps the pane boundaries intact.
function mesh() {
  const points = [], indices = [], paint = [], seen = new Map();
  function add(part,position) {
    const glass = part.surface==='glass', kept = reduce(part,position);
    for (let i=0; i<kept.length; i++) {
      const v = kept[i];
      const point = [
        Math.round((position[3*v]+128)*forward),
        Math.round((position[3*v+1]+256)*across),
        Math.round((position[3*v+2]+256)*across),
      ];
      if (glass) {
        // One cabin occupies 1.6 metres in the fourth film.
        const scale = part.reach*panes/65535;
        point.push(Math.round(part.uv[2*v]*scale/1.6),Math.round(part.uv[2*v+1]*scale));
      }
      const key = point.join(',');
      if (!seen.has(key)) {
        seen.set(key,seen.size);
        points.push(...point);
      }
      indices.push(seen.get(key));
      if (!glass && i%3===0) paint.push(finish(part,v));
    }
  }
  return { add, points, indices, paint, count:() => seen.size };
}

function words(values) {
  const bytes = Buffer.alloc(values.length*2);
  values.forEach((v,i) => bytes.writeUInt16LE(v,i*2));
  return bytes;
}

await MeshoptSimplifier.ready;
const select = await sculptedShip();
const parts = select(bridgeQuads);
const full = packedSections(parts);
const metal = mesh(), glass = mesh();
for (const part of parts) {
  if (part.small || !part.order.length) continue;
  const position = Float32Array.from(part.position,(x,i) => part.middle[i%3]+part.half*x/32767);
  (part.surface==='glass' ? glass : metal).add(part,position);
}
const data = Buffer.concat([
  words([version,metal.count(),glass.count(),metal.indices.length/3,glass.indices.length/3]),
  words(metal.points),words(glass.points),words(metal.indices),words(glass.indices),Buffer.from(metal.paint),
]);
const triangles = decodeCompactModel(data).opaque/3;
console.log('Full bridge '+full.length+' bytes, small bridge '+data.length+' bytes, '+triangles+' triangles including hull');
if (triangles>=78000) throw Error(triangles+' triangles exceed the flight budget');
writeFileSync(new URL('ship-bridge.bin',models),full);
writeFileSync(new URL('ship-bridge-small.bin',models),data);
const hall = packedSections(select(hallQuads));
console.log('Hangar '+hall.length+' bytes');
writeFileSync(new URL('ship-hall.bin',models),hall);
