import {cross, dot, minus, unit} from '../../../solid.mjs';

/**
 * A figure's bones in space. A frame is a place with three directions: where it faces, its right, and its up. A pose
 * gives the frame of every bone, and a rest pose gives those that the sculpted figure was made in.
 */

/** The file of the sculpted man counts them in this order. */
export const BONES = [
  'pelvis', 'belly', 'chest', 'neck', 'head',
  'thighR', 'shinR', 'footR', 'toesR', 'upperR', 'foreR', 'handR',
  'thighL', 'shinL', 'footL', 'toesL', 'upperL', 'foreL', 'handL',
];

const DEGREE = Math.PI / 180;

/**
 * Bodies in metres. Lengths between joints are those that de Leva (1996) gives for young women and men, at this
 * stature; widths of shoulders and hips follow the 2012 survey of US Army personnel. Heights count from the joints of
 * the hips, places ahead and to the right from the middle between them.
 */
const LENGTHS = {
  man: {stature: 1.741, upperArm: .2817, foreArm: .2689, knuckles: .0862, leg: .8488},
  woman: {stature: 1.735, upperArm: .2751, foreArm: .2643, knuckles: .078, leg: .8071},
};
const THIGH = {man: .492, woman: .474};          // the thigh's share of the leg from hip to ankle

function bodyFor(kind, stature, shape) {
  const {stature: measured, leg, ...lengths} = LENGTHS[kind];
  const scale = stature / measured;
  const {upperArm, foreArm, knuckles} = Object.fromEntries(Object.entries(lengths).map(([name, length]) => [name, length * scale]));
  return {...shape, upperArm, foreArm, knuckles: [knuckles, 0, .002], thigh: leg * scale * THIGH[kind], shank: leg * scale * (1 - THIGH[kind])};
}

/** A man of 1.74 m. */
export const MAN = bodyFor('man', 1.735, {
  hip: .092,
  belly: [-.01, .1], chest: [-.022, .24],                 // ahead and up in the frame below
  shoulder: [.002, .186, .266], neck: [-.012, .3345],     // in the frame of the chest
  head: [.012, .082],                                     // in the frame of the neck
  collarbone: .155,
  wrist: [-.082, .034],                                   // from the bar in the palm: ahead, up
});
/** A woman of 1.68 m. */
export const WOMAN = bodyFor('woman', 1.68, {
  hip: .088,
  belly: [-.008, .1], chest: [-.018, .235],
  shoulder: [0, .165, .243], neck: [-.01, .34],
  head: [.012, .085],
  collarbone: .14,
});

export const frame = (at, ahead, right, up) => ({at, axes: [ahead, right, up]});
const along = (base, steps) => base.map((value, i) => value + steps.reduce((sum, [far, way]) => sum + far * way[i], 0));

/** The place of a point given in a frame: ahead, right, up. */
export const placed = ({at, axes}, [ahead, right, up]) => along(at, [[ahead, axes[0]], [right, axes[1]], [up, axes[2]]]);

const spun = (a, b, angle) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [a.map((value, i) => value * c + b[i] * s), b.map((value, i) => value * c - a[i] * s)];
};

/** The directions of a frame after it turned to its right, leaned ahead, and rose on its right side, in radians. */
export function turned([ahead, right, up], {yaw = 0, pitch = 0, roll = 0}) {
  [ahead, right] = spun(ahead, right, yaw);
  [up, ahead] = spun(up, ahead, pitch);
  [right, up] = spun(right, up, roll);
  return [ahead, right, up];
}

const GIVES = .005;

/** The joint between two others, for bones of these lengths; it gives towards `side`. */
function jointBetween(from, to, [first, second], side) {
  const span = minus(to, from);
  // Close to straight a joint would snap, so the last millimetres are given up slowly.
  const whole = first + second, far = Math.hypot(...span), soft = whole - GIVES;
  const reach = Math.max(Math.abs(first - second) + .01, far < soft ? far : whole - GIVES * Math.exp((soft - far) / GIVES));
  const down = unit(span);
  const share = (reach * reach + first * first - second * second) / (2 * reach);
  const out = Math.sqrt(Math.max(0, first * first - share * share));
  const slant = dot(side, down);
  const way = unit(side.map((value, i) => value - down[i] * slant));
  return along(from, [[share, down], [out, way]]);
}

/** The frame of a bone that hangs from one joint to another and faces `ahead` as far as it can. */
export function limb(from, to, ahead) {
  const up = unit(minus(from, to));
  const right = unit(cross(up, ahead));
  return frame(from, cross(right, up), right, up);
}

/** Where a shoulder joint is once its collarbone has been raised by an angle, and has gone ahead by so many metres. */
export function shoulderAt(chest, sign, body, {raised = 0, ahead = 0} = {}) {
  const [forward, right, up] = body.shoulder;
  return placed(chest, [forward + ahead, sign * (right - body.collarbone * (1 - Math.cos(raised))), up + body.collarbone * Math.sin(raised)]);
}

/**
 * An arm from the shoulder to a wrist. Its elbow gives towards `gives`. An elbow is a hinge: the inside of both parts
 * lies in the plane in which it bends.
 */
export function armTo(shoulder, wrist, body, gives) {
  const elbow = jointBetween(shoulder, wrist, [body.upperArm, body.foreArm], gives);
  const [down, on] = [minus(elbow, shoulder), minus(wrist, elbow)].map(unit);
  const outward = minus(elbow, along(shoulder, [[dot(minus(elbow, shoulder), unit(minus(wrist, shoulder))), unit(minus(wrist, shoulder))]]));
  const hinge = unit(Math.hypot(...outward) > 1e-4 ? cross(outward, minus(wrist, shoulder)) : cross(gives, down));
  return {upper: limb(shoulder, elbow, cross(hinge, down)), fore: limb(elbow, wrist, cross(hinge, on))};
}

/** The spine and head from a pelvis, by how far each part is turned, leaned and tilted against `upright` directions. */
export function spineOn(pelvis, upright, {belly, chest, neck, head}, body) {
  const next = (below, [ahead, up], lean) => ({at: placed(below, [ahead, 0, up]), axes: turned(upright, lean)});
  const bones = {pelvis, belly: next(pelvis, body.belly, belly)};
  bones.chest = next({at: placed(pelvis, [body.belly[0], 0, body.belly[1]]), axes: bones.belly.axes}, [body.chest[0] - body.belly[0], body.chest[1] - body.belly[1]], chest);
  bones.neck = next(bones.chest, body.neck, neck);
  bones.head = next(bones.neck, body.head, head);
  return bones;
}

/** A leg from the hip to a foot. The knee points where the foot points. */
export function legTo(pelvis, sign, {foot, toes}, upright, body) {
  const hip = placed(pelvis, [0, sign * body.hip, 0]);
  const outward = foot.axes[1].map(value => value * sign);
  const way = unit(along([0, 0, 0], [[.55, upright[0]], [.45, unit([foot.axes[0][0], 0, foot.axes[0][2]])], [.1, outward]]));
  const knee = jointBetween(hip, foot.at, [body.thigh, body.shank], way);
  return {thigh: limb(hip, knee, way), shin: limb(knee, foot.at, way), foot, toes};
}

/** The bones of one side under the names they have in a pose. */
export const named = (side, parts) => Object.fromEntries(Object.entries(parts).map(([name, value]) => [`${name}${side}`, value]));

/**
 * All bones of a man, from what decides them: `pelvis` as a frame; how `belly`, `chest`, `neck` and `head` lean; and for
 * each side the frame of the `foot` at the ankle and of its `toes`, and the frame of the `grip`, with the bar in the palm.
 */
export function bonesFor({pelvis, upright, belly, chest, neck, head, shoulders = 0, sides}, body = MAN) {
  const bones = spineOn(pelvis, upright, {belly, chest, neck, head}, body);
  for (const [name, sign] of [['R', 1], ['L', -1]]) {
    const {foot, toes, grip} = sides[name];
    Object.assign(bones, named(name, legTo(pelvis, sign, {foot, toes}, upright, body)));
    const wrist = placed(grip, [body.wrist[0], 0, body.wrist[1]]);
    const shoulder = along(shoulderAt(bones.chest, sign, body), [[shoulders, upright[2]]]);
    const gives = along([0, 0, 0], [[-.5, upright[0]], [sign * .34, upright[1]], [-.87, upright[2]]]);
    Object.assign(bones, named(name, {...armTo(shoulder, wrist, body, gives), hand: {at: wrist, axes: grip.axes}}));
  }
  return bones;
}

/** The pose the man was sculpted in: he stands with his feet apart and holds the bar. x runs to his right, y up, z ahead. */
export function restBones() {
  const upright = [[0, 0, 1], [1, 0, 0], [0, 1, 0]];
  const side = sign => ({
    foot: frame([sign * .23, .11, -.01], ...upright), toes: frame([sign * .23, .015, .125], ...upright),
    grip: {at: [sign * .175, 1.06, .47], axes: turned(upright, {pitch: 14 * DEGREE, yaw: -sign * 9 * DEGREE})},
  });
  return bonesFor({
    pelvis: {at: [0, .93, 0], axes: turned(upright, {pitch: 11 * DEGREE})}, upright, sides: {R: side(1), L: side(-1)},
    belly: {pitch: 8 * DEGREE}, chest: {pitch: 14 * DEGREE}, neck: {pitch: 20 * DEGREE}, head: {pitch: 5 * DEGREE},
  });
}
