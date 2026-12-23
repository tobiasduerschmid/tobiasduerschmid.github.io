import { headCarry } from '../face-engine/pose-units.mjs';

// Camera space, in pixels at the plane of the set. Positive Z is toward
// the lens. Joint measurements use the same projection as the skin.
export const lens = 1930;
export const focus = [410,273];
export function camera([x,y,z]) {
  const scale = 1-z/lens;
  return [focus[0]+(x-focus[0])*scale,focus[1]+(y-focus[1])*scale,z];
}

const add = (a,b,k = 1) => [a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]];
const minus = (a,b) => add(a,b,-1);
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function unit(vector) {
  const length = Math.hypot(...vector);
  return vector.map(x => x/length);
}
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const axes = [[1,0,0],[0,1,0],[0,0,1]];

// Rotation and translation only. A bone takes the rest point 'from'
// exactly to 'to', regardless of the rotation about it.
function rigid(from,to,rotate) {
  const [x,y,z] = axes.map(rotate);
  return [...x,0,...y,0,...z,0,...minus(to,rotate(from)),1];
}

// The yaw and pitch that a bone has turned the front of the figure away
// from the rest view, in radians. Positive is right and down in the picture.
export function facing(bone) {
  const [x,y] = [bone[8],bone[9]];
  return [Math.asin(x/Math.sqrt(1-y*y)),Math.asin(y)];
}

function turn(pitch,yaw,roll) {
  const a=Math.cos(pitch), b=Math.sin(pitch), c=Math.cos(yaw);
  const d=Math.sin(yaw), e=Math.cos(roll), f=Math.sin(roll);
  return ([x,y,z]) => {
    const v = y*a-z*b, w = z*a+y*b;
    const u = x*c-w*d;
    return [u*e-v*f,u*f+v*e,x*d+w*c];
  };
}

// Shortest swing between two directions (Rodrigues' formula). Neither
// arm can reverse its direction in these small, closed-chain movements.
function swing(from,to) {
  const a=unit(from), b=unit(to), axis=cross(a,b);
  const factor=1/(1+dot(a,b));
  return v => {
    const tangent = cross(axis,v);
    return add(add(v,tangent),cross(axis,tangent),factor);
  };
}

// The elbow lies on the intersection of the shoulder and wrist spheres.
// Transport the rest bend plane with the reach, so the elbow can't flip
// across the torso. No integration or previous pose is needed on a seek.
function solveArm({shoulder,elbow,wrist},base,target) {
  const reach=minus(target,base);
  const axis=unit(reach), distance=Math.hypot(...reach);
  const upper=minus(elbow,shoulder), lower=minus(elbow,wrist);
  const along=(distance*distance+dot(upper,upper)-dot(lower,lower))/(2*distance);
  const radius=Math.sqrt(Math.max(0,dot(upper,upper)-along*along));
  const restBend=swing(minus(wrist,shoulder),reach)(upper);
  const pole=unit(add(restBend,axis,-dot(restBend,axis)));
  const hinge=add(add(base,axis,along),pole,radius);
  return [
    rigid(shoulder,base,swing(upper,minus(hinge,base))),
    rigid(wrist,target,swing(lower,minus(hinge,target))),
  ];
}

// The folded arm bears weight at the elbow. Seat it as close to the
// support as the upper arm allows. The grip fixes the wrist angle so
// the contact point sweeps an arc about the moving elbow. Swing the
// forearm sideways at a constant depth relative to the elbow. The neck
// accommodates the remaining distance to the fingertip.
function supportedReach({shoulder,elbow},base,contact,wanted) {
  const upper=minus(elbow,shoulder);
  const supported=unit(minus(elbow,base));
  const hinge=add(base,supported,Math.hypot(...upper));
  const sleeve=rigid(shoulder,base,swing(upper,supported));
  const reach=minus(contact,elbow);
  const target=minus(wanted,hinge);
  const angle=Math.atan2(target[1],target[0])-Math.atan2(reach[1],reach[0]);
  const rotate=turn(0,0,angle);
  const forearm=rigid(elbow,hinge,rotate);
  return {sleeve,forearm,hand:forearm,pad:add(hinge,rotate(reach))};
}

function arm({shoulder,elbow,wrist}) {
  return {shoulder:camera(shoulder),elbow:camera(elbow),wrist:camera(wrist)};
}

export function receiverRig(actor) {
  const neck=camera(actor.neck), contact=camera(actor.tip);
  const raised=arm(actor);
  const brace=actor.brace && arm(actor.brace);
  // One arm is almost straight against the desk and holds its shoulder in
  // place. A breath swells the chest forward and lifts it about that
  // shoulder, so the free side rises most. The free shoulder also comes
  // forward, which lets it rise while its elbow stays on the support.
  const pivot=brace ? brace.shoulder : camera(actor.ribs);
  const inhale=brace ? {lift:[0,-1.3,1.4],pitch:.032,yaw:-.012,roll:.0102} : {lift:[0,-4.9,1.7],pitch:-.013,yaw:0,roll:0};
  return ([pitch,yaw,roll,breath],pressure) => {
    // One thoracic frame carries both shoulders. Transfer a little weight
    // towards the supported side while reaching. The torso follows,
    // never leads, the eyes.
    const turned=brace ? {yaw:.055*yaw,roll:.003*pressure} : {yaw:.13*yaw,roll:.08*roll};
    const thorax=air => {
      const rotate=turn(inhale.pitch*air,turned.yaw+inhale.yaw*air,turned.roll+inhale.roll*air);
      const lifted=add(pivot,inhale.lift,air);
      return {rotate,lifted,carry:point => add(lifted,rotate(minus(point,pivot)))};
    };
    const {rotate:turnChest,lifted,carry}=thorax(breath);
    const chest=rigid(pivot,lifted,turnChest);
    // The neck takes up most of the breath, so the head stays calm.
    const root=thorax(headCarry*breath);
    const turnNeck=turn(pitch,yaw,roll);
    const rotate=v => root.rotate(turnNeck(v));
    const base=root.carry(neck);
    // Looking down the console, the neck inclines into the turn over
    // the fixed shoulder girdle. This carries the grip along its arc.
    if (brace) base[0]-=85*Math.sin(yaw);
    const pad=add(base,rotate(minus(contact,neck)));
    if (brace) {
      const {pad:seat,...reach}=supportedReach(raised,carry(raised.shoulder),contact,pad);
      const skull=rigid(contact,seat,rotate);
      const [upperBrace,lowerBrace]=solveArm(brace,carry(brace.shoulder),brace.wrist);
      return {skull,chest,...reach,upperBrace,lowerBrace};
    }
    const skull=rigid(neck,base,rotate);
    const wristTurn=turn(.34*pitch+.007*pressure,.40*yaw+.012*pressure,
      .55*roll-.009*pressure);
    const grip=v => turnChest(wristTurn(v));
    const hand=rigid(contact,pad,grip);
    const wrist=add(pad,grip(minus(raised.wrist,contact)));
    const [sleeve,forearm]=solveArm(raised,carry(raised.shoulder),wrist);
    return {skull,hand,sleeve,forearm,chest};
  };
}
