// The head follows the fifth spine joint. Correct its lower shoulder weights
// against the same sampled clavicle, shoulder and back frames as the body.
import * as T from '/three/three.module.js';
import {sample} from './film-hand-skin.mjs';

// A headless blocking pass needs only a cast member’s hands metadata and
// ArrayBuffer. The returned matrix and scratch state are reused at each time.
export function torsoSampler(meta,bytes){
  return performance(meta,bytes).torso;
}

export function performance(meta,bytes){
  const times=new Float32Array(bytes,...meta.times);
  const holds=new Uint8Array(bytes,...meta.hold);
  const frames=new Float32Array(bytes,...meta.palette);
  const palette=new Float32Array(meta.stride);
  let index=0,sampled=-1;
  function read(t){
    // A held interval ends immediately before the new key. At that
    // exact time both forward and reverse scrubbing must show the key.
    while(index<times.length-2&&times[index+1]<=t)index++;
    while(index>0&&times[index]>t)index--;
    const mix=holds[index]&&t<times[index+1]?0:Math.max(0,Math.min(1,(t-times[index])/(times[index+1]-times[index])));
    if(sampled!==index+mix){
      sampled=index+mix;
      sample(frames,meta.stride,index,mix,palette);
    }
    return palette;
  }
  return {read,stamp:()=>sampled,torso:meta.torso?torso(meta.torso,bytes,read):null};
}

function torso(meta,bytes,read){
  const points=new Uint16Array(bytes,...meta.points);
  const owners=new Uint8Array(bytes,...meta.owners);
  const weights=new Float32Array(bytes,...meta.weights);
  const spine=12*meta.spine,matrix=new T.Matrix4(),angles=new T.Euler();
  const state={matrix,yaw:0,nod:0,lean:0,shoulders};
  let palette;

  function shoulders(attribute,rest){
    const target=attribute.array,p=palette,b=spine;
    for(let n=0;n<points.length;n++){
      const a=3*points[n],k=12*owners[n],w=weights[n];
      const x=rest[a],y=rest[a+1],z=rest[a+2];
      for(let i=0;i<3;i++){
        const j=k+4*i,h=b+4*i;
        target[a+i]+=w*((p[j]-p[h])*x+(p[j+1]-p[h+1])*y+
            (p[j+2]-p[h+2])*z+p[j+3]-p[h+3]);
      }
    }
    attribute.needsUpdate=true;
  }

  return time=>{
    palette=read(time);
    const p=palette,b=spine;
    matrix.set(p[b],p[b+1],p[b+2],p[b+3],
               p[b+4],p[b+5],p[b+6],p[b+7],
               p[b+8],p[b+9],p[b+10],p[b+11],
               0,0,0,1);
    angles.setFromRotationMatrix(matrix,'YZX');
    state.yaw=T.MathUtils.radToDeg(angles.y);
    state.nod=T.MathUtils.radToDeg(angles.x);
    state.lean=-T.MathUtils.radToDeg(angles.z);
    return state;
  };
}
