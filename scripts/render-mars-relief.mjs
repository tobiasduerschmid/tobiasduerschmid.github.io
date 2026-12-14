// Run node scripts/render-mars-relief.mjs /path/to/megt90n000fb.img with cwebp on PATH.
// NASA MGS MOLA MEGDR, 32 samples/degree, signed big-endian elevations in metres.
// https://pds-geosciences.wustl.edu/mgs/urn-nasa-pds-mgs_mola_topography_derived/meg032/
// Bake only the band visible through Val's window. A full turn needs no stitched tiles,
// per-frame projection code or video decoder. The scene supplies the terminator and haze.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const samples = 32, width = 360 * samples, height = 180 * samples;
const grid = readFileSync(process.argv[2]);
if (grid.length !== width * height * 2) throw new Error('Expected the 11520 × 5760 MOLA grid');
const data = new DataView(grid.buffer, grid.byteOffset);
const metres = Int16Array.from({length:width * height}, (_, i) => data.getInt16(2 * i));
const degree = Math.PI / 180;
const clamp = (n, max = 1) => Math.min(max, Math.max(0, n));

// Orthographic camera. At the start of the pass, Olympus Mons is just left of
// centre at 18.65 N, 226.2 E. X is east, Y points up, Z points at the window.
const latitude = -43.8 * degree;
const sinLat = Math.sin(latitude), cosLat = Math.cos(latitude);
function elevation(x, y) {
  const z = Math.sqrt(Math.max(0, 1 - x*x - y*y));
  const lon = 228.25 + Math.atan2(x, z*cosLat - y*sinLat) / degree;
  const lat = Math.asin(y*cosLat + z*sinLat) / degree;
  const u = (lon * samples - .5) % width;
  const v = clamp((90 - lat) * samples - .5, height - 1.001);
  const i = Math.floor(u), j = Math.floor(v);
  const a = j * width + i, b = j * width + (i + 1) % width;
  const top = metres[a] + (metres[b] - metres[a]) * (u - i);
  const bottom = metres[a + width] + (metres[b + width] - metres[a + width]) * (u - i);
  return top + (bottom - top) * (v - j);
}

const size = 3072, radius = size / 2;
const pixels = Buffer.alloc(size * size * 3);
const step = .8 / radius;
let seed = 1729;
function grain() {
  seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
  return seed / 4294967296 - .5;
}
for (let row = 0; row < size; row++) {
  for (let col = 0; col < size; col++) {
    const x = (col + .5) / radius - 1, y = 1 - (row + .5) / radius;
    const r = Math.hypot(x, y);
    if (r < .59 || r > 1.01) continue;
    // A low sun grazes the calderas. Sample along and across the limb to
    // keep the relief's illumination consistent as it rounds the window.
    const u = Math.min(1, 1 / r) * x, v = Math.min(1, 1 / r) * y;
    const dx = step * y / r, dy = -step * x / r;
    const h = elevation(u, v);
    const east = elevation(u + dx, v + dy) - elevation(u - dx, v - dy);
    const north = elevation(u - dy, v + dx) - elevation(u + dy, v - dx);
    const slope = (east - .38 * north * Math.sqrt(Math.max(0, 1 - r*r))) / 320;
    // Trace the western skyline at successively longer intervals. Cliffs
    // shadow the plains beyond their own footprint at this grazing angle.
    let shadow = 0;
    for (const distance of [2, 4, 8, 16, 32]) {
      const rise = elevation(u - dx * distance, v - dy * distance) - h;
      shadow = Math.max(shadow, clamp((rise / distance - 174) / 190));
    }
    const light = Math.tanh(slope) * 91 - shadow * 55 + h * .0016 + (grain() + grain()) * 7;
    const frost = clamp((-v * cosLat - Math.sqrt(Math.max(0, 1 - r*r)) * sinLat - .98) * 80);
    const index = 3 * (row * size + col);
    pixels[index] = clamp(202 + light + frost * 32, 255);
    pixels[index + 1] = clamp(91 + light * .78 + frost * 83, 255);
    pixels[index + 2] = clamp(47 + light * .43 + frost * 106, 255);
  }
}
const path = fileURLToPath(new URL('../assets/stakeholder-interviews/scenes/underlays/mars-relief.webp', import.meta.url));
const ppm = Buffer.concat([Buffer.from(`P6\n${size} ${size}\n255\n`), pixels]);
execFileSync('cwebp', ['-quiet', '-q', '82', '-m', '6', '-o', path, '--', '-'], {input:ppm});
