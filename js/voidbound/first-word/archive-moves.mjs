// How the two really move. The poses that `stagedAt` puts together say what they do; here bodies do it that weigh something and push the gas away. Their movement was found once, by tools/solve.py: the splines of all joints that
// carry them along the staged way with the least force that nobody gives them. archive-moves-table.mjs has those splines, and this file makes poses of them that look like the staged ones from outside, for any second in any order.
import { begins } from './glass-scenes.mjs';
import { bones } from './glass-suit-kinds.mjs';
import { hipAt, shoulderAt, waist } from './glass-suit-shape.mjs';
import { cross, inFrame, plus, scaled, through, unit } from './glass-vectors.mjs';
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
function limbsOf(all, side, hips, chest, size, wide) {
  const from = sideAt[side], out = side ? 1 : -1, own = k => all[from+k], bone = [out*collar[0]*wide, collar[1]*size, collar[2]*size];
  const level = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], blade = through(aroundUp(aroundAhead(level, out*own(joint.collar)), -out*own(joint.collar+1)), bone).map((v, i) => v-bone[i]);
  const shoulder = place(chest.origin, chest.frame, plus([out*shoulderAt[0]*wide, shoulderAt[1]*size, shoulderAt[2]*size], blade));
  const upper = on(chest.frame, turnOf(all, from+joint.arm)), elbow = plus(shoulder, upper[1], -long.upperArm*size), fore = aroundRight(upper, -own(joint.elbow)), wrist = plus(elbow, fore[1], -long.forearm*size);
  const [r, u, a] = aroundAhead(aroundRight(aroundUp(fore, own(joint.hand)), own(joint.hand+1)), own(joint.hand+2)), hand = [scaled(a, -out), scaled(r, out), scaled(u, -1)];
  const thigh = on(hips.frame, turnOf(all, from+joint.leg)), hip = place(hips.origin, hips.frame, [out*hipAt[0]*wide, hipAt[1]*size, 0]), knee = plus(hip, thigh[1], -long.thigh*size), shin = aroundRight(thigh, own(joint.knee)), ankle = plus(knee, shin[1], -long.shin*size);
  const foot = aroundAhead(aroundRight(aroundUp(shin, own(joint.foot)), own(joint.foot+1)), own(joint.foot+2));
  return {
    arm:[shoulder, elbow, wrist, unit(cross(upper[0], plus(wrist, shoulder, -1)))], leg:[hip, knee, ankle, unit(cross(plus(ankle, hip, -1), thigh[0]))],
    hand:{ frame:hand, origin:wrist }, foot:{ frame:foot, origin:ankle }, upper, fore, twist:own(joint.hand),
  };
}
/** All bones of somebody as { frame, origin }, in the order of glass-suit-kinds.mjs without the lamp, and both sides as `limbsOf` gives them. */
function bodyOf(all, size, wide) {
  const hips = { frame:turnOf(all, at.pelvis), origin:all.slice(at.place, at.place+3) }, chest = { frame:on(hips.frame, turnOf(all, at.chest)) };
  chest.origin = plus(place(hips.origin, hips.frame, [0, waist*size, 0]), chest.frame[1], -waist*size);
  const head = { frame:on(chest.frame, turnOf(all, at.head)), origin:plus(chest.origin, chest.frame[1], neckAt*size) }, sides = [0, 1].map(side => limbsOf(all, side, hips, chest, size, wide)), placed = [];
  Object.assign(placed, { [bones.hips]:hips, [bones.chest]:chest, [bones.head]:head, [bones.leftHand]:sides[0].hand, [bones.rightHand]:sides[1].hand, [bones.leftFoot]:sides[0].foot, [bones.rightFoot]:sides[1].foot });
  return { placed, sides };
}

// --- Into the form of a staged pose --------------------------------------------------------------------------------------------------------
const three = (list, i) => [list[i], list[i+1], list[i+2]];
/** The bone N of a staged pose: its three ways, one metre long, and its origin. */
const stagedBone = ({ bones:all }, n) => ({ frame:[0, 3, 6].map(i => unit(three(all, 12*n+i))), origin:three(all, 12*n+9) });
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
/** A STAGED pose whose body has moved to where ALL its joints say. CARRIES is the bone on which its lamp hangs, or null for a lamp that stands somewhere by itself. */
function posedAs(staged, all, carries, followsAt, time) {
  const { size, wide } = staged, broad = wide/size, { placed, sides } = bodyOf(all, size, wide), [hips, chest, head] = [bones.hips, bones.chest, bones.head].map(n => placed[n]);
  const row = placed.flatMap(({ frame:[r, u, a], origin }, n) => { const b = n === bones.hips || n === bones.chest ? broad : 1; return [...scaled(r, size*b), ...scaled(u, size), ...scaled(a, size*b), ...origin]; });
  const { breath, hangs } = named(followsAt(time)), along = lampAlong(staged, carries, placed, hangs), lamp = [0, 3, 6, 9].flatMap(i => { const v = three(staged.bones, 12*bones.lamp+i); return i === 9 ? along.place(v) : scaled(unit(along.way(v)), Math.hypot(...v)); });
  const above = height => plus(hips.origin, hips.frame[1], height*size);
  return {
    ...staged, bones:[...row, ...lamp], sleeves:[...sides.flatMap(({ arm }) => arm.flat()), ...sides.flatMap(({ leg }) => leg.flat())], head,
    lamp:staged.lamp && { ...staged.lamp, at:along.place(staged.lamp.at), aim:along.way(staged.lamp.aim) },
    palms:sides.flatMap(({ hand:{ frame, origin } }) => [...origin, ...place(origin, frame, [0, -.01*size, .165*size])]), feet:sides.map(({ foot }) => foot.origin), knee:sides[1].leg[1], chest:plus(chest.origin, chest.frame[1], .3*size),
    trunk:[...above(.02), ...plus(chest.origin, chest.frame[1], .36*size), ...plus(head.origin, head.frame[1], .128*size)], ground:above(-.938), ...staged.middle && { middle:hips.origin },
    /** For the cloth of the left and the right arm: the frame of the upper arm and of the forearm before it is twisted, and how far the wrist is twisted against the elbow, in radians, thumb ahead at 0. */
    arms:sides.map(({ upper, fore, twist }) => ({ upper, fore, twist })),
    /** How full the chest is, 0 to 1, and how far the end of each hanging thing is off its rest place, in metres, as its bone has it. See tools/hangs.py. */
    breath, hangs, ...staged.fingers && { fingers:curled(staged.fingers, followsAt, time) },
  };
}

/** What `stagedAt` answers for a second AFTER the first shot of the archive, with both bodies as they really move. STAGED is what has been put together for that second. Between the passages that have been solved it stays as it is. */
export function moved(after, staged) {
  const time = begins+after, passage = passages.find(({ from, to }) => time >= from && time < to);
  if (!passage) return staged;
  const people = staged.people.map((one, who) => ({ ...one, pose:posedAs(one.pose, numbersAt(passage.joints, who, time, passage.from, perSecond.joints), passage.belted && time >= passage.belted ? bones.hips : passage.lamp[who], after => numbersAt(passage.follows, who, after, passage.from, perSecond.follows), time) }));
  // A lamp lights from where it hangs now.
  const lamps = staged.lamps?.map((lamp, who) => { const own = people[who].pose.lamp; return own ? { ...lamp, at:own.at, aim:own.aim } : lamp; });
  return { ...staged, people, lamps };
}
