// Builder bronze grows out of the ribs. The only tool marks are the three
// signs. The same physical seat, hook and crooked lamp survive into the probe run.
import * as T from '/three/three.module.js';
import {bronze,nacre} from '/js/materials.mjs';
import {grow,oval,form,put,scatter,pose,skin,tau} from './film-forms.mjs';
import {crookedLamp} from './film-lamp.mjs';
import {lots} from './draft-kit.mjs';
import {crust} from './film-window-age.mjs';
import {chasing,centre,copperLine} from './film-window-chasing.mjs';

export const lampAt=[.765,-1.206,7.408];

function cutMetal(worn){
  const mat=bronze({scale:.34,silt:worn?.95:.115,wear:worn?.24:.73,
    metalness:worn?.43:.68,roughness:worn?1.1:.83,vertexColors:true,side:T.DoubleSide});
  const base=mat.onBeforeCompile;
  mat.customProgramCacheKey=()=>worn?'old chisel':'new chisel';
  mat.onBeforeCompile=shader=>{
    base(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      float cut=smoothstep(.26,.95,vColor.r);
      roughnessFactor=mix(roughnessFactor,.294,cut);
      diffuseColor.rgb=mix(diffuseColor.rgb,vColor.rgb*.91,cut);
      // The exposed flank of the V returns a broad patch of window light.
      metalnessFactor=mix(metalnessFactor,.43,cut);
      #include <lights_physical_fragment>
    `);
  };
  return mat;
}

function metalwork(root,worn) {
  const matrix=bronze({scale:.56,silt:worn?.92:.19,wear:.77,roughness:.93});
  const rim=bronze({scale:.25,silt:worn?.89:.12,wear:worn?.31:1.1,roughness:.72});
  const fleck=nacre({scale:.13,silt:worn?.93:.21});
  const [x0,y0,z0]=centre;
  const far=x=>z0+copperLine(x);
  const x=u=>x0+1.68*(u-.5);
  const back=skin(74,36,(u,v)=>{
    const a=tau*v,c=Math.cos(a),s=Math.sin(a);
    const y=.222*Math.sign(s)*Math.pow(Math.abs(s),.28);
    const width=.065*Math.sign(c)*Math.pow(Math.abs(c),.41);
    return [x(u),y0+.0049*(x(u)-x0)+y,far(x(u))-.076+width];
  });
  form(root,back,matrix).name='Back of the sill';
  for(const side of [-1,1]){
    const upper=side===1;
    const ledge=Array.from({length:23},(_,i)=>{
      const x=x0+1.68*(i/22-.5);
      const y=y0+side*.224+.0037*Math.cos(4*(x-x0))+.0049*(x-x0);
      return [x,y,far(x)-.021];
    });
    grow(root,matrix,ledge,.037,{steps:90}).name=upper?'Hand rest':'Haunch';
    for(let i=0;i<3;i++){
      const line=ledge.map(([x,y,z],j)=>[x,y+side*(.013*i+.0065*Math.cos(j*.87+3.14*i)),z+.032-.002*i]);
      grow(root,rim,line,.0037+.0014*i,{steps:81,sides:8}).name='Laminated edge';
    }
    const start=x0+side*.84;
    const finish=side*1.79;
    const node=[finish,y0+.09,6.95];
    grow(root,matrix,[[start,y0-.213,far(start)-.033],[start+.022*side,y0-.09,far(start)],
      [start+.019*side,y0+.09,far(start)],[start,y0+.213,far(start)-.033]],.04).name='Closure';
    for(const arm of [-1,1]){
      const t=arm*.218;
      const middle=start+.5*(finish-start);
      const support=[[start,y0+t,far(start)-.041],[middle,y0+t*.87,far(middle)-.035],
        [finish-side*.104,y0+t*.73+.06,7.03],node,[finish-.016*side,y0+.52*arm,6.94]];
      grow(root,matrix,support,u=>.034+.048*Math.pow(Math.sin(Math.PI*u),8)).name='Root of the sill';
      const branch=support.map(([x,y,z],i)=>[x,y+.031*arm,z+.018+.06*Math.sin(i*.88)]);
      grow(root,rim,branch,.012).name='Growing edge';
    }
    oval(root,matrix,node,[.112,.164,.09]).name='Joint';
    const eye=[start+.066*side,y0,far(start)+.009];
    oval(root,rim,eye,[.078,.089,.042]).name='Shell setting';
    oval(root,fleck,[eye[0],eye[1],eye[2]+.027],[.047,.058,.025]).name='Pearl';
    for(let j=0;j<11;j++){
      const a=(j/11+.02)*tau;
      const spot=[eye[0]+.056*Math.sin(a),eye[1]+.071*Math.cos(a),eye[2]+.027];
      oval(root,rim,spot,[.008,.009,.009],12).name='Beading';
    }
  }
  // The top inside edge of the child's 66 mm loop rests on this curved spur.
  const crown=[[1.59,-1.278,7.003],[1.33,-1.082,7.121],[1.19,-.884,7.246],
    [.96,-.863,7.313],[.843,-.974,7.346],[.804,-.955,7.431],[.826,-.899,7.469]];
  grow(root,matrix,crown,t=>.014+.042*(1-t)**1.5,{steps:74}).name='The lamp seat';
  grow(root,rim,crown.slice(0,5).map(([x,y,z])=>[x,y-.025,z+.029]),.007).name='Bracket edge';
  for(let i=1;i<4;i++){
    const [x,y,z]=crown[i];
    grow(root,matrix,[[x,y,z],[x-.035,y-.11,z-.009],
      [x+.023,-1.24,7.124],[1.22,-1.402,7.054]],u=>.009+.021*(2*u-1)**4).name='Bracket ribs';
  }
  oval(root,rim,crown.at(-1),[.017,.018,.017],24).name='Rolled lip';
}

function silt(root) {
  const random=lots(70523),parts=[];
  for(let i=0;i<1107;i++){
    const x=centre[0]+1.78*(random()-.5),q=random(),r=.001+.006*random()**3;
    const y=centre[1]+(q<.55?.253:-.201)+.007*random()+.0049*(x-centre[0]);
    const z=centre[2]+copperLine(x)+(q<.55?-.024+.047*random():.015);
    parts.push(pose([x,y,z],[0,random()*tau,0],[r*1.6,r*.76,r]));
  }
  for(let i=0;i<182;i++){
    const a=random()*tau,r=.001+.004*random()**2;
    const shoulder=.093+.015*(random()-.5);
    const x=lampAt[0]+.048+Math.cos(a)*shoulder;
    parts.push(pose([x,lampAt[1]+.149-.245*(x-lampAt[0]-.048),lampAt[2]+.013+Math.sin(a)*shoulder],
      [0,a,0],[r*.79,r,r*1.3]));
  }
  const coat=new T.MeshStandardMaterial({color:0x8e8973,roughness:.94});
  scatter(root,new T.IcosahedronGeometry(1,0),coat,parts).name='Seven years of silt';
}

export function sill(parent,{fine,worn=false,lamp=false,lit=false}) {
  const story=put(parent,new T.Group());
  story.name=worn?'The last street':'The frame';
  metalwork(story,worn);
  const bronze=form(story,chasing(fine,worn),cutMetal(worn));
  bronze.name=worn?'Weathered grooves':'Fresh cuts';
  if(lamp){
    const fixture=crookedLamp(story,lampAt,lit?2.9:0,worn);
    fixture.name='The crooked lamp';
    fixture.rotation.y=.29;
    if(!lit){
      // This is the original seed inside the lamp. Extinguish its aura too.
      for(const child of fixture.children){
        if(child.isSprite||child.isLight||child.material?.isShaderMaterial)child.visible=false;
        if(child.material?.emissive?.r>.9){
          child.material=new T.MeshStandardMaterial({color:0x35392d,roughness:.78});
          child.name='Extinguished pearl';
        }
      }
    }
  }
  if(worn){silt(story);crust(story);}
  return story;
}
