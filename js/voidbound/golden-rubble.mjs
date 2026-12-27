import { asteroidGround, asteroidShape } from './asteroid.mjs';
import { driftFragment, driftVertex } from './drift.mjs';

// The wreckage of the jump in the window of clip 2: three heavy rocks and their dust, for debrisField of drift.mjs. The golden star
// stands to the right of them, so they are gold on that side and black on the other.
const heavy = [
  { origin:215, altitude:905, pitch:.43, speed:7, size:29 },
  { origin:395, altitude:1002, pitch:.45, speed:8.5, size:15 },
  { origin:80, altitude:1052, pitch:.44, speed:8, size:10 },
];
function dust() {
  let seed = 41;
  const random = () => (seed = Math.imul(1664525, seed)+1013904223 >>> 0)/4294967296;
  // Two of three grains keep close to a rock, the others lie in the wide belt.
  return Array.from({ length:230 }, (_, i) => {
    const near = i%3 && heavy[i%9 < 5 ? 0 : i%2 ? 1 : 2], spread = () => (random()+random()+random()-1.5);
    return { origin:near ? near.origin+190*spread() : 900*random(), altitude:near ? near.altitude+95*spread() : 975+260*spread(), pitch:.41+.08*random(),
      speed:(near ? near.speed : 7)+3*random(), size:.8+2.4*random()**3 };
  });
}
export const rubble = Object.assign([...dust(), ...heavy].sort((a, b) => a.size-b.size), { finest:5 });

const change = (text, from, to) => { if (text.split(from).length !== 2) throw new Error('The rocks have changed: '+from.slice(0, 50)); return text.replace(from, () => to); };
/** They tumble like the splinters of the game, but have the shape of the asteroid: a worn lump with old breaks and craters. */
export const rubbleVertex = [
  ['precision highp float;', 'precision highp float;\nprecision highp int;'],
  ['out vec3 surface;', 'out vec3 surface;\nout vec3 way; // the place on the ball that the rock was made from\nflat out float number;\nflat out float pixel;\nflat out mat3 toEye;'],
  ['// Split along two', asteroidShape+'\n// Split along two'],
  ['void main() {', `vec3 turned(vec3 v, float id, float seed, float angle) { v.yz *= turn(id*.76); v.xy *= turn(seed*2.8); v.xz *= turn(id); return tumble(v,id,angle); }
void main() {`],
  ['  rock = fragmentShape(point,id);', `  number = 22000.+64.*id;
  // So much of the ball one pixel covers in a picture 3456 wide.
  pixel = clamp(.46/projected.z,.006,.5);
  way = point;
  rock = .92*point*rockSurface(point,number,0.,max(pixel,.03)).x;
  float spin = time*speed*(seed < .5 ? -1. : 1.);
  toEye = mat3(turned(vec3(1.,0.,0.),id,seed,spin),turned(vec3(0.,1.,0.),id,seed,spin),turned(vec3(0.,0.,1.),id,seed,spin));`],
].reduce((text, [from, to]) => change(text, from, to), driftVertex);
const lit = driftFragment.indexOf('  vec3 sky = vec3(.22');
export const rubbleShader = [
  ['precision highp float;', 'precision highp float;\nprecision highp int;\nin vec3 way;\nflat in float number;\nflat in float pixel;\nflat in mat3 toEye;'],
  ['void main() {', `${asteroidShape}${asteroidGround}
/** 1 where the light KEY reaches the place P of the rock, less where a ridge stands before it, STEP away. */
float past(vec3 p, vec3 key, float step_) { vec3 q = p+key*step_; float r = length(q); return 1.-smoothstep(-.02,.05,rockSurface(q/r,number,0.,.05).x-r-.35*step_*step_); }
void main() {`],
].reduce((text, [from, to]) => change(text, from, to), driftFragment.slice(0, lit))+`  vec3 d = normalize(way), view = normalize(-eye);
  vec4 relief, tone;
  rockGround(d,number,0.,pixel,relief,tone);
  vec3 n = normalize(toEye*relief.xyz);
  // The star stands a little behind them, so about a third of what we see of a rock is lit. Bare rock and dust without air are lit evenly up to the edge.
  vec3 key = normalize(vec3(toSun,170.));
  float falls = max(0.,dot(n,key)), sees = max(.05,dot(n,view)), light = falls > 0. ? 1.7*falls/(falls+sees) : 0.;
  if (light > 0. && pixel < .06) { vec3 p = rock/.92, from = key*toEye; light *= past(p,from,.07)*past(p,from,.17)*past(p,from,.34); }
  // The planet lights them faintly from below, and the red gas of the sky from everywhere.
  vec3 radiance = tone.rgb*(vec3(1.,.76,.47)*light*1.7+relief.w*(vec3(.010,.022,.040)*max(0.,dot(n,normalize(vec3(.13,-.97,-.31))))+vec3(.010,.006,.007)));
  color = vec4(radiance*sunlight(),1.);
}`;
