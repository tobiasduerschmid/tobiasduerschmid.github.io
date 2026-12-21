// Node 22. Run from the checkout with a destination directory for the OBJ sets.
// Each strand map runs from the crown (PNG top) towards the ends (PNG bottom).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { headModel } from '../js/voidbound/head-model.mjs';

const width = 2048;
const height = 1024;
const turn = Math.PI * 2;
const styles = {
  hana:     { name:'SophiaKo',   seed:43, pigment:[39,29,27], wave:10, coils:.7, roughness:.37 },
  engineer: { name:'MaraChawla', seed:17, pigment:[29,23,23], wave:17, coils:4,  roughness:.44 },
  captain:  { name:'MinhoKo',    seed:91, pigment:[53,44,39], wave:21, coils:1,  roughness:.41, grey:true },
  pilot:    { name:'MalikWright',seed:73, pigment:[31,24,21], wave:11, coils:15, roughness:.48 },
};

function randomSequence(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// The shell's front lies at U = 0 and each temple is a quarter turn from it.
function strandColour(style, u, random) {
  const temple = Math.sin(turn * u) ** 6;
  const silver = style.grey && random() < .18 + .46 * temple + .13 * Math.cos(34 * turn * u);
  const pigment = silver ? [139,135,129] : style.pigment;
  const shade = .55 + .8 * random() + .16 * Math.sin(38 * turn * u);
  return pigment.map(channel => channel * shade);
}

function strandPath(style, u, random) {
  const bend = random() * turn;
  const flyaway = 2 + random() ** 5 * 11;
  const scatter = .14 * Math.sin(7 * turn * u) + .19 * Math.cos(3 * turn * u);
  const wave = turn * style.coils * (1 + scatter + .18 * (random() - .5));
  const phase = turn * u * 11 + Math.sin(13 * turn * u) + 1.8 * Math.cos(5 * turn * u);
  return t => width * u
    + style.wave * Math.sin(wave * t + phase)
    + .44 * style.wave * Math.cos(1.7 * wave * t - 2 * phase)
    + flyaway * Math.sin(t * (wave * 1.2 + 5) + bend);
}

function paintStrand(maps, strand) {
  const { position, colour, roughness, radius, phase } = strand;
  for (let y = 0; y < height; y++) {
    const t = y / height;
    const x = position(t);
    const root = .74 + .26 * Math.min(t * 5, 1);
    const light = root * (.94 + .1 * Math.sin(t * 16 + phase));
    const centre = Math.round(x);
    for (let k = centre - 1; k <= centre + 1; k++) {
      const profile = 1 - ((k - x) / radius) ** 2;
      if (profile <= 0) continue;
      const i = y * width + (k + width) % width;
      const blend = (old, target) => Math.round(old + (target - old) * profile);
      maps.bump[i] = blend(maps.bump[i], 104 + 71 * profile);
      maps.rough[i] = blend(maps.rough[i], roughness + 24 * (1 - profile));
      for (let c = 0; c < 3; c++) {
        maps.rgb[3*i+c] = blend(maps.rgb[3*i+c], colour[c] * light * (.8 + .2 * profile));
      }
    }
  }
}

function fibreMaps(style) {
  const random = randomSequence(style.seed);
  const maps = {
    rgb:Buffer.alloc(3 * width * height, Buffer.from(style.pigment.map(n => Math.round(.52 * n)))),
    bump:Buffer.alloc(width * height, 69),
    rough:Buffer.alloc(width * height, 166),
  };
  for (let i = 0; i < width * 2; i++) {
    const u = random();
    paintStrand(maps, {
      position:strandPath(style, u, random), colour:strandColour(style, u, random),
      roughness:255 * (style.roughness + .15 * (random() - .5)),
      radius:.7 + random() * .86, phase:random() * turn,
    });
  }
  return maps;
}

// Keep the live model's strand UVs and seam splits in the offline set.
// Geometry is in millimetres with Y converted to up for interchange.
function wavefront(head,name) {
  const output=['# mm, Y up, +Z forward','mtllib '+name+'.mtl'];
  let start=1, texture=1;
  function object(mesh,part,material) {
    const {positions,indices,fibre}=mesh;
    output.push('o '+name+'_'+part,'usemtl '+name+'_'+material,'s 1');
    for(let i=0;i<positions.length;i+=3) {
      output.push('v '+[positions[i],-positions[i+1],positions[i+2]].map(v=>v.toFixed(5)).join(' '));
    }
    if(fibre) for(let i=0;i<fibre.length;i+=5) {
      output.push('vt '+fibre[i].toFixed(7)+' '+(1-fibre[i+1]).toFixed(7));
    }
    const index=i=>fibre?(start+i)+'/'+(texture+i):String(start+i);
    for(let i=0;i<indices.length;i+=3) {
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      if ((positions[3*a]===positions[3*b] && positions[3*a+1]===positions[3*b+1] &&
          positions[3*a+2]===positions[3*b+2])) continue;
      output.push('f '+index(a)+' '+index(c)+' '+index(b));
    }
    start+=positions.length/3;
    if(fibre) texture+=fibre.length/5;
  }
  object(head,'Head','Clay');
  object(head.roots,'Undercoat','Root');
  object(head.hair,'Groom','Hair');
  return output.join('\n')+'\n';
}

function material(name) {
  return `newmtl ${name}_Clay
Kd 0.69 0.64 0.55

newmtl ${name}_Root
Kd 0.034 0.021 0.019

newmtl ${name}_Hair
Kd 1 1 1
Ks 0.12 0.12 0.12
Ns 56
illum 2
map_Kd ${name}_BaseColor.png
map_Pr ${name}_Roughness.png
bump -bm 0.16 ${name}_Height.png
`;
}

// PNG with 8-bit sRGB colour or single-channel linear material values.
function chunk(label, data) {
  const record = Buffer.alloc(data.length + 12);
  record.writeUInt32BE(data.length);
  record.write(label, 4);
  data.copy(record, 8);
  record.writeUInt32BE(crc32(record.subarray(4, -4)), record.length - 4);
  return record;
}

function png(map) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  const rowBytes = map.length / height;
  header[9] = rowBytes === width ? 0 : 2;
  const pixels = Buffer.alloc(map.length + height);
  for (let y = 0; y < height; y++) {
    map.copy(pixels, y * (1 + rowBytes) + 1, y * rowBytes, (y + 1) * rowBytes);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'), chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels)), chunk('IEND',Buffer.alloc(0))]);
}

function exportHair(key, style, directory) {
  const { name } = style;
  const mesh = headModel(key);
  const { rgb, rough, bump } = fibreMaps(style);
  const save = (suffix, data) => writeFileSync(join(directory, name + suffix), data);
  save('.obj', wavefront(mesh, name));
  save('.mtl', material(name));
  save('_BaseColor.png', png(rgb));
  save('_Roughness.png', png(rough));
  save('_Height.png', png(bump));
}

const directory = process.argv[2];
if (!directory) throw new Error('Pass an output directory for the four hair sets.');
mkdirSync(directory, { recursive:true });
for (const [key, style] of Object.entries(styles)) exportHair(key, style, directory);
