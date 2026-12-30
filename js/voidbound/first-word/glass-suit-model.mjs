// The parts of the two suits that were made with cloth: gloves around real hands, the hips, and sleeves that have fallen into folds. polish/glass/tools made them in Blender, and pack.py there tells how the file is built.
const fileOf = name => new URL(`../../../assets/voidbound/film/${name}.bin`, import.meta.url).pathname;
/** So many rows along a limb and points around it the cloth has. */
export const clothGrid = { arm:[132, 88], leg:[164, 108] };
const kinds = { Int16Array, Uint16Array, Uint8Array, Int8Array, Uint32Array, Float32Array }, perMetre = { points:2e4, moved:2e5 };

/** The BYTES of a file, whether it is packed with gzip or not. */
async function unpacked(bytes) {
  const [first, second] = new Uint8Array(bytes, 0, 2);
  return first === 31 && second === 139 ? new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : bytes;
}
/** The numbers of the file by their names: { gloves:{ flat:{ points, normals, open, stuff, near, middle, coarse }, … }, hips:{ … without stuff }, limbs:{ 'hers-dust-left-arm':{ moved, open, bends }, … }, body:{ open } }. */
export async function loadSuitModel(name) {
  const file = fileOf(name), answer = await fetch(file);
  if (!answer.ok) throw new Error(`The suits have no file ${file}`);
  const bytes = await unpacked(await answer.arrayBuffer()), long = new Uint32Array(bytes, 0, 1)[0], about = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long)));
  const read = one => typeof one === 'number' ? one : one.type ? new kinds[one.type](bytes, 4+long+one.at, one.many) : Object.fromEntries(Object.entries(one).map(([name, part]) => [name, read(part)]));
  return read(about);
}
/** How the cloth has fallen on one limb: `at(row, column)` is how far a point has moved along the limb, outwards and around it, in metres for somebody 1.75 m tall, and `open(row, column)` how open it lies. */
export function fallenOn({ moved, open }, columns) {
  return {
    at:(row, column) => { const n = 3*(row*columns+column%columns); return [moved[n], moved[n+1], moved[n+2]].map(v => v/perMetre.moved); },
    open:(row, column) => open[row*columns+column%columns]/255,
  };
}
export const inMetres = v => v/perMetre.points;
