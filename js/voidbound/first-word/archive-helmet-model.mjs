import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bitmap } from '../other-astronomers/assets.mjs';

// The net of a helmet and the pictures of its surface, as tools/helmet has modelled and baked them. In its frame x goes to the right hand of whoever wears it, y up and z back, in metres from the point round which the head turns, for somebody 1.75 m tall.

const file = name => new URL(`../../../assets/voidbound/film/first-word-archive-helmet${name}`, import.meta.url).href;
/** A corner in the file: its place as three float32, its way as four int8, its place in the pictures as two uint16, and four uint8: what it is made of, two that are free, and whether it belongs to a name. */
const cornerSize = 24;

function shapeOf(bytes, [from, many], [orderFrom, corners]) {
  const view = new DataView(bytes, from), places = new Float32Array(3*many), looks = new Int8Array(4*many), at = new Uint16Array(2*many), own = new Uint8Array(4*many), shape = new T.BufferGeometry();
  for (let i = 0; i < many; i++) {
    const row = cornerSize*i;
    for (let k = 0; k < 3; k++) places[3*i+k] = view.getFloat32(row+4*k, true);
    for (let k = 0; k < 4; k++) { looks[4*i+k] = view.getInt8(row+12+k); own[4*i+k] = view.getUint8(row+20+k); }
    for (let k = 0; k < 2; k++) at[2*i+k] = view.getUint16(row+16+2*k, true);
  }
  for (const [name, numbers, size, whole] of [['position', places, 3, false], ['normal', looks, 4, true], ['sheetAt', at, 2, true], ['own', own, 4, false]]) shape.setAttribute(name, new T.BufferAttribute(numbers, size, whole));
  return shape.setIndex(new T.BufferAttribute(new Uint32Array(bytes, orderFrom, corners), 1));
}

/** Six grey pictures lie side by side in one file, because a coloured one would mix their numbers. This lays them into two textures: FORM has the way in which a place looks and how open it lies, SKIN how much an edge stands out and a tone. */
const tile = `
varying vec2 at; uniform sampler2D sheet; uniform bool skin;
float of(vec2 tile_) { return texture2D(sheet,(tile_+at)*vec2(1./3.,.5)).r; }
void main() { gl_FragColor=skin ? vec4(of(vec2(1.,0.)),of(vec2(2.,0.)),0.,1.) : vec4(of(vec2(0.,1.)),of(vec2(1.,1.)),of(vec2(2.,1.)),of(vec2(0.,0.))); }`;
function takenApart(renderer, sheet) {
  const size = sheet.image.width/3, target = format => new T.WebGLRenderTarget(size, size, { format, depthBuffer:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, anisotropy:8 }), form = target(T.RGBAFormat), skin = target(T.RGFormat), before = renderer.getRenderTarget();
  const material = new T.ShaderMaterial({ uniforms:{ sheet:{ value:sheet }, skin:{ value:false } }, vertexShader:'varying vec2 at; void main() { at=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader:tile, depthTest:false, depthWrite:false }), quad = new T.Mesh(new T.PlaneGeometry(2, 2), material), eye = new T.Camera();
  Object.assign(sheet, { minFilter:T.LinearFilter, magFilter:T.LinearFilter, generateMipmaps:false });
  quad.frustumCulled = false;
  for (const [into, isSkin] of [[form, false], [skin, true]]) {
    material.uniforms.skin.value = isSkin;
    renderer.setRenderTarget(into);
    renderer.render(quad, eye);
  }
  renderer.setRenderTarget(before);
  for (const one of [quad.geometry, material, sheet]) one.dispose();
  sheet.image.close?.();
  return { form, skin };
}

/** Loads it: { shapes, form, skin, labels, dispose }. SHAPES are three, the finest first. FINENESS is that of the film, 0 to 2. */
export async function loadHelmet({ renderer, rest = async () => {} }, fineness = 2) {
  const [bytes, sheet, labels] = await Promise.all([fetch(file('.bin')).then(answer => { if (!answer.ok) throw Error(`The helmet answered ${answer.status}`); return answer.arrayBuffer(); }), bitmap(file(fineness > 1 ? '.webp' : '-small.webp')), bitmap(file('-labels.webp'))]);
  await rest();
  const long = new Uint32Array(bytes, 0, 1)[0], blocks = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long))), from = 4+long, block = name => { const [at, many] = blocks[name]; return [from+at, many]; };
  const shapes = [0, 1, 2].map(grade => shapeOf(bytes, block(`corners ${grade}`), block(`order ${grade}`))), { form, skin } = takenApart(renderer, sheet);
  Object.assign(labels, { generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, anisotropy:8 });
  await rest();
  return { shapes, form:form.texture, skin:skin.texture, labels, dispose() { for (const one of [...shapes, form, skin, labels]) one.dispose(); } };
}
