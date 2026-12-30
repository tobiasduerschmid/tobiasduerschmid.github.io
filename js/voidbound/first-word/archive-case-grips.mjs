// Anchors fitted to the sloped top and the side rail of the open case.
// Positions in case metres. The third axis points towards the latches,
// as in archive-padded-case, and the finger angles are in degrees.
import { soft } from '../cold-plates-cameras.mjs';
import { elbowAround, pin, wristAt } from './archive-grip.mjs';
import { glide } from './glass-curves.mjs';
import { forms } from './glass-fingers.mjs';
import { gripGlass } from './glass-plate-hold.mjs';
import { caseFrame } from './glass-lift.mjs';
import { mixed, plus, scaled, through, unit } from './glass-vectors.mjs';

const [row, up, across, origin] = caseFrame;
const inCase = v => through([row, up, scaled(across, -1)], v);
function fitted(wrist, back, ahead, around) {
  return { at:plus(origin, inCase(wrist)), back:inCase(back), ahead:inCase(ahead), around };
}

// The thumb rests on top and the fingers curl over the lip. Leave the
// small catches on the back of the lid clear of the palm.
const left = fitted([.094, .62842, -.37370], [-.12842, .98915, .07135], [-.11887, -.08678, .98911], [
  [3.80, 5.52, 4.09, 5], [16.99, 35.62, 19.96, 3], [26.48, 41.11, 21.18, 0],
  [19.76, 38.60, 21.87, -2], [20.66, 30.38, 16.15, -5],
]);
const right = fitted([-.178, .62609, -.36855], [.19027, .98126, -.03044], [.43266, -.05598, .89982], [
  [4.35, 5.57, 4.10, 5], [13.24, 26.35, 15.94, 1], [28.48, 37.03, 20.16, 0],
  [25.25, 39.57, 22.87, 0], [30.71, 35.83, 19.23, 3],
]);
// The other eleven panes leave no room for a glove inside. Support
// her weight on the outer metal rail with the two long fingertips.
const rail = fitted([-.341, .2854, .012], [.35392, .92847, .11264], [.77397, -.35837, .52205], [
  [10, 8, 6, 0], [-2.13, 17.68, 9.52, 3], [-.83, 19.72, 10.20, 0],
  [-2.87, 20.40, 10.88, -2], [4.11, 20.40, 10.88, -5],
]);

function overLip(arm, fingers, grip, amount, lift) {
  // As the arm blends into the anchor the extra height describes a
  // shallow arch, going to zero at either end of the gesture.
  const at = plus(grip.at, up, 4*lift*(1-amount));
  pin(arm, fingers, { ...grip, at }, amount, amount);
}

export function steadyLid(after, { placed, comforts, closes }, arms, fingers) {
  // One hand remains on the lid as the other moves to her shoulder.
  // Settle it back on the same edge when they turn towards the sky.
  const reaches = soft(after, comforts-.14, comforts+.64);
  const returns = soft(after, closes+.85, closes+1.70);
  pin(arms[0], fingers[0], left, 1, 1);
  overLip(arms[1], fingers[1], right, 1-reaches+returns, .056+.015*returns);
  // He takes a little load on his forearms as she lines it up, then
  // eases off when it seats. Neither glove slides along the metal.
  const brace = soft(after, placed-1.93, placed-.4)*(1-soft(after, placed+.04, placed+.91));
  if (brace) elbowAround(arms[0], .114*brace);
  elbowAround(arms[1], .16*(1-reaches)-.24*soft(after, closes+.80, closes+1.51)-.139*brace);
}

export function steadyCase(after, { placed, closes }, arm, fingers) {
  const holds = soft(after, placed+.243, placed+.85)*(1-soft(after, closes+.72, closes+1.59));
  overLip(arm, fingers, rail, holds, .051);
  // She takes the glove around the outside corner as she straightens.
  const away = soft(after, closes+1.05, closes+1.82);
  if (away) wristAt(arm, plus(arm.hand.origin, inCase([-.026, 0, .036]), away));
}

/** The last plate goes in from above. The guides take its weight for
 * the last few centimetres. Withdraw both hands before the gap closes. */
export function lowerGlass(t, sides, fingers, [right, up, front, middle]) {
  if (t >= .66) return;
  for (const [n, arm] of sides.entries()) {
    // Let the right hand go first. She keeps two fingers of the left
    // over the last corner until it is nearly home.
    const release = t+(n ? .133 : -.040);
    const opens = soft(release, -.325, .071), rise = glide(release, -.284, .066, .142, .195);
    const grip = gripGlass([up, scaled(right, n ? 1 : -1), scaled(front, -1), middle], 1, -.113);
    const hold = 1-soft(t, -.043, n ? .64 : .56);
    // Move over the lip before uncurling into the resting poses. The
    // right arm has to go around the corner to reach the clear floor.
    const clear = soft(release, -.106, .36);
    // A millimetre of give towards the fingertips as the thumb lifts
    // keeps the inside of each index finger outside the bevel.
    const off = .00124*soft(release, -.278, -.18)*(1-soft(release, -.15, .08));
    grip.at = plus(grip.at, front, -off);
    grip.at = plus(plus(grip.at, up, .114*rise), n ? right : front, (n ? -.188 : .044)*clear);
    arm.arm[3] = mixed(arm.arm[3], scaled(grip.ahead, -1), hold*(n ? .36 : .18));
    pin(arm, fingers[n], grip, hold, 1-opens);
    if (n) elbowAround(arm, .37*soft(t, -1.19, -.30)*(1-soft(t, .05, .56)));
    // Tuck the elbows as the hands come back towards the chest.
    const tuck = soft(t, -2.23, -1.31)*(1-soft(t, -.93, -.33));
    if (tuck) {
      arm.arm[3] = plus(arm.arm[3], plus(scaled(front, .4), up, -.5), tuck);
      wristAt(arm, arm.hand.origin);
    }
  }
}

// Support plane of the open glove. Each pad and the heel touch the
// glass. As the fingers curl the wrist must rise with their knuckles.
const flat = [
  [-1.26, -10.55, -3.54, 13.87], [-25.99, -5, -4, 7], [-19.74, -5, -3, 1],
  [-20.02, -5, -4, -5], [-20.60, -6, -4, -11],
];
export function touchFloor(after, { touches, closes }, arm, fingers) {
  const rests = soft(after, touches-.977, touches-.225)*(1-soft(after, closes+.52, closes+.99));
  if (!rests) return;
  const curl = soft(after, closes, closes+.86);
  // Let the weight arrive with the palm. Driving the hand straight
  // to the floor ahead of the shoulder would lock the elbow, then
  // reverse the bend in the middle of the push.
  const descent = glide(touches-after, -.01, .767, .28, .312);
  const height = .072+.154*descent+.066*Math.sin(2.13*curl)+.024*curl;
  const around = flat.map((digit, i) => digit.map((a, j) => a+(forms.closed[i][j]-a)*curl));
  const grip = {
    at:[-1.792, height, -.282], ahead:unit([.37487, -.46175, -.80390]),
    back:unit([.15782, .88627, -.43546]), around,
  };
  pin(arm, fingers, grip, rests, rests);
  // When she leans on the glove the elbow goes out a little, keeping
  // the heel and all four fingertips planted without folding the wrist.
  elbowAround(arm, -.14*rests);
}

// Keep his thumb on the shoulder seam as she breathes. The fingers
// follow her sleeve in her chest frame while the elbow follows him.
export function onHerShoulder(side, fingers, shoulder, chest, comfort) {
  const share = soft(comfort, .16, .997);
  const around = [[17, -12.8, 8.3, -4.9], [15, 23.4, 10.5, 1.1], [21.8, 23.1, 14.6, .2],
    [7, 45.9, 17.5, .1], [30, 22.4, 19.4, 3.1]];
  pin(side, fingers, {
    at:plus(plus(shoulder, through(chest, [-.156, -.00672, -.062])), [.016, .031, .013], 4*share*(1-share)),
    ahead:through(chest, [.773, .632, -.054]), back:through(chest, [-.593, .689, -.417]), around,
  }, share, share);
  // Let the elbow lead the turn as his palm comes over her shoulder.
  elbowAround(side, .63*comfort*(1-comfort));
}
