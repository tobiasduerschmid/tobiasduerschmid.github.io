// Takes away the triangles that nobody misses: node starship_simplify.mjs in.json out.bin [in.json out.bin …]
// in.json says { points, normals, faces, locked, error, bend }: files of float32, float32, uint32 and uint8. ERROR in metres. No point that is LOCKED goes away, so neighbours stay closed.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from '../../../borrowed/clip-4/node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js';

await MeshoptSimplifier.ready;
const read = (file, Kind) => { const b = readFileSync(file); return new Kind(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
for (let i = 2; i < process.argv.length; i += 2) {
  const { points, normals, faces, locked, error, bend = .004, most = 0 } = JSON.parse(readFileSync(process.argv[i]));
  const all = read(faces, Uint32Array), [kept, reached] = MeshoptSimplifier.simplifyWithAttributes(all, read(points, Float32Array), 3, read(normals, Float32Array), 3, [bend, bend, bend], read(locked, Uint8Array), 3*most, error, ['ErrorAbsolute', 'Prune']);
  writeFileSync(process.argv[i + 1], Buffer.from(kept.buffer, kept.byteOffset, kept.byteLength));
  console.log(all.length/3, '->', kept.length/3, 'triangles, error', reached.toFixed(5));
}
