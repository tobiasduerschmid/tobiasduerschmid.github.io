// Body, joints and individual wingbeat phases share an absolute film clock.
// Track where each swimmer began so a seek gives the same posture as a take.
import * as T from '/three/three.module.js';
import {vec} from './film-forms.mjs';
import {fade} from './film-architect-camera.mjs';
import {surface} from './film-pond.mjs';

export function arranged(root,passage) {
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
  if(passage)planPassage(groups.flatMap(group=>group.origin),passage);
  const m=new T.Matrix4(),at=vec(),q=new T.Quaternion(),dims=vec();
  return (t,rate,pose)=>{
    const u=passage&&T.MathUtils.clamp((t-passage.start)/(passage.end-passage.start),0,1);
    for(const {obj,beats,rest,origin} of groups){
      for(let i=0;i<origin.length;i++){
        const row=origin[i];
        if(passage)row.path.getPoint(u,at);
        else at.copy(row.pos);
        q.copy(row.rot); dims.copy(row.scale);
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
// Plan in world space across every skin batch. Keep the shallower
// vertical profile of a ray. A half-span of 1 is one metre on an adult.
function planPassage(rows,{start,end,swim,channel,rate=2}){
  const count=Math.ceil(rate*(end-start));
  const lanes=rows.map(row=>({
    row,at:vec(),base:vec(),drift:vec(),keys:[],
    tail:vec(0,0,1).applyQuaternion(row.rot),
    // Children need room for a wider swing as they turn over the bank.
    clearance:channel&&row.scale.x<.74?young:radii
  }));
  for(let step=0;step<=count;step++){
    const t=T.MathUtils.lerp(start,end,step/count);
    for(const lane of lanes){
      const {row,at}=lane;
      at.copy(row.pos);
      lane.half=row.scale.x*swim(row,t,at);
      // Keep the displacement from the *intended* path. Keeping only
      // the last correction makes neighbours bounce back into one another.
      lane.base.copy(at);
      // Once a swimmer is over open water, let the current bring it
      // back on course. Avoid pushing the entire crowd out to the bank.
      at.addScaledVector(lane.drift,1-(.05+.58*(row.transit||0))/rate);
    }
    // Settle overlapping starting positions before the first exposure.
    for(let k=0;k<(step?1:12);k++)separate(lanes,channel);
    for(const {at,keys,drift,base} of lanes){
      drift.subVectors(at,base);
      keys.push(at.clone());
    }
  }
  // Ease a change of course over half a second to give the banked
  // turn weight. At the denser landing we have two keys either side.
  function ease(keys,weight){
    return keys.map((p,i)=>i&&i<count?p.clone().multiplyScalar(1-2*weight)
      .addScaledVector(keys[i-1],weight).addScaledVector(keys[i+1],weight):p);
  }
  // Turn in advance of a neighbour. Cubic interpolation keeps velocity
  // continuous and gives the same pose on a seek as in a running shot.
  for(const {row,keys} of lanes){
    const path=channel?ease(ease(keys,0.18),0.18):ease(keys,.17);
    row.path=new T.CatmullRomCurve3(path,false,'catmullrom');
  }
}

// Three overlapping volumes follow the shoulders, the root of the tail
// and its far end. The small extra radius allows for the delayed sideways
// stroke as they turn. Only these trajectories are planned at load time.
// The regression check still uses the full, deforming skin.
const offsets=[0,1.57,2.52],radii=[1.22,.56,.65],young=[1.22,.56,.89];
function separate(lanes,channel){
  const diff=vec();
  for(let pass=0;pass<(channel?10:8);pass++){
    for(let i=0;i<lanes.length;i++){
      const a=lanes[i];
      if(!a.half)continue;
      for(let j=0;j<i;j++){
        const b=lanes[j];
        if(!b.half)continue;
        const reach=3.5*(a.half+b.half);
        if(a.at.distanceToSquared(b.at)>=reach*reach)continue;
        for(let u=0;u<offsets.length;u++)for(let v=0;v<offsets.length;v++){
          const span=a.clearance[u]*a.half+b.clearance[v]*b.half;
          diff.subVectors(a.at,b.at).addScaledVector(a.tail,offsets[u]*a.half)
            .addScaledVector(b.tail,-offsets[v]*b.half);
          const d=diff.lengthSq();
          if(d>=span*span)continue;
          if(d)diff.multiplyScalar(.5*(span/Math.sqrt(d)-1));
          else diff.set(.5*span,0,0);
          a.at.add(diff);
          b.at.sub(diff);
        }
      }
    }
    if(channel)for(const lane of lanes)channel(lane);
  }
}

const turn=new T.Quaternion(),up=vec(0,1,0),side=vec(1,0,0),zAxis=vec(0,0,1);
export function answerTo(root){
  const atRest=arranged(root);
  return (t,subject,when)=>{
    atRest(t,.29,({pos,phase},at,q,dims,motion,j)=>{
      const angle=Math.atan2(subject.x-at.x,subject.z-at.z)-Math.atan2(-pos.x,-pos.z);
      const interest=fade(when+.097*phase,when+1.41+.116*phase,t);
      const correction=Math.atan2(Math.sin(angle),Math.cos(angle));
      // Turn their attention without swinging a tail into the next
      // rank. Those below lean down over the strand while the upper
      // balconies look out from behind the rail.
      q.premultiply(turn.setFromAxisAngle(up,.34*interest*Math.tanh(1.84*correction)));
      q.multiply(turn.setFromAxisAngle(side,interest*(pos.y>7?.066:-.084)));
      at.y+=.028*Math.sin(.59*t+phase);
      motion[j+2]+=.16*interest*Math.sin(phase);
      motion[j+3]+=.103*interest;
    });
  };
}
// Keep the outermost tails in front of the lowest gallery and a clear
// approach for the pair at the right of the landing. The sand falls away
// inside the oval lip. Descend only once both hands have cleared it.
const visibleSpan=height=>1-fade(surface-.31,surface-1.29,height);
function atBank(lane){
  const {row,at,half}=lane;
  const distance=Math.hypot(at.x,at.z);
  const limit=20.48-2.59*half;
  if(distance>limit){at.x*=limit/distance;at.z*=limit/distance;}
  if(row.pos.x>0 && at.x>0)at.z=Math.min(at.z,.072*at.x);
  const r=Math.hypot(at.x/1.12,at.z/.89);
  const floor=surface-1.67+(2.38+1.24*half)*fade(6.96,9.2,r)+.84*fade(14,20,r);
  at.y=Math.max(at.y,floor);
  // If another body lifts this one, it is still above the brine. Keep
  // reserving space until the actual, corrected path passes through.
  lane.half=row.scale.x*visibleSpan(at.y);
}
function dive(row,seconds,at){
  const t=seconds+240,{pos,phase}=row;
  // Match the elliptic shoreline so an outer row waits for the one ahead.
  const radius=Math.hypot(pos.x/1.12,pos.z/.89);
  const ahead=phase+pos.x*.7;
  row.start=241.17+.654*(radius-9)+.41*Math.cos(ahead);
  const transit=fade(row.start,row.start+3.89+.24*radius,t);
  row.transit=transit;
  // Cross the higher part of the bank first, then sink into the pool.
  // Different destinations keep the families from piling up in a ring.
  // Reserve the centre of the near channel for the lamp bearer.
  const lane=fade(-2,2,pos.z)*fade(-7,-12,pos.x);
  const target=Math.max(4.7+1.83*Math.sin(ahead),5.83*lane);
  const inbound=(1-target/radius)*(1-(1-transit)**2);
  at.x*=1-inbound;
  at.z*=1-inbound;
  at.x+=.37*Math.sin(phase+pos.z)*transit;
  at.y+=.087*Math.sin(ahead+t*.91)+.29*Math.sin(transit*Math.PI)
    -transit**1.42*(pos.y-surface+2.41);
  return visibleSpan(at.y);
}
export function swimAway(root){
  const startTime=-11,endTime=15;
  const front=arranged(root,{start:startTime,end:endTime,rate:4,swim:dive,channel:atBank});
  const u=t=>T.MathUtils.clamp((t-startTime)/(endTime-startTime),0,1);
  const behind=vec(),flow=vec(),heading=vec(),lean=new T.Quaternion();
  return t=>{
    front(t-240,.49,({pos,phase,start,path},at,q,dims,motion,j)=>{
      const ahead=phase+pos.x*.7;
      const depart=fade(start-.87,start+2.71,t);
      q.multiply(turn.setFromAxisAngle(side,.084*Math.sin(.67*t+phase)-.081*depart));
      q.multiply(turn.setFromAxisAngle(zAxis,.064*Math.sin(.98*t+ahead)+.093*depart));
      // The nose starts the turn ahead of the body. Look along a full
      // stroke so small corrections in a crowded lane cannot shake it.
      path.getPoint(u(t-240-.73),behind);
      path.getPoint(u(t-240+1.16),flow).sub(behind);
      const steer=fade(.33,1.97,flow.length());
      if(steer){
        heading.set(0,0,-1).applyQuaternion(q);
        lean.setFromUnitVectors(heading,flow.normalize());
        const angle=2*Math.acos(Math.min(1,lean.w));
        q.premultiply(turn.identity().slerp(lean,steer*.28/(1+angle)));
      }
      dims.multiplyScalar(visibleSpan(at.y));
      motion[j+1]*=.63+1.01*depart;
      motion[j+2]+=.104*Math.cos(phase+.38*t);
      motion[j+3]-=.16*depart;
    });
  };
}
