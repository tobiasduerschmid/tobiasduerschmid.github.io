import {createProgram, OWN_UNIT} from '../../webgl.mjs';
import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';
import {LENS} from './lens.mjs';
import {CITY, GLASS} from './window.mjs';

// Where the long painted rivulets run: x every 20 pixels from the top. The first five are fine threads, the last two thick.
const RIVULETS = [
  [3025, 3026, 3026, 3026, 3024, 3022, 3019, 3018, 3017, 3018, 3019, 3021, 3026, 3027, 3028, 3029, 3025, 3022, 3021, 3019, 3018, 3018, 3019, 3019, 3019, 3019, 3019, 3019],
  [3150, 3150, 3150, 3148, 3144, 3142, 3141, 3140, 3143, 3144, 3142, 3141, 3143, 3142, 3139, 3137, 3136, 3133, 3134, 3137, 3136, 3135, 3135, 3135, 3135, 3135, 3135, 3135],
  [3247, 3245, 3243, 3241, 3238, 3231, 3226, 3223, 3220, 3217, 3217, 3217, 3220, 3217, 3212, 3211, 3210, 3209, 3210, 3211, 3211, 3211, 3211, 3211, 3211, 3211, 3211, 3211],
  [3577, 3573, 3569, 3566, 3567, 3568, 3568, 3565, 3561, 3556, 3557, 3560, 3561, 3561, 3561, 3564, 3560, 3556, 3557, 3558, 3558, 3557, 3557, 3556, 3556, 3556, 3555, 3555],
  [3806, 3807, 3808, 3808, 3808, 3808, 3807, 3808, 3808, 3808, 3806, 3803, 3801, 3799, 3797, 3797, 3797, 3796, 3796, 3796, 3796, 3795, 3795, 3795, 3795, 3794, 3794, 3794],
  [3621, 3621, 3620, 3618, 3616, 3614, 3613, 3614, 3614, 3615, 3616, 3618, 3618, 3612, 3607, 3609, 3608, 3609, 3608, 3605, 3607, 3607, 3606, 3605, 3603, 3601, 3600, 3600],
  [3715, 3715, 3712, 3707, 3704, 3701, 3704, 3704, 3705, 3706, 3706, 3704, 3702, 3699, 3695, 3692, 3691, 3688, 3685, 3682, 3679, 3677, 3677, 3677, 3675, 3676, 3676, 3676],
];
const RIVULET_STEP = 20, RIVULET_POINTS = RIVULETS[0].length, THREADS = 5;

const COURSES = `
uniform highp sampler2D uCourses;
float course(int which, float y) {
  float at = clamp(y / ${RIVULET_STEP}., 0., ${RIVULET_POINTS - 1}.);
  int before = int(at);
  float x = texelFetch(uCourses, ivec2(before, which), 0).r;
  return mix(x, texelFetch(uCourses, ivec2(min(before + 1, ${RIVULET_POINTS - 1}), which), 0).r, at - float(before));
}
`;

/** Painted water from one of the thick rivulets, 0 or 1. `across` and `y` say where along its course. */
export const PAINTED_WATER = `${COURSES}
uniform sampler2D uRivulets;            // one strip for each thick rivulet: where the paint is water
const vec2 STRIP = vec2(40., 576.), STRIPS = vec2(STRIP.x * ${RIVULETS.length - THREADS}., STRIP.y);
/*
 * Water is half clear, so it takes on part of the view it now runs in front of. It keeps its own light and dark, but
 * the tint of the lamp it was painted before stays behind.
 */
vec3 waterColor(vec2 was, vec2 now) {
  vec3 here = plate(uCity, now, CITY_BOX);
  vec3 water = max(painting(was) + .36 * (here - plate(uCity, was, CITY_BOX)), .03);
  const vec3 LIGHT = vec3(.3, .5, .2);
  return mix(water, here * dot(water, LIGHT) / max(dot(here, LIGHT), .05), .75 * smoothstep(20., 120., distance(was, now)));
}
vec4 waterAt(int strip, float across, float y, vec2 now) {
  vec2 at = vec2((float(strip) + .5) * STRIP.x + across, y + .5) / STRIPS;
  return vec4(waterColor(vec2(course(strip + ${THREADS}, y) + across, y), now), sharp(uRivulets, at, STRIPS).r);
}
`;

const RIVULET_VERTEX = `${HEADER}
uniform highp sampler2D uCourses;
out vec2 vPoint; flat out int vCourse;
/* Each instance is one tall box around a rivulet. */
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vCourse = gl_InstanceID;
  float middle = texelFetch(uCourses, ivec2(0, gl_InstanceID), 0).r;
  vPoint = vec2(middle + mix(-75., 60., corner.x), corner.y * 575.);
  gl_Position = vec4(vPoint * uView.xy + uView.zw, 0., 1.);
}`;

const RIVULET_FRAGMENT = `${FRAGMENT_HEADER}${CITY}${GLASS}${LENS}${PAINTED_WATER}
in vec2 vPoint; flat in int vCourse;
out vec4 color;
const float LENGTH = 480., JOINT = 40., THREAD_SPACING = 105.;
/* The painted water of a thick rivulet runs down its course. What leaves at the ledge comes back at the top of the other one. */
vec4 returning(float across, float y, float turns) {
  int strip = int(mod(float(vCourse - ${THREADS}) - turns, 2.));
  return waterAt(strip, mod(turns, 2.) > .5 ? -across : across, y, vPoint);   // the same water never looks the same twice
}
vec4 thickWater(float across, float flow, float lane) {
  float surge = noise(vec2(vPoint.y / 95. - flow * .9, lane * 7.3)) - noise(vec2(vPoint.y / 95., lane * 7.3));
  float swell = noise(vec2(vPoint.y / 60. - flow * 1.9, lane * 3.7 + 20.)) - .5;
  float y = vPoint.y - flow * 40. * (1. + .2 * hash(vec2(lane, 4.))) - surge * 24.;
  float turns = floor(y / LENGTH);
  y -= turns * LENGTH;
  across *= (1. - .35 * swell) * (1. + .4 * smoothstep(400., 540., vPoint.y));   // it thins out towards its foot
  vec4 water = returning(across, y, turns);
  float joint = smoothstep(0., JOINT, y);
  if (joint < 1.) water = mix(returning(across, y + LENGTH, turns + 1.), water, joint);
  float glint = smoothstep(.12, .42, swell) * water.a * dot(water.rgb, vec3(.33));
  // Where the painted water breaks off, a thin wet thread still joins the pieces.
  float thread = .4 * smoothstep(2.6, 1., abs(across)) * (1. - water.a);
  return vec4(mix(water.rgb + glint * vec3(.2, .23, .26), mix(city(vPoint), SKY, .3), thread), max(water.a, thread));
}
/* The painted thread stays where it is; small drops slide down it one after the other, each with a wet tail. */
vec4 threadDrops(float across, float flow, float lane) {
  float along = vPoint.y - flow * (58. + 26. * hash(vec2(lane, 6.))) - 55. * noise(vec2(flow * .45, lane * 3.1));
  float cell = floor(along / THREAD_SPACING);
  vec2 chance = hash2(vec2(cell, lane * 13.));
  if (chance.x < .25) return vec4(0.);
  float radius = 3.4 + 2.6 * chance.y * chance.y, below = along - (cell + .4 + .55 * fract(chance.x * 9.)) * THREAD_SPACING;
  float vague = unfocus(vPoint.x), edge = .5 + 1.4 * vague + .3 * uPixel;
  vec2 d = vec2(across, below / 1.35) / radius;
  d.x *= 1. + .6 * smoothstep(.4, -1., d.y);
  float body = smoothstep(radius + edge, radius - edge, length(d) * radius);
  // Even a little out of focus these small drops keep a trace of their rim.
  vec3 light = drop(vPoint, d, city(vPoint), max(vague * .7, smoothstep(.45, 1.3, uPixel / radius)));
  float wide = radius * mix(.3, .55, noise(vec2(below / 9., cell + lane))), side = across / wide;
  float tail = smoothstep(wide + edge * .5, wide - edge * .5, abs(across)) * step(below, 0.) * smoothstep(-48., -6., below)
    * smoothstep(.25, .65, noise(vec2(below / 6., cell * 3. + lane))) * .55;
  vec3 wet = throughWater(vPoint, vec2(side, .25), 4.) * (1. - .35 * smoothstep(0., -1., side));
  return vec4(mix(wet, light, body), max(body, tail));
}
void main() {
  float lane = float(vCourse);
  float flow = uTime < 2. ? uTime * uTime * .25 : uTime - 1.;
  float started = smoothstep(0., 1.4, uTime) * glass(vPoint);
  float across = vPoint.x - course(vCourse, vPoint.y);
  if (abs(across) > 26.) discard;
  if (vCourse < ${THREADS}) {
    vec4 water = threadDrops(across, flow, lane);
    color = vec4(water.rgb, 1.) * water.a * started;
    return;
  }
  across -= (noise(vec2(vPoint.y / 130., flow * .22 + lane * 5.)) - noise(vec2(vPoint.y / 130., lane * 5.))) * 9.;
  vec4 water = thickWater(across, flow, lane);
  // At its foot stands the painted pool that it feeds.
  color = vec4(mix(city(vPoint), water.rgb, water.a), 1.) * smoothstep(17., 11., abs(across)) * smoothstep(547., 528., vPoint.y) * started;
}`;

/** The courses as a texture, a row for each. */
function createCourses(gl) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, RIVULET_POINTS, RIVULETS.length, 0, gl.RED, gl.FLOAT, new Float32Array(RIVULETS.flat()));
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.NEAREST);
  return texture;
}

export function createRivulets(gl, {bind}) {
  const rivulets = createProgram(gl, RIVULET_VERTEX, RIVULET_FRAGMENT);
  const courses = createCourses(gl);
  const empty = gl.createVertexArray();

  /** Let a program read painted water. */
  function bindCourses({uniforms}) {
    gl.activeTexture(gl.TEXTURE0 + OWN_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, courses);
    gl.uniform1i(uniforms.uCourses, OWN_UNIT);
  }

  return {
    bindCourses,
    draw(time, frame) {
      gl.useProgram(rivulets.program);
      bind(rivulets, frame, time);
      bindCourses(rivulets);
      gl.bindVertexArray(empty);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, RIVULETS.length);
    },
  };
}
