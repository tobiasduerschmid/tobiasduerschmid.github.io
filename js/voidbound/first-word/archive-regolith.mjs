// The dust of this moon as something that one can touch: powder that sticks together, crumbs of all sizes half sunk into it, small craters. tools/dust.py has made two tiles of it, one 24 centimetres and one 5 metres wide. The first shows what a glove touches,
// the second the ground on which somebody walks. Where a tile would be recognised it is laid over itself once more, turned and larger.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bitmap } from '../other-astronomers/assets.mjs';
import { pass } from '../other-astronomers/light-pass.mjs';

const film = name => new URL(`../../../assets/voidbound/film/first-word-archive-dust-${name}.webp`, import.meta.url).href, real = v => Number(v).toFixed(5);
/** How wide each tile is in metres, and the steepest climb that its numbers can say. */
const tiles = { near:{ wide:.24, steep:1.6 }, far:{ wide:5, steep:1 } };
/** The colour of the dust in white light, a gray that is a little warm; only the light of the monoliths makes it blue. And how much darker it is where it has just been turned over. */
export const dustColour = [.360, .334, .288], turnedOver = .84;

let made;
/** The tiles, each as one picture: how the ground climbs to the right and down, how high it is, and how much of the sky a place sees. */
export const readDust = renderer => made ??= Promise.all(Object.keys(tiles).map(async name => {
  const both = await bitmap(film(name), { flip:false }), wide = both.image.width, target = new T.WebGLRenderTarget(wide, wide, { depthBuffer:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, wrapS:T.RepeatWrapping, wrapT:T.RepeatWrapping, anisotropy:8 });
  Object.assign(both, { minFilter:T.NearestFilter, magFilter:T.NearestFilter, generateMipmaps:false });
  const joins = pass(`uniform sampler2D both; out vec4 one; void main() { ivec2 p=ivec2(gl_FragCoord.xy); one=vec4(texelFetch(both,p,0).rgb,texelFetch(both,p+ivec2(0,${wide}),0).r); }`, { both });
  joins.draw(renderer, target);
  renderer.setRenderTarget(null);
  joins.dispose();
  both.dispose();
  return [name, target.texture];
})).then(Object.fromEntries);

/** For shaders: groundAt(p, how strong the near tile is) is what both tiles say of a place P in metres: how it climbs along x and z, how high it is, and how much of the sky it sees. */
const reading = `uniform sampler2D dustNear, dustFar;
  vec2 climb(vec2 kept,float steep) { vec2 s=kept*2.-1.; return sign(s)*pow(abs(s),vec2(1.42857))*steep; }
  vec4 groundAt(vec2 p,float near_) {
    vec4 a=texture2D(dustNear,p*${real(1/tiles.near.wide)}), b=texture2D(dustNear,mat2(.7986,-.6018,.6018,.7986)*p*${real(1/tiles.near.wide/1.73)}+.31), f=texture2D(dustFar,p*${real(1/tiles.far.wide)}+.17); float share=smoothstep(.35,.65,f.b+.5*(a.b-.5));
    vec2 one=climb(a.rg,${real(tiles.near.steep)}), two=climb(b.rg,${real(tiles.near.steep)})*mat2(.7986,-.6018,.6018,.7986);
    return vec4(mix(one,two,share)*near_+climb(f.rg,${real(tiles.far.steep)}),mix(a.b,b.b,share),mix(mix(1.,mix(a.a,b.a,share),near_)*f.a,1.,.10));
  }`;
/**
 * Ground of this dust, as a material whose places lie flat in x and z. RELIEF is GLSL with `vec4 reliefAt(vec2 p)`: how high the dust lies there in metres, how it climbs along x and z, and how much it has been turned over; it is read in both shaders. With THIN
 * the dust ends where there is less of it than that, grain by grain. STRONG is how much of the near tile shows. STONES says that it is for stones that lie on this ground, many copies of a few: they keep their own shape and are only lifted by the relief.
 */
export function regolith({ tiles:{ near, far }, relief = 'vec4 reliefAt(vec2 p) { return vec4(0.); }', uniforms = {}, thin = 0, strong = 1, tint = [1, 1, 1], stones = false }) {
  const material = new T.MeshStandardMaterial({ roughness:1, metalness:0 }), own = { dustNear:{ value:near }, dustFar:{ value:far }, ...uniforms };
  material.customProgramCacheKey = () => `regolith ${relief}${thin}${strong}${tint}${stones}`;
  const lifted = 'varying vec3 vGround;\n'+relief;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n'+lifted).replace('#include <begin_vertex>', '#include <begin_vertex>\n  '+(stones ? 'vGround=(instanceMatrix*vec4(position,1.)).xyz;' : 'vGround=(modelMatrix*vec4(position,1.)).xyz; transformed.y+=reliefAt(vGround.xz).x;'))
      .replace('#include <project_vertex>', T.ShaderChunk.project_vertex.replace('mvPosition = instanceMatrix * mvPosition;', stones ? 'mvPosition = instanceMatrix * mvPosition; mvPosition.y+=reliefAt(instanceMatrix[3].xz).x;' : '$&'));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${lifted}\n${reading}\nvec4 lies_, relief_;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        relief_=${stones ? 'vec4(0.)' : 'reliefAt(vGround.xz)'}; lies_=groundAt(vGround.xz,${real(strong)});
        ${thin ? `if (relief_.x < ${real(thin)}*(.25+1.5*lies_.b)) discard;` : ''}
        // Dust that has been turned over comes from below, where no light has bleached it.
        diffuseColor.rgb*=vec3(${dustColour.map((v, i) => real(v*tint[i]))})*(.80+.40*lies_.b)*mix(1.,${real(turnedOver)},relief_.w);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  '+(stones ? 'normal=normalize(normal-(viewMatrix*vec4(lies_.x,0.,lies_.y,0.)).xyz*.55);' : '{ vec2 leans=relief_.yz+lies_.xy*(1.+.35*relief_.w); normal=normalize((viewMatrix*vec4(-leans.x,1.,-leans.y,0.)).xyz)*(gl_FrontFacing ? 1. : -1.); }'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse*=lies_.a; reflectedLight.directDiffuse*=.55+.45*lies_.a; reflectedLight.directSpecular*=0.; reflectedLight.indirectSpecular*=0.;');
  };
  return material;
}
/** The same ground as the lamps see it, for its shadows. */
export function regolithShadow({ relief, uniforms }) {
  const material = new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking });
  material.customProgramCacheKey = () => 'regolith shadow '+relief;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n'+relief).replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.y+=reliefAt((modelMatrix*vec4(position,1.)).xz).x;');
  };
  return material;
}
