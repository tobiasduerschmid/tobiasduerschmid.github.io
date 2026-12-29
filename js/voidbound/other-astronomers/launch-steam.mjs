// Steam: the fire of hydrogen leaves nothing but water. It rolls out over the sea as a ring, and stands as a column in the air behind the vessel.
// A ray through every point of a small sheet gathers it, once for what stands behind the vessel and once for what stands before it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { wholeScreen } from './cosmos-fog.mjs';
import { gas } from './launch-gas.mjs';
import { airOf, skyOf } from './launch-air.mjs';
import { heightAt, ignition, moments } from './launch-path.mjs';
import { canvas, pass, still } from './light-pass.mjs';
import { starLight } from './launch-sea.mjs';
import { opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';

const tallest = 12000, gone = 5500;

/** When the foot of the vessel passed a height: the column is older the lower one looks. Heights are counted by their logarithm. */
function passing(rows) {
  const data = new Float32Array(rows);
  const dt = opticsSize(.002, .0005);
  let t = moments.nose;
  for (let i = 0; i < rows; i++) {
    const high = 20*(Math.exp(i/(rows - 1)*Math.log(1 + tallest/20)) - 1);
    while (heightAt(t) - 45 < high && t < 13) t += dt;
    data[i] = t;
  }
  const map = new T.DataTexture(data, rows, 1, T.RedFormat, T.FloatType);
  map.needsUpdate = true;
  return map;
}

const march = rows => `
  precision highp sampler3D;
  in vec2 at; layout(location=0) out vec4 behind; layout(location=1) out vec4 before;
  uniform vec2 opening; uniform mat3 toWorld; uniform vec3 eye; uniform float seconds, vesselHigh, power, steps;
  uniform sampler3D gas; uniform sampler2D passed;
  ${airOf}
  ${skyOf}
  ${still}
  const float nose=${moments.nose.toFixed(4)}, lit=${ignition.toFixed(4)};
  float passedAt(float y){
    float x=log(1.+max(y,0.)/20.)/${Math.log(1 + tallest/20).toFixed(5)}*${(rows - 1).toFixed(1)}, i=min(floor(x),${rows - 1}.);
    return mix(texelFetch(passed,ivec2(int(i),0),0).r,texelFetch(passed,ivec2(min(int(i)+1,${rows - 1}),0),0).r,x-i);
  }
  float billow(vec3 q){ return textureLod(gas,q,0.).r*.62+textureLod(gas,q*2.7+.31,0.).r*.27+textureLod(gas,q*7.1+.77,0.).r*.13; }
  // How thick the steam is at a place, before it is torn by its own billows, and how old it is there.
  float body(vec3 p,out float age){
    float r=length(p.xz), e=max(seconds-lit,0.), sum; age=e+.15;
    float reach=7.+74.*(1.-exp(-e*.85)), girth=2.5+13.*(1.-exp(-e*1.1)), y=p.y-girth*.62;
    // The ring rolls outwards. Behind it a flat field of steam stays on the water.
    float ring=1.-length(vec2((r-reach)/(girth*1.25),y/girth)), field=(1.-smoothstep(reach-girth,reach+girth*.3,r))*(1.-smoothstep(.15,1.,p.y/(girth*(.75+.25*r/reach))));
    sum=max(ring*1.35,field*.85)*smoothstep(0.,.12,e);
    // The mist of the falling water, thin, from the first moment on.
    float b=seconds-nose, wide=10.+16.*b; sum=max(sum,.32*smoothstep(0.,.3,b)*(1.-smoothstep(1.2,2.4,b))*(1.-smoothstep(.25,1.,r/wide))*(1.-smoothstep(0.,1.,p.y/(3.+9.*b))));
    // The column begins some way below the engines: only there the fire has cooled to steam.
    float gone=seconds-passedAt(p.y+7.);
    if(gone>0. && e>0.){
      float below=vesselHigh-45.-p.y;
      float w=4.9+min(below*.142,12.)+9.*(1.-exp(-gone*1.3))+.8*gone;
      float c=1.-r/w;
      float column=(.16+c*1.25)*smoothstep(0.,.09,e)*smoothstep(8.,52.,below)*smoothstep(0.,.3,c);
      age=mix(age,gone+.2,smoothstep(-.08,.08,column-sum));
      sum=max(sum,column);
    }
    return sum;
  }
  float thick(vec3 p){
    float age, d=body(p,age); if(d<=0.) return 0.;
    float large=1.+age*.8;
    vec3 q=p*vec3(1.,.9,1.)/(46.*sqrt(large));
    q.y-=.10*age;
    q.xz-=normalize(p.xz+1e-4)*.16*age;
    // The pressure wave stays on the ocean. Near the nozzle, follow
    // the cooling front instead. World-space noise here would skip
    // entire vortices between frames as orbital time accelerates.
    float trail=smoothstep(9.,37.,p.y);
    float elapsed=max(0.,seconds-lit);
    vec3 exhaust=vec3(q.x,(p.y-vesselHigh+45.)*.012+elapsed*.34,q.z);
    exhaust.xz+=.019*vec2(sin(elapsed*11.),cos(elapsed*8.));
    float n=0.;
    if(trail<1.) n=billow(q)*.6+billow(q*2.3+.4)*.4;
    if(trail>0.) n=mix(n,billow(exhaust)*.68+billow(exhaust*2.3+.4)*.32,trail);
    ${engrave(`
      // Smaller curls peel from the turbulent edge and dissipate first.
      vec3 shift=vec3(.68,-.16*age,.33)+.06*n;
      float eddies=0.;
      if(trail<1.) eddies=textureLod(gas,q*14.7+shift,0.).r;
      if(trail>0.) eddies=mix(eddies,textureLod(gas,exhaust*14.7+shift,0.).r,trail);
      n+=(eddies-.5)*.095*exp(-.45*age)*mix(1.,.34,trail);
    `)}
    return clamp((d*1.25+n*1.5-1.13)*2.4,0.,1.)*mix(.30,.13,clamp(age*.4,0.,1.));
  }
  void main(){
    vec3 way=normalize(toWorld*vec3((at*2.-1.)*opening,-1.)); behind=before=vec4(0.,0.,0.,1.);
    // Between the sea and the foot of the vessel, no farther from the axis than the ring has come.
    float e=max(seconds-lit,0.), wide=max(24.,30.+110.*(1.-exp(-e*.85))), a=max(dot(way.xz,way.xz),1e-5), b=dot(eye.xz,way.xz), c=dot(eye.xz,eye.xz)-wide*wide, d=b*b-a*c; if(d<=0.) return;
    float from=max((-b-sqrt(d))/a,0.), to=(-b+sqrt(d))/a, top=max(vesselHigh-45.-7.,30.); 
    if(abs(way.y)>1e-4){ float x=(0.-eye.y)/way.y, y=(top-eye.y)/way.y; from=max(from,min(x,y)); to=min(to,max(x,y)); }
    if(to<=from) return;
    float axis_=clamp(-b/a,from,to), jitter=still(gl_FragCoord.xy), cosine=dot(way,toSun);
    vec3 sun=sunLight*${starLight.toFixed(1)}*sunLeftAt(max(vesselHigh*.0004,.02),toSun.y), above=airAt(vec3(0.,1.,0.)), side=airAt(normalize(vec3(toSun.x,.2,toSun.z)))*.35;
    float phase=.075*(1.-.36)/pow(1.36-1.2*cosine,1.5)+.10;
    vec3 sum=vec3(0.); float left_=1., firstLeft=1.; vec3 first=vec3(0.); bool split=false;
    for(int i=0;i<${opticsSize(40,80)};i++){
      if(float(i)>=steps) break;
      // The column is thin and the ring is wide: the steps are shortest where the ray passes the axis.
      float x=(float(i)+jitter)/steps*2.-1., half_=x<0.?axis_-from:to-axis_, t=axis_+half_*x*(.16+.84*x*x), step_=half_*(.16+2.52*x*x)*2./steps; vec3 p=eye+way*t;
      if(!split&&t>axis_){ first=sum; firstLeft=left_; split=true; sum=vec3(0.); left_=1.; }
      if(left_*firstLeft<.01) continue;
      float k=thick(p); if(k<.002) continue;
      float shade=thick(p+toSun*4.)*6.; if(steps>20.) shade+=thick(p+toSun*14.+vec3(0.,2.,0.))*15.; else shade*=2.;
      ${engrave(`
        shade=.76*shade+thick(p+toSun*1.2)*2.+thick(p+toSun*8.8)*3.1;
      `)}
      float part=1.-exp(-k*step_), low=clamp(p.y/16.,0.,1.);
      // Light goes into a cloud, is thrown about in it and comes out again: the shade is never black.
      vec3 light=sun*(phase*exp(-shade*.98)+.14*exp(-shade*.26))+above*mix(.35,.70,low)+side;
      float below=max(vesselHigh-45.-p.y,0.); light+=vec3(.22,.59,1.)*power*2.45*exp(-length(p.xz)*.136)*exp(-below*.028);
      sum+=left_*part*light; left_*=1.-part;
    }
    if(!split){ first=sum; firstLeft=left_; sum=vec3(0.); left_=1.; }
    before=vec4(first,firstLeft); behind=vec4(sum,left_);
  }`;

export async function createSteam({ uniforms:world }) {
  const target = canvas({ count:2 }), finenesses = [[256, 144, 14], [400, 225, 20], [640, 360, 30]];
  const rows = opticsSize(256,1024);
  const inputs = { gas:await gas(), passed:passing(rows), opening:new T.Vector2(), toWorld:new T.Matrix3(), eye:null, seconds:0, vesselHigh:0, power:0, steps:34, airLight:null, airLeft:null, high:0, toSun:null, sunLight:null };
  // From high above the column is only a thread under the vessel.
  const faint = { value:0 }, drawing = pass(march(rows), inputs), sheet = (map, options) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      glslVersion:T.GLSL3, uniforms:{ map:{ value:map }, faint }, vertexShader:wholeScreen, depthTest:false, depthWrite:false,
      blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.SrcAlphaFactor, ...options,
      // Four soft readings beside each other take away the grain of the steps.
      fragmentShader:`in vec2 at; out vec4 color; uniform sampler2D map; uniform float faint;
        void main(){ vec2 o=1.1/vec2(textureSize(map,0)); color=(texture(map,at+o*vec2(.5,1.))+texture(map,at+o*vec2(-1.,.5))+texture(map,at+o*vec2(-.5,-1.))+texture(map,at+o*vec2(1.,-.5))+texture(map,at))*.2; color=mix(color,vec4(0.,0.,0.,1.),faint); }`,
    }));
    mesh.frustumCulled = false;
    return mesh;
  };
  const behind = sheet(target.textures[0], { transparent:false }), before = sheet(target.textures[1], { transparent:true });
  behind.renderOrder = -2.5;
  before.renderOrder = 9;
  const root = new T.Group();
  root.add(behind, before);
  return {
    root,
    /** After the camera has been placed. HIGH: middle of the vessel above the sea. */
    update(renderer, camera, { seconds, high, power, fineness }) {
      root.visible = seconds > moments.nose && high < gone;
      faint.value = T.MathUtils.smoothstep(high, 2500, gone);
      if (!root.visible) return;
      // The mist of the falling water is thin and needs less than the steam.
      const [width, height, many] = opticsSize(finenesses[fineness],[1920,1080,80]), steps = seconds < moments.foot ? Math.round(many*.6) : many;
      target.setSize(width, height);
      const lens = camera.projectionMatrix.elements, output = renderer.getRenderTarget();
      drawing.draw(renderer, target, {
        opening:inputs.opening.set(1/lens[0], 1/lens[5]), toWorld:inputs.toWorld.setFromMatrix4(camera.matrixWorld), eye:world.eye.value, seconds, vesselHigh:high, power, steps,
        airLight:world.airLight.value, airLeft:world.airLeft.value, high:world.high.value, toSun:world.toSun.value, sunLight:world.sunLight.value,
      });
      renderer.setRenderTarget(output);
    },
    dispose() { target.dispose(); drawing.dispose(); inputs.passed.dispose(); },
  };
}
