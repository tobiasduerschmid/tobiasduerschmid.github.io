import { between as mixedForms, forms, living } from './glass-fingers.mjs';
import { palmAt } from './glass-lift.mjs';
import { lampFront } from './glass-suit-hands.mjs';
import { forearmOf, posed, turned } from './glass-suit-pose.mjs';
import { cross, inFrame, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';

// How the two people move in the archive, where gas carries them. They weigh little there and sink slowly, like divers, and steer with their arms and legs. It is also how its builders moved: arms
// wide, legs together behind them like a tail. Somebody is posed as if standing, in a frame of their own, and then turned and carried through the hall as a whole.
//
// Nothing of them is ever quite still. Every joint has a slow wave of its own that never comes back quite the same, and each of the two begins somewhere else, so they are never in step.

/** Who they are: how large, how broad, and where their movements begin. Malik is young and slender. Some callers still name her companion `captain`, as he was first. */
const malik = { size:1.01, broad:.96, own:4.3 }, people = { sophia:{ size:.95, broad:.95, own:.7 }, malik, captain:malik };
/** Of somebody 1.75 m tall: how high the hips, the neck and the shoulders are over the ground, and how far the shoulders are aside. */
const hipsHigh = .938, neckHigh = 1.543, shoulderHigh = 1.358, shoulderAside = .174;

/** Between -1 and 1 after so many seconds, for something that moves to and fro about EVERY so many seconds, beginning FROM somewhere. */
const wave = (time, every, from) => .74*Math.sin(2*Math.PI*time/every+from)+.26*Math.sin(2*Math.PI*time/(every*.618)+1.7*from+1);
/**
 * What lies between the KEYS of a family, a list of [number, list of numbers] whose numbers are one apart, at a number. It goes through all of them without a rest, so nobody lingers in one of them. A
 * family that is ROUND goes on with its first one after its last one.
 */
function through_(keys, at, round = false) {
  const many = keys.length, from = at-keys[0][0], place = round ? from : Math.min(many-1, Math.max(0, from)), n = round ? Math.floor(place) : Math.min(many-2, Math.floor(place)), t = place-n;
  const [a, b, c, d] = [n-1, n, n+1, n+2].map(k => keys[round ? (k%many+many)%many : Math.min(many-1, Math.max(0, k))][1]);
  return b.map((v, i) => { const out = (c[i]-a[i])/2, on = (d[i]-v)/2; return v+t*(out+t*(3*(c[i]-v)-2*out-on+t*(2*(v-c[i])+out+on))); });
}

/**
 * Where an arm goes from its shoulder, for the right side: outwards, up and ahead, and how long it is stretched; the way of the back of its hand; and to which side its elbow points. No elbow is ever
 * straight.
  * -1 lies along the body, as when one shoots along. 0 is how arms float when nothing weighs anything and nobody moves them: half bent, the hands before the chest. 1 is open to the side like a wing,
  * the elbow leads and the hand hangs behind it, 2 is the same wing raised, 3 reaches over the head. The other way round it comes back from the hip without pushing the gas:
  * -2 is folded before the chest, and -3 reaches over the head again, which is 3. So the numbers go round: who makes stroke after stroke goes on downwards, by 6 for each.
 */
const arms_ = [
  [-3, [.32, .92, .16, .500, .45, .20, -.85, .90, -.10, -.42]],
  [-2, [.14, -.16, .97, .325, .50, .80, .10, .78, -.60, -.16]],
  [-1, [.25, -.95, -.10, .512, 1, .05, -.25, .45, .10, -1]],
  [0, [.44, -.34, .83, .375, .62, .72, .20, .80, -.58, -.10]],
  [1, [.90, -.16, .36, .462, .25, .85, -.45, .20, .42, -.88]],
  [2, [.84, .46, .04, .480, .25, .60, -.75, .25, .30, -.92]],
];
/**
 * Where an ankle is, for the right side: aside, how high over the ground, how far ahead, and how far the toes point down. -3 is a crouch, the heels at the seat, for whoever has to turn in little
 * room, -2 has swung forward under the body, with drawn knees, as when somebody comes to a stop, -1 is drawn up for a kick, 0 floats as weightless legs do, hips and knees half bent, 1 lies together
 * with the other one behind the body like a tail, 2 trails behind it with a bent knee.
 */
const legs_ = [[-3, [.125, .57, .13, 1.00]], [-2, [.105, .37, .28, .50]], [-1, [.15, .33, .02, .80]], [0, [.125, .150, .19, .50]], [1, [.056, .062, -.27, 1.22]], [2, [.085, .27, -.47, 1.42]]];
/**
 * How both arms make a stroke, the same numbers for each moment of it. `swim`: 0 the hands come together under the chin, 1 they go ahead, 2 they open and take hold of the gas, 3 they pull with high
 * elbows, 4 they push it away beside the hips, and 5 is the long glide after it. `wings`: 0 the arms come up before the chest, 1 they open, 2 they are wide and long, 3 the gas pulls them back behind
 * the shoulders while the chest goes ahead, 4 they come down, and 5 is the glide. After the glide the hands come up along the body for the next stroke, so 6 is 0 again.
 */
const strokes_ = {
  swim:[
    [0, [.03, .10, .99, .300, .50, .82, .28, .76, -.64, -.10]],
    [1, [.14, .80, .58, .500, .30, .22, -.92, .84, -.30, -.45]],
    [2, [.64, .46, .62, .485, .32, .55, -.77, .50, .28, -.82]],
    [3, [.80, -.06, .60, .430, .22, .90, -.38, .56, .42, -.71]],
    [4, [.44, -.74, .51, .445, .50, .84, -.18, .78, .10, -.62]],
    [5, [.21, -.97, -.07, .505, .98, .08, -.20, .32, .10, -.94]],
  ],
  wings:[
    [0, [.50, -.05, .86, .390, .45, .75, -.15, .85, -.45, -.25]],
    [1, [.82, .30, .48, .480, .25, .60, -.75, .45, .05, -.89]],
    [2, [.98, .12, .04, .515, .18, .45, -.88, .15, .05, -.98]],
    [3, [.90, -.04, -.43, .520, .30, .50, -.81, .10, .20, -.97]],
    [4, [.62, -.66, -.42, .515, .60, .35, -.72, .20, .25, -.94]],
    [5, [.21, -.97, -.10, .505, .98, .08, -.20, .32, .10, -.94]],
  ],
};

/** Whoever is asked for a limb gives one number for all of it, or one for each of its joints, because a hand comes after its elbow: [elbow, wrist, hand], [knee, toes]. */
const joints = (limb, many) => Array.isArray(limb) ? limb : Array(many).fill(limb);

/** A number of that family between -3 and 3. */
const inRound = arm => ((arm+3)%6+6)%6-3;
/**
 * A free hand on a SIDE, for an arm that is held as ARMS says, see `joints`. Its wrist hangs behind the elbow, the hand behind the wrist, as in gas, and it sculls slowly: to and fro, and tilted so
 * that it always carries a little.
 */
function freeHand(side, { broad, own }, arms, time, alive, family = arms_) {
  // Nobody holds both arms alike, and no two arms go to and fro in the same time.
  const from = own+(side > 0 ? 0 : 2.1), pace = side > 0 ? 1 : 1.17, row = (arm, late) => through_(family, arm+.09*Math.sin(2.3*from)+.20*alive*wave(time-late, 5.3*pace, from), true), [elbow, wrist, hand] = joints(arms, 3);
  const [, , , , , , , px, py, pz] = row(elbow, 0), [x, y, z, long] = row(wrist, .22), [, , , , bx, by, bz] = row(hand, .42);
  const sculls = late => [.10*alive*wave(time-late, 3.6*pace, from+1.9), .10*alive*wave(time-late, 4.7*pace, from+.6)], [sweeps, lifts] = sculls(.12), [tilts] = sculls(-.75);
  const shoulder = [side*shoulderAside*broad, shoulderHigh, 0], pole = [side*px, py+.25*alive*wave(time, 6.1*pace, from+.9), pz], way = unit([side*(x+.4*sweeps), y+lifts, z+sweeps]), at = plus(shoulder, way, long-.022*alive*(1+wave(time, 4.4*pace, from+3)));
  const hangs = .20*alive*wave(time, 4.7*pace, from-.4);
  return { at, ahead:unit(plus(forearmOf(shoulder, at, pole), [0, hangs, .08])), back:[side*(bx+1.6*tilts), by, bz+1.6*tilts], pole };
}
/** From one hand, as `posed` takes it, to another one by a SHARE. */
const towardsHand = (one, other, share) => ({ at:mixed(one.at, other.at, share), ahead:unit(mixed(one.ahead, other.ahead, share)), back:unit(mixed(one.back, other.back, share)), pole:unit(mixed(one.pole, other.pole, share)) });
/**
 * How the fingers of a free hand are held, for an arm that is held as ARMS says: loosely, and the more open the higher the arm goes. A hand that is on its way to another one opens more, as far as
    * OPENS says, from 0 to 1, and closes around it as far as CLOSES says, in the form AROUND. With an OPENS of 2 the fingers are spread. SHARE is how much of the way there the arm has gone: in the first
  * half of it the hand opens, so it is open long before it arrives.
 */
function freeFingers(side, { own }, arms, { opens:wanted = 0, closes = 0, around = 'clasp', share = 1, fixed = false } = {}, time, alive) {
  const early = Math.min(1, share/.45), opens = wanted*early*early*(3-2*early);
  const free = mixedForms(forms.loose, forms.open, .55*Math.min(1, Math.max(0, (inRound(joints(arms, 3)[2])-.4)/1.4)));
  const opened = opens > 1 ? mixedForms(forms.open, forms.spread, opens-1) : mixedForms(free, forms.open, opens);
  // Under a firm pinch the finger pads are constrained by the glass.
  // Resume the slow flex of a floating glove as it releases.
  const flex = alive*(1-(fixed ? 1 : .85)*closes);
  return living(mixedForms(opened, typeof around === 'string' ? forms[around] : around, closes), time, own+1.3*side, flex);
}
function foot(side, { own }, legs, time, alive) {
  // The toes come after the knee.
  const [knee, toes] = joints(legs, 2), [aside, high, ahead] = through_(legs_, knee), heel = through_(legs_, toes)[3], from = own+(side > 0 ? 0 : Math.PI);
  // The feet beat slowly against each other, the toes a little later.
  const beats = wave(time, 4.7, from);
    // No two feet hang alike: the right one is turned out less, and its toes point down farther.
  return { at:[side*aside, ahead+.055*alive*beats], high:high+.018*alive*(1+wave(time, 4.7, from+.8)), heel:heel+.06*side+.16*alive*wave(time, 4.7, from-.7), turn:side > 0 ? .02 : -.13, knee:[side*.20, .28, 1] };
}

/** A limit that is reached softly. */
const within = (value, most) => most*Math.tanh(value/most);

/**
 * The pose of somebody whom gas carries, in the form of `posed`, with the place of the LAMP in the left hand as { at, aim } besides. WHO is `sophia` or `malik`. AT is where the hips are, in metres,
 * FRAME how the body lies: its ways to the right, up through the head, and ahead; or HEADING, PITCH and ROLL say it: where it faces, as in glass-suit-pose.mjs, how far it lies on its front, 0 upright
 * and a quarter turn flat, and how far it leans to its right. ARMS is one number for both or [left, right], see arms_, and LEGS the same, see legs_. ARCHES is how far the spine is bent back, so that
 * the chest leads, and TURNS how far the chest is turned to the right of the hips, in radians. TIPS is how far the chest leans to the right of the hips. GAZE is the place they look at, or nothing for
 * straight ahead; or HEAD says how far it is turned to the right and raised against the chest, in radians, where a face shall be seen well. HOLDS says what is in the hands, all given in the hall:
 * `lamp`, the place at which the lamp in the left hand points; `belt`, whether it hangs at the belt instead, or `strap`, the way in which it shines from the clip on the strap before the chest; `plate`, a pane { at, right, up, wide } between
 * both palms, as they see it; `touch`, a place { at, ahead, back, left } on which the right hand rests, or with LEFT the left one; `clasp`, another hand that the right one takes: { at, ahead, back,
 * share, opens, closes }, the place of the wrist, the ways of the fingers and of the back of the hand, how far the arm has already gone there, and how far the hand has opened and has closed; `cups`,
 * another hand that the left one takes in the same form; `opens`, [left, right], how far free hands open; `strokes`, { share:[left, right], at }, how far the arms make a stroke, and where in it they
 * are, see stroke_; `points`, { to, share }, a place at which the right arm points; `pinch`, [left, right], for hands that hold something with their fingertips: { at, ahead, back, form }, the wrist,
 * the ways of the fingers and of the back of the hand, and a form as glass-fingers.mjs has them. ALIVE is how much they move, 1 as usual and 0 not at all.
 */
export function swimmer({ who = 'sophia', at, frame:lies, heading = 0, pitch = 0, roll = 0, arms = 1, legs = 1, arches, turns = 0, tips = 0, gaze, head, holds = {}, alive = 1 }, time) {
  const one = people[who], { size, broad, own } = one, [both, each] = [arms, legs].map(value => Array.isArray(value) ? value : [value, value]), back = arches ?? .10*Math.max(0, Math.min(1, ...each.flat())), hips = [0, hipsHigh*size, 0];
    const rocks = [.030*alive*wave(time, 7.9, own+.3), .045*alive*wave(time, 9.1, own+1.1)], frame = lies ? turned(0, ...rocks).map(way => through(lies, way)) : turned(heading, pitch+rocks[0], roll+rocks[1]), middle = plus(at, [0, 1, 0], .012*alive*wave(time, 6.1, own));
  // From the hall into their own frame, and back.
  const inside = way => inFrame(frame, way), placeInside = place => plus(hips, inside(plus(place, middle, -1)));
  const outside = way => through(frame, way), placeOutside = place => plus(middle, outside(plus(place, hips, -1)));

  const hands = [-1, 1].map((side, i) => {
    if (holds.sweeps) {
      const grip = i ? holds.clasp : holds.cups;
      return { sweep:holds.sweeps[i], contact:grip && {
        at:placeInside(grip.at), share:grip.share, ahead:inside(grip.ahead), back:inside(grip.back),
      } };
    }
    const free = freeHand(side, one, both[i], time, alive), share = holds.strokes?.share[i] ?? 0;
    return share > 0 ? towardsHand(free, freeHand(side, one, holds.strokes.at, time, .5*alive, strokes_[holds.strokes.kind]), share) : free;
  });
  if (holds.plate) {
    const { at:pane, right, up, wide = .30 } = holds.plate, away = cross(right, up), ahead = unit(plus(away, up, -.30));
    [-1, 1].forEach((side, i) => { hands[i] = { at:scaled(placeInside(plus(plus(plus(pane, right, side*(wide/2+.030)), up, -.04), ahead, -palmAt)), 1/size), ahead:inside(ahead), back:inside(scaled(right, side)), pole:[side*.75, -.60, -.35], grips:palmAt/size }; });
  } else if (holds.lamp) {
    const { at:wrist, pole } = hands[0];
    hands[0] = { at:wrist, pole, lampAlong:unit(plus(placeInside(holds.lamp), scaled(wrist, size), -1)) };
  }
  if (holds.touch) {
    const { at:touched, ahead, back:backwards, left } = holds.touch;
    hands[left ? 0 : 1] = { at:scaled(placeInside(plus(touched, ahead, -.165*size)), 1/size), ahead:inside(ahead), back:inside(backwards), pole:[left ? -.70 : .70, -.75, -.30] };
  }
  holds.pinch?.forEach(({ at:wrist, ahead, back:backwards }, i) => { hands[i] = { at:scaled(placeInside(wrist), 1/size), ahead:inside(ahead), back:inside(backwards), pole:[(2*i-1)*.70, -.75, -.30] }; });
  if (holds.points?.share > 0) {
    const shoulder = [shoulderAside*broad, shoulderHigh, 0], way = unit(plus(scaled(placeInside(holds.points.to), 1/size), shoulder, -1)), there = { at:plus(shoulder, way, .50), ahead:way, back:unit(cross(way, [1, 0, .2])), pole:[.6, -.8, -.2] };
    hands[1] = towardsHand(hands[1], there, holds.points.share);
  }
  if (!holds.sweeps && holds.clasp) {
    const { at:wrist, ahead, back:backwards, share, pole = [.72, -.62, -.42] } = holds.clasp, there = { at:scaled(placeInside(wrist), 1/size), ahead:inside(ahead), back:inside(backwards), pole };
    hands[1] = towardsHand(hands[1], there, share);
    hands[1].relax = holds.clasp.relax;
  }
  if (!holds.sweeps && holds.cups) {
    const { at:wrist, ahead, back:backwards, share, pole = [-.72, -.62, -.42] } = holds.cups;
    hands[0] = towardsHand(hands[0], { at:scaled(placeInside(wrist), 1/size), ahead:inside(ahead), back:inside(backwards), pole }, share);
  }

  // A helmet turns only so far on its shoulders. What lies farther aside they look at from the corner of their eyes.
  const neck = [0, neckHigh*size, 0], [x, y, z] = gaze ? unit(plus(placeInside(gaze), neck, -1)) : [0, .10, 1], sways = [.035*alive*wave(time, 5.7, own+2.4), .025*alive*wave(time, 6.9, own+.9)];
  const [aside, rises] = head ? [turns+head[0]+.5*sways[0], back+head[1]+.5*sways[1]] : [within(Math.atan2(x, z)+sways[0], .95), within(Math.asin(y)+sways[1], .90)];
  const looks = plus(neck, [Math.sin(aside)*Math.cos(rises), Math.sin(rises), Math.cos(aside)*Math.cos(rises)], 9);
  const pose = posed({
    at:[0, 0], yaw:0, size, broad, hips:[0, 0, 0], sway:.035*alive*wave(time, 6.3, own+1.4), bow:-back+.030*alive*wave(time, 5.1, own+2), twist:turns+.055*alive*wave(time, 7.3, own+.2), tip:tips+.030*alive*wave(time, 8.3, own+2.8),
    gaze:{ place:looks }, standing:holds.strap ? onTheStrap(holds.strap) : holds.belt && atTheBelt(size, broad), feet:[-1, 1].map((side, i) => foot(side, one, each[i], time, alive)), hands,
  });
  // A hand that is closed around something has a glove that was made for it. All others have fingers that bend.
  const full = [holds.lamp || holds.plate, holds.plate || holds.touch && !holds.touch.left], hold = [holds.cups, holds.clasp];
  const fingers = [0, 1].map(i => holds.pinch ? living(holds.pinch[i].form, time, own+i, .18*alive) : full[i] ? undefined : !i && holds.touch ? living(forms.rim, time, own, .18*alive)
    : freeFingers(2*i-1, one, both[i], { opens:holds.opens?.[i], ...hold[i], share:hold[i]?.opens === undefined ? 1 : hold[i].share }, time, alive));
    
  
  return carried({ ...pose, fingers }, { outside, placeOutside }, pose.lamp && { at:placeOutside(pose.lamp.at), aim:outside(pose.lamp.aim) }, middle);
}

/** A lamp in the clip on the left strap, where the middle of its handle is held as the chest has it: its front glass, and the WAY in which it has been turned. */
const clipAt = [-.092, .300, .179], onTheStrap = way => ({ onChest:true, at:plus(clipAt, way, lampFront), aim:way });

/** A lamp that hangs at the left of the belt, along the thigh: its front glass and the way of its beam, as somebody has it who stands upright. */
const atTheBelt = (size, broad) => ({ at:[-.232*size*broad, (hipsHigh-.235)*size, -.045*size], aim:unit([-.10, -1, -.04]) });
/** A POSE that has been made in a frame of its own, as it is in the hall. */
function carried(pose, { outside, placeOutside }, lamp, middle) {
  /** Every three numbers of a list are a place or a way. ISPLACE tells which, for the first, second, third and last of each four. */
  function all(list, isPlace) {
    const moved = new Array(list.length);
    for (let i = 0; i < list.length; i += 3) {
      const three = [list[i], list[i+1], list[i+2]], [x, y, z] = isPlace(i/3%4) ? placeOutside(three) : outside(three);
      moved[i] = x;
      moved[i+1] = y;
      moved[i+2] = z;
    }
    return moved;
  }
  return {
    ...pose, lamp, middle, ground:placeOutside(pose.ground), bones:all(pose.bones, i => i === 3), sleeves:all(pose.sleeves, i => i < 3), palms:all(pose.palms, () => true), trunk:all(pose.trunk, () => true),
    feet:pose.feet.map(placeOutside), knee:placeOutside(pose.knee), chest:placeOutside(pose.chest), head:{ frame:pose.head.frame.map(outside), origin:placeOutside(pose.head.origin) },
  };
}
