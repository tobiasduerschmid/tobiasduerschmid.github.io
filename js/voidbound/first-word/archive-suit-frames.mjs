// What of a suit follows from a pose of glass-suit-pose.mjs but is no bone of it: the ring at the neck, the bearings in which the arms turn, and how far a shoulder has left its place. Everything is in the metres and axes of the pose.
import { cross, dot, long, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';

/** Where the ring at the neck tips, and where a shoulder lies as long as nobody lifts it, on the bone of the chest. */
const neckAt = [0, .505, 0], shoulderAt = [.174, .420, -.006];
/** The way of an arm that hangs, from the chest: aside, down and a little ahead. The cloth of the shoulder was cut for it. */
export const hanging = side => unit([side*.50, -.86, .10]);

/** The same for a leg, from the hips. */
export const standingLeg = side => unit([side*.10, -1, .04]);

/** V turned as it takes to bring FROM to TO on the shortest way. */
export function swung(v, from, to) {
  const w = cross(from, to), c = dot(from, to);
  if (c < -.9999) return scaled(v, -1);
  return plus(plus(v, cross(w, v)), cross(w, cross(w, v)), 1/(1+c));
}

// Near a half turn, blending two backs of a glove can cancel them
// out. Aim the fingers first, then turn by a fraction of the signed
// angle around them. Leading with the thumb softens the unrolling.
export function turnGlove([, back, from], target, ahead, share, lead = 0) {
  const start = swung(back, from, ahead), end = swung(target.back, target.ahead, ahead);
  const turn = share*Math.atan2(dot(cross(start, end), ahead), dot(start, end))+lead*share*(1-share);
  const over = plus(scaled(start, Math.cos(turn)), cross(ahead, start), Math.sin(turn));
  return [cross(over, ahead), over, ahead];
}

/** How somebody was bent a moment before: cloth follows a joint a little late, and where it has been folded sharply a crease stays for a while. In seconds. */
const follows = .1, fades = .7;
/** How each limb of a pose is bent, as the way from the direction of its first part to that of its second. A straight limb has none. */
const bendsOf = ({ sleeves }) => [0, 1, 2, 3].map(i => { const [a, b, c] = [0, 3, 6].map(k => sleeves.slice(12*i+k, 12*i+k+3)); return plus(unit(plus(c, b, -1)), unit(plus(b, a, -1)), -1); });
/** The bends that the cloth of the four limbs shows, for a POSE and those BEFORE it, the latest first, EVERY so many seconds. */
export function foldsOf(pose, before = [], every = 1) {
  const now = bendsOf(pose), earlier = before.map(bendsOf), at = follows/every-1, late = earlier.length ? now.map((bend, i) => at < 0 ? mixed(bend, earlier[0][i], follows/every) : mixed(earlier[Math.floor(at)][i], earlier[Math.min(earlier.length-1, Math.floor(at)+1)][i], at%1)) : now;
  return late.map((bend, i) => {
    const most = Math.max(...earlier.map((then, k) => .55*long(then[i])*Math.exp(-(k+1)*every/fades)), 0), own = long(bend);
    return own < 1e-4 ? bend : scaled(bend, Math.max(1, most/own));
  });
}
const boneOf = ({ bones }, i) => [0, 1, 2, 3].map(k => bones.slice(12*i+3*k, 12*i+3*k+3));
/** A bone with the suit scale removed, for aiming and reaching in metres. */
export function stagedBone(pose, index) {
  const [right, up, forward, origin] = boneOf(pose, index);
  return { frame:[right, up, forward].map(unit), origin };
}

const onBone = ([right, up, ahead, origin], [x, y, z]) => plus(plus(plus(origin, right, x), up, y), ahead, z);

/**
 * For a POSE: { frames, shifts, fronts }. FRAMES are the ring at the neck, the left and the right bearing of the arms and those of the legs, each as three ways and an origin; a bearing has the limb along its y. SHIFTS say how far each shoulder is from its place, and
 * FRONTS are the ways to which the front of each limb looks where it begins: they turn with the limb on the shortest way and know nothing of the side to which it bends, which a straight limb does not have, unless the pose
 * says in `arms` how an arm is turned. TWISTS tell how far each hand is turned against its elbow, in radians.
 */
export function framesOf(pose) {
  const { sleeves, size, arms } = pose, chest = boneOf(pose, 1), axes = chest.slice(0, 3).map(unit), head = boneOf(pose, 2), hips = boneOf(pose, 0).slice(0, 3).map(unit), up = unit(head[1]), limb = i => [0, 1, 2].map(k => sleeves.slice(12*i+3*k, 12*i+3*k+3));
  const ring = [...axes.map(way => scaled(swung(way, axes[1], up), size)), onBone(chest, neckAt)];
  const bearings = [], shifts = [], fronts = [], thighs = [];
  [-1, 1].forEach((side, i) => {
    const [from, elbow] = limb(i), down = unit(plus(elbow, from, -1)), hangs = through(axes, hanging(side)), front = swung(unit(plus(axes[2], hangs, -dot(axes[2], hangs))), hangs, down), own = arms?.[i]?.upper?.[2];
    // The sleeve turns with the arm in the bearing. The cloth above the bearing does not.
    fronts.push(own ? unit(plus(own, down, -dot(own, down))) : front);
    bearings.push([scaled(cross(down, front), size), scaled(down, size), scaled(front, size), from]);
    shifts.push(plus(from, onBone(chest, [side*shoulderAt[0], shoulderAt[1], shoulderAt[2]]), -1));
  });
  for (const i of [2, 3]) {
    const [from, knee] = limb(i), down = unit(plus(knee, from, -1)), hangs = scaled(hips[1], -1);
    const front = swung(hips[2], hangs, down);
    fronts.push(front);
    thighs.push([scaled(cross(down, front), size), scaled(down, size), scaled(front, size), from]);
  }
  return { frames:[ring, ...bearings, ...thighs], shifts, fronts, twists:[0, 1].map(i => arms?.[i]?.twist ?? 0) };
}
