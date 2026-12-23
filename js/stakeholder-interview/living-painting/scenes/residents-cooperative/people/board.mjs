import {FRAGMENT_HEADER, HEADER} from '../../../shaders.mjs';
import {grid} from '../../../solid.mjs';
import {createMesh, createProgram} from '../../../webgl.mjs';
import {ROUND} from './board-acts.mjs';
import {HER_BONES} from './board-arms.mjs';
import {boardPose, herRest, photosTurned} from './board-pose.mjs';
import {VIEW, WALL} from './board-view.mjs';
import {boilersuit} from './clothes.mjs';
import {createFigure} from './figure.mjs';
import {BOARD, FRIENDS, LANDSCAPE, UNVEILED} from './sheets.mjs';

/** The woman at the board, the photos she hangs up, and the wall behind them. */

const FRIENDS_CLIP = [3367, 843], LANDSCAPE_CLIP = [3433, 1022];      // what the photos hang from

/** Colours in shares of the light, and how far below the elbow her sleeves end, in metres. */
const LOOK = {cloth: [.174, .0322, .0075], skin: [.5, .18, .088], boots: [.092, .05, .031], glow: [.26, .13, .05], rolled: .185};
/** The lamp over the bench is to her left and in front of the wall. */
const LIT = {from: [-.7, .46, -.55], lamp: [.96, .7, .46], sky: [.47, .37, .3], floor: [.36, .19, .095]};
const ON_WALL = {onto: [0, 0, 1, WALL], along: [.72, -.34, 1], soft: 19, dark: .5, fades: .6};
const ON_FLOOR = {onto: [0, 1, 0, .004], along: [.22, -1, .1], soft: 9, dark: .62, fades: 7};

const VERTEX = `${HEADER}
layout(location = 0) in vec2 aSeen;
layout(location = 1) in vec2 aRest;      // where it is in the sheet of colours
out vec2 vRest;
void main() { vRest = aRest; gl_Position = vec4(aSeen * uView.xy + uView.zw, 0., 1.); }`;

const FRAGMENT = `${FRAGMENT_HEADER}
uniform sampler2D uPeopleColours;
in vec2 vRest;
out vec4 color;
${UNVEILED}
void main() {
  vec2 size = vec2(textureSize(uPeopleColours, 0));
  vec4 seen = sharpWithAlpha(uPeopleColours, vRest / size, size);
  float edge = within(vRest, vec4(0., 0., ${BOARD.patch[2]}., ${BOARD.patch[3]}.), 5.);
  color = vec4(seen.rgb, 1.) * unveiled(seen.a) * (vRest.x < ${BOARD.patch[2]}. && vRest.y < ${BOARD.patch[3]}. ? edge : 1.);
}`;

function turn([x, y], [aboutX, aboutY], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [aboutX + (x - aboutX) * c - (y - aboutY) * s, aboutY + (x - aboutX) * s + (y - aboutY) * c];
}

/** `figure` is the file with her sculpted figure. */
export function createBoard(gl, tools, figure) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const pieces = [BOARD, LANDSCAPE, FRIENDS];
  const quads = pieces.map(({box: [left, top, right, bottom], patch: [x, y, wide, high]}) =>
    grid(1, 1, (u, v) => ({at: [left + (right - left) * u, top + (bottom - top) * v], from: [x + wide * u, y + high * v]})));
  const mesh = createMesh(gl, [2, 2], quads.flatMap(({triangles}, i) => triangles.map(corner => i * 4 + corner)));
  const vertices = new Float32Array(quads.length * 16);
  const woman = createFigure(gl, tools, figure, {
    names: HER_BONES, rest: herRest(), clothes: boilersuit, camera: VIEW, lit: LIT,
  });
  return {
    draw(time, frame) {
      const {friends, landscape} = photosTurned(time);
      const angles = [[[0, 0], 0], [LANDSCAPE_CLIP, landscape], [FRIENDS_CLIP, friends]];
      quads.forEach(({points}, i) => points.forEach(({at, from}, corner) => vertices.set([...turn(at, ...angles[i]), ...from], (i * 4 + corner) * 4)));
      mesh.update(vertices);
      gl.useProgram(program.program);
      tools.bind(program, frame, time);
      mesh.draw();
      const she = {bones: boardPose(time), moment: time / ROUND * woman.moments, look: LOOK};
      woman.shade(time, frame, {...she, ...ON_WALL});
      woman.shade(time, frame, {...she, ...ON_FLOOR});
      woman.draw(time, frame, {...she, light: [1, 1, 1]});
    },
  };
}
