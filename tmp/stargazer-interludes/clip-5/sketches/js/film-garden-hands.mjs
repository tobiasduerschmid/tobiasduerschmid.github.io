// Hands that lie on something: a stem, the sand, a bowl, a bite of fruit.
// A scene says where the thing is and how the hand lies there. This module
// finds the wrist, in the way pair-arms.mjs wants it for `held`.
import * as T from '/three/three.module.js';
import {vec} from './film-forms.mjs';

// PAD: the place of the hand that touches, measured from the wrist: across, out
// of the back of the hand, towards the fingers. A finger has its spread and the
// bend of three joints, a thumb its swing, tilt and roll and the bend of two.
const shapes={
  // The four long fingers go round a stem as thick as two of them, the thumbs close from the other side.
  stem:{pad:[0,-.052,.155],out:[1,-.7,.2],
    fingers:[[.72,.47,.91,.70,.54],[.17,.30,.86,.72],[.10,.34,.92,.78],[-.10,.32,.90,.76],[-.20,.29,.82,.70],[.75,.48,.91,.70,.54]]},
  flat:{pad:[0,-.034,.18],out:[1,.5,.3],
    fingers:[[1.18,.10,.62,.09,.12],[-.30,.05,.07,.06],[-.10,.04,.06,.05],[.10,.04,.06,.05],[.30,.06,.08,.06],[1.18,.10,.62,.09,.12]]},
  // Palm up under something round.
  bowl:{pad:[0,-.045,.16],out:[1,-.84,.43],
    fingers:[[1.02,.16,.62,.22,.2],[-.24,.20,.24,.22],[-.08,.16,.22,.2],[.08,.16,.22,.2],[.24,.20,.24,.22],[1.02,.16,.62,.22,.2]]},
  // The tips meet round a bite.
  bite:{pad:[0,-.105,.262],out:[1,-.6,.1],
    fingers:[[.52,.58,.86,.46,.34],[.10,.62,.52,.36],[.05,.58,.50,.34],[-.05,.58,.50,.34],[-.10,.62,.52,.36],[.52,.58,.86,.46,.34]]}
};

const mirrored=({x,y,z,w})=>new T.Quaternion(x,-y,-z,w);

/** The hand of SIDE (1 right, -1 left) of ONE on the place AT, with the fingers ALONG and the back of the hand
 *  towards BACK, all in the space in which ONE stands. Call it after the body has been placed. */
export function handOn({root},side,kind,{at,along,back}){
  const {pad,out,fingers}=shapes[kind];
  const y=vec(...back).normalize(),z=vec(...along).addScaledVector(y,-vec(...along).dot(y)).normalize();
  const frame=new T.Matrix4().makeBasis(y.clone().cross(z),y,z);
  const inside=root.quaternion.clone().invert();
  let turn=inside.clone().multiply(new T.Quaternion().setFromRotationMatrix(frame));
  const wrist=vec(...at).sub(root.position).applyQuaternion(inside).divide(root.scale);
  // The left arm is posed as a right one and mirrored in the end.
  if(side<0){wrist.x*=-1;turn=mirrored(turn);}
  wrist.sub(vec(...pad).applyQuaternion(turn));
  return {wrist,turn,out,fingers:fingers.map(row=>row.slice())};
}

/** Where the hand hangs that has nothing to do. */
export function idle(t=0){
  return {wrist:vec(.40,-.44+.02*Math.sin(.9*t),-.22+.02*Math.sin(.7*t+1)),out:[1,-.84,.43],
    turn:new T.Quaternion().setFromEuler(new T.Euler(1.71,.73,.62,'YXZ')),
    fingers:[[.85,.27,.78,.24,.17],[.34,.15,.48,.31],[.16,.1,.37,.26],[-.13,.11,.42,.27],[-.35,.17,.55,.35],[.88,.32,.79,.23,.16]]};
}

/** From the hand A to the hand B. The way in between bows outward, so that no elbow snaps over. */
export function between(a,b,share){
  if(share<=0)return a;
  if(share>=1)return b;
  const wrist=a.wrist.clone().lerp(b.wrist,share);
  wrist.x+=.10*Math.sin(Math.PI*share);
  return {wrist,turn:a.turn.clone().slerp(b.turn,share),
    out:a.out.map((v,i)=>v+(b.out[i]-v)*share),
    fingers:a.fingers.map((row,i)=>row.map((v,j)=>v+(b.fingers[i][j]-v)*share))};
}

/** Brings the body so near that an arm with HELD still has a bend in its elbow. Returns whether it had to move. */
export function comeCloser({root,limbs},side,held){
  const way=held.wrist.clone().sub(limbs.shoulder), far=way.length()-.94*limbs.reach;
  if(far<=0)return false;
  way.setLength(far);
  way.x*=side;
  root.position.add(way.multiply(root.scale).applyQuaternion(root.quaternion));
  root.updateMatrix();
  return true;
}

/** Where a point given from the wrist of HELD is, in the space in which ONE stands. */
export function fromWrist({root},side,held,point){
  const at=vec(...point).applyQuaternion(held.turn).add(held.wrist);
  at.x*=side;
  return at.multiply(root.scale).applyQuaternion(root.quaternion).add(root.position);
}
/** The bite between the finger tips, or whatever else a hand of this KIND holds. */
export const heldIn=(one,side,kind,held)=>fromWrist(one,side,held,shapes[kind].pad);
