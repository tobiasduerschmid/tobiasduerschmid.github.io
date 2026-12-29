// Simplify rigid surfaces off the rendering thread. The returned triangles refer
// to original corners, including the maker's shading, UV seams and material marks.
import { MeshoptSimplifier } from '../../vendor/three/0.185.1/meshopt_simplifier.module.js';

self.onmessage = async ({ data:{ index, points, normals, fraction, tolerance } }) => {
  try {
    await MeshoptSimplifier.ready;
    const count = 3*Math.floor(index.length/3*fraction);
    const [kept] = MeshoptSimplifier.simplifyWithAttributes(index,points,3,normals,3,
      [.008,.008,.008],null,count,tolerance);
    self.postMessage(kept,[kept.buffer]);
  } catch {
    // WebAssembly may be disabled. The caller can still draw the authored mesh.
    self.postMessage(null);
  }
};
