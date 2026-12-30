// How the two really move. The poses that `stagedAt` puts together say what they do; here bodies do it that weigh something and push the gas away. Their movement was found once, by tools/solve.py: the splines of all joints that
// carry them along the staged way with the least force that nobody gives them. archive-moves-table.mjs has those splines, and this file makes poses of them that look like the staged ones from outside, for any second in any order.
import { stagedBone } from './archive-suit-frames.mjs';
import { followGlove, readGlass } from './archive-helmet-camera.mjs';
import { glideAt } from './glass-glide.mjs';
import { archive, begins, herBay, inBay, lampOnChest, lampsStowed, onReturn, when } from './glass-scenes.mjs';
import { smoothly } from './glass-curves.mjs';
import { doorGestureAt, doorLamp, doorTimes } from './glass-door.mjs';
import { inTake } from './glass-edit.mjs';
import { bend, braceDoor, takeGlass, wipeGlass } from './archive-grip.mjs';
import { lowerGlass, onHerShoulder, steadyCase, steadyLid, touchFloor } from './archive-case-grips.mjs';
import { atPost, atRailOrShelf } from './archive-aisle-grips.mjs';
import { followGlass } from './archive-shelf-reach.mjs';
import { aimThroughGlass, balanceLamp, followFlake, stowAtBelt } from './archive-lamp-grips.mjs';
import { takeHerHand } from './archive-handholds.mjs';
import { kneelOnGlass } from './archive-boots.mjs';
import { forms } from './glass-fingers.mjs';
import { holds } from './glass-dark-steps.mjs';
import { rimHeight, moments } from './glass-light-steps.mjs';
import { plateInRightHand } from './glass-plate-hold.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { farewellMoments } from './glass-farewell.mjs';
import { bones } from './glass-suit-kinds.mjs';
import { hipAt, shoulderAt, waist } from './glass-suit-shape.mjs';
import { cross, dot, inFrame, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';
import { hanging, passages, perSecond, table } from './archive-moves-table.mjs';

// The same body as in tools/body.py, for somebody 1.75 m tall.
const neckAt = .505, collar = [.150, -.010, -.040], long = { upperArm:.282, forearm:.262, thigh:.415, shin:.412 };
/** Where the numbers of each joint begin: a place, the four numbers of a turn, or angles. For each side the same ones follow. */
const at = { place:0, pelvis:3, chest:7, head:11 }, sideAt = [15, 33], joint = { collar:0, arm:2, elbow:6, hand:7, leg:10, knee:14, foot:15 };
const numbers = (() => { const bytes = Uint8Array.from(atob(table), sign => sign.charCodeAt(0)); return new Int16Array(bytes.buffer); })();

/** The numbers of one of the two at a TIME, from splines with so many coefficients PER second that begin FROM a second. */
function numbersAt({ many, starts, low, step }, who, time, from, per) {
  const unknowns = low[who].length, place = Math.min(many-3-1e-9, Math.max(0, (time-from)*per)), n = Math.floor(place), t = place-n, u = 1-t;
  const shares = [u*u*u/6, (3*t*t*t-6*t*t+4)/6, (-3*t*t*t+3*t*t+3*t+1)/6, t*t*t/6], first = starts+who*many*unknowns, all = new Array(unknowns);
  for (let i = 0; i < unknowns; i++) {
    let value = 0;
    for (let k = 0; k < 4; k++) value += shares[k]*numbers[first+(n+k)*unknowns+i];
    all[i] = low[who][i]+step[who][i]*value;
  }
  return all;
}

// --- Turning: a frame is three ways, right, up and ahead ---------------------------------------------------------------------------------
/** The frame of four numbers w, x, y, z that begin AT a place of a list. */
function turnOf(list, at_) {
  const size = Math.hypot(list[at_], list[at_+1], list[at_+2], list[at_+3]), [w, x, y, z] = [0, 1, 2, 3].map(i => list[at_+i]/size);
  return [[1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y)], [2*(x*y-w*z), 1-2*(x*x+z*z), 2*(y*z+w*x)], [2*(x*z+w*y), 2*(y*z-w*x), 1-2*(x*x+y*y)]];
}
const on = (frame, other) => other.map(way => through(frame, way));
/** A frame turned around its own right, up or ahead. */
const aroundRight = ([r, u, a], angle) => { const c = Math.cos(angle), s = Math.sin(angle); return [r, plus(scaled(u, c), a, s), plus(scaled(a, c), u, -s)]; };
const aroundUp = ([r, u, a], angle) => { const c = Math.cos(angle), s = Math.sin(angle); return [plus(scaled(r, c), a, -s), u, plus(scaled(a, c), r, s)]; };
const aroundAhead = ([r, u, a], angle) => { const c = Math.cos(angle), s = Math.sin(angle); return [plus(scaled(r, c), u, s), plus(scaled(u, c), r, -s), a]; };
const place = (from, frame, at_) => plus(from, through(frame, at_));

// --- A body ----------------------------------------------------------------------------------------------------------------------------------
/** The arm and the leg of a SIDE, 0 for the left one, for a trunk whose hips and chest are given as { frame, origin }. */
function limbsOf(all, side, hips, chest, size, wide, comfort) {
  const from = sideAt[side], out = side ? 1 : -1, own = k => all[from+k], bone = [out*collar[0]*wide, collar[1]*size, collar[2]*size];
  const level = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], blade = through(aroundUp(aroundAhead(level, out*own(joint.collar)), -out*own(joint.collar+1)), bone).map((v, i) => v-bone[i]);
  const shoulder = place(chest.origin, chest.frame, plus([out*shoulderAt[0]*wide, shoulderAt[1]*size, shoulderAt[2]*size], blade));
  // Let his glove cup the outside of her shoulder, clear of the helmet.
  // Rotate the entire chain from the shoulder so no joint stretches.
  const arm = on(chest.frame, turnOf(all, from+joint.arm));
  const upper = side && comfort ? on(aroundUp(level, -.23*comfort), arm) : arm;
  // Let the suit resist the last few degrees of extension on a free
  // stroke, just as it does when the wrist is pinned to the glass.
  const angle = own(joint.elbow);
  const bend = angle < .18 ? .18-.03*Math.tanh((.18-angle)/.03) : angle;
  const elbow = plus(shoulder, upper[1], -long.upperArm*size), fore = aroundRight(upper, -bend), wrist = plus(elbow, fore[1], -long.forearm*size);
  const [r, u, a] = aroundAhead(aroundRight(aroundUp(fore, own(joint.hand)), own(joint.hand+1)), own(joint.hand+2)), hand = [scaled(a, -out), scaled(r, out), scaled(u, -1)];
  const thigh = on(hips.frame, turnOf(all, from+joint.leg)), hip = place(hips.origin, hips.frame, [out*hipAt[0]*wide, hipAt[1]*size, 0]), knee = plus(hip, thigh[1], -long.thigh*size), shin = aroundRight(thigh, own(joint.knee)), ankle = plus(knee, shin[1], -long.shin*size);
  const foot = aroundAhead(aroundRight(aroundUp(shin, own(joint.foot)), own(joint.foot+1)), own(joint.foot+2));
  return {
    arm:[shoulder, elbow, wrist, unit(cross(upper[0], plus(wrist, shoulder, -1)))], leg:[hip, knee, ankle, unit(cross(plus(ankle, hip, -1), thigh[0]))],
    hand:{ frame:hand, origin:wrist }, foot:{ frame:foot, origin:ankle }, upper, fore, twist:own(joint.hand),
  };
}
function trunkOf(all, size, lean = 0) {
  const hips = { frame:turnOf(all, at.pelvis), origin:all.slice(at.place, at.place+3) }, chest = { frame:on(hips.frame, turnOf(all, at.chest)) };
  if (lean) chest.frame = aroundRight(chest.frame, lean);
  chest.origin = plus(place(hips.origin, hips.frame, [0, waist*size, 0]), chest.frame[1], -waist*size);
  const head = { frame:on(chest.frame, turnOf(all, at.head)), origin:plus(chest.origin, chest.frame[1], neckAt*size) };
  return { hips, chest, head };
}
/** All bones of somebody as { frame, origin }, in the order of glass-suit-kinds.mjs without the lamp, and both sides as `limbsOf` gives them. */
function bodyOf(all, size, wide, comfort, lean) {
  const { hips, chest, head } = trunkOf(all, size, lean), sides = [0, 1].map(side => limbsOf(all, side, hips, chest, size, wide, comfort)), placed = [];
  Object.assign(placed, { [bones.hips]:hips, [bones.chest]:chest, [bones.head]:head, [bones.leftHand]:sides[0].hand, [bones.rightHand]:sides[1].hand, [bones.leftFoot]:sides[0].foot, [bones.rightFoot]:sides[1].foot });
  return { placed, sides };
}

// --- Into the form of a staged pose --------------------------------------------------------------------------------------------------------
const three = (list, i) => [list[i], list[i+1], list[i+2]];
/** What hung on one bone and is to hang on its new place in the same way. */
const goesAlong = (was, is) => ({ way:v => through(is.frame, inFrame(was.frame, v)), place:p => place(is.origin, is.frame, inFrame(was.frame, plus(p, was.origin, -1))) });

/** How the lamp of a STAGED pose goes along with the bone that CARRIES it. In a hand it is held; at the belt or on a strap it hangs from a hook over it, and its lower end is OFF its rest place. */
const hook = .10, reaches = .20;
function lampAlong(staged, carries, placed, { lamp, lampStrap }) {
  if (carries === null) return { way:v => v, place:p => p };
  const is = placed[carries], along = goesAlong(stagedBone(staged, carries), is), off = { [bones.hips]:lamp, [bones.chest]:lampStrap }[carries];
  if (!off) return along;
  const up = is.frame[1], from = plus(along.place(stagedBone(staged, bones.lamp).origin), up, hook), axis = scaled(cross(scaled(up, -1), through(is.frame, off)), 1/reaches), turn = v => plus(v, cross(axis, v));
  return { way:v => unit(turn(along.way(v))), place:p => plus(from, turn(plus(along.place(p), from, -1))) };
}
/** The numbers that follow a movement, by their names: the breath, and how far each hanging thing is off its rest place. Between them is how the gas bends the fingers of the left and the right hand. */
const named = row => ({ breath:Math.min(1, Math.max(0, row[0])), hangs:Object.fromEntries(hanging.map((name, i) => [name, row.slice(3+3*i, 6+3*i)])) });
/** The fingers follow the hand one after the other, first the index and last the little finger, and the outer joints more than the inner ones. */
const degrees = Math.PI/180, late = [.09, .10, .13, .16, .19], bends = [[.3, .4, .3], [.8, 1, .7], [.9, 1.1, .8], [1, 1.2, .8], [1.1, 1.2, .8]];
const curled = (fingers, followsAt, time) => { const rows = late.map(by => followsAt(time-by)); return fingers.map((hand, i) => hand && hand.map((finger, n) => finger.map((angle, k) => angle+(k < 3 ? degrees*rows[n][1+i]*bends[n][k] : 0)))); };
// Let Malik pass beneath her reach. As he points, keep an open
// strip of wall between the silhouette of his glove and her helmet.
// The two movements overlap the drift that brings them side by side.
function clearOfGlass(joints, after) {
  const pass = soft(after, when.atShelf-1.01, when.glove+.71)*(1-soft(after, when.glove+1.08, when.half+.48));
  const beside = soft(after, when.faces-2.52, when.faces-1.04);
  const clear = soft(after, moments.sees-.205, moments.sees+.423)*(1-soft(after, moments.turns+.22, moments.turns+1.31));
  const shift = across([.13*pass-.126*beside-.273*clear, -.71*pass, -.24*pass-.066*beside]);
  for (let k = 0; k < 3; ++k) joints[k] += shift[k];
  const along = soft(after, moments.moves-1.66, moments.moves+.08)*(1-soft(after, moments.sees-.24, moments.turns+.39));
  // Tuck his free glove down as she opens her palm. From her
  // helmet the two hands would otherwise read as one.
  const pause = soft(after, moments.shifts-.56, moments.shifts+.58)*(1-soft(after, moments.moves-.38, moments.onHim+.07));
  blendArm(joints, sideAt[0]+joint.arm, [1, .084, .021, -.165, .53, -.10, .06, -.055], pause);
  const arm = sideAt[1]+joint.arm;
  const idle = soft(after, when.atShelf-1.01, when.atShelf-.03)*(1-soft(after, when.glove-.20, when.glove+1.1));
  blendArm(joints, arm, [1, .16, -.10, .308, .71, .09, .10, .04], .74*idle);
  blendArm(joints, arm, [1, .209, -.235, .306, 1.22, .11, .12, .08], .85*along);
  blendArm(joints, arm, [1, .30, -.12, .23, 1.04, .09, .14, .08], beside);
}

// Bring him to the lit side of her visor before he speaks. Take a
// little more room as her left glove rises between them. Finish in
// his original pose in time to intercept the same beam himself.
const across = p => inBay(herBay, p);
function seeTheMark(joints, sophia, size, after) {
  const { beside, shifts, moves } = moments;
  if (after <= beside-4.66 || after >= moves-.17) return;
  const drift = soft(after, beside-3.28, beside-.38)*(1-soft(after, shifts-.72, moves-.17));
  const chest = trunkOf(joints, size).chest.frame[2];
  const yaw = Math.atan2(dot(chest, across([1, 0, 0])), dot(chest, across([0, 0, 1])));
  const half = (1.23-yaw)*drift/2, c = Math.cos(half), s = Math.sin(half);
  const [w, x, y, z] = joints.slice(at.pelvis, at.pelvis+4);
  joints.splice(at.pelvis, 4, c*w-s*y, c*x+s*z, c*y+s*w, c*z-s*x);

  const { head } = trunkOf(joints, size);
  const centre = plus(head.origin, head.frame[1], .128*size);
  const slow = soft(after, beside-.76, shifts+.24);
  const place = plus(sophia.trunk.slice(6), across([-.896+.083*slow, .083-.055*slow, .365-.031*slow]));
  const away = soft(after, shifts-1.35, shifts+1.14)*(1-soft(after, shifts+1.28, moves-.17));
  const width = across([-.118*away, 0, 0]);
  for (let i = 0; i < 3; ++i) joints[i] += (place[i]-centre[i])*drift+width[i];

  // Coast with bent elbows. Upper-arm quaternion, elbow flexion and
  // the three wrist angles. Blend on the shorter arc of the shoulder.
  const coast = soft(after, beside-4.66, beside-2.20)*(1-soft(after, shifts+.6, moves-.26));
  for (const [side, start] of sideAt.entries()) {
    const arm = start+joint.arm, loose = side
      ? [1, .110-.008*slow, -.13, .257, 1.33-.22*slow, .12, .14, .08]
      : [1, .006+.074*slow, .11, -.267, 1.19+.073*slow, -.22, .13, -.055];
    blendArm(joints, arm, loose, coast);
  }
}

// Opposite quaternions describe the same rotation. Choose the closer
// representation on the temporary target before interpolating joints.
function alignRotation(joints, start, target, at = start) {
  let same = 0;
  for (let i = 0; i < 4; ++i) same += joints[start+i]*target[at+i];
  if (same < 0) for (let i = at; i < at+4; ++i) target[i] *= -1;
}

function blendArm(joints, arm, target, amount) {
  if (!amount) return;
  alignRotation(joints, arm, target, 0);
  for (let i = 0; i < target.length; ++i) joints[arm+i] += (target[i]-joints[arm+i])*amount;
}

// His coasting hand is clear of the last brass upright. Carry the
// relaxation of his pointing hand across the change to the close lens.
function freeAtShelf(after, [left, right]) {
  const drift = soft(after, when.atShelf-.1, when.drawn+.35)*(1-soft(after, when.half+.80, moments.beside+.11));
  const folds = soft(after, when.faces-1.01, when.faces-.19)*(1-soft(after, when.faces+.32, when.faces+1.43));
  bend(left, forms.loose, .96*drift);
  bend(right, forms.loose, folds);
}

function followMark(head, size, sophia, after) {
  const { beside, shifts, moves } = moments;
  const turns = soft(after, beside-2.6, beside-.44)*(1-soft(after, shifts-.40, moves-.15));
  if (!turns) return;
  const cheek = plus(sophia.trunk.slice(6), across([-.054, .039, .152]));
  const centre = plus(head.origin, head.frame[1], .128*size);
  const [r, u, f] = inFrame(head.frame, plus(cheek, centre, -1));
  head.frame = aroundRight(aroundUp(head.frame, turns*Math.atan2(r, f)), -turns*Math.atan2(u, Math.hypot(r, f)));
}

/** A STAGED pose whose body has moved to where ALL its joints say. CARRIES is the bone on which its lamp hangs, or null for a lamp that stands somewhere by itself. */
function posedAs(staged, all, carries, followsAt, time, { after, comfort, frame, last, sophia }) {
  // Her weight follows the first sweep. A relaxed, flexed elbow lets the
  // palm stay flat until the whole glove lifts for the next pass.
  const lean = sophia ? 0 : .138*(1-soft(begins+after-archive.from, .48, 1.28));
  const { size, wide } = staged, broad = wide/size, { placed, sides } = bodyOf(all, size, wide, comfort, lean), [hips, chest, head] = [bones.hips, bones.chest, bones.head].map(n => placed[n]);
  if (sophia) followMark(head, size, sophia, after);
  else head.frame = followGlove(after, head.frame);
  const fingers = staged.fingers && curled(staged.fingers, followsAt, time);
  if (after < when.lock || after >= when.home) kneelOnGlass(sides, size, after < when.lock);
  if (!sophia && after < when.door) wipeGlass(sides[1], fingers[1], size, begins+after-archive.from);
  if (!sophia && after >= when.door && after < when.lock) {
    const { frame, origin } = stagedBone(staged, bones.leftHand);
    const lens = inFrame(frame, plus(staged.lamp.at, origin, -1));
    const now = begins+after, { sinks, slides } = doorTimes();
    braceDoor(sides[1], fingers[1], size, now-sinks);
    aimThroughGlass(sides[0], doorLamp(now), lens, 1-soft(now, sinks, slides+.24));
  }
  if (sophia && carries === bones.leftHand && after >= when.lock && after < when.dark) {
    const grip = goesAlong(stagedBone(staged, carries), placed[carries]);
    followFlake(sides[0], grip.way(staged.lamp.aim), after-when.gas+.4);
  }
  if (carries === bones.leftHand && after >= when.lock) balanceLamp(sides[0]);
  takeHerHand(after, sides, fingers, sophia);
  if (comfort) {
    const shoulder = three(sophia.sleeves, 0), chest = stagedBone(sophia, bones.chest);
    onHerShoulder(sides[1], fingers[1], shoulder, chest.frame, comfort);
  }
  if (sophia && after > when.atShelf-.1 && after < when.gathers) freeAtShelf(after, fingers);
  if (sophia && after >= when.home) steadyLid(after, farewellMoments, sides, fingers);
  if (sophia) atPost(after, sides[1], fingers[1]);
  else atRailOrShelf(after, sides[0], fingers[0]);
  if (frame) {
    takeGlass(after, sides, fingers, frame);
    followGlass(after, { hips, chest, head, sides }, fingers[0]);
    readGlass(head, size, frame, sides[0].hand, after);
  }
  if (last) {
    lowerGlass(after-farewellMoments.placed, sides, fingers, last);
    steadyCase(after, farewellMoments, sides[0], fingers[0]);
    touchFloor(after, farewellMoments, sides[1], fingers[1]);
  }
  const { breath, hangs } = named(followsAt(time)), along = lampAlong(staged, carries, placed, hangs), lamp = [0, 3, 6, 9].flatMap(i => { const v = three(staged.bones, 12*bones.lamp+i); return i === 9 ? along.place(v) : scaled(unit(along.way(v)), Math.hypot(...v)); });
  const travelling = stowAtBelt(after-lampsStowed, size, hips, sides[0], fingers[0], lamp);
  const row = placed.flatMap(({ frame:[r, u, a], origin }, n) => { const b = n === bones.hips || n === bones.chest ? broad : 1; return [...scaled(r, size*b), ...scaled(u, size), ...scaled(a, size*b), ...origin]; });
  const above = height => plus(hips.origin, hips.frame[1], height*size);
  return {
    ...staged, bones:[...row, ...lamp], sleeves:[...sides.flatMap(({ arm }) => arm.flat()), ...sides.flatMap(({ leg }) => leg.flat())], head,
    lamp:staged.lamp && { ...staged.lamp, ...(travelling ?? { at:along.place(staged.lamp.at), aim:along.way(staged.lamp.aim) }) },
    palms:sides.flatMap(({ hand:{ frame, origin } }) => [...origin, ...place(origin, frame, [0, -.01*size, .165*size])]), feet:sides.map(({ foot }) => foot.origin), knee:sides[1].leg[1], chest:plus(chest.origin, chest.frame[1], .3*size),
    trunk:[...above(.02), ...plus(chest.origin, chest.frame[1], .36*size), ...plus(head.origin, head.frame[1], .128*size)], ground:above(-.938), ...staged.middle && { middle:hips.origin },
    /** For the cloth of the left and the right arm: the frame of the upper arm and of the forearm before it is twisted, and how far the wrist is twisted against the elbow, in radians, thumb ahead at 0. */
    arms:sides.map(({ upper, fore, twist }) => ({ upper, fore, twist })),
    /** How full the chest is, 0 to 1, and how far the end of each hanging thing is off its rest place, in metres, as its bone has it. See tools/hangs.py. */
    breath, hangs, ...fingers && { fingers },
  };
}

// A hand on the rim gives each swimmer an inward push. Keep the free
// hand and the helmet inside the tips until the last finger has passed.
const throughLock = [
  smoothly([[0, 0, 0], [.44, .066, .09], [1.01, .146, .076],
    [1.83, .322, .018], [2.52, .262, -.02], [4.30, 0, 0]], ['first', 'last']),
  smoothly([[0, 0, 0], [.50, -.036, -.212], [1.03, -.083, -.224],
    [2.09, -.235, -.328], [2.75, -.207, -.292], [4.54, 0, 0]], ['first', 'last']),
];

// Let their strokes carry them to the *bottom* of the open lock. They
// enter in single file with enough room for each pack to clear the petals.
const drift = smoothly([
  [-7.6, 0, 0, 0], [-6.3, 0, -.40, 0], [-5.2, .05, -.92, .0],
  [-4.2, .21, -1.47, .16], [-3.2, .74, -1.85, .22],
  [-2.2, 1.50, -2.43, .25], [-1.2, 1.81, -2.60, .50], [0, 1.77, -1.64, .63],
], ['first']);

// The wide and the close shot were solved apart. Finish his pointing gesture
// and let them drift together in the wide. Interpolate joints before forward
// kinematics so the shoulders, elbows and wrists stay connected. Opposite
// quaternions describe the same rotation, so take the shorter arc for each.
const aboveGlass = passages.find(({ from }) => from === archive.from);
const throughGlass = passages.find(({ from }) => from === begins+when.found);
const closeShot = passages.find(({ from }) => from === begins+when.faces);
const rotations = [at.pelvis, at.chest, at.head, ...sideAt.flatMap(from => [from+joint.arm, from+joint.leg])];
function meetPose(joints, who, share, target) {
  const end = numbersAt(target.joints, who, target.from, target.from, perSecond.joints);
  for (const from of rotations) alignRotation(joints, from, end);
  for (let i = 0; i < end.length; i++) joints[i] += (end[i]-joints[i])*share;
}

// Her arms move against the plate. Keep the legs trailing in the gas
// instead of spreading the knees wide as if braced against the ground.
function coastAtShelf(joints, passage, who, after) {
  const start = when.atShelf-.7, end = when.half+(who ? 1.66 : 1.4);
  const amount = soft(after, start, when.glove+.20)*(1-soft(after, when.half+(who ? .11 : -.64), end));
  const to = numbersAt(passage.joints, who, begins+end, passage.from, perSecond.joints);
  const from = numbersAt(passage.joints, who, begins+when.atShelf-.17, passage.from, perSecond.joints);
  for (const [i, side] of sideAt.entries()) {
    const leg = side+joint.leg;
    const ease = soft(after, when.atShelf+.24+i*.64, end-.35);
    alignRotation(joints, leg, from);
    alignRotation(joints, leg, to);
    for (let k = leg; k < side+joint.foot+3; k++) {
      const target = from[k]+ease*(to[k]-from[k]);
      joints[k] += amount*(target-joints[k]);
    }
  }
}

/** What `stagedAt` answers for a second AFTER the first shot of the archive, with both bodies as they really move. STAGED is what has been put together for that second. Between the passages that have been solved it stays as it is. */
export function moved(after, staged) {
  if (after >= when.crosses && after < onReturn.beyond) return staged;
  // The final pose solve ends a fraction of a frame before the edit.
  // Ease out over the look up so the last frame is still in motion.
  const overrun = inTake(archive.to)-passages.at(-1).to;
  const time = inTake(begins+after-overrun*soft(after, when.looksUp, when.end));
  if (time === undefined || time < archive.from || begins+after >= archive.to) return staged;
  // The solve rounded cuts to hundredths. Select the body on the actual cut, including
  // the last frame of the case. The spline evaluator clamps to its own end knots.
  const passage = passages.findLast(({ from }) => {
    if (from === 345.88) return after >= when.door;
    if (from === 357.50) return after >= when.lock;
    return time >= from;
  });
  if (!passage) return staged;
  const { comforts, closes } = farewellMoments;
  const comfort = soft(after, comforts+.1, comforts+.95)*(1-soft(after, closes+.35, when.looksUp+.2));
  const join = after < when.faces ? soft(after, when.faces-2.15, when.faces) : 0;
  const people = [];
  for (const [who, one] of staged.people.entries()) {
    // Her hands lead as she lowers the glass. Lean after them once the
    // bottom edge is over the slot, with room for both elbows to fold.
    const lowers = after-farewellMoments.placed;
    const delay = who ? 0 : .28*soft(lowers, -2.91, -1.15)*(1-soft(lowers, -1.07, .08));
    const atDoor = after >= when.door && after < when.lock;
    const touch = after-farewellMoments.touches;
    const leanIn = who ? 0 : .096*soft(touch, -1.02, -.28)*(1-soft(touch, .12, .91));
    const motion = atDoor ? doorGestureAt(time) : time-delay+leanIn;
    const joints = numbersAt(passage.joints, who, motion, passage.from, perSecond.joints);
    const { lead } = glideAt(after, who);
    if (lead) {
      const ahead = numbersAt(passage.joints, who, motion+lead, passage.from, perSecond.joints);
      for (let i = 0; i < 3; i++) joints[i] = ahead[i];
    }
    // The two solves meet behind the lock petals. Carry her lamp arm
    // through the quick change of direction, letting the light turn
    // with the wrist before she takes the ring with her free hand.
    if (!who && after >= when.dark && after < holds.sophia.from) {
      const advance = .115*(1-soft(after, when.dark, holds.sophia.from));
      const raises = numbersAt(passage.joints, who, motion+advance, passage.from, perSecond.joints);
      for (let i = sideAt[0]; i < sideAt[0]+joint.leg; ++i) joints[i] = raises[i];
    }
    if (who && atDoor && motion > doorTimes().knows) {
      // Kite gives the instruction over the radio. Malik keeps his glove
      // on his thigh, moving naturally with the rest of his body.
      const since = motion-doorTimes().knows;
      const rest = doorTimes().knows+.32*Math.tanh(since/.32);
      const idle = numbersAt(passage.joints, who, rest, passage.from, perSecond.joints);
      const start = sideAt[1];
      for (let i = start; i < start+joint.leg; ++i) joints[i] = idle[i];
    }
    if (who) seeTheMark(joints, people[0].pose, one.pose.size, after);
    if (after > when.atShelf-.7 && after < when.half+1.66) {
      coastAtShelf(joints, passage, who, after);
    }
    if (join) meetPose(joints, who, join, closeShot);
    if (who && after > when.atShelf-1.01 && after < when.gathers) clearOfGlass(joints, after);
    // Two camera angles were solved separately. Carry both shoulders,
    // elbows and the path of the wiping glove through the change of lens.
    if (passage === aboveGlass && after > when.found-.26) {
      meetPose(joints, who, soft(after, when.found-.26, when.found), throughGlass);
    }
    const release = (who ? holds.malik : holds.sophia).to;
    if (after > release && after < release+4.54) {
      const [x, z] = throughLock[who](after-release);
      joints[0] += x;
      joints[2] += z;
    }
    // While she traces the two walls, he coasts out past the sweep of
    // her glove. He is already coming back toward her as she turns.
    if (who && after >= when.asks && after < when.leaves) {
      const aside = soft(after, when.asks, when.speaks+2.6)*(1-soft(after, when.speaks+4.5, when.leaves));
      joints[0] -= .35*aside;
      joints[1] -= .07*aside;
      joints[2] -= .52*aside;
    }
    if (after >= when.goes && after < when.home) {
      const t = after-when.home, through = soft(t, -2.95, -.84);
      const side = who ? [-.42, -.78, -.05] : [.28, .08, .097];
      const shift = plus(drift(t), side, through);
      for (let k = 0; k < 3; k++) joints[k] += shift[k];
    }
    const carries = lampOnChest(after) ? bones.chest :
      passage.belted && after >= lampsStowed ? bones.hips : passage.lamp[who];
    const follow = t => numbersAt(passage.follows, who, t, passage.from, perSecond.follows);
    const frame = !who && staged.held?.frame;
    const last = !who && staged.packs?.records.at(-1);
    const actions = { after, comfort:who ? comfort : 0, frame, last, sophia:people[0]?.pose };
    people.push({ ...one, pose:posedAs(one.pose, joints, carries, follow, time, actions) });
  }
  // A lamp lights from where it hangs now.
  const lamps = staged.lamps?.map((lamp, who) => { const own = people[who].pose.lamp; return own ? { ...lamp, at:own.at, aim:own.aim } : lamp; });
  // Once she draws the plate to her chest it is constrained to her right
  // glove, including during the turn and across the cut.
  let held = staged.held;
  if (held && after > moments.turns-.18 && after < when.gathers) {
    held = { ...held, frame:plateInRightHand(people[0].pose, rimHeight) };
  }
  return { ...staged, people, lamps, held };
}
