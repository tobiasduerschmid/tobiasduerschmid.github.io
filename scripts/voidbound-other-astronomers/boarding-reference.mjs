// Export the flight hull and the exact bridge and room from the live film.
// Blender edits the ship in metres. Material numbers match wanderer-mesh.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { shipSection } from '../../js/voidbound/ship-columns.mjs';
import { flightHull } from '../../js/voidbound/other-astronomers/boarding-hull.mjs';
import { mouth, shuttleDoor, doorFrame, hallInset } from '../../js/voidbound/wanderer-fit.mjs';
import { jumpArches, archPoint } from '../../js/voidbound/jump-arches.mjs';
import { keelPoint } from '../../js/voidbound/other-astronomers/flight/wanderer-frame.mjs';

const output = process.argv[2];
if (!output) throw Error('Provide a directory for the Blender reference');
await mkdir(output,{ recursive:true });
const file = name => join(output,name);
const models = new URL('../../assets/voidbound/other-astronomers/models/',import.meta.url);
const hull = flightHull();
await writeFile(file('body.f32'),new Uint8Array(hull.buffer,hull.byteOffset,hull.byteLength));
const sections = [];
for (const section of ['bridge','hall']) {
  const { meshes, read } = shipSection(gunzipSync(await readFile(new URL('ship-'+section+'.bin',models))));
  for (const { corners,indices,middle,half,surface } of meshes) {
    const positions = read.words(corners,3,3,Int16Array);
    read.bytes(corners,3,4,Int8Array);
    read.words(corners,2,2,Uint16Array);
    read.bytes(corners,4,4,Uint8Array);
    read.bytes(corners,4,4,Uint8Array);
    const index = read.indices(indices,corners);
    const centre = middle.slice();
    if (section === 'hall') centre[2] -= hallInset;
    const values = Float32Array.from(positions,(p,i) => centre[i%3]+p*half/32767);
    const source = section+'-'+sections.length;
    await writeFile(file(source+'.f32'),new Uint8Array(values.buffer));
    await writeFile(file(source+'.u32'),new Uint8Array(Uint32Array.from(index).buffer));
    sections.push({ source,surface,section });
  }
}
const mounts = jumpArches.map(arch => {
  const [x,down,z] = keelPoint(archPoint(arch,1.365));
  return [x,-down,z];
});
await writeFile(file('reference.json'),JSON.stringify({ sections, mounts, mouth, shuttleDoor, doorFrame, hallInset }));
