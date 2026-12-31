// How a body lies in the water, where its head has to turn, and where a hand is.
// Only numbers: whoever places people needs no model for this.
import {reachableAngle} from './film-neck.mjs';
import * as T from '/three/three.module.js';

// Attitude of a body from three angles: where it faces round the hall (0 is
// towards -z, and it grows to its left), how far its nose is up, and its roll.
const order=new T.Euler();
export const standing=(yaw,climb=0,roll=0,out=new T.Quaternion())=>out.setFromEuler(order.set(climb,yaw,roll,'YXZ'));
/** The same from two directions: where the nose points, and what the back looks at. */
const basis=new T.Matrix4();
export function bearing(nose,back,out=new T.Quaternion()) {
  const z=new T.Vector3(...nose).normalize().negate(), x=new T.Vector3(...back).cross(z).normalize();
  return out.setFromRotationMatrix(basis.makeBasis(x,z.clone().cross(x),z));
}
export const towards=(from,to)=>Math.atan2(from.x-to.x,from.z-to.z);
export const wrapped=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));

/** What the head has to do so that a body at PLACE, turned by TURN, looks at TARGET. */
const away=new T.Vector3(), back=new T.Quaternion();
export function glance(place,turn,target,size=1) {
  away.copy(target).sub(place).applyQuaternion(back.copy(turn).invert()).divideScalar(size);
  away.z+=.67;
  const aside=reachableAngle(away.x,-away.z,away.length()), lift=Math.atan2(away.y,Math.hypot(away.x,away.z));
  return [.29*Math.tanh(1.5*aside),.26*Math.tanh(1.3*lift)];
}

/** A hand at a place: ALONG is where the fingers point, BACK where the back of the hand looks. As for a right arm; people mirror it for the left. */
export function handAt(wrist,along,backOf,out=[1,-.5,.1],curl=.18) {
  const z=new T.Vector3(...along).normalize(), y=new T.Vector3(...backOf);
  y.addScaledVector(z,-y.dot(z)).normalize();
  const turn=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z),y,z));
  const finger=fan=>[fan,.6*curl,1.1*curl,.9*curl];
  return {wrist:new T.Vector3(...wrist),turn,out,fingers:[[.72,.5,.7,.42,.2],finger(.17),finger(.06),finger(-.07),finger(-.2),[.76,.48,.7,.42,.2]]};
}

/** A hand on its way through several poses: STAGES are [pose, share from 0 to 1], each on top of the ones before. */
export function blended(rest,stages) {
  const now={wrist:rest.wrist.clone(),turn:rest.turn.clone(),out:rest.out,fingers:rest.fingers};
  for(const [pose,share] of stages)if(share){
    now.wrist.lerp(pose.wrist,share);
    now.turn.slerp(pose.turn,share);
    now.out=now.out.map((v,i)=>v+(pose.out[i]-v)*share);
    now.fingers=now.fingers.map((row,i)=>row.map((v,j)=>v+(pose.fingers[i][j]-v)*share));
  }
  return now;
}
