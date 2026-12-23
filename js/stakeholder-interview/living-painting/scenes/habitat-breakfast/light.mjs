/**
 * The low sun in the room. Thin dust high above the plain drifts across it, so its light sinks and returns;
 * the patches it throws on the table creep as it climbs.
 */
import {drift} from '../../motion.mjs';

const swell = (time, seconds) => .5 - .5 * Math.cos(2 * Math.PI * time / seconds);

/** Sunlight now, compared with the painted sunrise. It starts there, at rest. */
export const sunlight = time => 1 - .13 * swell(time, 9.7) - .09 * swell(time, 15.1) + .05 * swell(time, 6.1);

const SHADE_DELAY = .9;            // seconds until a passing shade has crossed the room

/** Set sunlight for any program that uses ROOM_LIGHT. */
export function setRoomLight(gl, uniforms, time) {
  gl.uniform1f(uniforms.uSun, sunlight(time));
  gl.uniform1f(uniforms.uShade, sunlight(Math.max(0, time - SHADE_DELAY)));
}

/** How far the patches of light have moved over the table: the sun climbs, and air shimmers above the plain. */
export function setTableLight(gl, uniforms, time) {
  const climbed = drift(time, {steady: 26, settle: 14});
  const shimmer = Math.sin(time * .42) + .6 * Math.sin(time * .71);
  gl.uniform2f(uniforms.uCrept, -2.6 * climbed + 9 * shimmer, 1.3 * climbed + 11 * shimmer);
}

export const ROOM_LIGHT = `
uniform float uSun;
uniform float uShade;    // sunlight a moment ago, for what the shade reaches later

/* Light that dust or distance weakens turns redder; stronger light turns golden. */
vec3 sunTint(float light) {
  return pow(vec3(max(light, .05)), light < 1. ? vec3(.62, 1.04, 1.3) : vec3(1.2, .85, .5));
}

/* How much sunlight this place in the room has, compared with the painting. Only what the sun reaches answers it: warm,
   bright paint. Shadows are lit by the room. */
float roomSun(vec2 p) {
  vec3 around = softPainting(p, 26.);
  float sunlit = smoothstep(.1, .62, around.r) * smoothstep(.02, .2, around.r - around.b);
  float light = mix(uShade, uSun, smoothstep(0., 3840., p.x + p.y * .4));
  return mix(1., light, sunlit);
}

/* What that does to its colour. More sun turns warm paint towards cream gold, never towards red. */
vec3 sunlitTint(float light) { return light < 1. ? sunTint(light) : pow(vec3(light), vec3(.8, 1.1, 1.5)); }
`;

export const TABLE_LIGHT = `
uniform sampler2D uTable;          // red: sunlight on the bare wood, green: where patches from the window may move
uniform vec2 uCrept;
const vec4 TABLE = vec4(0., 1040., 3840., 2160.);

/* The light in the room now, compared with the painting. The patches of sun on the wood move; the wood does not. */
vec3 roomLight(vec2 p) {
  float light = roomSun(p);
  if (p.y > TABLE.y) {
    vec2 table = matte(uTable, p, TABLE).rg;
    if (table.g > 0.) light *= mix(1., clamp((matte(uTable, p - uCrept, TABLE).r + .09) / (table.r + .09), .75, 1.18), table.g);
    // The patches are the strongest light in the room and stay it, however the two dimmings meet.
    light = max(light, .9 * smoothstep(.3, .6, table.r));
  }
  return sunlitTint(light);
}

/* The coffee is never quite still, so the window mirrored in it trembles. */
vec3 coffee(vec2 p) {
  vec2 away = (p - vec2(2963., 1158.)) / vec2(176., 34.);
  float open = smoothstep(1., .62, length(away)) * smoothstep(0., 2., uTime);
  if (open <= 0.) return painting(p);
  float rings = sin(length(away * vec2(1., .8)) * 19. - uTime * 3.1) * .5 + sin(away.x * 11. + away.y * 6. + uTime * 2.1) * .6;
  float roll = 1.2 * sin(away.y * 5. - uTime * 2.3 + away.x * 2.) + .35 * sin(away.y * 10. + uTime * 3.3);
  return painting(p + open * vec2(roll * 2.6, rings * 1.1));
}
`;
