import { away, axes, mirrorWays, sent, shown, viewAt } from './library-telescope-places.mjs';
import { waitForCard } from './card-pace.mjs';
import { createLibraryScene } from './library-telescope-scene.mjs';

// The telescope stands in one place and always looks the same way, nothing in the crater moves, and light simply adds up. So the
// browser draws the place once, as three plates: the whole crater, the middle of the way in and the slabs at its end, each finer than
// the one before. Red, green and blue of a plate are the light of all mirrors, the fourth value is what the stars add.
//
// For the sunrise a small stack tells how much of its light each place gets from each mirror, four mirrors to a layer.
// Its last layer is the line of daylight on the crater's outer rim, and how low the ridge towards the first mirrors stands, seen from each place.
//
// CLOSER goes from 0 (the whole crater) to 1 (a few slabs) and changes the look a little. Each plate has its own, and the film goes over from one to the next with it.
const steps = [{ closer:0, texel:.045 }, { closer:.25, texel:.017 }, { closer:Math.max(...shown.map(time => viewAt(time).closer)), texel:.012 }];
const [right, up, back] = axes, dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
/** Edge of a tile in texels of a plate. Tiles are drawn twice as fine. */
const tile = 200, stackWide = 800;
/** The stack is drawn in so many pieces beside each other, so that no step takes long. */
const pieces = 3;
/** The height over which a plate is moved exactly: the middle of the slabs. */
const level = .8;

/** The parts of the place that the film shows between two values of `closer`: middle and size, in kilometres of the picture. */
function seen(from, to) {
  const box = [1e9, 1e9, -1e9, -1e9];
  for (let time = shown[0]; time < shown[1]+.4; time += .1) {
    const { eye, wide, closer, outline } = viewAt(time), x = dot(right, eye), y = dot(up, eye), half = (outline ? .54 : .52)*wide; // The outline of before lies a little farther out.
    if (closer < from || closer > to) continue;
    [x-half, y-half*9/16, x+half, y+half*9/16].forEach((v, i) => { box[i] = i < 2 ? Math.min(box[i], v) : Math.max(box[i], v); });
  }
  return { middle:[(box[0]+box[2])/2, (box[1]+box[3])/2], size:[box[2]-box[0], box[3]-box[1]] };
}
const downscale = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D scene;
uniform vec2 used;
uniform float asLight; // 1: one number for all colours, as a root, so that eight bits are enough for it
void main() {
  color=texture(scene,uv*used);
  if (asLight > .5) color=vec4(sqrt(clamp(dot(color.rgb,vec3(.30,.59,.11)),0.,1.)));
}`;

/** `jobs` draw the plates step by step. Then `plates` and `stack` are there, and the scene behind them is gone. */
export function createPlates(gl, programs, small) {
  const scene = createLibraryScene(gl, programs, small), over = programs.ask(downscale), coarser = small ? 1.45 : 1, layers = Math.ceil(mirrorWays.length/4)+1;
  const plates = steps.map(({ closer, texel }, i) => {
    const { middle, size } = seen(i ? steps[i-1].closer+1e-6 : 0, i < 2 ? steps[i+1].closer : 1), fine = texel*coarser, tiles = size.map(s => Math.ceil(s/fine/tile));
    const eye = [0, 1, 2].map(k => right[k]*middle[0]+up[k]*middle[1]+back[k]*away), covers = tiles.map(n => n*tile*fine), fall = (eye[1]-level)/back[1];
    // The floor lies aslant, so of its depth more is seen than of its width. All slabs stand within 34 km of the crater's middle.
    const reach = .5*Math.hypot(covers[0], covers[1]/back[1])+1.6, shadows = reach < 34 ? { around:eye.map((e, k) => e-back[k]*fall), reach } : { around:[0, level, 0], reach:34 };
    return { closer, texel:fine, tiles, covers, eye, shadows, pixels:tiles.map(n => n*tile) };
  });
  const [whole] = plates, stackSize = [stackWide-stackWide%pieces, Math.round(stackWide*whole.covers[1]/whole.covers[0])], made = { plates, stack:null };
  const room = [2*tile, Math.max(2*tile, stackSize[1])], rough = {};
  function prepareRoom() {
    rough.picture = texture(gl.TEXTURE_2D, gl.RGBA16F, room, 1);
    rough.depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rough.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, ...room);
    rough.framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, rough.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rough.picture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rough.depth);
    rough.target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    made.stack = texture(gl.TEXTURE_2D_ARRAY, gl.RGBA8, [...stackSize, layers], 1);
  }
  function texture(kind, format, size, levels) {
    const picture = gl.createTexture();
    gl.bindTexture(kind, picture);
    gl[size.length > 2 ? 'texStorage3D' : 'texStorage2D'](kind, levels, format, ...size);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const side of ['S', 'T']) gl.texParameteri(kind, gl['TEXTURE_WRAP_'+side], gl.CLAMP_TO_EDGE);
    return picture;
  }
  /** Draws a part of a plate's view into the rough picture, SIZE large. */
  function drawRough(plate, part, size, texel, lit, day, rough_) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, rough.framebuffer);
    gl.viewport(0, 0, ...size);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, ...size);
    scene.draw({ eye:plate.eye, look:axes.flat(), lens:[2*away/plate.covers[0], 2*away/plate.covers[1], away-250, away+250], part, texel, closer:plate.closer, rough:rough_ }, lit, day);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, rough.target);
  }
  /** Brings the rough picture into the bound target. */
  function bringOver(size, viewport, asLight) {
    const { program } = over;
    gl.viewport(...viewport);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, rough.picture);
    gl.uniform1i(gl.getUniformLocation(program, 'scene'), 0);
    gl.uniform2f(gl.getUniformLocation(program, 'used'), size[0]/room[0], size[1]/room[1]);
    gl.uniform1f(gl.getUniformLocation(program, 'asLight'), asLight);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    waitForCard(gl, !asLight);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function drawTile(plate, x, y) {
    const [across, high] = plate.tiles, size = [2*tile, 2*tile];
    drawRough(plate, [across, high, across-1-2*x, high-1-2*y], size, plate.texel/2, sent, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, plate.picture, 0);
    bringOver(size, [x*tile, y*tile, tile, tile], 0);
  }
  /** One value of the stack in one of the PIECES: what mirror I gives, or, after the last, the daylight on the rim and the height of the ridge. */
  function drawShare(i, piece) {
    const more = i-mirrorWays.length, layer = more < 0 ? i >> 2 : layers-1, channel = more < 0 ? i & 3 : more, size = [stackSize[0]/pieces, stackSize[1]];
    drawRough(whole, [pieces, 1, pieces-1-2*piece, 0], size, whole.covers[0]/stackSize[0], sent.map((s, k) => k === i ? s : 0), [1, -1][more] ?? 0, true);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, made.stack, 0, layer);
    gl.colorMask(...[0, 1, 2, 3].map(k => k === channel));
    bringOver(size, [piece*size[0], 0, ...size], 1);
    gl.colorMask(true, true, true, true);
  }
  function clearRoom() {
    scene.release();
    for (const framebuffer of [rough.framebuffer, rough.target]) gl.deleteFramebuffer(framebuffer ?? null);
    gl.deleteRenderbuffer(rough.depth ?? null);
    gl.deleteTexture(rough.picture ?? null);
  }
  const jobs = [...scene.jobs, prepareRoom, ...plates.flatMap(plate => [
    () => { plate.picture = texture(gl.TEXTURE_2D, gl.RGBA16F, plate.pixels, 1+Math.floor(Math.log2(Math.max(...plate.pixels)))); },
    ...mirrorWays.map((_, i) => () => scene.castShadow(i, plate.shadows.around, plate.shadows.reach)),
    ...plate === whole ? Array.from({ length:(mirrorWays.length+2)*pieces }, (_, n) => () => drawShare(Math.floor(n/pieces), n%pieces)) : [],
    ...Array.from({ length:plate.tiles[0]*plate.tiles[1] }, (_, n) => () => drawTile(plate, n%plate.tiles[0], Math.floor(n/plate.tiles[0]))),
    () => { gl.bindTexture(gl.TEXTURE_2D, plate.picture); gl.generateMipmap(gl.TEXTURE_2D); },
  ]), () => { clearRoom(); made.finished = true; }];
  return Object.assign(made, {
    jobs,
    release() {
      if (!made.finished) clearRoom();
      for (const picture of [...plates.map(p => p.picture), made.stack]) gl.deleteTexture(picture ?? null);
    },
  });
}

/** Where the picture of a camera at EYE, WIDE kilometres wide, lies on a plate: a matrix (by columns) from places of the picture (0 to 1) to those of the plate. Exact for everything at the height of the slabs. */
export function placeOn(plate, eye, wide) {
  const column = (x, y, one) => {
    // A way out of the camera, and where it meets that height, both times without dividing by it.
    const way = [0, 1, 2].map(k => right[k]*x+up[k]*y-back[k]*away*one), from = way.map((w, k) => eye[k]*way[1]+w*(level-eye[1])-plate.eye[k]*way[1]);
    const depth = -dot(from, back), u = away*dot(from, right)/plate.covers[0], v = away*dot(from, up)/plate.covers[1];
    return [u+.5*depth, v+.5*depth, depth];
  };
  const a = column(wide, 0, 0), b = column(0, wide*9/16, 0), c = column(0, 0, 1), middle = c.map((v, k) => v-.5*a[k]-.5*b[k]), size = Math.abs(c[2]);
  return [...a, ...b, ...middle].map(v => v/size);
}
/** Which two plates the film shows at a value of `closer`, and how far it has gone over to the second. */
export function platesAt(closer) {
  const first = closer < steps[1].closer ? 0 : 1;
  return { first, second:first+1, over:(closer-steps[first].closer)/(steps[first+1].closer-steps[first].closer) };
}
