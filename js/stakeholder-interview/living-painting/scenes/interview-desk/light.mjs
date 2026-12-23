import {draught} from '../../draught.mjs';
import {smoothstep} from '../../solid.mjs';

/** The sun's strength in the whole room. */
export const CLOUD_SHADE = `
uniform float uSun;      // the sun's strength against the painted one, minus one
/* A thin cloud passes: whatever the warm sun lights in the painting fades and swells, the shade hardly. */
vec3 throughCloud(vec3 seen, float amount) {
  float sunlit = smoothstep(.1, .46, seen.r - seen.b) * smoothstep(.3, .75, seen.r);
  return seen * (1. + uSun * amount * (.15 + .85 * sunlit) * vec3(1., .97, .85));
}
`;

/**
 * Low sun on the desk. `uLight` holds the light that falls on each place, without the grain of wood or paper, and
 * `uSway` how freely it may wander there. Light moves; what it falls on stays where it was painted.
 */
export const SUNLIGHT = `
uniform sampler2D uLight, uSway;
uniform vec2 uShadows;   // how far the leaves that cast the shadows lean, 0 to 1: the large ones, and the small ones
/* Leaf shadows follow the leaves. They reach further at the near edge of the desk, and no two lean quite alike. */
vec2 shadowShift(vec2 p) {
  vec2 at = p / vec2(520., 390.);
  vec2 shared = vec2(10., 2.) * uShadows.x * noise(at * 1.3 + 3.) + vec2(5., 4.) * uShadows.y * noise(at * 1.3 + 17.);
  return 2.6 * shared * mix(.8, 1.2, p.y / PAINTING.y);
}
vec3 wanderingLight(vec2 p) {
  float free = texture(uSway, p / PAINTING).r;
  if (free <= 0.) return vec3(1.);
  vec3 was = texture(uLight, p / PAINTING).rgb, now = texture(uLight, (p + shadowShift(p) * free) / PAINTING).rgb;
  return clamp((now + .02) / (was + .02), .3, 3.);
}
`;

const SWELL = .09, FADE = .19;

/** The sun's strength over time, minus one: a slow, uneven swell every 8 to 12 seconds. */
export function sunStrength(time) {
  const wave = .72 * Math.sin(2 * Math.PI * time / 10.7) + .4 * Math.sin(2 * Math.PI * time / 17.3 + .9) - .4 * Math.sin(.9);
  return smoothstep(0, 1.5, time) * (wave > 0 ? SWELL * Math.min(1, wave) : FADE * Math.max(-1, wave * .8));
}

/** How far the leaves lean that cast the shadows: a large one in front, and the small ones behind it. */
export const shadowLean = time => [draught(time, [738, 42], 11), draught(time, [388, 18], 10)];
