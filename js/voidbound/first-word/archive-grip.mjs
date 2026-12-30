// The solved arms have momentum but the glass is rigid. Pin the gloves to
// its edge during the handoff, preserving both bone lengths and elbow planes.
import { soft } from '../cold-plates-cameras.mjs';
import { forms } from './glass-fingers.mjs';
import { gripsAt, moments } from './glass-light-steps.mjs';
import { palmInLight } from './glass-plate-light.mjs';
import { swung } from './archive-suit-frames.mjs';
import { gripGlass } from './glass-plate-hold.mjs';
import { when } from './glass-scenes.mjs';
import { takes } from './glass-shelf.mjs';
import { pinLimb } from './glass-suit-pose.mjs';
import { cross, dot, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';

const upright = (x, y) => [x, y, cross(x, y)];

function wristAt(limb, target) {
  limb.arm = pinLimb(limb.arm, target);
  const [a, elbow, wrist, pole] = limb.arm, x = cross(unit(plus(wrist, a, -1)), pole);
  limb.upper = upright(x, unit(plus(a, elbow, -1)));
  limb.fore = upright(x, unit(plus(elbow, wrist, -1)));
  limb.hand.origin = wrist;
}

// A flat hand inside the suit still has a thick heel and padded fingers.
// The offsets below solve all six contacts on the actual mirrored glove
// mesh. Tilting the palm in isolation drives the thumb through the glass.
const pressing = [
  [-10.40, -.50, .94, 16.37], [-22.58, -5, -4, 7], [-15.93, -5, -3, 1],
  [-17.79, -5, -4, -5], [-22.17, -6, -4, -11],
];
const pitch = 20.36*Math.PI/180, roll = -3.27*Math.PI/180;
export const padHeight = .06042;
export function wipeGlass(limb, fingers, size) {
  const { hand } = limb, [x, y, z] = hand.origin;
  const travel = y+size*(.165*hand.frame[2][1]-.010*hand.frame[1][1])-.016;
  const lift = Math.max(0, travel)*soft(travel, 0, .006);
  const [shoulder] = limb.arm;
  // The elbow hangs behind her palm. Leave a small bend as she reaches
  // out to the ends of the arc, where the shoulder cannot travel farther.
  const distance = shoulder[2]-z;
  const leads = .078*(1-soft(distance, -.072, .194));
  const along = [x-shoulder[0], 0, -distance-leads];
  const dy = padHeight*size+lift-shoulder[1];
  const reach = Math.sqrt(Math.max(0, (.54*size)**2-dy*dy));
  const span = Math.max(.00001, Math.hypot(...along));
  const toward = unit([hand.frame[2][0], 0, hand.frame[2][2]]);
  limb.arm[3] = unit(plus([-.35, 0, 1], toward, -.45));
  wristAt(limb, plus(plus(shoulder, [0, dy, 0]), along, Math.min(1, reach/span)));
  // When the hand reaches across the body the elbow must go out
  // with it, or the forearm rolls through the wrist. Preserve the pad
  // angle and the contact point, and turn about shoulder to wrist.
  const [a, b, c] = limb.arm;
  const axis = unit(plus(c, b, -1)), outside = unit(cross(axis, plus(b, a, -1)));
  const turn = Math.atan2(cross(axis, outside)[1], outside[1]);
  elbowAround(limb, .95*Math.max(0, turn-1.20));
  const fore = unit(plus(hand.origin, limb.arm[1], -1));
  const forward = unit(mixed(toward, [fore[0], 0, fore[2]], .68));
  const side = cross([0, 1, 0], forward);
  const ahead = plus(scaled(forward, Math.cos(pitch)), [0, -Math.sin(pitch), 0]);
  const right = plus(scaled(side, Math.cos(roll)), cross(ahead, side), Math.sin(roll));
  hand.frame = [right, cross(ahead, right), ahead];
  bend(fingers, pressing, 1);
}

// She feels along the top of the pane on two fingers. After it opens
// she catches the fixed bronze lip, three centimetres above the glass.
// The lowest fingertip at this angle is 115.7 mm below the wrist at
// unit scale. Keep the heel of the hand up, carrying the wrist with it.
export function braceDoor(limb, fingers, size, rail) {
  const [x, y, z] = limb.hand.origin;
  const rests = 1-soft(y, .093, .295);
  if (rests <= 0) return;
  const high = (rail ? .03 : 0)+.1165*size;
  const up = Math.max(0, y-(rail ? .049 : .040));
  const at = [x, high+up, rail ? .437 : z];
  const angle = 40*Math.PI/180;
  pin(limb, fingers, {
    at, ahead:[0, -Math.sin(angle), -Math.cos(angle)],
    back:[0, 1, 0], around:pressing,
  }, rests, rests);
}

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

export function pin(limb, fingers, grip, reach, close, turn = reach, relax = 0) {
  if (reach <= 0) return;
  const { hand } = limb;
  wristAt(limb, mixed(hand.origin, grip.at, reach));
  const [, elbow, wrist] = limb.arm;
  const toward = unit(mixed(hand.frame[2], grip.ahead, turn));
  const ahead = unit(mixed(toward, unit(plus(wrist, elbow, -1)), .54*relax));
  const right = unit(cross(mixed(hand.frame[1], grip.back, turn), ahead));
  hand.frame = [right, cross(ahead, right), ahead];
  bend(fingers, grip.around, close);
}

export function bend(fingers, around, close) {
  for (const [n, finger] of fingers.entries()) {
    for (let k = 0; k < finger.length; k++) finger[k] += (around[n][k]*Math.PI/180-finger[k])*close;
  }
}

/** The last plate goes in from above. The guides take its weight for
 * the last few centimetres. Withdraw both hands before the gap closes. */
export function lowerGlass(t, sides, fingers, [right, up, front, middle]) {
  if (t >= .66) return;
  const rise = soft(t, -.38, -.12), opens = soft(t, -.22, .08);
  for (const [n, arm] of sides.entries()) {
    const grip = gripGlass([up, scaled(right, n ? 1 : -1), scaled(front, -1), middle], 1, -.113);
    const hold = 1-soft(t, -.09, n ? .64 : .56);
    // Move over the lip before uncurling into the resting poses. The
    // right arm has to go around the corner to reach the clear floor.
    const clear = soft(t, -.16, .32);
    grip.at = plus(plus(grip.at, up, .114*rise), n ? right : front, (n ? -.188 : .044)*clear);
    arm.arm[3] = mixed(arm.arm[3], scaled(grip.ahead, -1), hold*(n ? .36 : .18));
    pin(arm, fingers[n], grip, hold, 1-opens);
    // Tuck the elbows as the hands come back towards the chest.
    const tuck = soft(t, -2.30, -1.33)*(1-soft(t, -.95, -.33));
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
  const rests = soft(after, touches-.81, touches-.105)*(1-soft(after, closes+.52, closes+.99));
  if (!rests) return;
  const curl = soft(after, closes, closes+.86);
  const height = .072+.066*Math.sin(2.13*curl)+.024*curl;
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

// During this half turn the backs of the gloves would be nearly opposite.
// Aim the fingers first and then roll about them, keeping the thumb on a
// continuous arc. Relax the wrist between the two ends of the reach.
function catchTheLight(after, limb) {
  const { shifts, inHerPalm, moves, letsGo } = moments;
  const lift = soft(after, shifts-.20, inHerPalm-.47)*(1-soft(after, moves, letsGo+.18));
  if (!lift) return;
  const target = palmInLight(after), { hand } = limb;
  limb.arm[3] = unit(mixed(limb.arm[3], target.elbow, lift));
  wristAt(limb, mixed(hand.origin, target.at, lift));
  const [, elbow, wrist] = limb.arm, fore = unit(plus(wrist, elbow, -1));
  const [, back, from] = hand.frame, toward = unit(mixed(from, target.ahead, lift));
  const ahead = unit(mixed(toward, fore, 1.55*lift*(1-lift)));
  const start = swung(back, from, ahead), end = swung(target.back, target.ahead, ahead);
  // Lead with the thumb through the half-turn. Both ends of this
  // arc still land on the original open-palm poses.
  const turn = lift*Math.atan2(dot(cross(start, end), ahead), dot(start, end))+.54*lift*(1-lift);
  const over = plus(scaled(start, Math.cos(turn)), cross(ahead, start), Math.sin(turn));
  hand.frame = [cross(over, ahead), over, ahead];
}

// Let the elbow turn about the line from shoulder to wrist. This can
// take the twist out of the forearm without moving the pinched edge.
export function elbowAround(limb, roll) {
  if (!roll) return;
  const [a, , c, pole] = limb.arm;
  const axis = unit(plus(c, a, -1));
  limb.arm[3] = plus(scaled(pole, Math.cos(roll)), cross(axis, pole), Math.sin(roll));
  wristAt(limb, c);
}

function rollPalm(hand, roll) {
  if (!roll) return;
  const [right, back, ahead] = hand.frame;
  const across = plus(scaled(right, Math.cos(roll)), back, Math.sin(roll));
  hand.frame = [across, cross(ahead, across), ahead];
}

export function takeGlass(after, sides, fingers, frame) {
  catchTheLight(after, sides[0]);
  const t = after-(takes-.048);
  const touch = soft(after, when.glove-.40, when.glove);
  if (touch > 0 && t < .93) {
    const [r, u, f, middle] = frame;
    const left = gripGlass([r, scaled(u, -1), f, middle], 1, .115);
    // Slide the opening glove off the outer corner, then behind the
    // plate, before letting the arm follow the swimming stroke again.
    const letsGo = soft(t, .012, .139), behind = soft(t, .070, .24);
    left.at = plus(plus(plus(left.at, r, .059*letsGo), u, -.012*letsGo), f, .0025*letsGo-.076*behind);
    left.at = plus(left.at, r, .142*(1-soft(after, when.glove-.125, when.glove-.03)));
    const retreat = plus(sides[0].hand.origin, f, -.097);
    left.at = mixed(left.at, retreat, soft(t, .042, .345));
    pin(sides[0], fingers[0], left, touch*(1-soft(t, .636, .93)),
      soft(after, when.glove, when.glove+.27)*(1-soft(t, .032, .16)), touch*(1-soft(t, .038, .436)), soft(t, .053, .206)*(1-soft(t, .32, .55)));
    const give = soft(t, -.23, .024)*(1-soft(t, .105, .36));
    elbowAround(sides[0], -.568*touch*(1-soft(t, .012, .326))-.145*give);
    rollPalm(sides[0].hand, .47*soft(t, .055, .244)*(1-soft(t, .245, .38)));
  }
  if (t > -.18) {
    const right = gripGlass(frame, 1, Math.min(.102, gripsAt(after)[0]+.037*(1-soft(t, .27, .94))));
    const holding = soft(t, -.18, .017)*(1-soft(after, when.faces-2.68, when.faces-2.20));
    // Reach alongside the glass first, then move in across the rim.
    const towardsHer = unit(plus(sides[1].arm[0], right.at, -1));
    right.at = plus(plus(right.at, frame[0], .058*(1-soft(t, -.047, .044))), towardsHer, .082*(1-soft(t, -.086, .011)));
    pin(sides[1], fingers[1], right, holding, soft(t, -.106, -.004));
    elbowAround(sides[1], -.54*soft(t, -.18, -.038)*(1-soft(t, .06, .28)));
  }
}
