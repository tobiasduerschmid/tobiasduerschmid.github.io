import {createMesh, createProgram} from '../../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../../shaders.mjs';
import {DRAUGHT} from '../../../draught.mjs';
import {grid, smoothstep} from '../../../solid.mjs';
import {bendingLeaf, STAGES} from './bend.mjs';
import {GROUND, GROUND_PLANTS, LEAVES} from './leaves.mjs';
import {SUNLIGHT} from '../air.mjs';

/**
 * The front bed of the greenhouse: every leaf of the chard and every head of lettuce is a cut-out of its own.
 * `bedBehind` is what lies behind them all. `bedLeaves` holds the part of each leaf that another one hides in the
 * painting, and `bedOutlines`, laid out alike, its outline (red) and where it is hidden (green).
 */
export const images = {
  bedBehind: {file: 'bed-behind.webp', mipmaps: true},
  bedLeaves: {file: 'bed-leaves.webp', mipmaps: true, maxLod: 3},
  bedOutlines: {file: 'bed-outlines.webp', mipmaps: true, maxLod: 3},
};

/* What stands in the sun follows the clouds. The earth and the stalks deep in the shade hardly do. */
const PLANT_LIGHT = `${SUNLIGHT}
vec3 inSun(vec3 paint, vec2 at, float glow) {
  float lit = smoothstep(.08, .6, paint.g);
  return paint * mix(1., (1. + glow) * mix(1., sunlight(at), .4), lit);
}`;

const box = edges => `vec4(${edges.map(edge => edge.toFixed(1)).join(', ')})`;

const GROUND_VERTEX = `${HEADER}
out vec2 vPoint;
const vec4 GROUND = ${box(GROUND)};
void main() {
  vPoint = mix(GROUND.xy, GROUND.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  gl_Position = vec4(vPoint * uView.xy + uView.zw, 0., 1.);
}`;

const GROUND_FRAGMENT = `${FRAGMENT_HEADER}${PLANT_LIGHT}
uniform sampler2D uBedBehind, uBedOutlines;
uniform float uOpen;     // 0 while the leaves still cover their painted places exactly, then 1
in vec2 vPoint;
out vec4 color;
const vec4 GROUND = ${box(GROUND)}, PLANTS = ${box(GROUND_PLANTS)};
void main() {
  vec2 across = GROUND.zw - GROUND.xy, at = (vPoint - GROUND.xy) / across;
  vec4 behind = sharpWithAlpha(uBedBehind, at, across);
  float plants = textureLod(uBedOutlines, mix(PLANTS.xy, PLANTS.zw, at) / vec2(textureSize(uBedOutlines, 0)), 0.).b;
  float cover = max(behind.a, plants);
  if (cover < .004) discard;
  vec3 paint = mix(painting(vPoint), behind.rgb, behind.a * uOpen);
  color = vec4(mix(paint, inSun(paint, vPoint, 0.), plants), 1.) * cover;
}`;

const LEAF_VERTEX = `${HEADER}
layout(location = 0) in vec2 aRest;     // where the painting shows this point
layout(location = 1) in vec2 aSheet;    // where it lies in the two sheets
layout(location = 2) in vec4 aEarly;    // how far the full air carries it, in four stages
layout(location = 3) in vec4 aLate;
layout(location = 4) in vec4 aRoot;     // where the leaf grows, its own number, and how much brighter this point gets
uniform float uTime;
${DRAUGHT}
out vec2 vRest; out vec2 vSheet; out float vGlow;
const float LAG = .6 / ${(STAGES - 1).toFixed(1)};       // seconds from one stage to the next
float air(float stage) { return draught(uTime - stage * LAG, aRoot.xy, aRoot.z); }
void main() {
  float tip = air(3.);
  vec2 place = aRest + aEarly.xy * air(0.) + aEarly.zw * air(1.) + aLate.xy * air(2.) + aLate.zw * tip;
  vRest = aRest; vSheet = aSheet; vGlow = aRoot.w * tip;
  gl_Position = vec4(place * uView.xy + uView.zw, 0., 1.);
}`;

const LEAF_FRAGMENT = `${FRAGMENT_HEADER}${PLANT_LIGHT}
uniform sampler2D uBedLeaves, uBedOutlines;
uniform float uOpen;
in vec2 vRest; in vec2 vSheet; in float vGlow;
out vec4 color;
void main() {
  vec2 across = vec2(textureSize(uBedOutlines, 0)), at = vSheet / across;
  vec2 cut = sharp(uBedOutlines, at, across).rg;
  if (cut.r < .004) discard;
  vec3 paint = mix(painting(vRest), sharp(uBedLeaves, at, across), cut.g * uOpen);
  color = vec4(inSun(paint, vRest, vGlow), 1.) * cut.r;
}`;

const CELL = 14;         // painting pixels between the points of a leaf that bend on their own
const OPENS = 1;         // seconds until what lies behind the leaves takes the place of what was painted there

/** One mesh for all leaves, back to front. */
function leafMesh(gl) {
  const vertices = [], indices = [];
  const layout = [2, 2, 4, 4, 4], size = layout.reduce((sum, count) => sum + count);
  for (const leaf of LEAVES) {
    const {box: [left, top, right, bottom], sheet, rib: [root], own} = leaf;
    const first = vertices.length / size, bend = bendingLeaf(leaf);
    const [width, height] = [right - left, bottom - top];
    const {points, triangles} = grid(Math.ceil(width / CELL), Math.ceil(height / CELL), (u, v) => [u * width, v * height]);
    for (const [x, y] of points) {
      const {offsets, glow} = bend([left + x, top + y]);
      vertices.push(left + x, top + y, sheet[0] + x, sheet[1] + y, ...offsets.flat(), ...root, own, glow);
    }
    for (const index of triangles) indices.push(first + index);
  }
  const mesh = createMesh(gl, layout, indices);
  mesh.update(new Float32Array(vertices));
  return mesh;
}

/** Draws the bed over the room. The room itself may still show the painted bed: this covers all that moves. */
export function createBed(gl, {bind}) {
  const ground = createProgram(gl, GROUND_VERTEX, GROUND_FRAGMENT);
  const leaves = createProgram(gl, LEAF_VERTEX, LEAF_FRAGMENT);
  const mesh = leafMesh(gl);
  const empty = gl.createVertexArray();
  const start = (program, frame, time) => {
    gl.useProgram(program.program);
    bind(program, frame, time);
    gl.uniform1f(program.uniforms.uOpen, smoothstep(0, OPENS, time));
  };
  return {
    draw(time, frame) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      start(ground, frame, time);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      start(leaves, frame, time);
      mesh.draw();
    },
  };
}
