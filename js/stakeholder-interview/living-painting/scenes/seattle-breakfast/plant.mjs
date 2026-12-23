import {createMesh, createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {DRAUGHT, draught} from '../../draught.mjs';
import {grid} from '../../solid.mjs';

/** The part of the painting that holds the hanging plant's movable leaves: left, top, right, bottom. */
export const PLANT = [3380, 520, 3780, 1280];
export const PLANT_BOX = `const vec4 PLANT = vec4(${PLANT.join('., ')}.);\n`;

/**
 * Leaves that hang free: box, the joint with the stem, the tip, and which channel of the matte holds them. Neighbours
 * use different channels, so a box never shows a piece of the next leaf.
 */
const LEAVES = [
  {box: [3400, 536, 3506, 650], joint: [3501, 564], tip: [3409, 643], side: 0},
  {box: [3464, 572, 3590, 778], joint: [3553, 616], tip: [3491, 770], side: 1},
  {box: [3438, 778, 3522, 942], joint: [3503, 812], tip: [3463, 935], side: 0},
  {box: [3607, 572, 3760, 766], joint: [3681, 614], tip: [3690, 758], side: 0},
  {box: [3548, 768, 3600, 884], joint: [3594, 797], tip: [3574, 873], side: 0},
  {box: [3494, 1106, 3608, 1270], joint: [3558, 1137], tip: [3545, 1262], side: 0},
  {box: [3612, 1037, 3690, 1131], joint: [3644, 1046], tip: [3676, 1121], side: 1},
  {box: [3642, 1140, 3727, 1244], joint: [3649, 1161], tip: [3718, 1240], side: 0},
];

/** What the slow air does to a leaf at the most: its tip gives by so many pixels. */
const GIVES = 16;

const VERTEX = `${HEADER}${DRAUGHT}
layout(location = 0) in vec2 aRest;
uniform vec2 uJoint, uTip;
uniform vec2 uPose;      // how far the leaf leans, in radians, and how far its tip rises towards us, 0 to 1
out vec2 vRest; out float vLight;
void main() {
  vec2 from = aRest - uJoint, along = uTip - uJoint;
  float size = length(along);
  vec2 seen = from * (1. - uPose.y * vec2(.02, .035) * length(from) / size);
  vRest = aRest; vLight = 1. + uPose.y * (.06 + .04 * from.x / 60.);
  gl_Position = vec4((uJoint + seen + leaning(seen, along / size, size, uPose.x)) * uView.xy + uView.zw, 0., 1.);
}`;

const FRAGMENT = `${FRAGMENT_HEADER}${PLANT_BOX}
uniform sampler2D uLeaves;
uniform vec2 uSide;
in vec2 vRest; in float vLight;
out vec4 color;
void main() {
  float cover = dot(matte(uLeaves, vRest, PLANT).rg, uSide);
  color = vec4(painting(vRest) * vLight, 1.) * cover;
}`;

export function createPlant(gl, {bind}) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const {triangles} = grid(6, 8, () => null);
  const mesh = createMesh(gl, [2], LEAVES.flatMap((_, i) => triangles.map(index => index + i * 63)));
  mesh.update(new Float32Array(LEAVES.flatMap(({box: [left, top, right, bottom]}) =>
    grid(6, 8, (u, v) => [left + (right - left) * u, top + (bottom - top) * v]).points.flat())));

  return {
    draw(time, frame) {
      const {uniforms} = program;
      gl.useProgram(program.program);
      bind(program, frame, time);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      LEAVES.forEach(({joint, tip, side}, i) => {
        gl.uniform2f(uniforms.uJoint, ...joint);
        gl.uniform2f(uniforms.uTip, ...tip);
        // The air comes from the window. A blade follows its stalk a moment later.
        const length = Math.hypot(tip[0] - joint[0], tip[1] - joint[1]);
        gl.uniform2f(uniforms.uPose, -GIVES / length * draught(time, joint, i), draught(time - .5, joint, i));
        gl.uniform2f(uniforms.uSide, 1 - side, side);
        mesh.draw(i * triangles.length, triangles.length);
      });
      gl.disable(gl.BLEND);
    },
  };
}
