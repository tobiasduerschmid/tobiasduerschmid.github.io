// Where every point of a head lies in its first painting and in the front painting of its nose.
//   node scripts/voidbound-textures/nose-places.mjs <folder for captain.json, engineer.json, ...>
// bake-noses.py reads these files.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { faces } from '../../js/voidbound/crew-geometry.mjs';
import { inNosePainting } from '../../js/face-engine/portrait-model.mjs';

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the places');
mkdirSync(folder,{ recursive:true });
for (const [name,face] of Object.entries(faces)) {
  const { camera, indices, axes } = face.model.geometry(false), place = inNosePainting(face,axes), points = [];
  for (let k=0; k<camera.length; k+=3) {
    const at = [...camera.subarray(k,k+3)];
    points.push([...at,...place(...at)].map(v => +v.toFixed(3)));
  }
  writeFileSync(join(folder,name+'.json'),JSON.stringify({ points, indices:[...indices], area:face.nosePaint.area }));
}
