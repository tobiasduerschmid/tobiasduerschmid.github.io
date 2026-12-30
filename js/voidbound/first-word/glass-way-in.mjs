import { between } from './archive-poses.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { smoothly } from './glass-curves.mjs';
import { bodyOf, both, hipsBeside, limbsOf, sizes, strokesOf, trunkOf } from './glass-dance.mjs';

import * as darkSteps from './glass-dark-steps.mjs';
import * as deepSteps from './glass-deep-steps.mjs';
import * as lightSteps from './glass-light-steps.mjs';
import { handsInTheLight } from './glass-plate-light.mjs';
import { claspAxis } from './glass-fingers.mjs';
import { ends, line } from './first-word-times.mjs';
import { begins, flashAt, flashes, herBay, inBay, levelAxes, towards, when } from './glass-scenes.mjs';
import { turned } from './glass-suit-pose.mjs';
import { swimmer } from './glass-swim.mjs';
import * as riseSteps from './glass-rise-steps.mjs';
import { aroundBar } from './glass-grips.mjs';
import { alongTheShelves } from './glass-shelves-hands.mjs';
import * as shelvesSteps from './glass-shelves-steps.mjs';
import * as wayInSteps from './glass-way-in-steps.mjs';
import { cross, dot, inFrame, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';
import { bayAt } from './hall-measures.mjs';

// The poses of the two in the hall of glass, from the moment in which the floor of the lock opens until they are under the clear floor again. What they do is told piece by piece in the files whose
// names end with -steps.mjs, and glass-dance.mjs makes bodies of it. This file knows which piece it is, and in the shaft of light it joins their hands and lets them look at each other or into the
// deep.

const degrees = Math.PI/180;
/** From 0 to 1 between two seconds. Neither its speed nor the change of its speed jumps. */
const goes = (at, from, to) => { const t = Math.min(1, Math.max(0, (at-from)/(to-from))); return t*t*t*(t*(6*t-15)+10); };
const { dark, lampsDown, herFace, light, flies, together, moonlit, parts, again, asks, stands, leaves, swims, half, answers, faces, writes, plate } = when, { calmMiddle, circle, comes, hang, heads, places, turnsOver } = wayInSteps;

// --- The shaft of light -------------------------------------------------------------------------------------------------------------------
/** The first gold that they see there. */
export const flash = flashes[0];
/** It goes level towards this bay while it falls. Its heading is that of glass-suit-pose.mjs: to the right of ahead. */
const [bx, bz] = [Math.cos(bayAt(herBay)), Math.sin(bayAt(herBay))], beamHeading = Math.atan2(bx, bz), outOfTheCleft = Math.atan2(-bx, -bz), aside = 7*degrees;
/** From how many degrees over the horizon it comes. The light begins to swing at once, but bodies follow it softly, and also in the dark between two flashes. */
const risesAt = (() => { const marks = [[dark, flashes[0].from], [light, flashes[0].from]]; for (let after = light+3; after < plate-1; after += 3) marks.push([after, flashAt(after).rises]); return smoothly([...marks, [plate, flashAt(plate).rises]], ['first', 'last']); })();
/**
 * A place in the shaft of a light that comes from so many degrees over the horizon: so far DOWN from the clear floor, so far ABOVE its middle and to the RIGHT of it. Whoever is given a way in it
 * stays in the light.
 */
export function inShaft([down, above, right], rises) {
  // The light goes a little to the left of the beam's bay, see wayToTheGold in hall-light.mjs.
  const r = rises*degrees, level = down*Math.cos(r)+above*Math.sin(r), along = level*Math.cos(aside)+right*Math.sin(aside), across = right*Math.cos(aside)-level*Math.sin(aside);
  return [bx*along+bz*across, above*Math.cos(r)-down*Math.sin(r), bz*along-bx*across];
}
const inShaftAt = (after, place) => inShaft(place, risesAt(after)[0]);
/** The middle of the two, for a camera that goes with them: one calm way from the first gold to the shelf, whatever their bodies do. */
export const middleAt = after => inShaftAt(after, calmMiddle(after));

// --- Hand in hand ---------------------------------------------------------------------------------------------------------------------------
/** From the cut to her face in the dark to the cut over her shoulder. */
const wayDown = { steps:wayInSteps };
/** The plane of their circle stands before us as we look up to them: to our left, up in the picture, which also comes towards us, and away from us. */
const toLeft = turned(beamHeading+106*degrees)[2], towardsUs = turned(beamHeading+16*degrees)[2], upwards = plus(scaled([0, 1, 0], Math.cos(38*degrees)), towardsUs, Math.sin(38*degrees)), away = plus(scaled([0, 1, 0], Math.sin(38*degrees)), towardsUs, -Math.cos(38*degrees));
/** Where the hips of N are while they hold each other: beside their right shoulder, and the two shoulders go around the common middle. */
function onTheCircle(n, after) {
    const told = circle(after), [far_, angle] = told.slice(2*n), behind = told[4], side = n ? 1 : -1, ways = [[toLeft, far_*Math.cos(angle*degrees)], [upwards, far_*Math.sin(angle*degrees)], [away, behind/2]];
    
  return hipsBeside(n, bodyOf(wayDown, n, after), ways.reduce((place, [way, far]) => plus(place, way, side*far), plus(middleAt(after), [0, 1, 0], .22)));
}
/** The own way of each, in the hall. Right before they are on that circle, and right after that, it is where the circle has them, so that one passes into the other without a jerk. */
const freely = both.map((who, n) => {
  const { before, after } = places[who], own = marks => marks.map(([at, ...place]) => [at, ...inShaftAt(at, place)]), held = [comes, comes+1.3, parts-.8, parts].map(at => [at, ...onTheCircle(n, at)]);
  return smoothly([...own(before), ...held, ...own(after)], ['first']);
});
/** How much they are on it. */
const holding = after => goes(after, comes-.4, comes+1.3)*(1-goes(after, parts-.1, parts+.9));
/**
 * He flies over her with free hands, because his legs would hide the grip. The fingers open, the arms go apart, and when he has sunk down on her other side the right hands find each other again. How much
 * the arms have left that place, and how far the fingers are open.
 */
const apart = after => goes(after, turnsOver-.30, turnsOver+.70)*(1-goes(after, turnsOver+2.75, turnsOver+3.85)), open = after => goes(after, turnsOver-.62, turnsOver-.18)*(1-goes(after, turnsOver+3.55, turnsOver+4.0));
/** How far each arm has gone to that hand, how far the fingers have opened on the way there, and how far they have closed. At the end the fingers let go last. */
const grasps = [
  after => ({ share:(1-apart(after))*goes(after, comes-.3, comes+1.7)*(1-goes(after, parts-.05, parts+1.7)), opens:goes(after, comes-.1, comes+1.5)*(1-goes(after, parts+.6, parts+2.4)), closes:(1-open(after))*goes(after, together-.15, together+.38)*(1-goes(after, parts-.8, parts+.2)) }),
    
  after => ({ share:(1-apart(after))*goes(after, together-.35, together+.85)*(1-goes(after, parts-.15, parts+1.5)), opens:goes(after, together-.2, together+.5)*(1-goes(after, parts+.4, parts+2)), closes:(1-open(after))*goes(after, together+.55, together+1.0)*(1-goes(after, parts-.7, parts+.05)) }),
];
/**
 * He reaches out with the left hand, because it is nearer to her and leaves his face free. Hers comes to lie in it, and at the touch both hands close, the fingers one after the other. Then his right
 * hand comes and takes hers, so that for a moment he has her hand in both of his. When he turns over her the left one lets go. SHARE, OPENS and CLOSES are as for the others.
 */
const cupping = after => ({ share:goes(after, comes-.8, together-.8)*(1-goes(after, turnsOver-1.25, turnsOver-.30)), opens:goes(after, comes, together-1)*(1-goes(after, turnsOver-.25, turnsOver+.95)), closes:.9*goes(after, together-.20, together+.28)*(1-goes(after, turnsOver-1.40, turnsOver-.90)) });
/** The left hand of N that holds HERS, a hand as `handsAt` gives it, from below, for an arm that comes along WAY. */
function aroundHers(n, { at, ahead, back }, way) {
  const out = scaled(back, -1), fingers = unit(plus(way, out, -dot(way, out))), palm = plus(plus(at, ahead, .085*sizes[0]), out, .062);
  return { at:plus(plus(palm, fingers, -.085*sizes[n]), out, .012), ahead:fingers, back:out };
}
/** How much the hands lie over each other instead of standing beside each other, thumbs up: hers lies on top. */
const onTop = .75;
/**
 * The two right hands in each other at a PLACE, hers and his: where the wrist is, and the ways of the fingers and of the back of the hand. One hand is the other one after half a turn around an axis,
 * see `claspAxis`, and that axis goes away from both ARMS, which are the ways from their shoulders to that place. So the hands turn with the arms, and no wrist bends far.
 */
function handsAt(place, arms) {
  const across = unit(plus(arms[0], arms[1], -1)), level = unit(cross([0, 1, 0], across)), down = plus(plus([0, -1, 0], level, onTop), plus(...arms), .9), axis = unit(plus(down, across, -dot(down, across)));
  // The axes of a hand are its right, its back and its fingers. Two of them are told by the axis, and by the way to the other one.
  const { way, place:through_ } = claspAxis, ahead = unit(plus([0, 0, 1], way, -way[2])), beside = cross(way, ahead), sideways = cross(axis, across);
  const turnedTo = v => through([axis, across, sideways], inFrame([way, ahead, beside], v)), half = v => plus(scaled(v, -1), axis, 2*dot(v, axis));
  const [wrist, fingers, back] = [scaled(through_, -1), [0, 0, 1], [0, 1, 0]].map(turnedTo);
  return [v => v, half].map((turn, n) => ({ at:plus(place, turn(wrist), sizes[n]), ahead:turn(fingers), back:turn(back) }));
}

// --- Where they look -------------------------------------------------------------------------------------------------------------------------
/** In the silence, hand in hand, she says what it is all about. */
const why = 'They wanted somebody to see this', says = line(why).begins-begins, said = ends(why)-begins;
/** When she looks away from him into the deep: [from, to]. Before she speaks she looks down once, then at him, and when she has said it down again. */
const looksDown = [[says-1.75, says-.05], [said+.05, parts-.1]];
/**
 * How much the look of N lies on the other one, and how much on the deep. In the light she finds him with her eyes, and they see each other while they turn. When they let go she looks at him once
 * more. He lies over her from the silence on, and there his helmet stays open to us, see `heads`: the rest of the way to her his eyes do.
 */
export function lookOf(n, after) {
  if (n) return { other:goes(after, light+3.2, light+5.6)*(1-goes(after, moonlit, moonlit+1.6)), deep:0 };
  const sees = goes(after, light+4.75, flies+1.6)*(1-goes(after, again+.1, again+1.5)), deep = looksDown.reduce((sum, [from, to]) => sum+goes(after, from-.1, from+1.0)*(1-goes(after, to-.8, to+.2)), 0);
  return { other:sees*(1-deep), deep:sees*deep };
}
/**
 * How far a helmet goes to the other one while they look at each other. While he comes, and when they hang beside each other, both faces are open to us, and the eyes do the rest. But while he flies
 * over her they only have eyes for each other.
 */
function follows(n, after) {
  const each = goes(after, together+.4, together+1.5)*(1-goes(after, moonlit-.1, moonlit+1.3)), open = goes(after, comes-.6, comes+.8)*(1-goes(after, parts, parts+1));
  return 1-(n ? 1 : .6)*open*(1-each);
}
/**
 * So far a helmet turns on its shoulders to the side, down, and up, hers and his, in degrees. It comes to its limits softly. We are under them, and a helmet that rises far hides the mouth behind the
 * ring of its neck. So she looks up to him with her eyes.
 */
const farAside = 34, farDown = -17, farUp = [2, 25], within = (value, low, high) => { const middle = (low+high)/2, half = (high-low)/2; return middle+half*Math.tanh((value-middle)/half); };
/** The head on the chest, in degrees, for somebody whose head is at EYES and who looks at PLACE. */
function towardsPlace(frame, eyes, place, turns, arches, highest) {
  const way = unit(plus(place, eyes, -1)), [x, y, z] = inFrame(frame, way);
  return [within(Math.atan2(x, z)/degrees-turns, -farAside, farAside), within(Math.asin(y)/degrees-arches, farDown, highest)];
}

// --- The two ----------------------------------------------------------------------------------------------------------------------------------
/** From here on their lamps hang at the belts, and their hands are free. Nobody sees how, because it is black. */
const belted = lampsDown+.42;
/**
 * Along the dark shelves the lamps are on again, turned down, in the clips on their straps, until the light comes. In it nobody needs them, and they hang at the belts. There is no cut, so each goes
 * there when it is dark and outside of our picture: hers first, his a little later.
 */
const onStraps = (n, after) => after >= swims && after < half+[2, 2.9][n];
/** How bright they are then. Nobody turns them off when the gold comes: it only outshines them, and once it is full they fade out of the picture. */
export const onStrap = (after, later = 0) => .30*soft(after, swims+.12+later, swims+.55+later)*(1-soft(after, half+.5, half+1.9));
/** The way in which the lamp on the strap of N shines, as the chest has it. */
export const strapWay = (n, after) => unit(shelvesSteps.lampsOnStraps[both[n]](after));
/** How bright the lamp of each is. In the dark they turn them off, first she, then he. */
const lampPower = after => [0, .18].map(later => after >= swims && after < answers ? onStrap(after, later) : 1-soft(after, lampsDown+later, lampsDown+later+.24));
/** After she was asked, he points into the light on the wall: where, and how much his arm does it. */
const pointsAt = after => ({ to:inBay(herBay, [3.5, -13, -21]), share:goes(after, asks+.9, asks+2.3)*(1-goes(after, asks+3.1, asks+4.6)) });
/** The right hands in each other at a second, hers and his, for the two BODIES with their HIPS: midway between the two shoulders, and a little lower and nearer to us. */
function rightHands(after, bodies) {
  const shoulders = bodies.map(({ hips, trunk }) => plus(hips, trunk.shoulder)), [low, near] = hang(after), place = plus(plus(mixed(...shoulders, .5), [0, 1, 0], -low), towardsUs, near);
  return handsAt(place, shoulders.map(shoulder => unit(plus(place, shoulder, -1))));
}
/** A hand of hers as it is TOLD, see `tells`, for her BODY: a hold. */
function toldHand(told, after, { hips, trunk:{ chest, from } }, opens) {
  const [share, ...ways] = told(after), [at, fingers, back] = [0, 3, 6].map(i => ways.slice(i, i+3));
  return share > 0 && { at:plus(plus(hips, from), through(chest, at), sizes[0]), ahead:unit(through(chest, fingers)), back:unit(through(chest, back)), share:Math.min(1, share), opens };
}
/** Her hands while she tells the Captain what she sees, for her BODY: as holds of the right and of the left hand. */
function tellingHands(after, body) {
  const [right, left] = [wayInSteps.tells.right, wayInSteps.tells.left].map(told => toldHand(told, after, body, 1.3));
  return { ...right && { clasp:right }, ...left && { cups:left } };
}
/** Her right hand against the light, see `shades`. */
function shadingHand(after, body) {
  const right = after < comes && toldHand(wayInSteps.shades, after, body, 0);
  return right && { clasp:right };
}
/** Their bodies in the shaft of light, and where their eyes are. */
function bodiesInTheShaft(after) {
  const held = holding(after);
  return both.map((_, n) => {
    const body = bodyOf(wayDown, n, after), hips = held > 0 ? mixed(freely[n](after), onTheCircle(n, after), held) : freely[n](after);
    return { ...body, hips, trunk:trunkOf(n, body), eyes:plus(hips, body.frame[1], .70*sizes[n]) };
  });
}
/** While he flies over her he goes from her one side behind her to the other. Her helmet cannot follow him there, so within this time it turns over the front, past our lens, and waits for him. */
const overTheFront = [turnsOver+.30, turnsOver+1.18];
/** The head of N on the chest, in degrees, when that one looks at the other of the two BODIES. */
function atTheOther(n, after, bodies) {
  const [from, to] = overTheFront, { frame, eyes, turns, arches } = bodies[n];
  if (n || after <= from || after >= to) return towardsPlace(frame, eyes, bodies[1-n].eyes, turns, arches, farUp[n]);
  return mixed(...overTheFront.map(at => atTheOther(n, at, bodiesInTheShaft(at))), goes(after, from, to));
}
/** The poses of the two in the shaft of light, until the cut over her shoulder. */
function goingDown(time) {
  const after = time-begins, bodies = bodiesInTheShaft(after);

  const cup = cupping(after), hands = (cup.share > 0 || grasps.some(grasp => grasp(after).share > 0)) && rightHands(after, bodies), cups = cup.share > 0 && { ...cup, ...aroundHers(1, hands[0], unit(plus(hands[0].at, plus(bodies[1].hips, bodies[1].trunk.left), -1))) }, deep = plus(middleAt(after), inShaftAt(after, [11, -2.4, 0]));
    return bodies.map(({ frame, turns, arches, tips, hips, eyes }, n) => {
    const who = both[n], grasp = grasps[n](after), look = lookOf(n, after), other = look.other*follows(n, after), down = look.deep;
    const looks = [heads[who](after), atTheOther(n, after, bodies), towardsPlace(frame, eyes, deep, turns, arches, farUp[n])], head = looks[0].map((angle, i) => (angle*(1-other-down)+looks[1][i]*other+looks[2][i]*down)*degrees);
    const pose = swimmer({
            who, at:hips, frame, ...limbsOf(wayDown, n, after), arches:arches*degrees, turns:turns*degrees, tips:tips*degrees, head, alive:.8,
      holds:{ belt:true, strokes:strokesOf(wayDown, n, after), ...grasp.share > 0 && { clasp:{ ...hands[n], ...grasp } }, ...!n && shadingHand(after, bodies[0]), ...!n && after > stands+2 && tellingHands(after, bodies[0]), ...n && { points:pointsAt(after), ...cups && { cups } } },
    }, time);
        
    return { ...pose, lamp:{ ...pose.lamp, power:0 } };
  });
}

// --- All pieces -------------------------------------------------------------------------------------------------------------------------------
/** So many seconds before the chest the head goes where both are going. The eyes are earlier still, see archive-face-acting.mjs. */
const headLeads = .16;
/** Which way N looks in a PIECE at a second, as the hips have it whose BODY that is: turned to the right and raised, in degrees, against the chest. The head is already where head and chest will be a moment later. */
function leadingHead(piece, n, after, { frame, turns, arches }) {
  const next = bodyOf(piece, n, after+headLeads), [aside, up] = piece.steps.heads[both[n]](after+headLeads), [yaw, rises] = [(next.turns+aside)*degrees, (next.arches+up)*degrees];
  const [x, y, z] = inFrame(frame, through(next.frame, [Math.sin(yaw)*Math.cos(rises), Math.sin(rises), Math.cos(yaw)*Math.cos(rises)]));
  return [Math.atan2(x, z)/degrees-turns, Math.asin(y)/degrees-arches];
}
/**
 * The poses of the two in a PIECE that only follows its marks: its STEPS, the way from which its headings count, and how a place of it is one of the hall. HOLDSTHEN tells what each of the two holds
 * besides at a second, hers and his, as `swimmer` takes it, for their BODIES with their HIPS.
 */
function following({ steps, ahead, inHall = place => place, holdsThen }, time) {
  const after = time-begins, power = lampPower(after), bodies = both.map((who, n) => { const own = bodyOf({ steps, ahead }, n, after), body = { ...own, arches:own.arches+(steps.shakes?.[who](after) ?? 0) }; return { ...body, hips:inHall(steps.places[who](after)), trunk:trunkOf(n, body) }; }), besides = holdsThen?.(after, bodies);
    return bodies.map(({ heading, pitch, roll, frame, turns, arches, tips, hips }, n) => {
    const who = both[n], holds = steps.lampWays && after < belted ? { lamp:plus(hips, through(frame, steps.lampWays[who](after)), 9), ...besides?.[n] } : { ...onStraps(n, after) ? { strap:strapWay(n, after) } : { belt:true }, opens:steps.opens?.[who]?.(after), strokes:strokesOf({ steps }, n, after), ...besides?.[n] };
    const pose = swimmer({ who, at:hips, ...heading === undefined ? { frame } : { heading, pitch, roll }, ...limbsOf({ steps }, n, after), arches:arches*degrees, turns:turns*degrees, tips:tips*degrees, head:leadingHead({ steps, ahead }, n, after, bodies[n]).map(angle => angle*degrees), alive:.8, holds }, time);
    return { ...pose, lamp:{ ...pose.lamp, power:power[n] } };
  });
}
/** When the floor of the lock opens each of them holds on to its ring for a moment with the right hand, see `holds` in glass-dark-steps.mjs. */
const atTheRing = (after, bodies) => both.map((who, n) => {
  const { from, to, place, along } = darkSteps.holds[who], share = goes(after, from-.6, from)*(1-goes(after, to, to+.6)), { hips, frame, trunk } = bodies[n], closes = goes(after, from-.36, from+.08)*(1-goes(after, to-.05, to+.38));
  return share > 0 && { clasp:{ ...aroundBar(1, sizes[n], place, along, plus(hips, trunk.shoulder), through(frame, [.72, -.62, -.42])), share, closes, opens:.7*(1-closes), around:'bar' } };
});
/** Her right hand over the deep, see `feels` in glass-deep-steps.mjs. */
function herHandInTheDeep(after, [{ hips }]) {
  const told = deepSteps.feels(after), [from, fingers, back] = [0, 3, 6].map(i => told.slice(i, i+3)), share = Math.min(1, Math.max(0, told[9]));
  return share > 0 ? [{ clasp:{ at:plus(hips, from), ahead:unit(fingers), back:unit(back), share } }] : undefined;
}

/** Her right hand, flat on the clear floor from below, see `palm` in glass-rise-steps.mjs. It comes there with the last glide. */
function herPalmOnThePane(after) {
  const { at, fingers, from } = riseSteps.palm, share = goes(after, from-1.05, from), ahead = unit(fingers);
  return share > 0 ? [{ clasp:{ at:plus(at, ahead, -.085*sizes[0]), ahead, back:[0, -1, 0], share, opens:1.2 } }] : undefined;
}
const inHerCleft = place => inBay(herBay, place);
/** In the light of the star, see glass-light-steps.mjs, and also after the cut to both faces, whose STEPS are others. Her pose has the PLATE with it: its ways to the right, up and out of its front, and its middle. */
function inTheLight(steps, time) {
  let plate_;
  const [her, him] = following({ steps, ahead:outOfTheCleft, inHall:inHerCleft, holdsThen:(after, bodies) => { const { plate:held, holds } = handsInTheLight(after, bodies); plate_ = held; return holds; } }, time);
  return [{ ...her, plate:plate_ }, him];
}

/** The film has cuts, and from one to the next one the dance is one piece. Only the light of the star comes without a cut: what they do in it LEADS IN, so many seconds before. */
const lightLeadsIn = .55;
/** The poses of the two in the light of the star, and how far they have gone over into them, from 0 to 1, for glass-shelf.mjs, which has her until then. */
export const inTheStarlight = time => inTheLight(lightSteps, time), lightBegins = after => goes(after, half-lightLeadsIn, half);
const pieces = [

    { from:dark, poses:time => following({ steps:darkSteps, holdsThen:atTheRing }, time) },
  { from:herFace, poses:goingDown },
  { from:leaves, poses:time => following({ steps:deepSteps, ahead:0, holdsThen:herHandInTheDeep }, time) },
    { from:swims, poses:time => following({ steps:shelvesSteps, ahead:outOfTheCleft, inHall:inHerCleft, holdsThen:(after, bodies) => alongTheShelves(after, bodies, inHerCleft) }, time) },
        { from:half, leadsIn:lightLeadsIn, poses:inTheStarlight },
  { from:faces, poses:time => inTheLight(lightSteps.near, time) },
        // On the way up the frames on their packs are open, with six plates in each.
    { from:writes, poses:time => following({ steps:riseSteps, holdsThen:herPalmOnThePane }, time).map(pose => ({ ...pose, frame:1 })) },
];
/** The poses of the two at a TIME of the film. */
function made(time) {
  const after = time-begins, n = Math.max(0, pieces.findLastIndex(({ from }) => after >= from)), own = pieces[n].poses(time), next = pieces[n+1];
  if (!next?.leadsIn || after < next.from-next.leadsIn) return own;
  const share = goes(after, next.from-next.leadsIn, next.from);
  return next.poses(time).map((then, who) => ({ ...between(own[who], then, share), middle:mixed(own[who].middle, then.middle, share) }));
}


/**
 * The poses that have been made last, by their time in tenths of a millisecond, because seconds that were counted from different beginnings differ in their last digit. For one picture of the film
 * many ask for the same moment, and some for one that has just been.
 */
const known = new Map(), remembered = 24;
/** The poses of the two at a TIME of the film, hers and then his. Each has its lamp with it. Nobody may change them. */
export function goingIn(time) {
  const moment = Math.round(time*1e4);
  if (!known.has(moment)) {
    if (known.size >= remembered) known.delete(known.keys().next().value);
    // Made from the rounded time, so that everybody who asks for this moment gets the same pose, on the same side of a border.
    known.set(moment, made(moment/1e4));
  }
  return known.get(moment);
}

/** Our camera of the painters before three.js, which still asks for a view here: it looks at both from before them. */
export function wayIn(time) {
  const [her, his] = goingIn(time).map(({ chest }) => chest), middle = mixed(her, his, .5), from = plus(middle, inShaftAt(time-begins, [3.2, -2.6, .8])), [heading, rises] = towards(from, middle);
  return { from, look:levelAxes(heading, rises).flat(), focal:780 };
}
