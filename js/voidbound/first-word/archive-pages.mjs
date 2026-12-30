// The writing in the glass, the one of clip 4: a laser has put it into the plates dot by dot, digits in groups of four, the groups in columns, the lines in blocks with gaps between them (other-astronomers/glass-signs.mjs). Whoever has one plate close to the
// lens draws those points themselves. This is for the many plates at once: a sheet with four pages, each in four layers, drawn once from the same points when the scene is made. Its smaller copies turn it into a fine, uneven shimmer far away, never into
// larger digits.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { pageOfSigns, pointsOfSign, signTable } from '../other-astronomers/glass-signs.mjs';
import { real } from './hall-measures.mjs';

/** A plate is so wide and tall, in metres, and a page leaves a margin at its edges. The sheet has so many points across, for two pages. */
const wide = .30, inside = .142, size = 2048, pages = 4, layers = 4;

/** Every sheet by the renderer that has drawn it: all plates of a scene share one. */
const sheets = new WeakMap();
/** The sheet as a texture. In red is the writing right under the face of a plate, in green, blue and alpha what lies deeper in it. */
export function pagesOf(renderer) {
  if (!sheets.has(renderer)) sheets.set(renderer, drawn(renderer));
  return sheets.get(renderer);
}
function drawn(renderer) {
  const signs = [], where = [];
  for (let page = 0; page < pages; page++) for (let layer = 0; layer < layers; layer++) {
    const all = pageOfSigns(31+17*page+layer, [-inside, -inside, inside, inside], .0056+.0007*(layer%3));
    signs.push(all);
    for (let i = 0; i < all.length; i += 4) where.push(page, layer);
  }
  const digits = new T.InstancedBufferGeometry(), numbers = new Float32Array(signs.reduce((sum, all) => sum+all.length, 0));
  signs.reduce((from, all) => { numbers.set(all, from); return from+all.length; }, 0);
  digits.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length:pointsOfSign }, (_, i) => [i, 0, 0]).flat(), 3));
  digits.setAttribute('sign_', new T.InstancedBufferAttribute(numbers, 4));
  digits.setAttribute('where_', new T.InstancedBufferAttribute(new Float32Array(where), 2));
  const { rows, values } = signTable(), table = new T.DataTexture(values, pointsOfSign, rows, T.RGBAFormat, T.FloatType);
  table.needsUpdate = true;
  const points = new T.Points(digits, new T.ShaderMaterial({
    uniforms:{ table:{ value:table } }, transparent:true, depthTest:false, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    vertexShader:`attribute vec4 sign_; attribute vec2 where_; uniform highp sampler2D table; varying vec4 layer;
      void main() { vec2 at=sign_.xy+sign_.z*texelFetch(table,ivec2(int(position.x+.5),int(sign_.w+.5)),0).xy, cell=vec2(mod(where_.x,2.),floor(where_.x*.5)); layer=vec4(equal(vec4(where_.y),vec4(0.,1.,2.,3.)));
        gl_Position=vec4(cell+at*${real(1/wide)}-.5,0.,1.); gl_PointSize=5.; }`,
    // A point is smaller than one of the sheet, so its light is spread a little. Along a stroke they lie so close that they make one fine line.
    fragmentShader:'varying vec4 layer; void main() { vec2 q=(gl_PointCoord-.5)*5.; gl_FragColor=layer*.46*exp(-dot(q,q)*1.75); }',
  }));
  points.frustumCulled = false;
  const sheet = new T.WebGLRenderTarget(size, size, { depthBuffer:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, anisotropy:4 }), before = renderer.getRenderTarget(), colour = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha();
  renderer.setClearColor(0, 0);
  renderer.setRenderTarget(sheet);
  renderer.clear();
  renderer.render(points, new T.Camera());
  renderer.setRenderTarget(before);
  renderer.setClearColor(colour, alpha);
  for (const thing of [digits, points.material, table]) thing.dispose();
  return sheet.texture;
}

/** For shaders, with the sheet as the uniform `pages`. */
export const writingLook = `
uniform sampler2D pages;
// How much writing one sees in a plate with the number OWN, 0 to about 1. ON is where the look goes into it, from its lower left corner to 1, 1. SLIDES is how far the look goes aside in the glass until it comes out again, and FOOT how much of the plate a pixel
// covers, both as shares of its size. The layers lie behind each other, so they slide against each other when we move. The first page leads, with its blocks and gaps, and the others are only a breath behind it: as strong as the first, they would make a cloth of it.
float writingIn(uint own,vec2 on,vec2 slides,vec2 foot) {
  if ((own&32u) == 32u) { on.x=1.-on.x; slides.x=-slides.x; }
  vec2 corner=vec2(float((own >> 6)&1u),float((own >> 7)&1u))*.5, dx=vec2(.5*foot.x,0.), dy=vec2(0.,.5*foot.y); slides=clamp(slides,-.12,.12); vec2 middle=textureGrad(pages,corner+clamp(on+.5*slides,.004,.996)*.5,dx,dy).gb;
  return textureGrad(pages,corner+clamp(on,.004,.996)*.5,dx,dy).r+.30*middle.x+.18*middle.y+.12*textureGrad(pages,corner+clamp(on+slides,.004,.996)*.5,dx,dy).a;
}
// How the points look in a LIGHT: they scatter that of the night, of the moon and of a lamp pale blue, as in clip 4, and the gold of the star as gold. Which of them it is one sees by its colour.
vec3 inked(vec3 light) { return mix(vec3(.36,.66,1.)*max(light.r,max(light.g,light.b)),light,smoothstep(1.05,2.1,light.r/max(light.b,1e-6))); }`;
