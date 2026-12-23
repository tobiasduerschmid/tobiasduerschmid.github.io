import { headCarry, neckShare } from '../face-engine/pose-units.mjs';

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
const span = v => Math.hypot(...v);
const unit = v => v.map(x => x/span(v));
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

// A turn about one axis (Rodrigues' formula). Y points down, so a positive
// angle about X lifts the chin, about Y it turns the front to the right of
// the picture, and about Z it tips the head to the right.
function about(axis,angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return v => add(add(v.map(x => c*x),cross(axis,v),s),axis,(1-c)*dot(axis,v));
}

// A nod, then a turn, then a tilt, in radians about three axes of the body.
function turned({ right, down, front },{ nod = 0, turn = 0, tilt = 0 },share = 1) {
  const steps = [about(right,-share*nod),about(down,share*turn),about(front,share*tilt)];
  return v => steps.reduce((point,step) => step(point),v);
}
const upright = { right:axes[0], down:axes[1], front:axes[2] };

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
  const axis=unit(reach), distance=span(reach);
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

const arm = ({shoulder,elbow,wrist}) =>
  ({ shoulder:camera(shoulder), elbow:camera(elbow), wrist:camera(wrist) });

// The head turns on two joints: a third of every angle at the foot of the
// neck, the whole of it under the skull. LEVEL turns both with the trunk, and
// FOOT is where the trunk has taken the foot. GRIP is where a rest point of
// the head arrives.
function onNeck({ base, atlas, ...body },pose,foot,level) {
  const lower=turned(body,pose,neckShare), upper=turned(body,pose);
  const top=add(foot,level(lower(minus(atlas,base))));
  return {
    neck:rigid(base,foot,v => level(lower(v))),
    skull:rigid(atlas,top,v => level(upper(v))),
    grip:point => add(top,level(upper(minus(point,atlas)))),
  };
}

// The chest on a trunk that PLACE and ROTATE carry. A breath swells it about
// PIVOT: at a full one, `lift` moves the pivot and the angles turn the ribs.
// The spine rises less than the ribs before it. The neck lets only a part of
// that reach the head and keeps it level.
function breathing(pivot,{ lift, spine, ...angles },air,place,rotate) {
  const swell=turned(upright,angles,air), lifted=add(pivot,lift,air);
  const chest=point => place(add(lifted,swell(minus(point,pivot))));
  return { chest, bone:rigid([0,0,0],chest([0,0,0]),v => rotate(swell(v))),
    neckAt:point => place(add(point,spine,headCarry*air)) };
}

// Someone whose raised arm hangs free. The trunk follows a small part of
// each turn of the head, never leading the eyes.
function standing(actor) {
  const contact=camera(actor.tip), raised=arm(actor), ribs=camera(actor.ribs);
  const inhale={ lift:[0,-4.9,1.7], nod:.013, spine:[0,-3.6,0] };
  return pose => {
    const { breath, nod, turn, tilt, press = 0 }=pose;
    const trunk=turned(upright,{ turn:.13*turn, tilt:.08*tilt });
    const { chest, bone, neckAt }=breathing(ribs,inhale,breath,point => add(ribs,trunk(minus(point,ribs))),trunk);
    const { skull, neck, grip }=onNeck(actor.neck,pose,neckAt(actor.neck.base),trunk);
    const wristTurn=turned(upright,{ nod:.34*nod-.007*press, turn:.4*turn-.012*press, tilt:.55*tilt-.009*press });
    const onEar=v => trunk(wristTurn(v)), pad=grip(contact);
    const wrist=add(pad,onEar(minus(raised.wrist,contact)));
    const [sleeve,forearm]=solveArm(raised,chest(raised.shoulder),wrist);
    return { skull, neck, chest:bone, sleeve, forearm, hand:rigid(contact,pad,onEar) };
  };
}

// Someone who leans on one straight arm and holds the boom of the headset with
// the other. The palm stays on the console, and the trunk sways over the hips
// between two shoulders that move less than the ribs.
//
// No bone changes its length, and none seems to: a forearm that tilts towards
// the camera and back looks as if it stretched. So the raised arm goes along
// with the headset as a whole. Its elbow is free. Only across the forearm it
// lags behind, because there the arm can swing without looking shorter.
function leaning(actor) {
  const contact=camera(actor.tip), raised=arm(actor), brace=arm(actor.brace);
  const hips=camera(actor.hips);
  const hand=minus(raised.wrist,contact), forearm=minus(raised.elbow,raised.wrist);
  const upperArm=minus(raised.shoulder,raised.elbow), across=unit([forearm[1],-forearm[0],0]);
  // A breath swells the chest about the shoulder that the arm holds.
  const inhale={ lift:[0,-1.3,1.4], nod:-.032, turn:.012, tilt:.0102, spine:[0,-2.4,0] };
  const straight=span(minus(brace.elbow,brace.shoulder))+span(minus(brace.wrist,brace.elbow));
  return pose => {
    const { breath, lean, twist, sway, sink = 0, late = pose }=pose;
    const trunk=turned(upright,{ nod:lean, turn:twist, tilt:sway });
    const { chest, bone, neckAt }=breathing(brace.shoulder,inhale,breath,
      point => add(add(hips,trunk(minus(point,hips))),[0,sink,0]),trunk);
    // The neck takes up half of what the trunk leans, so that the head stays
    // calm over a moving body.
    const calm=turned(upright,{ nod:lean, turn:twist, tilt:sway },.5), foot=neckAt(actor.neck.base);
    const { skull, neck, grip }=onNeck(actor.neck,pose,foot,calm);
    // The straight arm carries the trunk and hardly moves. Its shoulder blade
    // glides over the ribs while they breathe and lean.
    const wanted=minus(add(brace.shoulder,minus(chest(brace.shoulder),brace.shoulder),.2),brace.wrist);
    const held=add(brace.wrist,wanted,Math.min(1,.9985*straight/span(wanted)));
    const [upperBrace,lowerBrace]=solveArm(brace,held,brace.wrist);

    // How far the slower arm has followed the boom. The fingers meet the boom
    // where one sees it, at a depth of their own.
    const way=minus(onNeck(actor.neck,late,foot,calm).grip(contact),contact);
    const boom=grip(contact), depth=contact[2]+way[2];
    const fingers=[...[0,1].map(i => focus[i]+(boom[i]-focus[i])*(lens-depth)/(lens-boom[2])),depth];
    // The hand turns a little with the boom. When her chin goes down, it presses on
    // the hand from above: the wrist gives way to the outside, and the elbow comes
    // closer to the trunk.
    const { nod, turn, tilt }=late, onHand=turned(upright,{ nod:.2*nod, turn:.2*turn, tilt:.3*tilt+.35*nod });
    const wrist=add(fingers,onHand(hand));
    const towards=(joint,bone,wish) => add(joint,unit(minus(wish,joint)),span(bone));
    const elbow=towards(wrist,forearm,add(add(raised.elbow,way),across,120*nod-.65*dot(way,across)));
    // The shoulder girdle hangs between the ribs and the arm.
    const girdle=add(chest(raised.shoulder),minus(add(raised.shoulder,way),chest(raised.shoulder)),.5);
    const shoulder=towards(elbow,upperArm,girdle);
    return { skull, neck, chest:bone, upperBrace, lowerBrace,
      hand:rigid(contact,fingers,onHand),
      forearm:rigid(raised.wrist,wrist,swing(forearm,minus(elbow,wrist))),
      sleeve:rigid(raised.elbow,elbow,swing(upperArm,minus(shoulder,elbow))) };
  };
}

// The bones of a figure in a pose. `nod`, `turn` and `tilt` move the head
// against the body: chin down, to the right and tipped to the right, in
// radians. `breath` is 0 at rest. A leaning figure also has `lean`, `twist`
// and `sway` for the trunk, `sink`, the pixels by which the shoulders drop, and
// `late`, the pose of the head that its raised arm has reached so far. `press`
// is the pressure of a free finger on the earpiece.
export const receiverRig = actor => (actor.brace ? leaning : standing)(actor);
