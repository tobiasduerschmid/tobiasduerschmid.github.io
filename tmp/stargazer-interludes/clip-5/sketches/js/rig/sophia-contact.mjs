// A closing lid rides over the cornea. Measure its support on the actual
// rotated eye, in skull axes. Keep the aperture, gaze and lash roots tied
// to the performance. All distances inside the solver are millimetres.
import {ease} from '../crew/acting.mjs';

function cornea(indices,place){
  const vertices=[...new Set(indices)];
  const coordinates=new Float64Array(3*(Math.max(...vertices)-Math.min(...vertices)+1));
  const origin=Math.min(...vertices);
  const triangles=Uint16Array.from(indices,i=>3*(i-origin));
  function follow(){
    for(const i of vertices)place(i,coordinates,3*(i-origin));
  }
  function height(x,y){
    const p=coordinates;
    let front=-Infinity;
    for(let k=0;k<triangles.length;k+=3){
      const a=triangles[k],b=triangles[k+1],c=triangles[k+2];
      const ax=p[a],bx=p[b],cx=p[c];
      if((x<ax&&x<bx&&x<cx)||(x>ax&&x>bx&&x>cx))continue;
      const ay=p[a+1],by=p[b+1],cy=p[c+1];
      if((y<ay&&y<by&&y<cy)||(y>ay&&y>by&&y>cy))continue;
      const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if(area<1.e-7)continue;
      const u=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/area;
      const v=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/area;
      if(u<0||v<0||u+v>1)continue;
      front=Math.max(front,(1-u-v)*p[a+2]+u*p[b+2]+v*p[c+2]);
    }
    return front;
  }
  return {follow,height};
}

function eyelid(meta,buf,attributes,side){
  const {position,rest}=attributes;
  const ring=meta.rings[side];
  const socket=meta.eyes[side],patch=[];
  for(let i=0;i<meta.teeth[0];i++){
    const dx=rest.getX(i)-socket[0],dy=rest.getY(i)-socket[1],dz=rest.getZ(i)-socket[2];
    if(Math.abs(dx)<.023&&Math.abs(dy)<.017&&dz>0.)patch.push(i);
  }
  const p=position.array,sample=new Float64Array(3);
  const contact=new Float64Array(ring.length*4);
  let m;
  function place(i,out,k){
    const x=1000*(p[3*i]-m[12]),y=1000*(p[3*i+1]-m[13]),z=1000*(p[3*i+2]-m[14]);
    out[k]=m[0]*x+m[1]*y+m[2]*z-socket[0]*1000;
    out[k+1]=m[4]*x+m[5]*y+m[6]*z-socket[1]*1000;
    out[k+2]=m[8]*x+m[9]*y+m[10]*z-socket[2]*1000;
  }
  const globe=cornea(new Uint16Array(buf,...meta.components[side?3:4]),place);
  return (frame,pressure)=>{
    m=frame;
    globe.follow();
    let length=0;
    for(const i of ring){
      place(i,contact,length);
      const gap=globe.height(contact[length],contact[length+1])-contact[length+2];
      if(gap<=-.17)continue;
      contact[length+3]=Math.min(1.42,gap+.17);
      length+=4;
    }
    if(!length)return;
    // Carry both margins and the soft tissue next to them together.
    // A smooth fourth-power envelope avoids steps at the boundary
    // between the supporting vertices on successive triangles.
    for(const i of patch){
      place(i,sample,0);
      let support=0;
      for(let j=0;j<length;j+=4){
        const x=(sample[0]-contact[j])/5.6;
        const y=(sample[1]-contact[j+1])/5.9;
        const z=(sample[2]-contact[j+2])/6.1;
        const w=1.-x*x-y*y-z*z;
        if(w<=0)continue;
        const delta=contact[j+3]*w*w;
        support+=delta*delta*delta*delta;
      }
      if(support>0){
        const lift=.00082*pressure*Math.sqrt(Math.sqrt(support));
        p[3*i]+=m[8]*lift;
        p[3*i+1]+=m[9]*lift;
        p[3*i+2]+=m[10]*lift;
      }
    }
  };
}

export function blinkContact(meta,buf,attributes){
  const right=eyelid(meta,buf,attributes,0),left=eyelid(meta,buf,attributes,1);
  return (frame,blink)=>{
    const pressure=ease(.53,.96,blink??0);
    if(pressure===0)return;
    right(frame,pressure);
    left(frame,pressure);
  };
}
