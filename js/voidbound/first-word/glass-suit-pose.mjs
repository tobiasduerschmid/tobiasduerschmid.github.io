// How somebody in a suit stands: from a few wishes, such as where the feet are and what a hand holds, to the frames of all bones
// and the bends of all limbs, in metres. A frame is three directions: right, up and ahead.
import { bones, gripAt, hipAt, lampFront, shoulderAt, waist } from './glass-suit-shape.mjs';
import { cross, dot, long, lowest, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';
import { swung } from './archive-suit-frames.mjs';

export { unit };
/** The place P, given in a FRAME that begins at FROM. */
const out = (frame, from, p) => plus(from, through(frame, p));
/** The frame that looks AHEAD, with its right as near to RIGHT as that allows. */
const facing = (ahead, right) => {
  const a = unit(ahead), r = unit(plus(right, a, -dot(right, a)));
  return [r, cross(a, r), a];
};
/** A frame turned to the right, then bowed ahead, then tipped to its right side, all in radians. */
export function turned(yaw, bow = 0, tip = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cb = Math.cos(bow), sb = Math.sin(bow), ct = Math.cos(tip), st = Math.sin(tip), ux = sy*sb, uz = cy*sb;
  return [[cy*ct-ux*st, -cb*st, -sy*ct-uz*st], [ux*ct+cy*st, cb*ct, uz*ct-sy*st], [sy*cb, -sb, cy*cb]];
}

/** A frame rolled around its way up, its right towards its ahead. */
const rolled = ([right, up, ahead], roll) => roll ? [plus(scaled(right, Math.cos(roll)), ahead, Math.sin(roll)), up, plus(scaled(ahead, Math.cos(roll)), right, -Math.sin(roll))] : [right, up, ahead];
/** And back: the three angles that `turned` takes for this frame. */
export function anglesOf([, up, ahead]) {
  const yaw = Math.atan2(ahead[0], ahead[2]), bow = -Math.asin(Math.max(-1, Math.min(1, ahead[1]))), [right, straight] = turned(yaw, bow);
  return [yaw, bow, Math.atan2(dot(up, right), dot(up, straight))];
}

// Of somebody 1.75 m tall. The shoulder and the neck are given from the hips, as in glass-suit-shape.mjs.
/** A wrist in a glove under pressure bends no farther than this. */
const mostBend = 38*Math.PI/180;
const thigh = .415, shin = .412, upperArm = .282, forearmLong = .262, hipsHigh = .938, soleLow = .095;
const neckAt = .505;

/** The frame of the chest, and from the hips where it begins, where the neck and the two shoulders are, and the way up through the neck, for somebody 1.75 m tall whose trunk is bowed, twisted and tipped as `posed` has it. */
export function trunkOver({ bow = 0, twist = 0, tip = 0, broad = 1 }) {
  const chestFrame = turned(twist, bow, tip), chest = plus(scaled(turned(.35*twist, .30*bow)[1], waist), chestFrame[1], -waist), at = p => plus(chest, through(chestFrame, p));
    return { chest:chestFrame, from:chest, neck:at([0, neckAt, 0]), up:chestFrame[1], shoulders:[-1, 1].map(side => at([side*shoulderAt[0]*broad, shoulderAt[1], shoulderAt[2]])) };
}
/** Which way the forearm goes for somebody 1.75 m tall whose elbow points towards POLE. */
export const forearmOf = (shoulder, wrist, pole) => { const { b, c } = bent(shoulder, wrist, upperArm, forearmLong, pole); return unit(plus(c, b, -1)); };

/**
 * From this share of its length on a limb resists being stretched, more and more, and it never gets nearer to its end than the second share. Without that its joint would snap when it comes near to
 * being straight.
 */
const resists = .935, almost = .060;
/** Where a limb bends that goes from A to B: towards POLE. It never becomes quite straight, because a suit under pressure does not. */
function bent(a, b, upper, lower, pole, pinned = false) {
  const way = plus(b, a, -1), long = upper+lower, share = Math.hypot(...way)/long, axis = unit(way);
  const reach = long*(pinned ? Math.min(.997, share) : share < resists ? share : resists+almost*(1-Math.exp((resists-share)/almost)));
  const along = (reach*reach+upper*upper-lower*lower)/(2*reach), aside = Math.sqrt(Math.max(0, upper*upper-along*along)), towards = unit(plus(pole, axis, -dot(pole, axis)));
  return { a, b:plus(plus(a, axis, along), towards, aside), c:plus(a, axis, reach), pole:towards };
}

/** Make contact with a solid object after the motion solve. Retain the
 * measured lengths and bend plane, even when the target is out of reach. */
export function pinLimb([root, joint, end, bend], target) {
  const upper = Math.hypot(...plus(joint, root, -1)), lower = Math.hypot(...plus(end, joint, -1));
  const { a, b, c, pole } = bent(root, target, upper, lower, bend, true);
  return [a, b, c, pole];
}

/** An arm carried by the chest, with an optional hand to catch. Move the
 * elbow hinge with the shoulder, then turn the hand about the forearm.
 * Blending two elbow targets in space can put the elbow through the arm
 * and exchange its inner and outer sides as the two targets cross. */
function reaching(shoulder, axes, side, size, { sweep, contact }) {
  const [lift, spread, bend, turn, roll] = sweep.map(a => a*Math.PI/180);
  const [right, up, forward] = axes;
  const rotated = (v, axis, angle) => plus(scaled(v, Math.cos(angle)), cross(axis, v), side*Math.sin(angle));
  const outwards = rotated(forward, up, spread);
  const free = plus(scaled(up, -Math.cos(lift)), outwards, Math.sin(lift));
  const upper = upperArm*size, lower = forearmLong*size;
  const span = Math.sqrt(upper*upper+lower*lower+2*upper*lower*Math.cos(bend));
  const share = contact?.share ?? 0;
  const aim = share ? plus(contact.at, shoulder, -1) : free;
  const way = unit(mixed(free, unit(aim), share));
  const wrist = plus(shoulder, way, span+share*(long(aim)-span));
  // Carry the plane of a curl with its thumb up from the resting arm
  // to this direction. There is only one bend in that plane.
  const across = rotated(swung(right, scaled(up, -1), way), way, turn);
  const arm = bent(shoulder, wrist, upper, lower, cross(across, way), true);
  const fore = unit(plus(arm.c, arm.b, -1));
  const back = rotated(scaled(across, side), fore, roll);
  if (!share) return { arm, frame:facing(fore, cross(back, fore)) };
  const fingers = unit(mixed(fore, contact.ahead, share));
  const glove = mixed(back, contact.back, share);
  return { arm, frame:facing(fingers, cross(glove, fingers)) };
}
/** How much of the way of a lamp may go along the forearm: the sine of the bend of the wrist. */
const mostAlong = .50;
/**
 * The way of a lamp as near to AIM as a hand can turn it at the end of a FOREARM. A lamp lies across the hand, so it never points along the forearm. Where it would, it gives way upwards, to where the
 * thumb is. The limit is reached softly.
 */
function besideTheArm(aim, forearm, up) {
  const along = dot(aim, forearm), kept = mostAlong*Math.tanh(along/mostAlong), thumb = plus(up, forearm, -dot(up, forearm));
  return plus(scaled(unit(plus(plus(aim, forearm, -along), thumb, .8*Math.abs(along-kept))), Math.sqrt(1-kept*kept)), forearm, kept);
}

/** The left hand around the handle of the lamp, whose front glass is AT a place and which points along AIM, for an arm that comes from ELBOW. */
function holding({ at, aim }, elbow, size) {
  const handle = plus(at, aim, -lampFront*size), right = scaled(aim, -1), frame = facing(plus(handle, elbow, -1), right);
  // The hand can turn around the handle, but not tip away from it.
  const ahead = unit(cross(right, frame[1]));
  const hand = [right, cross(ahead, right), ahead];
  return { hand, wrist:out(hand, handle, scaled(gripAt, -size)), lamp:{ frame:facing(aim, ahead), origin:handle } };
}

/**
 * The hand around a LAMP for an arm from a SHOULDER whose elbow may go around, by some degrees from where POLE points, until the wrist bends as little as it can. A lamp lies across the hand, so the forearm has to come from its
 * side. It answers with the grip of `holding` and the way of the elbow.
 */
function aroundLamp(lamp, shoulder, pole, size, around = 0) {
  const axis = unit(plus(lamp.at, shoulder, -1)), side = cross(axis, pole);
  function grips(turned_) {
    const elbowTo = plus(scaled(pole, Math.cos(turned_)), side, Math.sin(turned_));
    // The hand goes on where the forearm comes from, and that depends on the hand. Three times is near enough.
    let grip = holding(lamp, shoulder, size), arm;
    for (let n = 0; n < 3; n++) { arm = bent(shoulder, grip.wrist, upperArm*size, forearmLong*size, elbowTo); grip = holding(lamp, arm.b, size); }
    return { ...grip, elbowTo, bend:Math.acos(Math.max(-1, Math.min(1, dot(grip.hand[2], unit(plus(arm.c, arm.b, -1)))))) };
  }
  // It looks for that place only near AROUND, because there may be two good ones, and an elbow does not leap from the one to the other.
  const strain = angle => grips(angle).bend**2+.55*(angle-around)**2, step = 8*Math.PI/180;
  return grips(lowest(strain, around, step));
}
/** A way that rises by no less and no more than so many degrees. */
function levelled([x, y, z], within = [-90, 90]) {
  const rises = Math.min(within[1], Math.max(within[0], Math.asin(y)*180/Math.PI))*Math.PI/180, level = Math.hypot(x, z) || 1;
  return [x/level*Math.cos(rises), Math.sin(rises), z/level*Math.cos(rises)];
}
/** All the numbers of a LIST in a row. THREES tells for each thing in it which lists of three numbers it gives. */
function inARow(list, threes) {
  const row = [];
  for (const one of list) for (const three of threes(one)) row.push(three[0], three[1], three[2]);
  return row;
}
/**
 * The pose of somebody. AT is the ground between the feet, YAW the way they face. SIZE is 1 for 1.75 m, and BROAD how wide they are for that. HIPS says how far the hips are moved to the
 * right, lowered, and moved ahead. BOW, TWIST and TIP bend the trunk, and ROLL turns the chest around its own length, the right shoulder ahead: that is how somebody on all fours gets an arm down to the floor. GAZE is the way of the visor: yaw and how far down, or { place, within }, which they look at, but never farther down or up than so many degrees,
 * because a helmet does not tip. FEET are left and right: { at:[right, ahead], turn, high, heel, knee }, where `knee` is the way to which the knee bends, if that is not where the foot points. HANDS
 * are left and right: STANDING is a lamp { at, aim } that nobody holds. { lamp:{ at, aim }, pole, around } for the left hand with the lamp, whose elbow goes AROUND by so many radians from where POLE points, { at, pole, lampAlong } for a left hand at a place with a lamp that
 * points along a way as well as the wrist lets it, or { at:[right, up, ahead], ahead, back, pole, grips } from the ground between the feet, where `grips` is how far ahead of the wrist something is
 * held, where `back` is the way of the back of the hand.
 */
export function posed({ at:[x, z], yaw, standing, size = 1, broad = 1, hips = [0, 0, 0], sway = 0, bow = 0, twist = 0, tip = 0, roll = 0, gaze, feet, hands }) {
  const ground = [x, 0, z], stance = turned(yaw), long = size, wide = size*broad, here = p => out(stance, ground, scaled(p, size)), towards = p => out(stance, [0, 0, 0], p);
  const pelvis = here([hips[0], hipsHigh-hips[1], hips[2]]), pelvisFrame = turned(yaw+.35*twist, .30*bow, sway);
  const waistAt = out(pelvisFrame, pelvis, [0, waist*long, 0]), chestFrame = rolled(turned(yaw+twist, bow, tip), roll), chest = out(chestFrame, waistAt, [0, -waist*long, 0]);
  const neck = out(chestFrame, chest, [0, neckAt*long, 0]), seen = gaze.place && levelled(unit(plus(gaze.place, plus(neck, chestFrame[1], .10*long), -1)), gaze.within);
  const head = { frame:seen ? facing(seen, cross(chestFrame[1], seen)) : turned(...gaze), origin:neck };
  const placed = [], limbs = [], sides = [-1, 1];
  let held;

  const arms = sides.map((side, i) => {
    const wish = hands[i], shoulder = out(chestFrame, chest, [side*shoulderAt[0]*wide, shoulderAt[1]*long, shoulderAt[2]*long]);
    if (wish.sweep) {
      const { arm, frame } = reaching(shoulder, chestFrame, side, size, wish);
      placed[i ? bones.rightHand : bones.leftHand] = { frame, origin:arm.c };
      return arm;
    }
    let frame, wrist, pole = towards(wish.pole);

    if (wish.lampAlong) {
      // The arm is held as it is, and the lamp turns in the hand only as far as the wrist lets it.
      const { b:elbow, c } = bent(shoulder, here(wish.at), upperArm*size, forearmLong*size, towards(wish.pole)), forearm = unit(plus(c, elbow, -1)), aim = besideTheArm(towards(wish.lampAlong), forearm, chestFrame[1]), right = scaled(aim, -1), ahead = unit(plus(forearm, right, -dot(forearm, right)));
      wrist = here(wish.at);
      frame = [right, cross(ahead, right), ahead];
      const handle = out(frame, c, scaled(gripAt, size));
      placed[bones.lamp] = { frame:facing(aim, ahead), origin:handle };
      held = { at:plus(handle, aim, lampFront*size), aim };
    } else if (wish.lamp) {
            const grip = aroundLamp(wish.lamp, shoulder, towards(wish.pole), size, wish.around);
      pole = grip.elbowTo;
      frame = grip.hand;
      wrist = grip.wrist;
      placed[bones.lamp] = grip.lamp;
    } else {
      const back = towards(wish.back);
      let ahead = unit(towards(wish.ahead));
      wrist = here(wish.at);
      if (wish.grips) {
        // Where the palm is stays as it is. The hand turns around it until the wrist bends no more than it can.
        const palm = plus(wrist, ahead, wish.grips*size);
        for (let n = 0; n < 4; n++) {
          const forearm = unit(plus(wrist, bent(shoulder, wrist, upperArm*size, forearmLong*size, towards(wish.pole)).b, -1)), bend = Math.acos(Math.min(1, dot(ahead, forearm)));
          if (bend > mostBend) ahead = unit(plus(scaled(ahead, Math.sin(mostBend)), forearm, Math.sin(bend-mostBend)));
          wrist = plus(palm, ahead, -wish.grips*size);
        }
      }
      frame = facing(ahead, cross(back, ahead));
    }
    const arm = bent(shoulder, wrist, upperArm*size, forearmLong*size, pole);
    // Between grips the fingers follow the forearm. Carry the whole palm
    // along the arc so the thumb doesn't turn over on the return stroke.
    if (wish.relax) {
      const from = frame[2], fore = unit(plus(arm.c, arm.b, -1));
      const to = unit(mixed(from, fore, wish.relax));
      frame = frame.map(axis => swung(axis, from, to));
    }
    placed[i ? bones.rightHand : bones.leftHand] = { frame, origin:arm.c };
    return arm;
  });
  const legs = sides.map((side, i) => {
    const { at:[right, ahead], turn = 0, high = 0, heel = 0, knee } = feet[i], frame = turned(yaw+turn, heel), ankle = here([right, soleLow+high, ahead]);
    const hip = out(pelvisFrame, pelvis, [side*hipAt[0]*wide, hipAt[1]*long, 0]), leg = bent(hip, ankle, thigh*size, shin*size, knee ? towards(knee) : plus(frame[2], stance[0], side*.18));
    placed[i ? bones.rightFoot : bones.leftFoot] = { frame, origin:leg.c };
    return leg;
  });
  limbs.push(...arms, ...legs);
  Object.assign(placed, { [bones.hips]:{ frame:pelvisFrame, origin:pelvis, broad }, [bones.chest]:{ frame:chestFrame, origin:chest, broad }, [bones.head]:head });
  // It can also stand or lie beside them. Who has none has it nowhere.
  if (standing) {
    // It stands somewhere, is clipped to the chest and goes with it, or hangs down from a HOOK at the belt.
    const { hook, onChest } = standing, down = [0, -1, 0];
    held = onChest ? { at:out(chestFrame, chest, scaled(standing.at, size)), aim:through(chestFrame, standing.aim) } : hook ? { at:plus(out(pelvisFrame, pelvis, scaled(hook, size)), down, (.094+lampFront)*size), aim:down } : standing;
    placed[bones.lamp] = { frame:facing(held.aim, onChest ? chestFrame[0] : [1, .01, 0]), origin:plus(held.at, held.aim, -lampFront*size) };
  }
  placed[bones.lamp] ??= { frame:turned(0), origin:pelvis, size:0 };
  return {
    ground, size, wide,
    /** The lamp of `lampAlong`, { at, aim }, as it really points. */
    lamp:held,
    /** Twelve numbers for every bone: its three directions as long as the figure is large, and its origin. */
    bones:inARow(placed, ({ frame, origin, broad:b = 1, size:own = size }) => [scaled(frame[0], own*b), scaled(frame[1], own), scaled(frame[2], own*b), origin]),
    /** Twelve numbers for every sleeve: where it begins, bends and ends, and to which side it bends. */
    sleeves:inARow(limbs, ({ a, b, c, pole }) => [a, b, c, pole]),
    /** Each hand from its wrist to its fingertips. */
    palms:[bones.leftHand, bones.rightHand].flatMap(hand => [...placed[hand].origin, ...out(placed[hand].frame, placed[hand].origin, [0, -.01*size, .165*size])]),
    feet:[bones.leftFoot, bones.rightFoot].map(foot => placed[foot].origin), knee:legs[1].b, chest:out(chestFrame, chest, [0, .3*long, 0]),
    /** Where the trunk begins and ends, and the middle of the head. */
    trunk:[...out(pelvisFrame, pelvis, [0, .02*long, 0]), ...out(chestFrame, chest, [0, .36*long, 0]), ...out(head.frame, head.origin, [0, .128*long, 0])],
    head,
  };
}
