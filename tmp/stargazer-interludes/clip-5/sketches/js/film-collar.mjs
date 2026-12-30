// The same padded neckline corrective as cast_response.py. Its coefficient
// is the first neck joint's pitch component in anatomical bind axes.
import * as T from '/three/three.module.js';

export function pressure([start,end]){
  const delta=new T.Matrix4(),turn=new T.Quaternion();
  return frames=>{
    delta.copy(frames[0]).invert().multiply(frames[1]);
    turn.setFromRotationMatrix(delta);
    return T.MathUtils.clamp((turn.x-start)/(end-start),0,1);
  };
}

// The static portrait and the moving rig share these sparse displacements.
// Remap the garment's indices to the active joints only once for each take.
export function fitting(record,bytes,rest){
  const ids=new Uint16Array(bytes,...record[0]);
  const delta=new Int16Array(bytes,...record[1]);
  function apply(index,bind){
    let last=0;
    return (out,amount)=>{
      if(last===amount)return false;
      last=amount;
      const scale=amount*.000001;
      for(let i=0;i<index.length;i++){
        const j=3*index[i];
        out[j]=bind[j]+scale*delta[3*i];
        out[j+1]=bind[j+1]+scale*delta[3*i+1];
        out[j+2]=bind[j+2]+scale*delta[3*i+2];
      }
      return true;
    };
  }
  return {
    standing:apply(ids,rest),
    seated(active,points){
      const lookup=new Int32Array(rest.length/3).fill(-1);
      for(let i=0;i<active.length;i++)lookup[active[i]]=i;
      const order=new Int32Array(ids.length);
      for(let i=0;i<ids.length;i++){
        const position=lookup[ids[i]];
        if(position<0)throw Error('A moving collar point is absent from the body take');
        order[i]=position;
      }
      return apply(order,points);
    }
  };
}
