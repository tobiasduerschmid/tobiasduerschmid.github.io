import {GROUND, setGroundUniforms} from './ground.mjs';
import {setSkyUniforms, SKY} from './sky.mjs';
import {setStationUniforms, STATION} from './station.mjs';

/** Everything outside the window, put together from far to near. */
export function setValleyUniforms(gl, uniforms, time) {
  setSkyUniforms(gl, uniforms, time);
  setGroundUniforms(gl, uniforms, time);
  setStationUniforms(gl, uniforms, time);
}

export const VALLEY = `
uniform sampler2D uMatte;          // red: the window's opening; behind it, green: sky, blue: open ground that dust can cross
uniform sampler2D uBars;           // what the frame and the two bars hide of the valley: three strips side by side
const vec4 WINDOW = vec4(780., 0., 3840., 880.);
const float VIEW_ENDS = 869.;      // below, the painting shows the sill
${SKY}${GROUND}${STATION}

/* The painted valley as if there were no window in front of it. */
vec3 openView(vec2 p) {
  const vec2 SIZE = vec2(408., 880.);
  vec3 seen = painting(p);
  float x = p.x < 1000. ? p.x - 792. : p.x > 1990. && p.x < 2090. ? p.x - 1782. : p.x > 2984. && p.x < 3084. ? p.x - 2676. : -1.;
  if (x < 0.) return seen;
  vec4 hidden = sharpWithAlpha(uBars, vec2(x, p.y) / SIZE, SIZE);
  return mix(seen, hidden.rgb, hidden.a * underWay());
}

vec3 valley(vec2 p) {
  p.y = min(p.y, mix(WINDOW.w, VIEW_ENDS, underWay()));
  vec2 gates = matte(uMatte, p, WINDOW).gb;
  vec3 seen = openView(p), view = seen;
  if (p.y < 372.) view = mix(view, sky(p, view), gates.x);
  view = withoutDevil(p, view);
  if (gates.y > 0.) view = runningDust(p, view, gates.y);
  if (inside(p, vec4(2150., 460., 2670., 680.))) view = dustDevil(p, view);
  if (inside(p, vec4(930., 530., 2340., 730.))) view = cliffHaze(p, view);
  if (inside(p, vec4(2540., 550., 3352., 796.))) view = stationRoad(p, view);
  if (inside(p, vec4(3340., 640., 3840., 830.))) view = garden(p, view);
  return view * sunbeams(p) * sunThroughDust(p, seen);
}
`;
