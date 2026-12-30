import { faces } from '../crew-geometry.mjs';
import { unpackHead } from './crew-heads-file.mjs';

// The shapes of the crew's heads, read instead of worked out. js/face-engine/head.mjs lays each head out over its painting when somebody asks for it first, which takes a quarter of a second for each of them, in one piece. tools/crew_heads.mjs has done it once and written down every number as it was.
//
//   await readHeads(['hana', 'pilot'])     before anybody asks for these faces. Whoever's file is missing is worked out as before

const reading = new Map();
async function read(name) {
  const answer = await fetch(new URL(`../../../assets/voidbound/film/crew-head-${name}.bin`, import.meta.url));
  if (!answer.ok) throw new Error(`The head of ${name} answered ${answer.status}`);
  const bytes = await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), { model } = faces[name], shapes = new Map();
  model.geometry = (compact = false) => {
    if (!shapes.has(compact)) shapes.set(compact, unpackHead(bytes, compact));
    return shapes.get(compact);
  };
}
/** Has the heads of these PEOPLE ready. */
export const readHeads = people => Promise.all(people.map(name => {
  if (!reading.has(name)) reading.set(name, read(name).catch(error => { reading.delete(name); console.warn(error.message); }));
  return reading.get(name);
}));
