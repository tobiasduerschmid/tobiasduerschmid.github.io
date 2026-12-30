// Align both lights with the grasp from the surface through the lock.
import { soft } from '../cold-plates-cameras.mjs';
import { glide } from './glass-curves.mjs';
import { glassAhead, gripAt } from './glass-suit-hands.mjs';
import { bendsOf } from './archive-suit-fingers.mjs';
import { cross, dot, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';
import { swung } from './archive-suit-frames.mjs';
import { pin, wristAt } from './archive-grip.mjs';

// A rigid handle cannot aim separately from its lamp. Put the wrist at
// the offset of the physical lens, then let the glove roll with the elbow.
// The solver still determines the shoulder, the pole and both bone lengths.
export function aimThroughGlass(limb, lamp, lensInHand, hold) {
  const { hand } = limb, right = scaled(lamp.aim, -1);
  const target = unit(mixed(hand.frame[0], right, hold));
  hand.frame = hand.frame.map(axis => swung(axis, hand.frame[0], target));
  const start = hand.origin;
  for (let n = 0; n < 3; ++n) {
    const at = plus(lamp.at, through(hand.frame, lensInHand), -1);
    wristAt(limb, mixed(start, at, hold));
    if (n < 2) balanceLamp(limb);
  }
}

// The torch points across the grip. It can roll about its own axis as
// the elbow comes round without sweeping the beam across either visor.
export function balanceLamp({ arm:[, elbow, wrist], hand }) {
  const [across, back, ahead] = hand.frame;
  const fore = plus(wrist, elbow, -1);
  const angle = Math.atan2(dot(fore, back), dot(fore, ahead));
  const roll = angle - .24*Math.tanh(angle/.24);
  const fingers = plus(scaled(ahead, Math.cos(roll)), back, Math.sin(roll));
  hand.frame = [across, cross(fingers, across), fingers];
}

// Lower the lamp below his chin. Its light still finds her palm, then
// follows the flake up and gets out of the way as she looks after it.
// Turn the wrist itself so the emitter, lens and shadows always agree.
export function followFlake(limb, aim, t) {
  const lower = soft(t, 2.52, 3.35)*(1-soft(t, 4.53, 6.35));
  const lift = soft(t, 3.92, 4.95)*(1-soft(t, 6.45, 7.24));
  const across = soft(t, 4.07, 5.13)*(1-soft(t, 6, 7.26));
  if (!lower && !lift && !across) return;
  const { hand } = limb;
  if (lower) {
    limb.arm[3] = unit(plus(limb.arm[3], [-.33, 0, 0], lower));
    wristAt(limb, plus(hand.origin, [0, -.137, -.010], lower));
  }
  // As the light climbs he extends it into the space between them,
  // letting the elbow swing round to keep the wrist straight.
  if (across) {
    limb.arm[3] = unit(plus(limb.arm[3], [-.65, 1.06, .49], across));
    wristAt(limb, plus(hand.origin, [-.161, -.058, -.03], across));
  }
  const axis = unit(cross(aim, [0, 1, 0]));
  const tilt = .16*lower+.235*lift+.145*soft(t, 4.07, 4.8)*(1-soft(t, 4.89, 5.92)), c = Math.cos(tilt), s = Math.sin(tilt);
  hand.frame = hand.frame.map(v => plus(plus(scaled(v, c), cross(axis, v), s), axis, dot(axis, v)*(1-c)));
}

// Stow the torches after the last switch clicks. The bulbs are dark
// but the gloves, handles and clips are still in silhouette.
const grip = bendsOf('lamp'), stowed = 1.67;
export function stowAtBelt(t, size, hips, arm, fingers, lamp) {
  if (t < 0 || t >= stowed) return;
  const carry = glide(t, 0, .63, .25, .32)*(1-glide(t, .75, stowed, .46, .42));
  const reach = through(hips.frame, [-.319, .042, -.041]);
  const at = plus(hips.origin, reach, size);
  arm.arm[3] = unit(mixed(arm.arm[3], through(hips.frame, [-.66, 0, -.76]), carry));
  pin(arm, fingers, {
    at, ahead:through(hips.frame, [.38, -.56, .76]),
    back:through(hips.frame, [-.89, .03, .45]),
  }, carry, 0);
  const open = soft(t, .46, .74);
  for (const [i, angles] of fingers.entries()) {
    for (let k = 0; k < angles.length; k++) angles[k] = grip[i][k]+open*(angles[k]-grip[i][k]);
  }
  // Take the weight on the clip just as the grip comes loose. The
  // last few centimetres settle towards the thigh while the hand lifts.
  const hangs = glide(t, .54, .97, .2, .21);
  if (hangs === 1) return;
  const { origin, frame:[right, , ahead] } = arm.hand;
  const handle = plus(origin, through(arm.hand.frame, gripAt), size);
  const here = mixed(handle, lamp.slice(9), hangs);
  const way = unit(mixed(scaled(right, -1), unit(lamp.slice(6, 9)), hangs));
  const across = mixed(ahead, unit(lamp.slice(0, 3)), hangs);
  const x = unit(plus(across, way, -dot(across, way)));
  lamp.splice(0, 12, ...scaled(x, size), ...scaled(cross(way, x), size), ...scaled(way, size), ...here);
  return { at:plus(here, way, glassAhead*size), aim:way };
}
