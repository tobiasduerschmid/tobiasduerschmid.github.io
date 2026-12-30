// Nets and sheets of things that somebody has made, from the files that tools/nets.py, tools/surfaces.py and the scripts of each model write.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { answer, bitmap } from '../other-astronomers/assets.mjs';

const film = name => new URL(`../../../assets/voidbound/film/${name}`, import.meta.url).href;

function shapeOf(bytes, { points, corners, wide, middle, half, starts }) {
  const shape = new T.BufferGeometry(), at = new Int16Array(bytes, starts, 4*points), places = new Float32Array(3*points), ways = new T.InterleavedBuffer(new Int8Array(bytes, starts+8*points, 4*points), 4);
  for (let i = 0; i < points; i++) for (let k = 0; k < 3; k++) places[3*i+k] = middle[k]+half[k]*at[4*i+k]/32767;
  shape.setAttribute('position', new T.BufferAttribute(places, 3));
  shape.setAttribute('normal', new T.InterleavedBufferAttribute(ways, 3, 0, true));
  shape.setAttribute('stuff', new T.InterleavedBufferAttribute(ways, 1, 3));
  shape.setAttribute('uv', new T.BufferAttribute(new Uint16Array(bytes, starts+12*points, 2*points), 2, true));
  shape.setIndex(new T.BufferAttribute(new (wide === 4 ? Uint32Array : Uint16Array)(bytes, starts+16*points, corners), 1));
  shape.computeBoundingSphere();
  return shape;
}
/** The nets of a file as { name: shape }. Every point says of which `stuff` it is. */
export async function readNets(name) {
  const file = await answer(film(name+'.bin')), bytes = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), long = new DataView(bytes).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long)));
  return Object.fromEntries(Object.entries(head).map(([one, about]) => [one, shapeOf(bytes, { ...about, starts:about.starts+4+long })]));
}
/** A sheet that belongs to a net. With a RENDERER it goes to the graphics card at once. COLOUR says that it holds colours and no measures. */
export async function readSheet(name, renderer, colour = false) {
  const map = await bitmap(film(name+'.webp'), { color:colour, flip:false });
  Object.assign(map, { generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, anisotropy:8 });
  renderer?.initTexture(map);
  return map;
}
let surfaces;
/** The fine surfaces that all of them share, one layer for each: coat, brushed, foam, cast. See tools/surfaces.py. */
export const readSurfaces = () => surfaces ??= bitmap(film('first-word-archive-surfaces.webp'), { flip:false }).then(({ image }) => {
  const { width:wide, height:high } = image, canvas = Object.assign(document.createElement('canvas'), { width:wide, height:high }), pen = canvas.getContext('2d', { willReadFrequently:true });
  pen.drawImage(image, 0, 0);
  image.close();
  const tiles = new T.DataArrayTexture(new Uint8Array(pen.getImageData(0, 0, wide, high).data.buffer), wide, wide, high/wide);
  return Object.assign(tiles, { wrapS:T.RepeatWrapping, wrapT:T.RepeatWrapping, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, anisotropy:8, needsUpdate:true });
});
