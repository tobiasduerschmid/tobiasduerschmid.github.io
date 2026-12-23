/**
 * A camera that glides to the right and a little towards the table. Everything shifts by its nearness, which is
 * 1 / distance: 0 for the valley, 1 for the wall with the window, more for all that stands in front of it.
 * It also turns while it glides, so the wall keeps its place, the valley slides one way behind the window,
 * and the things on the table slide the other way.
 */
import {drift} from '../../motion.mjs';

const GLIDE = 24;                  // painting pixels by which the valley moves against the window frame over the shot
const PUSH = .045;                 // the way to the wall that the camera covers
const CLOSER = .021;               // enlarges the whole view, so the picture's borders stay covered
const AIM = [1860, 1160];          // the place in the painting the camera moves towards: the bowl
const STARTS = 2;                  // seconds until it has gathered way
const PATH = {steady: 20, settle: 6};    // it glides on evenly, then comes to a halt for someone who stays
const SHOT = 24;

const travelled = time => drift(time - STARTS * (1 - Math.exp(-time / STARTS)), PATH);

/** Where the camera is, for any program that uses CAMERA. It starts at rest in the painted view. */
export function setCamera(gl, uniforms, time) {
  const way = travelled(time) / travelled(SHOT);
  gl.uniform3f(uniforms.uCamera, GLIDE * way, PUSH * way, 1 + CLOSER * way);
}

// The table is level and we look straight ahead, so its nearness grows evenly from eye level down.
const EYE_LEVEL = 352, WALL_FOOT = 1085;
/** How near the table is where it is seen at height y. Whatever stands there is as near. */
export const tableNearness = y => (y - EYE_LEVEL) / (WALL_FOOT - EYE_LEVEL);

/** The mug and the bowl touch the table here, the pot hangs in front of the wall. */
export const NEAR = {mug: tableNearness(1600), bowl: tableNearness(1890), plant: 1.35};

export const CAMERA = `
uniform vec3 uCamera;    // sideways, forwards, and how much closer
const vec2 AIM = vec2(${AIM.map(value => value.toFixed(1)).join(', ')});
/* Where the camera sees a point of the painting, and which point it sees at a place in the picture. */
vec2 seenAt(vec2 p, float near) {
  return AIM + (p - AIM + vec2((1. - near) * uCamera.x, 0.)) * uCamera.z / (1. - near * uCamera.y);
}
vec2 paintedAt(vec2 seen, float near) {
  return AIM + (seen - AIM) * (1. - near * uCamera.y) / uCamera.z - vec2((1. - near) * uCamera.x, 0.);
}
/* 0 in the painted view, where the painting itself shows everything best, and 1 once the camera has begun to uncover
   what things hide. */
float underWay() { return min(uCamera.x, 1.); }
`;

export const DEPTH = `
const float VALLEY_NEAR = 0., MUG_NEAR = ${NEAR.mug.toFixed(4)}, BOWL_NEAR = ${NEAR.bowl.toFixed(4)}, PLANT_NEAR = ${NEAR.plant.toFixed(4)};
float tableNearness(float y) { return (y - ${EYE_LEVEL}.) / ${WALL_FOOT - EYE_LEVEL}.; }

/* The rear edge of the table, with its corner behind the tablet. */
float tableEdge(float x) { return 1081. + max(.1218 * (x - 1300.), .062 * (1300. - x)); }

/* The room without the things on the table. Nothing in it is torn off: the bench comes forward to the table's edge,
   and the plain wall beside the plant gives a little. */
float roomNearness(vec2 p) {
  float edge = tableEdge(p.x);
  if (p.y > edge) return tableNearness(p.y);
  float reach = mix(100., 260., smoothstep(2650., 2900., p.x));
  float near = mix(1., tableNearness(edge), smoothstep(edge - reach, edge, p.y));
  return max(near, mix(PLANT_NEAR, 1., smoothstep(0., 100., length(max(p - vec2(535., 450.), 0.)))));
}
vec2 roomAt(vec2 seen) {
  vec2 p = paintedAt(seen, roomNearness(seen));
  p = paintedAt(seen, roomNearness(p));
  return paintedAt(seen, roomNearness(p));
}

/* The tablet stands at an angle: its lower edge runs away from us to the right. */
float tabletNearness(float x) { return tableNearness(1735. - .155 * (x - 470.)); }
vec2 tabletAt(vec2 seen) { return paintedAt(seen, tabletNearness(paintedAt(seen, tabletNearness(seen.x)).x)); }
`;
