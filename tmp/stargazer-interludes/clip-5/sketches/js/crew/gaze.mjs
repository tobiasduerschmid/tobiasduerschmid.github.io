// Fixations are world points. Head movement has a longer attack and recovery
// than eye movement and follows a shortest arc through the character's axes.
import * as T from '/three/three.module.js';
import {neck,lookAtPoint} from './anatomy.mjs';
import {ease,followLids} from './acting.mjs';
import {scanner} from './scan.mjs';
import {leastJerk} from '/js/voidbound/head-turn.mjs';

const clamp=(v,lo=0,hi=1)=>T.MathUtils.clamp(v,lo,hi);
const degrees=T.MathUtils.radToDeg;
const radians=T.MathUtils.degToRad;
const blend=T.MathUtils.lerp;
const up=new T.Vector3(0,1,0);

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

// The game's own law for a turn (js/voidbound/head-turn.mjs), as the painted
// faces of the earlier clips follow it: the eyes leap, the chin follows .05 s
// later, a little later the nod and the tilt, by the way of least jerk. A
// head needs .48 s and .012 s for each of its degrees and never passes 70
// degrees a second there. Here it stays near 52, because the shoulders turn
// with it and the ways are four times as long. `tempo` belongs to the person and the moment.
const after={turn:.05,nod:.08,lean:.1};
const headShare=.77,fastest={head:52,eyes:450},peak=1.875;
export function turnTime(magnitude,tempo=1){
  const way=headShare*magnitude;
  return tempo*Math.max(.48+.012*way,peak*way/fastest.head);
}

// How far one part has come in a change of attention, from 0 to 1.
function settle(part,magnitude,age,tempo){
  const turned=late=>leastJerk((age+.018-late)/turnTime(magnitude,tempo));
  if(part!=='eyes')return turned(after[part]);
  // On a long turn the first leap covers only part of the arc.
  // Keep adapting the gaze during neck travel instead of pinning both
  // pupils at the orbital limit for the middle of the turn.
  const far=Math.min(24,magnitude),initial=far/Math.max(.01,magnitude);
  const dart=leastJerk((age+.018)/Math.max(.021+.0022*far,peak*far/fastest.eyes));
  return dart*blend(initial,1,1-(1-turned(after.turn))**1.4);
}

// A moving actor can ride a dolly, rise from a chair or walk while their
// station and its props stay behind. Use the frame that carries the skull.
export function looking(actor,cues,seed,root=actor.root){
  const {anatomy,eyeCenter}=actor;
  const local=point=>root.worldToLocal(point.clone());
  const angles=point=>angle(eyeCenter,local(point));
  let scan;
  // Every change of attention still under way adds what it has left to go.
  // A new cue may arrive before the neck has finished with the last one.
  function toward(i,marks,t,part){
    const here=angles(marks[cues[i].target]);
    let ahead=here,sum=[...here],moving=false;
    for(let k=i;k>0;k--){
      const {at,tempo=1}=cues[k];
      if(t-at>4)break;
      const from=angles(marks[cues[k-1].target]);
      const magnitude=Math.hypot(ahead[0]-from[0],ahead[1]-from[1]);
      const left=1-settle(part,magnitude,t-at,tempo);
      if(left>0){
        moving=true;
        sum=sum.map((v,n)=>v-left*(ahead[n]-from[n]));
      }
      ahead=from;
    }
    return {sum,moving};
  }
  function between({i,t},current){
    const {sum,moving}=toward(i,current,t,'eyes');
    // Interpolate sight angles, avoiding a path through the actor's own
    // head where the endpoints lie on either side of the body.
    if(moving)return pin(eyeCenter,[sum[0],sum[1],Math.max(.2,sum[2])]);
    // Hold a real shared fixation point. Outside a seated listener's
    // reach, follow only as far as the combined eyes and neck allow.
    if(Math.abs(sum[0])>freeYaw||sum[1]<=-20||sum[1]>=36)return pin(eyeCenter,sum);
    return local(current[cues[i].target]);
  }
  return {
    block(pose,t,marks){
      let i=0;
      while(i+1<cues.length&&t>=cues[i+1].at-.018)i++;
      const {at,target}=cues[i],age=t-at;
      const head=toward(i,marks,t,'turn').sum;
      const effort=Math.abs(head[0]);
      pose.yaw+=head[0]*(.69+.115*ease(21,52,effort));
      pose.nod+=toward(i,marks,t,'nod').sum[1]*.73;
      pose.lean+=clamp(.039*toward(i,marks,t,'lean').sum[0],-1.6,1.6);
      return {i,t,head,target,age};
    },
    // `amplitude(target)`: how far the eyes stray on this target, 1 for usual.
    follow(pose,moving,keys,amplitude=()=>1){
      const target=between(keys,moving);
      // A small vertical offset in metres can shift attention from the
      // listener's eyes to the brow. The two pupils share the same point.
      target.y+=(pose.sightLift??0)-pose.breath;
      const {spoken=[],faces=[]}=pose.company??{};
      scan??=scanner({seed,spoken,leaps:cues.map(({at})=>at)});
      const now=scan(keys.t),way=Math.max(.3,target.distanceTo(eyeCenter));
      // On a person the eyes go from one eye to the other and to the mouth,
      // on anything else to no place in particular.
      const strays=({target})=>{
        const much=amplitude(target),face=faces.includes(target)?Math.min(1,much):0;
        return [much*now.x*(face?.45:1)+face*degrees(now.across/way),much*now.y*(face?.45:1)+face*degrees(now.down/way)];
      };
      // The leap to another target already ends on the first place there.
      let noise=strays(cues[Math.max(0,keys.i-3)]);
      for(let k=Math.max(0,keys.i-3)+1;k<=keys.i;k++){
        const u=leastJerk((keys.t-cues[k].at+.018)/.06),next=strays(cues[k]);
        noise=noise.map((v,n)=>v+(next[n]-v)*u);
      }
      target.applyAxisAngle(up,-radians(pose.body));
      // A thought takes the eyes off the listener for a moment.
      noise[0]+=pose.glanceYaw??0;
      noise[1]+=pose.glanceNod??0;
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
