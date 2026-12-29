import { grains, inkTexture, leafTexture } from './buoy-finish.mjs';
import { meshwork, stride } from './buoy-mesh.mjs';
import { launchSet, nozzles } from './buoy-parts.mjs';
import { buoyAt, cameraWords, deckNear, deckShift, farFromDeck, findings, lidShuts } from './buoy-motion.mjs';
import { joined } from './buoy-chase.mjs';
import { clipCues, inShot, phrase } from './clip-clock.mjs';
import { hasFilmDetail } from './film-detail.mjs';
import { launchFragment, launchVertex } from './launch-shader.mjs';
import { aim } from './orbit-view.mjs';
import { lightRecords } from './rescue-effects.mjs';
import { shadowTarget } from './ship-light.mjs';
import { lightLeft } from './scene-sun.mjs';

// The flight deck with the arm and the buoy, before the free camera of
// orbit-camera.mjs. The frame is that of buoy-motion.mjs.

// The shadows cover the deck around the buoy.
const shadowed = [0,70,70,330];

const wake = inShot('two-cameras', phrase(8));
const clamp = x => Math.max(0, Math.min(1, x));
const swell = (from, to, t) => { const u = clamp((t-from)/(to-from)); return Math.sin(Math.PI*u)**2; };
// It comes with the word and dies away behind it.
const holds = (words, t) => Math.max(...words.map(at => clamp((t-at+.12)/.4)*Math.exp(-Math.max(0, t-at-1.1)/.45)));
/**
 * How brightly each camera shows while Sophia speaks of it, and last how cold the heat camera looks,
 * from 0 to 1: she says what it will find, and it shows that. The last answer stays.
 */
export const answers = (scene, seconds) => {
  // The camera goes on without a cut as she is launched, so it still stays there, until the lid is over it.
  const left = scene === 'launch' ? clamp(1-seconds/lidShuts[1]) : scene === 'hangar' ? 1 : 0;
  if (!left) return [0, 0, 0];
  if (scene === 'launch') return answers('hangar', inShot('two-cameras', clipCues['buoy-away'].start)+seconds).map(v => left*v);
  // Both wake on the strongest accent of the music, just as she has said “two cameras”.
  const since = seconds-wake, both = 1.3*clamp(.5+since/.12)*Math.exp(-Math.max(0, since)/.8);
  return [both+swell(cameraWords.optical-.2, cameraWords.optical+2.6, seconds), both+swell(cameraWords.heat-.1, cameraWords.heat+3.4, seconds)+holds(findings.warm, seconds), Math.max(holds(findings.cold, seconds), clamp((seconds-findings.cold[1]+.12)/.4))];
};

const blue = [.18,.77,1.44], white = [1.4,1.41,1.52], amberLight = [1.24,.55,.12];

// How much the lamp on her mast shines, with the pulse that the bridge hears.
const pulse = seconds => Math.max(0, Math.cos(seconds*1.12*2))**10;
// The scene after the launch goes on with it.
const lampClock = (scene, seconds) => farFromDeck(scene) ? joined+seconds : seconds;

/** PIECES and FRAGMENT are another build of the set and another light on it, see buoy-fine.mjs. */
export function createLaunchStage(gl, compile, { pieces:set = launchSet, fragment = launchFragment } = {}) {
  const pass = compile(gl, fragment, launchVertex);
  const depth = compile(gl, '#version 300 es\nprecision highp float;\nvoid main() {}', launchVertex);
  if (!pass || !depth) throw new Error('Launch set unavailable');
  const shine = lightRecords(gl, compile), bake = grains(gl, compile), shadow = shadowTarget(gl, 2048, 2048);
  const pictures = {}, ranges = new Map(), vao = gl.createVertexArray();

  // Everything lies in one pair of buffers: first all that is large, then what is only seen from close by.
  function handOver({ corners, faces:[large, small] }) {
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, large.byteLength+small.byteLength, gl.STATIC_DRAW);
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, large);
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, large.byteLength, small);
    for (const [slot, size, offset] of [[0, 3, 0], [1, 3, 3], [2, 4, 6]]) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 4*stride, 4*offset);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  function *building() {
    pictures.letters = inkTexture(gl);
    yield;
    pictures.leafArt = leafTexture(gl);
    yield;
    pictures.crinkle = bake(true);
    pictures.grain = bake(false);
    const shop = meshwork(), pieces = set(), marks = new Map();
    for (const [name, build] of pieces) {
      yield;
      if (!marks.has(name)) marks.set(name, [shop.mark()]);
      build(shop);
      marks.get(name)[1] = shop.mark();
    }
    yield;
    const mesh = shop.finish(), long = mesh.faces[0].length;
    for (const [name, [from, to]] of marks) ranges.set(name, [[4*from[1], to[1]-from[1]], [4*(long+from[2]), to[2]-from[2]]]);
    yield;
    handOver(mesh);
  }
  const steps = building();
  let ready = false;
  /** Makes the next piece of the set. True once all is there. */
  const advance = () => ready ||= steps.next().done;

  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  // CLOSE says of a part whether its screws and rivets are large enough to be seen.
  function drawParts(program, frames, close) {
    gl.bindVertexArray(vao);
    for (const [name, { basis, origin }] of Object.entries(frames)) {
      gl.uniformMatrix3fv(place(program, 'basis'), false, basis);
      gl.uniform3fv(place(program, 'origin'), origin);
      const [large, small] = ranges.get(name);
      gl.drawElements(gl.TRIANGLES, large[1], gl.UNSIGNED_INT, large[0]);
      if (small[1] && close(origin)) gl.drawElements(gl.TRIANGLES, small[1], gl.UNSIGNED_INT, small[0]);
    }
    gl.bindVertexArray(null);
  }

  /** The shadows. Call it before the picture is begun. */
  function expose(scene, seconds, { star }) {
    while (!advance());
    const { parts:frames } = buoyAt(scene, seconds);
    shadow.render(() => {
      gl.useProgram(depth.program);
      gl.uniform1i(place(depth, 'depthOnly'), 1);
      gl.uniform3fv(place(depth, 'sun'), star);
      gl.uniform4fv(place(depth, 'shaded'), shadowed);
      drawParts(depth, frames, () => false);
    });
  }

  /** The set in the open picture. STANDPOINT is the camera, with the way to the star. MORE are numbers for another FRAGMENT. */
  function draw(scene, seconds, textures, { buoy, fallen, more = {}, ...own }) {
    const { parts:frames, thrust } = buoyAt(scene, seconds), standpoint = { ...buoy ?? own, fallen };
    // A screw is about as large as one length of the buoy.
    const close = origin => standpoint.focal*gl.drawingBufferWidth/1600/Math.hypot(...origin.map((v, i) => v-standpoint.from[i])) > 1.6;
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(pass.program);
    aim(gl, pass, standpoint);
    // Behind the ringed planet its lava gives light, and the burning edge of its air traces her outline.
    const free = standpoint.free ?? 1;
    gl.uniform1f(place(pass, 'starlight'), lightLeft(standpoint.fallen)*Math.max(free, .5));
    gl.uniform1i(place(pass, 'depthOnly'), 0);
    gl.uniform3fv(place(pass, 'sun'), standpoint.star);
    gl.uniform4fv(place(pass, 'shaded'), shadowed);
    gl.uniform1f(place(pass, 'time'), seconds);
    gl.uniform1f(place(pass, 'thrust'), thrust);
    gl.uniform1f(place(pass, 'pulse'), pulse(lampClock(scene, seconds)));
    gl.uniform3fv(place(pass, 'awake'), answers(scene, seconds));
    if (hasFilmDetail(gl)) gl.uniformMatrix3fv(place(pass, 'lidDirection'), false, frames.lid.basis);
    // The light of the green world and of the deck stays behind her.
    const away = standpoint.away ?? 0, beside = [.86,.74,.66].map((v, i) => free*v+(1-free)*[.86,.40,.25][i]);
    gl.uniform1f(place(pass, 'decked'), deckNear(scene, seconds));
    gl.uniform3fv(place(pass, 'below'), [.19,.50,.40].map((v, i) => v+away*(beside[i]-v)));
    for (const [name, value] of Object.entries(more)) gl.uniform1f(place(pass, name), value);
    // The lights read a picture from unit 4, so nothing of this may lie there.
    const maps = [[0, 'plating', textures.get('hull')], [1, 'alloy', textures.get('alloy')], [2, 'frame', textures.get('machinery')], [4, '', textures.get('alloy')],
      [5, 'shadowMap', shadow.image], ...Object.entries(pictures).map(([name, image], i) => [6+i, name, image])];
    for (const [unit, name, image] of maps) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D, image);
      if (name) gl.uniform1i(place(pass, name), unit);
    }
    // First only the depth of what is large. Then nearly every pixel works out its light once.
    gl.colorMask(false, false, false, false);
    gl.useProgram(depth.program);
    gl.uniform1i(place(depth, 'depthOnly'), 0);
    aim(gl, depth, standpoint);
    drawParts(depth, frames, () => false);
    gl.colorMask(true, true, true, true);
    gl.depthFunc(gl.LEQUAL);
    gl.useProgram(pass.program);
    drawParts(pass, frames, close);
    gl.depthFunc(gl.LESS);
    shine(lights(frames.hub, thrust, lampClock(scene, seconds), standpoint), seconds);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
  }
  return { expose, draw, advance, get unfinished() { return !ready; } };
}

// The jets of the thrusters and the lamp on the mast, as records of rescue-effects.mjs.
function lights({ basis, origin }, thrust, seconds, { from, look, focal }) {
  const records = [];
  function seen(point) {
    const world = [0, 1, 2].map(i => origin[i]+basis[i]*point[0]+basis[3+i]*point[1]+basis[6+i]*point[2]-from[i]);
    const [x, y, z] = [0, 3, 6].map(axis => world.reduce((sum, v, i) => sum+v*look[axis+i], 0));
    return z > 6 ? { x:800+focal*x/z, y:450-focal*y/z, z } : undefined;
  }
  // A light stands so far in front of its lamp that the housing does not cut it.
  const depth = (z, nearer) => 1-4/Math.max(5, z-nearer);
  // From far away her engines are a bright star, however small she is: at least LEAST wide.
  function glow(point, radius, strength, tint, kind = 2, nearer = 6, least = 0) {
    const at = seen(point);
    if (!at) return;
    const size = Math.max(least, radius*focal/at.z);
    records.push(at.x, at.y, size, 0, size*.64, strength, kind, depth(at.z, nearer), ...tint);
  }
  glow([0,123,-19], 26, .22+.85*pulse(seconds), white);
  for (const x of [-24,24]) glow([x,39,2.6], 9, .35, amberLight, 0);
  if (thrust > .002) for (const [x, y, z] of nozzles) {
    const mouth = seen([x, y, z]), tail = seen([x*1.02, y*1.02, z+96+34*thrust]);
    if (!mouth || !tail) continue;
    const width = 7*focal/mouth.z;
    records.push((mouth.x+tail.x)/2, (mouth.y+tail.y)/2, (tail.x-mouth.x)/2, (tail.y-mouth.y)/2, width*3.4, 1.1*thrust, 1, depth(mouth.z, 14), ...blue);
    glow([x, y, z], 96, .85*thrust, blue, 2, 44, 34);
    glow([x, y, z], 26, 1.5*thrust, white, 2, 44, 7);
  }
  return records;
}
