// All times are seconds on the dialogue clock. The pale node sits in the
// gap between the two central digits. The shorter thumbs oppose them.
import * as T from '/three/three.module.js';
import {fade,pulse} from './film-architect-camera.mjs';
import {vec} from './film-optics.mjs';

export const release=213.16, entry=214.34, cuttingSize=1.34;
export const nodeCentre=.019, nodeRadii=[.0404,.0705,.0395];

const cupped=[
  [.51,.43,1.09,.7,.53],[.569,.438,.91,.49],[.1,.101,.88,.68],
  [-.103,.061,.884,.694],[-.547,.408,.86,.57],[.54,.47,1.136,.67,.59]
];
const offered=[
  [1.03,.18,.64,.27,.16],[.186,.087,.24,.18],[-.015,-.011,.121,.084],
  [.013,-.006,.148,.085],[-.166,.09,.29,.19],[1.09,.22,.65,.23,.175]
];

export function opening(t,i,j=0){
  const thumb=i===0||i===5, middle=i===2||i===3;
  const lead=thumb ? .318 : middle ? .034 : .213;
  const delay=Math.max(0,j-(thumb?2:1))*.014;
  const start=release-lead+(i>2?.014:0)+delay;
  return fade(start,start+(middle?.184:.39),t);
}

function unfurl(t) {
  const relax=fade(release+.51,release+1.91,t);
  return cupped.map((row,i)=>{
    return row.map((a,j)=>T.MathUtils.lerp(a,offered[i][j],opening(t,i,j)*(1-.27*relax)));
  });
}

// Seat and palm use the same rigid frame, including roll. The wrist stays
// inside the two-link solver's reach, even through the follow-through.
export function offering(body,t,{present,show,talk}) {
  const draw=pulse(211.98,212.81,212.88,213.34,t);
  const push=pulse(release-.143,release+.143,213.46,214.68,t);
  const follow=fade(release,213.58,t);
  const wrist=vec(.5-.077*present+.029*draw+.055*follow,
    -.285+.124*talk+.137*draw+.119*push-.11*follow,
    -.715-.155*present+.083*draw-.162*push+.172*follow);
  const out=[.84-.12*draw,-.72,.12];
  const angles=new T.Euler(.012-.28*draw-.308*push-.214*follow+.19*fade(213.74,215.1,t),
    .46-.31*show+.102*talk+.028*push-.035*draw,-.066*present+.047*draw-.059*push,'YXZ');
  const upright=new T.Quaternion().setFromEuler(angles);
  const palm=upright.clone().multiply(new T.Quaternion(1,0,0,0));
  const seat=vec(0,-.0558,.235).applyQuaternion(palm)
    .add(wrist.clone().applyQuaternion(body.quaternion)).multiply(body.scale).add(body.position);
  const turn=palm.premultiply(body.quaternion.clone().invert());
  return {seat,upright,wrist,turn,fingers:unfurl(t),out};
}

// The palm stays up throughout the cast. The rig normally splits the
// palm's roll relative to the bend plane. With the sculpted rest pose
// that winds the forearm past 180 degrees and folds the inner elbow.
// Transport the rest forearm through the bend first, then share the
// outward roll between elbow and wrist. Both pivots and the grip stay put.
export function palmUp(bones) {
  const elbow=vec(...bones[1].at), wrist=vec(...bones[2].at);
  const along=wrist.clone().sub(elbow).normalize();
  const pivot=vec(), tip=vec(), shaft=vec(), v=vec();
  const upper=new T.Quaternion(), fore=new T.Quaternion(), hand=new T.Quaternion();
  const q=new T.Quaternion();
  function pin(matrix,rotation,rest,at){
    v.copy(rest).applyQuaternion(rotation).negate().add(at);
    matrix.makeRotationFromQuaternion(rotation).setPosition(v);
  }
  return matrices=>{
    pivot.copy(elbow).applyMatrix4(matrices[4]);
    tip.copy(wrist).applyMatrix4(matrices[6]);
    shaft.subVectors(tip,pivot).normalize();
    upper.setFromRotationMatrix(matrices[2]);
    hand.setFromRotationMatrix(matrices[6]);
    fore.setFromUnitVectors(v.copy(along).applyQuaternion(upper),shaft).multiply(upper);
    q.copy(fore).invert().premultiply(hand);
    const half=Math.atan2(v.set(q.x,q.y,q.z).dot(shaft),q.w);
    fore.premultiply(q.setFromAxisAngle(shaft,T.MathUtils.euclideanModulo(half,Math.PI)));
    pin(matrices[3],q.slerpQuaternions(upper,fore,.5),elbow,pivot);
    pin(matrices[4],fore,elbow,pivot);
    pin(matrices[5],q.slerpQuaternions(fore,hand,.5),wrist,tip);
  };
}

// Integrate linear drag exactly so a seek or a master subframe has the
// same state as playback. Fit the current to the timed point of entry.
const glide=(s,drag)=>-Math.expm1(-drag*s)/drag;
export const crossing=[.06,3.49];

export function cast(sample,surface) {
  const dt=.001, last=sample(release-dt), hand=sample(release);
  const velocity=hand.seat.clone().sub(last.seat).divideScalar(dt);
  const spin=last.upright.clone().invert().multiply(hand.upright);
  const axis=vec(spin.x,spin.y,spin.z);
  const rate=2*Math.atan2(axis.length(),spin.w)/dt;
  axis.normalize();
  const travel=entry-release, through=glide(travel,1.55);
  const contact=vec(crossing[0],surface,crossing[1]);
  const current=contact.clone().sub(hand.seat).addScaledVector(velocity,-through)
    .divideScalar(travel-through);
  const slip=velocity.clone().sub(current);
  const arriving=velocity.clone().lerp(current,1-Math.exp(-1.55*travel));
  const deep=vec(-.31,-.79,-.48);
  return (root,t,hold)=>{
    const s=t-release, below=t-entry;
    if(s<=0){
      root.position.copy(hold.seat);
      root.quaternion.copy(hold.upright);
    }else{
      if(below<=0)root.position.copy(hand.seat).addScaledVector(current,s)
        .addScaledVector(slip,glide(s,1.55));
      root.quaternion.copy(hand.upright);
      root.rotateOnAxis(axis,rate*glide(s,3.5));
      root.rotateY(.53*(s-glide(s,3)));
      root.rotateX(.62*fade(.16,1.06,s));
      root.rotateZ(-.54*fade(.12,1.49,s));
      if(below>0){
        // The dense layer catches the root first. Only once the last
        // tip passes through does the cutting recede into the other sea.
        const drift=glide(below,3.6);
        root.position.copy(contact).addScaledVector(arriving,drift)
          .addScaledVector(deep,below-drift);
        root.rotateX(.81*fade(0,1.12,below));
        root.rotateZ(-.61*fade(.27,1.61,below));
      }
    }
    root.scale.setScalar(cuttingSize*(1-.99*fade(.88,3.18,below)));
  };
}
