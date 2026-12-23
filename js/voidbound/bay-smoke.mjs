import { alarmLight } from './bay-light.mjs';
import { baySpace } from './bay-room.mjs';
import { noiseShader, softSampling } from './night-noise.mjs';

// Smoke that rises from the leaks in the engine bay. scripts/bake-voidbound-smoke.py
// has solved how one plume moves and has looked at it under a light from the left
// and one from the right. Here it stands in several places, at different moments
// of its loop and in different sizes, and takes the colours of the light there.
export const smokeAtlas = 'smoke';
const columns = 16, rows = 8, cell = [120,200];

// `leak` is where a plume comes from: behind the monitors, the console or Mara,
// or the burnt end of the cable. `height` is how far it reaches, both in pixels
// of the painting. `side` -1 mirrors it. `start` and `rate` say where in the loop
// it is, in pictures and pictures a second. The shot has to end before a plume
// has shown the loop nearly twice. `cold` and `warm` are the strengths
// of the light from the deck above and from the alarm, first from the left and
// then from the right. `delay` tells when the breath of the alarm gets there.
const plumes = [
  { leak:[716,474], height:270, side:-1, start:24, rate:13.4, thick:.75, cold:[.1,.9], warm:[0,.06], delay:.2 },
  { leak:[590,486], height:390, side:1, start:0, rate:12, thick:1, cold:[.12,2.6], warm:[.1,0], delay:.36 },
  { leak:[466,640], height:290, side:-1, start:31, rate:12.9, thick:.9, cold:[.2,1.5], warm:[.6,.05], delay:.45 },
  { leak:[858,600], height:370, side:-1, start:45, rate:12, thick:1, cold:[2.4,.15], warm:[0,.3], delay:.12 },
  { leak:[1388,712], height:350, side:1, start:17, rate:12.6, thick:1, cold:[.9,.02], warm:[.08,1.2], delay:.28 },
  { leak:[1556,716], height:330, side:-1, start:36, rate:12.6, thick:.9, cold:[.35,0], warm:[.2,1.2], delay:.26 },
  { leak:[820,166], height:250, side:1, start:9, rate:14.3, thick:.5, cold:[1,.06], warm:[0,.06], delay:.16 },
  { leak:[1650,712], height:430, side:-1, start:52, rate:11.4, thick:1, cold:[.15,0], warm:[1.3,.7], delay:.3 },
];

const number = v => v.toFixed(3), pair = values => 'vec2('+values.map(number)+')';
// Draws the haze of bay-air.mjs and all plumes in front of it for themselves. The
// pictures of the loop are coarse, so a small target holds all they have. The
// result is the light that comes from haze and smoke and, in alpha, how much of
// what is behind them one still sees, both as square roots.
export const smokeShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform float time;
// The light of the torn cable.
uniform float arc;
uniform sampler2D smoke;
uniform sampler2D air;
${noiseShader}
${softSampling}
${alarmLight}
${baySpace}
// Red light in white smoke is not as deep as on dark steel.
const vec3 ember=vec3(1.,.13,.1);
vec3 plumeIn(float picture,vec2 q) {
  const vec2 texel=1./${pair(cell)}, pictures=${pair([columns,rows])};
  float n=mod(picture,pictures.x*pictures.y);
  vec2 at=(vec2(mod(n,pictures.x),floor(n/pictures.x))+clamp(q,2.*texel,1.-2.*texel))/pictures;
  at.y=1.-at.y;
  // Restore the edges of the billows, which the enlarging takes.
  vec3 sharp=textureLod(smoke,at,0.).rgb;
  return max(vec3(0.),sharp+.8*(sharp-textureLod(smoke,at,1.6).rgb));
}
// A plume at a moment of the loop. Between two pictures the smoke goes on rising,
// fastest in the middle.
vec3 plumeAt(float moment,vec2 q) {
  float now=floor(moment), part=moment-now;
  vec2 off=(q-vec2(.5,.62))/vec2(.16,.55), rise=vec2(0.,.0125*exp(-dot(off,off)));
  vec3 plume=mix(plumeIn(now,q+rise*part),plumeIn(now+1.,q-rise*(1.-part)),part);
  return plume*plume;
}
void addPlume(inout vec4 seen,vec2 p,vec2 leak,vec2 size,vec2 course,float thick,vec2 fromDeck,vec2 fromLamps,float delay) {
  vec2 q=(p-leak)/size+vec2(.5,.91);
  if (q.x<=0. || q.x>=1. || q.y<=0. || q.y>=1.) return;
  // The loop is shorter than the shot. After it a plume goes over into the same
  // smoke seen in a mirror, half a loop away, so that no billow comes back.
  const float loop=${number(columns*rows)};
  float moment=course.x+course.y*time, loops=mod(moment/loop,2.);
  float mirrored=smoothstep(.88,1.,loops)-smoothstep(1.88,2.,loops);
  vec3 plume=vec3(0.);
  if (mirrored<1.) plume+=(1.-mirrored)*plumeAt(moment,q);
  if (mirrored>0.) plume+=mirrored*plumeAt(moment+.5*loop,vec2(1.-q.x,q.y)).grb;
  plume*=thick;
  if (size.x<0.) plume.rg=plume.gr;
  // How much light gets this far into the smoke. In the folds hardly any is left,
  // and there one sees that the smoke itself is gray.
  vec2 lit=plume.rg*plume.rg/max(plume.b,.04);
  vec3 lamps=ember*mix(.35,1.25,bayAlarm(time,delay));
  vec2 wire=p-tornWire;
  float away=length(wire), beyond=smoothstep(-60.,60.,wire.x);
  vec3 glow=fire*arc*(.9*exp(-away/110.)+.16*exp(-away/300.));
  vec3 left=cold*fromDeck.x+lamps*fromLamps.x+glow*beyond;
  vec3 right=cold*fromDeck.y+lamps*fromLamps.y+glow*(1.-beyond);
  seen*=1.-.92*plume.b;
  seen.rgb+=lit.r*right+lit.g*left+plume.b*vec3(.011,.013,.0145);
}
void main() {
  vec2 p=vec2(uv.x,1.-uv.y)*gate;
  vec4 haze=softly(air,uv);
  haze*=haze;
  vec4 seen=vec4(haze.rgb,1.-.38*haze.a);
${plumes.map(({ leak, height, side, start, rate, thick, cold, warm, delay }) => `  addPlume(seen,p,${[
    pair(leak),pair([side*height*cell[0]/cell[1],height]),pair([start,rate]),number(thick),pair(cold),pair(warm),number(delay)]});`).join('\n')}
  color=sqrt(seen)+dither(gl_FragCoord.xy);
}`;
