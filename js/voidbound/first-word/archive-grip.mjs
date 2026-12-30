// The solved arms have momentum but the glass is rigid. Pin the gloves to
// its edge during the handoff, preserving both bone lengths and elbow planes.
import { soft } from '../cold-plates-cameras.mjs';
import { glide } from './glass-curves.mjs';
import { forms } from './glass-fingers.mjs';
import { rimHeight, moments } from './glass-light-steps.mjs';
import { palmInLight } from './glass-plate-light.mjs';
import { swung } from './archive-suit-frames.mjs';
import { gripGlass } from './glass-plate-hold.mjs';
import { herBay, inBay, when } from './glass-scenes.mjs';
import { takes } from './glass-shelf.mjs';
import { pinLimb } from './glass-suit-pose.mjs';
import { cross, dot, mixed, plus, scaled, unit } from './glass-vectors.mjs';

const upright = (x, y) => [x, y, cross(x, y)];

export function wristAt(limb, target) {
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
// The thumb tucks in and the four padded tips stay together as a brush.
// These bends put all five tips within half a millimetre of the pane.
const brushing = [
  [-14.29, -.50, .94, 4], [-19.89, -10, -11, 1], [-11.54, -12, -10, 0],
  [-13.25, -12, -10, -1], [-18.60, -11, -11, -2],
];

// Two strokes away from the writing, then one along its top border.
// Follow through the change of viewpoint mid-stroke. On the return trips
// lift the entire glove off the ridge before crossing the clean glass.
function brushAt(t) {
  const clear = glide(t, -.12, 1.16, .41, .43);
  const reset = glide(t, 1.21, 1.89, .29, .29);
  const reveal = glide(t, 1.94, 3.36, .46, .52);
  const reach = glide(t, 3.66, 4.45, .35, .38);
  const finish = glide(t, 4.37, 5.72, .51, .53);
  const withdraw = glide(t, 5.87, 7.33, .50, .57);
  const arch = u => 4*u*(1-u);
  const x = .103-.289*clear+.260*reset-.337*reveal+.025*reach+.240*finish-.230*withdraw;
  const z = .166-.039*clear-.040*reset-.033*reveal-.011*reach-.048*finish+.118*withdraw
    -.012*arch(reveal)-.012*arch(finish);
  const angle = .95-.77*clear+.46*reset-.74*reveal+.32*reach+.26*finish-.50*withdraw;
  const lift = (a, b, c, d, h) => h*soft(t, a, b)*(1-soft(t, c, d));
  const height = lift(1.05, 1.39, 1.74, 2.01, .066)+lift(3.32, 3.79, 4.08, 4.51, .068)
    +lift(5.72, 6.16, 7.10, 7.68, .078);
  return { x, z, angle, height };
}

export function wipeGlass(limb, fingers, size, t) {
  const { hand } = limb, [shoulder] = limb.arm;
  const { x, z, angle, height } = brushAt(t);
  const toward = [Math.sin(angle), 0, -Math.cos(angle)];
  const dy = padHeight*size+height-shoulder[1];
  // Keep the palm planted as the moving shoulder reaches the limit of
  // the sleeve. Ease into the last centimetre without locking the elbow.
  const reach = Math.sqrt(Math.max(0, (.539*size)**2-dy*dy));
  const along = [x-shoulder[0], 0, z-shoulder[2]];
  const span = Math.max(.00001, Math.hypot(...along));
  const shorter = Math.max(0, span-reach+.016);
  const give = shorter+.016*Math.expm1(-shorter/.016);
  limb.arm[3] = unit(plus([-.35, 0, 1], toward, -.45));
  wristAt(limb, plus(plus(shoulder, [0, dy, 0]), along, 1-give/span));
  // When the hand reaches across the body the elbow must go out
  // with it, or the forearm rolls through the wrist. Preserve the pad
  // angle and the contact point, and turn about shoulder to wrist.
  const [a, b, c] = limb.arm;
  const axis = unit(plus(c, b, -1)), outside = unit(cross(axis, plus(b, a, -1)));
  const turn = Math.atan2(cross(axis, outside)[1], outside[1]);
  elbowAround(limb, .95*Math.max(0, turn-1.20));
  const fore = unit(plus(hand.origin, limb.arm[1], -1));
  const forward = unit(mixed(toward, [fore[0], 0, fore[2]], .68-.31*soft(t, 3.31, 4.36)));
  const side = cross([0, 1, 0], forward);
  const ahead = plus(scaled(forward, Math.cos(pitch)), [0, -Math.sin(pitch), 0]);
  const right = plus(scaled(side, Math.cos(roll)), cross(ahead, side), Math.sin(roll));
  hand.frame = [right, cross(ahead, right), ahead];
  bend(fingers, brushing, 1);
}

// She feels along the top of the pane on two fingers. After it opens
// she catches the fixed bronze lip, three centimetres above the glass.
// The lowest fingertip at this angle is 115.7 mm below the wrist at
// unit scale. Keep the heel of the hand up, carrying the wrist with it.
export function braceDoor(limb, fingers, size, sinceOpening) {
  const [x, y, z] = limb.hand.origin;
  // Start the catch with the recoil. Using the solved wrist height as
  // a clock makes the fingers snap shut as the arm passes the frame.
  const catches = sinceOpening >= 0;
  const rests = catches ? soft(sinceOpening, .045, .41) : 1-soft(y, .093, .295);
  if (!rests) return;
  const high = .1165*size;
  const lands = glide(sinceOpening, .35, .94, .23, .31);
  const at = catches
    ? [-.151-.059*lands, .03+high+.272*(1-lands), .344+.093*lands]
    : [x, high+Math.max(0, y-.040), z];
  const angle = 40*Math.PI/180;
  pin(limb, fingers, {
    at, ahead:[0, -Math.sin(angle), -Math.cos(angle)],
    back:[0, 1, 0], around:pressing,
  }, rests, rests);
  // Let her elbow swing out as the shoulder drops behind the wrist.
  if (catches) elbowAround(limb, .72*rests*(1-lands));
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
  if (close) bend(fingers, grip.around, close);
}

export function bend(fingers, around, close) {
  for (const [n, finger] of fingers.entries()) {
    for (let k = 0; k < finger.length; k++) finger[k] += (around[n][k]*Math.PI/180-finger[k])*close;
  }
}

// Near a half turn, blending two backs of a glove can cancel them
// out. Aim the fingers first, then turn by a fraction of the signed
// angle around them. Leading with the thumb softens the unrolling.
function turnGlove([, back, from], target, ahead, share, lead = 0) {
  const start = swung(back, from, ahead), end = swung(target.back, target.ahead, ahead);
  const turn = share*Math.atan2(dot(cross(start, end), ahead), dot(start, end))+lead*share*(1-share);
  const over = plus(scaled(start, Math.cos(turn)), cross(ahead, start), Math.sin(turn));
  return [cross(over, ahead), over, ahead];
}

function catchTheLight(after, limb) {
  const { shifts, inHerPalm, moves, letsGo } = moments;
  // The wrist starts turning before the reach itself.
  const release = 1-soft(after, moves, letsGo+.18);
  const turns = soft(after, shifts-.35, inHerPalm-.40)*release;
  if (!turns) return;
  const lift = soft(after, shifts-.20, inHerPalm-.47)*release;
  const target = palmInLight(after), { hand } = limb;
  limb.arm[3] = unit(mixed(limb.arm[3], target.elbow, lift));
  const retreat = 4*lift*(1-lift)*soft(after, moves, letsGo);
  wristAt(limb, plus(mixed(hand.origin, target.at, lift), inBay(herBay, [-.106, -.057, -.064]), retreat));
  const [, elbow, wrist] = limb.arm, fore = unit(plus(wrist, elbow, -1));
  const toward = unit(mixed(hand.frame[2], target.ahead, turns));
  const ahead = unit(mixed(toward, fore, 1.55*turns*(1-turns)));
  hand.frame = turnGlove(hand.frame, target, ahead, turns, .54);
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
  const t = after-takes;
  const [r, u, f, middle] = frame;
  const touch = soft(after, when.glove-.58, when.glove-.025);
  const rolls = glide(after, when.glove-.70, when.glove-.03, .21, .23);
  if (rolls && t < 1.12) {
    const left = gripGlass([r, scaled(u, -1), f, middle], 1, .120);
    const release = soft(t, .006, .246)*(1-soft(t, .36, .86));

    // Lead with an open thumb outside the edge. Slide straight onto
    // the shelf lip, then wait for the fingers to close before pulling.
    const space = 1-glide(after, when.glove-.28, when.glove+.03, .15, .15);
    const opens = soft(t, .017, .21), down = glide(t, .01, .455, .18, .24);
    left.at = plus(plus(plus(left.at, r, .080*space+.075*opens), u, -.234*down), f, -.023*opens-.029*down);
    const retreat = plus(sides[0].arm[0], inBay(herBay, [-.046, -.329, .245]));
    left.at = mixed(left.at, retreat, glide(t, .105, .558, .20, .245));
    const before = sides[0].hand.frame;
    pin(sides[0], fingers[0], left, touch*(1-soft(t, .525, 1.12)),
      soft(after, when.glove-.08, when.glove+.26)*(1-soft(t, .006, .235)),
      touch*(1-soft(t, .056, .795)), 1.12*soft(t, .016, .219)*(1-soft(t, .44, .81)));
    if (touch < 1) {
      const { hand } = sides[0];
      hand.frame = turnGlove(before, left, hand.frame[2], rolls);
    }
    elbowAround(sides[0], -.576*touch*(1-soft(t, .01, .46))-.26*soft(t, -.48, -.06)*(1-soft(t, .15, .50)));
    bend(fingers[0], forms.open, .86*release);
    rollPalm(sides[0].hand, .28*soft(t, .048, .29)*(1-soft(t, .29, .65)));
  }
  if (t > -.96) {
    const right = gripGlass(frame, 1, rimHeight);
    const hold = glide(t, -.96, -.247, .353, .348)*(1-soft(after, moments.sees+.82, moments.sees+1.76));
    // The plate glides towards the receiving hand. The upper grip has
    // to close before she can relax her thumb on the lower one.
    const free = 1-glide(t, -.57, -.141, .20, .224);
    right.at = plus(plus(plus(right.at, r, .128*free), u, -.131*(1-soft(t, -.66, -.29))), f, -.007*free);
    pin(sides[1], fingers[1], right, hold, 0, hold, free*.58*hold);
    elbowAround(sides[1], -1.66*soft(t, -.48, .126)*(1-soft(t, .15, .73)));
    bend(fingers[1], right.around, soft(t, -.467, -.123));
    // Cradle the edge on her own side of the chest. Leave the
    // space between the two suits clear as their shoulders meet.
    const cradle = soft(after, when.faces-2.16, when.faces-.53);
    // Leave the work light on the shoulder strap. Her wrist leads the
    // turn around its reflector and settles with room for the housing.
    const pastLamp = soft(after, moments.turns-.16, moments.turns+.54)*
      (1-soft(after, moments.turns+.86, moments.looksUp-.11));
    const clearance = .108*pastLamp+.071*cradle;
    if (clearance) wristAt(sides[1], plus(sides[1].hand.origin, f, clearance));
    if (cradle) {
      const [leftArm, rightArm] = sides;
      wristAt(rightArm, plus(rightArm.hand.origin, inBay(herBay, [.103, .035, .054]), cradle));
      wristAt(leftArm, plus(leftArm.hand.origin, inBay(herBay, [0, -.065, -.054]), cradle));
    }
  }
}
