import {smoothstep} from './solid.mjs';

/**
 * How plants move indoors. The air of a room comes in slow, uneven swells. Where one passes, a leaf gives way over
 * about five seconds and comes back as slowly. Nothing beats time, nothing flutters, and nothing stands still for long.
 * Both forms below give 0 at rest and 1 where the air presses hardest, and both begin at rest.
 */
const SWELL = 5;                   // seconds from a calm to the next swell, and from there to the next calm
const TRAVELS = 870;               // painting pixels that the air crosses from left to right in that time
const DEPTH = 900;                 // painting pixels between lines of air that differ
const STILL = [.24, .76];          // below the first the air is too slow to move a leaf
const GATHERS = 4;                 // seconds until the air of a scene has begun to move

/**
 * How strong the air is at one turn, 0 to 1: calms (even) and swells (odd) alternate, each as deep or as high as chance
 * will have it. The chance comes from whole numbers, in which a script and a shader agree to the last digit.
 */
function strength(turn, line) {
  let mixed = (Math.imul(turn, 374761393) + Math.imul(line, 668265263)) | 0;
  mixed = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
  const chance = ((mixed ^ (mixed >>> 16)) & 0xffff) / 0xffff;
  return ((turn & 1) + chance) / 2;
}
const eased = t => t * t * t * (t * (t * 6 - 15) + 10);

/** The turns blended by a cubic spline, which unlike plain noise never pauses at each of them. */
function flow(x, y) {
  const [turn, row] = [Math.floor(x), Math.floor(y)];
  const f = x - turn, g = 1 - f;
  const weights = [g ** 3, 3 * f ** 3 - 6 * f ** 2 + 4, 3 * g ** 3 - 6 * g ** 2 + 4, f ** 3];
  const along = line => weights.reduce((sum, weight, i) => sum + weight / 6 * strength(turn - 1 + i, line), 0);
  return along(row) + (along(row + 1) - along(row)) * eased(y - row);
}

/** The air at a place in the painting. `own` sets neighbours a little apart: any number of the leaf's own. */
export function draught(time, [x, y], own = 0) {
  const air = flow(time / SWELL - x / TRAVELS + own * .12, y / DEPTH + own * .11 + 40);
  return smoothstep(STILL[0], STILL[1], air) * smoothstep(0, GATHERS, time);
}

/** The same air for shaders: `float draught(float time, vec2 at, float own)`. */
export const DRAUGHT = `
float airStrength(int turn, int line) {
  uint mixed = uint(turn) * 374761393u + uint(line) * 668265263u;
  mixed = (mixed ^ (mixed >> 13u)) * 1274126177u;
  return (float(turn & 1) + float((mixed ^ (mixed >> 16u)) & 0xffffu) / 65535.) / 2.;
}
vec4 airStrengths(int turn, int line) {
  return vec4(airStrength(turn - 1, line), airStrength(turn, line), airStrength(turn + 1, line), airStrength(turn + 2, line));
}
float draught(float time, vec2 at, float own) {
  vec2 p = vec2(time / ${SWELL.toFixed(1)} - at.x / ${TRAVELS.toFixed(1)} + own * .12, at.y / ${DEPTH.toFixed(1)} + own * .11 + 40.);
  vec2 cell = floor(p), f = p - cell;
  float g = 1. - f.x, across = f.y * f.y * f.y * (f.y * (f.y * 6. - 15.) + 10.);
  vec4 weights = vec4(g * g * g, 3. * f.x * f.x * f.x - 6. * f.x * f.x + 4., 3. * g * g * g - 6. * g * g + 4., f.x * f.x * f.x) / 6.;
  float air = dot(weights, mix(airStrengths(int(cell.x), int(cell.y)), airStrengths(int(cell.x), int(cell.y) + 1), across));
  return smoothstep(${STILL[0]}, ${STILL[1]}, air) * smoothstep(0., ${GATHERS.toFixed(1)}, time);
}
/* A leaf bends from its stalk: its foot stays, its tip gives most. Offset of a point that lies at \`from\` the foot,
   for a leaf that runs \`along\` for \`size\` pixels and leans by \`angle\` at the tip. */
vec2 leaning(vec2 from, vec2 along, float size, float angle) {
  float reached = clamp(dot(from, along) / size, 0., 1.25);
  return vec2(-from.y, from.x) * angle * reached;
}
`;
