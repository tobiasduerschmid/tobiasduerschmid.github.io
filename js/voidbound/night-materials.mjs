import { packShader } from './ridge-pack.mjs';
import { nightCamera } from './discovery.mjs';
import { eyepiece } from './optical-instruments.mjs';
import { lantern, lanternShader } from './lantern.mjs';
import { opticalShader } from './optical-materials.mjs';
import { rockShader } from './ridge-ground.mjs';

export const lampLight = `
const vec3 lamp = vec3(${lantern.join(',')});
const vec3 tungsten = vec3(1.,.51,.132);
float flame() { return .965+.024*sin(5.7*story)+.011*sin(9.4*story+.6); }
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
  if (phase==2.) {
    float t=story;
    float yaw=mix(-1.24,-.21,t);
    float pitch=.24-.31*smoothstep(.25,.86,t);
    float roll=-.33+.58*t;
    p.xz=rotate(yaw)*p.xz; n.xz=rotate(yaw)*n.xz;
    p.yz=rotate(pitch)*p.yz; n.yz=rotate(pitch)*n.yz;
    p.xy=rotate(roll)*p.xy; n.xy=rotate(roll)*n.xy;
    p.xy+=vec2(1.3-2.1*t,-.99+.32*t);
    p.z-=18.4-4.7*sin(t*2.64);
    gl_Position=vec4(p.xy*vec2(1.86,-3.30),-p.z-6.,-p.z);
  } else {
    bool close=phase>0.;
    if (kind==15. || kind==16.) {
      float gust=sin(story*2.36+n.x)+.4*sin(story*4.25-n.y);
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
    gl_Position=expose(p,close);
  }
  world=p;
  facing=n;
}`;

export const surfaceFragment = `#version 300 es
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

float sq(float x) {return x*x;}
float highlight(float x,float sharpness) {return pow(max(0.,x),sharpness);}
float noise(vec2 p) {return texture(clouds,p).r;}
float win(vec2 x) {return exp2(-dot(x,x));}

vec3 atlas(vec2 p) { return texture(ridge,vec2(p.x,gate.y-p.y)/gate).rgb; }

vec3 valley() {
  if (kind==13.) {
    // Anchor needles to each branch, independent of camera travel.
    vec2 b=local.xy+local.z*vec2(.37,.24);
    vec2 pine=vec2(1552.,552.)+abs(fract(b/222.)-.5)*vec2(202.,235.);
    vec3 needles=atlas(pine);
    vec3 haze=vec3(.013,.045,.077)*smoothstep(580.,2130.,-local.z);
    return (.22+.64*st.y)*needles+haze*(.42+.58*st.x);
  }
  // The valley was photographed from the original camera. Reconstruct
  // that camera's projective coordinates across the sloped triangles.
  // Interpolating its pixels directly stretches the shores along a quad.
  vec2 q=centre+(local.xy-vec2(0.,st.x))/(1.-local.z/focal(false));
  if (kind==11.) {
    float ripples=noise(local.xz*vec2(.000081,.00052)+vec2(-.004,.006)*story);
    float water=smoothstep(0.,.18,st.y)*(1.-smoothstep(.75,1.,st.y));
    q+=vec2(3.1,.86)*(ripples-.28)*water*(1.-smoothstep(644.,815.,q.x));
  }
  vec3 rgb=atlas(q);
  if (kind==12. && st.y>1.) {
    // Fall into cool, irregular tree cover beneath the distant shore.
    float density=noise(local.xz*vec2(.00057,.0009));
    vec3 shade=vec3(.013,.036,.045)+vec3(.022,.047,.04)*density;
    return mix(rgb,shade,smoothstep(1.,1.23,st.y));
  }
  vec3 mean=textureLod(ridge,vec2(q.x,gate.y-q.y)/gate,1.7).rgb;
  rgb+=clamp(.62*(rgb-mean),-.023,.072);
  float fog=smoothstep(504.,604.,q.y)*(1.-smoothstep(668.,768.,q.y));
  float haze=noise(q*vec2(.00058,.0031)+vec2(-.0018*story,.14));
  float cloudsBelow=noise(q*vec2(.0011,.0049)+vec2(-.0036*story,.72));
  float bank=fog*(.55*haze+.45*cloudsBelow)*smoothstep(.033,.19,rgb.b);
  vec3 mist=mix(vec3(.097,.17,.26),vec3(.3,.19,.12),1.-smoothstep(52.,476.,q.x));
  // Light the fog near the towns from below and cool the unlit valleys.
  float warm=smoothstep(.02,.21,mean.r-mean.b*.73);
  return rgb+bank*mist+.064*warm*vec3(1.,.47,.12);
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
  if (kind>=17.) return pack();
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
    return (soil+sky+tungsten*lux*(3.2*soil.r+detail*.48))*shadow;
  }
  // The tips pick up the sky and the tawny seed heads transmit
  // lantern light. Keep the shadow at the roots, below the canopy.
  bool grain=kind==16.;
  float tip=smoothstep(.02,.91,st.x);
  vec2 blade=vec2(771.+173.*st.y,891.-(grain?67.:43.)*st.x);
  float fibre=textureLod(ridge,vec2(blade.x,gate.y-blade.y)/gate,1.35).r;
  float shield=smoothstep(65.,154.,length(local.xz-lamp.xz));
  vec3 straw=mix(vec3(.052,.103,.094),vec3(.28,.203,.127),st.y*st.y);
  vec3 sky=grain ? vec3(.34,.28,.187) : straw;
  vec3 rim=tungsten*lux*shield*(grain?1.37:.88)*(.54+.75*st.y);
  vec3 leaf=(sky+rim)*(.57+1.63*fibre)*(.22+.82*tip)*mix(shadow,1.,tip*.39);
  return leaf/(1.+.76*leaf.r);
}

${opticalShader}
${lanternShader}

vec3 metal() {
  bool space=phase==2.;
  // Derive the eye from the same projection as the moving wide camera.
  // For the wide shot the lens axis intersects the z=0 plane at
  // -clip.xy in gate units, and clip.w is its distance in focal lengths.
  vec4 origin=expose(vec3(0.),false);
  vec3 eye=vec3(origin.xy*vec2(-836.,470.5),origin.w*focal(false));
  if (phase>0.) eye=space ? vec3(0.) : vec3(0.,0.,focal(true));
  vec3 v=normalize(eye-world);
  vec3 n=normalize(facing);
  vec3 r=reflect(-v,n);
  // Integrate |N·V| across the pixel when a curved silhouette passes
  // through it. A point sample at the tangent gives one bright frame.
  float cosine=dot(v,n);
  float span=max(.0001,fwidth(cosine));
  float projected=abs(cosine)+sq(max(0.,.5*span-abs(cosine)))/span;
  float edge=max(0.,1.-projected);
  if (!space && onLamp(local)) return lanternFinish(n,v,r,edge);
  vec3 key=normalize(space ? vec3(-.76,-.48,-.47) : vec3(-.39,-.85,-.43));
  vec3 fill=normalize(space ? vec3(.6,-.51,.64) : lamp-local);
  if (phase==1. && !onLamp(local)) fill.xz=rotate(-1.46)*fill.xz;
  vec3 blue=vec3(.41,.685,1.);
  vec3 warm=vec3(1.,.57,.227);
  vec3 base=kind==0.?vec3(.12,.128,.143):kind==1.?vec3(.62,.7,.78)
    :kind==2.?vec3(.87,.55,.24):kind==3.?vec3(.68,.74,.84):vec3(.18,.3,.46);
  vec2 metalUV=space ? st : vec2(.19,.06)+st*vec2(.139,.266);
  float grain=texture(alloy,metalUV).g;
  float roughness=texture(basalt,st*vec2(.31,.59)).r;
  float finish=space ? .76+.31*grain+.17*roughness
    : .57+.64*grain+.25*roughness;
  if (kind==4.) return lens(r,edge);
  if (!space) return telescope(n,r,edge,key,fill,grain,roughness);
  if (kind==9.) return vec3(.53,.97,1.)*finish;
  vec3 light=base*vec3(.069,.073,.09);
  light+=base*warm*(.18+.55*max(0.,dot(n,key)));
  light+=base*blue*(.33*max(0.,dot(n,fill)));
  float k=dot(key,r), f=dot(fill,r);
  light+=warm*(.73*highlight(k,43.)+.19*highlight(k,7.));
  light+=blue*(.74*highlight(f,42.)+.15*highlight(f,6.));
  light+=pow(edge,3.)*(.16+.65*max(0.,dot(n,key)))*warm;
  light*=finish;
  if (kind==8.) return vec3(1.,.6,.18)*sq(.19+.85*grain+.73*roughness)*(.54+.48*abs(n.y));
  if (kind==7.) return panels(light,r,grain);
  if (kind==6.) return mirror(light,r);
  return light;
}
void main() {
  vec3 rgb=kind<10. ? metal() : kind<14. ? valley() : meadow();
  color=vec4(rgb,1.);
}`;
