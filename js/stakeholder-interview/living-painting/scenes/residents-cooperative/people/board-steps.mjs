import {minus, smoothstep} from '../../../solid.mjs';
import {FACES, ROUND, SHIFTS, STANDS, STEPS, TIPTOE} from './board-acts.mjs';
import {acts, eased} from './calm.mjs';
import {placed, turned, WOMAN} from './skeleton.mjs';

/**
 * How the woman at the board stands and steps. Her weight goes over one foot before the other one leaves the floor,
 * and while that one is in the air she already moves along with it. Her hips are as high as her legs allow: the foot
 * behind her comes up on its ball, the one ahead rolls on its heel, and a leg in the air bends.
 */

const DEGREE = Math.PI / 180;
export const SIDES = [['R', 1], ['L', -1]];

const ANKLE = .1, SOLE = .004, BALL = .115, HEEL = .055;     // the ankle over the floor, and from it to parts of the foot
const MIDDLE = .045;                                         // from the ankle to the part of the foot that carries her
const LEG = (WOMAN.thigh + WOMAN.shank) * .9988;             // from hip to ankle, with a knee that is not locked
const SOFT = .009;                                           // metres over which one limit gives way to another
const HEEL_UP = 34, TOES_UP = 12, ON_TOES = 23;              // degrees by which a foot rolls
const LIFTED = .045, BENDS = .09;                            // metres: a foot in the air, and how much shorter its leg may be

const mix = (a, b, share) => a.map((value, i) => value + (b[i] - value) * share);
export const headingOf = yaw => [[Math.sin(yaw), 0, Math.cos(yaw)], [Math.cos(yaw), 0, -Math.sin(yaw)], [0, 1, 0]];
/** The larger of a value and zero, without a corner. */
const above = value => (value > 40 * SOFT ? value : SOFT * Math.log(1 + Math.exp(value / SOFT)));

/** The steps of each foot, with the place they start from and how far they lead ahead of her. */
const STRIDES = Object.fromEntries(SIDES.map(([side]) => {
  let from = STANDS[side];
  return [side, STEPS.filter(step => step.side === side).map(step => {
    const [x, z] = minus(step.to, from), stride = {...step, from, ahead: z * Math.cos(FACES.first * DEGREE) + x * Math.sin(FACES.first * DEGREE)};
    from = step.to;
    return stride;
  })];
}));
/** Before a foot leaves, its heel comes up, or its toes if it goes back. A step back lands on the ball of the foot, one ahead on the heel, one aside flat. */
const ROLLS = Object.fromEntries(SIDES.map(([side]) => [side, STRIDES[side].flatMap(({lifts, lands, ahead}) => [
  [lifts - .3, .4, ahead < -.08 ? -9 : 18], [lifts + .1, lands - lifts - .1, ahead < -.08 ? 12 : ahead > .08 ? -6 : 3], [lands - .02, .26, 0],
])]));

const WEIGHT = [
  ...STEPS.flatMap(({side, lifts, lands, then}) => [[lifts - .68, .76, side === 'R' ? .1 : .9], [lifts + .12, lands - lifts + .55, then]]), ...SHIFTS,
].sort(([a], [b]) => a - b);
/** Before she shifts her weight to one foot, the other one pushes her over: for a moment it carries more. */
const pushesOff = time => STEPS.reduce((sum, {side, lifts}) => {
  const u = (time - lifts + .95) / .45;
  return u > 0 && u < 1 ? sum + (side === 'R' ? .05 : -.05) * Math.sin(Math.PI * u) ** 2 : sum;
}, 0);
/** The share of her weight that is over the right foot. */
export const weightAt = time => Math.min(1, Math.max(0, acts(time, WEIGHT, STANDS.weight) + pushesOff(time)));

/** Where a foot is, how far it has rolled up on its ball, and how far it is through a step, if it is in the air. */
function footAt(side, time) {
  const roll = acts(time, ROLLS[side]) + ON_TOES * acts(time, TIPTOE);
  const last = STRIDES[side].findLast(({lifts}) => time > lifts);
  if (!last) return {place: STANDS[side], roll, up: 0};
  const u = (time - last.lifts) / (last.lands - last.lifts);
  if (u >= 1) return {place: last.to, roll, up: 0};
  return {place: mix(last.from, last.to, eased(u)), roll, up: LIFTED * Math.sin(Math.PI * u ** .92) ** 1.25, u, stride: last};
}

/** The point on the floor that carries her. */
export function overFeet(time) {
  const toes = acts(time, TIPTOE) * (BALL - MIDDLE);
  const [right, left] = SIDES.map(([side]) => {
    const [x, z, yaw] = footAt(side, time).place;
    return [x + Math.sin(yaw * DEGREE) * (MIDDLE + toes), z + Math.cos(yaw * DEGREE) * (MIDDLE + toes)];
  });
  return mix(left, right, weightAt(time));
}

/** Ankle and toes of a foot that has rolled by so many degrees: over its ball, or over its heel when the toes are up. */
function footFrames({place: [x, z, yaw], up}, roll) {
  const flat = headingOf(yaw * DEGREE), axes = turned(flat, {pitch: roll * DEGREE});
  const toesUp = roll < 0 ? (BALL + HEEL) * Math.sin(-roll * DEGREE) : 0;
  const ball = {at: [x + flat[0][0] * BALL, up + toesUp + SOLE, z + flat[0][2] * BALL], axes};
  return {foot: {at: placed(ball, [-BALL, 0, ANKLE - SOLE]), axes}, toes: {at: ball.at, axes: roll < 0 ? axes : flat}};
}

/** The highest that a hip may be over this place on the floor, for a leg whose foot has rolled so far. */
function hipOver(foot, roll, [x, z]) {
  const [ankleX, ankleY, ankleZ] = footFrames(foot, roll).foot.at;
  return ankleY + Math.sqrt(Math.max(.01, LEG * LEG - (x - ankleX) ** 2 - (z - ankleZ) ** 2));
}

/** The roll that lets a leg reach furthest: up on the ball if the foot is behind her, back on the heel if it is ahead. */
function furthest(foot, free, over) {
  let [low, high] = [foot.roll - TOES_UP * free, foot.roll + HEEL_UP * free];
  for (let k = 0; k < 14; k++) {
    const [a, b] = [low + (high - low) / 3, high - (high - low) / 3];
    if (hipOver(foot, a, over) < hipOver(foot, b, over)) low = a; else high = b;
  }
  return (low + high) / 2;
}

/** How far a foot on the floor rolls because its leg would be too short for the hip to be at this place. */
function givesWay(foot, most, [x, y, z]) {
  const spare = roll => hipOver(foot, roll, [x, z]) - y;
  const now = spare(foot.roll), wanted = now + above(-now);
  if (wanted - now < 1e-4) return 0;
  let [from, to] = [foot.roll, most];
  for (let k = 0; k < 16; k++) {
    const middle = (from + to) / 2;
    if (spare(middle) < wanted) from = middle; else to = middle;
  }
  return from - foot.roll;
}

/** Hips and feet at a moment. `hipsAt` gives where her hips are over the floor: `at`, `upright` directions, `list` and the share `carried` by the right foot. */
function standAt(time, hipsAt) {
  const {at, upright, list, carried} = hipsAt(time);
  const feet = SIDES.map(([side, sign], i) => {
    const foot = footAt(side, time), light = smoothstep(.2, .85, 1 - (i ? 1 - carried : carried));
    const free = foot.stride ? 1 - (1 - light) * (1 - smoothstep(0, .25, foot.u) * smoothstep(1, .75, foot.u)) : light;
    const under = [0, 2].map((axis, k) => at[k] + upright[1][axis] * sign * WOMAN.hip * Math.cos(list));
    const most = furthest(foot, free, under), drops = sign * WOMAN.hip * Math.sin(list);
    const bends = foot.stride ? BENDS * Math.sin(Math.PI * foot.u) ** 3 : 0;
    return {foot, under, most, drops, limit: hipOver(foot, most, under) - drops + bends};
  });
  const high = -SOFT * Math.log(feet.reduce((sum, {limit}) => sum + Math.exp(-limit / SOFT), 0)) - .001;
  return {high, feet: feet.map(({foot, under: [x, z], most, drops}) => ({foot, hip: [x, high + drops, z], most}))};
}

/** How far the foot gives way at the moment it leaves the floor and when it is back: in the air it passes from one to the other. */
const known = new Map();
function rollsIn(stride, side, hipsAt) {
  const key = `${side}${stride.lifts}`;
  if (!known.has(key)) {
    known.set(key, [stride.lifts, stride.lands].map(time => {
      const {foot, hip, most} = standAt(time, hipsAt).feet[side];
      return givesWay({...foot, up: 0}, most, hip);
    }));
  }
  return known.get(key);
}

/** The height of her hips, and the frames of both feet, for hips that move over the floor as `hipsAt` says. */
export function legsAt(time, hipsAt) {
  const {high, feet} = standAt(time, hipsAt);
  return {high, feet: feet.map(({foot, hip, most}, side) => {
    if (!foot.stride) return footFrames(foot, foot.roll + givesWay(foot, most, hip));
    const [left, lands] = rollsIn(foot.stride, side, hipsAt), {u} = foot;
    const frames = footFrames(foot, foot.roll + left * (1 - smoothstep(0, .6, u)) + lands * smoothstep(.5, 1, u));
    // A foot in the air comes along with its leg.
    const leg = minus(frames.foot.at, hip), far = Math.hypot(...leg), closer = above(far - LEG) / far;
    return Object.fromEntries(Object.entries(frames).map(([name, {at, axes}]) => [name, {at: at.map((value, i) => value - leg[i] * closer), axes}]));
  })};
}

export const within = time => ((time % ROUND) + ROUND) % ROUND;
