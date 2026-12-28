// The ship and the observatory are made of rigid panels. Keep their authored
// surfaces for close-ups and derive a smaller index for constrained playback.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

// Position and normal can each be packed into three or four lanes. Read through
// Three so signed, normalized and interleaved input all have metre-space values.
function vectors(attr) {
  if (attr.itemSize === 3 && attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute)
    return attr.array.slice();
  const values = new Float32Array(3*attr.count);
  for (let i=0; i<attr.count; i++) {
    values[3*i] = attr.getX(i);
    values[3*i+1] = attr.getY(i);
    values[3*i+2] = attr.getZ(i);
  }
  return values;
}

function reduced(worker, source, fraction, tolerance) {
  const { position, normal } = source.attributes;
  const points = vectors(position), normals = vectors(normal);
  const index = source.index.array.slice(0,source.userData.grades?.[0]);
  return new Promise((resolve,reject) => {
    worker.onerror = event => { event.preventDefault(); reject(event); };
    worker.onmessageerror = reject;
    worker.onmessage = ({data}) => resolve(data);
    worker.postMessage({index,points,normals,fraction,tolerance},[index.buffer,points.buffer,normals.buffer]);
  });
}

const unchanged = () => {};

/** One reduction per unique geometry, including a second mesh used for its
 * reflection. No extra vertex buffers, network model variants or work on a
 * missed frame. Only the two index buffers differ. */
export async function lighterForms(meshes, format, fraction, tolerance) {
  if (format.capture || !globalThis.Worker || !globalThis.WebAssembly) return unchanged;
  const made = new Map(), changes = [];
  let worker;
  try {
    for (const mesh of meshes) {
      const full = mesh.geometry;
      if (!full.index || !full.attributes.normal || (full.userData.grades?.[0] ?? full.index.count) < 9000) continue;
      if (!made.has(full)) {
        worker ??= new Worker(new URL('./reduce-worker.mjs',import.meta.url),{ type:'module' });
        const index = await reduced(worker,full,fraction,tolerance);
        if (!index) break;
        const light = new T.BufferGeometry();
        for (const [name,attr] of Object.entries(full.attributes)) light.setAttribute(name,attr);
        light.setIndex(new T.BufferAttribute(index,1));
        light.boundingBox = full.boundingBox;
        light.boundingSphere = full.boundingSphere;
        made.set(full,light);
      }
      const light = made.get(full);
      mesh.userData.forms = [light, full];
      changes.push({mesh,light,full});
    }
  } catch {
    // A blocked worker or a failed import leaves every remaining part intact.
  } finally {
    worker?.terminate();
  }
  let small = false;
  return level => {
    if ((level === 0) === small) return;
    small = level === 0;
    for (const {mesh,light,full} of changes) mesh.geometry = small ? light : full;
  };
}
