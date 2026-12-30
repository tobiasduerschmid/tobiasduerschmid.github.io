// Body, joints and individual wingbeat phases share an absolute film clock.
// Track where each swimmer began so a seek gives the same posture as a take.
import * as T from '/three/three.module.js';
import {vec} from './film-forms.mjs';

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
function planPassage(rows,{start,end,swim,rate=2}){
  const count=Math.ceil(rate*(end-start));
  const lanes=rows.map(row=>({
    row,at:vec(),base:vec(),drift:vec(),keys:[],
    tail:vec(0,0,1).applyQuaternion(row.rot),
    clearance:radii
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
      // Let the current slowly bring a swimmer back on its course.
      at.addScaledVector(lane.drift,1-.05/rate);
    }
    // Settle overlapping starting positions before the first exposure.
    for(let k=0;k<(step?1:12);k++)separate(lanes);
    for(const {at,keys,drift,base} of lanes){
      drift.subVectors(at,base);
      keys.push(at.clone());
    }
  }
  // Ease a change of course over half a second to give the banked
  // turn weight.
  function ease(keys,weight){
    return keys.map((p,i)=>i&&i<count?p.clone().multiplyScalar(1-2*weight)
      .addScaledVector(keys[i-1],weight).addScaledVector(keys[i+1],weight):p);
  }
  // Turn in advance of a neighbour. Cubic interpolation keeps velocity
  // continuous and gives the same pose on a seek as in a running shot.
  for(const {row,keys} of lanes){
    const path=ease(keys,.17);
    row.path=new T.CatmullRomCurve3(path,false,'catmullrom');
  }
}

// Three overlapping volumes follow the shoulders, the root of the tail
// and its far end. The small extra radius allows for the delayed sideways
// stroke as they turn. Only these trajectories are planned at load time.
// The regression check still uses the full, deforming skin.
const offsets=[0,1.57,2.52],radii=[1.22,.56,.65];
function separate(lanes){
  const diff=vec();
  for(let pass=0;pass<8;pass++){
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
  }
}
