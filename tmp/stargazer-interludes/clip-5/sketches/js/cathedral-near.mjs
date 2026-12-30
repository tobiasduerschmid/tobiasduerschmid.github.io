import { uniformLocation } from '/js/voidbound/shader-program.mjs';
import { starVertex, starShader, mirrorVertex, mirrorShader, boneVertex, boneShader, boneMapShader, nightShader, lightVertex, lightShader, gasVertex, gasShader, fringeVertex, fringeShader, dustVertex, dustShader, smallerShader, filmShader, faceShader, worldShader, frameVertex, clipped } from './cathedral-near-shaders.mjs';
import { cornerSize, cross, frames, lights, mirrors, parts, plus, dot, level, rows, scaled, starSize, templates, unit } from '/js/voidbound/cathedral-shape.mjs';
import { machines, nearShapes, nearSize } from './cathedral-near-shape.mjs';
import { piecesMost, stretched } from '/js/voidbound/cathedral-stretch.mjs';
import { cubeOf, paintStar, starPrograms } from './cathedral-near-star.mjs';
import { createLedger } from '/js/voidbound/gl-ledger.mjs';
import { sharedHeavens, skyShader, wholeSkyShader } from '/js/voidbound/two-skies-heavens.mjs';

// The star in its shell from near. A copy of cathedral.mjs of the game for clip 5, with the same building, light and interface: what was approved is not changed there. New here are the shapes of cathedral-near-shape.mjs, a
// fringe and two great arches of gas on the star, and MASTER, for pictures that may take their time. The state of the work is in cathedral-near-notes.md.
//
// The star in its shell, for any camera: from outside and inside, from afar and from close by. How is written over `createCathedral`. The whole ball takes 3 ms
// in a picture 1920 wide and 5 ms in one 3456 wide; many large mirrors close by, each with a picture of its own, up to 12 and 15 ms.
//
// The skeleton is geometry in three degrees of fineness, chosen for each part by its size in the picture. The mirrors are triangles that the card turns. What a mirror shows is looked up: the star and the night
// where they are, and the skeleton in a cube that is painted once, as the star sees it.

/** Two triangles after each other mostly are the halves of one face. Then they share two corners, and the card works each out only once. */
function shared(corners) {
  const n = cornerSize, count = corners.length/n, own = new Float32Array(corners.length), order = new Uint32Array(count), same = (i, j) => { for (let k=0; k<n; k++) if (corners[i*n+k] !== corners[j*n+k]) return false; return true; };
  let kept = 0;
  for (let i=0; i<count; i++) {
    const half = i%3, first = i-half-3;
    let found = -1;
    if (first >= 0) for (let j=first; j<first+3 && found < 0; j++) if (same(i, j)) found = order[j];
    if (found < 0) { own.set(corners.subarray(i*n, i*n+n), kept*n); found = kept++; }
    order[i] = found;
  }
  return { own:own.subarray(0, kept*n), order };
}
/** Corners of the approved shapes with the four numbers that the near ones have besides, see cathedral-near-shape.mjs. */
function widened(own) {
  const count = own.length/cornerSize, out = new Float32Array(count*nearSize);
  for (let i=0; i<count; i++) { const from = i*cornerSize, to = i*nearSize; for (let k=0; k<cornerSize; k++) out[to+k] = own[from+k]; const code = own[from+9]; out[to+9] = code%4+8*Math.floor(code/4); out[to+15] = own[from+11]*own[from+10]; }
  return out;
}
const partNumbers = { arch:1, rose:2, girder:3, hub:4, machine:5 };
const inner = new Set(['rib','boss']), hearts = frames.map(({ corners:c }) => scaled(plus(plus(c[0], c[1]), c[2]), 1/3));
const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x-a)/(b-a))); return t*t*(3-2*t); };
/** How much of the light of the star comes out between mirrors that are OPENED so far. */
const shines = opened => .07+.93*soft(0, .03, opened);
const quarter = Math.PI/2, sides = [0, 1, 2, 3, 4, 5], cubeSize = { heat:2048, bones:1536 }, each = rows*rows;
/** A mirror wider than so much of a picture 1600 wide shows a true second picture of the shell, but never more of them than these. */
const nearFrom = 60, nearMost = 28, largest = 8, framesMost = 16;
/** Mirrors that are turned less than this lie in one plane, and none points beside where it should. */
const inPlane = .0015, grainsOfDust = 420;
/** So wide the great chord of an arch may be, in a picture 1600 wide, before it needs the finer shapes. */
const finer = { arch:[4.8, 20, 15], rose:[3.2, 20, 12], girder:[1.8, 20, 15], hub:[1.8, 20, 14], machine:[0, 0, 7], rib:[1.8, 9, 1e9], boss:[1.8, 9, 1e9], rail:[12, 34, 1e9] }, chord = .0092;
const straight = [1, 0, 0, 0, 1, 0, 0, 0, 1], ball = (() => { const out = [], N = 96, M = 192, p = (i, j) => { const a = Math.PI*i/N, b = 2*Math.PI*j/M; return [Math.sin(a)*Math.cos(b), Math.cos(a), Math.sin(a)*Math.sin(b)]; }; for (let i=0; i<N; i++) for (let j=0; j<M; j++) out.push(...p(i, j), ...p(i+1, j+1), ...p(i+1, j), ...p(i, j), ...p(i, j+1), ...p(i+1, j+1)); return new Float32Array(out); })();
/** Arches of gas, strewn over the star. */
/**
 * How an arch of gas lives, at so many SECONDS: how high it stands, and how brightly it glows. It wells up out of the star, stands for a while, and falls back. Each has its own pace, and rests in between.
 */
const lively = 1;
const livesAt = ({ own, late }, seconds) => {
  const lasts = 15+9*own, at = ((seconds/lasts+late)%1+1)%1, rises = soft(0, .42, at), falls = soft(.72, 1, at);
  return { high:.35+(.65+1.15*lively*own)*rises*(1-falls), bright:.45+(.55+.9*lively)*soft(.04, .34, at)*(1-soft(.62, .96, at)) };
};
const arches = Array.from({ length:34 }, (_, i) => { const y = 1-2*(i+.5)/34, a = 2.39996*i, r = Math.sqrt(1-y*y), foot = [r*Math.cos(a), y, r*Math.sin(a)], one = unit(cross(foot, [.3, .9, .2])), t = 1.7*i*i, own = (i*.618)%1; return { foot, along:plus(scaled(one, Math.cos(t)), cross(foot, one), Math.sin(t)), size:[.038+.046*own, .026+.050*((i*.381)%1)**1.3], own, late:(i*.7549)%1 }; });
/** Three great ones stand for a long time. Each is at the edge of the star for one of the views from which it was looked at: the last picture, the ships that leave, and the ball from the front. */
const greatArches = [
  { foot:[0.9802, -0.1209, -0.1567], along:[0.0705, 0.9532, -0.2941], size:[.056, .088], own:.66, late:0 },
  { foot:[.0905, -.9687, -.2313], along:[.8035, -.0662, .5917], size:[.066, .076], own:.31, late:.4 },
].map(one => ({ ...one, great:true }));
/** Which way the six sides of a cube look: right, up and ahead, as the card counts them. */
const cubeLooks = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]];

/**
 * A painter like the others: `advance()` prepares it step by step and says when it is ready, `draw(seconds, textures, state)` paints on the target that is bound, `release()` gives everything back.
 * STATE, in the frame of cathedral-shape.mjs (the star in the middle, the radius of the shell is 1, +Y the pole from whose side open mirrors are seen from their edges):
 *   eye; look, [right, up, ahead]; focal and middle [x, y up] in a picture 1600 wide; closest, how near the nearest thing may be (it is guessed otherwise);
 *   shut, 0 open to 1 shut, for all mirrors at once; aim, [which, how far], one mirror that is turned in a way of its own while all stand open;
 *   sky, nine numbers that turn a way in this frame into one in the frame of two-skies-heavens.mjs; world, [x, y, radius, width of its air] of a blue world in the picture, and lit, from where it is lit;
 *   guest, { at, reach, draw(view) }, for something that another painter draws among it, such as the probe: `draw` is called once for the picture and once for each near mirror that sees the guest, with VIEW
 *   { eye, look, focal, middle, high, nearest, cutAway }. Depth is that of `put` in cathedral-shaders.mjs, colours go through `packing`, and in a mirror dot(cutAway, [place, 1]) < 0 has to be left out;
 *   vague, true if near mirrors shall not show their surroundings exactly; calm, 0 to 1, how much of the mirrored star goes out as soon as the mirrors begin to turn, for a fast count that would flash otherwise; hides, the numbers of mirrors that are left out; dust, [[box, much], …], glowing dust around the camera, see dustVertex in cathedral-shaders.mjs; stretch, { at, frame, by, flat, tall, omits:{ arches, roses }, oneStar }: the ground around a place is drawn wider, up to twelve times, see cathedral-stretch.mjs; seamWay, [place, way]: the line between shut mirrors that shines most;
 *   alone, for the ball alone on a square of so many pixels, with how much it covers in alpha; detail, below 1 for coarser shapes;
 *   and the look, see `looks`: among it face, 0 for a star with an even face, on which `enliven` lays a living one, matte, 1 if the mirrors shall not be known as such and show no image of anything, ribs, how strongly the star lights the skeleton for an eye inside, grain, how much darker the dark places of the star are, glows, how much hot metal and gas glow red, hems, above 1 for near mirrors that have to stand out before the star: up to about 3 the sides of their edge that the light strikes get a fine golden gleam and a dark groove inside it, patches, the finest level at which the star's face is read, up to about 5, so that only its large dark and bright places stay, and seams, how strongly the light inside burns in the gaps between shut mirrors, up to about 8.
 */
export const looks = { starGain:.85, eyes:1, nights:1, corona:.22, halo:.40, drown:.6, skyIn:.8, shimmer:1, flash:1, ember:1.6, warmth:.55, cool:1.8, lamps:1.6, ribs:1, seams:0, hems:1, glows:1.5, grain:1, patches:0, glowing:.095, exposure:1, vignette:.4, thinnest:.9, behind:3.34, matte:0, face:1 };
/**
 * The night of the film. Another one can stand in the mirrors: SHADER has `vec3 skyAll(vec3 way, float blur)` and the uniforms `eyes` and `behind`, `give(pass, width, eyes)` hands it to a pass, and `prepare` makes it.
 */
const night = (gl, compile, light, small) => { let heavens; return { shader:skyShader+wholeSkyShader, *prepare() { heavens = sharedHeavens(gl, compile, light, { smaller:small }); yield; yield* heavens.paint(); }, give:(...all) => heavens.give(...all), release:() => heavens?.release() }; };
/** FAR is for a ball that is never large in the picture: what is painted once is coarser then. */
export function createCathedral(gl, compile, { small = false, far = false, sky:made, master = false } = {}) {
  const fromAfar = far;
  const kept = createLedger(gl), floats = !!gl.getExtension('EXT_color_buffer_float'), light = floats ? gl.R11F_G11F_B10F : gl.RGBA8, clear = floats ? gl.RGBA16F : gl.RGBA8, heavens = made ?? night(gl, compile, light, small), coarser = far ? 4 : small ? 2 : 1, finest = { heat:cubeSize.heat/coarser, bones:cubeSize.bones/Math.min(3, coarser) };
  const place = (pass, name) => uniformLocation(gl, pass, name);
  const passes = kept.keep(() => Object.fromEntries(Object.entries({ star:[starShader, starVertex], mirror:[mirrorShader, mirrorVertex], bone:[boneShader, boneVertex], night:[nightShader, frameVertex], lamp:[lightShader, lightVertex], gas:[gasShader, gasVertex], fringe:[fringeShader, fringeVertex], dust:[dustShader, dustVertex], smaller:[smallerShader, frameVertex], film:[filmShader, frameVertex], ...far ? { face:[faceShader, frameVertex] } : {}, ...far ? {} : { world:[worldShader, frameVertex], starIn:[starShader, starVertex, true], mirrorIn:[mirrorShader, mirrorVertex, true], boneIn:[boneShader, boneVertex, true] }, ...starPrograms, boneMap:[boneMapShader, boneVertex] }).map(([name, [source, vertices, cuts]]) => [name, compile(gl, clipped(source.replace('SKY', heavens.shader), cuts), vertices)])));
  for (const [name, pass] of Object.entries(passes)) if (!pass) throw new Error(`Cathedral unavailable: ${name}`);
  let steps, ready = false, translated = 0, face, bones, shapes, placed, starBall, plates, some, lamps, wideLamps, empty, room, laid;

  function set(pass, values, names = Object.keys(values)) {
    for (const name of names) {
      const at = place(pass, name);
      if (at === null) continue;
      const value = values[name];
      if (typeof value === 'number') gl.uniform1f(at, value);
      else if (value.length === 9) gl.uniformMatrix3fv(at, false, value);
      else gl[`uniform${value.length}fv`](at, value);
    }
  }
  /** A buffer with DATA whose numbers go in groups of SIZES to the inputs from FIRST on. */
  function lay(data, sizes, first = 0, each = 0, use = gl.STATIC_DRAW) {
    const buffer = gl.createBuffer(), stride = 4*sizes.reduce((a, b) => a+b); let o = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, use);
    sizes.forEach((n, i) => { gl.enableVertexAttribArray(first+i); gl.vertexAttribPointer(first+i, n, gl.FLOAT, false, stride, o); gl.vertexAttribDivisor(first+i, each); o += 4*n; });
    return buffer;
  }

  for (const { settled } of Object.values(passes)) settled?.then(() => { translated++; });
  const waits = Object.values(passes).filter(({ settled }) => settled).length;
  function *preparing() {
    yield;
    empty = gl.createVertexArray();
    // The shapes, and room for where they stand.
    const made = yield* templates();
    shapes = {}; placed = {};
    const near = yield* nearShapes(master), all = Object.fromEntries(Object.entries(made).map(([name, list]) => [name, list.map(corners => { const { own, order } = shared(corners); return { own:widened(own), order }; })]));
    for (const [name, shape] of Object.entries(near)) (all[name] ??= [])[3] = shape;
    const standing = { ...parts, machine:machines };
    for (const [name, list] of Object.entries(all)) shapes[name] = list.map(({ own, order }) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); lay(own, [3, 3, 3, 4, 4]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW); const most = standing[name].length*(name === 'girder' ? piecesMost : 1), where = lay(most*48, [3, 3, 3, 3], 5, 1, gl.DYNAMIC_DRAW); return { vao, where, count:order.length, list:new Float32Array(most*12) }; });
    yield;
    const own = (data, sizes, each) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const buffer = lay(data, sizes, 0, each); return { vao, buffer, count:data.length/sizes.reduce((a, b) => a+b) }; };
    starBall = own(ball, [3], 0); plates = own(mirrors, [3, 3, 3, 1], 1); some = own(mirrors, [3, 3, 3, 1], 1); lamps = own(lights, [4], 1); wideLamps = own(lights, [4], 1);
    gl.bindVertexArray(null);
    yield;
    // How hot the star is, in bands, for the film goes on meanwhile.
    face = yield* paintStar(gl, finest.heat, name => gl.useProgram(passes[name].program), (name, uniform) => place(passes[name], uniform));
    const frame = gl.createFramebuffer();
    yield* skeletonSeen(frame);
    gl.deleteFramebuffer(frame);
    yield* heavens.prepare();
  }
  /** Paints the cube `bones`. */
  function *skeletonSeen(frame) {
    const size = finest.bones, dense = gl.createFramebuffer(), colour = gl.createRenderbuffer(), depth = gl.createRenderbuffer(), pass = passes.boneMap;
    bones = cubeOf(gl, size, gl.RGBA8);
    for (const [it, format, onto] of [[colour, gl.RGBA8, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, it); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, format, size, size); gl.bindFramebuffer(gl.FRAMEBUFFER, dense); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, onto, gl.RENDERBUFFER, it); }
    for (const side of sides) {
      const look = cubeLooks[side], cam = { from:[0, 0, 0], look:look.flat(), lens:[800, 800, 0, 0], nearest:.8, pixelAt:2/size, thinnest:1, ball:[0, 0, 0, 1], bow:[1, 0, 1], grows:[1, 2, 1e9, 1e6], slender:1 };
      gl.bindFramebuffer(gl.FRAMEBUFFER, dense);
      gl.viewport(0, 0, size, size);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(pass.program);
      set(pass, cam);
      // First the girders alone, for the shadows they throw, then the arches alone, for mirrors that look out, then everything, for those that look across.
      for (const [names, mask] of [[['girder','hub'], [true, false, false, false]], [['arch','rose'], [false, true, false, false]], [['arch','rose','girder','hub'], [false, false, true, true]]]) {
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.colorMask(...mask);
        for (const name of names) skeleton(name, 1, parts[name]);
      }
      gl.colorMask(true, true, true, true);
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, dense);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X+side, bones, 0);
      gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      yield;
    }
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, bones);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.deleteFramebuffer(dense); gl.deleteRenderbuffer(colour); gl.deleteRenderbuffer(depth);
    yield;
  }
  /** Draws all of SOME, parts of the kind NAME, as fine as FINENESS says. */
  function skeleton(name, fineness, some) {
    if (!some.length) return;
    const it = shapes[name][fineness];
    some.forEach((one, i) => it.list.set(one.place, 12*i));
    gl.bindVertexArray(it.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, it.where);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, it.list, 0, 12*some.length);
    gl.drawElementsInstanced(gl.TRIANGLES, it.count, gl.UNSIGNED_INT, 0, some.length);
  }

  /** Programs that the card translates in the background are waited for, except in a HURRY. */
  function advance(hurry = false) {
    if (ready) return true;
    if (!hurry && !steps && translated < waits) return false;
    const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT);
    steps ??= preparing();
    ready = !!kept.keep(() => steps.next()).done;
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(...view);
    return ready;
  }

  /** The sheets for a picture of this size: one with four samples, the same taken together, and the small ones for the glow. */
  function roomFor(width, height, format) {
    if (room?.width === width && room.height === height && room.format === format) return room;
    room?.made.release();
    const made = createLedger(gl), samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    made.keep(() => {
      const texture = (w, h, levels, format = light) => { const image = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, image); gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h); for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value); return image; };
      const onto = (image, level = 0) => { const frame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, level); return frame; };
      gl.activeTexture(gl.TEXTURE0);
      const dense = gl.createFramebuffer();
      for (const [kind, where] of [[format, gl.COLOR_ATTACHMENT0], [gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT]]) { const it = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, it); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, kind, width, height); gl.bindFramebuffer(gl.FRAMEBUFFER, dense); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, where, gl.RENDERBUFFER, it); }
      const whole = texture(width, height, 1, format), w = 480, h = Math.round(480*height/width), glow = texture(w, h, 5), half = texture(960, 2*h, 1);
      room = { width, height, format, made, dense, whole, together:onto(whole), half, halfOnto:onto(half), glow, w, h, glowOnto:[0, 1, 2, 3, 4].map(k => onto(glow, k)) };
    });
    return room;
  }
  /** Says whether a ball with the middle P and the radius R is in the picture, or in its part WITHIN [left, low, right, high], and not BEHIND a plane. */
  function seer({ eye, look:[right, up, ahead], focal, middle, within:[left, low, far, high], behind }) {
    const sides = [[right, middle[0]-left], [scaled(right, -1), far-middle[0]], [up, middle[1]-low], [scaled(up, -1), high-middle[1]]].map(([way, edge]) => unit(plus(scaled(way, focal), ahead, edge)));
    // It is asked ten thousands of times for a picture, so it is written out in numbers.
    const [[ax, ay, az], [bx, by, bz], [cx, cy, cz], [dx, dy, dz]] = sides, [ex, ey, ez] = eye, [fx, fy, fz] = ahead, [gx, gy, gz, g] = behind ?? [0, 0, 0, 1];
    return ([px, py, pz], r) => { const x = px-ex, y = py-ey, z = pz-ez; return x*fx+y*fy+z*fz > -r && x*ax+y*ay+z*az > -r && x*bx+y*by+z*bz > -r && x*cx+y*cy+z*cz > -r && x*dx+y*dy+z*dz > -r && px*gx+py*gy+pz*gz+g > -r; };
  }
  /** Which parts are in the picture, and how fine each has to be: { arch:[[…], […], […]], … }. */
  function chosen({ layout, vaulted, eye, look, focal, middle, high, hides, detail, least = 0, within = [-800, -high, 800, high], behind }) {
    const out = {}, sees = seer({ eye, look, focal, middle, within, behind });
    const eyeSquared = dot(eye, eye);
    for (const [name, list] of Object.entries(layout.parts)) {
      // The vault is for whoever is inside. From outside its near half would stand between us and the edge of the star, and its far half would blur the figure of the arches.
      if (inner.has(name) && !vaulted) continue;
      // The rails are for whoever looks through the open mirrors from outside. Inside, our mirror stands alone, and from afar they would only lie over the star as a hatching.
      if (name === 'rail' && (vaulted || fromAfar)) continue;
      const by = out[name] = [[], [], [], []];
      for (const one of list) {
        const r = one.reach;
        if (!sees(one.middle, r)) continue;
        const to = plus(one.middle, eye, -1), far = Math.hypot(...to);
        if (r*focal < least*far) continue;
        // Only parts beyond the star or shut shell can be hidden behind it.
        if (layout.hides) {
          const b = dot(eye, scaled(to, 1/far));
          if (b < 0 && far > -b && Math.sqrt(Math.max(0, eyeSquared-b*b))+r < hides) continue;
        }
        // One that is drawn out long is as near as its nearest place.
        const wideIs = detail*chord*focal/Math.max(.02, one.spots ? Math.min(...one.spots.map(p => Math.hypot(p[0]-eye[0], p[1]-eye[1], p[2]-eye[2])))-.1 : far-r);
        const [one_, two, three] = finer[name];
        // A machine is there or not.
        if (name === 'machine') { if (wideIs > three) by[3].push(one); continue; }
        by[wideIs >= three ? 3 : wideIs < one_ ? 0 : wideIs < two ? 1 : 2].push(one);
      }
    }
    return out;
  }

  const usual = { layouts:[{ parts:{ ...parts, machine:machines }, ball:[0, 0, 0, 1], bow:[1, 0, 1], hides:true }], fields:[] };
  /** How everything lies for STRETCH. It is kept, for mostly it is the same as in the last picture. */
  function layFor(stretch) {
    if (!stretch || stretch.by <= 1.0001) return usual;
    const key = [...stretch.at, stretch.frame, stretch.by, stretch.flat, stretch.tall, stretch.omits?.arches, stretch.omits?.roses].join();
    if (laid?.key !== key) { laid = Object.assign(stretched(stretch), { key }); gl.bindBuffer(gl.ARRAY_BUFFER, wideLamps.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, laid.lights); }
    return laid;
  }
  /** Tells a pass which lattice of mirrors comes, or that they come from the list. ONLY is a part of it, [first i, first j, how many of each]. */
  function setGrid(pass, field, only) {
    gl.uniform4f(place(pass, 'oneStar'), ...field && oneStar ? [...oneStar, 1] : [0, 0, 0, 0]);
    const [i, j, , nj] = only ?? (field ? [field.i0, field.j0, field.ni, field.nj] : [0, 0, 0, 0]);
    gl.uniform4i(place(pass, 'grid'), i, j, nj, field ? 1 : 0);
    if (!field) return;
    gl.uniform3fv(place(pass, 'gridAt'), field.from); gl.uniform3fv(place(pass, 'gridU'), field.u); gl.uniform3fv(place(pass, 'gridV'), field.v);
    gl.uniform4fv(place(pass, 'bounds'), field.bounds.flat());
  }
  /** From where all mirrors of the wide field see the star in the picture that is drawn, if they do. */
  let oneStar;
  const mostAtOnce = mirrors.length/10;
  let hidden = [];
  /** Leaves out the mirrors with these numbers. Their own number is below 0 on the card then. */
  function hide(numbers) {
    if (numbers.join() === hidden.join()) return;
    for (const { buffer } of [plates, some]) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); for (const [list, gone] of [[hidden, false], [numbers, true]]) for (const i of list) gl.bufferSubData(gl.ARRAY_BUFFER, 40*i+36, new Float32Array([gone ? -1 : mirrors[10*i+9]])); }
    hidden = [...numbers];
  }

  /** The mirrors that are large in the picture: which, a place in each, the way it looks at us, and the part of the picture where it is. */
  function nearOnes({ lies, eye, look:[right, up, ahead], focal, middle, high, swing, aim }) {
    const found = [], reaches = .020*focal/nearFrom, sees = seer({ eye, look:[right, up, ahead], focal, middle, within:[-800, -high, 800, high] });
    // Shut, the mirrors of a frame are one plane, and one picture does for all of them. So whole frames show it, far out, and no border between near and far is seen.
    /** The part of the picture that some corners take, or all of it if one of them is behind us. */
    const boxOf = corners => {
      const box = [800, high, -800, -high];
      for (const corner of corners) { const to = plus(corner, eye, -1), z = dot(to, ahead); if (z < 1e-4) return [-800, -high, 800, high]; const x = dot(to, right)*focal/z+middle[0], y = dot(to, up)*focal/z+middle[1]; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
      return [Math.max(-800, box[0]), Math.max(-high, box[1]), Math.min(800, box[2]), Math.min(high, box[3])];
    }, some_ = within => within[0] < within[2] && within[1] < within[3];
    if (swing < inPlane) {
      const wide = .0178*focal/9;
      for (const it of lies.fields) {
        const high_ = dot(plus(eye, it.from, -1), it.out);
        if (high_ < 1e-5 || !sees(it.heart, it.reach) || Math.hypot(...plus(it.heart, eye, -1))-it.reach > wide*(it.small ? 1 : 4)) continue;
        const within = boxOf(it.corners);
        if (some_(within)) found.push({ field:it, which:0, many:Math.min(mostAtOnce, 2*it.ni*it.nj), p:it.from, n:it.out, within, size:it.own ? 1e9 : (within[2]-within[0])*(within[3]-within[1]) });
      }
      if (lies.fields.length) return found.sort((a, b) => b.size-a.size).slice(0, framesMost);
      frames.forEach(({ corners:c }, f) => {
        const heart = hearts[f], m = unit(cross(plus(c[1], c[0], -1), plus(c[2], c[0], -1))), far = Math.hypot(...plus(heart, eye, -1)), n = scaled(m, dot(plus(eye, heart, -1), m) < 0 ? -1 : 1), seen = Math.abs(dot(m, plus(eye, heart, -1)))/far;
        if (far-.17 > wide || !sees(heart, .17) || dot(plus(eye, heart, -1), n) < 1e-5) return;
        const within = boxOf(c);
        if (some_(within)) found.push({ which:f*each, many:each, p:scaled(heart, level), n, within, size:(within[2]-within[0])*(within[3]-within[1])*(.2+seen) });
      });
      return found.sort((a, b) => b.size-a.size).slice(0, framesMost);
    }
    /** One mirror with its middle P, that lies along, out and side when shut and is turned by TURN. IT says how to draw it. */
    function look_(it, corners, p, far, { along, out, side }, turn, own) {
      const wide = .0178*focal/far;
      if (wide < nearFrom) return;
      const way = plus(scaled(side, Math.cos(turn)), out, Math.sin(turn)), beside = k => { const v = own*k; return v-Math.floor(v)-.5; }, across = cross(way, along), flat = dot(across, plus(eye, p, -1)) < 0 ? scaled(across, -1) : across;
      const seen = wide*Math.abs(dot(flat, unit(plus(eye, p, -1))));
      if (seen < 5) return;
      const within = boxOf(corners.map(corner => { const v = plus(corner, p, -1); return plus(plus(p, along, dot(v, along)), way, dot(v, side)); }));
      if (!some_(within)) return;
      const astray = .004*soft(inPlane, .25, swing);
      // As in the shader, each points a few minutes of arc beside where it should. The way across is that of the shader's own normal.
      found.push({ ...it, p, n:unit(plus(plus(flat, along, astray*beside(911)), across, astray*beside(577))), within, size:wide*seen });
    }
    for (const it of lies.fields) {
      if (!it.small || Math.abs(dot(plus(eye, it.from, -1), it.out)) > reaches || Math.hypot(...plus(it.heart, eye, -1)) > reaches+it.reach) continue;
      const [i, j] = it.numbers(eye).map(Math.round), n = Math.ceil(1.3*reaches/Math.hypot(...it.u)), P = (a, b) => plus(plus(it.from, it.v, a), it.u, b);
      for (let a = Math.max(it.i0, i-n); a < Math.min(it.i0+it.ni, i+n); a++) for (let b = Math.max(it.j0, j-n); b < Math.min(it.j0+it.nj, j+n); b++) for (const down of [0, 1]) {
        const corners = down ? [P(a, b+1), P(a+1, b), P(a+1, b+1)] : [P(a+1, b), P(a, b), P(a, b+1)], p = scaled(plus(plus(corners[0], corners[1]), corners[2]), 1/3), far = Math.hypot(...plus(p, eye, -1));
        if (far > reaches || !sees(p, .012) || !corners.every(it.inside)) continue;
        // Its own number is not known here, so in a wide field none of them points beside where it should, see `astray`.
        look_({ field:it, which:2*((a-it.i0)*it.nj+b-it.j0)+down, at:[a, b] }, corners, p, far, it, swing, .5);
      }
    }
    if (lies.fields.length) return found.sort((a, b) => b.size-a.size).slice(0, nearMost);
    if (Math.abs(Math.hypot(...eye)-1) > reaches) return found;
    hearts.forEach((heart, f) => {
      if (Math.hypot(...plus(heart, eye, -1)) > reaches+.18 || !sees(heart, .18)) return;
      for (let which = f*each; which < (f+1)*each; which++) {
        if (hidden.includes(which)) continue;
        const at = k => [mirrors[10*which+k], mirrors[10*which+k+1], mirrors[10*which+k+2]], p = [0, 1, 2].map(k => (mirrors[10*which+k]+mirrors[10*which+3+k]+mirrors[10*which+6+k])/3), far = Math.hypot(p[0]-eye[0], p[1]-eye[1], p[2]-eye[2]);
        if (far > reaches || !sees(p, .012)) continue;
        const corners = [at(0), at(3), at(6)];
        const along = unit(plus(corners[2], corners[1], -1)); let out = unit(cross(along, plus(corners[0], scaled(plus(corners[1], corners[2]), .5), -1))); if (dot(out, p) < 0) out = scaled(out, -1);
        look_({ which }, corners, p, far, { along, out, side:cross(out, along) }, which === aim[0] ? aim[1] : swing, mirrors[10*which+9]);
      }
    });
    return found.sort((a, b) => b.size-a.size).slice(0, nearMost);
  }

  function draw(seconds, textures, { eye, look, focal, middle = [0, 0], closest, shut = 0, aim:own_ = [-1, 0], sky = straight, alone, detail = 1, guest, vague = false, calm = 0, hides = [], dust = [], stretch, seamWay = [[0, 0, 0], [0, 0, 0]], world, lit = [.5, 1], ...own }) {
    while (!advance(true));
    hide(hides);
    oneStar = stretch?.oneStar;
    const [wide, tall] = alone ? [alone, alone] : [gl.drawingBufferWidth, gl.drawingBufferHeight], target = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT), at = roomFor(wide, tall, alone ? clear : light), l = { ...looks, ...own };
    const high = 800*tall/wide, stands = Math.hypot(...eye), outside = stands > 1, swing = quarter*(1-shut), opened = Math.sin(swing), nearest = closest ?? (stands > 1.2 ? (stands-1.06)*.9 : stands < .85 ? .1 : .001);
    const lies = layFor(far ? undefined : stretch), wideField = lies.fields.length > 0, [right, up, ahead] = look, warm = plus(plus(scaled(right, -.72), up, .45), ahead, -.53);
    const aim = [own_[0], own_[1]*(1-shut)], base = { ...l, aim, bonesFine:finest.bones*2/Math.PI, cutAway:[0, 0, 0, 1], bare:0, coat:0, starAt:[0, 0, 0], astray:wideField ? 0 : .004*soft(inPlane, .25, swing), ball:lies.layouts[0].ball, bow:[1, 0, 1], seamAt:seamWay[0], seamTo:seamWay[1], eyes:l.eyes*l.nights, alone:alone ? 1 : 0, within:outside ? 0 : 1, starGain:l.starGain*(outside ? shines(opened) : 1), look:look.flat(), from:eye, fromEye:eye, lens:[focal, high, ...middle], nearest, pixelAt:1600/(wide*focal), heavensLie:sky, opened, seconds, alive:1, swing, gleam:1-calm*soft(0, .2, shut), ember:l.ember*(1-opened), warmWay:warm, bent:.9*soft(1.25, 2.4, stands) };
    // All passes of a frame share the camera and lighting parameters.
    base.sharper = master ? 1.1 : 0;
    const names = Object.keys(base);
    function begin(name, inNight) {
      const pass = passes[name];
      gl.useProgram(pass.program);
      if (inNight) heavens.give(pass, wide*focal/950, l.eyes*l.nights);
      set(pass, base, names);
      return pass;
    }
    const show = (pass, name, unit, kind, image) => { if (place(pass, name) === null) return; gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(kind, image); gl.uniform1i(place(pass, name), unit); gl.activeTexture(gl.TEXTURE0); };
    const cubes = pass => { face.hand(name => place(pass, name)); show(pass, 'bones', 6, gl.TEXTURE_CUBE_MAP, bones); };

    /** Draws the skeleton as a camera sees it, with the program that is in use. */
    function allBones(pass, camera) {
      show(pass, 'bones', 6, gl.TEXTURE_CUBE_MAP, bones);
      for (const layout of lies.layouts) {
        gl.uniform4fv(place(pass, 'ball'), layout.ball);
        for (const [name, by] of Object.entries(chosen({ layout, vaulted:!outside, ...camera }))) { gl.uniform3fv(place(pass, 'bow'), name === 'arch' ? layout.bow : [1, 0, 1]); gl.uniform4f(place(pass, 'grows'), ...finer[name], camera.detail*(master ? .62 : 1)*chord*focal); gl.uniform1f(place(pass, 'slender'), !outside && (name === 'girder' || name === 'hub') ? .72 : 1); gl.uniform1i(place(pass, 'kind'), name === 'rib' ? 1 : name === 'boss' ? 2 : 0); gl.uniform1i(place(pass, 'part'), partNumbers[name] ?? 0); by.forEach((list, fineness) => { if (!list.length) return; gl.uniform1f(place(pass, 'nearby'), fineness === 3 ? 1 : 0); skeleton(name, fineness, list); }); }
      }
    }
    const from = first => { gl.bindVertexArray(some.vao); gl.bindBuffer(gl.ARRAY_BUFFER, some.buffer); [0, 12, 24, 36].forEach((o, i) => gl.vertexAttribPointer(i, i < 3 ? 3 : 1, gl.FLOAT, false, 40, 40*first+o)); };
    /** Draws the mirrors of whole frames from the list. Frames that follow each other are drawn together. */
    function framesOf(pass, wanted) {
      setGrid(pass);
      for (let f=0; f<frames.length; f++) if (wanted(f)) { const begins = f; while (f+1 < frames.length && wanted(f+1)) f++; from(begins*each); gl.uniform1i(place(pass, 'first'), begins*each); gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, (f+1-begins)*each); }
    }
    function fieldOf(pass, field, only) { setGrid(pass, field, only); gl.uniform1i(place(pass, 'first'), 0); from(0); const [, , ni, nj] = only ?? [0, 0, field.ni, field.nj]; gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, Math.min(mostAtOnce, 2*ni*nj)); }

    /**
     * Draws into each of the near mirrors what stands before it, as an eye sees it that stands as far behind the mirror as ours before it. The stencil keeps it in the mirror. The star and the night in it are
     * there already, exact as they are, so only the skeleton and the other mirrors are left to draw.
     */
    function reflections(near) {
      const bare = begin('mirror', true); cubes(bare); gl.uniform1f(place(bare, 'bare'), 1);
      gl.enable(gl.STENCIL_TEST);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.depthMask(true);
      const one = (pass, { which, many = 1, field }) => { setGrid(pass, field); from(field ? 0 : which); gl.uniform1i(place(pass, 'first'), which); gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, many); };
      near.forEach((it, i) => { gl.stencilFunc(gl.ALWAYS, i+1, 255); one(bare, it); });
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      // Within them the depth begins anew.
      gl.colorMask(false, false, false, false); gl.depthFunc(gl.ALWAYS); gl.depthRange(1, 1);
      near.forEach((it, i) => { gl.stencilFunc(gl.EQUAL, i+1, 255); one(bare, it); });
      gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.depthRange(0, 1);
      const views = near.map(({ p, n, within, field }) => { const across = v => plus(v, n, -2*dot(v, n)), eye_ = plus(eye, n, -2*dot(plus(eye, p, -1), n)), cutAway = [...n, -dot(n, p)-2e-5]; return { eye:eye_, look:look.map(across), focal, middle, high, within, behind:cutAway, cutAway, starAt:field && oneStar ? scaled(n, 2*dot(plus(p, oneStar, -1), n)) : [0, 0, 0] }; });
      const seenBy = (pass, { eye:e, look:l_, cutAway }) => { gl.uniform3fv(place(pass, 'from'), e); gl.uniform3fv(place(pass, 'fromEye'), e); gl.uniformMatrix3fv(place(pass, 'look'), false, l_.flat()); gl.uniform4fv(place(pass, 'cutAway'), cutAway); };
      const all = (name, inNight, run) => { const pass = begin(name, inNight); cubes(pass); views.forEach((view, i) => { gl.stencilFunc(gl.EQUAL, i+1, 255); seenBy(pass, view); run(pass, view, i); }); };
      gl.enable(gl.CULL_FACE); gl.frontFace(dot(cross(right, up), ahead) > 0 ? gl.CCW : gl.CW);
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      all('boneIn', false, (pass, view, i) => allBones(pass, { ...view, detail:detail*(i < largest ? .40 : .14), hides:starSize*.99, least:i < largest ? 4 : 7 }));
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      all('starIn', false, (pass, view) => { if (!seer(view)(view.starAt, starSize)) return; gl.uniform3fv(place(pass, 'starAt'), view.starAt); gl.bindVertexArray(starBall.vao); gl.drawArrays(gl.TRIANGLES, 0, starBall.count); });
      gl.disable(gl.CULL_FACE); gl.frontFace(gl.CCW);
      if (guest) views.forEach((view, i) => { if (!seer(view)(guest.at, guest.reach)) return; gl.stencilFunc(gl.EQUAL, i+1, 255); invite(view); });
      all('mirrorIn', true, (pass, view, i) => {
        // Only the largest show the small mirrors of the far side one by one.
        const sees = seer(view), { p:at_, field, at:number } = near[i], reach = i < largest ? 9 : .5;
        if (!field) return framesOf(pass, f => { const p = hearts[f]; return Math.hypot(p[0]-at_[0], p[1]-at_[1], p[2]-at_[2]) < reach && sees(p, .17); });
        // In a wide field its neighbours, and for the largest the frames under the star. Shut, all lie in its own plane, and it shows none of them.
        if (!number) return;
        const n = i < largest ? 14 : 6;
        fieldOf(pass, field, [number[0]-n, number[1]-n, 2*n, 2*n]);
        if (i < largest) { gl.uniform4f(place(pass, 'ball'), 0, 0, 0, 1); framesOf(pass, f => lies.stays[f] && sees(hearts[f], .17)); gl.uniform4fv(place(pass, 'ball'), lies.layouts[0].ball); }
      });
      gl.depthMask(false);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      all('lamp', false, pass => { gl.uniform1f(place(pass, 'gain'), l.lamps); gl.bindVertexArray((wideField ? wideLamps : lamps).vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lamps.count); });
      // Last what lies on the mirrors.
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.ALWAYS);
      const coat = begin('mirror', true); gl.uniform1f(place(coat, 'coat'), 1);
      near.forEach((it, i) => { gl.stencilFunc(gl.EQUAL, i+1, 255); one(coat, it); });
      // Then they get their own depth back, or the gas and the lamps behind them would shine through.
      gl.colorMask(false, false, false, false); gl.depthMask(true);
      near.forEach((it, i) => { gl.stencilFunc(gl.EQUAL, i+1, 255); one(coat, it); });
      gl.colorMask(true, true, true, true); gl.depthMask(false);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST);
      gl.bindVertexArray(empty);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, at.dense);
    gl.viewport(0, 0, wide, tall);
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, alone ? 0 : 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

    // A camera whose picture is a mirror image sees all triangles turn the other way.
    gl.enable(gl.CULL_FACE);
    gl.frontFace(dot(cross(right, up), ahead) > 0 ? gl.CW : gl.CCW);
    if (!alone) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    const occultedRadius = l.hideDisc ? 0 : starSize*.99;
    allBones(begin('bone', false), { eye, look, focal, middle, high, detail, hides:outside && shut > .995 ? .985 : occultedRadius });
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    // PATCHES keep a mirrored star calm while its image runs over the mirrors. The star itself is always sharp.
    if (!l.hideDisc) {
      const star = begin('star', false); cubes(star); set(star, { patches:0, alive:l.face });
      gl.bindVertexArray(starBall.vao);
      gl.drawArrays(gl.TRIANGLES, 0, starBall.count);
    }
    gl.disable(gl.CULL_FACE);
    gl.frontFace(gl.CCW);

    /** Lets the guest draw, and puts the card back as it was. */
    const invite = view => { gl.frontFace(gl.CCW); guest.draw({ focal, middle, high, nearest, ...view }); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.activeTexture(gl.TEXTURE0); };
    if (guest) invite({ eye, look, cutAway:[0, 0, 0, 1] });
    const mirror = begin('mirror', true);
    cubes(mirror);
    if (wideField) {
      const sees = seer({ eye, look, focal, middle, within:[-800, -high, 800, high] });
      for (const field of lies.fields) if (sees(field.heart, field.reach)) fieldOf(mirror, field);
      gl.uniform4f(place(mirror, 'ball'), 0, 0, 0, 1);
      framesOf(mirror, f => lies.stays[f] && sees(hearts[f], .17));
    } else {
      setGrid(mirror);
      gl.uniform1i(place(mirror, 'first'), 0);
      gl.bindVertexArray(plates.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, plates.count);
    }

    gl.bindVertexArray(empty);
    gl.depthMask(false);
    begin('night', true);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const near = far || vague ? [] : nearOnes({ lies, eye, look, focal, middle, high, swing, aim });
    if (near.length) reflections(near);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    if (l.glows > 0) { begin('fringe', false); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 194); }
    if (l.glows > 0) { const pass = begin('gas', false); gl.bindVertexArray(empty); for (const one of [...arches, ...greatArches]) { const { high, bright } = one.great ? { high:.97+.03*Math.sin(seconds*.13+one.late*9), bright:.85 } : livesAt(one, seconds); set(pass, { foot:one.foot, along:one.along, own:one.own, size:[one.size[0]*(.75+.25*high), one.size[1]*high], bright }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    for (const [box, much] of dust) if (much > 0) { const pass = begin('dust', false); gl.bindVertexArray(empty); set(pass, { box, much }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, grainsOfDust); }
    gl.uniform1f(place(begin('lamp', false), 'gain'), l.lamps);
    gl.bindVertexArray((wideField ? wideLamps : lamps).vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lamps.count);
    gl.bindVertexArray(empty);
    gl.disable(gl.DEPTH_TEST);
    if (world) { const pass = begin('world', false); set(pass, { world, lit }); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, at.dense);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, at.together);
    gl.blitFramebuffer(0, 0, wide, tall, 0, 0, wide, tall, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_STENCIL_ATTACHMENT]);
    const smaller = passes.smaller;
    gl.useProgram(smaller.program);
    const step = (onto, w, h, image, from, squeezed) => { gl.bindFramebuffer(gl.FRAMEBUFFER, onto); gl.viewport(0, 0, w, h); gl.bindTexture(gl.TEXTURE_2D, image); gl.uniform1i(place(smaller, 'scene'), 0); set(smaller, { px:from, squeezed }); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    gl.activeTexture(gl.TEXTURE0);
    step(at.halfOnto, 960, 2*at.h, at.whole, [1/960, .5/at.h], 1);
    step(at.glowOnto[0], at.w, at.h, at.half, [1/at.w, 1/at.h], 0);
    for (let k=1; k<5; k++) { gl.bindTexture(gl.TEXTURE_2D, at.glow); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, k-1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, k-1); step(at.glowOnto[k], at.w>>k, at.h>>k, at.glow, [1/(at.w>>k), 1/(at.h>>k)], 0); }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(...view);
    const film = begin('film', false);
    show(film, 'scene', 0, gl.TEXTURE_2D, at.whole);
    show(film, 'glow', 1, gl.TEXTURE_2D, at.glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Leaves the card as every painter finds it.
    face.letGo();
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.depthFunc(gl.LESS);
  }
  /**
   * Lays the living face of the star at SECONDS on BALL, a finished picture that `draw` made of the ball ALONE with the same state and with `face` 0. It paints on
   * the target that is bound.
   */
  function enliven(seconds, ball, { eye, look, focal, middle = [0, 0], alone:size, shut = 0, ...own }) {
    const l = { ...looks, ...own }, pass = passes.face;
    gl.viewport(0, 0, size, size);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(pass.program);
    set(pass, { look:look.flat(), lens:[focal, 800, ...middle], fromEye:eye, pixelAt:1600/(size*focal), starGain:l.starGain*shines(Math.sin(quarter*(1-shut))), exposure:l.exposure, grain:l.grain, patches:l.patches, seconds });
    face.hand(name => place(pass, name));
    gl.bindTexture(gl.TEXTURE_2D, ball);
    gl.uniform1i(place(pass, 'ball'), 0);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    face.letGo();
  }
  /** Gives the sheets back that are as large as the picture. The next picture makes them anew. */
  function forget() { room?.made.release(); room = undefined; }
  return { pictures:[], advance, draw, enliven, forget, release() { forget(); heavens.release(); kept.release(); ready = false; steps = undefined; } };
}
