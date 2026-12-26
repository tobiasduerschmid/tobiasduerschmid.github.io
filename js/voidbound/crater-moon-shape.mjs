import { deep, looksDown, moonRadius, outside, rim, starWay } from './crater-shape.mjs';

// The moon of crater-moon.mjs as a body: its directions, the maps of its ground, and the windows through which it is seen.
// Lengths are in kilometres, and places are seen from the ship: x to the right, y up, z towards us.
export const radius = moonRadius, craterRadius = rim;
const leaning = looksDown;
export const pole = [0, Math.cos(leaning), Math.sin(leaning)], ahead = [0, -Math.sin(leaning), Math.cos(leaning)];
/** From the crater's own directions (right, up, towards the ship) to those of the picture. */
const fromCrater = ([x, y, z]) => [x, y*pole[1]+z*ahead[1], y*pole[2]+z*ahead[2]];
const star = fromCrater(starWay);
// How far the middle of the crater's floor lies under the ball, so that the ground around the rim meets it.
export const sunk = deep-outside-.6+rim*rim/(2*radius);
// The middle of the ring that the crest makes, as high as it is seen. It is the 0 of the windows.
export const crestHigh = (radius-sunk+deep)*pole[1];
export const vec = values => `vec3(${values.map(v => v.toFixed(7)).join(',')})`;

// The maps of the ground. The first holds all that can be seen or throw a shadow, the others are
// flat maps around the pole: from the left to the right, and from behind it to before it.
export const globeReach = 2*Math.sin(105/2*Math.PI/180);
export const nearby = [
  { name:'middle', from:[-175,-165], to:[175,185], size:[3456,3456] },
  { name:'close', from:[-92,-92], to:[92,92], size:[3456,3456] },
  { name:'crest', from:[-52,-52], to:[52,52], size:[3072,3072] },
];
// The windows, in kilometres from the middle of the crest as it is seen, and their size in texels.
export const windows = [
  { from:[-47,-26], to:[47,26], size:[2752,1520], ground:.036, samples:12 },
  { from:[-82,-58], to:[82,54], size:[4096,2800], ground:.05, samples:4 },
  { from:[-160,-120], to:[160,90], size:[3072,2016], ground:.1, samples:4 },
  { from:[-310,-250], to:[310,60], size:[3072,1536], ground:.2, samples:4 },
  { from:[-320,-584], to:[320,56], size:[2048,2048], ground:.3, samples:4 },
];

export const shared = `#version 300 es
precision highp float;
precision highp int;
const float R = ${radius.toFixed(1)};
const vec3 pole = ${vec(pole)}, ahead = ${vec(ahead)}, star = ${vec(star)};
// Around the pole: kilometres to the right and towards us.
vec2 aroundPole(vec3 m) {
  float up=dot(m,pole);
  vec2 flat_=vec2(m.x,dot(m,ahead));
  float s=length(flat_);
  return flat_*(s > 1e-6 ? atan(s,up)/s : 1.)*R;
}
vec3 fromPole(vec2 q) {
  float a=length(q)/R, s=a > 1e-6 ? sin(a)/a : 1.;
  return vec3(q.x*s/R,0.,0.)+ahead*(q.y*s/R)+pole*cos(a);
}
const float globeReach = ${globeReach.toFixed(6)};
vec2 onGlobe(vec3 m) { return .5+.5*m.xy*sqrt(2./(1.+m.z))/globeReach; }
vec3 fromGlobe(vec2 at) {
  vec2 p=(2.*at-1.)*globeReach;
  float d=dot(p,p);
  return vec3(p*sqrt(max(0.,1.-.25*d)),1.-.5*d);
}`;
