// Fixations are world points. Head movement has a longer attack and recovery
// than eye movement and follows a shortest arc through the character's axes.
import * as T from '/three/three.module.js';
import {neck,lookAtPoint} from './anatomy.mjs';
import {fixation,ease,followLids} from './acting.mjs';

const clamp=(v,lo=0,hi=1)=>T.MathUtils.clamp(v,lo,hi);
const degrees=T.MathUtils.radToDeg;
const radians=T.MathUtils.degToRad;
const blend=T.MathUtils.lerp;
const up=new T.Vector3(0,1,0);
const soften=x=>x*x*x*(10+x*(6*x-15));

// As the torso turns, an unreachable mark comes back into view. Ease the
// neck and eyes through the limit together so the skull doesn't stop short.
// Integrating smoothstep keeps velocity and acceleration continuous where
// the five-degree approach meets the tracking arc or the resting limit.
const yawLimit=67,brakingAngle=5;
const freeYaw=yawLimit-brakingAngle;
function sightYaw(yaw){
  const magnitude=Math.abs(yaw);
  if(magnitude<=freeYaw)return yaw;
  const u=clamp((yawLimit+brakingAngle-magnitude)/(2*brakingAngle));
  return Math.sign(yaw)*(yawLimit-brakingAngle*u*u*u*(2-u));
}

function angle(from,point){
  const v=point.clone().sub(from);
  return [sightYaw(degrees(Math.atan2(v.x,v.z))),
    clamp(-degrees(Math.atan2(v.y,Math.hypot(v.x,v.z))),-20,36),v.length()];
}

function pin(origin,[h,v,r]){
  const x=radians(h),y=radians(v);
  return new T.Vector3(Math.sin(x)*Math.cos(y),-Math.sin(y),Math.cos(x)*Math.cos(y))
    .multiplyScalar(r).add(origin);
}

function settle(start,finish,t){
  const magnitude=Math.hypot(finish[0]-start[0],finish[1]-start[1]);
  // On a long turn the first saccade covers only part of the arc.
  // Keep adapting the gaze during neck travel instead of pinning both
  // pupils at the orbital limit for the middle of the turn.
  const initial=Math.min(1,26/Math.max(.01,magnitude));
  const time=clamp(.054+.0036*Math.min(magnitude,26),.072,.154);
  const dart=soften(clamp((t+.018)/time));
  const delay=.037-.046*ease(18,72,magnitude);
  const turn=soften(clamp((t-delay)/clamp(.249+magnitude*.0053,.267,.681)));
  return [turn,dart*blend(initial,1,turn)];
}

// A moving actor can ride a dolly, rise from a chair or walk while their
// station and its props stay behind. Use the frame that carries the skull.
export function looking(actor,cues,seed,root=actor.root){
  const {anatomy,eyeCenter}=actor;
  const local=point=>root.worldToLocal(point.clone());
  const angles=point=>angle(eyeCenter,local(point));
  function between(keys,current){
    const {i,u}=keys;
    const end=local(current[cues[i].target]);
    const b=angle(eyeCenter,end);
    if(u===1){
      // Hold a real shared fixation point. Outside a seated listener's
      // reach, follow only as far as the combined eyes and neck allow.
      if(Math.abs(b[0])>freeYaw||b[1]<=-20||b[1]>=36)return pin(eyeCenter,b);
      return end;
    }
    const a=angles(current[cues[i-1].target]);
    // Interpolate sight angles, avoiding a path through the actor's own
    // head where the endpoints lie on either side of the body.
    return pin(eyeCenter,a.map((v,k)=>blend(v,b[k],u)));
  }
  return {
    block(pose,t,marks){
      let i=0;
      while(i+1<cues.length&&t>=cues[i+1].at-.018)i++;
      const {at,target}=cues[i],age=t-at;
      const b=angles(marks[target]),a=i?angles(marks[cues[i-1].target]):b;
      const [turn,u]=i?settle(a,b,age):[1,1];
      const head=a.map((x,k)=>blend(x,b[k],turn));
      const effort=Math.abs(head[0]);
      pose.yaw+=head[0]*(.69+.115*ease(21,52,effort));
      pose.nod+=head[1]*.73;
      pose.lean+=clamp(.039*head[0],-1.6,1.6);
      // Return to the last fixation before changing the noise seed. On
      // arrival the new micro-movements build after the main saccade.
      const arrival=i?ease(.008,.197,age):1;
      const depart=i+1<cues.length?1-ease(-.074,-.018,t-cues[i+1].at):1;
      return {i,u,head,target,age,stability:arrival*depart};
    },
    follow(pose,moving,keys,amplitude=1){
      const target=between(keys,moving);
      // A small vertical offset in metres can shift attention from the
      // listener's eyes to the brow. The two pupils share the same point.
      target.y+=(pose.sightLift??0)-pose.breath;
      target.applyAxisAngle(up,-radians(pose.body));
      const noise=fixation(keys.age,seed+keys.i*123,amplitude*keys.stability);
      lookAtPoint(anatomy.eyes,neck(anatomy,pose)[3],target,pose,noise);
      followLids(pose);
    },
    eyes(pose){
      const p=eyeCenter.clone().applyMatrix4(neck(anatomy,pose)[3]);
      p.applyAxisAngle(up,radians(pose.body));
      p.y+=pose.breath;
      return root.localToWorld(p);
    }
  };
}

export function addTorso(pose,body){
  if(!body)return;
  pose.torso=body.matrix;
  pose.shoulders=body.shoulders;
  pose.yaw-=body.yaw;
  pose.nod-=body.nod;
  pose.lean-=body.lean;
  pose.body=pose.breath=0;
}
