// RigLogic's wrinkle maps drive the contraction of each side independently.
// Profiles are in the metric bind surface, so their crests move with the
// actual skin, including small head turns and changes in jaw opening.
import * as T from '/three/three.module.js';

const expressionDepth={sophia:.68,mara:.78,malik:.86,captain:1.053};

export function foldControls(key){
  const left=new T.Vector4(0,0,0,0),right=left.clone();
  const scale=expressionDepth[key];
  function side(pose,id,out){
    // A compressed response keeps small speech contractions visible
    // without increasing the maximum depth of a deliberately held crease.
    const amount=region=>{
      const gain=T.MathUtils.clamp(pose[region+id]??0,0,1);
      return gain*(1.75-.75*gain);
    };
    out.set(amount('folds'),amount('furrow'),amount('forehead'),
      Math.max(amount('crow'),.22*(pose.blink??0))).multiplyScalar(scale);
  }
  return {fields:{creaseL:left,creaseR:right},express(pose){
    side(pose,'L',left);
    side(pose,'R',right);
  }};
}

export const expressionFolds=`
  uniform vec4 creaseL,creaseR;
  // A hollow has a broad, shallow shoulder to either side. Integrate over
  // the pixel footprint so a sub-pixel fold cannot flicker during a pan.
  float hollow(float offset,float width,float footprint){
    float span2=width*width+.31*footprint*footprint;
    float d=offset*offset/span2;
    return width*inversesqrt(span2)*(1.16*exp(-d)-.28*exp(-d*.18));
  }
  float glabella(float x,float y,float w){
    float stem=x-3.5-.0054*(y-8.)*(y-8.);
    float compression=smoothstep(1.,12.,y)*(1.-smoothstep(18.,33.,y));
    return compression*(hollow(stem,.87,w)+.37*hollow(stem-5.4,.84,w));
  }
  float frontalis(float x,float y,float w){
    float arch=y+.0021*x*x+.75*sin(.18*x)+.27*sin(.31*x);
    float outer=1.-smoothstep(22.,45.,abs(x));
    return outer*(.72*hollow(arch-32.3,.68,w)
      +.83*hollow(arch-39.1-.8*sin(.145*x),.81,w)
      +.41*hollow(arch-46.8-.022*x,.67,w));
  }
  float orbitFolds(float x,float y,float w){
    float flank=x-13.;
    float corner=smoothstep(-1.9,3.4,flank)*(1.-smoothstep(9.,17.,flank));
    float fan=.76*hollow(y+1.6+.05*flank,.72,w)
      +.92*hollow(y+3.3+.44*flank,.73,w)
      +.49*hollow(y+2.8-.39*flank,.51,w);
    float lid=smoothstep(-13.,-5.,x)*(1.-smoothstep(8.,16.,x));
    return corner*fan+.56*lid*hollow(y+8.8-.009*x*x,.81,w);
  }
  float nasolabial(float x,float w){
    float u=clamp((nose.y-local.y)/max(.01,nose.y-bite.y),-.12,1.42);
    float cheek=smoothstep(-.06,.26,u)*(1.-smoothstep(.84,1.32,u));
    float wing=x-13.4-u*(19.4-6.3*u);
    return cheek*(hollow(wing,1.29,w)+.29*hollow(wing-2.7,.75,w));
  }
  float skinCompression(float footprint,float grainBias){
    float depth=local.z-orbit.z;
    if(depth<-.034||footprint>2.45)return 0.;
    vec3 offset=local-vec3(jaw.x,orbit.y,orbit.z);
    float scale=30./max(.02,abs(orbit.x-jaw.x));
    vec2 p=offset.xy*scale;
    vec4 weights=mix(creaseR,creaseL,smoothstep(-4.,4.,p.x));
    if(dot(weights,weights)<.0000001)return 0.;
    float wobble=.38*grainBias+.36*sin(.17*p.x+.21*p.y);
    float x=abs(p.x)+wobble;
    float y=p.y+wobble;
    float shape=weights.x*nasolabial(x,footprint)
      +weights.y*glabella(x,y,footprint)
      +weights.z*frontalis(p.x,y,footprint)
      +weights.w*orbitFolds(x-30.,y,footprint);
    float visible=smoothstep(-.034,-.004,depth)*(1.-smoothstep(1.34,2.45,footprint));
    return visible*shape;
  }
`;
