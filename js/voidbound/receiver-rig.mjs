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
  // With one arm almost straight against the desk the shoulders bear
  // weight. Inhale around the shoulder line so the chest expands below
  // it without driving the supporting arm through full extension.
  const ribs=brace ? add(raised.shoulder,minus(brace.shoulder,raised.shoulder),.5) : camera(actor.ribs);
  return ([pitch,yaw,roll,breath],pressure) => {
    // One thoracic frame carries the root of the neck and both
    // shoulders. Transfer a little weight towards the supported side
    // while reaching. The torso follows, never leads, the eyes.
    const turnChest=brace ? turn(.016*breath,.055*yaw,.003*pressure)
                          : turn(-.013*breath,.13*yaw,.08*roll);
    const lifted=add(ribs,brace ? [0,-.8,1.1] : [0,-3.7,1.4],breath);
    const carry=point => add(lifted,turnChest(minus(point,ribs)));
    const chest=rigid(ribs,lifted,turnChest);
    const turnNeck=turn(pitch,yaw,roll);
    const rotate=v => turnChest(turnNeck(v));
    const base=carry(neck);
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
    const pivot=turn(.34*pitch+.007*pressure,.40*yaw+.012*pressure,
      .55*roll-.009*pressure);
    const grip=v => turnChest(pivot(v));
    const hand=rigid(contact,pad,grip);
    const wrist=add(pad,grip(minus(raised.wrist,contact)));
    const [sleeve,forearm]=solveArm(raised,carry(raised.shoulder),wrist);
    return {skull,hand,sleeve,forearm,chest};
  };
}
