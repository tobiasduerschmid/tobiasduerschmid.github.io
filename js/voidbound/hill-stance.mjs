import { uniformLocation } from './shader-program.mjs';
import { observerLife } from './ridge-life.mjs';
import { bodyAt } from './ridge-acting.mjs';
import { wideFocal } from './discovery.mjs';
import { headAims, starStands } from './hill-gaze.mjs';

// How young Sophia stands on the hill at a moment, seen from behind. Lengths
// are pixels of the painting, angles radians. Her hair needs the same pose
// as her picture, so it is worked out here once and handed to the shaders.

const gateCentre = [836,470.5];
// A point of the painting at depth Z, positive towards the viewer, in the
// space of the set.
export function placed([x,y], z) {
  const scale = 1-z/wideFocal;
  return [(x-gateCentre[0])*scale,(y-gateCentre[1])*scale,z];
}

function ease(from, to, t) {
  const u = Math.max(0,Math.min(1,(t-from)/(to-from)));
  return u*u*(3-2*u);
}
const hip = placed([1007,534],0), neck = placed([1013,311],0);

// The painter let her look far above the star. Her chin comes down until her
// face points at it: in the picture by as much as it takes, and away from us
// by about half of that, because she stands half turned.
const chinDown = .16;
// Until she has found the star her head is a trace lower. Her eyes do the rest.
const beforeFinding = .02;

export function stanceAt(story) {
  const { breath,lift,find } = bodyAt(story);
  const { pitch,yaw,sway } = observerLife(story);
  const stance = {
    // The hips give way over the standing feet.
    shift:[-4+6*lift-3*find+sway,0,3*lift],
    rise:[0,-2.3*breath,1.9*breath],
    // Trunk about the hips: in the picture, then towards the viewer.
    trunk:[-.012+.021*lift-.012*find,-.029+.054*lift+.02*find],
    // Head on the neck: to the shoulder, to the side, up and down.
    head:[-.108+.092*lift+.046*find,-.041+.052*lift+.033*find,chinDown+.031-.045*lift-.03*find],
  };
  // Lowering the head moves the eye, so the second round is the exact one.
  const place = point => headPoint(placed(point,0),point[1],stance);
  for (let round = 0; round < 2; round++) stance.head[0] += starStands(place,story)-headAims(place,story);
  // Her own small movements come on top, the eyes stay on the star.
  stance.head[0] -= beforeFinding*(1-find);
  stance.head[1] -= yaw;
  stance.head[2] += pitch;
  return stance;
}

function turned([a,b], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c*a-s*b,s*a+c*b];
}

// HEIGHT is where the point lies in the painting. The trunk bends between
// the shoulders and the hem.
function onTrunk([x,y,z], height, { shift,rise,trunk }) {
  const spine = 1-ease(329,546,height);
  let [u,v,w] = [x-hip[0],y-hip[1],z-hip[2]];
  const lean = turned([u,v],trunk[0]);
  u += (lean[0]-u)*spine; v += (lean[1]-v)*spine;
  const turn = turned([u,w],trunk[1]);
  u += (turn[0]-u)*spine; w += (turn[1]-w)*spine;
  const weight = 1-ease(548,763,height);
  return [u+hip[0]+shift[0]*weight+rise[0]*spine,v+hip[1]+shift[1]*weight+rise[1]*spine,w+hip[2]+shift[2]*weight+rise[2]*spine];
}

function onNeck([x,y,z], { head }) {
  let [u,v,w] = [x-neck[0],y-neck[1],z-neck[2]];
  [u,v] = turned([u,v],head[0]);
  [u,w] = turned([u,w],head[1]);
  [v,w] = turned([v,w],head[2]);
  return [u+neck[0],v+neck[1],w+neck[2]];
}

export const trunkPoint = (point,height,stance) => onTrunk(point,height,stance);
export const headPoint = (point,height,stance) => onTrunk(onNeck(point,stance),height,stance);

export const stanceShader = `
uniform vec3 shift;
uniform vec3 rise;
uniform vec2 trunk;
uniform vec3 head;
mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
const vec3 hip=vec3(${hip.map(v=>v.toFixed(3)).join(',')});
const vec3 neck=vec3(${neck.map(v=>v.toFixed(3)).join(',')});
// HEIGHT is where the point lies in the painting. The trunk bends between
// the shoulders and the hem, and the hips give way over the standing feet.
vec3 onTrunk(vec3 p,float height) {
  float spine=1.-smoothstep(329.,546.,height);
  p-=hip;
  p.xy=mix(p.xy,turn(trunk.x)*p.xy,spine);
  p.xz=mix(p.xz,turn(trunk.y)*p.xz,spine);
  return p+hip+shift*(1.-smoothstep(548.,763.,height))+rise*spine;
}
vec3 turnTrunk(vec3 n,float height) {
  float spine=1.-smoothstep(329.,546.,height);
  n.xy=mix(n.xy,turn(trunk.x)*n.xy,spine);
  n.xz=mix(n.xz,turn(trunk.y)*n.xz,spine);
  return n;
}
// SHARE is less than 1 where the neck goes over into the shoulders.
vec3 turnHead(vec3 n,float share) {
  n.xy=turn(head.x*share)*n.xy;
  n.xz=turn(head.y*share)*n.xz;
  n.yz=turn(head.z*share)*n.yz;
  return n;
}
vec3 onNeck(vec3 p,float share) { return turnHead(p-neck,share)+neck; }
`;

export function setStance(gl, pass, { shift,rise,trunk,head }) {
  const at = name => uniformLocation(gl, pass, name);
  gl.uniform3fv(at('shift'),shift);
  gl.uniform3fv(at('rise'),rise);
  gl.uniform2fv(at('trunk'),trunk);
  gl.uniform3fv(at('head'),head);
}
