// The air of the builders' world, from the surface of the sea to the stars: blue where it scatters the light, gold where the light has come a long way.
// The colour of the sky changes slowly from one direction to the next, so for every picture it is computed once on a small sheet, fine at the horizon.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { pass } from './light-pass.mjs';
import { opticsSize } from './light-fineness.mjs';

/** In kilometres. */
export const radius = 6000;

export const airOf = /* glsl */`
  const float R=${radius.toFixed(1)}, thickR=8., thickM=1.3;
  const vec3 blue=vec3(.0052,.0143,.0331), ozone=vec3(.00065,.00188,.000085);
  const float dust=.0014;
  // How much air lies between a height and space, in the direction with this cosine to the zenith (after Schüler).
  float chapman(float x,float h,float up){
    float c=sqrt(x+h);
    if(up>=0.) return c/(c*up+1.)*exp(-h);
    float low=sqrt(max(1.-up*up,0.))*(x+h);
    return 2.*sqrt(low)*exp(min(x-low,60.))-c/(1.-c*up)*exp(-h);
  }
  // What is left of the sun's light at a height in kilometres.
  vec3 sunLeftAt(float h,float up){
    float r=chapman(R/thickR,h/thickR,up)*thickR, m=chapman(R/thickM,h/thickM,up)*thickM;
    float dip=-sqrt(max(h*(2.*R+h),0.))/(R+h), seen=smoothstep(dip-.012,dip+.012,up);
    return exp(-min(blue*r+dust*1.1*m+ozone*r*1.6,vec3(60.)))*seen;
  }
  // The way to the sea for a ray from the height H. Written so that metres still count beside thousands of kilometres.
  float toSea(float h,float up){
    float b=up*(R+h), c=h*(2.*R+h), d=b*b-c;
    return up<0.&&d>0.?c/(-b+sqrt(d)):-1.;
  }
  float horizon(float h){return -sqrt(h*(2.*R+h))/(R+h);}`;

const sheet = steps => `
  in vec2 at;
  layout(location=0) out vec4 light;
  layout(location=1) out vec4 left_;
  uniform float high; uniform vec3 toSun, sunLight;
  ${airOf}
  void main(){
    float dip=asin(horizon(high)), v=at.y*2.-1., angle=dip+sign(v)*v*v*(v>0.?1.5708-dip:1.5708+dip), a=at.x*at.x*3.14159265;
    vec3 way=vec3(cos(angle)*cos(a),sin(angle),cos(angle)*sin(a)), sun=vec3(sqrt(1.-toSun.y*toSun.y),toSun.y,0.);
    float hit=toSea(high,way.y), b=way.y*(R+high), top=100.;
    // Only the way that lies in the air counts.
    float d=b*b-(high-top)*(2.*R+high+top), end=d>0.?-b+sqrt(d):0., begin=high>top&&d>0.?max(0.,-b-sqrt(d)):0.;
    if(hit>0.) end=hit;
    vec3 sum=vec3(0.), haze=vec3(0.), depth=vec3(0.);
    if(end>begin){
      float mid=clamp(-b,begin,end), before=begin;
      for(int i=0;i<${steps};i++){
        // Steps are short where the ray is deepest in the air.
        float x=(float(i)+1.)/${steps}., next, half_=.5;
        if(high<30.) next=begin+(end-begin)*x*x;
        else next=x<half_?begin+(mid-begin)*(1.-pow(1.-x*2.,2.)):mid+(end-mid)*pow(x*2.-1.,2.);
        float t=(before+next)*.5, step_=next-before, h=max(0.,sqrt((R+high)*(R+high)+t*t+2.*t*b)-R);
        if(h<30.) h=max(0.,(high*(2.*R+high)+t*t+2.*t*b)/(R+R+h));
        vec3 up=(vec3(0.,R+high,0.)+way*t)/(R+h);
        float r=exp(-h/thickR)*step_, m=exp(-h/thickM)*step_;
        vec3 part=blue*r+dust*1.1*m+ozone*exp(-pow((h-24.)/10.,2.))*step_;
        vec3 arrives=sunLeftAt(h,dot(up,sun)), here=exp(-depth-part*.5);
        float low=max(0.,.35+dot(up,sun));
        sum+=here*(arrives+vec3(.040,.085,.150)*low)*blue*r; haze+=here*(arrives+.02*low)*dust*m;
        depth+=part; before=next;
      }
    }
    float c=dot(way,sun);
    vec3 all=sum*.0597*(1.+c*c)+haze*.0796*(1.-.76*.76)/pow(1.+.76*.76-1.52*c,1.5)*1.3+sum*.03;
    light=vec4(all*sunLight*6.,1.); left_=vec4(exp(-depth),1.);
  }`;

/** Reads the sheet for a direction in the world. */
export const skyOf = /* glsl */`
  uniform sampler2D airLight, airLeft; uniform float high; uniform vec3 toSun, sunLight;
  vec2 onSheet(vec3 way){
    float dip=asin(horizon(high)), angle=asin(clamp(way.y,-1.,1.)), v=angle-dip;
    v=sign(v)*sqrt(abs(v)/(v>0.?1.5708-dip:1.5708+dip));
    float a=acos(clamp(dot(normalize(way.xz+1e-6),normalize(toSun.xz)),-1.,1.));
    return vec2(sqrt(a/3.14159265),.5+.5*v);
  }
  vec3 airAt(vec3 way){return textureLod(airLight,onSheet(way),0.).rgb;}
  vec3 leftAt(vec3 way){return textureLod(airLeft,onSheet(way),0.).rgb;}`;

export function createAir(fineness = 2) {
  const target = new T.WebGLRenderTarget(...opticsSize(fineness > 1 ? [192, 384] : [112, 224], [640, 1280]), { type:T.HalfFloatType, depthBuffer:false, count:2 });
  const uniforms = { airLight:{ value:target.textures[0] }, airLeft:{ value:target.textures[1] }, high:{ value:.01 }, toSun:{ value:new T.Vector3(0, .1, -1) }, sunLight:{ value:new T.Color(1, .96, .88) } };
  const drawing = pass(sheet(opticsSize(40,120)), { high:0, toSun:null, sunLight:null });
  return {
    uniforms,
    /** HIGH in kilometres, TOSUN a direction in the world. */
    draw(renderer, high, toSun) {
      uniforms.high.value = high;
      uniforms.toSun.value.copy(toSun);
      const before = renderer.getRenderTarget();
      drawing.draw(renderer, target, { high, toSun, sunLight:uniforms.sunLight.value });
      renderer.setRenderTarget(before);
    },
    dispose() { target.dispose(); drawing.dispose(); },
  };
}
