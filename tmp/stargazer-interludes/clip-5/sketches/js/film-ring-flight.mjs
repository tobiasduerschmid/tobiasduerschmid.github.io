// One rigid change of coordinates for the lens and everyone passing through
// the ring. The downward channel in the hall opens level into the new sea.
import * as T from '/three/three.module.js';
import {audienceClearance} from './film-company-motion.mjs';
import {surface} from './film-shore.mjs';
import {fade,between,pulse,track} from './film-architect-camera.mjs';

// The nose reaches the gate on the isolated drum attack. The breast
// follows on the sustained bass, which also drives the fleet and wake.
const gateAttack=252.759;
const touchFrame=Math.round(gateAttack*24);
// Let the lens on the far side dip under Paradise's swell during the
// pullback, while the Architects are still waiting at their launch marks.
export const gateView=time=>fade(239.63,241.81,time);
export const ring={enter:252.22,clear:253.88,beat:253.04};
const turn=new T.Quaternion().setFromEuler(new T.Euler(.84,-.29,0,'XYZ'));
const offset=new T.Vector3(-.58,-1.36,2.34)
  .sub(new T.Vector3(-2.21,.61,1.94).applyQuaternion(turn));
const inverse=turn.clone().invert();
export const threshold=[-1.92,surface,2.98];
// The tip of the posed snout meets a trough just ahead of the breast.
export const firstTouch=[-1.98,surface-.05,2.87];
const strike=new T.Vector3(...threshold);
const farStrike=strike.clone().applyQuaternion(turn).add(offset);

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

// Integrate a smooth handover of velocity, keeping the speed and direction
// from the hall on the first frame. Blending positions by elapsed time made
// the school overshoot, then brake together as the old path disappeared.
function carryTime(t,duration){
  const u=Math.min(1,t/duration);
  return duration*u*(1-u*u*(1-.5*u));
}

function departure(one,placed){
  const mark=placed(one,ring.enter);
  const start=mark.place.clone().applyQuaternion(turn).add(offset);
  const facing=mark.turn.clone(), submerged=!mark.size;
  const before=placed(one,ring.enter-1/24).place.clone().applyQuaternion(turn).add(offset);
  const incoming=start.clone().sub(before).multiplyScalar(24);
  const lot=share(one,0), second=share(one,1);
  const distant=fade(5.2,8.2,start.length());
  const side=Math.tanh((start.x+.6)/2);
  const yaw=(lot-.5)*.92+(second-.5)*.48;
  const speed=1.28+.54*second+.23*distant;
  const forward=new T.Vector3(.48*side+.52*Math.sin(yaw),(second-.5)*.20,-speed);
  const duration=1.39+.51*lot-.25*distant;
  // Keep the target fixed during the half-turn. A changing target can
  // cross 180 degrees and make a quaternion choose the other arc.
  const heading=new T.Quaternion().setFromUnitVectors(
    new T.Vector3(0,0,-1),forward.clone().normalize()).premultiply(inverse);

  return t=>{
    const dt=t-ring.enter;
    const carry=carryTime(dt,duration);
    const glide=dt-carry, live=fade(0,duration,dt);
    const place=start.clone().addScaledVector(incoming,carry).addScaledVector(forward,glide);
    const drift=.76*dt+5.4*lot, lift=.94*dt+3.8*second;
    const depth=start.y+incoming.y*carry;
    place.x+=.21*live*Math.sin(drift);
    place.y+=depth*Math.expm1(-.095*glide)+.19*live*Math.sin(lift);
    place.z+=.12*live*Math.cos(2.27*dt+4.1*lot);
    // Aim slightly ahead into the turn. The wing tips and tail follow
    // independently in the skin shader, with individual stroke phases.
    const yawRate=.16*Math.cos(drift+.23);
    const climb=.18*Math.cos(lift+.25)-.095*depth*Math.exp(-.095*glide);
    const bank=(lot-.5)*.32+.12*Math.sin(drift);
    const aim=fade(.04*second,duration,dt);
    const course=facing.clone().slerp(heading,aim);
    const steering=new T.Euler(live*Math.atan2(climb,speed),-live*yawRate/speed,live*bank,'YXZ');
    course.multiply(new T.Quaternion().setFromEuler(steering));
    return {place:place.sub(offset).applyQuaternion(inverse),
      turn:course,size:one.size,submerged,live,bank};
  };
}

// In the hall, deep swimmers can share a mark once out of sight. Give them
// separate lanes before revealing the sea. The family and named divers
// keep moving after submersion and need room for their trailing limbs.
export function openLanes(cast,placed,reserved=[]){
  const swimmers=cast.filter(one=>!one.carrier);
  const lanes=new Map(swimmers.map(one=>[one,departure(one,placed)]));
  const pose=(one,t)=>{
    if(lanes.has(one))return lanes.get(one)(t);
    const {place,turn}=one.course(t);
    return {place:new T.Vector3(...place),turn,size:one.size};
  };
  const clear=audienceClearance([...reserved,...swimmers],ring.enter,271,pose,null,
    {rate:5,fixed:one=>!lanes.has(one),glide:()=>1});
  function passage(one,t){
    const state=pose(one,t);
    const start=state.place.clone();
    clear(one,t,state);
    // Deep lanes are already hidden. A visible swimmer must ease out of
    // its original position and retain its incoming tangent at the seam.
    if(!state.submerged)state.place.lerp(start,1-fade(ring.enter,ring.beat,t));
    // Pass under the outstretched fingers in the next lane while the
    // long tail is still following the dive into this turn.
    if(one.number===3470)state.place.y-=.21*pulse(ring.enter,252.7,252.94,253.63,t);
    return state;
  }
  return (one,t)=>{
    const now=placed(one,t);
    if(t<ring.enter)return now;
    const lane=passage(one.carrier??one,t);
    now.place.copy(lane.place);
    now.turn.copy(lane.turn);
    if(one.carrier){
      now.place.add(new T.Vector3(...one.offset).multiplyScalar(lane.size).applyQuaternion(lane.turn));
      now.turn.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-.02));
    }
    now.size=one.size*(lane.submerged?fade(ring.enter,ring.beat-.19,t):1);
    now.bend=between(now.bend??0,lane.bank,lane.live);
    now.energy=between(now.energy??.2,.68+.21*share(one,1),lane.live);
    return now;
  };
}

// Arc out from behind the swimmer to see the gap to the mirror in profile.
// Both lenses ride this same path. Offsets are in sea coordinates.
const pursuit=track([
  [248,.22,1.54,4.78,53.4],
  [250.2,.54,1.42,4.63,53],
  [251.7,2.42,.67,3.95,52],
  [ring.beat-.26,3.51,-.24,3.02,51],
  [ring.beat+.44,3.12,-1.12,3.84,55.1],
  [255.42,-.26,1.41,4.73,55.3],
  [258.5,.22,1.54,4.78,53.4]
]);

// A small break on the contact frame, then eight frames of outward
// travel. The lip is still moving as the shoulders follow the head.
export function brineMix(t){
  const elapsed=t*24-touchFrame;
  return elapsed<0?0:Math.min(1,.04+.96*elapsed/8);
}
export function followDive(camera,breast,t,sea=false){
  const lock=sea?1-.62*fade(ring.clear,258.5,t):fade(247.11,ring.enter,t);
  if(!lock)return;
  // Hold the point of impact during the stroke so the body crosses the
  // frame. Ease back into pursuit only after the tail has followed through.
  const hold=.95*pulse(251.58,252.69,253.24,254.65,t);
  const aim=breast.clone().lerp(sea?farStrike:strike,hold);
  const [x,y,z,fov]=pursuit(t);
  const behind=new T.Vector3(x,y,z);
  const up=new T.Vector3(0,1,0);
  if(!sea){
    behind.applyQuaternion(inverse);
    up.applyQuaternion(inverse);
  }
  const eye=behind.add(aim);
  const facing=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye,aim,up));
  camera.position.lerp(eye,lock);
  camera.quaternion.slerp(facing,lock);
  camera.fov=between(camera.fov,fov,lock);
  camera.userData.aperture*=1-lock;
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
}
