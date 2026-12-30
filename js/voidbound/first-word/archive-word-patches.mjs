// The great word on the vault, out of the light of about a thousand plates. The front edge of each lit plate beside the mouth of her cleft is ground flat and silvered, its upper half and its lower half each leaning as its builders wanted it: so each half throws the star, as a window across the street throws the
// sun, on one place of the vault, and all of them together write "comes back". From where we see it first it has just the form of the sign in the plate. Each patch is the picture of such a half, 8.5 mm by 15 cm, made soft by the disc of the star, which is a quarter of a degree wide. Nothing here is brighter than the
// light that falls on these edges allows: the table comes from rays that were followed one by one.
// Here the patches are laid into the picture that the lamp of archive-hall-word.mjs throws. The table first-word-archive-patches.bin has twelve numbers for each patch, in metres of three.js: from, length of the edge, to, half its width there, its strength, when it begins to flare, 0 to 1, nothing, and a number by
// chance. first-word-archive-rays.bin is the same for one ray of each plate, see archive-rays.mjs.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { toStar } from './archive-light.mjs';
import { stagedAt, there } from './archive-staging.mjs';
import { when } from './glass-scenes.mjs';
import { rockOver } from './hall-measures.mjs';

const table = new URL('../../../assets/voidbound/film/first-word-archive-patches.bin', import.meta.url), numbers = 12, side = 2048;
/** The second in which the light comes back for the word. */
export const flares = when.writes+.62;
/**
 * How far the word has come, 0 to 1. The light comes back like a flash, and in less than half a second every plate that writes flares up, each at a moment of its own, and with it its two patches on the vault. So the sign stands there as a whole, and it is not drawn along its line.
 */
export const writtenAt = after => Math.min(1, Math.max(0, (after-flares)/.4));
/** How long each of them takes to come, on the same scale. */
export const softly = .40;

/** The edge of a plate, how much of the light its silver gives back, half the angle of the star, and at which height of the star the facets were ground to write. */
const edge = .0085, silver = .92*.97, halfStar = .125*Math.PI/180, ground = 43.3;

/** The way out of the rock of the vault at a place X, Z of three.js. */
function outOf(x, z) {
  const step = .06, at = (a, b) => rockOver([a, -b]);
  return new T.Vector3(at(x+step, z)-at(x-step, z), -2*step, at(x, z+step)-at(x, z-step)).normalize();
}
/** The patch of one ray, as numbers for the graphics card: its middle, its two axes on the vault for one metre across the ray, its form, and how it glides for each degree that the star climbs. */
function patchOf(ray, star, later) {
  const from = new T.Vector3(...ray.subarray(0, 3)), to = new T.Vector3(...ray.subarray(4, 7)), way = to.clone().sub(from), far = way.length(), out = outOf(to.x, to.z);
  way.divideScalar(far);
  const along = new T.Vector3(0, 1, 0).addScaledVector(way, -way.y), long = ray[3]*along.length(), laid = v => v.addScaledVector(way, -v.dot(out)/way.dot(out));
  along.normalize();
  const across = new T.Vector3().crossVectors(way, along), facet = star.clone().add(way).normalize(), glides = facet.clone().multiplyScalar(2*later.dot(facet)).sub(later).sub(way).multiplyScalar(far);
  const wide = far*Math.tan(halfStar), much = edge*ray[3]*silver*Math.abs(ray[8])/(long*Math.PI*wide*wide);
  return { place:to.toArray(), up:laid(along).toArray(), right:laid(across).toArray(), form:[wide, long/2, much, ray[11]], begins:ray[9], glides:laid(glides).toArray() };
}
const vertex = `
attribute vec3 place, right, up, glides; attribute vec4 form; attribute float begins; uniform float climbed, clock, written; varying vec2 on; flat varying vec3 own;
void main() {
  // The gas between wall and vault moves, so each patch trembles a little, about its own place and in its own time.
  vec2 trembles=.010*sin(clock*vec2(1.3,1.7)+form.w*vec2(91.,57.)); on=position.xy*vec2(form.x,form.y+form.x); own=vec3(form.xy,form.z*(1.+.07*sin(clock*2.1+form.w*71.))*smoothstep(begins,begins+${softly},written));
  gl_Position=projectionMatrix*viewMatrix*vec4(place+glides*climbed+right*(on.x+trembles.x)+up*(on.y+trembles.y),1.);
}`;
const fragment = `
varying vec2 on; flat varying vec3 own;
void main() {
  // How much of the disc of the star one sees in the edge from here: the piece of it that lies on this line.
  float high=sqrt(max(own.x*own.x-on.x*on.x,0.)), piece=min(on.y+high,own.y)-max(on.y-high,-own.y); gl_FragColor=vec4(max(piece,0.)*own.z,0.,0.,1.);
}`;

/** Writes the word with the lamp WORD that the hall has for it: `live(after)` draws its picture and gives it the light of the STAR while the word stands there. */
export async function createWordPatches({ renderer, word, star, rest }) {
  const all = new Float32Array(await (await fetch(table)).arrayBuffer()), many = all.length/numbers, starOf = rises => there(toStar(rises)), first = starOf(ground), later = starOf(ground+1), patches = [];
  for (let n = 0; n < many; n++) { patches.push(patchOf(all.subarray(n*numbers, (n+1)*numbers), first, later)); if (n%150 === 149) await rest(); }
  const shape = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
  for (const [name, size] of [['place', 3], ['right', 3], ['up', 3], ['form', 4], ['glides', 3]]) shape.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(patches.flatMap(patch => patch[name])), size));
  shape.setAttribute('begins', new T.InstancedBufferAttribute(Float32Array.from(patches, ({ begins }) => begins*(1-softly)), 1));
  shape.instanceCount = many;
  const uniforms = { climbed:{ value:0 }, clock:{ value:0 }, written:{ value:0 } }, material = new T.ShaderMaterial({ uniforms, vertexShader:vertex, fragmentShader:fragment, side:T.DoubleSide, depthTest:false, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor });
  const scene = new T.Scene().add(Object.assign(new T.Mesh(shape, material), { frustumCulled:false })), target = new T.WebGLRenderTarget(side, side, { type:T.HalfFloatType, format:T.RedFormat, depthBuffer:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  // The lamp stands in the middle of the plates that write, and its picture is just as wide as the word needs.
  const middleOf = first_ => { const sum = new T.Vector3(); for (let n = 0; n < many; n++) sum.add(new T.Vector3(...all.subarray(n*numbers+first_, n*numbers+first_+3))); return sum.divideScalar(many); }, at = middleOf(0), to = middleOf(4);
  const looks = to.clone().sub(at).normalize(), widest = Math.max(...patches.map(({ place }) => new T.Vector3(...place).sub(at).angleTo(looks)));
  word.aim(at, to, (2*widest+.05)*180/Math.PI);
  word.map.value = target.texture;
  function draw() {
    const before = renderer.getRenderTarget(), colour = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 1);
    renderer.clear();
    renderer.render(scene, word.camera);
    renderer.setRenderTarget(before);
    renderer.setClearColor(colour, alpha);
  }
  return {
    live(after) {
      const { gold, rises } = stagedAt(after), stands = gold > 0 && after >= flares;
      word.light.value.copy(star.light.color).multiplyScalar(stands ? star.light.intensity : 0);
      if (!stands) return;
      uniforms.climbed.value = rises-ground;
      uniforms.clock.value = after;
      uniforms.written.value = writtenAt(after);
      draw();
    },
    dispose() { for (const thing of [shape, material, target]) thing.dispose(); },
  };
}
