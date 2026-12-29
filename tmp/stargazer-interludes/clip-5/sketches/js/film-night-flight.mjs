import * as T from '/three/three.module.js';
import {swell} from '/js/voidbound/film-swell.mjs';
import {lots} from './draft-kit.mjs';
import {glider} from './film-glider.mjs';
import {contacts,flightPath,trailAt} from './film-glide-path.mjs';

export const disturbance=`
  uniform vec3 leaveSea,returnSea;
  uniform vec4 tracer;
  float plume(float x){return exp(-x*x);}
  vec3 pulse(vec2 p,vec3 entry,float time){
    float age=time-entry.z;
    vec2 d=p-entry.xy;
    float t=max(0.,age);
    vec2 tail=d-vec2(.26*t,0.);
    float r=length(tail);
    float line=r-.71*t;
    float amplitude=smoothstep(-.23,.083,age)*exp(-t*1.044);
    float peak=plume(line/(.29+.134*t));
    float h=amplitude*peak;
    return vec3(.144*sin(line*17.)*h*tail/max(.02,r),h*(.59+.41*cos(14.*line))+
      .74*amplitude*plume(r/(.27+.43*t)));
  }
  vec3 incident(vec2 p,float time) {
    vec3 bath=pulse(p,leaveSea,time)+pulse(p,returnSea,time);
    vec2 d=p-tracer.xy;
    float across=d.y-(.25-.2125*tracer.z)*d.x+.0511*d.x*d.x;
    float tail=tracer.w*plume(across/(.091+.109*abs(d.x)))*plume(.98*min(0.,d.x))*plume(4.*max(0.,d.x));
    return bath+vec3(.0,tail*.043*sin(across*40.),tail);
  }`;

/** Include the ray disturbance in both the reflection normal and the shallow light. */
export function wake(shader){
  return disturbance+'\n'+shader.replace('vec3 n=normalize(along',`
    vec3 burst=incident(p+.045*a.xy+.031*c.xy,tideTime);
    slope+=burst.xy;
    vec3 n=normalize(along`).replace('vec3 water=deep+',`
    float disturbed=burst.z*(.27+3.7*max(0.,a.r+.37*c.b)+.63*step(.08,c.y));
    blue+=vec3(.04,.77,1.22)*disturbed;
    vec3 water=deep+`);
}

// The spray starts at the height of this particular passing swell. Particles
// shed by the long fin inherit the fish's velocity until they hit the water.
function spray(group,meta) {
  const random=lots(942);
  const absolute=swell({...meta,baked:false});
  const place=[],velocity=[],clock=[],luminosity=[];
  for(const [x,z,t] of contacts){
    const outbound=t<0;
    const count=outbound?518:792;
    for(let i=0;i<count;i++){
      const runoff=outbound && i%4===0;
      const born=t+random()*(runoff?1.73:.52)-.19;
      const pose=flightPath(born);
      const {position:[px,py,pz]}=pose;
      const side=random()<.5?-1:1;
      const radius=random()**2*.34;
      const xx=px+(random()-.5)*.34-(runoff?.39:.08);
      const zz=pz+(random()-.5)*.25+(runoff?.41*side:.0);
      const yy=runoff ? py+.024+.137*side : absolute.offsetAt(xx,zz,0,born)[1];
      place.push(xx,yy,zz);
      velocity.push(runoff?1.66+random()*.47:-.66+1.72*random(),runoff?random()*.39:.19+1.41*random()**1.72,side*(.05+radius+random()*.49));
      clock.push(born,.0024+.01134*(random()**3));
      luminosity.push((.37+random()**4*6.2)*(runoff?.71:1));
    }
  }
  const geometry=new T.BufferGeometry();
  for(const [key,a,n] of [['position',place,3],['velocity',velocity,3],['emergence',clock,2],['lumens',luminosity,1]]){
    geometry.setAttribute(key,new T.Float32BufferAttribute(a,n));
  }
  const elapsed={value:0},pixels={value:1080};
  const material=new T.ShaderMaterial({
    uniforms:{elapsed,pixels,gravity:{value:meta.gravity}},
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float elapsed,pixels,gravity;
      attribute vec2 emergence;
      attribute vec3 velocity;
      attribute float lumens;
      varying vec3 power;
      void main(){
        float t=elapsed-emergence.x;
        vec3 drop=position+t*velocity;
        drop.y-=.5*gravity*.52*.52*t*t;
        float visible=smoothstep(.0,.066,t)*(1.-smoothstep(1.06,1.49,t))*smoothstep(-.03,.07,drop.y);
        if(visible<=0.){gl_Position=vec4(2.,0.,0.,1.);gl_PointSize=0.;return;}
        vec4 v=modelViewMatrix*vec4(drop,1.);
        gl_Position=projectionMatrix*v;
        float size=emergence.y*pixels*projectionMatrix[1][1]/max(.07,-v.z);
        gl_PointSize=clamp(size*3.68,1.74,37.);
        power=lumens*visible*min(1.,size)*mix(vec3(.057,.69,1.48),vec3(1.45,1.26,1.),clamp(.91*drop.y,0.,1.));
      }`,
    fragmentShader:`varying vec3 power;
      void main(){
        vec2 u=2.*gl_PointCoord-1.;
        float r=dot(u,u);
        gl_FragColor=vec4(power*(exp(-29.*r)+.083*exp(-6.*r)),1.);
      }`
  });
  const drops=new T.Points(geometry,material);
  const view=new T.Vector4();
  drops.name='Light in the glider’s wake';
  drops.frustumCulled=false;
  drops.onBeforeRender=r=>{pixels.value=r.getCurrentViewport(view).w;};
  group.add(drops);
  return t=>{elapsed.value=t;};
}

export async function flyingFish(meta) {
  const group=new T.Group();
  group.name='A last flight over the channel';
  const swimmer=await glider(group,{night:true,bronze:.96});
  const splashes=spray(group,meta);
  group.add(new T.HemisphereLight(0x8faae9,0x2863b3,.38));
  const dusk=new T.DirectionalLight(0xff9f42,4.6);
  dusk.position.set(-3.7,1.34,-2.4);
  const rim=new T.DirectionalLight(0x71aeff,.47);
  rim.position.set(.71,.29,1.06);
  group.add(dusk,rim);
  const uniforms={leaveSea:{value:new T.Vector3(...contacts[0])},returnSea:{value:new T.Vector3(...contacts[1])},
    tracer:{value:new T.Vector4()}};
  return {group,uniforms,update(time){
    const pose=flightPath(time);
    swimmer.root.visible=pose.visible;
    swimmer.setPose(pose);
    splashes(time);
    uniforms.tracer.value.fromArray(trailAt(time));
  }};
}
