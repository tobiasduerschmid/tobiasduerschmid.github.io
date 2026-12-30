import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { soft } from '../cold-plates-cameras.mjs';
import { smoothly } from './glass-curves.mjs';
import { bones } from './glass-suit-kinds.mjs';
import { plus } from './glass-vectors.mjs';
import { lockTimes } from './glass-lock.mjs';
import { madeFrom, unpacked } from './archive-dust-lock-store.mjs';
import { dustWays, fine, keys } from './glass-lock-dust.mjs';
import { hangs } from './glass-lock-measures.mjs';

// The dust in the lock goes other ways than that in the hall: it lies on the floor, the gas that streams in whirls it up, and it follows her glove. glass-lock-dust.mjs has calculated the way of every grain beforehand, and tools/lock-ways.mjs has kept them in a file. Here they lie on a
// picture that the graphics card reads: in every row one key, a twelfth of a second after the one before.

const wide = 4096, rowsOfAKey = 2;
export const grains = wide*rowsOfAKey;

/** The one silver flake she follows. Let it coast to a stop over the
 * cupped hand, then take the current as the glove rolls underneath.
 * It has its own facets and depth even on the lowest particle setting. */
export function floatingFlake(stagedAt, begins) {
  const pause = lockTimes().lifts+1.66-begins;
  const { pose } = stagedAt(pause).people[0], start = 12*bones.rightHand;
  const axis = off => pose.bones.slice(start+off, start+off+3);
  const above = plus(plus(axis(9), axis(6), .092), axis(3), -.079);
  const drift = smoothly([
    [-1.68, .13, .40, -.08], [-.73, .048, .112, -.05], [-.17, -.006, .016, -.01],
    [0, 0, 0, 0], [.29, .021, .004, .013], [.73, .054, .089, .009],
    [1.45, .098, .254, -.076], [2.55, .25, .59, -.15],
  ]);
  const flake = new T.Mesh(new T.IcosahedronGeometry(1), new T.MeshStandardMaterial({
    color:0xd9b97e, roughness:.38, metalness:.34, emissive:0xffe4b4,
  }));
  flake.scale.set(.006, .004, .0011);
  return {
    flake,
    live(after) {
      const t = after-pause;
      flake.visible = t > -1.68 && t < 2.55;
      if (!flake.visible) return;
      const [x, y, z] = plus(above, drift(t)), beam = soft(t, -1.5, -.42)*(1-soft(t, .74, 1.96));
      flake.position.set(x, y, -z);
      flake.rotation.set(.65*Math.sin(4.1*t), .54*Math.sin(3*t+.3), 1.9*t);
      flake.material.emissiveIntensity = beam*(.55+.62*Math.cos(t*5.3)**4);
    },
    dispose() {
      flake.geometry.dispose();
      flake.material.dispose();
    },
  };
}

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
