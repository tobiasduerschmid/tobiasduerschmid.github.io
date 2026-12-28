// The arms and hands of a builder: 25 bones on each side, posed from a few numbers between 0 and 1.
// assets/models/builder.json holds the bones of the right arm as they lie in the model; the left arm is its mirror picture.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const { sin, min, max } = Math;
const soft = t => { t = min(1, max(0, t)); return t*t*(3 - 2*t); };
const mix = (a, b, t) => a + (b - a)*t;
// At rest no two fingers are bent alike.
const own = [.72, 1.12, .84, 1.02, 1.25, .92];
const FINGERS = 6, SIDE = 25, X = new T.Vector3(1,0,0), Y = new T.Vector3(0,1,0), Z = new T.Vector3(0,0,1);

/** The turn that lays a bone ALONG a direction, with its back side towards BACK. */
function lying(along, back) {
  const z = new T.Vector3(...along).normalize(), y = new T.Vector3(...back);
  y.addScaledVector(z, -y.dot(z)).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z), y, z));
}
// Laid back along the body, on the way, and stretched forward. The upper arm bends towards its back side.
const upperArm = [lying([.04,-.15,.98],[-.96,.27,.05]), lying([.66,-.72,-.05],[-.1,.1,-1]), lying([.30,-.13,-.94],[-.25,.95,0])];
const atRest = lying([-.10,.07,.99],[-.60,-.80,0]), palmDown = lying([.14,.02,-1],[.10,1,0]);
const pressed = lying([.10,.96,-.26],[0,.24,.97]);

/** A soft way from the first turn to the last, past the middle one. */
function past(out, [from, by, to], t) {
  const first = from.clone().slerp(by, t), second = by.clone().slerp(to, t);
  return out.copy(first).slerp(second, t);
}

export function arms(bones) {
  const inModel = bones.map(({ at, axes }) => new T.Matrix4().makeBasis(...axes.map(a => new T.Vector3(...a))).setPosition(...at));
  const away = inModel.map(m => m.clone().invert());
  const local = bones.map(({ parent }, i) => parent < 0 ? inModel[i].clone() : away[parent].clone().multiply(inModel[i]));
  const home = local.map(m => new T.Quaternion().setFromRotationMatrix(m));
  // The angle at which each finger leaves the hand, seen from its back.
  const fanned = Array.from({ length:FINGERS }, (_, i) => {
    const out = new T.Vector3(0,0,1).applyQuaternion(home[3 + 3*i]);
    return Math.atan2(out.x, out.z);
  });
  const matrices = Array.from({ length:2*SIDE }, () => new T.Matrix4());
  const world = bones.map(() => new T.Matrix4()), flip = new T.Matrix4().makeScale(-1,1,1);
  const q = new T.Quaternion(), r = new T.Quaternion(), half = new T.Quaternion(), none = new T.Quaternion(), spin = new T.Matrix4();

  /** Turns bone I by Q and writes where it carries the skin: to SLOT, and the half turn to the slot before it. */
  function set(i, by, slot, halved) {
    const { parent } = bones[i];
    if (parent < 0) world[i].copy(local[i]); else world[i].multiplyMatrices(world[parent], local[i]);
    if (halved) matrices[slot - 1].copy(world[i]).multiply(spin.makeRotationFromQuaternion(half.copy(none).slerp(by, .5))).multiply(away[i]);
    world[i].multiply(spin.makeRotationFromQuaternion(by));
    matrices[slot].copy(world[i]).multiply(away[i]);
  }

  function arm(first, seconds, { reach, spread, point, palm }) {
    // Shoulder, elbow, wrist and the fingers one by one: each starts when the one before is on its way.
    const stage = (from, to) => soft((reach - from)/(to - from)), at = seconds + first*.21;
    past(q, upperArm, stage(0, .80)).multiply(r.setFromAxisAngle(X, .025*sin(.47*at) + .015*sin(.83*at)));
    set(0, q.premultiply(r.copy(home[0]).invert()), first + 2, true);
    const elbow = stage(0, .92), bend = mix(.46, .16, elbow) + 1.80*sin(Math.PI*elbow**.8) + .03*sin(.39*at + 1);
    // The elbow is a hinge across the upper arm.
    set(1, q.setFromAxisAngle(X, 1.28 - bend).multiply(home[1]).premultiply(r.copy(home[1]).invert()), first + 4, true);
    // At rest the palms lie under the belly. On the way a loose hand goes where the forearm points, and a stretched arm turns its palm down.
    q.setFromRotationMatrix(world[1]).multiply(r.setFromAxisAngle(X, .22));
    q.slerp(atRest, 1 - stage(.02, .42)).slerp(palmDown, stage(.40, .96)).slerp(pressed, palm);
    q.multiply(r.setFromAxisAngle(X, .06*sin(.53*at + 2))).multiply(r.setFromAxisAngle(Z, .05*sin(.31*at)));
    set(2, q.premultiply(r.setFromRotationMatrix(world[1]).multiply(home[2]).invert()), first + 6, true);
    for (let i = 0; i < FINGERS; i++) {
      const turn = (i*5) % FINGERS, open = stage(.36 + .05*turn, .80 + .04*turn);
      const idle = .5*sin(at*(.37 + .031*i) + 2.1*i) + .5*sin(at*(.61 - .027*i) + 4.7*i);
      const straight = i === 2 ? point : 0, curled = point - straight;
      const loose = mix(.18, .34, open) + .55*sin(Math.PI*open)*(1 - straight) + curled*.95 + .10*idle*(1 - straight);
      const fan = mix(.06, .86, open)*spread*(1 - .55*curled);
      for (let j = 0; j < 3; j++) {
        q.setFromAxisAngle(X, [.62, .86, .60][j]*loose*own[i]*(1 + .13*sin(2.7*i + j)) - (j ? .05 : .02));
        if (!j) q.premultiply(r.setFromAxisAngle(Y, -.90*fanned[i]*(1 - fan) + .035*idle));
        set(3 + 3*i + j, q, first + 7 + 3*i + j, false);
      }
    }
  }

  /** Solve a bent elbow to the wrist, then wrap each finger round the
   * vertical grip. A joint aims along the tangent to its own pad radius. */
  function hold({ wrist, pitch, offset, depth, radius }) {
    function aim(i, slot, direction, back) {
      const parent = bones[i].parent;
      if (parent < 0) r.copy(home[i]);
      else r.setFromRotationMatrix(world[parent]).multiply(home[i]);
      set(i, lying(direction, back).premultiply(r.invert()), slot, i < 3);
    }
    const reach = wrist.clone().sub(new T.Vector3(...bones[0].at));
    const length = reach.length(), axis = reach.clone().normalize();
    const along = (length*length + bones[0].long**2 - bones[1].long**2)/(2*length);
    const out = new T.Vector3(1,-.45,0);
    out.addScaledVector(axis,-out.dot(axis)).normalize();
    const upper = axis.multiplyScalar(along).addScaledVector(out, Math.sqrt(bones[0].long**2 - along**2));
    const fore = reach.sub(upper);
    aim(0, 2, upper, fore);
    aim(1, 4, fore, [1,.45,0]);
    aim(2, 6, Z.clone().negate().applyAxisAngle(X,-pitch), X);
    for (let i=0; i<FINGERS; i++) {
      const base = 3+3*i, root = new T.Vector3().setFromMatrixPosition(local[base]);
      let x = offset + root.y, z = depth - root.z;
      for (let j=0; j<3; j++) {
        const pad = radius + (j === 2 ? .009 : .012);
        const curl = j ? Math.acos(Math.min(1,pad/Math.hypot(x,z))) - Math.atan2(z,x) : 0;
        const outward = j ? 0 : root.x*2.3;
        const direction = new T.Vector3(0,Math.sin(outward),-Math.cos(outward)).applyAxisAngle(Y,curl);
        const back = X.clone().applyAxisAngle(Y,curl);
        x += direction.x*bones[base+j].long;
        z += direction.z*bones[base+j].long;
        aim(base+j, 7+3*i+j, direction.applyAxisAngle(X,-pitch), back.applyAxisAngle(X,-pitch));
      }
    }
  }

  /** Poses both arms. The left one is posed as a right arm, too, and mirrored at the end. */
  function pose(seconds, right, left, grip) {
    if (grip) {
      hold(grip);
      for (let i=1; i<SIDE; i++) matrices[SIDE+i].copy(matrices[i]);
    } else {
      arm(0, seconds, right);
      arm(SIDE, seconds, left);
    }
    for (let i = SIDE; i < 2*SIDE; i++) matrices[i].premultiply(flip).multiply(flip);
    matrices[0].identity();
    matrices[SIDE].identity();
  }
  return { matrices, pose };
}
