// How somebody in a suit stands: from a few wishes, such as where the feet are and what a hand holds, to the frames of all bones
// and the bends of all limbs, in metres. A frame is three directions: right, up and ahead.
import { bones, gripAt, hipAt, lampFront, shoulderAt, waist } from './glass-suit-shape.mjs';

const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), scaled = (a, k) => a.map(v => v*k), dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const unit = a => scaled(a, 1/Math.hypot(...a));
/** The place P, given in a FRAME that begins at FROM. */
const out = (frame, from, p) => from.map((v, i) => v+frame[0][i]*p[0]+frame[1][i]*p[1]+frame[2][i]*p[2]);
/** The frame that looks AHEAD, with its right as near to RIGHT as that allows. */
const facing = (ahead, right) => {
  const a = unit(ahead), r = unit(plus(right, a, -dot(right, a)));
  return [r, cross(a, r), a];
};
/** A frame turned to the right, then bowed ahead, then tipped to its right side, all in radians. */
export function turned(yaw, bow = 0, tip = 0) {
  const [cy, sy, cb, sb, ct, st] = [yaw, bow, tip].flatMap(a => [Math.cos(a), Math.sin(a)]);
  const right = [cy, 0, -sy], ahead = [sy*cb, -sb, cy*cb], up = cross(ahead, right);
  return [plus(scaled(right, ct), up, -st), plus(scaled(up, ct), right, st), ahead];
}

// Of somebody 1.75 m tall. The shoulder and the neck are given from the hips, as in glass-suit-shape.mjs.
/** A wrist in a glove under pressure bends no farther than this. */
const mostBend = 38*Math.PI/180;
const thigh = .415, shin = .412, upperArm = .282, forearmLong = .262, hipsHigh = .938, soleLow = .095;
const neckAt = .505;

/** Where a limb bends that goes from A to B: towards POLE. It never becomes quite straight, because a suit under pressure does not. */
function bent(a, b, upper, lower, pole) {
  const way = plus(b, a, -1), far = Math.hypot(...way), reach = Math.min(far, (upper+lower)*.996), axis = unit(way);
  const along = (reach*reach+upper*upper-lower*lower)/(2*reach), aside = Math.sqrt(Math.max(0, upper*upper-along*along)), towards = unit(plus(pole, axis, -dot(pole, axis)));
  return { a, b:plus(plus(a, axis, along), towards, aside), c:plus(a, axis, reach), pole:towards };
}

/** The left hand around the handle of the lamp, whose front glass is AT a place and which points along AIM, for an arm that comes from ELBOW. */
function holding({ at, aim }, elbow, size) {
  const handle = plus(at, aim, -lampFront*size), right = scaled(aim, -1), frame = facing(plus(handle, elbow, -1), right);
  // The hand can turn around the handle, but not tip away from it.
  const ahead = unit(cross(right, frame[1]));
  const hand = [right, cross(ahead, right), ahead];
  return { hand, wrist:out(hand, handle, scaled(gripAt, -size)), lamp:{ frame:facing(aim, ahead), origin:handle } };
}

/** A way that rises by no less and no more than so many degrees. */
function levelled([x, y, z], within = [-90, 90]) {
  const rises = Math.min(within[1], Math.max(within[0], Math.asin(y)*180/Math.PI))*Math.PI/180, level = Math.hypot(x, z) || 1;
  return [x/level*Math.cos(rises), Math.sin(rises), z/level*Math.cos(rises)];
}
/**
 * The pose of somebody. AT is the ground between the feet, YAW the way they face. SIZE is 1 for 1.75 m, and BROAD how wide they are for that. HIPS says how far the hips are lowered, moved to the
 * right and ahead. BOW, TWIST and TIP bend the trunk. GAZE is the way of the visor: yaw and how far down, or { place, within }, which they look at, but never farther down or up than so many degrees, because a helmet does not tip. FEET are left and right: { at:[right, ahead], turn, high, heel }. HANDS are left and right:
 * STANDING is a lamp { at, aim } that nobody holds. { lamp:{ at, aim }, pole } for the left hand with the lamp, or { at:[right, up, ahead], ahead, back, pole, grips } from the ground between the feet, where `grips` is how far ahead of the wrist something is held, where `back` is the way of the back of the hand.
 */
export function posed({ at:[x, z], yaw, standing, size = 1, broad = 1, hips = [0, 0, 0], sway = 0, bow = 0, twist = 0, tip = 0, gaze, feet, hands }) {
  const ground = [x, 0, z], stance = turned(yaw), long = size, wide = size*broad, here = p => out(stance, ground, scaled(p, size)), towards = p => out(stance, [0, 0, 0], p);
  const pelvis = here([hips[0], hipsHigh-hips[1], hips[2]]), pelvisFrame = turned(yaw+.35*twist, .30*bow, sway);
  const waistAt = out(pelvisFrame, pelvis, [0, waist*long, 0]), chestFrame = turned(yaw+twist, bow, tip), chest = out(chestFrame, waistAt, [0, -waist*long, 0]);
  const neck = out(chestFrame, chest, [0, neckAt*long, 0]), seen = gaze.place && levelled(unit(plus(gaze.place, plus(neck, chestFrame[1], .10*long), -1)), gaze.within);
  const head = { frame:seen ? facing(seen, cross(chestFrame[1], seen)) : turned(...gaze), origin:neck };
  const placed = [], limbs = [], sides = [-1, 1];

  const arms = sides.map((side, i) => {
    const wish = hands[i], shoulder = out(chestFrame, chest, [side*shoulderAt[0]*wide, shoulderAt[1]*long, shoulderAt[2]*long]);
    let frame, wrist;
    if (wish.lamp) {
      // The hand goes on where the forearm comes from, and that depends on the hand. Twice is near enough.
      let grip = holding(wish.lamp, shoulder, size);
      for (let n = 0; n < 2; n++) grip = holding(wish.lamp, bent(shoulder, grip.wrist, upperArm*size, forearmLong*size, towards(wish.pole)).b, size);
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
    const arm = bent(shoulder, wrist, upperArm*size, forearmLong*size, towards(wish.pole));
    placed[i ? bones.rightHand : bones.leftHand] = { frame, origin:arm.c };
    return arm;
  });
  const legs = sides.map((side, i) => {
    const { at:[right, ahead], turn = 0, high = 0, heel = 0 } = feet[i], frame = turned(yaw+turn, heel), ankle = here([right, soleLow+high, ahead]);
    const hip = out(pelvisFrame, pelvis, [side*hipAt[0]*wide, hipAt[1]*long, 0]), leg = bent(hip, ankle, thigh*size, shin*size, plus(frame[2], stance[0], side*.18));
    placed[i ? bones.rightFoot : bones.leftFoot] = { frame, origin:leg.c };
    return leg;
  });
  limbs.push(...arms, ...legs);
  Object.assign(placed, { [bones.hips]:{ frame:pelvisFrame, origin:pelvis, broad }, [bones.chest]:{ frame:chestFrame, origin:chest, broad }, [bones.head]:head });
  // It can also stand or lie beside them. Who has none has it nowhere.
  if (standing) placed[bones.lamp] = { frame:facing(standing.aim, [1, .01, 0]), origin:plus(standing.at, standing.aim, -lampFront*size) };
  placed[bones.lamp] ??= { frame:turned(0), origin:pelvis, size:0 };
  return {
    ground, size, wide,
    /** Twelve numbers for every bone: its three directions as long as the figure is large, and its origin. */
    bones:placed.flatMap(({ frame, origin, broad:b = 1, size:own = size }) => [...scaled(frame[0], own*b), ...scaled(frame[1], own), ...scaled(frame[2], own*b), ...origin]),
    /** Twelve numbers for every sleeve: where it begins, bends and ends, and to which side it bends. */
    sleeves:limbs.flatMap(({ a, b, c, pole }) => [...a, ...b, ...c, ...pole]),
    /** Each hand from its wrist to its fingertips. */
    palms:[bones.leftHand, bones.rightHand].flatMap(hand => [...placed[hand].origin, ...out(placed[hand].frame, placed[hand].origin, [0, -.01*size, .165*size])]),
    feet:[bones.leftFoot, bones.rightFoot].map(foot => placed[foot].origin), knee:legs[1].b, chest:out(chestFrame, chest, [0, .3*long, 0]),
    /** Where the trunk begins and ends, and the middle of the head. */
    trunk:[...out(pelvisFrame, pelvis, [0, .02*long, 0]), ...out(chestFrame, chest, [0, .36*long, 0]), ...out(head.frame, head.origin, [0, .128*long, 0])],
    head,
  };
}
