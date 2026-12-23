// The night wind on the hill: a light air from the left that comes in gusts.
// Everything is a function of recording time, so a seek and a replay agree
// and both views of her show the same gusts.

// Random numbers from 0 to 1. The same place in the list always gives the
// same number, on every machine.
export function chance(n, seed) {
  let h = Math.imul(n^Math.imul(seed,0x9E3779B1),0x85EBCA6B);
  h ^= h>>>13;
  h = Math.imul(h,0xC2B2AE35);
  h ^= h>>>16;
  return (h>>>0)/4294967296;
}
const mix = (a,b,t) => a+(b-a)*t;

// The gusts of the film are placed by hand.
// [arrives, seconds to its peak, seconds to fade, strength]
const filmGusts = [
  [-2.6,.7,1.9,.5], [.9,.8,1.7,.55], [3.3,.5,1.2,.34], [5.3,.9,2.1,.7],
  [8.25,.55,1.3,.42], [9.7,.75,1.6,.74], [11.35,.4,.9,.3], [12.5,.8,2.,.62], [15.1,.7,1.8,.5],
];
const filmFrom = -3.2, filmUntil = 17.2;

// Before and after the film the wind goes on for as long as somebody looks:
// one gust in every stretch of time, early or late in it, strong or weak.
const stretch = 3.4, longest = 4.1;
function laterGust(n) {
  const arrives = stretch*n+2.4*chance(n,1);
  if (arrives > filmFrom && arrives < filmUntil) return;
  return [arrives,.5+.6*chance(n,2),1.2+1.5*chance(n,3),.1+.7*chance(n,4)**1.3];
}

const breeze = .3;
const rise = u => u*u*(3-2*u);
function gustAt([arrives,attack,decay,strength], t) {
  const u = t-arrives;
  if (u <= 0 || u >= attack+decay) return 0;
  return strength*(u < attack ? rise(u/attack) : rise(1-(u-attack)/decay));
}

// How hard the wind blows: .3 between the gusts, about 1 in a strong one.
export function windAt(t) {
  let sum = breeze;
  for (const gust of filmGusts) sum += gustAt(gust,t);
  for (let n = Math.floor((t-longest)/stretch)-1; n*stretch <= t; n++) {
    const gust = laterGust(n);
    if (gust) sum += gustAt(gust,t);
  }
  return sum;
}

// Cloth is slower than the air. How much more than the breeze has pushed at
// it over the last half second, 0 between the gusts.
export function pushAt(t) {
  let sum = 0;
  for (let i = 0; i < 6; i++) sum += windAt(t-.05-.09*i);
  return Math.max(0,sum/6-breeze);
}

// Eddies: a smooth unrest over time and one more direction, about -1 to 1.
// The slopes at the corners of a grid are random, so it never repeats.
const quintic = t => t*t*t*(t*(t*6-15)+10);
const slopeT = Float64Array.from({ length:64 },(_,i) => Math.cos(i*Math.PI/32));
const slopeA = Float64Array.from({ length:64 },(_,i) => Math.sin(i*Math.PI/32));
function corner(i, j, t, a, seed) {
  const way = chance(i+7919*j,seed)*64|0;
  return slopeT[way]*t+slopeA[way]*a;
}
export function eddy(t, across, seed) {
  const i = Math.floor(t), j = Math.floor(across), u = t-i, v = across-j, s = quintic(u);
  const near = mix(corner(i,j,u,v,seed),corner(i+1,j,u-1,v,seed),s);
  const far = mix(corner(i,j+1,u,v-1,seed),corner(i+1,j+1,u-1,v-1,seed),s);
  return 1.45*mix(near,far,quintic(v));
}
