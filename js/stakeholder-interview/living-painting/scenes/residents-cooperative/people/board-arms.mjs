import {cross, dot, minus, smoothstep, unit} from '../../../solid.mjs';
import {ARMS, PRESSES} from './board-acts.mjs';
import {onWall, WALL} from './board-view.mjs';
import {acts, track} from './calm.mjs';
import {armTo, BONES, limb, placed, shoulderAt, turned, WOMAN} from './skeleton.mjs';
import {after, against, between, directionsOf, turnOf} from './turning.mjs';

/**
 * The arms of the woman at the board. An arm is described by how its joints are turned, so on the way from one pose to
 * another it turns in shoulder, elbow and wrist, and the hand travels in an arc. No joint turns further than a person's.
 */

const DEGREE = Math.PI / 180;

/** Her hands are open, so their fingers and thumbs have bones of their own. The file of her figure counts all bones in this order. */
export const HER_BONES = BONES.flatMap(name => (name.startsWith('hand') ? ['', 'fingers', 'tips', 'thumb'].map(part => (part ? part + name.at(-1) : name)) : [name]));
const TIPS = .036, THUMB = [.02, -.024, -.009];          // from the knuckles to the next joint; and the root of the right thumb in its hand

/** How far a wrist bends to the palm and to the back of the hand, to its two sides, and how far a forearm turns, in degrees. */
const WRIST = {palm: 55, back: 58, thumb: 14, little: 26}, TURNS = {down: 78, up: 62};
const EASY = {turn: 38, counts: .35};                    // the turn that a forearm likes best, against what the hand is asked for
const RISES = 31, REACHES = .034;                        // how far a collarbone goes up with the arm, in degrees, and ahead with it, in metres

const held = (value, low, high) => Math.min(high, Math.max(low, value));
const mix = (a, b, share) => a.map((value, i) => value + (b[i] - value) * share);
const add = (a, b, far = 1) => a.map((value, i) => value + b[i] * far);
const blend = parts => unit(parts.reduce((sum, [far, way]) => add(sum, way, far), [0, 0, 0]));

/** The joints of an arm: its collarbone, the shoulder against the chest, the elbow, the wrist, and the shape of the hand. */
function jointsOf(chest, {girdle, upper, fore, hand, shape}) {
  const turns = [chest, upper, fore, hand].map(({axes}) => turnOf(axes));
  return {girdle, upper: against(turns[0], turns[1]), fore: against(turns[1], turns[2]), hand: against(turns[2], turns[3]), shape};
}
const partWay = (a, b, {upper, fore, hand}) => ({
  girdle: mix(a.girdle, b.girdle, upper), shape: mix(a.shape, b.shape, hand),
  upper: between(a.upper, b.upper, upper), fore: between(a.fore, b.fore, fore), hand: between(a.hand, b.hand, hand),
});
const bentMore = (fore, angle) => after(fore, [Math.sin(-angle / 2), 0, 0, Math.cos(angle / 2)]);

/** The bones of an arm from its joints. */
function armFrom(chest, sign, {girdle: [raised, ahead], upper, fore, hand, shape: [fingers, tips, thumb]}) {
  const turns = [turnOf(chest.axes)];
  for (const joint of [upper, fore, hand]) turns.push(after(turns.at(-1), joint));
  const [, upperAxes, foreAxes, handAxes] = turns.map(directionsOf);
  const shoulder = shoulderAt(chest, sign, WOMAN, {raised, ahead});
  const elbow = add(shoulder, upperAxes[2], -WOMAN.upperArm), wrist = add(elbow, foreAxes[2], -WOMAN.foreArm);
  const palm = {at: wrist, axes: handAxes}, knuckles = {at: placed(palm, WOMAN.knuckles), axes: turned(handAxes, {pitch: fingers})};
  const [root, side, up] = THUMB;
  return {
    upper: {at: shoulder, axes: upperAxes}, fore: {at: elbow, axes: foreAxes}, hand: palm,
    fingers: knuckles, tips: {at: placed(knuckles, [TIPS, 0, 0]), axes: turned(knuckles.axes, {pitch: tips})},
    thumb: {at: placed(palm, [root, side * sign, up]), axes: turned(handAxes, {yaw: thumb * sign, pitch: thumb * .5})},
  };
}

/**
 * A hand at the end of a forearm, as close to these directions as a person can bring it. The forearm turns it, and half
 * of that turn shows at the elbow; the wrist bends for the rest.
 */
function handOn(fore, sign, wrist, fingersPoint, dorsal) {
  const [ahead, right, up] = fore.axes, points = up.map(value => -value), outward = right.map(value => value * sign);
  // Not turned at all, the thumb is on the side of the elbow's inside, and the back of the hand faces out.
  const wanted = Math.atan2(dot(dorsal, ahead) + EASY.counts * Math.sin(EASY.turn * DEGREE), dot(dorsal, outward) + EASY.counts * Math.cos(EASY.turn * DEGREE));
  const turn = held(wanted, -TURNS.up * DEGREE, TURNS.down * DEGREE);
  const spun = angle => ({
    back: add(outward.map(value => value * Math.cos(angle)), ahead, Math.sin(angle)),
    thumb: add(ahead.map(value => value * Math.cos(angle)), outward, -Math.sin(angle)),
  });
  const {back, thumb} = spun(turn), half = spun(turn / 2);
  const bends = held(Math.atan2(dot(fingersPoint, back), dot(fingersPoint, points)), -WRIST.palm * DEGREE, WRIST.back * DEGREE);
  const aside = held(Math.asin(held(dot(fingersPoint, thumb), -1, 1)), -WRIST.little * DEGREE, WRIST.thumb * DEGREE);
  const straight = add(points.map(value => value * Math.cos(bends)), back, Math.sin(bends));
  const along = unit(add(straight.map(value => value * Math.cos(aside)), thumb, Math.sin(aside)));
  const over = unit(add(back.map(value => value * Math.cos(bends)), points, -Math.sin(bends)));
  return {
    fore: {at: fore.at, axes: [half.thumb, half.back.map(value => value * sign), up]},
    hand: {at: wrist, axes: [along, cross(over, along), over]},
  };
}

/** An arm whose wrist is at a place. The collarbone rises with the arm, and goes ahead with it. */
function reach(chest, sign, wrist, gives) {
  let girdle = [0, 0], arm;
  for (let round = 0; round < 4; round++) {
    arm = armTo(shoulderAt(chest, sign, WOMAN, {raised: girdle[0], ahead: girdle[1]}), wrist, WOMAN, gives);
    const points = arm.upper.axes[2].map(value => -value);
    const elevation = Math.acos(held(-dot(points, chest.axes[2]), -1, 1)) / DEGREE;
    girdle = [RISES * DEGREE * smoothstep(22, 145, elevation), REACHES * Math.max(0, dot(points, chest.axes[0]))];
  }
  return {girdle, ...arm};
}

/** With the hand on the wall: the fingers go on in the direction of the forearm, and the palm lies on what it touches. */
function atWall(name, sign, {chest, upright}, time) {
  const {at, off, cup: closes, edge} = ARMS[name], cup = track(time, closes), beside = track(time, edge) * DEGREE;
  const press = name === 'L' ? acts(time, PRESSES) : 0;
  const [x, y] = onWall(track(time, at));
  const wrist = [x, y, WALL - .03 - .034 * cup - track(time, off) + .007 * press];
  const [ahead, right, up] = upright;
  const arm = reach(chest, sign, wrist, blend([[-.8, up], [.52 * sign, right], [-.12, ahead]]));
  const points = arm.fore.axes[2].map(value => -value);
  const along = unit([points[0] * .75 - sign * .04, points[1] * .75 + .22 + .5 * Math.sin(beside), 0]);
  return jointsOf(chest, {
    ...arm, ...handOn(arm.fore, sign, wrist, unit([along[0], along[1], .1 + .34 * cup]), [sign * Math.sin(beside), 0, -Math.cos(beside)]),
    shape: [5 + 30 * cup + 6 * press, 9 + 26 * cup, 4 + 24 * cup].map(value => value * DEGREE),
  });
}

/** Hanging at her side: a little away from her, a little bent, palm to the thigh. */
function hanging(sign, {chest, upright: [ahead, right, up]}, sways) {
  const upperPoints = blend([[-1, up], [sign * .125, right], [.03 + sways, ahead]]);
  const inside = blend([[.86, ahead], [-sign * .5, right]]);
  const elbow = 17 * DEGREE, inward = unit(add(inside, upperPoints, -dot(inside, upperPoints)));
  const forePoints = blend([[Math.cos(elbow), upperPoints], [Math.sin(elbow), inward]]);
  const from = shoulderAt(chest, sign, WOMAN), bend = add(from, upperPoints, WOMAN.upperArm), wrist = add(bend, forePoints, WOMAN.foreArm);
  const arm = {upper: limb(from, bend, inside), fore: limb(bend, wrist, inside)};
  return jointsOf(chest, {
    girdle: [0, 0], ...arm,
    ...handOn(arm.fore, sign, wrist, blend([[1, forePoints], [.1, ahead], [-sign * .05, right]]), blend([[sign * .88, right], [.45, ahead]])),
    shape: [24, 34, 30].map(value => value * DEGREE),
  });
}

/** On her hip: the elbow goes out and back, the fingers point ahead and down around the hip bone. */
function onHip(sign, {chest, pelvis, upright: [ahead, right, up]}) {
  const wrist = placed(pelvis, [-.035, sign * .192, .15]);
  const arm = reach(chest, sign, wrist, blend([[-.62, ahead], [sign * .78, right], [.05, up]]));
  return jointsOf(chest, {
    ...arm, ...handOn(arm.fore, sign, wrist, blend([[.78, ahead], [-.52, up], [-sign * .34, right]]), blend([[sign * .8, right], [.5, up], [.12, ahead]])),
    shape: [22, 18, -6].map(value => value * DEGREE),
  });
}

/**
 * An arm at a moment. On its way down the upper arm leads and the forearm follows; on its way up the elbow bends first,
 * and the hand comes up close to her.
 */
export function armAt(name, sign, body, time, sways) {
  const {down, hip} = ARMS[name], share = (from, list = down) => acts(time + from, list);
  const wall = atWall(name, sign, body, time);
  const low = {upper: share(0), fore: Math.min(share(-.16), share(.14)), hand: Math.min(share(-.1), share(.05))};
  if (!Object.values(low).some(value => value > 0)) return armFrom(body.chest, sign, wall);
  let resting = hanging(sign, body, sways);
  const rests = {upper: share(0, hip), fore: share(.05, hip), hand: share(-.08, hip)};
  if (Object.values(rests).some(value => value > 0)) {
    resting = partWay(resting, onHip(sign, body), rests);
    resting.fore = bentMore(resting.fore, 22 * DEGREE * Math.sin(Math.PI * rests.upper));
  }
  const joints = partWay(wall, resting, low);
  joints.fore = bentMore(joints.fore, 26 * DEGREE * Math.sin(Math.PI * low.upper));
  return armFrom(body.chest, sign, joints);
}

/** An arm held out a little, with an open hand: the way she was sculpted. */
export function armSpread(chest, sign) {
  const wrist = placed(chest, [.36, sign * .37, .03]), arm = reach(chest, sign, wrist, [sign * .55, -.8, -.25]);
  const points = arm.fore.axes[2].map(value => -value);
  return armFrom(chest, sign, jointsOf(chest, {...arm, ...handOn(arm.fore, sign, wrist, points, [sign, .25, 0]), shape: [0, 0, 0]}));
}
