// Culling repeated fixed objects individually keeps the GPU from transforming
// whole reefs or hundreds of metres of cable just to draw the nearest row.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** A fixed array of poses in world coordinates. Its order also defines the
 * active prefix when the dive passes a wheel. Keep the original poses apart
 * from the compact draw buffer so a seek works in either direction. */
export function fixedInstances(mesh) {
  const poses = mesh.instanceMatrix.array.slice();
  const bounds = new T.Box3(), matrix = new T.Matrix4();
  for (const form of mesh.userData.forms ?? [mesh.geometry]) {
    if (!form.boundingBox) form.computeBoundingBox();
    bounds.union(form.boundingBox);
  }
  const boxes = Array.from({ length:mesh.count }, (_,i) =>
    bounds.clone().applyMatrix4(matrix.fromArray(poses,16*i)));
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const visible = new Int32Array(boxes.length).fill(-1);
  return (view, count = boxes.length) => {
    let used = 0, dirty = false;
    for (let i = 0; i < count; i++) {
      if (!view.intersectsBox(boxes[i])) continue;
      if (visible[used] !== i) {
        matrix.fromArray(poses,16*i);
        mesh.setMatrixAt(used,matrix);
        visible[used] = i;
        dirty = true;
      }
      used++;
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
    mesh.count = used;
  };
}
