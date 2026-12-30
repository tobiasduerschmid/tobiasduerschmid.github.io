import { head } from './library-valley-light.mjs';
import { fromParts } from './library-valley-parts.mjs';
import { latticeNoise } from '../orbit-noise.mjs';

// The surface of the monoliths. Somebody has dressed them by hand, and since then a very long time without air has worn them. It has been baked beforehand, because blows of a pick, scars with a sharp rim and cracks that fork
// are made one after the other, and a shader cannot do that. BROAD holds what belongs to a wall a kilometre high: thin cracks, long marks of tools, a few scars, and stains. There are no lumps in it, or the wall would look like a rock in a garden. FINE holds what one sees from near, and from farther away as grain. Both go on where they end. In the files each part lies under the other in gray: how the stone leans
// across and up, its tone, and its hollows. Here they come together into one picture each, and get their grain.

const surfaces = { broad:{ side:2048, grains:.6 }, fine:{ side:2048, grains:1 } }, parts = 4;
const address = name => new URL(`../../../assets/voidbound/film/first-word-stone-${name}.webp`, import.meta.url).href;

const togetherShader = `${head}
out vec4 color;
uniform sampler2D gray;
uniform float side;
uniform float grains;
${latticeNoise}
float part(ivec2 at,int which) { return texelFetch(gray,ivec2(at.x,at.y+which*int(side)),0).r; }
// Crystals: most are like each other, a few are dark or shine.
float crystal(vec2 at) { float a=lattice(mod(at,side)+311.).x, b=lattice(mod(floor(at*.5),side*.5)+97.).x; return (a-.5)*.45+(b-.5)*.55+(b < .05 ? -.75 : b > .965 ? .95 : 0.); }
void main() {
  ivec2 at=ivec2(gl_FragCoord.xy); vec2 p=vec2(at);
  float tone=part(at,2), here=crystal(p);
  vec2 lean=vec2(part(at,0),part(at,1))+grains*.030*vec2(crystal(p+vec2(1.,0.))-here,crystal(p+vec2(0.,1.))-here);
  color=vec4(lean,clamp(tone+grains*.105*here,0.,1.),part(at,3));
}`;

/** Fetches the surfaces and puts them together, in steps that are short enough to fit between two pictures of a film. */
export function createDressing(gl, store, programs, tell) {
  const pass = programs.ask(togetherShader), made = Object.fromEntries(Object.entries(surfaces).map(([name, { side, grains }]) => [name, fromParts(gl, store, tell, { file:address(name), wide:side, high:side, parts, pass, numbers:{ side, grains }, beyond:gl.REPEAT })]));
  return { jobs:Object.values(made).flatMap(({ jobs }) => jobs), pictures:() => ({ dressedBroad:made.broad.picture(), dressedFine:made.fine.picture() }) };
}

/** For shaders that look at it. */
export const dressingLook = `
uniform sampler2D dressedBroad;
uniform sampler2D dressedFine;
// One of the surfaces at a place AT of a face, in kilometres. It comes OFTEN times in a kilometre, and SEED says which part of it a monolith sees, and how that is turned.
// X and Y are how it leans, Z its tone, around 0, and W how deep it lies in a hollow: below 0 it stands out.
vec4 dressedAt(sampler2D surface,vec2 at,float often,vec4 seed,vec2 ax,vec2 ay) {
  vec2 way=vec2(seed.x < .5 ? -1. : 1.,seed.y < .5 ? -1. : 1.), u=at*often*way, x=ax*often*way, y=ay*often*way;
  bool aside=seed.z < .5;
  vec4 c=aside ? textureGrad(surface,u.yx+seed.zw*7.,x.yx,y.yx) : textureGrad(surface,u+seed.zw*7.,x,y);
  vec2 lean=(c.xy*2.-1.)*1.25;
  return vec4((aside ? lean.yx : lean)*way,c.z-.48,c.w*2.-1.);
}`;
