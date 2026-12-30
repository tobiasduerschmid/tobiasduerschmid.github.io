// The parts of which the hall is built, as tools/hall-kit has modelled and baked them: girders, ribs, hoops, sleeves. Each is here once, in three grades, and the sheets of all of them lie in two textures with a layer for each part.
//   full   everything, with each rivet          plain   the same with its rivets only in the picture of its surface          far   flat bars, for where a bar is hardly wider than a pixel
import { readStuff } from './archive-stuff.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bitmap } from '../other-astronomers/assets.mjs';

const file = name => new URL(`../../../assets/voidbound/film/first-word-hall-${name}`, import.meta.url).href;
const fetched = async name => { const answer = await fetch(file(name)); if (!answer.ok) throw Error(`${name} answered ${answer.status}`); return answer; };
/** A corner in the file: its place as three float32, its direction as four int8, its place on the sheet as two uint16, and four uint8: how open it is, how rubbed, whether the sheet counts, and what it is made of. */
const cornerSize = 24, noSheet = 255;
/** For vertex shaders: parts that go all round have one place on the sheet for all their copies, so what the sheet says about directions has to be turned with them. OWN_ is the attribute `own`; how far a copy is turned is its second number, in 252 parts of a full turn. */
export const copiesTurn = `
vec4 copyTurn(vec4 q,vec4 own_) { if (own_.b > .999 || own_.g < .001) return q; float half_=own_.g*255./252.*3.14159265, s=sin(half_), c=cos(half_); return vec4(q.x*c+q.y*s,q.y*c-q.x*s,q.z*c+q.w*s,q.w*c-q.z*s); }`;

function nearShape(bytes, { blocks }, grade, layer) {
  const [from, many] = blocks[grade], [orderFrom, corners] = blocks[grade+' order'], view = new DataView(bytes, from), places = new Float32Array(3*many), looks = new Int8Array(4*many), at = new Uint16Array(2*many), own = new Uint8Array(4*many);
  for (let i = 0; i < many; i++) {
    const row = cornerSize*i;
    for (let k = 0; k < 3; k++) places[3*i+k] = view.getFloat32(row+4*k, true);
    for (let k = 0; k < 4; k++) { looks[4*i+k] = view.getInt8(row+12+k); own[4*i+k] = view.getUint8(row+20+k); }
    for (let k = 0; k < 2; k++) at[2*i+k] = view.getUint16(row+16+2*k, true);
    own[4*i+2] = own[4*i+2] ? layer : noSheet;
  }
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(places, 3));
  shape.setAttribute('normal', new T.BufferAttribute(looks, 4, true));
  shape.setAttribute('sheetAt', new T.BufferAttribute(at, 2, true));
  shape.setAttribute('own', new T.BufferAttribute(own, 4, true));
  shape.setIndex(new T.BufferAttribute(new Uint32Array(bytes, orderFrom, corners), 1));
  return shape;
}
/** Near by an edge is rubbed bare so far from both sides, in metres. So a narrow bar far away is nearly all bare, and a wide plate hardly. */
const bareEdge = .008;
/** How much more light than their flat bars the parts themselves send to us, measured from the film's own places. Without this one would see where one goes over into the other. */
const farLight = { girder:1.15, rib:1.50, sash:1.15, sleeve:1.30, hub:.80, purlin:.37, eye:1.20, moulding:.42, pier:2.4, grip:.24, collar:1.7, hoop:.84, post:2.4, stem:1.35, lamp:.35, coffer:.78, cable:.5 };
function farShape(name, bytes, { blocks, mean }) {
  const floats = (name, size) => new Float32Array(bytes, blocks[name][0], blocks[name][1]*size), kinds = floats('far own', 2), many = kinds.length/2, shape = new T.InstancedBufferGeometry(), places = floats('far places', 3);
  // Every flat side is four corners, the first two of them beside each other across the bar.
  const bareAt = i => { const at = 12*(i >> 2); return Math.min(1, 2*bareEdge/Math.max(Math.hypot(...[0, 1, 2].map(k => places[at+3+k]-places[at+k])), 1e-4)); };
  shape.setAttribute('position', new T.BufferAttribute(places, 3));
  shape.setAttribute('normal', new T.BufferAttribute(floats('far looks', 3), 3));
  shape.setAttribute('thick', new T.BufferAttribute(Float32Array.from({ length:many }, (_, i) => kinds[2*i]), 1));
  shape.setAttribute('own', new T.BufferAttribute(Uint8Array.from({ length:4*many }, (_, i) => [255*mean[0], 255*bareAt(i >> 2), 255*(farLight[name] ?? 1)/4, kinds[2*(i >> 2)+1]][i&3]), 4, true));
  shape.setIndex(new T.BufferAttribute(new Uint32Array(bytes, ...blocks['far order']), 1));
  return shape;
}

const tileVertex = 'varying vec2 at; void main() { at=uv; gl_Position=vec4(position.xy,0.,1.); }';
/** Lays the six grey pictures of a sheet into a layer of the two textures: FORM has the direction and how open a place is, SKIN how rubbed it is and the tone of the cast. */
const tileFragment = `
varying vec2 at; uniform sampler2D sheet; uniform bool skin;
float of(vec2 tile) { return texture2D(sheet,(tile+at)*vec2(1./3.,.5)).r; }
void main() { gl_FragColor=skin ? vec4(of(vec2(1.,0.)),of(vec2(2.,0.)),0.,1.) : vec4(of(vec2(0.,1.)),of(vec2(1.,1.)),of(vec2(2.,1.)),of(vec2(0.,0.))); }`;

/** Loads the parts with these NAMES: { parts, form, skin, dispose }. A part is { long, full, plain, far }, its length and its shapes. SIZE is that of a layer. */
export async function loadKit(names, { renderer, size = 1024, rest = async () => {} }) {
  const loaded = await Promise.all(names.map(async name => Promise.all([fetched(name+'.json').then(answer => answer.json()), fetched(name+'.bin').then(answer => answer.arrayBuffer()), bitmap(file(name+'.webp'))])));
  const target = format => new T.WebGLArrayRenderTarget(size, size, names.length, { format, type:T.UnsignedByteType, depthBuffer:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, anisotropy:8 });
  const form = target(T.RGBAFormat), skin = target(T.RGFormat), material = new T.ShaderMaterial({ uniforms:{ sheet:{ value:null }, skin:{ value:false } }, vertexShader:tileVertex, fragmentShader:tileFragment, depthTest:false, depthWrite:false }), quad = new T.Mesh(new T.PlaneGeometry(2, 2), material), eye = new T.Camera(), before = renderer.getRenderTarget(), parts = {};
  quad.frustumCulled = false;
  for (const [layer, [about, bytes, sheet]] of loaded.entries()) {
    Object.assign(sheet, { minFilter:T.LinearFilter, magFilter:T.LinearFilter, generateMipmaps:false });
    material.uniforms.sheet.value = sheet;
    for (const [into, isSkin] of [[form, false], [skin, true]]) {
      material.uniforms.skin.value = isSkin;
      renderer.setRenderTarget(into, layer);
      renderer.render(quad, eye);
    }
    sheet.dispose();
    sheet.image.close?.();
    const plain = nearShape(bytes, about, 'plain', layer);
    parts[names[layer]] = { long:about.long, plain, full:about.blocks.full ? nearShape(bytes, about, 'full', layer) : plain, far:farShape(names[layer], bytes, about) };
    renderer.setRenderTarget(before);
    await rest();
  }
  for (const thing of [quad.geometry, material]) thing.dispose();
  return { parts, form:form.texture, skin:skin.texture, stuff:await readStuff(renderer), dispose() { form.dispose(); skin.dispose(); for (const { plain, full, far } of Object.values(parts)) for (const shape of [plain, full, far]) shape.dispose(); } };
}
