// The shade of the two on what they swim past. Each of them is told to a shader as ten round bodies: trunk, head, and two for every arm and leg. For a place on a shelf it is worked out how much of the light from all around they take away there, which is much where a
// glove nearly touches the glass and nothing two metres off, and how much of the light that comes from one side.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { there } from './archive-staging.mjs';

/** How thick the parts are in the suit, in metres: upper and lower arm, thigh and shin, trunk, helmet. */
const thick = { arm:[.085, .070], leg:[.115, .090], trunk:.215, head:.165 }, inOne = 10, all = 2*inOne;

/** The uniforms, for all shaders that ask. */
export const bodyInputs = () => ({ bodyFrom:{ value:Array.from({ length:all }, () => new T.Vector4(0, 999, 0, 0)) }, bodyTo:{ value:Array.from({ length:all }, () => new T.Vector3(0, 999, 0)) }, bodiesAt:{ value:new T.Vector4(0, 999, 0, 0) } });
/** Puts the POSES of the two into INPUTS. */
export function setBodies({ bodyFrom, bodyTo, bodiesAt }, poses) {
  const three = (list, i) => there([list[3*i], list[3*i+1], list[3*i+2]]);
  let n = 0;
  const put = (a, b, radius) => { bodyFrom.value[n].set(a.x, a.y, a.z, radius); bodyTo.value[n++].copy(b); };
  for (const { sleeves, trunk } of poses) {
    // Two arms, then two legs: where each begins, bends and ends, and a fourth way that does not matter here.
    for (let limb = 0; limb < 4; limb++) { const [a, b, c] = [0, 1, 2].map(i => three(sleeves, 4*limb+i)), [upper, lower] = limb < 2 ? thick.arm : thick.leg; put(a, b, upper); put(b, c, lower); }
    const [low, high, head] = [0, 1, 2].map(i => three(trunk, i));
    put(low, high, thick.trunk); put(head, head.clone().addScaledVector(high.clone().sub(low).normalize(), .02), thick.head);
  }
  const middle = bodyFrom.value.slice(0, n).reduce((sum, { x, y, z }) => sum.add(new T.Vector3(x, y, z)), new T.Vector3()).divideScalar(n);
  bodiesAt.value.set(...middle, Math.max(...bodyFrom.value.slice(0, n).map(({ x, y, z }) => Math.hypot(x-middle.x, y-middle.y, z-middle.z)))+1.6);
}

/** hidesAt says what is left of the light at P, which looks N: in x of that from all around, in y of that which comes FROM one side. Written out, because a loop would cost full price also where something else hides the place. */
export const bodiesLook = `
uniform vec4 bodyFrom[${all}], bodiesAt; uniform vec3 bodyTo[${all}];
void hidesOne(vec4 a,vec3 b,vec3 p,vec3 n,vec3 from,inout vec2 left) {
  vec3 ab=b-a.xyz, ap=p-a.xyz, c=a.xyz+ab*clamp(dot(ap,ab)/max(dot(ab,ab),1e-5),0.,1.)-p; float far2=max(dot(c,c),a.w*a.w), toward=dot(n,c)*inversesqrt(far2);
  left.x*=1.-min(1.25*a.w*a.w/far2*max(toward*.8+.2,0.),.80);
  // The nearest the way to the light comes to this part. The farther it is, the softer is the border of its shade.
  vec3 ab_=ab-from*dot(ab,from), ap_=ap-from*dot(ap,from), d=a.xyz+ab*clamp(dot(ap_,ab_)/max(dot(ab_,ab_),1e-5),0.,1.)-p; float t=dot(d,from), off=length(d-from*t), soft_=.012+.10*max(t,0.);
  left.y*=1.-.90*smoothstep(-.02,.06,t)*(1.-smoothstep(a.w-soft_,a.w+soft_,off));
}
vec2 hidesAt(vec3 p,vec3 n,vec3 from) {
  vec2 left=vec2(1.); vec3 off=p-bodiesAt.xyz; if (dot(off,off) > bodiesAt.w*bodiesAt.w) return left;
  ${Array.from({ length:all }, (_, i) => `hidesOne(bodyFrom[${i}],bodyTo[${i}],p,n,from,left);`).join(' ')}
  return mix(vec2(1.),left,1.-smoothstep(.75*bodiesAt.w,bodiesAt.w,length(off)));
}
// What is left at P of the light of a lamp that hangs before a chest: arms and legs throw their shade as they move through it. FROM is the way to it, and FAR how far it is.
float armsLeave(vec4 a,vec3 b,vec3 p,vec3 from,float far) {
  vec3 ab=b-a.xyz, ap=p-a.xyz, ab_=ab-from*dot(ab,from), ap_=ap-from*dot(ap,from), d=a.xyz+ab*clamp(dot(ap_,ab_)/max(dot(ab_,ab_),1e-5),0.,1.)-p; float t=dot(d,from), off=length(d-from*t), soft_=.010+.030*max(t,0.)/max(far-t,.12);
  return 1.-.93*smoothstep(.01,.07,t)*(1.-smoothstep(far-.12,far-.03,t))*(1.-smoothstep(a.w-soft_,a.w+soft_,off));
}
vec3 lampLeft(vec3 light,vec3 p,vec3 at) {
  if (light.r+light.b < .0004) return light; vec3 way=at-p; float far=length(way); way/=far;
  return light*(${Array.from({ length:2 }, (_, who) => Array.from({ length:8 }, (_, i) => `armsLeave(bodyFrom[${who*inOne+i}],bodyTo[${who*inOne+i}],p,way,far)`).join('*')).join('*')});
}`;
