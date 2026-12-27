import { craterShape, lampWay, starWay, stone } from '../../crater-shape.mjs';
import { latticeNoise } from '../../orbit-noise.mjs';
import { landLook } from './library-valley-land.mjs';
import { emptyPart, face, field, reach } from './library-valley-places.mjs';
import { shadowLook } from './library-valley-shadows.mjs';

// What the monoliths and the ground of the library share: the camera, where the monoliths stand, and every light in the valley.
// Each light has a source. Gold comes from the plates around the star, only during a count. The cold shade is what the stars give. White is the ship's lamp and the
// lamps of the pods. Blue comes from inside the stone, which gives back slowly what it has taken in.

const f = x => x.toFixed(6), unit = v => v.map(x => x/Math.hypot(...v));
export const vec = v => `vec${v.length}(${v.map(f).join(',')})`;
export const head = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
precision highp sampler2DShadow;`;

export const clipping = `
uniform mat3 look; // right, up, back
uniform vec3 eye;
uniform vec4 lens; // focal lengths for the clip space, near, far
vec4 clipped(vec3 p) {
  vec3 v=(p-eye)*look;
  return vec4(v.xy*lens.xy,(-v.z*(lens.w+lens.z)-2.*lens.w*lens.z)/(lens.w-lens.z),-v.z);
}`;

export const setting = `
${latticeNoise}
${craterShape}
const vec2 monolithHalf=${vec([stone.thick/2, stone.wide/2])};
const vec2 apart=${vec(field.apart)}, inField=${vec(field.many)}, turnedAt=${vec(field.turnedAt)}, turnedBy=${vec([Math.cos(field.turnedBy), Math.sin(field.turnedBy)])};
const float avenue=${f(field.avenue)}, monolithsEnd=${f(reach)};
float lineAt(float n,float step_,float many) { float m=n < 0. ? -1.-n : n; return (n < 0. ? -1. : 1.)*(step_*(m+.5)+avenue*(floor(m/many)+.5)); }
float nearestLine(float x,float step_,float many) {
  float a=abs(x), part=floor(a/(step_*many+avenue)), m=part*many+clamp(floor((a-part*(step_*many+avenue)-.5*avenue)/step_),0.,many-1.);
  return x < 0. ? -1.-m : m;
}
// One district stands a little askew. This takes a place in it to where it would be if it stood like the others.
vec2 straight(vec2 q) {
  vec2 d=q-turnedAt, back=vec2(d.x*turnedBy.x+d.y*turnedBy.y,-d.x*turnedBy.y+d.y*turnedBy.x), size=.5*apart*inField+.35;
  return abs(back.x) < size.x && abs(back.y) < size.y ? turnedAt+back : q;
}
float insideField(vec2 q) {
  vec2 size=apart*inField, a=mod(abs(q),size+avenue)-.5*avenue, e=min(a,size-a);
  return min(e.x,e.y);
}
// The empty place: 1 within it, going to 0 over its border.
const vec4 emptyPart=${vec(emptyPart)};
float emptyAt(vec2 k) {
  vec2 d=abs(k-emptyPart.xy)-emptyPart.zw;
  return smoothstep(.02,-.14,max(d.x,d.y));
}`;

/** So many small lamps can shine at the same time. */
export const mostLamps = 3;

export const lights = `
${landLook}
${shadowLook}
uniform vec3 plates;        // how strong the light of the plates is on the reading wall, where it has spread to in the whole valley, and how much of the first falls beside the wall
uniform vec4 dawn;          // the way in which it spreads over the floor, how far it has come, and how soft its border is
uniform float returned;     // how much light the walls of the crater throw back
uniform float night;        // the light of the stars
uniform float star;         // the star itself, which only reaches the crest
uniform vec4 lamp;          // the place that the ship's lamp lights, and how far around it
uniform vec4 lampFrom;      // where the ship is, and how bright her lamp
uniform vec4 podsAt[2];     // where the pods are, and 1 if they are there
uniform vec4 flood;         // where the ship is, and how bright all her lamps are together
uniform vec4 smallLamps[${mostLamps}]; // where they are, and how strong
uniform vec4 glow;          // the light from inside the stone: how strong, how many lines of writing have woken, how it fades with the distance, and how many lines later it wakes a kilometre farther away
uniform vec2 glowFrom;      // where it wakes first
uniform vec2 dense;         // how many digits stand in a line inside the stone, and how many lines on a face
const vec3 lampWay=${vec(unit(lampWay))}, starWay=${vec(starWay)};
const vec3 goldKey=vec3(1.,.655,.27)*7.2, starKey=vec3(1.,.70,.34)*7., whiteKey=vec3(.86,.94,1.)*5.5, glowKey=vec3(.10,.46,1.);
// The rim hides the plates from the floor longest and from what stands high for the shortest time, so tops are lit before feet and the light comes down a wall.
uniform float slant; // so many kilometres farther the light has come at a height of one kilometre than on the ground
uniform float far;   // how much of this light there is on what lies many kilometres from the reading wall
const vec2 wallAt=${vec([face.x, emptyPart[1]])};
// WALL is 1 on a face that somebody reads.
float platesAt(vec3 p,float wall) {
  float d=dawn.z-dot(p.xz,dawn.xy)+slant*(p.y-.5)+1.3*sin(p.x*.21+p.z*.13)+.7*sin(p.x*.47-p.z*.38);
  return plates.x*mix(plates.z,1.,wall)*smoothstep(17.,5.,length(p.xz-wallAt))+plates.y*mix(far,1.,smoothstep(15.,4.,length(p.xz-wallAt)))*pow(smoothstep(-dawn.w,dawn.w,d),1.5)*(.80+.35*smoothstep(0.,30.,d));
}
// The pods are too small for the pictures of the shadows. Each is taken as a long body, so its shadow on stone or ground has an exact form. It gets softer the farther it falls.
float pastPod(vec4 pod,vec3 p) {
  if (pod.w <= 0.) return 1.;
  vec3 d=pod.xyz-p; float t=dot(d,lampWay); if (t < 0. || t > 2.5) return 1.;
  vec3 off=d-lampWay*t; float soft_=.0005+.010*t;
  return 1.-pod.w*smoothstep(.0024+soft_,.0024-min(soft_,.0022),length(off*vec3(1.,1.15,.62)))*min(1.,.0036/(.0024+.6*soft_));
}
float pastPods(vec3 p) { return pastPod(podsAt[0],p)*pastPod(podsAt[1],p); }
// The stars shine from all sides, and mostly from above.
vec3 starlight(vec3 up) { return vec3(.072,.225,.490)*(.60+.40*up.y)*night; }
// The ship's lamp. Nothing in space shows its beam, one sees only the round spot in which it ends.
float inSpot(vec3 p,float wide) {
  vec3 way=normalize(lamp.xyz-lampFrom.xyz), d=p-lampFrom.xyz;
  float r=length(d-way*dot(d,way))/max(wide,1e-4);
  return smoothstep(1.05,.90,r)*(.75+.25*exp(-3.*r*r));
}
float inLamp(vec3 p) { return inSpot(p,lamp.w); }
vec3 lampOn(vec3 p,vec3 n) { return lampFrom.w > 0. ? lampFrom.w*whiteKey*inLamp(p)*max(0.,dot(n,normalize(lampFrom.xyz-lamp.xyz))) : vec3(0.); }
// All lamps of the ship together. She hangs high over the crater, so every shadow points away from the place under her. As many lamps shine far out as down, so the far floor is not much darker.
vec3 floodOn(vec3 p,vec3 n) {
  if (flood.w <= 0.) return vec3(0.);
  vec3 d=flood.xyz-p; float far_=length(d); d/=far_;
  float in_=dot(n,d); if (in_ <= 0.) return vec3(0.);
  // The flatter the light falls, the farther from the stone one has to look, or it would throw shadows on itself.
  vec4 at=fromPlatesWide*vec4(p+n*(.030+.075*(1.-in_)),1.); at.xyz=.5+.5*at.xyz/at.w;
  return flood.w*whiteKey*in_*smoothstep(0.,.22,in_)*1.12*pow(10./far_,1.5)*(at.z > 0. ? .5*softly(wideShadows,vec3(at.xy,min(at.z,1.)-.0022),1.0)+.5*softly(wideShadows,vec3(at.xy,min(at.z,1.)-.0022),2.6) : 1.);
}
vec3 smallLampOn(vec4 one,vec3 p,vec3 n) {
  vec3 d=one.xyz-p;
  float far=dot(d,d)+.0016;
  return one.w*whiteKey*max(0.,dot(n,d)/sqrt(far))/far;
}
vec3 smallLampsOn(vec3 p,vec3 n) { return ${Array.from({ length:mostLamps }, (_, i) => `smallLampOn(smallLamps[${i}],p,n)`).join('+')}; }
// How many lines of writing have woken in a monolith at Q.
float awakeAt(vec2 q) { return glow.y-glow.w*length(q-glowFrom); }
float glowAt(vec2 q) { return glow.x*exp(-length(q-eye.xz)*glow.z); }`;

/** From light to the colours of the screen. Every colour goes up its own soft shoulder, so bright gold turns to pale amber by itself. */
export const developing = `
uniform float golden; // how far warm light is brought together into one gold
const vec3 seenAs=vec3(.30,.59,.11);
vec3 developed(vec3 c) {
  vec3 seen=1.-exp(-pow(max(c,vec3(0.))*3.5,vec3(1.24)));
  float bright=dot(seen,seenAs), warm=seen.r-seen.b;
  // Dark gold would be brown. It leans to ember red instead.
  seen*=mix(vec3(1.),vec3(1.12,.86,.84),smoothstep(.03,.12,bright)*smoothstep(.42,.20,bright)*smoothstep(0.,.08,warm));
  seen=max(vec3(0.),mix(vec3(dot(seen,seenAs)),seen,1.14));
  seen*=mix(1.,.20+.80*smoothstep(.04,.42,dot(seen,seenAs)),smoothstep(0.,.10,seen.r-seen.b));
  vec3 even=pow(min(seen*1.06,vec3(1.)),vec3(.92));
  return mix(seen,min(even*.40+dot(even,seenAs)*vec3(.94,.73,.41),vec3(1.)),golden*smoothstep(0.,.10,seen.r-seen.b));
}`;
