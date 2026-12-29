// Body, joints and individual wingbeat phases share an absolute film clock.
// Track where each swimmer began so a seek gives the same posture as a take.
import * as T from '/three/three.module.js';
import {vec} from './film-forms.mjs';
import {fade} from './film-architect-camera.mjs';
import {surface} from './film-pond.mjs';

export function arranged(root) {
  const groups=[];
  root.traverse(obj=>{
    const beats=obj.geometry?.getAttribute('swimOf');
    if(!beats||!obj.isInstancedMesh)return;
    const origin=[],rest=beats.array.slice();
    for(let i=0;i<obj.count;i++){
      const home=new T.Matrix4(),pos=vec(),rot=new T.Quaternion(),scale=vec();
      obj.getMatrixAt(i,home);
      home.decompose(pos,rot,scale);
      origin.push({pos,rot,scale,phase:rest[i*4],radius:Math.hypot(pos.x,pos.z)});
    }
    groups.push({obj,beats,rest,origin});
  });
  const m=new T.Matrix4(),at=vec(),q=new T.Quaternion(),dims=vec();
  return (t,rate,pose)=>{
    for(const {obj,beats,rest,origin} of groups){
      for(let i=0;i<origin.length;i++){
        const row=origin[i];
        at.copy(row.pos); q.copy(row.rot); dims.copy(row.scale);
        const j=4*i;
        beats.array[j]=rest[j]+t*rate;
        beats.array[j+1]=rest[j+1];
        beats.array[j+2]=rest[j+2];
        beats.array[j+3]=rest[j+3];
        pose(row,at,q,dims,beats.array,j);
        obj.setMatrixAt(i,m.compose(at,q,dims));
      }
      beats.needsUpdate=true;
      obj.instanceMatrix.needsUpdate=true;
    }
  };
}
const turn=new T.Quaternion(),up=vec(0,1,0),side=vec(1,0,0),zAxis=vec(0,0,1);
export function answerTo(root){
  const atRest=arranged(root);
  return (t,subject,when)=>{
    atRest(t,.29,({pos,phase},at,q,dims,motion,j)=>{
      const angle=Math.atan2(subject.x-at.x,subject.z-at.z)-Math.atan2(-pos.x,-pos.z);
      const interest=fade(when+.097*phase,when+1.41+.116*phase,t);
      const correction=Math.atan2(Math.sin(angle),Math.cos(angle));
      q.premultiply(turn.setFromAxisAngle(up,.78*interest*correction));
      q.multiply(turn.setFromAxisAngle(side,interest*.31));
      at.y+=.028*Math.sin(.59*t+phase);
      motion[j+2]+=.16*interest*Math.sin(phase);
      motion[j+3]+=.28*interest;
    });
  };
}
export function swimAway(root){
  const front=arranged(root);
  return t=>{
    front(t-240,.49,({pos,phase,radius},at,q,dims,motion,j)=>{
      const ahead=phase+pos.x*.7;
      const start=241.17+.78*(radius-9)+1.26*Math.cos(ahead);
      const transit=fade(start,start+3.89+.24*radius,t);
      const depart=fade(start-.87,start+2.71,t);
      const arc=.89*Math.sin(phase+pos.z);
      at.x*=(1-.57*transit);
      at.z*=(1-.55*transit);
      at.x+=arc*transit;
      at.y+=.087*Math.sin(ahead+t*.91)+.29*Math.sin(transit*Math.PI)
        -transit*(pos.y-surface+2.41);
      q.multiply(turn.setFromAxisAngle(side,.084*Math.sin(.67*t+phase)-.081*depart));
      q.multiply(turn.setFromAxisAngle(zAxis,.064*Math.sin(.98*t+ahead)+.093*depart));
      dims.multiplyScalar(1-fade(surface-.31,surface-1.29,at.y));
      motion[j+1]*=.63+1.01*depart;
      motion[j+2]+=.104*Math.cos(phase+.38*t);
      motion[j+3]-=.16*depart;
    });
  };
}
