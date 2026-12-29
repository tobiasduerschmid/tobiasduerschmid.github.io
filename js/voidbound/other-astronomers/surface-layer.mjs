// A recording mesh starts with the vertices of the streamed control mesh.
// Reconstruct the sculpt there using a sparse displacement word per changed
// vertex. Topology, rig, UVs and all material seams stay with the control.
// scripts/voidbound-other-astronomers/web_surface.py is the writer.
const bitCount = Uint8Array.from({ length:256 },(_,i) => {
  let n = 0;
  while (i) { n++; i &= i-1; }
  return n;
});

function channel(data,count,{ offset,bytes,scale }) {
  const length = Math.ceil(count/8);
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(bytes) ||
      offset < 4 || bytes < length || offset+bytes > data.byteLength ||
      !(scale>0 && Number.isFinite(scale))) throw Error('Invalid sculpt channel');
  const mask = new Uint8Array(data.buffer,offset,length);
  let active = 0;
  for (const bits of mask) active += bitCount[bits];
  if (length+active*2!==bytes || (count%8 && mask[length-1] >> (count%8))) throw Error('Truncated sculpt channel');
  return { mask, start:offset+length, scale };
}

function layers(shapes,data) {
  const length = data.getUint32(0,true);
  const header = new TextDecoder().decode(new Uint8Array(data.buffer,4,length));
  const { version, meshes } = JSON.parse(header);
  if (version!==1) throw Error('Unknown sculpt format');
  const changes = [];
  for (const mesh of meshes) {
    const shape = shapes[mesh.name];
    for (const key of ['position','normal']) {
      if (!mesh[key]) continue;
      const attr = shape?.attributes?.[key];
      if (!attr || attr.count!==mesh.count) throw Error('Control mesh and sculpt do not match');
      changes.push({ shape, attr, normal:key==='normal', ...channel(data,attr.count,mesh[key]) });
    }
  }
  return changes;
}

/** Validate the entire layer before touching a vertex. Each word holds
 * three signed five-bit numbers, low bits first. Never modify the index. */
export async function applySculpt(shapes,buffer,rest) {
  const data = new DataView(buffer);
  const changes = layers(shapes,data);
  for (const { shape,attr,normal,mask,start,scale } of changes) {
    let cursor = start;
    for (let byte=0; byte<mask.length; byte++) {
      if (byte%512===0) await rest();
      let bits = mask[byte];
      while (bits) {
        const bit = 31-Math.clz32(bits & -bits);
        const i = byte*8+bit, word = data.getUint16(cursor,true);
        bits &= bits-1;
        cursor+=2;
        let x = Math.fround(attr.getX(i)), y = Math.fround(attr.getY(i)), z = Math.fround(attr.getZ(i));
        const factor = normal ? 1/(Math.sqrt(x*x+y*y+z*z) || 1) : 1;
        x = x*factor+(word<<27>>27)*scale;
        y = y*factor+(word<<22>>27)*scale;
        z = z*factor+(word<<17>>27)*scale;
        const size = normal ? 1/(Math.sqrt(x*x+y*y+z*z) || 1) : 1;
        attr.setXYZ(i,x*size,y*size,z*size);
      }
    }
    if (!normal) {
      // Conservative expansion avoids a second scan and keeps culling safe.
      if (shape.boundingSphere) shape.boundingSphere.radius+=28*scale;
      shape.boundingBox?.expandByScalar(16*scale);
    }
  }
  return shapes;
}
