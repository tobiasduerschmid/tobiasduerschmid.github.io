// Rig-space rotations and linear blend skinning. All lengths are metres.
import * as T from '/three/three.module.js';

const rad=Math.PI/180;
function pivot(p,yaw,nod,lean){
  const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rad*nod,rad*yaw,-rad*lean,'YZX'));
  const offset=new T.Vector3(...p);
  return m.setPosition(offset.clone().sub(offset.applyMatrix4(m)));
}

// Initial rotations of the FBX joints cancel against the inverse bind matrices.
export function neck(meta,pose){
  const frames=[pose.torso??new T.Matrix4()];
  for(const [k,share] of [.27,.24,.49].entries()){
    const m=pivot(meta.joints[k+1],pose.yaw*share,pose.nod*share,pose.lean*share);
    frames.push(frames[k].clone().multiply(m));
  }
  return frames;
}

// A single fixation point, measured in rig coordinates. Each eye gets its own
// aiming angles about the true globe centre. This cancels head and torso motion
// during a hold. It also changes vergence at a nearby page or distant window.
export function lookAtPoint(eyes,head,target,pose,offset=[0,0]){
  const pin=target.clone().applyMatrix4(head.clone().invert());
  const shoulder=(x,limit)=>{
    const knee=.742*limit,extent=limit-knee;
    if(Math.abs(x)<=knee)return x;
    return Math.sign(x)*(knee+extent*Math.tanh((Math.abs(x)-knee)/extent));
  };
  const pair=eyes.map(center=>{
    const [x,y,z]=pin.clone().sub(new T.Vector3(...center)).toArray();
    const yaw=Math.atan2(x,z)/rad, pitch=-Math.atan2(y,Math.hypot(x,z))/rad;
    return [yaw+offset[0],pitch+offset[1]-.61];
  });
  // Apply the limit to the common look. Limiting each eye separately
  // can make the head go momentarily wall-eyed in the middle of a shift.
  pose.convergence=shoulder((pair[0][0]-pair[1][0])*.5,8);
  pose.slant=shoulder((pair[0][1]-pair[1][1])*.5,4);
  pose.eyeYaw=shoulder((pair[0][0]+pair[1][0])*.5,22-Math.abs(pose.convergence));
  pose.eyeNod=shoulder((pair[0][1]+pair[1][1])*.5,16-Math.abs(pose.slant));
}

export function articulate(meta,pose){
  const frames=neck(meta,pose);
  for(const [k,center] of meta.eyes.entries()){
    const sign=k===0?1:-1;
    const rotation=pivot(center,pose.eyeYaw+sign*(pose.convergence??1.32),pose.eyeNod+sign*(pose.slant??0),0);
    frames.push(frames[3].clone().multiply(rotation));
  }
  return frames;
}

export function deform(target,points,weights,frames,count=4){
  const matrices=frames.map(f=>f.elements);
  const result=target.array;
  for(let p=0,i=0;p<points.length;p+=3,i+=count){
    const x=points[p],y=points[p+1],z=points[p+2];
    let a=0,b=0,c=0;
    for(let k=0;k<count;k++){
      const w=weights[i+k];
      if(w===0)continue;
      const m=matrices[k];
      a+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
      b+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
      c+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
    }
    result[p]=a;result[p+1]=b;result[p+2]=c;
  }
  target.needsUpdate=true;
}
