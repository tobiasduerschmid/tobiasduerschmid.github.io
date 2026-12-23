import {createMesh, createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {DRAUGHT, draught} from '../../draught.mjs';
import {grid} from '../../solid.mjs';
import {CLOUD_SHADE, sunStrength} from './light.mjs';

/** The part of the painting that the plant hangs in. All its images cover this box. */
export const PLANT_BOX = [0, 0, 1120, 1140];

/**
 * The leaves, back to front: where each one hangs from its stem, where its tip points, the matte channel that
 * holds its outline, and the box around it. `under` names the mask of the part that a nearer leaf hides in the
 * painting.
 */
const LEAVES = [
  {name: 'crown', pivot: [182, -40], tip: [163, 272], channel: 0, box: [74, -40, 248, 284], under: 1},
  {name: 'back', pivot: [598, 183], tip: [443, 377], channel: 2, box: [436, 124, 634, 386], under: 2},
  {name: 'behind', pivot: [716, 238], tip: [672, 300], channel: 3, box: [614, 194, 740, 320], under: 2},
  {name: 'pot', pivot: [122, 368], tip: [218, 697], channel: 1, box: [40, 316, 282, 708], under: 1},
  {name: 'dark', pivot: [640, 282], tip: [513, 565], channel: 1, box: [506, 246, 770, 574], under: 1},
  {name: 'second', pivot: [842, 0], tip: [925, 205], channel: 2, box: [834, -40, 960, 214], under: 1},
  {name: 'left', pivot: [-10, 0], tip: [36, 316], channel: 2, box: [-40, -40, 132, 324], under: 0},
  {name: 'curl', pivot: [-60, 600], tip: [206, 1104], channel: 0, box: [-40, 526, 262, 1112], under: 0},
  {name: 'top', pivot: [800, -60], tip: [1074, 98], channel: 1, box: [814, -40, 1084, 106], under: 0},
  {name: 'small', pivot: [918, 330], tip: [1074, 494], channel: 1, box: [902, 276, 1086, 502], under: 0},
  {name: 'mid', pivot: [388, 18], tip: [492, 260], channel: 0, box: [304, -40, 542, 266], under: 0},
  {name: 'big', pivot: [738, 42], tip: [742, 384], channel: 0, box: [672, 34, 914, 394], under: 0},
];

/** What the slow air of the room does to a leaf at the most: its tip gives by so many pixels, its blade turns. */
const GIVES = 20, TURNS = 4 * Math.PI / 180;

// The thin stems right of the pot give a little, and the leaves on them follow.
const VINES = {centre: [740, 150], reach: [250, 210], gives: [6.5, -1.6]};

const vineLean = time => VINES.gives.map(most => most * draught(time, VINES.centre));

const vineHold = ([x, y]) => Math.exp(-(((x - VINES.centre[0]) / VINES.reach[0]) ** 2) - ((y - VINES.centre[1]) / VINES.reach[1]) ** 2);

/** What the desk behind the plant looks like: the wall, pot and table where leaves were painted. */
export const BEHIND_PLANT = `
uniform sampler2D uBare, uBehindLeaves;
uniform vec2 uVines;     // how far the stems have moved
const vec4 PLANT_BOX = vec4(${PLANT_BOX.map(edge => `${edge}.`)});
vec3 behindPlant(vec2 p) {
  vec2 off = (p - vec2(${VINES.centre.map(at => `${at}.`)})) / vec2(${VINES.reach.map(at => `${at}.`)});
  vec2 from = p - uVines * exp(-dot(off, off));
  vec3 moved = painting(from);
  return mix(moved, plate(uBare, from, PLANT_BOX), matte(uBehindLeaves, from, PLANT_BOX).r * smoothstep(0., .5, uTime));
}
`;

const LEAF_VERTEX = `${HEADER}${DRAUGHT}
layout(location = 0) in vec2 aRest;
layout(location = 1) in float aLeaf;
uniform vec4 uHang[${LEAVES.length}];   // pivot, and the way to the tip
uniform vec4 uPose[${LEAVES.length}];   // how far it leans and turns, and how far its stem has moved
out vec2 vRest; out float vLight; flat out int vLeaf;
void main() {
  int leaf = int(aLeaf + .5);
  vec2 pivot = uHang[leaf].xy, along = normalize(uHang[leaf].zw), across = vec2(-along.y, along.x);
  float span = length(uHang[leaf].zw);
  vec2 rest = aRest - pivot;
  float down = dot(rest, along), side = dot(rest, across), reach = down / span;
  // The two halves of a leaf rise from its middle rib, so a turn shows one half and hides the other.
  float turn = uPose[leaf].y * smoothstep(-.15, .45, reach), rise = abs(side) * .32;
  float seen = side * cos(turn) + rise * sin(turn), near = side * sin(turn) - rise * (cos(turn) - 1.);
  vec2 turned = along * down + across * seen;
  vec2 place = pivot + uPose[leaf].zw + (turned + leaning(turned, along, span, uPose[leaf].x)) * (1. + near / 2600.);
  vRest = aRest; vLeaf = leaf;
  vLight = 1. + turn * (.75 + .9 * clamp(side / (span * .34), -1., 1.));
  gl_Position = vec4(place * uView.xy + uView.zw, 0., 1.);
}`;

const LEAF_FRAGMENT = `${FRAGMENT_HEADER}${CLOUD_SHADE}
uniform sampler2D uLeavesA, uLeavesB, uUnder;
uniform ivec2 uKind[${LEAVES.length}];  // matte channel, and which mask tells what a nearer leaf hides
in vec2 vRest; in float vLight; flat in int vLeaf;
out vec4 color;
const vec4 PLANT_BOX = vec4(${PLANT_BOX.map(edge => `${edge}.`)});
void main() {
  vec3 a = matte(uLeavesA, vRest, PLANT_BOX), b = matte(uLeavesB, vRest, PLANT_BOX);
  int channel = uKind[vLeaf].x, under = uKind[vLeaf].y;
  float outline = channel < 3 ? a[channel] : b.r;
  float hidden = under == 0 ? 0. : b[under] * smoothstep(0., .5, uTime);
  vec3 paint = mix(painting(vRest), plate(uUnder, vRest, PLANT_BOX), hidden);
  color = vec4(throughCloud(paint * vLight, 1.), 1.) * smoothstep(.02, .7, outline);
}`;

const COLUMNS = 6, ROWS = 10;

function leafMesh(gl) {
  const vertices = [];
  const indices = [];
  LEAVES.forEach(({box: [left, top, right, bottom]}, leaf) => {
    const base = vertices.length / 3;
    const {points, triangles} = grid(COLUMNS, ROWS, (u, v) => [left + (right - left) * u, top + (bottom - top) * v, leaf]);
    vertices.push(...points.flat());
    indices.push(...triangles.map(index => base + index));
  });
  const mesh = createMesh(gl, [2, 1], indices);
  mesh.update(new Float32Array(vertices));
  return mesh;
}

/**
 * How far every leaf leans and turns, in radians, and how far its stem has moved. All zero at time zero. The air comes
 * from the left. A blade follows its stalk a moment later, and turns towards the light or away, as it hangs.
 */
function leafPoses(time) {
  const vines = vineLean(time);
  return LEAVES.flatMap(({pivot, tip}, i) => {
    const hold = pivot[0] > 380 ? vineHold(pivot) : 0;
    const length = Math.hypot(tip[0] - pivot[0], tip[1] - pivot[1]), facing = tip[0] > pivot[0] ? 1 : -1;
    return [
      -GIVES / length * draught(time, pivot, i), facing * TURNS * draught(time - .6, pivot, i),
      vines[0] * hold, vines[1] * hold,
    ];
  });
}

export function createPlant(gl, {bind}) {
  const leaves = createProgram(gl, LEAF_VERTEX, LEAF_FRAGMENT);
  const mesh = leafMesh(gl);
  const hang = LEAVES.flatMap(({pivot, tip}) => [...pivot, tip[0] - pivot[0], tip[1] - pivot[1]]);
  const kind = LEAVES.flatMap(({channel, under}) => [channel, under]);
  return {
    /** Tell the program that paints the room how far the stems have moved. */
    placeVines({uniforms}, time) { gl.uniform2f(uniforms.uVines, ...vineLean(time)); },
    draw(time, frame) {
      gl.useProgram(leaves.program);
      bind(leaves, frame, time);
      gl.uniform4fv(leaves.uniforms.uHang, hang);
      gl.uniform4fv(leaves.uniforms.uPose, leafPoses(time));
      gl.uniform2iv(leaves.uniforms.uKind, kind);
      gl.uniform1f(leaves.uniforms.uSun, sunStrength(time));
      mesh.draw();
    },
  };
}
