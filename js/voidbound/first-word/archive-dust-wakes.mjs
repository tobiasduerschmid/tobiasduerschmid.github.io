import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { swimmingSince, when } from './glass-scenes.mjs';
import { real } from './hall-measures.mjs';

// The wakes of the two in the gas. The gray dust of this moon sits in their suits, and wherever a glove or a boot goes through the gas it loses a little of it. That goes on with the movement for a moment, rolls in behind it and spreads slowly. The
// graphics card gets the ways that hands, boots and chests have come, and every grain begins somewhere on them.

/** So many places of each way are kept, and so many of them in a second. */
const kept = 76, perSecond = 15;
/** What of somebody leaves a wake: the tips of the left and the right glove, both boots, and the chest, which only stirs the gas. */
const leaves = ({ palms, feet, chest }) => [palms.slice(3, 6), palms.slice(9, 12), feet[0], feet[1], chest], ofEach = 5;
/** The parts of somebody in the order of his ways, and which way one is, for hers (0) or his (1). */
export const stirring = { leftGlove:0, rightGlove:1, leftBoot:2, rightBoot:3, chest:4 }, wayOf = (who, part) => ofEach*who+part;
/** Whoever has gone farther than that between two places, in metres, has been put to another place, and has left nothing between them. */
const tooFar = .4;

/** The ways of both, as { ways, update(seconds), placeAt(way, seconds), dispose }. STAGEDAT tells where they are. `ways` is a picture with a row for each way, and `update` brings it to a second. As it only asks for even moments, any second can be asked for. */
export function createWakes(stagedAt) {
  const rows = 2*ofEach, numbers = new Float32Array(4*kept*rows), held = new Array(kept).fill(NaN), ways = new T.DataTexture(numbers, kept, rows, T.RGBAFormat, T.FloatType), column = n => ((n%kept)+kept)%kept;
  let currentCut;
  function keep(n, since) {
    const x = column(n), before = column(n-1), known = held[before] === n-1;
    stagedAt(Math.max(since, n/perSecond)).people.forEach(({ pose }, who) => leaves(pose).forEach(([right, up, ahead], i) => {
      const row = kept*(ofEach*who+i), to = 4*(row+x), from = 4*(row+before), far = known ? Math.hypot(right-numbers[from], up-numbers[from+1], -ahead-numbers[from+2]) : 0;
      numbers.set([right, up, -ahead, +(far < tooFar)], to);
    }));
    held[x] = n;
  }
  return {
    ways,
    update(seconds) {
      const last = Math.floor(seconds*perSecond)+1, since = swimmingSince(seconds);
      if (since !== currentCut) {
        held.fill(NaN);
        currentCut = since;
      }
      let changed = false;
      for (let n = last-kept+1; n <= last; n++) if (held[column(n)] !== n) {
        keep(n, since);
        changed = true;
      }
      if (changed) ways.needsUpdate = true;
    },
    /** Where the end of a way was at a second that is not long ago, in three.js. */
    placeAt(way, seconds) {
      const at = seconds*perSecond, n = Math.floor(at), [a, b] = [n, n+1].map(one => 4*(kept*way+column(one)));
      return [0, 1, 2].map(i => numbers[a+i]+(numbers[b+i]-numbers[a+i])*(numbers[b+3] ? at-n : 0));
    },
    dispose() { ways.dispose(); },
  };
}

/** For the vertex shader of archive-dust.mjs: where a grain of a wake is, how fast it goes, and how much of it there is. It lives for some seconds and then begins anew somewhere else. */
export const wakePlace = /* glsl */`
precision highp sampler2D;
uniform sampler2D ways;
vec4 cameBy(int way,int n) { return texelFetch(ways,ivec2(((n%${kept})+${kept})%${kept},way),0); }
float grainAt(out vec3 p,out vec3 goes) {
  float life=2.2+2.5*seed.y, lives=clock/life+seed.z, age=fract(lives)*life, born=(clock-age)*${perSecond}., own=floor(lives); int way=int(seed.x*8.), n=int(floor(born)); way+=way/${ofEach-1};
  vec4 a=cameBy(way,n), b=cameBy(way,n+1); vec3 v=(b.xyz-a.xyz)*${perSecond}., at=mix(a.xyz,b.xyz,fract(born)); float fast=length(v), slows=1.-exp(-age*2.4);
  vec3 off=(fract(sin(vec3(seed.w*91.7+own*3.1,seed.w*47.3+own*7.7,seed.y*63.1+own*5.3))*43758.5453)*2.-1.)*(.014+.052*sqrt(age)); float rolls=2.4*slows*min(fast,1.5); vec3 around=v/max(fast,.05);
  p=at+v*.24*slows+off*cos(rolls)+cross(around,off)*sin(rolls)+.040*age*drift(at*1.6,clock); goes=v*.5*exp(-age*2.4);
  return b.w*smoothstep(.08,.55,fast)*smoothstep(0.,.20,age)*pow(1.-age/life,1.3);
}`;

/** Seconds at which her left glove touches what nobody has touched for ages: three holds on the rail, the edge of the plate, and the plate as it comes out, more than once, because dust falls off it all the way. */
const touchedAt = [when.swims+.76, when.swims+1.96, when.swims+3.26, when.glove+.05, when.drawn, when.drawn+.35, when.drawn+.75], stays = 5.5;
/** The touches for the shader below: where each of them is, in three.js, and at which second. */
export const touches = stagedAt => touchedAt.map(second => { const [x, y, z] = stagedAt(second).people[0].pose.palms.slice(3, 6); return new T.Vector4(x, y, -z, second); });
/** For the vertex shader of archive-dust.mjs: where a grain is that a touch has set free. It is thrown off, comes to rest in the gas at once, spreads, sinks slowly and goes with the gas. */
export const touchedPlace = /* glsl */`
uniform vec4 touched[${touchedAt.length}];
float grainAt(out vec3 p,out vec3 goes) {
  vec4 one=touched[int(seed.x*${real(touchedAt.length)})]; float age=clock-one.w-.25*seed.z; goes=vec3(0.); p=one.xyz; if (age <= 0. || age > ${real(stays)}) return 0.;
  vec3 off=fract(sin(vec3(seed.y*91.7+seed.x*13.1,seed.y*47.3+seed.w*7.7,seed.w*63.1+seed.z*5.3))*43758.5453)*2.-1.; float rests=1.-exp(-age*3.);
  p+=off*vec3(.05,.02,.05)+normalize(off+vec3(0.,.25,0.))*(.03+.13*seed.w)*rests+off*.035*sqrt(age)-vec3(0.,.012+.030*seed.y,0.)*age+.02*age*drift(one.xyz*1.6+off,clock); p+=fogTaken(p).xyz*.5;
  return smoothstep(0.,.12,age)*pow(1.-age/${real(stays)},1.4);
}`;
