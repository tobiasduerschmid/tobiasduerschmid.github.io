// Give the two hands room to change places on the narrow edge of
// the marked plate. The body floats away from the edge as she draws
// it towards her. The arm bends around the light on the left strap.
import { soft } from '../cold-plates-cameras.mjs';
import { smoothly } from './glass-curves.mjs';
import { moments, rimHeight } from './glass-light-steps.mjs';
import { glassAxes, gripGlass, plateAtGrip } from './glass-plate-hold.mjs';
import { when } from './glass-scenes.mjs';
import { takes } from './glass-shelf.mjs';
import { cross, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';
import { swung } from './archive-suit-frames.mjs';
import { elbowAround, pin, wristAt } from './archive-grip.mjs';

// Seconds from the change of hands, chest recoil (metres), left and
// right elbow swivel (radians), travel of the free hand (metres).
// The clamped ends blend into the swim with no change in velocity.
const transfer = smoothly([
  [-1.36, 0, 0, 0, 0, 0, 0, 0, 0],
  [-1.09, .012, .011, .007, -.053, .125, .019, -.005, 0],
  [-.87, .027, .015, .039, -.039, .363, -.064, .005, .028],
  [-.66, .039, .001, .096, -.047, .738, .001, .033, .026],
  [-.48, .044, .009, .114, -.109, .875, .048, .019, .025],
  [-.27, .024, -.001, .073, -.104, .713, .002, -.03, .032],
  [-.03, -.036, -.02, .041, -.012, 1.602, -.031, -.013, .032],
  [.2, -.064, .027, .037, -.146, 1.54, -.036, .057, .025],
  [.4, -.06, .019, .025, -.331, .825, .026, .037, .015],
  [.58, -.037, .001, .012, -.146, -.178, .023, .012, .007],
  [.815, -.008, -.006, -.006, -.03, -.218, -.033, -.011, -.027],
  [1.13, 0, 0, 0, 0, 0, 0, 0, 0],
], ['first', 'last']);

// Seconds from the moment she uncovers the light. Lead with the
// elbow as she raises her palm, then let the wrist drift to her side.
const uncover = smoothly([
  [-7.53, 0, 0, 0, 0, 0, 0, 0, 0],
  [-6.56, -.007, .004, -.002, -.626, -.054, -.005, .003, 0],
  [-5.73, 0, 0, .003, .277, .035, .001, -.001, 0],
  [-5.12, -.007, .003, -.002, -.326, .016, -.003, .002, 0],
  [-4.66, -.02, .013, -.009, -.988, -.052, -.011, .006, -.004],
  [-4.18, -.024, .015, -.009, -1.141, .02, -.012, .008, -.005],
  [-3.83, -.016, .009, -.006, -.722, .025, -.011, .003, -.003],
  [-3.46, .001, -.002, -.001, -.037, -.031, .006, .001, .001],
  [-3.18, -.003, .005, .013, .252, -.036, .007, -.001, .004],
  [-2.8, -.015, .022, .016, -.05, .026, -.011, .007, .001],
  [-2.35, .003, .007, -.002, -.07, .045, .006, -.001, -.001],
  [-1.72, -.001, .021, .013, -.103, -.063, -.007, .002, 0],
  [-1.06, .002, .001, -.004, -.105, .026, .006, -.002, 0],
  [-.58, -.018, .01, -.004, -.153, .213, -.016, .006, .001],
  [-.25, .004, .057, .054, -.168, .252, .044, -.018, .004],
  [.05, .033, .04, .079, -.254, .369, -.037, -.026, .012],
  [.32, .014, .013, .026, -.513, .272, .021, .015, .015],
  [.71, -.029, .022, .016, -.491, .214, -.02, .004, .006],
  [1.02, -.019, .012, .033, -.483, .289, -.039, .013, .016],
  [1.42, -.011, .026, .026, -.241, .415, .006, .003, -.002],
  [1.83, -.011, .026, .005, -.408, .252, -.021, .014, -.001],
  [2.27, -.005, .019, .001, -.278, .082, -.002, .008, -.004],
  [2.7, -.005, .009, 0, -.066, .171, 0, 0, -.002],
  [3.1, .01, .002, .005, -.014, .165, -.001, 0, .003],
  [3.7, 0, 0, 0, 0, 0, 0, 0, 0],
], ['first', 'last']);

function makeRoom({ hips, chest, head, sides }, pose, blades, free) {
  const [x, y, z, left, right, ...hand] = pose;
  const drift = through(chest.frame, [-x, -y, -z]);
  for (const bone of [hips, chest, head]) bone.origin = plus(bone.origin, drift);
  for (const [i, side] of sides.entries()) {
    for (let j = 0; j < 3; j++) side.leg[j] = plus(side.leg[j], drift);
    side.foot.origin = side.leg[2];
    // Carry both arm bones with the shoulder, then reach back to
    // the grip. Transport its bend plane to avoid a flip at full reach.
    const [a, b, c, pole] = side.arm;
    const move = plus(drift, chest.frame[2], blades[i]);
    const root = plus(a, move), wrist = plus(c, through(chest.frame, hand), free[i]);
    const bend = swung(pole, unit(plus(c, a, -1)), unit(plus(wrist, root, -1)));
    side.arm = [root, plus(b, move), plus(c, move), bend];
    wristAt(side, wrist);
    elbowAround(side, i ? right : left);
  }
}

// On the close two-shot she brings her free hand under the far corner.
// Roll both wrists with the same pane, then free the left to find the rail.
function steadyCorner(t, [left, right], fingers) {
  const fold = soft(t, -.45, .88)*(1-soft(t, 1.36, 2.48));
  const lift = soft(t, .24, 1.08)*(1-soft(t, 1.59, 2.53));
  const [, u, f] = glassAxes(right.hand.frame);
  const angle = -.104*fold+.073*soft(t, 1.38, 2.53);
  right.hand.frame = right.hand.frame.map(axis => {
    const across = cross(f, axis);
    return plus(plus(axis, across, Math.sin(angle)), cross(f, across), 1-Math.cos(angle));
  });
  wristAt(right, plus(plus(right.hand.origin, u, .039*lift), f, .026*fold));
  const [side, up, front, centre] = plateAtGrip(right.hand, rimHeight);
  const grip = gripGlass([scaled(side, -1), up, front, centre], 1, -.038);
  const reach = soft(t, -.27, .68)*(1-soft(t, 1.88, 2.63));
  const turn = soft(t, -.42, .61)*(1-soft(t, 1.84, 2.65));
  const close = soft(t, .46, .91)*(1-soft(t, 1.66, 2.06));
  const clear = 1-soft(t, .47, .83)+soft(t, 1.73, 2.13);
  grip.at = plus(grip.at, side, -.066*clear);
  left.arm[3] = mixed(left.arm[3], through([side, up, front], [-.44, -.84, -.51]), turn);
  pin(left, fingers, grip, reach, close, turn, 2.72*turn*(1-turn));
}

export function followGlass(after, body, fingers) {
  const t = after-takes;
  if (t > -1.36 && t < 1.13) {
    const blades = [
      .032*soft(t, -1.14, -.43)*(1-soft(t, .33, .82)),
      .042*soft(t, -1.07, -.48)*(1-soft(t, .38, 1.02)),
    ];
    // Never offset the fingers while they're touching the glass.
    makeRoom(body, transfer(t), blades, [soft(t, .035, .27), 1-soft(t, -.512, -.257)]);
  }
  const u = after-moments.letsGo;
  if (u > -7.53 && u < 3.70) {
    const blades = [
      .027*soft(u, -3.55, -2.7)*(1-soft(u, 1.21, 2.2)),
      .024*soft(u, -.91, .05)*(1-soft(u, 1.84, 3.04)),
    ];
    makeRoom(body, uncover(u), blades, [1-soft(u, -3.2, -2.55)+soft(u, -.47, .03), 0]);
  }
  const drop = after-moments.moves;
  const turn = soft(drop, .01, .39)*(1-soft(drop, .44, .89));
  if (turn) elbowAround(body.sides[0], .76*turn);
  // As she tucks the plate against her chest, let the empty arm
  // float outside the bulky belt and the catch on the case.
  const rest = soft(u, 2.77, 4.61);
  if (rest) makeRoom(body, [0, 0, 0, -.96*rest, 0, -.066*rest, .008*rest, .014*rest], [0, 0], [1, 0]);
  if (after > when.faces-.45) steadyCorner(after-when.faces, body.sides, fingers);
}
