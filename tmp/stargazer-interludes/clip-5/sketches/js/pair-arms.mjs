// The arms and hands of a builder: 25 bones on each side, posed from a few numbers between 0 and 1.
// assets/models/builder.json holds the bones of the right arm as they lie in the model; the left arm is its mirror picture.
//
// A changed copy of clip 4's js/builder-arms.mjs. New here: an arm can have its hand at a given place, turned a given way, with every joint of every finger given ({ held }),
// so that two of them can hold hands (tools/models/pair_hands.py works the joints out on the very skins), and a child has short arms and round hands (FORM).
import * as T from '/three/three.module.js';

const { sin, min, max } = Math;
const soft = t => { t = min(1, max(0, t)); return t*t*(3 - 2*t); };
const mix = (a, b, t) => a + (b - a)*t;
// At rest no two fingers are bent alike.
const own = [.72, 1.12, .84, 1.02, 1.25, .92];
const FINGERS = 6, SIDE = 25, X = new T.Vector3(1,0,0), Y = new T.Vector3(0,1,0), Z = new T.Vector3(0,0,1);

// The thumb sockets are part of the rest mesh and its skeleton.
// Moving a base here would pull the skin away from the palm. Scale
// each link along its own axis, keeping the two sockets fixed.
const thumb = digit => digit === 0 || digit === 5;
const thumbExtent = new T.Vector3(1.30,1.26,.735);
const digitOf = i => Math.floor((i-3)/3);
const sideOf = digit => digit === 0 ? -1 : 1;

/** How the bones of a grown one are stretched across, in depth and along: ARM, FORE, PALM and FINGER. */
export const grownForm = { arm:[1,1,1], fore:[1,1,1], palm:[1,1,1], finger:[1,1,1] };
export const childForm = { arm:[1.16,1.16,.92], fore:[1.18,1.18,1], palm:[1.05,1.20,.92], finger:[1.12,1.12,.78] };

/** Every joint moves with the bone that carries it. The thumbs are shorter than the model has them. */
function stretch(local, form) {
  local.forEach((matrix, i) => {
    if (!i) return;
    const step = new T.Vector3().setFromMatrixPosition(matrix), by = i === 1 ? form.arm : i === 2 ? form.fore : (i-3)%3 === 0 ? form.palm : [1,1,1].fill((thumb(digitOf(i)) ? thumbExtent.z : 1)*form.finger[2]);
    matrix.setPosition(step.multiply(new T.Vector3(...by)));
  });
}

/** The turn that lays a bone ALONG a direction, with its back side towards BACK. */
function lying(along, back) {
  const z = new T.Vector3(...along).normalize(), y = new T.Vector3(...back);
  y.addScaledVector(z, -y.dot(z)).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z), y, z));
}
// Laid back along the body, on the way, and stretched forward. The upper arm bends towards its back side.
const upperArm = [lying([.04,-.15,.98],[-.96,.27,.05]), lying([.66,-.72,-.05],[-.1,.1,-1]), lying([.30,-.13,-.94],[-.25,.95,0])];
const atRest = lying([-.10,.07,.99],[-.60,-.80,0]), palmDown = lying([.14,.02,-1],[.10,1,0]);
const sweep = new T.Vector3(.66,.75,0).normalize();
const pressed = lying([.10,.96,-.26],[0,.24,.97]);

/** A soft way from the first turn to the last, past the middle one. */
function past(out, [from, by, to], t) {
  const first = from.clone().slerp(by, t), second = by.clone().slerp(to, t);
  return out.copy(first).slerp(second, t);
}

export function arms(bones, form = grownForm) {
  const shapeOf = i => { const by = new T.Vector3(...[form.arm, form.fore, form.palm][i] ?? form.finger); return i > 2 && thumb(digitOf(i)) ? by.multiply(thumbExtent) : by; };
  const shapes = bones.map((_, i) => shapeOf(i)), longs = bones.map(({ long }, i) => long*(i < 3 ? [form.arm, form.fore, form.palm][i][2] : 1));
  const inModel = bones.map(({ at, axes }) => new T.Matrix4().makeBasis(...axes.map(a => new T.Vector3(...a))).setPosition(...at));
  const away = inModel.map(m => m.clone().invert());
  const local = bones.map(({ parent }, i) => parent < 0 ? inModel[i].clone() : away[parent].clone().multiply(inModel[i]));
  // The observatory follows a single cast through childhood. Measure from
  // bind space every time, including a seek backwards across the growth.
  const young = form === childForm;
  const rest = young ? local.map(matrix => matrix.clone()) : null;
  let maturity = young ? 0 : 1;
  function grow(fraction) {
    if (!young || fraction === maturity) return;
    maturity = fraction;
    const lengths = {};
    for (const [bone, axes] of Object.entries(childForm)) {
      lengths[bone] = axes.map(value => mix(value, 1, fraction));
    }
    local.forEach((matrix, i) => {
      matrix.copy(rest[i]);
      shapes[i].copy(shapeOf(i)).lerp(thumb(digitOf(i)) && i > 2 ? thumbExtent : unit, fraction);
    });
    stretch(local, lengths);
    longs[0] = bones[0].long*lengths.arm[2];
    longs[1] = bones[1].long*lengths.fore[2];
  }
  const unit = new T.Vector3(1,1,1);
  stretch(local, form);
  const home = local.map(m => new T.Quaternion().setFromRotationMatrix(m));
  // The angle at which each finger leaves the hand, seen from its back.
  const fanned = Array.from({ length:FINGERS }, (_, i) => {
    const out = new T.Vector3(0,0,1).applyQuaternion(home[3 + 3*i]);
    return Math.atan2(out.x, out.z);
  });
  const matrices = Array.from({ length:2*SIDE }, () => new T.Matrix4());
  const world = bones.map(() => new T.Matrix4()), flip = new T.Matrix4().makeScale(-1,1,1);
  let twist = 0;
  const q = new T.Quaternion(), r = new T.Quaternion(), half = new T.Quaternion(), none = new T.Quaternion(), spin = new T.Matrix4();

  // The overhand clasp crosses a half turn. Stay on the same side of it
  // even on a random seek, distributing the roll over the two skin joints.
  const overhandShare = .44;
  /** Write the full turn to the joint and its partial turn to the preceding skin joint. */
  function set(i, by, slot, halved, overhand = false) {
    const { parent } = bones[i];
    if (parent < 0) world[i].copy(local[i]); else world[i].multiplyMatrices(world[parent], local[i]);
    if (halved) {
      if (overhand) {
        // Keep one hemisphere through 180 degrees. The shortest arc
        // would reverse the shoulder while the wrist is still planted.
        const sign = by.z < 0 ? -overhandShare : overhandShare;
        half.set(sign*by.x, sign*by.y, sign*by.z, 1 - overhandShare + sign*by.w).normalize();
      } else half.copy(none).slerp(by, .5);
      matrices[slot - 1].copy(world[i]).multiply(spin.makeRotationFromQuaternion(half)).scale(shapes[i]).multiply(away[i]);
    }
    world[i].multiply(spin.makeRotationFromQuaternion(by));
    // Keep joint frames orthogonal. Apply shape once in the bind frame,
    // so a child's bend never inherits shear from a shortened parent.
    matrices[slot].copy(world[i]);
    matrices[slot].scale(shapes[i]);
    matrices[slot].multiply(away[i]);
  }

  // Sweep out of the plane of the palm. Turn the sensitive surface
  // toward the four fingers before the two shorter joints flex. Each
  // thumb leads or follows its own side of the stroke.
  function oppose(first, digit, open, spread, point, palm, idle) {
    const base = 3+3*digit, slot = first+7+3*digit, side = sideOf(digit);
    const wide = open*spread*(1-.62*point);
    const close = .40+.33*(1-open)+.21*point+.09*idle;
    const swing = .56+.51*wide+.33*point+.064*idle;
    const tilt = (.25+.22*close-.13*wide)*(1-.62*palm);
    const roll = .59+.47*close-.21*wide-.19*palm;
    q.setFromAxisAngle(Y,side*swing).multiply(r.setFromAxisAngle(X,tilt));
    q.multiply(r.setFromAxisAngle(Z,-side*roll));
    set(base,q.premultiply(r.copy(home[base]).invert()),slot,false);
    const flex = close*(1-.5*palm);
    set(base+1,q.setFromAxisAngle(X,.78*flex-.17),slot+1,false);
    set(base+2,q.setFromAxisAngle(X,.58*flex-.22),slot+2,false);
  }

  function arm(first, seconds, { reach, spread, point, palm }) {
    // Shoulder, elbow, wrist and the fingers one by one: each starts when the one before is on its way.
    const stage = (from, to) => soft((reach - from)/(to - from)), at = seconds + first*.21;
    past(q, upperArm, stage(0, .80)).multiply(r.setFromAxisAngle(X, .025*sin(.47*at) + .015*sin(.83*at)));
    // Roll the elbow out from under the belly. Tip the whole chain
    // down and away from the crown until the fingers are past the nose.
    const out = stage(0, .20)*(1 - stage(.28, .61)), clear = stage(.22, .47)*(1 - stage(.50, .78));
    q.premultiply(r.setFromAxisAngle(Z, 1.08*out)).premultiply(r.setFromAxisAngle(sweep, -.55*clear));
    // The two folded palms travel on either side of the keel. Abduct
    // before unfurling, or the two webs cross as the elbows roll down.
    q.premultiply(r.setFromAxisAngle(Y, .23*(1 - stage(.096,.203))));
    // Leave room under a descending wing. The elbow leads the folded
    // fingers down about ten degrees, then releases as the arm opens.
    q.premultiply(r.setFromAxisAngle(X, .18*(1 - stage(.16,.29))));
    set(0, q.premultiply(r.copy(home[0]).invert()), first + 2, true);
    const elbow = stage(0, .92), bend = mix(.46, .16, elbow) + 1.80*sin(Math.PI*elbow**.8) + .03*sin(.39*at + 1);
    // The elbow is a hinge across the upper arm.
    set(1, q.setFromAxisAngle(X, 1.28 - bend).multiply(home[1]).premultiply(r.copy(home[1]).invert()), first + 4, true);
    // At rest the palms lie under the belly. On the way a loose hand goes where the forearm points, and a stretched arm turns its palm down.
    q.setFromRotationMatrix(world[1]).multiply(r.setFromAxisAngle(X, .22));
    // Turn toward the glass after the elbow has swung forward. Earlier,
    // the pressed pose can lie on the other side of a half turn.
    q.slerp(atRest, 1 - stage(.02, .42)).slerp(palmDown, stage(.40, .96)).slerp(pressed, palm*stage(.31, .73));
    q.multiply(r.setFromAxisAngle(X, .06*sin(.53*at + 2))).multiply(r.setFromAxisAngle(Z, .05*sin(.31*at)));
    set(2, q.premultiply(r.setFromRotationMatrix(world[1]).multiply(home[2]).invert()), first + 6, true);
    for (let i = 0; i < FINGERS; i++) {
      const turn = (i*5) % FINGERS, open = stage(.36 + .05*turn, .80 + .04*turn);
      const idle = .5*sin(at*(.37 + .031*i) + 2.1*i) + .5*sin(at*(.61 - .027*i) + 4.7*i);
      if (thumb(i)) {
        oppose(first,i,open,spread,point,palm,idle);
        continue;
      }
      const straight = i === 2 ? point : 0, curled = point - straight;
      const loose = mix(.18, .34, open) + .55*sin(Math.PI*open)*(1 - straight) + curled*.48 + .10*idle*(1 - straight);
      const fan = .17 + .83*mix(.06, .86, open)*spread*(1 - .55*curled);
      for (let j = 0; j < 3; j++) {
        q.setFromAxisAngle(X, [.62, .86, .60][j]*loose*own[i]*(1 + .13*sin(2.7*i + j)) - (j ? .05 : .02));
        if (!j) q.premultiply(r.setFromAxisAngle(Y, -.90*fanned[i]*(1 - fan) + .035*idle));
        set(3 + 3*i + j, q, first + 7 + 3*i + j, false);
      }
    }
  }

  function aim(i, slot, direction, back, overhand = false) {
    const parent = bones[i].parent;
    if (parent < 0) r.copy(home[i]);
    else r.setFromRotationMatrix(world[parent]).multiply(home[i]);
    set(i, lying(direction, back).premultiply(r.invert()), slot, i < 3, overhand);
  }

  /** Solve the elbow with the wrist planted. OUT: the side to which the elbow points. */
  function plant(first, wrist, side = [1,-.45,0], turn, overhand = false) {
    const reach = wrist.clone().sub(new T.Vector3(...bones[0].at));
    const length = T.MathUtils.clamp(reach.length(), Math.abs(longs[0]-longs[1])+.001, .995*(longs[0]+longs[1]));
    const axis = reach.lengthSq() > 1e-10 ? reach.clone().normalize() : Z.clone().negate();
    // Solve both links against the same reachable point. Using the raw
    // target for the forearm would move the wrist sideways at full reach.
    reach.copy(axis).multiplyScalar(length);
    const along = (length*length + longs[0]**2 - longs[1]**2)/(2*length);
    const out = new T.Vector3(...side);
    if (Math.abs(out.clone().normalize().dot(axis)) > .99999) out.copy(Math.abs(axis.x)<.8 ? X : Y);
    out.addScaledVector(axis,-out.dot(axis)).normalize();
    const upper = axis.multiplyScalar(along).addScaledVector(out, Math.sqrt(max(0, longs[0]**2 - along**2)));
    const fore = reach.sub(upper);
    aim(0, first+2, upper, fore, overhand);
    // Continue the upper arm's bend plane through the elbow before
    // distributing the wrist roll. A fixed world axis can invert the
    // elbow's half-turn skin when the forearm points along that axis.
    const back = turn ? upper.clone().negate() : new T.Vector3(1,.45,0);
    if (turn) {
      // Roll along the forearm, leaving the remaining turn for the wrist.
      const along_ = fore.clone().normalize(), own_ = back.clone().addScaledVector(along_, -back.dot(along_)).normalize(), wanted = new T.Vector3(0,1,0).applyQuaternion(turn);
      wanted.addScaledVector(along_, -wanted.dot(along_)).normalize();
      const principal = Math.atan2(own_.clone().cross(wanted).dot(along_), own_.dot(wanted));
      const angle = overhand && principal > 0 ? principal - 2*Math.PI : principal;
      back.copy(own_).applyAxisAngle(along_, (overhand ? overhandShare : .5)*angle);
      twist = angle;
    }
    aim(1, first+4, fore, back);
  }

  /** The pad is a rounded cap centred 7 mm short of the last bone's end
   * (builder_form.py). Bend the two hinges by the same angle. That gives
   * a quadratic in its cosine for the distance from knuckle to pad. The
   * knuckle supplies the remaining pitch and sideways motion. */
  function touch(first, { centre, pads }) {
    plant(first, centre.clone().addScaledVector(Z, bones[2].long));
    aim(2, first+6, [0,0,-1], Y);
    const start = new T.Vector3(), flat = new T.Vector3(), along = new T.Vector3(), back = new T.Vector3();
    const pinch = (a,b) => 1-soft((pads[a].distanceTo(pads[b])-.015)/.043);
    const top = pinch(0,1), bottom = pinch(4,5);
    for (let finger=0; finger<FINGERS; finger++) {
      const i=3+3*finger;
      start.setFromMatrixPosition(local[i]).applyMatrix4(world[2]);
      flat.subVectors(pads[finger],start);
      const length=flat.length(), edge=thumb(finger);
      flat.normalize();
      // The web can open in depth. Each thumb arches away from the
      // fingers and brings its pad inward. Roll the pad flat as it lands.
      const side=finger<3 ? 1 : -1;
      // As the outer pair close, bring their pads face to face. The
      // thumb sweeps out of the palm, the adjacent finger curls back.
      const close=finger<2 ? top : finger>3 ? bottom : 0;
      const lift=pads[finger].y-centre.y;
      const open=edge ? Math.atan(.42+.76*soft((lift+.10)/.078)) : 0;
      // The next two knuckles make room for the pinch while their
      // pads stay on the glass.
      const sweep=finger===2 ? .07*bottom-.14*top : finger===3 ? .14*bottom-.07*top : 0;
      const tilt=side*mix(open,edge ? 1.46 : -.44,close)+sweep;
      const arch = new T.Vector3(sin(tilt),Math.cos(tilt),0);
      arch.addScaledVector(flat,-flat.dot(arch)).normalize();
      const scale=edge ? thumbExtent.z : 1;
      const a=scale*bones[i].long, b=scale*bones[i+1].long, c=scale*(bones[i+2].long-.007);
      const h=b*(a+c), rest=(a-c)**2+b*b-length*length;
      const cosine=(-h+Math.sqrt(max(0,h*h-4*a*c*rest)))/(4*a*c);
      const curl=Math.acos(T.MathUtils.clamp(cosine,-1,1));
      const lead=Math.atan2(b*sin(curl)+c*sin(2*curl),a+b*Math.cos(curl)+c*Math.cos(2*curl));
      for (let j=0; j<3; j++) {
        const angle=j*curl-lead;
        along.copy(flat).multiplyScalar(Math.cos(angle)).addScaledVector(arch,-sin(angle));
        back.copy(flat).multiplyScalar(sin(angle)).addScaledVector(arch,Math.cos(angle));
        // Spread the axial turn over the chain so the last pad
        // settles without a sudden roll at the wrist or the nail.
        const turn = side*(edge ? .33 : -.34)*close;
        if (turn) back.applyAxisAngle(along,turn*(j+1)/3);
        aim(i+j,first+7+3*finger+j,along,back);
      }
    }
  }

  /** Wrap each finger round the vertical grip. A joint aims along the
   * tangent to its own pad radius. */
  function hold({ wrist, pitch, offset, depth, radius }) {
    plant(0, wrist);
    aim(2, 6, Z.clone().negate().applyAxisAngle(X,-pitch), X);
    for (let i=0; i<FINGERS; i++) {
      const base = 3+3*i, root = new T.Vector3().setFromMatrixPosition(local[base]);
      let x = offset + root.y, z = depth - root.z;
      const edge = thumb(i), sign = edge ? -1 : 1;
      for (let j=0; j<3; j++) {
        const pad = radius + (edge ? [.018,.014,.011] : [.014,.012,.009])[j];
        // There are two tangents from each knuckle to the cylinder.
        // The thumbs pass BEHIND it, countering the four fingers in front.
        const angle = !edge && !j ? 0 : Math.atan2(z,x)-sign*Math.acos(Math.min(1,pad/Math.hypot(x,z)));
        const outward = j ? 0 : root.x*(edge ? 6 : 1.1);
        const direction = new T.Vector3(sign*Math.sin(angle)*Math.cos(outward),Math.sin(outward),-sign*Math.cos(angle)*Math.cos(outward));
        const back = new T.Vector3(Math.cos(angle),edge ? sideOf(i)*[1.05,.32,0][j] : 0,Math.sin(angle));
        // Distribute the roll along the thumb as it reaches behind
        // the handle. The last pad keeps its full inward turn.
        if (edge && j<2) back.applyAxisAngle(direction,sideOf(i)*[1.13,.48][j]);
        const length = bones[base+j].long*(edge ? thumbExtent.z : 1);
        x += direction.x*length;
        z += direction.z*length;
        aim(base+j, 7+3*i+j, direction.applyAxisAngle(X,-pitch), back.applyAxisAngle(X,-pitch));
      }
    }
  }

  /** The hand at WRIST (a place in the axes of the body), turned by TURN (its x across, y the back of the hand, z towards the fingers), every joint of FINGERS as pair_hands.py found it:
   *  a finger has its spread and the bend of three joints, a thumb its swing, tilt and roll and the bend of two. For a left arm all of this is given as for its mirror picture. */
  function held(first, { wrist, turn, fingers, out, overhand }) {
    plant(first, wrist, out, turn, overhand);
    r.setFromRotationMatrix(world[1]).multiply(home[2]);
    set(2, q.copy(turn).premultiply(r.invert()), first + 6, true);
    fingers.forEach((bend, digit) => {
      const base = 3 + 3*digit, slot = first + 7 + 3*digit;
      if (thumb(digit)) {
        const side = sideOf(digit);
        q.setFromAxisAngle(Y, side*bend[0]).multiply(r.setFromAxisAngle(X, bend[1])).multiply(r.setFromAxisAngle(Z, -side*bend[2]));
        set(base, q.premultiply(r.copy(home[base]).invert()), slot, false);
      } else set(base, q.setFromAxisAngle(Y, bend[0]).multiply(r.setFromAxisAngle(X, bend[1])), slot, false);
      set(base + 1, q.setFromAxisAngle(X, bend.at(-2)), slot + 1, false);
      set(base + 2, q.setFromAxisAngle(X, bend.at(-1)), slot + 2, false);
    });
  }

  /** Poses both arms. The left one is posed as a right arm, too, and mirrored at the end. */
  function pose(seconds, right, left, grip) {
    if (grip) {
      hold(grip);
      for (let i=1; i<SIDE; i++) matrices[SIDE+i].copy(matrices[i]);
    } else {
      if (right.held) held(0, right.held); else arm(0, seconds, right);
      if (left.held) held(SIDE, left.held);
      else if (left.touch) touch(SIDE, left.touch);
      else arm(SIDE, seconds, left);
    }
    for (let i = SIDE; i < 2*SIDE; i++) matrices[i].premultiply(flip).multiply(flip);
    matrices[0].identity();
    matrices[SIDE].identity();
  }
  return { matrices, pose, grow, get twist() { return twist; }, get reach() { return longs[0] + longs[1]; }, shoulder:new T.Vector3(...bones[0].at) };
}
