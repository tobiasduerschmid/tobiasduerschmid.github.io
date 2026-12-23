import {createMesh, createProgram} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {DRAUGHT, draught} from '../../draught.mjs';
import {grid} from '../../solid.mjs';
import {CAMERA, NEAR, setCamera} from './camera.mjs';
import {ROOM_LIGHT, setRoomLight} from './light.mjs';

/** Every leaf, back to front: its place in the painting, its place in leaves.webp, where its stem holds it, its tip. */
const LEAVES = [
  {box: [452, 71, 572, 146], atlas: [0, 718], hinge: [464, 92], tip: [564, 137]},
  {box: [357, 418, 429, 511], atlas: [687, 585], hinge: [408, 439], tip: [369, 503]},
  {box: [-20, 249, 115, 378], atlas: [0, 585], hinge: [106, 278], tip: [22, 361]},
  {box: [-20, 842, 76, 948], atlas: [232, 585], hinge: [66, 875], tip: [0, 939]},
  {box: [-20, 594, 60, 698], atlas: [603, 585], hinge: [39, 617], tip: [0, 689]},
  {box: [-20, 372, 133, 555], atlas: [0, 232], hinge: [62, 408], tip: [48, 547]},
  {box: [438, 188, 527, 311], atlas: [139, 585], hinge: [453, 200], tip: [501, 303]},
  {box: [242, -20, 362, 86], atlas: [332, 585], hinge: [311, -33], tip: [333, 78]},
  {box: [345, -20, 488, 86], atlas: [456, 585], hinge: [367, -22], tip: [477, 79]},
  {box: [504, 155, 648, 294], atlas: [583, 419], hinge: [514, 200], tip: [640, 286]},
  {box: [344, 51, 491, 222], atlas: [404, 232], hinge: [378, 89], tip: [481, 214]},
  {box: [523, 300, 652, 497], atlas: [172, 0], hinge: [533, 319], tip: [625, 489]},
  {box: [396, 350, 514, 500], atlas: [342, 419], hinge: [448, 383], tip: [434, 493]},
  {box: [402, 514, 511, 676], atlas: [0, 419], hinge: [425, 523], tip: [451, 669]},
  {box: [273, 674, 390, 825], atlas: [221, 419], hinge: [307, 700], tip: [382, 814]},
  {box: [175, 782, 279, 938], atlas: [113, 419], hinge: [186, 816], tip: [271, 928]},
  {box: [47, 713, 164, 881], atlas: [555, 232], hinge: [67, 734], tip: [137, 873]},
  {box: [74, 924, 189, 1068], atlas: [464, 419], hinge: [132, 942], tip: [111, 1060]},
  {box: [171, 471, 310, 659], atlas: [498, 0], hinge: [213, 498], tip: [256, 651]},
  {box: [87, 591, 215, 770], atlas: [157, 232], hinge: [108, 610], tip: [159, 762]},
  {box: [182, 65, 293, 241], atlas: [289, 232], hinge: [214, 94], tip: [241, 234]},
  {box: [29, 26, 218, 219], atlas: [305, 0], hinge: [128, 83], tip: [111, 210]},
  {box: [97, 281, 265, 509], atlas: [0, 0], hinge: [169, 314], tip: [177, 502]},
];
const STEMS = [0, 440, 440, 960];    // the part of the painting that stems.webp covers
const LEAF_CELLS = 5, STEM_ROWS = 24;

const PLANT_NEAR = NEAR.plant.toFixed(4);

const VERTEX = `${HEADER}${CAMERA}${DRAUGHT}
layout(location = 0) in vec2 aRest;     // where the painting shows this point
layout(location = 1) in vec2 aPicture;  // and where its cut-out lies in the atlas
layout(location = 2) in vec3 aLeaf;     // hinge, number of the leaf
layout(location = 3) in vec2 aTip;
uniform vec4 uPose[${LEAVES.length}];   // air on the leaf (0 to 1), how far its tip leans, where that was a moment ago, how far its shoot has carried it
out vec2 vRest; out vec2 vPicture; out float vLight;
const float FACING = .5;                // no painted leaf quite faces us
const float TURNS = radians(4.);
void main() {
  vec4 pose = uPose[int(aLeaf.z)];
  vec2 stalk = aTip - aLeaf.xy, away = aRest - aLeaf.xy;
  float size = length(stalk);
  vec2 along = stalk / size, across = vec2(-along.y, along.x);
  float side = dot(away, across), turned = cos(FACING + pose.x * TURNS) / cos(FACING);
  // The tip follows last.
  float lean = mix(pose.y, pose.z, clamp(dot(away, along) / size, 0., 1.));
  vec2 place = aRest + across * side * (turned - 1.) + leaning(away, along, size, lean / size) + vec2(pose.w, 0.);
  vRest = aRest; vPicture = aPicture;
  // The two halves meet at the midrib like a shallow roof: as one turns to the light, the other turns away.
  vLight = 1. + pose.x * (.03 - .07 * clamp(side / size * 3., -1., 1.));
  gl_Position = vec4(seenAt(place, ${PLANT_NEAR}) * uView.xy + uView.zw, 0., 1.);
}`;

/* A shaded leaf turns darker and slightly greener, because the light of the room takes over. */
const LEAF_LIGHT = `${ROOM_LIGHT}
vec3 leafLight(vec2 p) {
  float light = roomSun(p);
  return light < 1. ? pow(vec3(light), vec3(1.12, .92, .9)) : sunlitTint(light);
}
`;

const FRAGMENT = `${FRAGMENT_HEADER}${LEAF_LIGHT}
uniform sampler2D uLeaves;
in vec2 vRest; in vec2 vPicture; in float vLight;
out vec4 color;
void main() {
  vec2 size = vec2(textureSize(uLeaves, 0));
  vec4 leaf = sharpWithAlpha(uLeaves, vPicture / size, size);
  color = vec4(leaf.rgb * vLight * leafLight(vRest), 1.) * leaf.a;
}`;

const STEM_VERTEX = `${HEADER}${CAMERA}
layout(location = 0) in vec2 aRest;
layout(location = 1) in float aSway;
out vec2 vRest;
void main() {
  vRest = aRest;
  gl_Position = vec4(seenAt(aRest + vec2(aSway, 0.), ${PLANT_NEAR}) * uView.xy + uView.zw, 0., 1.);
}`;

const STEM_FRAGMENT = `${FRAGMENT_HEADER}${LEAF_LIGHT}
uniform sampler2D uStems;
in vec2 vRest;
out vec4 color;
const vec4 BOX = vec4(${STEMS.map(value => value.toFixed(1)).join(', ')});
void main() {
  vec4 stem = sharpWithAlpha(uStems, boxed(vRest, BOX), BOX.zw - BOX.xy);
  color = vec4(stem.rgb * leafLight(vRest), 1.) * stem.a;
}`;

// In painting pixels, where the air presses hardest. The vent is on the right, so everything gives way to the left.
const TIP_GIVES = 12, SHOOT_GIVES = 19;
const FOLLOWS = .5;                // seconds by which a tip lags behind its foot
const SHOOTS = {held: 330, end: 1060, middle: [220, 720]};    // heights where the trailing shoots leave the pot and end
const CORNER = 86;                 // picks the air of this corner of the room: swells come and go here all through the shot

/** How much of a shoot's give has built up at this height: it is held by the pot and bends more the longer it hangs. */
const loose = y => Math.min(1, Math.max(0, (y - SHOOTS.held) / (SHOOTS.end - SHOOTS.held))) ** 2;

/** How far the slow air of the room has carried a trailing shoot sideways at this height. */
const shootLeans = (time, y) => -SHOOT_GIVES * loose(y) * draught(time - FOLLOWS * loose(y), SHOOTS.middle, CORNER);

function leafPose(time, {hinge}, number) {
  // Neighbours share the air, and each feels it a little apart.
  const airAt = moment => draught(moment, hinge, CORNER + 4 * (number * .618034 % 1));
  // A leaf far down a shoot is carried along by it and has less left to give of its own.
  const gives = TIP_GIVES * (1 - .7 * loose(hinge[1]));
  const air = airAt(time);
  return [air, air * gives, airAt(time - FOLLOWS) * gives, shootLeans(time, hinge[1])];
}

function leafMesh(gl) {
  const vertices = [], indices = [];
  LEAVES.forEach(({box: [left, top, right, bottom], atlas, hinge, tip}, number) => {
    const first = vertices.length / 9;
    const {points, triangles} = grid(LEAF_CELLS, LEAF_CELLS, (u, v) => [u * (right - left), v * (bottom - top)]);
    for (const [x, y] of points) vertices.push(left + x, top + y, atlas[0] + x, atlas[1] + y, ...hinge, number, ...tip);
    for (const index of triangles) indices.push(first + index);
  });
  const mesh = createMesh(gl, [2, 2, 3, 2], indices);
  mesh.update(new Float32Array(vertices));
  return mesh;
}

export function createPlant(gl, {bind}) {
  const leafProgram = createProgram(gl, VERTEX, FRAGMENT);
  const stemProgram = createProgram(gl, STEM_VERTEX, STEM_FRAGMENT);
  const leaves = leafMesh(gl);
  const [left, top, right, bottom] = STEMS;
  const ribbon = grid(8, STEM_ROWS, (u, v) => [left + (right - left) * u, top + (bottom - top) * v]);
  const stems = createMesh(gl, [2, 1], ribbon.triangles);

  return {
    draw(time, frame) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(stemProgram.program);
      bind(stemProgram, frame, time);
      setRoomLight(gl, stemProgram.uniforms, time);
      setCamera(gl, stemProgram.uniforms, time);
      stems.update(new Float32Array(ribbon.points.flatMap(([x, y]) => [x, y, shootLeans(time, y)])));
      stems.draw();
      gl.useProgram(leafProgram.program);
      bind(leafProgram, frame, time);
      setRoomLight(gl, leafProgram.uniforms, time);
      setCamera(gl, leafProgram.uniforms, time);
      gl.uniform4fv(leafProgram.uniforms.uPose, LEAVES.flatMap((leaf, i) => leafPose(time, leaf, i)));
      leaves.draw();
    },
  };
}
