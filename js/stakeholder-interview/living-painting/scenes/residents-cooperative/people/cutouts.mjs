import {FRAGMENT_HEADER, HEADER} from '../../../shaders.mjs';
import {createMesh, createProgram} from '../../../webgl.mjs';
import {BEHIND_DOOR, THROUGH_DOOR} from './airlock.mjs';
import {CENTRE, EYE, HORIZON, LENS} from './floor.mjs';
import {UNVEILED} from './sheets.mjs';

/**
 * Pieces cut from the painting. A piece knows where each of its painted pixels is seen now, how far away it is and
 * how high the ground lies below it. So the same mesh also gives its reflection in the polished floor, and what has
 * passed the airlock's door shows only through the doorway, in the light of the corridor.
 */

const VERTEX = `${HEADER}
layout(location = 0) in vec4 aSeen;      // painted pixels, the distance in metres, and the height of the ground
layout(location = 1) in vec2 aRest;      // the painted pixel it carries
layout(location = 2) in vec2 aRound;     // on a solid: its own light, and how much it faces us
uniform float uMirror;
out vec2 vRest; out float vHeight; out vec2 vRound; out vec2 vPoint; out float vBehind; out float vGloss;
${BEHIND_DOOR}
void main() {
  float floorLine = ${HORIZON}. + ${LENS}. * (${EYE} - aSeen.w) / aSeen.z;
  float up = floorLine - aSeen.y;
  vRest = aRest; vRound = aRound; vHeight = up * aSeen.z / ${LENS}.;
  vPoint = vec2(aSeen.x, floorLine - up * (1. - 2. * uMirror));
  vBehind = behindDoor((aSeen.x - ${CENTRE}.) * aSeen.z / ${LENS}., aSeen.z);
  vGloss = max(1. - smoothstep(0., .02, aSeen.w), smoothstep(-.1, .1, vBehind));      // the ramp is a grating and reflects nothing
  gl_Position = vec4((vPoint * uView.xy + uView.zw) * aSeen.z, 0., aSeen.z);
}`;

const LAMPS = 'vec3(1.18, .9, .55)', HAZE = 'vec3(.5, .33, .12)';

const WHEELS = 2;
const FRAGMENT = `${FRAGMENT_HEADER}
uniform sampler2D uPeopleColours;
uniform vec4 uBox, uPatch; uniform vec3 uChannel;      // where the piece was painted, and where its outline is kept
uniform vec4 uClothBox, uClothPatch; uniform float uDressed;      // cloth of its own, and how much of the piece wears it
uniform vec4 uPart;                                    // the painted pixels of this mesh
uniform float uMirror, uCover; uniform vec3 uLight; uniform bool uSolid;
uniform vec4 uWheels[${WHEELS}]; uniform float uRoll;       // middles and radii of painted wheels, and how far they have turned
in vec2 vRest; in float vHeight; in vec2 vRound; in vec2 vPoint; in float vBehind; in float vGloss;
out vec4 color;
${THROUGH_DOOR}
${UNVEILED}
/* Scuffs on the tyres go round. The light on the wheels and the forks that hold them stay. */
float scuffs(vec2 p) {
  for (int i = 0; i < ${WHEELS}; i++) {
    vec2 at = (p - uWheels[i].xy) / uWheels[i].zw;
    float radius = length(at);
    if (radius > 1.) continue;
    float angle = atan(at.y, at.x) - uRoll;
    float marks = sin(2. * angle) + .8 * sin(3. * angle + 1.3);
    float fork = (1. - smoothstep(.3, .5, abs(at.x - .05))) * (1. - smoothstep(0., .3, at.y));
    return 1. + .28 * marks * smoothstep(.35, .6, radius) * (1. - smoothstep(.85, 1., radius)) * (1. - fork) * min(uRoll, 1.);
  }
  return 1.;
}
float outline(float blur) {
  vec2 at = (uPatch.xy + clamp(boxed(vRest, uBox), 0., 1.) * uPatch.zw) / vec2(textureSize(uPeopleOutlines, 0));
  return dot(textureLod(uPeopleOutlines, at, log2(blur)).rgb, uChannel) * within(vRest, uBox, blur);
}
/* Painted cloth and its outline, already multiplied. */
vec4 cloth(float blur) {
  vec2 size = vec2(textureSize(uPeopleColours, 0));
  vec2 at = (uClothPatch.xy + clamp(boxed(vRest, uClothBox), 0., 1.) * uClothPatch.zw) / size;
  vec4 seen = blur > 1. ? pureColor(textureLod(uPeopleColours, at, log2(blur))) : sharpWithAlpha(uPeopleColours, at, size);
  return vec4(seen.rgb, 1.) * unveiled(seen.a) * within(vRest, uClothBox, blur);
}
/* Inside, the lamps of the corridor light her, and its bright haze lies between her and us. */
vec3 inRoom(vec3 seen, float share) {
  vec3 lit = seen * uLight * mix(vec3(1.), ${LAMPS}, smoothstep(-1.1, .5, vBehind));
  return mix(lit, ${HAZE} * share, .3 * smoothstep(-.2, 3.5, vBehind));
}
void main() {
  if (uSolid && gl_FrontFacing == (uMirror > .5)) discard;
  float shows = uCover * throughDoor(vPoint, vBehind);
  if (uMirror < .5) {
    vec4 seen = vec4(0.);
    if (uSolid) seen = vec4(painting(vRest) * vRound.x, 1.) * clamp(vRound.y / max(1.7 * fwidth(vRound.y), 1e-4), 0., 1.);
    else if (uDressed < 1.) seen = vec4(painting(vRest) * (uRoll > 0. ? scuffs(vRest) : 1.), 1.) * outline(1.);
    if (uDressed > 0.) seen = mix(seen, cloth(1.), uDressed);
    color = vec4(inRoom(seen.rgb, seen.a), seen.a) * shows;
    return;
  }
  // The floor is polished, not a mirror: close to the contact it shows a dark shape, further off only a tint.
  float blur = 5. + 70. * max(vHeight, 0.);
  vec4 shape = uDressed > .5 ? cloth(blur * .5) : vec4(softPainting(vRest, blur), 1.) * (uSolid ? smoothstep(0., .5, vRound.y + .5 - 8. * vHeight) : outline(blur * .5));
  shape *= within(vRest, uPart, blur * .35);
  float gloss = .5 * exp(-max(vHeight, 0.) * 5.5) + .1 * exp(-max(vHeight, 0.) * 1.4);
  color = vec4(inRoom(shape.rgb, shape.a) * .8, shape.a) * gloss * vGloss * shows * step(-.02, vHeight);
}`;

const VERTEX_SIZE = 8;
const FLAT = {tone: 1, facing: 1};
const NO_CLOTH = {box: [0, 0, 1, 1], patch: [0, 0, 1, 1]};
const EVERYWHERE = [-1e4, -1e4, 1e4, 1e4];
const NO_CHANNEL = [0, 0, 0];
const NO_WHEELS = Array.from({length: WHEELS}, () => [0, 0, 1, 1]);

/**
 * Collect pieces, then draw them one by one. `add` takes the painted pixels of a mesh and its triangles, and
 * returns a piece whose vertices the caller places with `piece.put`.
 */
export function createCutouts(gl, {bind}) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const rest = [];
  const indices = [];
  let mesh, vertices;
  return {
    add({points, triangles}) {
      const base = rest.length;
      const first = indices.length;
      rest.push(...points);
      for (const index of triangles) indices.push(base + index);
      const [columns, rows] = [0, 1].map(axis => points.map(point => point[axis]));
      return {
        first, count: triangles.length,
        pixels: [Math.min(...columns), Math.min(...rows), Math.max(...columns), Math.max(...rows)],
        put(index, x, y, distance, ground, {tone, facing} = FLAT) {
          const at = (base + index) * VERTEX_SIZE;
          vertices[at] = x;
          vertices[at + 1] = y;
          vertices[at + 2] = distance;
          vertices[at + 3] = ground;
          vertices[at + 6] = tone;
          vertices[at + 7] = facing;
        },
      };
    },
    seal() {
      mesh = createMesh(gl, [4, 2, 2], indices);
      vertices = new Float32Array(rest.flatMap(([x, y]) => [x, y, 1, 0, x, y, 1, 1]));
    },
    begin(time, frame) {
      mesh.update(vertices);
      gl.useProgram(program.program);
      bind(program, frame, time);
    },
    /** A piece wears its painted pixels within an outline, or `cloth` once it is `dressed`, or a mixture. */
    draw(piece, {box = NO_CLOTH.box, patch = NO_CLOTH.patch, channel = NO_CHANNEL, cloth = NO_CLOTH, dressed = 0, cover = 1, light = [1, 1, 1], sun = [1, 1, 1], mirror = false, solid = false, wheels = NO_WHEELS, roll = 0}) {
      if (cover <= 0) return;
      const {uniforms} = program;
      gl.uniform4fv(uniforms.uClothBox, cloth.box);
      gl.uniform4fv(uniforms.uClothPatch, cloth.patch);
      gl.uniform1f(uniforms.uDressed, dressed);
      gl.uniform4fv(uniforms.uPart, solid ? EVERYWHERE : piece.pixels);
      gl.uniform4fv(uniforms.uBox, box);
      gl.uniform4fv(uniforms.uPatch, patch);
      gl.uniform3fv(uniforms.uChannel, channel);
      gl.uniform1f(uniforms.uCover, cover);
      gl.uniform3fv(uniforms.uLight, light.map((value, i) => value * sun[i]));
      gl.uniform4fv(uniforms.uWheels, wheels.flat());
      gl.uniform1f(uniforms.uRoll, wheels === NO_WHEELS ? 0 : roll);
      gl.uniform1f(uniforms.uMirror, mirror ? 1 : 0);
      gl.uniform1i(uniforms.uSolid, solid ? 1 : 0);
      mesh.draw(piece.first, piece.count);
    },
  };
}
