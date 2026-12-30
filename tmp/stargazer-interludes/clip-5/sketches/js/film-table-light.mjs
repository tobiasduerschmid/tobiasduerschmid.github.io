// Three constellations emerge from the recording, using the positions
// and temperatures of the lights on the backs of the three friends.
import * as T from '/three/three.module.js';
import {factions,lots} from './draft-kit.mjs';
import {fade,pulse} from './film-architect-camera.mjs';
import {form,put,vec} from './film-forms.mjs';
import {flowerLibrary} from './film-garden-bloom.mjs';

function badge(root,key,index){
  const {lights,color}=factions[key];
  const geo=new T.BufferGeometry();
  const random=lots(737+index);
  const offsets=[],profile=[];
  for(const [x,y,size,energy] of lights){
    offsets.push(x,-y,.066*(.5-random())-.125*(x*x+y*y));
    profile.push(size,energy,random());
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(offsets,3));
  geo.setAttribute('profile',new T.Float32BufferAttribute(profile,3));
  const paint=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{ink:{value:vec(...color)},speed:{value:0},gain:{value:0},screen:{value:720}},
    vertexShader:`
      attribute vec3 profile;
      uniform float speed,gain,screen;
      uniform vec3 ink;
      varying vec3 shade;
      void main(){
        float u=smoothstep(.0,.74,gain-profile.z*.26);
        float a=profile.z*227.+speed;
        float r=(1.-u)*(.75+.43*profile.z);
        vec3 p=position+r*vec3(cos(a),-1.16+.37*sin(a*3.),sin(a*2.37));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float size=screen*projectionMatrix[1][1]*(.00111+.00027*profile.x)*sqrt(profile.x)/-eye.z;
        gl_PointSize=max(1.2,size);
        float fade=min(1.,size*size);
        shade=ink*u*fade*profile.y*(1.55+.37*sin(a*2.3));
      }`,
    fragmentShader:`
      varying vec3 shade;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        gl_FragColor=vec4(shade*(exp(-10.*r)*2.17+.29*exp(-3.2*r)),1.);
      }`
  });
  const glow=put(root,new T.Points(geo,paint));
  const size=new T.Vector2();
  glow.name=key;
  glow.frustumCulled=false;
  glow.renderOrder=7;
  glow.onBeforeRender=r=>{paint.uniforms.screen.value=r.getRenderTarget()?.height??r.getDrawingBufferSize(size).y;};
  glow.position.set(...[[.544,1.475,.204],[.647,1.471,.182],[.589,1.387,.164]][index]);
  return (t,since)=>{
    const duty=fade(since+.23+index*.38,since+1.59+index*.38,t);
    glow.scale.setScalar(.0402);
    glow.rotation.y=.031*Math.sin(t*1.741+index)+.137;
    paint.uniforms.speed.value=t*.74;
    paint.uniforms.gain.value=duty;
    glow.visible=duty>0;
  };
}

async function petals(scene){
  const patch=put(scene,new T.Group(),[.59,1.114,.285]);
  patch.name='Probe • Seven years';
  const library=await flowerLibrary(),flowers=[];
  const random=lots(72);
  // True projection geometry, in front of the metal pickup. Its reflected
  // light also illuminates the table so that the crew share its colour.
  for(let i=0;i<12;i++){
    const phase=2.4*i,x=i?.053*Math.sqrt(i)*Math.sin(phase):0;
    const material=new T.MeshStandardMaterial({
      name:'Open flower • Ice',color:0x84bfff,vertexColors:true,emissive:0x113d5a,
      roughness:.49,transparent:true,opacity:.66,side:T.DoubleSide,depthWrite:false
    });
    const mesh=form(patch,library.shapes['First ripple '+i%3],material,
      [x,.18*x*x,.061*Math.cos(phase)+.015]);
    mesh.scale.setScalar(.082+.05*random()+(i?0:.061));
    mesh.rotation.y=TAU*random();
    mesh.renderOrder=3;
    flowers.push(mesh);
  }
  return (t,shown)=>{
    patch.visible=shown&&t<687.58;
    if(!patch.visible)return;
    const gain=1-fade(684.35,687.58,t);
    for(const [i,mesh] of flowers.entries()){
      mesh.rotation.z=.058*Math.sin(t*.52+i);
      mesh.rotation.x=.19+.058*Math.cos(t*.53+i);
      mesh.material.opacity=(.37+.08*Math.sin(i*1.28))*gain;
    }
  };
}
const TAU=Math.PI*2;

export async function tableLight(scene,light,opening){
  const flowers=opening?null:await petals(scene);
  const family=put(scene,new T.Group());
  family.name='The three friends';
  const signs=['architects','listeners','skeptics'].map((name,i)=>badge(family,name,i));
  const page=scene.getObjectByName('Archive light');
  const blue=new T.Color(0x96c5fd),violet=new T.Color(0xb992ff);
  const openSea=new T.Color(0x71c9ff),horizon=new T.Color(0xa3bbeb);
  const pearl=new T.Color(0xb9dfec);
  return ({time:t,picture,number,cues})=>{
    const since=cues.signs??580.07;
    const told=fade(since,since+2,t)*(1-fade(606.82,610.15,t));
    const seen=picture==='flowers';
    const awake=pulse(684.26,685.04,685.56,686.37,t);
    page.intensity=picture==='none'?.061:(seen?.33*(1-fade(684.52,687.07,t)):
      opening?.293+.054*Math.sin(t*.93):.117+told*.16);
    page.color.copy(blue).lerp(violet,told*.72);
    if(number===18){
      // Keep the last light on the sea in the reader's eyes. A single
      // broad swell passes through it before the image is put away.
      const held=1-fade(200.52,202.08,t);
      const crest=pulse(199.32,199.97,200.13,201.01,t);
      page.color.copy(horizon).lerp(openSea,held);
      page.intensity=.401+.247*held+.059*crest;
    }else if(number===67){
      // The same search beam leaves the pale garden and begins to move
      // toward the unlit window. Hold the last clause in the dimmer light.
      const garden=1-fade(640.68,643.41,t);
      page.color.lerp(pearl,.52*garden);
      page.intensity=.236+.149*garden;
    }
    light.page.copy(page.color).multiplyScalar(page.intensity*1.28+.035*awake);
    family.visible=told>0&&number===58;
    if(family.visible)for(const show of signs)show(t,since);
    flowers?.(t,seen);
  };
}
