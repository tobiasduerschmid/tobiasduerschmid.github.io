import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bitmap } from '../other-astronomers/assets.mjs';
import { pass } from '../other-astronomers/light-pass.mjs';

// The pictures of the two suits, which both share. The files hold gray tiles below each other. Here the graphics card puts them together as textures.

const film = name => new URL(`../../../assets/voidbound/film/${name}.webp`, import.meta.url).href;
/** The cloth of the suits, made by tools/maps.py and tools/tiles.py. Each file has its kinds of numbers below each other, and the steps of the folds beside each other: they become the LAYERS of one texture, as several FILES do. */
const cut = {
  torsoFolds:{ file:'torso-folds', size:[1024, 352], layers:1 }, torsoSeams:{ file:'torso-seams', size:[4096, 1408] },
  capFolds:{ file:'cap-folds', size:[480, 120], layers:6 }, capSeams:{ file:'cap-seams', size:[1440, 360] },
  waistFolds:{ file:'waist-folds', size:[640, 256], layers:6 }, waistSeams:{ file:'waist-seams', size:[1920, 768] },
  armFolds:{ file:'arm-folds', size:[384, 440], layers:6 }, armSeams:{ file:'arm-seams', size:[1536, 1760] },
  legFolds:{ file:'leg-folds', size:[384, 480], layers:6 }, legSeams:{ file:'leg-seams', size:[1152, 1440] },
  fingerFolds:{ file:'finger-folds', size:[192, 280], layers:30 }, fingerSeams:{ file:'finger-seams', size:[768, 1120], layers:5 },
  palmSeams:{ file:'palm-seams', size:[1024, 1376], layers:2 },
  tiles:{ file:'tiles', size:[512, 512], layers:5, repeats:true },
  // Real surfaces from the common library, see polish/textures: worn leather, dark metal that has been used, and what years leave on white cloth.
  stuff:{ files:['leather', 'alloy', 'soil'].map(name => `first-word-archive-stuff-${name}`), size:[1024, 1024], layers:3, repeats:true },
};
const gathering = (wide, high) => `
in vec2 at; out vec4 color; uniform sampler2D sheet; uniform int layer;
float tile(ivec2 p,int which) { return texelFetch(sheet,ivec2(p.x+layer*${wide},${4*high-1}-(p.y+which*${high})),0).r; }
void main() { ivec2 p=ivec2(gl_FragCoord.xy); color=vec4(tile(p,0),tile(p,1),tile(p,2),tile(p,3)); }`;

/** Puts the pictures of the cloth together with the RENDERER: { torsoFolds, torsoSeams, …, tiles, labels, badges }, all of them textures, and `dispose`. */
export async function clothMaps(renderer, rest) {
  const made = {}, targets = [], names = Object.keys(cut), [labels, badges, ...sheets] = await Promise.all(['labels', 'badges', ...names.map(name => cut[name].file ?? cut[name].files)].map(file => Array.isArray(file) ? Promise.all(file.map(one => bitmap(film(one)))) : bitmap(film(`first-word-archive-suit-${file}`))));
  for (const [i, name] of names.entries()) {
    const { files, size:[wide, high], layers, repeats } = cut[name], own = sheets[i], how = { depthBuffer:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, wrapS:T.RepeatWrapping, wrapT:repeats ? T.RepeatWrapping : T.ClampToEdgeWrapping, anisotropy:8 };
    for (const sheet of [own].flat()) Object.assign(sheet, { minFilter:T.NearestFilter, magFilter:T.NearestFilter, generateMipmaps:false });
    const target = layers ? new T.WebGLArrayRenderTarget(wide, high, layers, how) : new T.WebGLRenderTarget(wide, high, how), painter = pass(gathering(wide, high), { sheet:undefined, layer:0 });
    for (let layer = 0; layer < (layers ?? 1); layer++) painter.draw({ setRenderTarget:to => renderer.setRenderTarget(to, layer), render:(...what) => renderer.render(...what) }, target, files ? { sheet:own[layer], layer:0 } : { sheet:own, layer });
    renderer.setRenderTarget(null);
    painter.dispose();
    for (const sheet of [own].flat()) sheet.dispose();
    made[name] = target.texture;
    targets.push(target);
    await rest();
  }
  for (const one of [labels, badges]) Object.assign(one, { minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, generateMipmaps:true, anisotropy:8 });
  return { ...made, labels, badges, dispose() { for (const one of [labels, badges, ...targets]) one.dispose(); } };
}
