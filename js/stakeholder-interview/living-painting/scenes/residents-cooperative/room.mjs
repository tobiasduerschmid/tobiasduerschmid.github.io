import {DRAUGHT} from '../../draught.mjs';
import {drift} from '../../motion.mjs';
import {FRAGMENT_HEADER, FULL_FRAME_VERTEX} from '../../shaders.mjs';
import {smoothstep} from '../../solid.mjs';
import {createProgram} from '../../webgl.mjs';
import {SUNBEAMS, SUNLIGHT} from './air.mjs';
import {SHEET} from './leaves.mjs';
import {places} from './people/people.mjs';

const glslBox = box => `vec4(${box.map(value => value.toFixed(1)).join(', ')})`;

/**
 * Where a picture lies that shares a sheet with others: its first pixel on the sheet, and how many painting pixels
 * one pixel of the sheet covers. The answer is the box of the painting that the whole sheet would cover.
 */
const sheetBox = ([left, top], [column, row], scale, [width, height]) =>
  glslBox([left - column * scale, top - row * scale, left + (width - column) * scale, top + (height - row) * scale]);
const MATTES = [960, 608];

/** The painting without the walkers, leaves and lamps that are drawn over it. Everything below reads the painting here. */
const STILL = `${places.glsl}
uniform sampler2D uFoliage, uFoliageMatte;
const vec4 ROOF = vec4(0., 0., 1360., 960.), ROOF_SHEET = ${sheetBox([0, 0], [0, 0], 1, SHEET)};
const vec4 WALL = vec4(2820., 496., 3620., 1456.), WALL_SHEET = ${sheetBox([2820, 496], [1368, 0], 1, SHEET)};
uniform float uWake;     // 0 in the painted pose, 1 once the air has begun to move
uniform float uBare;     // 0 while the leaves still cover their painted places exactly, then 1
bool inside(vec2 p, vec4 box) { return all(greaterThanEqual(p, box.xy)) && all(lessThan(p, box.zw)); }
vec3 behindLeaves(vec2 p, vec3 seen, vec4 sheet) {
  float hole = uBare * matte(uFoliageMatte, p, sheet).r;
  return hole > 0. ? mix(seen, plate(uFoliage, p, sheet), hole) : seen;
}
vec3 still(vec2 p) {
  vec3 seen = withoutPeople(p);
  if (inside(p, ROOF)) return behindLeaves(p, seen, ROOF_SHEET);
  if (inside(p, WALL)) return behindLeaves(p, seen, WALL_SHEET);
  return seen;
}
float brightness(vec3 light) { return dot(light, vec3(.3, .59, .11)); }`;

/** Film stretched between the ribs: it breathes, and the light on its streaks wanders. */
const FILM = `
vec3 film(vec2 p, float loose) {
  float wave = p.x * .0052 + p.y * .0088;
  vec2 billow = vec2(2.2 * sin(wave - uTime * .33) + 1.2 * sin(wave * 2.1 + uTime * .24 + 1.), 1.6 * sin(p.x * .0047 - p.y * .006 + uTime * .28));
  vec3 seen = still(p + billow * loose * uWake);
  vec3 broad = softPainting(p, 44.);
  // The brightest streaks answer least, or they would turn into wires.
  float streak = max(0., brightness(seen) - brightness(broad)) * smoothstep(-.12, .1, seen.r - seen.b);
  float sweep = noise(vec2(p.x / 520. - uTime * .09, p.y / 760. + uTime * .03));
  float glow = uWake * loose * (1.1 * smoothstep(.35, .85, sweep) - .4);
  return (seen + streak * glow * smoothstep(.95, .45, brightness(seen)) * vec3(1.1, .8, .52)) * mix(1., sunlight(p), .22 * loose);
}`;

/** Sun on the floor. The matte holds the share of the painted light that comes straight from the sun. */
const FLOOR = `
const vec4 GROUND = vec4(480., 1280., 3840., 2160.), GROUND_SHEET = ${sheetBox([480, 1280], [0, 244], 4, MATTES)};
const vec3 WARMTH = vec3(1., .93, .75);       // sunlight adds more red than blue, so it also takes more red away
const float COPPER = .73;                     // green for red where a golden reflection loses its sun
vec3 onFloor(vec2 p, vec3 seen) {
  vec2 here = matte(uRoomMattes, p, GROUND_SHEET).rg;
  if (here.g < .01) return seen;
  // The patches creep as the sun climbs, and their light swells and fades with the cloud.
  vec2 creep = vec2(20., 3.) * sin(uTime * .1) * smoothstep(1300., 1700., p.y);
  float there = matte(uRoomMattes, min(p + creep, GROUND.zw - 8.), GROUND_SHEET).r;
  float light = (1. - here.r) * (1. + sunlight(p) * there / (1. - there));
  // Reflections glide over the polish.
  float gloss = noise(vec2(p.x / 74. + uTime * .13, p.y / 11. - uTime * .05)) + noise(vec2(p.x / 31. - uTime * .19, p.y / 6.));
  light += here.r * (gloss - 1.) * .4 * uWake;
  vec3 lit = seen * pow(vec3(light), WARMTH);
  // Dimmed gold is olive. On this floor it turns to copper instead.
  lit.g = min(lit.g, lit.r * mix(1., COPPER, smoothstep(0., .2, 1. - light)));
  return mix(seen, lit, here.g);
}`;

/** Beyond the glass: dust runs low over the plain, clouds cross the morning sky, a mast and a dome blink. */
const OUTSIDE = `
uniform sampler2D uSky;
const vec4 SKY = vec4(3080., 112., 3840., 400.);
const float GLOW = 6.5;                       // the mip level that shows the light behind the clouds without them
uniform vec2 uClouds;                         // how far they have drifted
vec3 cloud(vec2 p) {
  vec2 from = p - uClouds;
  return plate(uSky, from, SKY) * textureLod(uSky, boxed(p, SKY), GLOW).rgb / textureLod(uSky, boxed(from, SKY), GLOW).rgb;
}
vec3 dusty(vec2 p, vec3 seen) {
  bool right = p.x > 3000.;
  float height = right ? 590. - p.y : 868. - .068 * (p.x - 1000.) - p.y;
  float low = smoothstep(-20., 24., height) * exp(-pow(height / (right ? 120. : 105.), 2.));
  float gusts = fbm(vec2(p.x / 250. - uTime * .06, height / 52. + uTime * .03));
  float wisps = fbm(vec2(p.x / 90. - uTime * .18, height / 20. + uTime * .04));
  float dust = low * smoothstep(.36, .62, gusts) * (.3 + 1.25 * wisps) * smoothstep(0., 3., uTime);
  // Dust takes the light of the sky low over the ridge beside it.
  vec3 lit = right ? softPainting(vec2(3560., 330.), 50.) * vec3(1.08, .96, .86) : softPainting(vec2(2140., 480.), 50.) * vec3(1.3, 1.16, 1.02);
  return mix(seen, lit, min(.7, (right ? .7 : .95) * dust));
}
float lamp(vec2 p, vec2 at, float radius) { vec2 d = (p - at) / max(radius, uPixel); return exp(-dot(d, d)); }
float blink(float seconds, float delay) { float t = fract(uTime / seconds + delay); return smoothstep(0., .1, t) * smoothstep(.34, .16, t); }
vec3 beacons(vec2 p) {
  float mast = blink(3.4, .72), dome = blink(4.3, .4);
  return vec3(1., .3, .16) * (mast * (lamp(p, vec2(2480.5, 691.), 3.6) + .22 * lamp(p, vec2(2480.5, 691.), 15.))
    + dome * (lamp(p, vec2(2673., 698.), 3.2) + .2 * lamp(p, vec2(2673., 698.), 13.)));
}
vec3 outside(vec2 p, vec3 seen, float glass, float sky) {
  if (sky > .01) seen += sky * (cloud(p) - plate(uSky, p, SKY));
  return mix(seen, dusty(p, seen) + beacons(p), glass);
}`;

/** The beds at the back: small leaves lean a little, and cool mist from the pipes drifts through. */
const BACK_BEDS = `
const vec4 BEDS = vec4(0., 840., 1720., 1400.), BEDS_SHEET = ${sheetBox([0, 840], [0, 468], 4, MATTES)};
vec3 beds(vec2 p) {
  vec2 may = matte(uRoomMattes, p, BEDS_SHEET).rg;       // how freely it moves, and whether the air before it is open
  // Leaves this small and far away lean by three pixels at most, no two beside each other quite alike.
  vec3 seen = still(p - vec2(3., .9) * may.r * draught(uTime, p, 3. * noise(p / 60.)));
  float band = smoothstep(960., 1090., p.y) * smoothstep(1215., 1130., p.y);
  float wisps = fbm(vec2(p.x / 240. - uTime * .05, p.y / 74. + uTime * .03));
  float mist = band * may.g * smoothstep(.3, .74, wisps) * smoothstep(0., 4., uTime);
  vec3 lit = softPainting(p - vec2(0., 40.), 170.) * vec3(1.12, 1.18, 1.3) + vec3(.05, .055, .07);
  return mix(seen, lit, .5 * mist);
}`;

/** The woven hanging gives a little at its fringe. */
const WEAVING = `
const vec4 WEAVING = vec4(3646., 800., 3838., 1086.);
vec3 weaving(vec2 p) {
  vec2 at = boxed(p, WEAVING);
  float free = at.y * at.y * smoothstep(1., .86, at.y) * smoothstep(0., .16, at.x) * smoothstep(1., .84, at.x);
  return still(p - vec2(3., 0.) * free * draught(uTime, WEAVING.xy, at.x));
}`;

const ROOM = `${FRAGMENT_HEADER}
uniform sampler2D uRoomMattes;${STILL}${DRAUGHT}${SUNLIGHT}${SUNBEAMS}${FILM}${FLOOR}${OUTSIDE}${BACK_BEDS}${WEAVING}
const vec4 UPPER_SHEET = ${sheetBox([0, 0], [0, 0], 4, MATTES)};
in vec2 vPoint;
out vec4 color;
void main() {
  vec2 p = vPoint;
  vec3 mask = p.y < 956. ? matte(uRoomMattes, p, UPPER_SHEET) : vec3(0.);
  vec3 seen;
  if (mask.r > .01) seen = film(p, mask.r);
  else if (inside(p, BEDS)) seen = beds(p);
  else if (inside(p, WEAVING)) seen = weaving(p);
  else seen = still(p);
  if (mask.g + mask.b > .01) seen = outside(p, seen, mask.g, mask.b);
  if (inside(p, GROUND)) seen = onFloor(p, seen);
  // The shafts show in the hazy air, most against what is dark.
  float beams = sunbeams(p);
  if (beams > 0.) {
    float open = inside(p, BEDS) ? matte(uRoomMattes, p, BEDS_SHEET).g : 1.;
    seen += (1. - seen) * vec3(.42, .25, .11) * beams * sunlight(p) * open;
  }
  color = vec4(seen, 1.);
}`;

const CLOUDS = [2, -.32];                 // painting pixels a second, along the painted streaks

export function createRoom(gl, {bind}) {
  const room = createProgram(gl, FULL_FRAME_VERTEX, ROOM);
  const empty = gl.createVertexArray();
  return {
    draw(time, frame, {wake, bare}) {
      gl.useProgram(room.program);
      bind(room, frame, time);
      gl.uniform1f(room.uniforms.uWake, wake);
      gl.uniform1f(room.uniforms.uBare, bare);
      const drifted = drift(time, {steady: 20, settle: 25}) * smoothstep(0, 2, time);
      gl.uniform2f(room.uniforms.uClouds, CLOUDS[0] * drifted, CLOUDS[1] * drifted);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
