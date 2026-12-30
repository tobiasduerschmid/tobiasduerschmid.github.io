import { real } from './glass-measures.mjs';
import { plus, scaled } from './glass-vectors.mjs';

// The shade that a body throws on itself where a light has no shadow map: helmet, arms and trunk are thick lines, and one asks how closely the way to the light passes each of them. Such a light is wide, the window or a lit wall, so the shade has a soft edge, and
// the farther away what throws it, the softer.

/** The thick lines: the middle of the helmet, the two halves of both arms, and the trunk with its pack. How thick each is, in metres for somebody 1.75 m tall. */
const thick = [.150, .064, .054, .064, .054, .150];
export const manyLines = thick.length;
/** From where to where each line goes in a POSE, one after the other, in the axes of three.js. */
export function linesOf({ bones, sleeves, trunk }) {
  const boneOf = i => [0, 3, 6, 9].map(k => bones.slice(12*i+k, 12*i+k+3)), arm = i => [0, 3, 6].map(k => sleeves.slice(12*i+k, 12*i+k+3)), [chest, head] = [1, 2].map(boneOf), [left, right] = [0, 1].map(arm);
  const helmet = plus(plus(head[3], head[1], .128), head[2], .004), [low, high] = [0, 3].map(k => plus(trunk.slice(k, k+3), chest[2], -.06));
  return [helmet, helmet, left[0], left[1], left[1], left[2], right[0], right[1], right[1], right[2], low, high].map(([x, y, z]) => [x, y, -z]);
}
/**
 * For a shader: ownShade(at, way, covers) is how much of a wide light gets past the body of its owner to a place, 0 to 1. The place AT and the WAY to the light are in view space, and COVERS says how wide the light is: 0 a point, 1 half the sky.
 * archive-shine.mjs asks for it by this name. A helmet can use it as well, with the same two inputs.
 */
export const ownShade = `
uniform vec3 lines[${2*manyLines}]; uniform float tall;
float pastLine(vec3 at,vec3 way,vec3 a,vec3 b,float thick,float covers) {
  vec3 d=b-a, r=at-a; float e=max(dot(d,d),1e-5), f=dot(d,r), c=dot(way,r), g=dot(way,d), t=max((g*f-c*e)/max(e-g*g,1e-5),0.), u=clamp((g*t+f)/e,0.,1.);
  t=max(dot(way,a+d*u-at),0.); float off=length(at+way*t-a-d*u), soft=.010+covers*t;
  // A wide light looks past a thin arm that is far away: then only a part of it is hidden.
  float hides=(1.-smoothstep(-soft,soft,off-thick*tall))*min(1.,1.6*thick*tall/soft);
  // What lies right at the place is its own part of the body, and that has its shade already.
  return 1.-hides*smoothstep(.03,.12,t);
}
float ownShade(vec3 at,vec3 way,float covers) {
  vec3 place=at*mat3(viewMatrix)+cameraPosition, to=inverseTransformDirection(way,viewMatrix);
  return ${thick.map((r, i) => `pastLine(place,to,lines[${2*i}],lines[${2*i+1}],${real(r)},covers)`).join('*')};
}`;
