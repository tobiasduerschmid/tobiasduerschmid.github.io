// One rigid change of coordinates for the lens and everyone passing through
// the ring. The downward channel in the hall opens level into the new sea.
import * as T from '/three/three.module.js';
import {fade,between} from './film-architect-camera.mjs';

// The surface hit lands on the drum at film 253.04, seven seconds into the
// review take that opens at 246. The hall stays up until that carry is underway.
export const ring={enter:252.22,clear:253.88,beat:253.04};
const turn=new T.Quaternion().setFromEuler(new T.Euler(.84,-.29,0,'XYZ'));
const offset=new T.Vector3(-.58,-1.36,2.34)
  .sub(new T.Vector3(-2.21,.61,1.94).applyQuaternion(turn));
const inverse=turn.clone().invert();

// Solve all pushes, including the look back, in the original swimmer's frame.
export function inHall({place,nose,back,...timing}){
  const direction=v=>new T.Vector3(...v).applyQuaternion(inverse).toArray();
  return {...timing,place:direction(new T.Vector3(...place).sub(offset)),
    nose:direction(nose),back:direction(back)};
}

export function intoSea(object){
  object.position.applyQuaternion(turn).add(offset);
  object.quaternion.premultiply(turn);
  object.updateMatrixWorld(true);
}

const share=(one,salt)=>{
  if(salt===0&&one.lot!=null)return one.lot;
  if(salt===1&&one.second!=null)return one.second;
  const n=one.number??Math.round((one.size??1)*97);
  const x=Math.sin(n*91.733+salt*47.127)*15731.743;
  return x-Math.floor(x);
};

// On leaving the ring the converging rows open into lanes. Keep their
// clearance-corrected marks and carry the last approach velocity into the
// current. Far swimmers finish the turn while the hall still covers them,
// each on its own clock, then hold a loose heading of their own.
export function openLanes(cast,placed){
  const lanes=new Map();
  const seen=ring.clear-ring.enter;
  for(const one of cast){
    const {place}=placed(one,ring.enter);
    const start=place.clone().applyQuaternion(turn).add(offset);
    const lot=share(one,0), second=share(one,1);
    const distant=fade(5.2,8.2,start.length());
    const side=Math.tanh((start.x+.6)/2);
    const yaw=(lot-.5)*.92+(second-.5)*.48;
    const speed=1.12+.46*second+.22*distant;
    const forward=new T.Vector3(.48*side+.52*Math.sin(yaw),(second-.5)*.20-.09*start.y,-speed);
    const heading=new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0,0,-1),forward.clone().normalize()).premultiply(inverse);
    heading.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),(lot-.5)*.34));
    const turnFrom=.03+.26*second*(1-.7*distant);
    const turnTo=distant
      ?Math.min(seen-.12-.18*second,turnFrom+.36+.30*lot)
      :Math.min(seen+.42,turnFrom+.62+.38*lot);
    const before=placed(one,ring.enter-1/24).place.clone().applyQuaternion(turn).add(offset);
    const incoming=start.clone().sub(before).multiplyScalar(24);
    if(incoming.lengthSq()<.04)incoming.copy(forward);
    lanes.set(one,{start,forward,incoming,heading,lot,second,distant,
      turnFrom:Math.min(turnFrom,turnTo-.28),turnTo,open:.92+.48*(1-distant)+.28*second});
  }
  return (one,t)=>{
    const now=placed(one,t);
    if(t<ring.enter)return now;
    const lane=lanes.get(one);
    const dt=t-ring.enter;
    const carried=lane.incoming.clone().lerp(lane.forward,fade(0,1.15,dt*.5));
    const coast=lane.start.clone().addScaledVector(carried,dt);
    const live=fade(lane.turnTo,lane.turnTo+.85,dt);
    const stroke=Math.sin(2*Math.PI*t/1.08+5.1*lane.lot);
    coast.x+=live*.16*Math.sin(.64*t+5.4*lane.lot);
    coast.y=T.MathUtils.lerp(lane.start.y,lane.start.y*Math.exp(-.12*dt),fade(0,1.15,dt))
      +fade(0,.7,dt)*.06*stroke+live*.10*Math.sin(.51*t+3.8*lane.second);
    coast.z+=live*.09*Math.cos(.46*t+4.1*lane.lot);
    coast.sub(offset).applyQuaternion(inverse);
    now.place.lerp(coast,fade(0,lane.open,dt));
    now.turn.slerp(lane.heading,fade(lane.turnFrom,lane.turnTo,dt));
    now.size=one.size;
    return now;
  };
}

// Hold a little height above the trailing tail. Both cameras use this exact
// framing through the overlap, then ease out to the wide view of the school.
export function followDive(camera,breast,t,sea=false){
  const lock=sea?1-.62*fade(ring.clear,258.5,t):fade(247.11,ring.enter,t);
  if(!lock)return;
  const aim=breast.clone();
  const behind=new T.Vector3(.22,1.54,4.78);
  const up=new T.Vector3(0,1,0);
  if(!sea){
    behind.applyQuaternion(inverse);
    up.applyQuaternion(inverse);
  }
  const eye=behind.add(aim);
  const facing=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye,aim,up));
  camera.position.lerp(eye,lock);
  camera.quaternion.slerp(facing,lock);
  camera.fov=between(camera.fov,53.4,lock);
  camera.userData.aperture*=1-lock;
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
}
