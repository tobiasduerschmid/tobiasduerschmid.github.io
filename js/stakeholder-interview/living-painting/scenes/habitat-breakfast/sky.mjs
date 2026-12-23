import {drift} from '../../motion.mjs';

/** Clouds, Phobos, and the sun with its beams. The wind blows from right to left. */
const CLOUD_SPEED = 20;            // painting pixels a second overhead; clouds near the horizon are farther away and slower
const PHOBOS_SPEED = [1.35, .5];

/** Seconds, but gathered up gently, so nothing starts with a jerk. */
const fromRest = time => time - 1 + Math.exp(-time);

export function setSkyUniforms(gl, uniforms, time) {
  // The clouds stop before the painted sky behind them runs out.
  gl.uniform1f(uniforms.uClouds, CLOUD_SPEED * drift(fromRest(time), {steady: 26, settle: 16}));
  const travelled = drift(fromRest(time));
  gl.uniform2f(uniforms.uPhobos, PHOBOS_SPEED[0] * travelled, PHOBOS_SPEED[1] * travelled);
}

export const SKY = `
uniform sampler2D uSky;            // the sky without moon, stars, window bars and sunbeams; it runs on beyond the painting
uniform float uClouds;
uniform vec2 uPhobos;
const vec4 SKY = vec4(816., 0., 4256., 384.);
const vec2 SUN = vec2(3466., 352.);
const float HORIZON = 352.;

/* The sky plate. High up only its soft shapes drift; its brushstrokes would leave parallel scratches on the dark. */
vec3 cloudsAt(vec2 p, float height) {
  float strokes = smoothstep(110., 230., height);
  vec3 soft = textureLod(uSky, boxed(p, SKY), 3.5).rgb;
  return strokes > 0. ? mix(soft, plate(uSky, p, SKY), strokes) : soft;
}

/* Clouds slide along under a sky whose light stays where it is. Towards the fan of sunbeams the painted sky takes over. */
vec3 driftingClouds(vec2 p) {
  float moving = 1. - smoothstep(2940., 3200., p.x);
  if (moving <= 0.) return vec3(0.);
  float high = clamp((HORIZON - p.y) / HORIZON, 0., 1.);
  vec2 q = p + vec2(uClouds * (.4 + .6 * high), 0.);
  vec3 lightHere = textureLod(uSky, boxed(p, SKY), 5.).rgb, lightThere = textureLod(uSky, boxed(q, SKY), 5.).rgb;
  return moving * (cloudsAt(q, p.y) * lightHere / max(lightThere, .01) - cloudsAt(p, p.y));
}

/* Phobos and the glow around it: what the painting has here beyond the bare sky. */
vec3 phobos(vec2 p) {
  float near = 1. - smoothstep(.72, 1., length((p - vec2(2710., 131.)) / vec2(66., 52.)));
  return near > 0. ? near * (painting(p) - plate(uSky, p, SKY)) : vec3(0.);
}

vec3 sky(vec2 p, vec3 seen) {
  return seen + driftingClouds(p) - phobos(p) + phobos(p - uPhobos);
}

float beams(float angle, float time) {
  return noise(vec2(angle * 6.5 + time * .16, time * .11)) + .45 * noise(vec2(angle * 13. - time * .2, 9. + time * .14));
}

/* How far a beam has brightened or faded since the painting. Too much shade between beams would look like a dark wedge. */
float beamsChanged(float angle, float time) {
  float change = beams(angle, time) - beams(angle, 0.);
  return change > 0. ? change : change * .35;
}

/* Dust far above lets the fan of sunlight through here and there. */
vec3 sunbeams(vec2 p) {
  vec2 fan = p - vec2(3870., -10.), star = p - SUN;
  float light = 0., reach = smoothstep(820., 60., length(fan)) * smoothstep(300., 130., p.y);
  if (reach > 0.) {
    float angle = atan(fan.x, fan.y);
    light = beamsChanged(angle, uTime) * .32 * reach * smoothstep(-.12, -.8, angle);
  }
  float ring = smoothstep(26., 90., length(star)) * smoothstep(230., 90., length(star)) * step(SUN.y, p.y);
  if (ring > 0.) light += beamsChanged(atan(star.x, star.y) * .8, uTime * 1.6) * .18 * ring;
  return sunTint(1. + light);
}

/* The sun behind passing dust. Its glow sinks from yellow to orange and never to grey, and the disc itself stays the
   brightest thing in the picture. */
vec3 sunThroughDust(vec2 p, vec3 seen) {
  float glow = exp(-length((p - SUN) * vec2(.6, 1.)) / 170.);
  vec3 far = sunTint(mix(1., uSun, .25));
  vec3 close = pow(vec3(uSun), vec3(.1, .85, 1.5));
  float disc = smoothstep(.6, .92, min(seen.g, seen.b));
  return mix(far, mix(close, vec3(1.), disc), smoothstep(.12, .7, glow));
}
`;
