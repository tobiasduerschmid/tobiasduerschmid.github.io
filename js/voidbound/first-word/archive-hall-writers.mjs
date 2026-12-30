// Which plates of the curtain beside the mouth of her cleft throw the word on the vault, and when each of them begins. The table first-word-archive-rays.bin (see archive-word-patches.mjs) has their places; here it becomes a small picture for the shader of the walls, a point for each place on
// the shelves, so that the plates that one sees flare are just those whose patches come up on the vault.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { herBay } from './glass-scenes.mjs';
import { inThree } from './archive-hall-shapes.mjs';
import { softly } from './archive-word-patches.mjs';
import { around, bayAt, cleft, plates, real, well } from './hall-measures.mjs';

const table = new URL('../../../assets/voidbound/film/first-word-archive-rays.bin', import.meta.url), numbers = 12, begins = 9;
/** So far apart the plates stand; so many places a shelf has there, from the mouth of the cleft to the pier; and these rows, counted from the first storey, take part. */
const slot = .042;
const across = Math.round(3.36/slot), rows = { first:18, many:19 };
/** Their wall in the numbers of archive-hall-walls.mjs. */
const wall = 3+4*herBay;

/** The picture before the table is there: nobody writes. */
export const noWriters = () => pictureOf(new Uint8Array(4*across*rows.many));
function pictureOf(points) { const picture = new T.DataTexture(points, across, rows.many); picture.needsUpdate = true; return picture; }
/** Where on the shelves a place [x, y, z] of three.js lies: which place in its row, and which row. */
function placeOf([x, y, z]) {
  const middle = inThree(around(1, bayAt(herBay), 0)), aside = Math.atan2(middle[0]*-z+middle[2]*x, middle[0]*x+middle[2]*z)*well.radius;
  return [Math.floor((Math.abs(aside)-cleft.half-.10)/slot), Math.floor((well.top-y)/plates.row)-rows.first];
}
/** { picture, to }: the picture, and the middle of all places on the vault to which they throw. */
export async function readWriters() {
  const all = new Float32Array(await (await fetch(table)).arrayBuffer()), many = all.length/numbers, points = new Uint8Array(4*across*rows.many), to = new T.Vector3();
  for (let n = 0; n < many; n++) {
    const one = all.subarray(n*numbers, (n+1)*numbers), [place, row] = placeOf(one);
    if (place < 0 || place >= across || row < 0 || row >= rows.many) throw new Error(`A plate that writes stands outside of its shelves: place ${place}, row ${row}`);
    points.set([Math.round(255*one[begins]*(1-softly)), 255], 4*(row*across+place));
    to.add(new T.Vector3(...one.subarray(4, 7)));
  }
  return { picture:pictureOf(points), to:to.divideScalar(many) };
}
/** For the shader: writerRow is the row in the picture for a BOARD of a wall, or -1, and flaresAt how strongly the plate at a PLACE of this row throws its light, 0 to 1; y is whether there is one. */
export const writersLook = `
uniform sampler2D writers; uniform float written;
int writerRow(int wall,int units,int high) { int row=units/3-1-${rows.first}; return wall == ${wall} && high == 3 && row >= 0 && row < ${rows.many} ? row : -1; }
vec2 flaresAt(int place,int row) { if (row < 0 || place < 0 || place >= ${across}) return vec2(0.); vec2 t=texelFetch(writers,ivec2(place,row),0).rg; return vec2(t.g*smoothstep(t.r,t.r+${real(softly)},written),t.g); }`;
