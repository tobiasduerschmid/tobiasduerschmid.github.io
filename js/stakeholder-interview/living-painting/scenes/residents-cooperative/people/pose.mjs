import {minus, smoothstep, unit} from '../../../solid.mjs';
import {groundAt, onRamp} from './airlock.mjs';
import {standing} from './floor.mjs';
import {FOOT, thighOf} from './gait.mjs';
import {sunShadow} from './shadows.mjs';

/** The skeleton of someone who walks behind a trolley, in metres. */

const DEGREE = Math.PI / 180;
const HIP = .09, FOOT_SIDE = .065;               // half the width between the hips, and between the feet
const SWAY = .026, SURGE = .012, TURN = 7 * DEGREE, LIST = 4 * DEGREE;
const HEAD = {sways: .012, nods: .007};          // metres by which the crown moves over the neck
const KEEPS_RIGHT = .3;                          // of the painted distance from the middle of the trolley
const TO_MIDDLE = [.3, 3.2];                     // on this part of the way she comes to walk right behind the trolley
const LEAN = {going: 9 * DEGREE, climbing: 7 * DEGREE};        // more than in the painting: she puts her weight into it

const LEANS_BACK = .06;                          // hips further from the handle while the trunk leans into the climb

/** The joint between two others, for bones of these lengths; it gives towards `side`. */
function jointBetween(from, to, [first, second], side) {
  const span = minus(to, from);
  const reach = Math.min(Math.hypot(...span), first + second - .001);
  const down = unit(span);
  const along = (reach * reach + first * first - second * second) / (2 * reach);
  const out = Math.sqrt(Math.max(0, first * first - along * along));
  const slant = side[0] * down[0] + side[1] * down[1] + side[2] * down[2];
  const way = unit(side.map((value, i) => value - down[i] * slant));
  return from.map((value, i) => value + down[i] * along + way[i] * out);
}

/** How a trolley stands whose rear axle has come this far: both axles on the ground. */
export function trolleyStance(way, gone, wheelbase) {
  const [at, heading] = way.along(gone);
  const level = standing(at, heading);
  const [rear, front] = [0, wheelbase].map(forward => {
    const [x, , z] = level.place(forward, 0, 0);
    return groundAt([x, z]);
  });
  return standing(at, heading, {raised: rear, slope: Math.asin((front - rear) / wheelbase)});
}

/**
 * How far she has come when her trolley has come `rolled` metres. She sets off closer to it than she walks. On the
 * ramp its handle tips back and she gives way, with her hips a little further behind while she leans into the climb.
 */
export function walkerGone({way, build, wheelbase}, rolled) {
  const trolley = trolleyStance(way, rolled, wheelbase);
  const [forward, side, up] = build.handR;
  const [x, , z] = trolley.place(forward, side, up), [flatX, , flatZ] = trolley.place(forward, side, 0);
  const [hipX, , hipZ] = trolley.place(build.pelvis, 0, 0);
  return rolled - Math.hypot(x - flatX, z - flatZ) - LEANS_BACK * onRamp([hipX, hipZ]) - build.follows * smoothstep(.1, 1.5, rolled);
}

const between = (a, b, share) => a + (b - a) * share;

/** Joints in space for a body whose trolley has come `rolled` metres. */
export function walkerPose({way, gait, build, wheelbase}, rolled) {
  const trolley = trolleyStance(way, rolled, wheelbase);
  const gone = walkerGone({way, build, wheelbase}, rolled);
  const middle = gone => build.side * (1 - (1 - KEEPS_RIGHT) * smoothstep(...TO_MIDDLE, gone));
  const [at, heading] = way.along(gone);
  const flat = standing(at, heading);
  const ahead = [Math.sin(heading), 0, Math.cos(heading)];
  const [x, , z] = flat.place(build.pelvis, 0, 0);
  const near = [-.3, -.15, 0, .15, .3].map(step => groundAt([x + ahead[0] * step, z + ahead[2] * step]));
  const ground = near.reduce((sum, value) => sum + value, 0) / near.length;
  const climbing = onRamp([x + ahead[0] * .2, z + ahead[2] * .2]);
  const stance = standing(at, heading, {raised: ground});

  const {side, rise, turn, surge, after} = gait.rhythm(gone);
  const atRest = gait.rhythm(0);
  const lean = LEAN.going * smoothstep(0, .5, gone) + LEAN.climbing * climbing;
  const across = SWAY * (side - atRest.side) + middle(gone) - build.side;
  // The legs carry the hips. In the first step they come from where they were painted.
  const up = (gait.hips(gone) - build.hipHeight) * smoothstep(0, .35, gone);
  const yaw = TURN * (turn - atRest.turn);
  const list = LIST * (side - atRest.side);
  const drive = SURGE * (surge - atRest.surge);

  // The hips tilt about the one that carries, so its height is the one the legs give.
  const tilted = HIP * side * list;

  /** A point of the trunk leans and twists with the hips, and the shoulders turn a little against them. */
  const trunk = ([forward, right, height]) => {
    const above = height - build.hipHeight;
    const chest = smoothstep(0, .35, above);
    const twist = yaw * (1 - 1.35 * chest), tilt = list * (1 - 1.2 * chest);
    const f = forward - build.pelvis, r = right - build.side;
    return stance.place(forward + r * twist + above * lean + drive * chest, right - f * twist + across - SWAY * (side - atRest.side) * .4 * chest, height + up * (1 - .4 * chest) - tilted * (1 - chest) + r * tilt - above * lean * lean / 2);
  };
  const joints = {ground, view: heading - Math.atan2(x, z)};
  for (const name of ['neck', 'shoulderR', 'shoulderL', 'waist']) joints[name] = trunk(build[name]);
  // The head stays upright and looks ahead while the trunk leans. It is not fixed to it: it nods as she lands, and sways late.
  const [crownAhead, crownRight, crownUp] = build.crown;
  const nod = -HEAD.nods * (rise - atRest.rise), sway = HEAD.sways * (after - atRest.after);
  const head = minus(stance.place(crownAhead + nod, crownRight + sway, crownUp), stance.place(...build.neck));
  joints.crown = joints.neck.map((value, i) => value + head[i]);

  joints.handR = trolley.place(...build.handR);
  joints.elbowR = jointBetween(joints.shoulderR, joints.handR, build.arm.lengths, stance.place(...build.arm.gives).map((value, i) => value - stance.place(0, 0, 0)[i]));
  // Her left hand is hidden in front of her. The elbow follows the shoulder half the way, and the handle the other half.
  const [was, now] = [stance.place(...build.shoulderL), joints.shoulderL];
  const [held, holds] = [stance.place(...build.elbowL), trolley.place(...build.elbowL)];
  joints.elbowL = held.map((value, i) => value + .5 * (now[i] - was[i]) + .5 * (holds[i] - value));

  joints.seat = trunk([build.pelvis, build.side, build.hipHeight]);
  for (const [name, sign] of [['R', 1], ['L', -1]]) {
    const hip = trunk([build.pelvis, build.side + sign * HIP, build.hipHeight]);
    const {from, to, forward, ...foot} = (sign > 0 ? gait.right : gait.left)(gone);
    // A foot belongs to the place on the way where it was set down, and lies on the ground there.
    const [left, next] = [from, to].map(place => {
      const [spot, faces] = way.along(place);
      const here = standing(spot, faces);
      const [heel, tip] = [FOOT.heel, FOOT.tip].map(reach => {
        const [px, , pz] = here.place(build.pelvis + reach, middle(place) + sign * FOOT_SIDE, 0);
        return groundAt([px, pz]);
      });
      const [px, , pz] = here.place(build.pelvis, middle(place) + sign * FOOT_SIDE, 0);
      return {at: [px, pz], faces, raised: groundAt([px, pz]), slope: Math.asin((tip - heel) / (FOOT.tip - FOOT.heel))};
    });
    const stands = standing([0, 1].map(i => between(left.at[i], next.at[i], forward)), between(left.faces, next.faces, forward), {
      raised: between(left.raised, next.raised, forward), slope: between(left.slope, next.slope, forward),
    });
    const ankle = stands.place(foot.ankle[0], 0, foot.ankle[1]);
    joints[`hip${name}`] = hip;
    joints[`ankle${name}`] = ankle;
    joints[`toe${name}`] = stands.place(FOOT.tip, 0, foot.up + .02);
    joints[`knee${name}`] = jointBetween(hip, ankle, [thighOf(build.hipHeight), thighOf(build.hipHeight)], ahead);
    joints[`foot${name}`] = {...foot, stands, ground: groundAt([ankle[0], ankle[2]])};
  }
  return joints;
}

/** What `walkerPose` needs to know about the arm, from where its joints were painted. */
export function armOf({shoulderR, elbowR, handR}) {
  const line = minus(handR, shoulderR), elbow = minus(elbowR, shoulderR);
  const share = (line[0] * elbow[0] + line[1] * elbow[1] + line[2] * elbow[2]) / (line[0] ** 2 + line[1] ** 2 + line[2] ** 2);
  return {lengths: [Math.hypot(...elbow), Math.hypot(...minus(handR, elbowR))], gives: elbow.map((value, i) => value - share * line[i])};
}

/** Shadows on the ground: a faint one under the body, one that the sun throws, and a dark one that each foot leaves as it lifts. */
export function walkerShadows({way, build}, gone, joints) {
  const [at, heading] = way.along(gone);
  const stance = standing(at, heading);
  const feet = ['R', 'L'].map(side => {
    const {stands, up, pitch} = joints[`foot${side}`];
    const lifted = up + .1 * Math.max(0, Math.sin(pitch));
    return {stance: stands, middle: [.07, 0], size: [.13, .05], dark: Math.exp(-lifted * 14), soft: .04 + lifted * .4};
  });
  const [x, , z] = stance.place(build.pelvis, build.side, 0);
  return [
    {stance, middle: [build.pelvis + .02, build.side], size: [.22, .16], dark: .38, soft: .2},
    {...sunShadow([x, z]), size: [.42, .13], dark: .5},
    ...feet,
  ];
}
