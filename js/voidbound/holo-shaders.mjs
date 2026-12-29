import { starSize } from './cathedral-shape.mjs';
import { filmDetail } from './film-detail.mjs';
import { frames, herPlace, ship } from './holo-model.mjs';
import { hologramVolumes, ringShadow } from './holo-volumes.mjs';

// The programs of the hologram. All of them add light to one picture with room for more
// light than the screen can show; `develop` lays that picture over the bridge.

const vec3 = v => `vec3(${v.map(x => x.toFixed(5)).join()})`;

// From the space of the hologram to the film, which is 1 high and `gate.w` wide, y down.
const camera = `
uniform mat3 look;   // right, up and forward of the camera, as rows
uniform vec3 eye;
uniform vec4 gate;   // the middle of the lens on the film, its length, the width of the film
vec2 filmOf(vec3 v) { return gate.xy+gate.z*vec2(v.x,-v.y)/v.z; }
vec4 clipOf(vec2 film) { return vec4(2.*film.x/gate.w-1.,1.-2.*film.y,0.,1.); }
`;

// What the wave does to whatever stands at a place.
const scan = `
uniform vec2 wave;     // its radius and its light
uniform float whole;   // the light of the whole hologram
uniform float seconds;
uniform float shut;    // how far the plates of the star are shut
const vec3 ship = ${vec3(herPlace)};
// Light, and whether the wave has been here.
vec2 seenAt(vec3 p) {
  float d = wave.x-distance(p,ship), seen = smoothstep(0.,.16,d);
  float flare = 1.1*seen*exp(-max(d,0.)/.20)*wave.y;
  // In the end the light draws back to the ship.
  float left = mix(min(1.,1.5*exp(-2.1*distance(p,ship))),1.,smoothstep(.15,.95,whole));
  return vec2((mix(.13,1.,seen)+flare)*left,seen);
}
// The star keeps the least of it.
float starlight() { return 1.-.88*smoothstep(.75,.12,whole); }
// The other bodies stand in its light.
float litBy() { return 1.-.16*shut; }
float chanceOf(float n) { return fract(sin(n*91.3458)*47453.5453); }
`;

const palette = `
vec3 colourOf(float n) {
  return n < .5 ? vec3(.070,.56,.68) : n < 1.5 ? vec3(1.,.50,.13) : n < 2.5 ? vec3(.10,.80,.42) : vec3(1.,.24,.05);
}`;

// Things far behind are dimmer, and nothing blinds the camera when it passes.
const depth = `
float airOf(float z) { return mix(1.35,.50,smoothstep(2.2,5.0,z))*smoothstep(.10,.42,z); }`;

export const lineVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 from;
layout(location=1) in vec4 to;
layout(location=2) in vec2 kind;  // light, width
uniform mat4 frames[${frames}];
uniform float height;             // of the picture in pixels
uniform vec2 ring;                // the radius of the ring around the ship, and its light
${camera}${scan}${palette}${depth}
${filmDetail}${ringShadow}
out vec3 light;
out float way;
flat out float wide;
void main() {
  int frame = int(from.w+.5);
  bool ringing = frame == ${ship};
  float strength = kind.x, end = float(gl_VertexID >> 1), size = ringing ? ring.x : 1.;
  vec3 a = (frames[frame]*vec4(size*from.xyz,1.)).xyz, b = (frames[frame]*vec4(size*to.xyz,1.)).xyz, here = mix(a,b,end);
  vec2 seen = ringing ? vec2(ring.y,1.) : seenAt(here)*vec2(whole,1.);
  if (frame == 1) strength *= starlight()*(1.-.45*shut);
  else if (frame >= 2 && frame <= 4) strength *= litBy();
  // The far side of a globe shines through it.
  if (frame >= 1 && frame <= 5) {
    vec3 middle = frames[frame][3].xyz;
    strength *= mix(.22,1.,smoothstep(-.15,.25,dot(normalize(here-middle),normalize(eye-middle))));
  }
#ifdef FILM_DETAIL
  if (filmDetail() > 0. && frame == 4) strength *= ringLight(here);
#endif

  vec3 va = look*(a-eye), vb = look*(b-eye);
  const float near = .05;
  if (max(va.z,vb.z) < near) { gl_Position = vec4(2.,2.,0.,1.); return; }
  if (va.z < near) va = mix(va,vb,(near-va.z)/(vb.z-va.z));
  if (vb.z < near) vb = mix(vb,va,(near-vb.z)/(va.z-vb.z));
  vec2 fa = filmOf(va)*height, fb = filmOf(vb)*height, run = fb-fa;
  float reach = length(run), z = mix(va.z,vb.z,end);
  run = reach > 1e-4 ? run/reach : vec2(1.,0.);
  // What the wave has not touched yet is only guessed: wide and faint.
  float guess = 1.6*(1.-seen.y);
  float w = kind.y*height/900.*clamp(sqrt(3.6/z),.8,1.9)+guess*height/900.;
  wide = max(w,1.15);
  way = (float(gl_VertexID & 1)*2.-1.)*(.5*wide+1.);
  light = colourOf(to.w)*strength*seen.x*airOf(z)*(w/wide)*(kind.y/(kind.y+guess));
  gl_Position = clipOf((mix(fa,fb,end)+way*vec2(-run.y,run.x))/height);
}`;

export const lineLook = `#version 300 es
precision highp float;
in vec3 light;
in float way;
flat in float wide;
out vec4 color;
${filmDetail}
void main() {
  float coverage = clamp(.5*wide+.5-abs(way),0.,1.);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    // A bright filament inside each projected line, at most one
    // pixel's worth of light in its soft edges.
    float x = way/max(.9,wide);
    coverage *= .76+.84*exp2(-14.*x*x);
  }
#endif
  color = vec4(light*coverage,0.);
}`;

export const pointVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 from;
layout(location=1) in vec4 kind;  // colour, light, size, chance
uniform mat4 frames[${frames}];
uniform float height;
${camera}${scan}${palette}${depth}
${filmDetail}${ringShadow}
out vec3 light;
flat out float size;
flat out float soft;
void main() {
  bool mote = from.w > 19.;
  vec3 p = from.xyz;
  float strength = kind.y, wide = kind.z*height/900.;
  soft = 1.;
  if (mote) {
    p += .05*vec3(sin(.31*seconds+40.*kind.w),.6*seconds*(.3+kind.w)*.6+.4*sin(.23*seconds+70.*kind.w),cos(.27*seconds+90.*kind.w));
    // They are bright where the hologram is, and those near the lens are out of focus.
    strength *= .75*exp(-1.6*dot(p*vec3(.8,1.3,.8),p*vec3(.8,1.3,.8)))*(.7+.3*sin(1.7*seconds+60.*kind.w));
  } else {
    p = (frames[int(from.w+.5)]*vec4(p,1.)).xyz;
    vec2 seen = seenAt(p);
    vec3 odd = vec3(chanceOf(kind.w),chanceOf(kind.w+.37),chanceOf(kind.w+.71))-.5;
    p += .055*odd*(1.-seen.y);
    strength *= seen.x*(.72+.28*sin(seconds*(1.+3.*kind.w)+50.*kind.w));
#ifdef FILM_DETAIL
    if (filmDetail() > 0. && from.w == 4.) strength *= ringLight(p);
#endif
  }
  vec3 v = look*(p-eye);
  if (v.z < .08) { gl_Position = vec4(2.,2.,0.,1.); return; }
  wide *= clamp(sqrt(3.6/v.z),.8,2.4);
  if (mote) {
    float blur = height*.0065*abs(3.2/v.z-1.);
    strength *= wide*wide/((wide+blur)*(wide+blur));
    wide += blur;
    soft = clamp(1.-blur/6.,.25,1.);
  }
  size = max(wide,1.3)+1.;
  light = colourOf(kind.x)*strength*whole*airOf(v.z)*min(1.,wide*wide/1.69);
  gl_PointSize = size;
  gl_Position = clipOf(filmOf(v));
}`;

export const pointLook = `#version 300 es
precision highp float;
in vec3 light;
flat in float size;
flat in float soft;
out vec4 color;
void main() {
  float d = length(gl_PointCoord-.5)*size;
  color = vec4(light*clamp(.5*size-d,0.,1.)*mix(1.,.75+.5*smoothstep(.3,.45,d/size),1.-soft),0.);
}`;

// A square that always faces the camera and holds a globe with its light.
export const globeVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 globe; // middle and radius
layout(location=1) in float kind;
${camera}
out vec3 place;
flat out vec4 ball;
flat out int which;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1),float(gl_VertexID >> 1))*2.-1.;
  vec3 v = look*(globe.xyz-eye);
  // From close by the edge of a globe lies outside its radius.
  float near = min(globe.w/length(v),.95), reach = kind > 5.5 ? (globe.w+.13)/sqrt(1.-near*near) : 1.7*globe.w;
  v += vec3(corner*reach,0.);
  place = eye+transpose(look)*v;
  ball = globe;
  which = int(kind+.5);
  gl_Position = v.z < .05 ? vec4(2.,2.,0.,1.) : clipOf(filmOf(v));
}`;

const noise = `
float hash3(vec3 p) { p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float cloud(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  vec4 low = vec4(hash3(i),hash3(i+vec3(1,0,0)),hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)));
  vec4 high = vec4(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)));
  vec4 m = mix(low,high,f.z);
  vec2 n = mix(m.xy,m.zw,f.y);
  return mix(n.x,n.y,f.x);
}
float clouds(vec3 p) { return .5*cloud(p)+.27*cloud(p*2.1+3.)+.15*cloud(p*4.3+7.)+.08*cloud(p*8.7+1.); }
`;

export const globeLook = `#version 300 es
precision highp float;
in vec3 place;
flat in vec4 ball;
flat in int which;
uniform float height;
out vec4 color;
${camera}${scan}${palette}${depth}${noise}
// Fine parallel lines, as on an engraving. SHARE of the space is line, and where they
// lie closer than pixels only their mean is left.
float engraved(float x, float share) {
  float w = max(fwidth(x),1e-5), d = abs(fract(x)-.5);
  float line = smoothstep(.5*share+w,.5*share-w,d);
  return mix(line,share,smoothstep(.35,.8,w));
}
vec3 turned(vec3 q, float a) { float c = cos(a), s = sin(a); return vec3(c*q.x-s*q.z,q.y,s*q.x+c*q.z); }
${filmDetail}${hologramVolumes}

void main() {
  vec3 way = normalize(place-eye), out_ = eye-ball.xyz;
  float along = -dot(out_,way), b = length(out_+along*way), r = ball.w, inside = r*r-b*b;
  float px = along/(gate.z*height);
  if (which == 6) {
#ifdef FILM_DETAIL
    if (filmDetail() > 0.) {
      color = vec4(pulseFront(b,r,px),0.);
      return;
    }
#endif
    // The wave: a thin shell of light, seen from outside. Its edge is long in the line of sight.
    float x = b/r, deep = max(1.-x,0.)*r;
    float limb = .30*exp(-abs(1.-x)*r/(.0045+1.2*px))+(.13*exp(-deep/.035)+.026*exp(-deep/.22))*step(x,1.)+.08*exp(-max(x-1.,0.)*r/.03)*step(1.,x)*smoothstep(.12,.05,b-r);
    color = vec4(vec3(.30,.84,1.)*limb*wave.y*2.1/(1.+1.1*r),0.);
    return;
  }
  float strength = seenAt(ball.xyz).x*whole*airOf(along);
  vec3 tone = colourOf(which == 0 ? 1. : which == 1 ? 2. : which == 2 ? 4. : 0.);
  float edge = smoothstep(px,-px,b-r);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    color = projectedBody((out_+along*way)/r,way,b/r,px/r,strength,edge);
    return;
  }
#endif
  // The air around it. It thins out before the square ends.
  float air = (.35*exp(-max(b-r,0.)/(.16*r+px))+.65*exp(-max(b-r,0.)/(.03*r+px)))*smoothstep(1.68,1.2,b/r);
  if (which == 0) {
    // The star burns inside its shell, half as wide. Its edge is sharp, and folds of fire wind over its face, as in cathedral-shaders.mjs.
    float core = ${starSize.toFixed(4)}*r, k = core*core-b*b, face = smoothstep(px,-px,b-core);
    vec3 sum = vec3(1.,.34,.07)*.30*exp(-max(b-core,0.)/(.10*r));
    if (k > 0.) {
      vec3 n = (out_+(along-sqrt(k))*way)/core, q = turned(n,.1*seconds), w = vec3(clouds(q*2.6+3.),clouds(q*2.6+19.),clouds(q*2.6+41.))-.5;
      float folds = 1.-abs(2.*clouds(q*4.2+2.6*w+vec3(0.,.06*seconds,0.))-1.), heat = .9*clouds(q*2.2+1.5*w+11.)+.55*folds*folds*folds;
      vec3 fire = .62*mix(vec3(.62,.085,.004),vec3(1.10,.34,.030),smoothstep(.34,.60,heat)); fire = mix(fire,vec3(1.60,.86,.20),smoothstep(.62,.95,heat));
      sum = mix(sum,fire*(.80+.25*sqrt(k)/core)*(.88+.18*engraved(n.y*22.,.5)),face);
    }
    strength *= starlight()*(.06+.94*pow(1.-shut,2.2)); // the first turn of the plates hides most, as in the window
    color = vec4(sum*strength*edge*.95+tone*.10*air*strength*(1.-edge),.5*edge*step(0.,k));
    return;
  }
  strength *= litBy();
  vec3 sum = tone*air*(1.-edge)*.50;
  if (inside > 0.) {
    vec3 n = (out_+(along-sqrt(inside))*way)/r, q = turned(n,.12*seconds*(which == 1 ? 1.3 : 2.));
    float facing = sqrt(inside)/r, day = smoothstep(-.35,.7,dot(n,normalize(-ball.xyz)));
    float rim = pow(max(1.-facing,0.),2.6);
    float drawn = 0.;
    if (which == 1) {
      // An ocean under clouds: the more cloud, the wider the lines.
      vec3 s = q*vec3(2.2,4.6,2.2);
      float c = clouds(s+1.7*clouds(s*.7+4.)-vec3(.03*seconds,0.,0.));
      float cover = smoothstep(.40,.72,c+.05*sin(9.*q.y));
      drawn = .10*engraved(q.y*44.,.22)+1.15*engraved(q.y*44.,.18+.78*cover)*smoothstep(.02,.5,cover);
      sum += tone*.10;
      sum += mix(tone,vec3(.45,1.,.85),.6*cover)*drawn*(.16+.85*day);
    } else if (which == 2) {
      // Plates of dark stone. The gaps between them glow.
      float c = abs(clouds(q*3.1+2.)-.5), d = abs(clouds(q*6.3+9.)-.5);
      float crack = exp(-c*c/.0009)+.5*exp(-d*d/.0007);
      sum += vec3(1.,.30,.05)*crack*1.2+tone*.16*engraved(q.y*30.,.4)*(.3+day);
    } else sum += tone*engraved(q.y*18.+.6*clouds(q*3.),.45)*(.14+.42*day);
    sum += mix(tone,vec3(.7,1.,1.),.35)*rim*(.45+.8*day);
  }
  color = vec4(sum*strength,.74*edge);
}`;

// The ship: a point, a glow and a short streak, all of them measured on the film.
export const starVertex = `#version 300 es
precision highp float;
uniform float height;
${camera}${scan}
out vec2 way;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1),float(gl_VertexID >> 1))*2.-1.;
  way = corner*.30;
  gl_Position = clipOf(filmOf(look*(ship-eye))+way);
}`;
export const starLook = `#version 300 es
precision highp float;
in vec2 way;
uniform float height;
uniform vec2 point; // its light, and how near the camera is
out vec4 color;
void main() {
  float d = length(way), px = 1./height, core = max(.0026*point.y,1.3*px);
  float fade = smoothstep(.30,.10,abs(way.x));
  float glow = .050*exp(-d/.0085)+.020*exp(-d/.030)+.0045*exp(-d/.080);
  glow *= smoothstep(.30,.02,d);
  float streak = .20*exp(-abs(way.y)/max(.0011,1.1*px))*exp(-abs(way.x)/.035);
  vec3 sum = vec3(1.,.86,.60)*5.*exp(-d*d/(core*core))+vec3(1.,.58,.20)*(9.*glow*point.y+streak*smoothstep(.5,1.,point.x));
  color = vec4(sum*point.x*fade,0.);
}`;

// The fan of light between the projector in the console and the rim of the hologram.
export const fanVertex = `#version 300 es
precision highp float;
uniform vec3 lamp;
${camera}${scan}
out float far;
out float turn;
flat out float ring;
#ifdef FILM_DETAIL
out vec2 shaft;
#endif
const float tau = 6.2831853;
void main() {
  int n = gl_VertexID%3, step = gl_VertexID/3;
  ring = float(gl_InstanceID);
  turn = (float(step)+(n == 2 ? 1. : 0.))/96.;
  far = n == 0 ? 0. : 1.;
  float r = 1.40-.42*ring;
  vec3 p = n == 0 ? lamp : vec3(r*cos(turn*tau),-.31-.04*ring,r*sin(turn*tau));
#ifdef FILM_DETAIL
  shaft = far*p.xz;
#endif
  gl_Position = clipOf(filmOf(look*(p-eye)));
}`;
export const fanLook = `#version 300 es
precision highp float;
in float far;
in float turn;
flat in float ring;
${scan}
${filmDetail}
#ifdef FILM_DETAIL
in vec2 shaft;
#endif
out vec4 color;
void main() {
  // The rays differ a little and wander slowly.
  float rays = .6+.25*sin(turn*6.2831853*23.+ring*2.+.5*seconds)+.25*sin(turn*6.2831853*41.-.8*seconds+ring);
  float fall = exp(-3.0*far)*(1.-far)+.05*(1.-far);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    // As the rays meet at the projector, integrate fine shafts into
    // the total light before they get narrower than a pixel.
    float angle = atan(shaft.y,shaft.x+.00001);
    float along = 71.*angle+.39*seconds+2.*ring;
    float fine = 1.-smoothstep(.62,2.72,fwidth(along));
    float ray = pow(.5+.5*cos(along),4.);
    rays = .57+.28*cos(23.*angle+ring+.5*seconds)+.17*cos(41.*angle-.8*seconds);
    rays += .54*mix(.27,ray,fine);
    fall *= 1.+.76*exp(-9.*far);
  }
#endif
  color = vec4(vec3(.10,.56,.66)*.085*rays*fall*max(1.12*whole-.12-.25*(1.-whole),0.)*(1.+.5*wave.y),0.);
}`;
