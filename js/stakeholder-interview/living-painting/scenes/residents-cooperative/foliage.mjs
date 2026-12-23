import {DRAUGHT} from '../../draught.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {grid} from '../../solid.mjs';
import {createMesh, createProgram} from '../../webgl.mjs';
import {SUNLIGHT} from './air.mjs';
import {leaves, SHEET} from './leaves.mjs';

/**
 * The vines, the ivy, the tomatoes and the lamps. Each leaf or spray that is seen clearly is a piece of its own. It
 * bends from where it grows and slides over what lies behind it. The dense canopy between them keeps still.
 */

const VERTEX = `${HEADER}
layout(location = 0) in vec4 aRest;       // the painted pixel this point carries, and its place on the sheet
layout(location = 1) in vec4 aFoot;       // where the piece grows from, its lean at full draught, its own number
layout(location = 2) in vec3 aAlong;      // from foot to tip as a share of its length, and how much its light answers
uniform float uTime;
${DRAUGHT}
out vec2 vRest; out vec2 vOnSheet; out float vShine; out float vLeaf;
const float LAG = .5;                     // seconds until the tip follows its stalk
const float TURN = .035;                  // how much narrower a leaf looks as it turns about its midrib
void main() {
  vec2 from = aRest.xy - aFoot.xy;
  float air = draught(uTime - LAG * clamp(dot(from, aAlong.xy), 0., 1.), aFoot.xy, aFoot.w);
  vec2 side = normalize(vec2(-aAlong.y, aAlong.x));
  vec2 place = aRest.xy + leaning(from, aAlong.xy, 1., aFoot.z) * air - side * dot(from, side) * TURN * air * aAlong.z;
  vRest = aRest.xy; vOnSheet = aRest.zw;
  vShine = air * aAlong.z; vLeaf = aAlong.z;
  gl_Position = vec4(place * uView.xy + uView.zw, 0., 1.);
}`;

const FRAGMENT = `${FRAGMENT_HEADER}
uniform sampler2D uFoliage, uFoliageMatte;
uniform float uBare;     // 0 while every leaf still lies on its painted place, then 1
in vec2 vRest; in vec2 vOnSheet; in float vShine; in float vLeaf;
out vec4 color;${SUNLIGHT}
const vec2 SHEET = vec2(${SHEET.map(value => value.toFixed(1)).join(', ')});
void main() {
  float cover = sharp(uFoliageMatte, vOnSheet / SHEET, SHEET).r;
  if (cover < .004) discard;
  vec3 paint = mix(painting(vRest), sharp(uFoliage, vOnSheet / SHEET, SHEET), uBare);
  // A lit leaf brightens as it turns to the sun, and loses a little when the sun goes in.
  float lit = smoothstep(.08, .6, paint.g) * vLeaf;
  paint *= mix(1., (1. + .1 * vShine) * mix(1., sunlight(vRest), .4), lit);
  color = vec4(paint, 1.) * cover;
}`;

const AIR_FROM_VENTS = [.87, .5];         // the way the air presses: across the room and a little down
const LEAST = .35;                        // what a leaf still gives that lies along the air
const LIGHT_THINGS = 4;                   // what gives less than this is a fruit or a lamp, and its light stays
const CELL = 14;                          // painting pixels between the points that bend

/** The points and triangles of one piece, numbered from `first`. */
function piece([footX, footY, tipX, tipY, gives, left, top, width, height, sheetX, sheetY], index, first) {
  const length = Math.hypot(tipX - footX, tipY - footY);
  const [alongX, alongY] = [(tipX - footX) / length, (tipY - footY) / length];
  const pressed = AIR_FROM_VENTS[1] * alongX - AIR_FROM_VENTS[0] * alongY;
  const lean = Math.sign(pressed) * Math.max(LEAST, Math.abs(pressed)) * gives / length;
  const own = (index * .618) % 1 * 3;
  const follows = [footX, footY, lean, own, alongX / length, alongY / length, gives < LIGHT_THINGS ? 0 : 1];
  const {points, triangles} = grid(Math.ceil(width / CELL), Math.ceil(height / CELL), (u, v) =>
    [left + width * u, top + height * v, sheetX + width * u, sheetY + height * v, ...follows]);
  return {points, triangles: triangles.map(corner => corner + first)};
}

export function createFoliage(gl, {bind}) {
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const points = [], triangles = [];
  leaves.forEach((leaf, index) => {
    const made = piece(leaf, index, points.length);
    points.push(...made.points);
    triangles.push(...made.triangles);
  });
  const mesh = createMesh(gl, [4, 4, 3], triangles);
  mesh.update(new Float32Array(points.flat()));
  return {
    draw(time, frame, {bare}) {
      gl.useProgram(program.program);
      bind(program, frame, time);
      gl.uniform1f(program.uniforms.uBare, bare);
      mesh.draw();
    },
  };
}
