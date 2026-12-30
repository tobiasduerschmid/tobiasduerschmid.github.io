import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { madeFrom, unpacked } from './archive-dust-lock-store.mjs';
import { dustWays, fine, keys } from './glass-lock-dust.mjs';
import { hangs } from './glass-lock-measures.mjs';

// The dust in the lock goes other ways than that in the hall: it lies on the floor, the gas that streams in whirls it up, and it follows her glove. glass-lock-dust.mjs has calculated the way of every grain beforehand, and tools/lock-ways.mjs has kept them in a file. Here they lie on a
// picture that the graphics card reads: in every row one key, a twelfth of a second after the one before.

const wide = 4096, rowsOfAKey = 2;
export const grains = wide*rowsOfAKey;

/** The ways as they were kept, or nothing if they were made for another scene. */
async function kept(from) {
  const answer = await fetch(new URL('../../../assets/voidbound/film/first-word-archive-lock-ways.bin', import.meta.url));
  if (!answer.ok) throw Error(`The ways of the dust in the lock answered ${answer.status}`);
  return unpacked(new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), from);
}
/** The ways worked out anew. REST lets the film go on between two steps. */
async function workedOut(seconds, rest) {
  const making = dustWays(grains, seconds);
  let step = making.next();
  while (!step.done) {
    await rest();
    step = making.next();
  }
  return step.value.places;
}
/** The picture of all ways over so many SECONDS. If her glove or the times have changed since the file was made, they are worked out here, which takes long, but the dust follows her hand. */
export async function lockWays(seconds, rest) {
  let places = await kept(madeFrom(grains, seconds));
  if (!places) {
    console.warn('The dust in the lock is worked out anew, because the scene has changed. Run tools/lock-ways.mjs.');
    places = await workedOut(seconds, rest);
  }
  const map = new T.DataTexture(places, wide, places.length/4/wide, T.RGBAIntegerFormat, T.ShortType);
  map.internalFormat = 'RGBA16I';
  map.minFilter = map.magFilter = T.NearestFilter;
  map.needsUpdate = true;
  return map;
}
/** For the vertex shader of archive-dust.mjs: where a grain is, in the metres of the hall, how fast it goes, and whether it has left the floor. `since` is how long the gas has been streaming in. */
export const lockPlace = /* glsl */`
precision highp isampler2D;
uniform isampler2D ways; uniform float since;
ivec4 keptAt(int row) { return texelFetch(ways,ivec2(gl_InstanceID%${wide},max(row,0)*${rowsOfAKey}+gl_InstanceID/${wide}),0); }
float grainAt(out vec3 p,out vec3 goes) {
  float now=since*${keys}.; int row=int(now); float t=now-float(row); ivec4 kept=keptAt(row);
  // Between two keys it goes on a curve that bends as they do.
  vec3 a=vec3(keptAt(row-1).xyz), b=vec3(kept.xyz), c=vec3(keptAt(row+1).xyz), d=vec3(keptAt(row+2).xyz);
  p=(b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a))))/${fine}.; goes=.5*(c-a+t*(2.*(2.*a-5.*b+4.*c-d)+t*3.*(3.*(b-c)+d-a)))*${(keys/fine).toFixed(8)};
  p=vec3(p.x,p.y-${hangs.toFixed(3)},-p.z); goes.z=-goes.z; return smoothstep(0.,.06,float(kept.w)/${fine}.+t/${keys}.);
}`;
