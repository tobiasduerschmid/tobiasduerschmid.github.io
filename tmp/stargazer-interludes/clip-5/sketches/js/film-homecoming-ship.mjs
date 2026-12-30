import * as T from '/three/three.module.js';
import {shipGrain,finishCabin} from './film-ship-finish.mjs';
import {turning} from './film-opal.mjs';
import {model} from '/js/assets.mjs';
import {look} from './draft-kit.mjs';
import {stage} from './film-light.mjs';
import {put,vec} from './film-forms.mjs';
import {risingShell} from './near-shell.mjs';
import {vessel} from './film-homecoming-model.mjs';
import {hull} from './film-homecoming-hull.mjs';

// Final mark on the sill, shared with the performance in 75.
const lampBase=vec(-.300,-.628,.185);
const lampCore=lampBase.clone().add(vec(0,.244,0));
const sun=vec(.733,.124,-.669).normalize();
const stellarDistance=407000;
const heavens=new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(3.275)).elements;

// The long upper window in the starboard pressure hull. Locate the port
// by following one of its actual glass triangles for 58.2% of its length.
function locationOnSkin(){
  const start=vec(1048.50,55.65,69.82);
  const along=vec(1162.23,59.35,63.45).sub(start);
  const depth=vec(0,-1.2,.54);
  const anchor=start.addScaledVector(along,.582).addScaledVector(depth,.50);
  const right=along.normalize(),normal=depth.cross(right).normalize();
  const up=normal.clone().cross(right);
  const frame=new T.Matrix4().makeBasis(right.negate(),up,normal.clone().negate());
  return {anchor,normal,frame};
}

function ledge(material,origin){
  // From outside, shade the actual painted shelf before the two glass
  // surfaces are blended. The flat foot is 65 mm wide from axis to bevel.
  const surface=material.clone();
  const base=vec(...origin).add(lampBase);
  surface.onBeforeCompile=shader=>{
    const varying='varying vec3 fromBattery;\n';
    shader.uniforms.batteryFoot={value:base};
    shader.vertexShader=varying+'uniform vec3 batteryFoot;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nfromBattery=position-batteryFoot;');
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float footRadius=length(fromBattery.xz);
      float penumbra=max(.001,fwidth(footRadius));
      float contact=1.-smoothstep(.065-penumbra,.077+penumbra,footRadius);
      float occlusion=1.-smoothstep(.064-penumbra,.144+penumbra,footRadius);
      outgoingLight*=1.-(.69*contact+.155*occlusion)*smoothstep(-.007,-.002,fromBattery.y);
      #include <opaque_fragment>`);
  };
  return surface;
}

async function lastRoom(scene,port){
  const [room,texture]=await Promise.all([model('film-lounge'),shipGrain()]);
  const skin=new T.Group();
  skin.name='Lounge in the pressure hull';
  skin.position.copy(port.anchor);
  skin.setRotationFromMatrix(port.frame);
  scene.add(skin);
  const {groups,finishes,origins}=room.about;
  const materials=new Map();
  function coat(key){
    if(!materials.has(key)){
      const {color,rough,metal,light,alpha}=finishes[key];
      const transparent=alpha<1;
      const surface=new T.MeshStandardMaterial({name:key,userData:{shipFitting:true},color,roughness:rough,metalness:metal,
        transparent,opacity:alpha,depthWrite:!transparent,side:T.DoubleSide});
      if(light&&key!=='Window glow'){
        surface.emissive.copy(surface.color);
        surface.emissiveIntensity=light;
      }
      materials.set(key,surface);
    }
    return materials.get(key);
  }
  for(const key of ['05 • Window','03 • Portable lamp']){
    const position=vec(...origins[key]).negate();
    if(key.includes('lamp'))position.add(lampBase);
    for(const [name,finish] of Object.entries(groups[key])){
      const surface=name==='Lamp shelf'?ledge(coat(finish),origins[key]):turning(name,coat(finish));
      const part=put(skin,new T.Mesh(room[name],surface),position.toArray());
      part.name=name;
    }
  }
  finishCabin(skin,texture);
  const returns=new T.MeshStandardMaterial({color:0x633e27,roughness:.73,side:T.BackSide,
    emissive:0xffa645,emissiveIntensity:.68});
  put(skin,new T.Mesh(new T.BoxGeometry(2.4,1.28,2.1),returns),[0,0,1.157]);
  const glow=put(skin,new T.PointLight(0xffbe65,7.,4.),lampCore.toArray());
  glow.userData.noHaze=true;
  glow.userData.size=.119;
  return skin;
}

// The source is smaller than one output sample at the end of the move.
// Preserve its integrated light across samples, using a point-spread
// function attached to the real lamp. Diffraction spills over the sill.
function glint(room,renderer){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(lampCore.toArray(),3));
  const size={value:0};
  const film=new T.ShaderMaterial({
    uniforms:{wide:size},transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float wide;
      varying float energy;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=max(18.,wide*.092);
        energy=smoothstep(72.,450.,-p.z)*min(1.28,1650./max(1.,-p.z));
      }`,
    fragmentShader:`
      varying float energy;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float d=length(uv);
        float core=exp(-1510.*dot(uv,uv));
        float glow=1.04*exp(-22.*d)+.083*exp(-6.*d);
        vec3 luma=vec3(3.83,2.27,.67)*core+vec3(1.,.42,.073)*glow;
        gl_FragColor=vec4(luma*energy,1.-smoothstep(.28,.497,d));
      }`
  });
  const beam=new T.Points(geometry,film);
  beam.name='Light in the port';
  beam.renderOrder=177;
  room.add(beam);
  const resolution=new T.Vector2();
  return ()=>{size.value=renderer.getDrawingBufferSize(resolution).x;};
}

function course(camera,s,alt,port){
  if(alt){
    const start=port.anchor.clone().add(vec(19-.35*s,5,35+.46*s));
    look(camera,start.toArray(),port.anchor.toArray(),{fov:15,roll:.011});
  }else{
    const u=s/8.9;
    look(camera,[-46-46*u,98+18*u,1265+231*u],[611+42*u,26+4*u,9],
      {roll:-.082+.011*u,fov:39.25+.18*u});
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

export async function flight(tools,trajectory=course){
  const {scene,camera}=stage({near:.9,far:7100,density:0,
    grade:{shade:.72,reach:64.,exposure:1.16,lampHaze:0,haze:0,bloom:.86,
      warmth:.26,grain:.61,clarity:.78,vibrance:.31,vignette:.53}});
  const alt=new URLSearchParams(location.search).get('angle')==='B';
  const port=locationOnSkin();
  const [model,room]=await Promise.all([vessel('stargazer'),lastRoom(scene,port)]);
  const flicker=glint(room,tools.renderer);
  const ship=await hull(tools,model,sun,port);
  scene.add(ship.root);
  await tools.rest();
  const star=await risingShell(tools);
  scene.add(star.sheet);
  scene.add(new T.HemisphereLight(0x829cf2,0x373d62,.34));
  put(scene,new T.DirectionalLight(0xffc17b,1.46),sun.toArray());
  put(scene,new T.DirectionalLight(0x8aa9e2,1.57),[-.28,.86,.18]);
  const basis=[vec(),vec(),vec()];
  const middle=sun.clone().multiplyScalar(stellarDistance);
  const radius=stellarDistance*Math.sin(.18*Math.PI/180);
  return {scene,camera,port,dispose(){ship.dispose();star.dispose();},update({seconds,studio}){
    trajectory(camera,seconds,alt,port);
    if(studio)return;
    flicker();
    camera.matrixWorld.extractBasis(...basis);
    basis[2].negate();
    const eye=camera.position.clone().sub(middle).multiplyScalar(1/radius);
    star.paint(seconds+11,{eye:eye.toArray(),look:basis.map(axis=>axis.toArray()),
      focal:800*camera.projectionMatrix.elements[0],sky:heavens,closest:(eye.length()-1.2)*.7,
      calm:.91,hems:1.1,starGain:.64,grain:.96,corona:.232,halo:.225,glowing:.092,
      ribs:1.05,ember:.37,seams:.21,nights:.78,vignette:0,exposure:1});
  }};
}
