// The heads of the two swimmers of light: round, with a plain eye on each side and a fin behind it, at rest and without any feeling.
// They were worked out once in their resting form and replace the head of the shared builder. Along the neck they use the corners of
// its body, so no seam shows where the light of both adds up.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { answer } from '../other-astronomers/assets.mjs';

const file = new URL('../../../assets/voidbound/film/first-word-swimmer-head.bin', import.meta.url).href;
const kinds = { looks:Int8Array, firm:Uint8Array, away:Uint8Array, glow:Uint8Array, places:Int16Array, triangles:Uint16Array, replaces:Uint16Array };

/** BYTES: the length of the table, the table as JSON, and the blocks that the table lists. */
function unpacked(bytes) {
  const long = new DataView(bytes).getUint32(0, true), table = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long)));
  const block = name => { const [from, count] = table.blocks[name]; return new kinds[name.split(' ').at(-1)](bytes, 4+long+from, count); };
  return { ...table, block };
}

/** Undoes the steps from one number to the next. The sums wrap around, as they did when the file was written. */
function summed(steps) {
  const out = steps.slice();
  for (let i = 1; i < out.length; i++) out[i] += out[i-1];
  return out;
}

/** WHO, 'grown' or 'young', on BODY. The attribute `head` says how firmly a corner belongs to the skull, and how far from
 *  the middle of an eye it lies: 0 there, .5 on the edge of the lids, 1 everywhere else. The rim of a fin has .5 as well, for the
 *  same line of light. The third number is the strength of its light: the root of a fin, which lies inside the head, has none. */
function headed(body, { body:shared, corners, middle, half, block }, who) {
  if (body.attributes.position.count !== shared) throw Error('The heads of the swimmers belong to another body.');
  const all = shared+corners, shape = new T.BufferGeometry();
  const lengthened = (name, size) => {
    const from = body.attributes[name], out = new Float32Array(size*all);
    for (let i = 0; i < shared; i++) for (let k = 0; k < size; k++) out[size*i+k] = from.getComponent(i, k);
    shape.setAttribute(name, new T.BufferAttribute(out, size));
    return out;
  };
  const places = lengthened('position', 3), looks = lengthened('normal', 3), looked = block(who+' looks'), stepped = block(who+' places');
  for (let k = 0; k < 3; k++) {
    const line = summed(stepped.subarray(k*corners, (k+1)*corners));
    for (let i = 0; i < corners; i++) {
      places[3*(shared+i)+k] = middle[k]+half[k]*line[i]/32767;
      looks[3*(shared+i)+k] = looked[k*corners+i]/127;
    }
  }
  // Bone 0 is the trunk. It holds all of a head.
  lengthened('bones', 4);
  const held = lengthened('held', 4), head = new Uint8Array(4*all), firm = block('firm'), away = block('away'), glow = block('glow');
  for (let i = 0; i < shared; i++) head.set([0, 255, 255], 4*i);
  for (let i = 0; i < corners; i++) {
    held[4*(shared+i)] = 1;
    head.set([firm[i], away[i], glow[i]], 4*(shared+i));
  }
  shape.setAttribute('head', new T.BufferAttribute(head, 4, true));
  const old = new Set(summed(block('replaces'))), order = [];
  for (let i = 0; i < body.index.count; i++) if (!old.has(i/3 | 0)) order.push(body.index.getX(i));
  shape.setIndex([...order, ...summed(block('triangles'))]);
  return shape;
}

/** The body of the builder with the resting head of each of the two, from the BYTES of the file. */
export function withHeads(body, bytes) {
  const heads = unpacked(bytes);
  return { grown:headed(body, heads, 'grown'), young:headed(body, heads, 'young') };
}
export async function swimmerBodies(body) {
  const packed = await answer(file);
  return withHeads(body, await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** For vertex shaders, after `swimming`: pose() for these two. The skull moves as one piece with the neck behind it. A fin that
 *  reaches back over the shoulder goes with the skull and not with the wing beneath it. */
export const swimmingHeads = `
  attribute vec3 head;
  vec3 onNeck(vec3 p) { vec3 unused=vec3(0.,1.,0.); breathe(p,unused); return flex(p); }
  void swimmerPose(vec3 rest, vec3 straight, out vec3 place, out vec3 facing) {
    pose(rest,straight,place,facing);
    if (head.x==0.) return;
    const vec3 middle=vec3(0.,0.,-.80);
    vec3 at=onNeck(middle), z=normalize(at-onNeck(middle-vec3(0.,0.,.05))), x=onNeck(middle+vec3(.03,0.,0.))-at;
    vec3 y=normalize(cross(z,x));
    mat3 skull=mat3(cross(y,z),y,z);
    vec3 sized=vec3(rest.xy*build.x,(rest.z+.5)*build.x-.5);
    place=mix(place,at+skull*(sized-middle),head.x);
    facing=normalize(mix(facing,skull*straight,head.x));
  }`;
