import { packShader } from './ridge-pack.mjs';
import { filmDetail } from './film-detail.mjs';
import { nightCamera } from './discovery.mjs';
import { living } from './night-air.mjs';
import { eyepiece } from './optical-instruments.mjs';
import { lantern, lanternShader } from './lantern.mjs';
import { engraving, opticalShader } from './optical-materials.mjs';
import { rockShader } from './ridge-ground.mjs';
import { landView, skyView } from './night-view.mjs';

export const lampLight = `
const vec3 lamp = vec3(${lantern.join(',')});
const vec3 tungsten = vec3(1.,.51,.132);
float flameAt(float air) { return .965+.024*sin(5.7*air)+.011*sin(9.4*air+.6); }
float flame() { return LIVING(flameAt); }
bool onLamp(vec3 p) { return length(p-lamp)<90.; }
float illuminance(vec3 p) {
  vec3 d=p-lamp;
  return flame()/(1.+dot(d,d)/24300.);
}`;

const uniforms = `
${nightCamera}
${lampLight}
uniform float phase;
mat2 rotate(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
`;

export const surfaceVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 material;
out vec3 world;
out vec3 local;
out vec3 facing;
flat out float kind;
out vec2 st;
${uniforms}

void main() {
  kind=material.x;
  st=material.yz;
  vec3 p=position, n=normal;
  local=p;
  bool close=phase>0.;
  if (kind==15. || kind==16. || kind==19.) {
    float gust=${living(air => `(sin(${air}*2.36+n.x)+.4*sin(${air}*4.25-n.y))`)};
    float bend=st.x*st.x*n.z;
    p.x+=bend*(5.+5.*gust);
    p.y+=bend*gust*1.3;
  }
  if (close) {
    if (kind<10. && !onLamp(p)) {
      // Reverse angle along the finder. Rigid rotation and translation
      // of the same instrument, with the new gate in portrait units.
      p-=vec3(${eyepiece.join(',')});
      p.xz=rotate(-1.46)*p.xz;
      n.xz=rotate(-1.46)*n.xz;
      p=3.56*p+vec3(-21.,424.,528.);
    } else {
      p=vec3(valleyLens*p.xy+valleyShift*(1.-p.z/focal(false)),p.z*focal(true)/focal(false));
    }
  }
  gl_Position=offset(expose(p,close));
  world=p;
  facing=n;
}`;

const materials = `#version 300 es
precision highp float;
in vec3 world;
in vec3 local;
in vec3 facing;
flat in float kind;
in vec2 st;
out vec4 color;
uniform sampler2D alloy;
uniform sampler2D clouds;
uniform sampler2D basalt;
uniform sampler2D ridge;
${uniforms}
${filmDetail}

float sq(float x) {return x*x;}
float highlight(float x,float sharpness) {return pow(max(0.,x),sharpness);}
float noise(vec2 p) {return texture(clouds,p).r;}
float win(vec2 x) {return exp2(-dot(x,x));}

${skyView}
${landView}
uniform vec2 film;

vec3 atlas(vec2 p) { return texture(ridge,vec2(p.x,gate.y-p.y)/gate).rgb; }

// How much of a pixel the needles of a spray cover. They stand off the twig
// at an angle, thin out towards their ends, and the spray narrows to a tip.
// Where needles are finer than a pixel the spray is closed and narrower.
float needles() {
  if (kind!=13. || st.x<-.5) return 1.;
  float across=abs(facing.z), along=st.x;
  bool even=facing.x>1.5;
  float comb=(even ? 2. : 1.)*(along*13.-across*2.6)+.35*sin(facing.x*40.+along*9.);
  float fine=fwidth(comb);
  float tooth=abs(fract(comb)-.5)*2.;
  float width=.95-.75*across;
  float ends=smoothstep(0.,.12,along)*(1.-along*along*along);
  float reach=ends*(.72+.28*sin(along*23.+facing.x*60.));
  float edge=1.4*fwidth(across)+.02;
  float body=smoothstep(reach+edge,reach-edge,across);
  float teeth=smoothstep(width+fine,width-fine,tooth);
  float narrow=smoothstep(.72*reach+edge,.72*reach-edge,across);
  return mix(body*teeth,narrow,smoothstep(.14,.32,fine));
}

vec3 needleLight() {
  // The masses in front keep a little green. What faces the sky takes a
  // cool light from it, and the air pales the trees farther down.
  vec2 b=local.xy+local.z*vec2(.37,.24);
  float green=facing.x-(facing.x>1.5 ? 2. : 0.), clump=noise(b*vec2(.0045,.0062)), spray=noise(b*vec2(.031,.023));
  vec3 leaf=mix(vec3(.036,.08,.092),vec3(.062,.135,.082),green)*(.4+1.5*clump+1.1*spray*spray);
  vec3 cool=vec3(.022,.056,.078)*facing.y*(.35+spray);
  vec3 haze=vec3(.004,.016,.027)*smoothstep(2130.,14000.,-local.z)+vec3(.003,.009,.014);
  return (.02+1.3*st.y)*leaf+cool*st.y+haze;
}

vec2 mistAt(vec2 q,float air) {
  return vec2(textureLod(clouds,q*vec2(.0019,.0074)+vec2(-.0034*air,.72),3.4).r,
    textureLod(clouds,q*vec2(.0013,.0043)+vec2(.0021*air,.18),4.4).r)-.29;
}
vec3 valley() {
  // The valley was drawn from the original camera. Reconstruct that
  // camera's projective coordinates across the sloped triangles.
  // Interpolating its pixels directly stretches the shores along a quad.
  vec2 q=centre+(local.xy-vec2(0.,st.x))/(1.-local.z/focal(false));
  vec4 seen=ground(q,phase);
  if (kind==11. && seen.a<.8) {
    float ripples=${living(air => `noise(local.xz*vec2(.000081,.00052)+vec2(-.004,.006)*${air})`)};
    vec4 moved=ground(q+vec2(2.2,.5)*(ripples-.28),phase);
    if (moved.a<.8) seen=moved;
  }
  vec3 rgb=seen.rgb;
  if (kind==10. && q.y<600.) rgb+=(1.-seen.a)*skyBehind(gl_FragCoord.xy/film,phase);
  if (kind==12. && st.y>.5) {
    // Below the trees that the plate shows, the slope is dark and calm. The
    // plate would be stretched there into stripes.
    vec2 s=centre+local.xy/(1.-local.z/focal(false));
    float crowns=noise(s*vec2(.013,.009)), boughs=noise(s*vec2(.047,.061));
    vec3 shade=vec3(.011,.032,.043)+vec3(.016,.038,.037)*crowns*(.5+1.3*boughs);
    rgb=mix(rgb,shade,smoothstep(.5,.92,st.y));
    if (st.y>.92) return rgb;
  }
  // Two layers of mist drift over each other where the valley holds any, and
  // the lamps of the towns warm them a little.
  float mist=smoothstep(516.,556.,q.y)*(1.-smoothstep(700.,772.,q.y))*smoothstep(.1,.24,rgb.b);
  vec2 drift=mistAt(q,airs.x);
  if (airs.z>0.) drift=mix(drift,mistAt(q,airs.y),airs.z);
  float low=drift.x, high=drift.y;
  float towns=exp2(-sq((q.x-420.)/210.)-sq((q.y-652.)/52.));
  rgb*=1.+mist*(.42*low+.4*high);
  rgb+=mist*(.35+low+high)*towns*vec3(.03,.013,.002);
  // The long lens looks through more of the damp air above the valley.
  if (phase>0.) rgb+=mist*vec3(.004,.012,.018);
  return rgb;
}

${rockShader}
${packShader}

// Two independent projections of the ridge turf. Keep the UV derivatives
// continuous at tile folds and restrict the mip footprint to the turf.
vec3 sod(vec2 p) {
  vec2 uv=(vec2(742.,847.)+abs(fract(p)-.5)*vec2(482.,172.))/gate;
  vec2 scale=vec2(482.,172.)/gate;
  return textureGrad(ridge,vec2(uv.x,1.-uv.y),dFdx(p)*scale,dFdy(p)*scale).rgb;
}

// Project the shadows away from the lantern. The feet and the pack
// occlude the cool light above them even outside the warm pool.
float contactShadow(vec2 p) {
  float shade=1.-.73*win((p-vec2(182.,0.))/vec2(82.,49.));
  shade*=1.-.89*win((p-vec2(491.,11.))/vec2(93.,65.));
  shade*=1.-.81*win((p-lamp.xz)/vec2(104.,89.));
  shade*=1.-.82*win((p-vec2(-295.,10.))/vec2(23.,21.));
  shade*=1.-.82*win((p-vec2(54.,-4.))/vec2(23.,21.));
  shade*=1.-.82*win((p-vec2(-182.,-442.))/vec2(23.,21.));
  vec2 ray=p-vec2(-295.,10.);
  float distance=ray.x-.57*ray.y;
  float width=12.+.11*max(0.,distance);
  float occlusion=exp2(-sq((ray.y+.57*ray.x)/width));
  return shade*(1.-.67*occlusion*smoothstep(0.,26.,distance)*(1.-smoothstep(36.,172.,distance)));
}

vec3 meadow() {
  if (kind==18.) return rock();
  bool ember=kind==19.;
  if (kind>=17. && !ember) return pack();
  float lux=illuminance(local);
  float shadow=contactShadow(local.xz);
  if (kind==14.) {
    float rough=texture(basalt,st).r;
    vec2 terrain=local.xz+23.*vec2(sin(.017*local.z),sin(.023*local.x));
    vec3 a=sod(rotate(.58)*terrain/vec2(421.,244.));
    vec3 b=sod(rotate(-.87)*terrain/vec2(533.,165.));
    vec3 tufts=mix(a,b,smoothstep(.16,.56,rough));
    float detail=texture(basalt,st*2.6).g;
    vec3 soil=tufts*(.31+.55*rough+.6*detail);
    vec3 sky=vec3(.023,.039,.05)*(.7+detail);
#ifdef FILM_DETAIL
    if (filmDetail()>0.) {
      // The short turf hides the skylight from the soil. Pick out
      // ridges in the ground facing the lantern, at two scales.
      vec2 toward=normalize(lamp.xz-local.xz+vec2(.01,.0));
      float rise=rough-texture(basalt,st+.008*toward).r;
      rise+=detail-texture(basalt,st*2.6+.011*toward).g;
      soil*=vec3(.71,.79,.85)*clamp(1.+2.*rise*(.2+lux),.4,1.8);
      sky*=.64+.41*rough;
    }
#endif
    return (soil+sky+tungsten*lux*(3.2*soil.r+detail*.48))*shadow;
  }
  // The tips pick up the sky and the tawny seed heads transmit
  // lantern light. Keep the shadow at the roots, below the canopy.
  bool grain=kind==16. || ember;
  float tip=smoothstep(.02,.91,st.x);
  vec2 blade=vec2(771.+173.*st.y,891.-(grain?67.:43.)*st.x);
  float fibre=textureLod(ridge,vec2(blade.x,gate.y-blade.y)/gate,1.35).r;
  float shield=smoothstep(65.,154.,length(local.xz-lamp.xz));
  vec3 straw=mix(vec3(.052,.103,.094),vec3(.28,.203,.127),st.y*st.y);
  vec3 sky=grain ? vec3(.34,.28,.187) : straw;
  vec3 rim=tungsten*lux*shield*(grain?1.37:.88)*(.54+.75*st.y);
  // Too far from the lantern for its falloff, but dry enough to glow.
  if (ember) rim=vec3(.8,.42,.17)*st.y*st.y;
  vec3 leaf=(sky+rim)*(.57+1.63*fibre)*(.22+.82*tip)*mix(shadow,1.,tip*.39);
#ifdef FILM_DETAIL
  if (filmDetail()>0. && !ember) {
    // The folded surface of a blade catches blue skylight on one
    // edge and transmits the lamp along the tip. The orientation is
    // rooted in the tuft and does not crawl as the camera moves.
    float face=sin(6.3*st.y+facing.x+.3*facing.y+1.2*st.x);
    float pale=smoothstep(.38,.9,st.y);
    vec3 wax=mix(vec3(.041,.092,.113),vec3(.14,.116,.079),pale);
    float thin=tip*(.38+.62*face*face)*mix(shadow,1.,.33*tip);
    leaf*=.88+.29*face;
    leaf+=thin*(wax*(.48+.67*tip)+tungsten*sqrt(lux)*shield*(.2+.49*pale));
  }
#endif
  return leaf/(1.+.76*leaf.r);
}

// Derive the eye from the same projection as the moving wide camera.
// For the wide shot the lens axis intersects the z=0 plane at
// -clip.xy in gate units, and clip.w is its distance in focal lengths.
vec3 wideEye() {
  vec4 origin=expose(vec3(0.),false);
  return vec3(origin.xy*vec2(-836.,470.5),origin.w*focal(false));
}

// Integrate |N·V| across a sample when a curved silhouette passes through
// it. A point sample at the tangent gives one bright frame. PARTS is the
// number of samples side by side in one pixel.
float grazing(float cosine,float parts) {
  float span=max(.0001,fwidth(cosine)/parts);
  return min(1.,abs(cosine)+sq(max(0.,.5*span-abs(cosine)))/span);
}
`;

export const surfaceFragment = `${materials}
${opticalShader}

vec3 metal() {
  vec3 eye=phase>0. ? vec3(0.,0.,focal(true)) : wideEye();
  vec3 v=normalize(eye-world);
  vec3 n=normalize(facing);
  vec3 r=reflect(-v,n);
  float edge=1.-grazing(dot(v,n),1.);
  vec3 key=normalize(vec3(-.39,-.85,-.43));
  vec3 fill=normalize(lamp-local);
  if (phase==1. && !onLamp(local)) fill.xz=rotate(-1.46)*fill.xz;
  if (kind==4.) return lens(r,edge);
  return telescope(n,r,edge,key,fill);
}
void main() {
  vec3 rgb=kind<10. ? metal() : kind<13. ? valley() : meadow();
  color=vec4(rgb,1.);
}`;

// The firs and the dry stems among them. A shader that leaves pixels out has
// to run before the depth test, so the rest of the set must not share it.
// The closed parts of the firs come first and hide what is behind them. Their
// soft edges follow and blend. A pixel has too few samples to share them out:
// against the evening glow an edge would jump from one step to the next.
export const firFragment = `${materials}
uniform float fringe;
void main() {
  float cover=needles();
  if (fringe>.5 ? cover<.01 || cover>=.97 : cover<.97) discard;
  color=vec4(kind==13. ? needleLight() : meadow(),cover);
}`;

// The lantern has a shader to itself. It looks at every pixel four times,
// and within the shared shader that made each blade of grass pay for it.
export const lanternFragment = `${materials}
${engraving}
${lanternShader}
void main() { color=vec4(lanternLight(wideEye()),1.); }`;
