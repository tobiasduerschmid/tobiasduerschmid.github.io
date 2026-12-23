import {PANES} from './runs.mjs';

const PANE_LINES = PANES.map(pane => `vec4(${pane.left}., ${pane.right}., ${pane.bottom(0).toFixed(1)}, ${(pane.bottom(1) - pane.bottom(0)).toFixed(3)})`);

/** The rainy city behind the desk. `uCity` shows it as it looks through dry glass. */
export const CITY = `
uniform sampler2D uCity;
const vec4 CITY_BOX = vec4(1920., 0., 3840., 640.);
/* One smooth value in time that starts at zero, so everything is painted light at the beginning. */
float wander(float seed, float speed) { return noise(vec2(uTime * speed, seed)) - noise(vec2(0., seed)); }
float lamp(vec2 p, vec2 at, float reach) { vec2 d = (p - at) / reach; return exp(-dot(d, d)); }
float cloudBank(vec2 p) { return .55 * noise(p) + .28 * noise(p * 2.3 + 17.); }
/* Low cloud drifts past the towers, and the lit windows glimmer through the running water. */
vec3 weather(vec2 p) {
  float height = 1. - smoothstep(180., 470., p.y);
  vec2 drift = vec2(uTime * 9., 0.);
  float cloud = cloudBank((p - drift) / vec2(330., 150.)) - cloudBank(p / vec2(330., 150.));
  float glow = lamp(p, vec2(2122., 254.), 44.) * wander(3.1, .4) + lamp(p, vec2(2838., 330.), 52.) * wander(8.7, .35)
    + lamp(p, vec2(3068., 318.), 34.) * wander(5.3, .3) + lamp(p, vec2(3330., 375.), 60.) * wander(2.2, .3)
    + lamp(p, vec2(2272., 170.), 26.) * wander(6.4, .4);
  return vec3(1. + .3 * cloud * (.35 + .65 * height)) + vec3(.2, .15, .08) * glow;
}
vec3 city(vec2 p) { return plate(uCity, p, CITY_BOX) * weather(p); }
/* Water gathers on the ledge under each pane, and its shine shifts as drops arrive. */
float ledge(vec2 p, vec4 pane) {
  float below = p.y - pane.z - pane.w * p.x;
  return step(pane.x, p.x) * step(p.x, pane.y + 20.) * smoothstep(-10., 6., below) * smoothstep(46., 24., below);
}
vec3 wetLedge(vec2 p, vec3 seen) {
  float wet = max(ledge(p, ${PANE_LINES[0]}), ledge(p, ${PANE_LINES[1]})) * smoothstep(.25, .6, seen.b);
  if (wet <= 0.) return seen;
  vec2 at = vec2(p.x / 34., p.y / 13.);
  float ripple = noise(at + vec2(uTime * .55, -uTime * .4)) + noise(at * 1.9 - vec2(uTime * .8, uTime * .3)) - noise(at) - noise(at * 1.9);
  return seen * (1. + .2 * wet * ripple);
}
`;

export const GLASS = `
float insidePane(vec2 p, vec4 pane) {
  return smoothstep(0., 8., min(p.x - pane.x, pane.y - p.x)) * smoothstep(6., -10., p.y - pane.z - pane.w * p.x);
}
float glass(vec2 p) { return max(insidePane(p, ${PANE_LINES[0]}), insidePane(p, ${PANE_LINES[1]})); }
`;
