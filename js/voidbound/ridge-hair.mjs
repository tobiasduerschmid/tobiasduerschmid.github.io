// The evening wind on the ridge and what it does to young Sophia's hair.
// Everything is a function of recording time, so a seek and a replay agree
// and both camera angles show the same gusts.

// [arrives, seconds to its peak, seconds to fade, strength]
const gusts = [
  [-2.6,.7,1.9,.5], [.9,.8,1.7,.55], [3.3,.5,1.2,.34], [5.3,.9,2.1,.7],
  [8.25,.55,1.3,.42], [9.7,.75,1.6,.74], [11.35,.4,.9,.3], [12.5,.8,2.,.62], [15.1,.7,1.8,.5],
];
const breeze = .3;

const rise = u => u*u*(3-2*u);
function pressure(t) {
  return gusts.reduce((sum,[at,attack,decay,strength]) => {
    const u = t-at;
    if (u <= 0 || u >= attack+decay) return sum;
    return sum+strength*(u < attack ? rise(u/attack) : rise(1-(u-attack)/decay));
  },breeze);
}
// Two eddies that never fall into step let neighbouring locks part.
const eddies = [
  t => .5*Math.sin(2.31*t+.4)+.33*Math.sin(3.89*t+2.1)+.17*Math.sin(6.07*t+1.2),
  t => .5*Math.sin(1.87*t+3.7)+.33*Math.sin(4.63*t+.9)+.17*Math.sin(7.13*t+5.1),
];

// Hair has weight: it answers the air as a damped spring, a little late
// and a little too far. Solve that once for the whole shot.
const start = -4, end = 20, rate = 120;
const forces = [pressure,...eddies.map(eddy => t => eddy(t)*pressure(t))];
let solved;
function solve() {
  const stiffness = 30, damping = 5.4, count = (end-start)*rate;
  return forces.map(force => {
    const path = new Float32Array(count+1);
    let x = force(start), v = 0;
    for (let i = 0; i <= count; i++) {
      path[i] = x;
      v += (stiffness*(force(start+i/rate)-x)-damping*v)/rate;
      x += v/rate;
    }
    return path;
  });
}

// How far the wind holds the hair at a time, written as [lift, eddy, eddy].
// Lift is 0 in still air and about 1 at the height of a gust. Every joint of
// every strand asks for this, so the caller may bring the array to fill.
export function hairWind(time, into = [0,0,0]) {
  solved ??= solve();
  const at = (Math.min(end-1/rate,Math.max(start,time))-start)*rate;
  const i = at|0, u = at-i;
  for (let k = 0; k < 3; k++) into[k] = solved[k][i]+(solved[k][i+1]-solved[k][i])*u;
  return into;
}

// The bend runs down a strand from its root. The shader looks up the wind
// that reached the root `lag` seconds ago.
const samples = 16, spacing = .06;
export const calm = .5;
export const hairMotion = `
uniform vec3 wind[${samples}];
vec3 windAgo(float lag) {
  float at=clamp(lag/${spacing},0.,${samples-1}.);
  int i=min(int(at),${samples-2});
  return mix(wind[i],wind[i+1],at-float(i))-vec3(${calm},0.,0.);
}
// Travel of the painted hair at a point of the portrait. The scalp and the
// hair tie stand still against the skull. The travel grows with the length
// that hangs free beyond them.
vec3 blownHair(vec2 at) {
  float tail=smoothstep(445.,690.,at.y);
  float outline=1328.+135.*smoothstep(455.,640.,at.y)+27.*smoothstep(640.,790.,at.y);
  float side=smoothstep(1290.,1340.,at.x);
  float free=max(0.,at.x-outline)/330.;
  float crown=max(0.,38.+.00179*pow(min(at.x,1330.)-1045.,2.)-at.y)/100.;
  float cheek=800.-32.*smoothstep(202.,336.,at.y)+25.*smoothstep(430.,521.,at.y);
  float temple=max(0.,cheek-at.x)/80.;
  // Locks a hand apart catch the same gust a moment earlier or later.
  float lock=at.y*.021+at.x*.004;
  vec3 far=windAgo(.09+.5*free+.05*sin(lock*1.7));
  float eddy=far.y*cos(lock)+far.z*sin(lock);
  float reach=free*sqrt(free);
  // The golden locks bend down behind her shoulder. They swing like a
  // pendulum, after the locks above them and mostly to the other side.
  float low=smoothstep(450.,740.,at.y)*smoothstep(outline,outline+105.,at.x);
  vec3 late=windAgo(.22+.45*smoothstep(560.,800.,at.y));
  float sway=.8*late.x+.36*late.y+.93*late.z;
  vec3 near=windAgo(.1);
  vec3 body=windAgo(.16*tail);
  return side*reach*(vec3(12.,-62.,16.)*far.x+vec3(8.,-30.,14.)*eddy)
    +low*sway*vec3(28.,9.,8.)
    +side*tail*vec3(9.*body.x+3.*body.y,-1.5*body.x,0.)
    +crown*vec3(5.*near.x+4.*near.y,1.4*near.x,0.)
    +temple*vec3(5.*near.x+4.5*near.z,0.,0.);
}
// The same wind on the painted ponytail in the view from behind. It swings
// about the tie, so the locks keep their length. Each lock has its own
// height in the painting and with it its own share of the eddies.
vec3 blownTail(vec2 at) {
  vec2 reach=at-vec2(1052.,296.);
  float free=clamp((length(reach)-16.)/115.,0.,1.);
  float lock=at.y*.05-at.x*.012;
  vec3 air=windAgo(.05+.42*free+.09*sin(lock*1.6));
  float eddy=air.y*cos(lock)+air.z*sin(lock);
  // The highest locks were painted in a stronger wind. Let them hang.
  float sag=.34*max(0.,.5-atan(reach.y,max(1.,reach.x)))*smoothstep(8.,60.,length(reach));
  // The ends are light and stand up a little in the wind.
  float swing=free*(.12*air.x+.18*eddy)+.13*free*free*free-sag;
  return vec3(reach.y*swing,-reach.x*swing,10.*free*free*(air.x+eddy));
}`;

const history = new Float32Array(samples*3);
export function setHairWind(gl,pass,story) {
  for (let i = 0; i < samples; i++) history.set(hairWind(story-i*spacing),i*3);
  gl.uniform3fv(pass.uniforms.wind ??= gl.getUniformLocation(pass.program,'wind'),history);
}
