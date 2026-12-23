import {FRAGMENT_HEADER, HEADER} from '../../../shaders.mjs';
import {createMesh, createProgram} from '../../../webgl.mjs';
import {grid} from '../../../solid.mjs';
import {acts, breath} from './calm.mjs';
import {BOARD, PHOTO, UNVEILED} from './sheets.mjs';
import {byNearness, createSkin} from './skin.mjs';

/**
 * The woman at the board puts up a photo. It hangs a little crooked: she presses the pin in, smooths the print,
 * leans back to see whether it hangs straight, corrects it, looks again, and corrects it once more.
 * She works in the plane of the picture: joints are painted pixels, and every bone turns about the view axis.
 */

const FIGURE = [3104, 890, 3404, 1716];
const CLIP = [3367, 843];                    // the photo hangs from this clip

const REST = {
  heelL: [3138, 1690], ankleL: [3142, 1630], kneeL: [3146, 1470], hipL: [3166, 1290],
  heelR: [3190, 1700], ankleR: [3200, 1630], kneeR: [3216, 1470], hipR: [3240, 1290],
  waist: [3206, 1210], neck: [3204, 1062], crown: [3204, 975],
  shoulderL: [3226, 1062], elbowL: [3246, 1030], wristL: [3268, 962], fingersL: [3296, 918],
  shoulderR: [3262, 1088], elbowR: [3330, 1036], wristR: [3352, 972], fingersR: [3364, 925],
};
const BONES = [
  ['heelL', 'ankleL'], ['ankleL', 'kneeL'], ['kneeL', 'hipL'], ['heelR', 'ankleR'], ['ankleR', 'kneeR'], ['kneeR', 'hipR'],
  ['hipL', 'hipR'], ['waist', 'neck', 1.6], ['neck', 'crown', 1.6],
  ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['wristL', 'fingersL'],
  ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['wristR', 'fingersR'],
];
const TOWARDS_US = [0, 0, 1];
const DEGREE = Math.PI / 180;

const bonesAt = joints => BONES.map(([from, to, reach]) =>
  ({from: [...joints[from], 0], to: [...joints[to], 0], side: TOWARDS_US, reach}));

function turn([x, y], [aboutX, aboutY], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [aboutX + (x - aboutX) * c - (y - aboutY) * s, aboutY + (x - aboutX) * s + (y - aboutY) * c];
}
const by = ([x, y], dx, dy) => [x + dx, y + dy];

// What she does, as [start, seconds, value]. Strokes are painted pixels, turns degrees, the rest shares of the most.
const PRESS = [[.9, .7, 1], [2.1, .6, 0], [12.6, .7, 1], [13.8, .7, 0]];
const STROKE_ACROSS = [[2.9, .9, 20], [4, 1.2, -9], [5.4, .7, 0], [14.6, .9, 18], [15.8, 1.2, 0]];
const STROKE_DOWN = [[2.9, .9, -7], [4, 1.2, 9], [5.4, .7, 0], [14.6, .9, -5], [15.8, 1.2, 0]];
const LEAN_BACK = [[6, 1.2, 1], [7.7, 1, .2], [9.7, 1.2, .9], [11, .8, .2], [16.8, 1.4, 1], [19.6, 1.6, .3]];
const TILT = [[6.3, 1, -5], [7.6, .9, 1], [10, 1, -3.5], [11.1, .9, 0], [17.2, 1.2, 3], [19.8, 1.4, 0]];
const STRAIGHTEN = [[8, 1.1, 2.3], [11.4, .9, 3.3]];
const WEIGHT = [[1.6, 1.3, 8], [5.2, 1.3, -7], [8.4, 1.2, -2], [11.2, 1.3, 5], [14.2, 1.3, 9], [16.8, 1.5, -8], [21, 1.8, 2], [27, 2.4, 5]];
// Whoever watches longer sees her smooth it once more, now and then, and look.
const AGAIN = {from: 22, every: 26, across: [[8, 1, 14], [9.3, 1.4, 0]], tilt: [[12, 1.3, -3], [16, 1.5, 0]]};

const again = time => Math.max(0, time - AGAIN.from) % AGAIN.every;
/** A movement starts at the shoulder and runs out to the fingers: seconds by which each is ahead of the wrist. */
const AHEAD = {shoulder: .16, elbow: .08, fingers: -.1};

const photoAngle = time => acts(time, STRAIGHTEN) * DEGREE;
const stroke = time => [acts(time, STROKE_ACROSS) + acts(again(time), AGAIN.across), acts(time, STROKE_DOWN)];

function boardPose(time) {
  const weight = acts(time, WEIGHT);
  const back = acts(time, LEAN_BACK), press = acts(time, PRESS);
  const breathing = breath(time);
  const tilt = (acts(time, TILT) + acts(again(time), AGAIN.tilt)) * DEGREE;
  const hips = joint => turn(by(joint, weight, 0), by(REST.waist, weight, 0), weight * .0024);
  const chest = joint => by(turn(joint, REST.waist, -weight * .0012 - back * .012 + press * .006), weight * .8, 2 * back - 1.8 * breathing);

  const joints = {...REST};
  joints.hipL = hips(REST.hipL);
  joints.hipR = hips(REST.hipR);
  // The knee of the free leg gives.
  joints.kneeL = by(REST.kneeL, weight * .5 + Math.max(0, weight) * .35, 0);
  joints.kneeR = by(REST.kneeR, weight * .5 + Math.max(0, -weight) * .35, 0);
  joints.waist = by(REST.waist, weight, 0);
  joints.neck = chest(REST.neck);
  joints.crown = turn(chest(REST.crown), joints.neck, tilt);

  const held = (joint, at, [dx, dy] = [0, 0]) => turn(by(joint, dx, dy), CLIP, photoAngle(at));
  const [reach, lift] = stroke(time + AHEAD.shoulder);
  joints.shoulderR = by(chest(REST.shoulderR), reach * .32, lift * .3 - 1.2 * breathing);
  joints.shoulderL = by(chest(REST.shoulderL), 0, -3 * press - 1.2 * breathing);
  joints.wristR = held(REST.wristR, time, stroke(time));
  joints.fingersR = held(REST.fingersR, time + AHEAD.fingers, stroke(time + AHEAD.fingers));
  // Her left hand holds the pin. Pressing, the wrist comes up behind it and the elbow swings out.
  joints.wristL = by(held(REST.wristL, time), 3 * press, -3.5 * press);
  joints.fingersL = held(REST.fingersL, time);
  const elbow = (side, extra) => {
    const at = time + AHEAD.elbow;
    const wrist = held(REST[`wrist${side}`], at, side === 'R' ? stroke(at) : [0, 0]);
    const pull = [0, 1].map(i => .5 * (joints[`shoulder${side}`][i] - REST[`shoulder${side}`][i] + wrist[i] - REST[`wrist${side}`][i]));
    return by(REST[`elbow${side}`], pull[0] + extra[0], pull[1] + extra[1]);
  };
  joints.elbowL = elbow('L', [7 * press, 3 * press]);
  joints.elbowR = elbow('R', [2 * back, 5 * back + 2 * press]);

  const bones = bonesAt(joints);
  bones[BONES.findIndex(([from]) => from === 'waist')].broad = 1 + .012 * breathing;
  return bones;
}

const VERTEX = `${HEADER}
layout(location = 0) in vec2 aSeen;
layout(location = 1) in vec2 aRest;      // the painted pixel it carries
out vec2 vRest;
void main() { vRest = aRest; gl_Position = vec4(aSeen * uView.xy + uView.zw, 0., 1.); }`;

const FRAGMENT = `${FRAGMENT_HEADER}
const vec4 BOX = vec4(${BOARD.box}), OUTLINE = vec4(${BOARD.patch}), WALL = vec4(${BOARD.wall}), PHOTO = vec4(${PHOTO.box}), PRINT = vec4(${PHOTO.patch});
uniform sampler2D uPeopleOutlines, uPeopleColours;
uniform int uPart;
in vec2 vRest;
out vec4 color;
${UNVEILED}
void main() {
  if (uPart == 0) {
    vec2 size = vec2(textureSize(uPeopleColours, 0));
    vec4 wall = sharpWithAlpha(uPeopleColours, (WALL.xy + boxed(vRest, BOX) * WALL.zw) / size, size);
    color = vec4(wall.rgb, 1.) * unveiled(wall.a) * within(vRest, BOX, 6.);
    return;
  }
  vec4 seen = vec4(painting(vRest), 1.);
  if (uPart == 1) {
    vec2 size = vec2(textureSize(uPeopleColours, 0));
    vec4 behindHands = sharpWithAlpha(uPeopleColours, (PRINT.xy + clamp(boxed(vRest, PHOTO), 0., 1.) * PRINT.zw) / size, size);
    seen.rgb = mix(seen.rgb, behindHands.rgb, unveiled(behindHands.a));
  }
  vec4 cover = textureLod(uPeopleOutlines, (OUTLINE.xy + boxed(vRest, BOX) * OUTLINE.zw) / vec2(textureSize(uPeopleOutlines, 0)), 0.);
  color = seen * (uPart == 1 ? cover.g : cover.r);
}`;

const box = ([left, top, right, bottom], columns, rows) =>
  grid(columns, rows, (u, v) => [left + (right - left) * u, top + (bottom - top) * v, 0]);

export function createBoardFigure(gl, {bind}) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const wall = box(BOARD.box, 1, 1), photo = box(PHOTO.box, 1, 1), figure = box(FIGURE, 22, 60);
  const rest = bonesAt(REST);
  const skin = createSkin(figure.points, rest, byNearness(rest, 14));
  const parts = [];
  const indices = [];
  const points = [];
  for (const {points: more, triangles} of [wall, photo, figure]) {
    parts.push({first: indices.length, count: triangles.length});
    for (const index of triangles) indices.push(points.length + index);
    points.push(...more);
  }
  const mesh = createMesh(gl, [2, 2], indices);
  const vertices = new Float32Array(points.flatMap(([x, y]) => [x, y, x, y]));
  const photoStart = wall.points.length, figureStart = photoStart + photo.points.length;
  const put = (index, [x, y]) => { vertices[index * 4] = x; vertices[index * 4 + 1] = y; };

  return {
    draw(time, frame) {
      const angle = photoAngle(time);
      photo.points.forEach((point, i) => put(photoStart + i, turn(point, CLIP, angle)));
      skin(boardPose(time), (x, y, _depth, i) => put(figureStart + i, [x, y]));
      mesh.update(vertices);
      gl.useProgram(program.program);
      bind(program, frame, time);
      parts.forEach(({first, count}, part) => {
        gl.uniform1i(program.uniforms.uPart, part);
        mesh.draw(first, count);
      });
    },
  };
}
