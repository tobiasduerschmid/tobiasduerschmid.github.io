import { earthMap, earthViews, sheetBends } from './earth-views.mjs';
import { aimAtEarth, earthGlobe, earthSheet } from './earth-globe.mjs';
import { fetchMap } from './earth-files.mjs';
import { decodeBitmap } from './bitmaps.mjs';
import { decodeImage, download } from './picture-files.mjs';
import { isLarge, uploadInBands } from './gentle-upload.mjs';
import { paintedShallows, paintedWeather } from './earth-painting.mjs';

/**
 * The planet close up, as layers on the sheet of an orbit view. Each is drawn
 * once per visit into a texture of its own. The shader of the orbit then only
 * lights them, so a sharper picture changes a layer and never the light.
 *
 * ground:  colour of the land and of banks under shallow water, share of water in alpha
 * detail:  city light, level, slope to the east, slope to the north. The level is
 *          0 in the deep sea, .5 at the shore and 1 on the highest mountains.
 *          A slope of .5 is level ground.
 * weather: thickness of the clouds. Then, only in a view with `painted`, the height of its tall
 *          clouds, how much Sun they get, and how much of its storm covers the spot
 *
 * The city lights also come twice as fine, once the picture stands, see fine-lamps.mjs.
 *
 * A view with `sheets` brings pictures of them in the sheet's own shape, drawn
 * from NASA's sharpest maps by scripts/bake_voidbound_earth.py. Otherwise, and
 * on small devices, the maps of the whole Earth fill the same sheet.
 */
const layers = {
  ground: {
    sheets: ['ground', 'planes'], maps: ['earth-day'],
    fromSheets: 'color = vec4(texture(first,uv).rgb,plane(1.));',
    fromMaps: 'vec3 ground = texture(first,onMap(place)).rgb; color = vec4(ground,openWater(ground));',
  },
  detail: {
    sheets: ['planes'], maps: ['earth-day', 'earth-night'],
    fromSheets: 'color = vec4(plane(0.),plane(4.),plane(2.),plane(3.));',
    fromMaps: `vec3 ground = texture(first,onMap(place)).rgb;
    float water = openWater(ground);
    color = vec4(cityLight(texture(second,onMap(place)).rgb),mix(.55,.49*shallowWater(ground),water),.5,.5);`,
  },
  // Without a picture of the real sky, a pattern of clouds stands in.
  weather: {
    sheets: ['weather'], maps: [],
    fromSheets: 'color = vec4(texture(first,uv).r,0.,0.,0.);',
    fromMaps: `float bank = texture(first,place*vec2(6.4,3.2)+cloudShift).r;
    float thin = 1.-cloudCover;
    color = vec4(.62*clamp((bank-.13-.42*thin)/(.72-.32*thin),0.,1.)*(1.-.65*thin),0.,0.,0.);`,
  },
};
// What a view with `painted` adds to a layer: functions, and how they change the colour.
const paintings = {
  detail: { functions: paintedShallows, change: 'if (color.g < .5) color.g = max(color.g,.17*shallows(degreesOf(place)));' },
  weather: { functions: paintedWeather, change: 'color = weatherAt(degreesOf(place),color.r);' },
};
const pass = (body, painting) => `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D first;
uniform sampler2D second;
${earthGlobe}
${earthSheet}
// The grey planes of a sheet: light, water and the two slopes in full size, below
// them the level in half size. Keep clear of the neighbouring plane.
float plane(float row) {
  float size = row < 4. ? 1. : .5;
  vec2 inside = clamp(uv,.002,.998);
  return texture(PLANES,vec2(size*inside.x,1.-(row+size*(1.-inside.y))/${planesHigh})).r;
}
vec2 degreesOf(vec2 place) { return (place-.5)*vec2(360.,180.); }
${painting?.functions ?? ''}
void main() {
  vec2 place = geography(globePoint(sheetSpot(uv),1.),0.);
  ${body}
  ${painting?.change ?? ''}
}`;

export const earthLayers = name => Object.keys(layers).map(layer => layer + ' layer of ' + name);
export const layerUniforms = Object.keys(layers).map(layer => layer + 'Layer');
const parse = key => {
  const [, layer, name] = /^(\w+) layer of (\w+)$/.exec(key) ?? [];
  return layer && { ...layers[layer], name, painting: earthViews[name].painted && paintings[layer] };
};
export const isLayer = key => !!parse(key);

// At full size a texel of the resting part is about one pixel of the widest
// film, a little more along the horizon.
const density = [1.75, 2.07];
export function sheetSize(view, limit) {
  const { across, down } = sheetBends(view.window);
  const [width, height] = [across * density[0], down * density[1]].map(size => size * view.disc.radius);
  const scale = Math.min(1, limit / Math.max(width, height));
  // The half-size planes and pictures need even sides.
  return [width, height].map(size => 4 * Math.round(size * scale / 4));
}

export async function fetchSheet(file) {
  const blob = await download(file);
  if (!window.createImageBitmap) return decodeImage(blob);
  return decodeBitmap(blob, { imageOrientation: 'flipY' });
}

// All of them, or none. One that came is of no use without the others.
async function fetchSheets(files) {
  const results = await Promise.allSettled(files.map(fetchSheet));
  const failed = results.find(({ status }) => status === 'rejected');
  if (!failed) return results.map(({ value }) => value);
  results.forEach(({ value }) => value?.close?.());
  throw failed.reason;
}

// The planes of a sheet lie below each other in one picture, this many sheets high.
const planesHigh = 4.5;
/** Which size of the sheets a graphics card can hold, as the end of their names. */
export function sheetEdition(view, { limit, card, constrained }) {
  const [width, height] = sheetSize(view, 4096);
  const longest = Math.max(width, planesHigh * height);
  if (!constrained && limit >= 4096 && longest <= card) return '';
  if (longest / 2 <= card) return '-half';
}

/** Everything a layer is drawn from, off the main thread. */
export async function decodeLayer(key, { limit, card, constrained }) {
  const { sheets, maps, name } = parse(key);
  const view = earthViews[name];
  const keep = (pictures, sharp) => ({ pictures, sharp, limit, close: () => pictures.forEach(picture => picture.close?.()) });
  if (sheets && view.sheets) {
    const edition = sheetEdition(view, { limit, card, constrained });
    try {
      if (edition !== undefined) return keep(await fetchSheets(sheets.map(sheet => `earth/${view.sheets}-${sheet}${edition}`)), true);
    } catch { /* The coarse maps still show the same coast. */ }
  }
  return keep(await Promise.all(maps.map(map => fetchMap(earthMap(`${map} of ${name}`), limit))), false);
}

/** The same layer from pictures that show nothing. */
export function blankLayer(key) {
  const { sheets, maps, name } = parse(key);
  const sharp = !!(sheets && earthViews[name].sheets);
  return { pictures:(sharp ? sheets : maps).map(() => new ImageData(64, 64)), sharp, limit:64, close() {} };
}

export function blank(gl, width, height, levels, format = gl.RGBA8) {
  const image = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.texStorage2D(gl.TEXTURE_2D, levels, format, width, height);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  return image;
}

function uploaded(gl, picture) {
  const image = blank(gl, picture.width, picture.height, 1);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  return image;
}

/** Brings the pictures of a layer to the card one band at a time, see gentle-upload.mjs. */
export async function layInBands(gl, layer, next) {
  if (!layer.pictures.every(isLarge)) return;
  const inputs = [];
  let complete = false;
  try {
    for (const picture of layer.pictures) {
      inputs.push(blank(gl, picture.width, picture.height, 1));
      if (!await uploadInBands(gl, inputs.at(-1), picture, next)) return;
    }
    complete = true;
  } finally {
    const { close } = layer;
    const discard = () => inputs.forEach(image => gl.deleteTexture(image));
    if (complete) Object.assign(layer, { inputs, close() { close(); discard(); } });
    else discard();
  }
}

/** Draw a layer. `clouds` is the cloud pattern of the film, already on the GPU. */
export function drawLayer(gl, compile, key, { pictures, inputs = pictures.map(picture => uploaded(gl, picture)), sharp, limit }, clouds) {
  const { fromSheets, fromMaps, sheets, name, painting } = parse(key);
  const body = sharp ? fromSheets : fromMaps;
  const drawing = compile(gl, pass(body, painting).replace('PLANES', sharp && sheets.indexOf('planes') === 1 ? 'second' : 'first'));
  gl.useProgram(drawing.program);
  (inputs.length ? inputs : [clouds]).forEach((image, slot) => {
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.uniform1i(gl.getUniformLocation(drawing.program, ['first', 'second'][slot]), slot);
  });
  if (painting) {
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, clouds);
    gl.uniform1i(gl.getUniformLocation(drawing.program, 'pattern'), 2);
  }
  aimAtEarth(gl, drawing, name);
  gl.activeTexture(gl.TEXTURE3);
  // Coarse maps do not fill the full sheet.
  const [width, height] = sheetSize(earthViews[name], sharp ? pictures[0].width : Math.min(limit, 2048));
  const layer = blank(gl, width, height, 1 + Math.floor(Math.log2(Math.max(width, height))));
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, layer, 0);
  gl.viewport(0, 0, width, height);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.deleteFramebuffer(target);
  inputs.forEach(image => gl.deleteTexture(image));
  gl.deleteProgram(drawing.program);
  return layer;
}

/** What the orbit's shader sees of them. */
export const layerLookups = `
${earthSheet}
${layerUniforms.map(uniform => `uniform sampler2D ${uniform};`).join('\n')}
// The same city light as in the detail layer, but twice as fine, and how much of it is in.
uniform sampler2D fineLamps;
uniform float lampsIn;
// Where a point of the ground was before the planet turned on by so many turns
// to the east and half turns to the north.
vec2 restingSpot(vec3 point,vec2 turned) {
  vec3 axis = vec3(earthRotation[0].y,earthRotation[1].y,earthRotation[2].y);
  vec3 east = cross(axis,point);
  vec3 north = cross(point,east)/max(.05,length(east));
  return onSheet(discSpot(normalize(point+6.2831853*turned.x*east+3.1415927*turned.y*north)));
}
`;
