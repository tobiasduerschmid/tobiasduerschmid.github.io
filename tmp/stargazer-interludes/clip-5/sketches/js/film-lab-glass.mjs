// Each glass recess houses one model in the same cell dimensions as the
// bronze honeycomb. Their different depths are visible on the opening dolly.
import * as T from '/three/three.module.js';
import { lots } from './draft-kit.mjs';
import { pose, scatter, put, tau } from './film-forms.mjs';
import { fade } from './film-architect-camera.mjs';

const hues=[[.48,.81,1.6],[1.4,.61,.17],[.24,.55,1.7],[.71,.47,1.31],[.31,.76,1.1]];

function catalogue(count) {
  const rnd=lots(725), positions=[], radius=[], shine=[];
  for(let i=0;i<count;i++) {
    const r=.91*rnd()**1.34;
    const a=(i%2)*Math.PI+2.65*Math.log(.078+r)+2.17*(rnd()-.5);
    positions.push(r*Math.cos(a),r*Math.sin(a),(.14-.091*r)*(rnd()-.5));
    const hot=rnd()**5;
    radius.push(.0017+.007*hot+.016*(i<3));
    shine.push(.09+1.29*hot+1.38*(i<3));
  }
  const g=new T.InstancedBufferGeometry();
  const attr=(key,values,width)=>g.setAttribute(key,new T.Float32BufferAttribute(values,width));
  attr('position',positions,3);
  attr('diameter',radius,1);
  attr('flux',shine,1);
  return g;
}

export function specimens(scene,capture) {
  const rnd=lots(711),g=catalogue(capture?1064:616);
  const origin=[],phase=[],tint=[],lenses=[];
  const chamber=put(scene,new T.Group());
  chamber.name='Models in the glass';
  const pitch=8.75*tau/27*Math.sqrt(3)*.5;
  for(let layer=0;layer<7;layer++)for(let i=0;i<27;i++){
    const azimuth=(i+.5*(layer%2))*tau/27, y=.5+pitch*layer;
    if(rnd()<.34&&layer>0)continue;
    const pos=[8.53*Math.sin(azimuth),y,8.53*Math.cos(azimuth)];
    origin.push(...pos);
    phase.push(azimuth,rnd()*tau,.32+.5*rnd(),.16+.85*rnd());
    tint.push(...hues[Math.floor(rnd()*hues.length)]);
    lenses.push(pose(pos,[0,azimuth,0],[.97,.97,.283]));
  }
  const touch=new T.MeshPhysicalMaterial({color:0x7b9bdf,transparent:true,opacity:.145,depthWrite:false,
    roughness:.11,metalness:.48,clearcoat:.86,clearcoatRoughness:.2});
  const cover=scatter(chamber,new T.SphereGeometry(1,24,12),touch,lenses);
  cover.name='Blown glass';
  cover.renderOrder=11;
  for(const [k,array,n] of [['origin',origin,3],['phase',phase,4],['tint',tint,3]]){
    g.setAttribute(k,new T.InstancedBufferAttribute(new Float32Array(array),n));
  }
  g.instanceCount=origin.length/3;
  const uniforms={height:{value:1080},time:{value:0},off:{value:-1}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute vec3 origin,tint;
      attribute vec4 phase;
      attribute float diameter,flux;
      varying vec3 power;
      uniform float height,time,off;
      void main(){
        float a=phase.y+.073*time*phase.z;
        vec2 p=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
        float radius=length(position.xy);
        float twist=sin(phase.x*5.+phase.y)*radius;
        p=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*p;
        p.y*=phase.z;
        float z=position.z+.19*p.y;
        float tilt=phase.y*5.9;
        p=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*p;
        vec3 world=origin+vec3(p.x*cos(phase.x)+z*sin(phase.x),p.y,-p.x*sin(phase.x)+z*cos(phase.x));
        vec4 eye=viewMatrix*vec4(world,1.);
        float r=diameter*height*projectionMatrix[1][1]/max(.1,-eye.z);
        gl_PointSize=clamp(r*6.,2.2,44.);
        float fade=1.-smoothstep(phase.w,phase.w+.14,off);
        power=tint*flux*fade*(.48+.69*phase.z)*min(1.,4.*r/gl_PointSize);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec3 power;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        gl_FragColor=vec4(power*(exp(-17.*r)+.14*exp(-4.*r)),1.);
      }`
  });
  const stars=put(chamber,new T.Points(g,material));
  stars.name='Working models';
  stars.userData.onStage=async object=>{
    const {workingModels}=await import('./film-architect-native.mjs');
    return workingModels(object);
  };
  stars.frustumCulled=false;
  stars.renderOrder=8;
  const viewport=new T.Vector4();
  stars.onBeforeRender=renderer=>{uniforms.height.value=renderer.getCurrentViewport(viewport).w;};
  const glow=[];
  for(const [where,tint] of [[[1.5,4.16,-7.26],0x739aff],[[-4.71,4.4,-5.94],0xfaaa58],[[5.89,2.07,-4.88],0x958bf9]]) {
    const lamp=put(chamber,new T.PointLight(tint,7,6.5),where);
    lamp.userData.noHaze=true;
    glow.push(lamp);
  }
  return (time,real)=>{
    chamber.visible=time<real+1.53;
    uniforms.time.value=time;
    uniforms.off.value=time-real+.08;
    for(const [i,lamp] of glow.entries())lamp.intensity=9.5*(1.-fade(real+.17*i,real+.44+.17*i,time));
  };
}
