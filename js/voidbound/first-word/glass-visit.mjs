// What happens in the empty place, at any second of the film. Two people kneel where nobody has been for a very long time. Sophia wipes the dust away and finds that the ground is of glass, and in the glass a door. They open it and go in, down
// into the hall; that is told in glass-swim.mjs and glass-half-hour.mjs. Half an hour later they are above again and pack the plates that they have brought. The last one we see from near. Then the ship calls.
import { soft } from '../cold-plates-cameras.mjs';
import { said, shot } from './first-word-times.mjs';
import { landed, mirroredLamps, podsAt } from './glass-landing.mjs';
import { lampNear } from './glass-light.mjs';
import { caseAt, lastRecord, shaft } from './glass-measures.mjs';
import { doorLamp } from './glass-door.mjs';
import { caseFrame, packing, palmAt } from './glass-lift.mjs';
import { above, flashAt, inTheHall, leavesShelf, packs as packsFrom } from './glass-half-hour.mjs';
import { bayAt } from './hall-measures.mjs';
import { cameraAt, cameraInCrater, inCrater, moments, motionAt, onPicture, smoothly, soonAt, visit } from './glass-path.mjs';
import { scenes } from './glass-scenes.mjs';
import { swimmer } from './glass-swim.mjs';
import { farewell, lampsBeside, packedAt } from './glass-farewell.mjs';
import { atTheShelf, taken } from './glass-shelf.mjs';
import { goingIn } from './glass-way-in.mjs';
import { posed, unit } from './glass-suit-pose.mjs';

const degrees = Math.PI/180, plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), mixed = (a, b, share) => a.map((v, i) => v+(b[i]-v)*share);
const { from:begins } = shot('17b-under-the-floor');

// --- Where they kneel --------------------------------------------------------------------------------------------------------
// All times here are seconds after the shot begins. One hears her breath stop when the light of her lamp falls into the glass.
const { light:intoTheGlass } = moments, { door, lock } = scenes;
/** The ground between their knees, and which way they face, in degrees to the right of ahead. */
const herPlace = { at:[.060, .545], faces:170 }, hisPlace = { at:[-.80, .86], faces:129 };
/** A place so far AHEAD of somebody and to the LEFT, the way they face, as [x, z], and the other way round. */
const beside = ({ at:[x, z], faces }) => { const [s, c] = [Math.sin(faces*degrees), Math.cos(faces*degrees)]; return ([ahead, left]) => [x+ahead*s-left*c, z+ahead*c+left*s]; };
const seenBy = ({ at:[x, z], faces }) => { const [s, c] = [Math.sin(faces*degrees), Math.cos(faces*degrees)]; return ([u, v]) => [(u-x)*s+(v-z)*c, (v-z)*s-(u-x)*c]; };
const inHand = (place, marks) => smoothly(marks.map(([after, ahead, left, high]) => { const [x, z] = beside(place)([ahead, left]); return [after, x, high, z]; }), ['first', 'last']);

// --- The dust she wipes away ---------------------------------------------------------------------------------------------------
/** Her glove goes over the dust three times before the light falls, and once more while she speaks: when it begins and ends, from where, and to where. */
const strokes = [[-2.26, -1.68, [-.31, -.045], [.19, -.055]], [-1.50, -1.02, [.21, .065], [-.33, .105]], [-.86, -.40, [-.27, .24], [.15, .15]], [1.50, 2.25, [.17, -.05], [-.11, -.03]]].map(([from, to, ...places]) => [intoTheGlass+from, intoTheGlass+to, ...places]);
/** So far to each side a stroke of her glove wipes the dust away, in metres. */
export const wiped = .074;
const eased = x => { const t = Math.min(1, Math.max(0, x)); return t*t*(3-2*t); };
/** The strokes as far as they have gone: each from where it began to where the glove is now. */
const strokesAt = after => strokes.map(([from, to, a, b]) => after < from ? [90, 90, 90, 90] : [...a, ...mixed(a, b, eased((after-from)/(to-from)))]);
/** While she speaks they wipe more of it, so many metres outwards from her first strokes. When they come back all of it is bare. */
const bareWideAt = after => 1.4*soft(after, moments.plate+.6, door+.2), clearedAt = after => after >= lock ? 1 : 0;
const toStroke = ([x, z], [ax, az, bx, bz]) => { const [u, v] = [bx-ax, bz-az], t = Math.min(1, Math.max(0, ((x-ax)*u+(z-az)*v)/(u*u+v*v || 1))); return Math.hypot(x-ax-t*u, z-az-t*v); };
/** Whether the glass is bare at a place [x, z] of the ground. */
const isBare = (place, after) => clearedAt(after) > .5 && Math.max(...place.map(Math.abs)) < shaft.half || strokesAt(after).some(stroke => toStroke(place, stroke) < wiped);

// --- The gold -----------------------------------------------------------------------------------------------------------------------
/** Over which cleft of the hall it comes in, see hall-measures.mjs. So it goes slanted through the eye of the vault down to her cleft, the fifth. We rest in the ninth: there it comes over our right shoulder and blazes on the curtain to our left. */
const goldOver = 11;
/** How dramatic the light in the hall is, from 0 to 3, see hall-shaft.mjs, and how much night is left in it as long as no flash burns. */
const drama = 2, nightAlone = .3;
/** The way to where it comes from. */
function goldComesFrom(rises) {
  const [around, up] = [bayAt(goldOver)+7*degrees, rises*degrees];
  return [Math.cos(around)*Math.cos(up), Math.sin(up), Math.sin(around)*Math.cos(up)];
}
// --- The lamps ---------------------------------------------------------------------------------------------------------------
/** Where the front glass of her lamp is, and where the middle of its beam goes through the height of the ground: on the dust that she wipes, then on the glass, and on the first record. */
const herLamp = inHand(herPlace, [[.4, .24, .47, .42], [intoTheGlass-.95, .26, .46, .40], [intoTheGlass-.4, .29, .44, .37], [intoTheGlass, .40, .30, .34], [intoTheGlass+.4, .465, .17, .31], [intoTheGlass+1.2, .47, .13, .30], [door-.2, .47, .13, .295], [door+4.6, .46, .15, .30], [door+8.8, .43, .21, .33], [lock, .42, .23, .34]]);
const herBeam = smoothly([[.4, .50, .02], [intoTheGlass-.95, .47, .05], [intoTheGlass-.4, .43, .08], [intoTheGlass, .2795, .105], [intoTheGlass+.4, .155, .10], [intoTheGlass+1.2, .14, .10], [door-.2, .145, .10], [door+4.6, .10, .08], [door+8.8, -.12, .0], [lock, -.16, -.02]], ['first', 'last']);
/** At the case her lamp lies on the glass and shines along it. */
const lies = { at:(([x, z]) => [x, .035, z])(beside(herPlace)([.47, .12])), to:[.178, .09] };
/** At the case his stands on a foot of its own, to the right of it, so that it lights them from the side and what looks away from it is dark. */
const besideThem = [-.22, .78, -.62];
/** Before that he shines beside himself, over the dust behind her, and when she has found the glass he lights the dust to her right. */
const hisLamp = inHand(hisPlace, [[.4, .30, .50, .50], [door-.2, .31, .50, .50], [door+2.4, .33, .49, .50]]);
const hisBeam = smoothly([[.4, .45, 2.05], [intoTheGlass-.2, .45, 2.0], [intoTheGlass+.9, -1.12, .62], [door+.2, -1.12, .62], [lock, -1.0, .70]], ['first', 'last']);
/** In the lock they float upright, until its own scene is there. */
const inTheLock = time => [['sophia', [-.36, -1.22, .10], 196, [-.5, -1.2, -1]], ['captain', [.40, -1.16, .62], 214, [-.2, -1.6, -1]]].map(([who, at, heading, to]) => swimmer({ who, at, heading:heading*degrees, arms:-.3, legs:.1, gaze:to, holds:{ lamp:to } }, time));
/** The two while they are under the clear floor, in the lock, on their way down, at the shelf and in the hall, as { two, held, letters }. Each has its lamp with it. */
const underneath = after => after < scenes.dark ? { two:inTheLock(begins+after) } : after < visit.atShelf-.3 ? { two:goingIn(begins+after) } : after < visit.writes ? atTheShelf(begins+after) : { two:inTheHall(begins+after) };
/** Her lamp while she kneels on the glass, as { at, aim }. At the door it is the key, see glass-door.mjs. */
function inHerHand(after) {
  const at = herLamp(after), own = { at, aim:aimOf(at, herBeam(after)) }, share = soft(after, door-1.4, door), key = share > 0 && doorLamp(begins+after);
  return key ? { at:mixed(own.at, key.at, share), aim:unit(mixed(own.aim, key.aim, share)) } : own;
}
// Before and after them the pods carry lamps: first they land beside the place, see glass-landing.mjs, and in the end they come past us and go up, and we after them.
// Hold the approach below the top of the frame until we start to follow them.
// These same paths locate the landing lights across the cut to the crater.
const goUp = [
  [[.08, 2.4, 13, 3.6], [.40, 1.6, 6.3, 6.4], [.90, 1.5, 6.5, 6.9], [1.40, 1.9, 8.3, 7.5], [1.75, 5, 34, 13], [2.15, 17, 118, 36], [2.7, 44, 340, 92], [3.4, 90, 760, 205]],
  [[.12, -6.2, 15, 3.4], [.55, -4.7, 6.8, 6.6], [1.05, -4.4, 7.2, 7.2], [1.52, -4.5, 9.7, 7.8], [1.9, -7, 42, 14], [2.25, -17, 122, 38], [2.7, -36, 290, 82], [3.4, -72, 690, 190]],
];
const [herWayUp, hisWayUp] = goUp.map(marks => { const way = smoothly(marks.map(([at, ...place]) => [at, ...place.map(Math.asinh)])); return after => way(after-visit.looksUp).map(Math.sinh); });
/** From here on we see the lamps of the pods, and no more the two on the floor. */
const pods = visit.looksUp+.10;
/** Where the front glasses of the two lamps are. */
const lampsIn = after => after < landed ? podsAt(begins+after).map(({ lamp }) => lamp.at) : after < lock ? [inHerHand(after).at, hisLamp(after)] : after < above ? underneath(after).two.map(({ lamp }) => lamp.at) : after < pods ? [lies.at, besideThem] : [herWayUp(after), hisWayUp(after)];
/** The lamps of the two pods when they come down out of the sky, [hers, his] in metres, and nothing before that. */
export const podLampsAt = after => after > pods ? lampsIn(after) : [];
/** How much of a thing far above one sees from inside the shaft: only what stands over the clear floor. */
function overTheShaft([x, y, z], [fromX, height, fromZ]) {
  if (height >= 0 || y < 0) return 1;
  const share = -height/(y-height), [aside, along] = [fromX+(x-fromX)*share, fromZ+(z-fromZ)*share];
  return soft(shaft.half-Math.max(Math.abs(aside), Math.abs(along)), 0, .12);
}
/** Under the clear floor one sees a lamp only where the dust on it is gone. */
function throughTheDust([x, y, z], [fromX, height, fromZ], after) {
  if (height >= 0 || y < 0) return 1;
  const share = -height/(y-height), place = [fromX+(x-fromX)*share, fromZ+(z-fromZ)*share], off = Math.min(...strokesAt(after).map(stroke => toStroke(place, stroke)))-wiped-.8*bareWideAt(after);
  return Math.max(clearedAt(after), 1-soft(off, -.02, .02));
}
/** How much of a lamp AT a place one sees FROM another past the right arm of a POSE, with which she wipes: 0 behind it. */
function pastHerArm(at, from, { sleeves, palms }) {
  const way = plus(at, from, -1), long = Math.hypot(...way), line = way.map(v => v/long), arm = [12, 15, 18].map(k => sleeves.slice(k, k+3)), parts = [[arm[0], arm[1], .066], [arm[1], arm[2], .056], [palms.slice(6, 9), palms.slice(9, 12), .048]];
  let seen = 1;
  for (const [a, b, thick] of parts) for (let i = 0; i <= 12; i++) {
    const to = plus(mixed(a, b, i/12), from, -1), along = to.reduce((sum, v, k) => sum+v*line[k], 0);
    if (along > 0 && along < long) seen = Math.min(seen, soft(Math.hypot(...plus(to, line, -along)), thick-.012, thick+.012));
  }
  return seen;
}
/** How a lamp looks in our lens: larger the nearer it is. */
function spotOf(at, bright, view, after) {
  const { at:picture, ahead } = onPicture(view, at);
  return { at:inCrater(at), picture, size:1+7/Math.max(ahead, .5), bright:ahead > 0 ? bright*overTheShaft(at, view.from)*throughTheDust(at, view.from, after) : 0 };
}
/**
 * What the library and the glass archive share at both ends of take 6, for any second of it: the `camera` for the painter of the library, in kilometres of the crater; the two LAMPS, each with its place `at` there, where
 * one sees it on the `picture` (1600 x 900 from the upper left), its `size` and how `bright` it is; and how high the camera is in metres, how many degrees it looks up, and how fast it goes to the right, up and ahead, in
 * metres a second. The painter `lamps` draws them.
 */
export function lampsAt(time) {
  const after = time-begins, view = cameraAt(time), far = after > pods;
  if (after < landed) return { camera:cameraInCrater(view), lamps:podsAt(time).map(({ lamp:{ at, on } }) => spotOf(at, 2.1*on, view, after)), mirrored:mirroredLamps(time, view.from).map(({ at, bright }) => spotOf(at, 2.1*bright, view, after)), ...motionAt(time) };
  const hers = far ? 2.0 : 3.2, his = far ? 1.8 : 2.1;
  // Her arm comes between us and his lamp when we go down to the glass. From then on it does not shine into our lens until we fall away from them.
  const ofHis = after >= above && !far ? .30 : after >= lock ? 1 : after > intoTheGlass+.4 ? 0 : pastHerArm(lampsIn(after)[1], view.from, sophia(after, inHerHand(after)));
  const lamps = lampsIn(after).map((at, i) => spotOf(at, [hers, far ? his : his*ofHis][i], view, after));
  return { camera:cameraInCrater(view), lamps, ...motionAt(time) };
}

// --- The two people --------------------------------------------------------------------------------------------------------------
const breath = (after, seed) => Math.sin(after*1.35+seed)*.6+Math.sin(after*.52+2*seed)*.4;
/** The way of a lamp from its front glass AT to where the middle of its beam passes the height of the ground. */
const aimOf = (at, [x, z]) => unit([x-at[0], -at[1], z-at[2]]);
// Her eyes follow the glove. When it stops they go to the record and on through it, down to where the light falls. He looks at her, and then at what she has found; in degrees, to the side and down.
const sophiaLooks = smoothly([[-2.3, -.2, .05, -.25], [-1.65, .15, .05, -.2], [-1.05, -.2, .05, -.1], [-.4, .20, .0, .05], [.1, .40, -.35, .07], [5, .40, -.35, .07]].map(([at, ...place]) => [intoTheGlass+at, ...place]), ['first', 'last']), companionLooks = smoothly([[intoTheGlass-.6, 112, 34], [intoTheGlass+.9, 122, 46], [door, 126, 54], [door+1.2, 118, 58]], ['first', 'last']);
/** A hand that lies on the ground at PLACE with its fingers towards [ahead, left] as somebody sees them. */
function flatHand(who, size, place, [ahead, left]) {
  const long = Math.hypot(ahead, left), [a, l] = [ahead/long, left/long], [far, aside] = seenBy(who)(place);
  return { at:[-(aside-.115*l)/size, .033, (far-.115*a)/size], ahead:[-l, -.10, a], back:[0, 1, .12] };
}
/** Where her glove is: along the strokes, lifted between them, and at last beside the record. */
export const herGlove = smoothly([[intoTheGlass-2.5, -.32, .02, .0], ...strokes.flatMap(([from, to, a, b], i) => [[from+.03, ...a, 0], [(from+to)/2, ...mixed(a, b, .5), 0], [to-.03, ...b, 0], ...(i < 2 ? [[(to+strokes[i+1][0])/2, ...mixed(b, strokes[i+1][2], .5), .045]] : i === 2 ? [[intoTheGlass, .02, .16, .012], [intoTheGlass+.5, -.10, -.02, 0], [intoTheGlass+1.0, -.10, -.025, 0], [intoTheGlass+1.28, .03, -.04, .03]] : [])]), [door-.4, -.11, -.035, 0], [door+.6, -.42, .14, 0], [door+1.7, -.50, -.10, 0], [door+2.8, -.36, -.14, 0], [door+3.8, -.44, .02, .01], [lock, -.44, .04, .01]], ['first', 'last']);
function sophia(after, lamp) {
  const bends = soft(after, intoTheGlass-.6, intoTheGlass+.2), calm = breath(after, .4), [x, z, lifted] = herGlove(after), size = .95, glove = flatHand(herPlace, size, [x, z], [1, .25]), wipes = .05*Math.max(-1, Math.min(1, (x+.08)/.3));
  return posed({
    at:herPlace.at, yaw:herPlace.faces*degrees, size, broad:.95, hips:[-.01+.3*wipes, .938-.445, -.12+.02*bends], sway:.02+.4*wipes,
    bow:1.60+.02*bends+.006*calm, twist:.22-1.6*wipes, tip:-.03, gaze:{ place:sophiaLooks(after) },
    feet:[{ at:[-.12, -.43], turn:.06, high:.02, heel:1.22 }, { at:[.12, -.45], turn:-.05, high:.02, heel:1.22 }],
    hands:[{ lamp, pole:[-1, .25, -.4] }, { ...glove, at:[glove.at[0], glove.at[1]+lifted, glove.at[2]], pole:[1, .55, -.35] }],
  });
}
function companion(after, lamp) {
  const leans = soft(after, intoTheGlass+.6, door), calm = breath(after, 2.1), [aside, down] = companionLooks(after);
  return posed({
    at:hisPlace.at, yaw:hisPlace.faces*degrees, size:1.03, broad:1.02, hips:[.03, .440, .02+.05*leans], sway:-.02,
    bow:.30+.26*leans+.006*calm, twist:-.10+.05*leans, tip:.03, gaze:[aside*degrees, down*degrees, 0],
    feet:[{ at:[-.21, .33], turn:-.24 }, { at:[.12, -.40], turn:.06, high:.035, heel:1.05 }],
    hands:[{ lamp, pole:[-1, -.35, -.3] }, { at:mixed([.25, .40, .20], [.20, .30, .42], leans), ahead:mixed([-.1, -1, .55], [-.15, -.60, 1], leans), back:[.8, .2, .6], pole:[.9, -.1, -.6] }],
  });
}

// --- The first plates -----------------------------------------------------------------------------------------------------------------
/** She kneels before the case. Beside it, to her right, is an open frame of the floor. She turns to it, takes one record after the other out with both hands, and puts it into the case, which he steadies. When each of these ways begins, how long it takes, and into which slot it goes. The last one fills the case while we are there. */
const atTheEdge = { at:[lastRecord[0], .315], faces:135 }, atTheCase = { at:[-.98, .52], faces:213 };
const lifts = [[packsFrom-1.20, 2.0, 9], [packsFrom+1.80, 2.1, 10], [visit.there+.10, 2.75, 11]];
/** A place or a way in the archive as somebody has it who kneels there: to the right, up and ahead. */
const asSeen = ({ at:[x, z], faces }, [px, py, pz], size) => { const [ahead, left] = seenBy({ at:[x, z], faces })([px, pz]); return [-left, py, ahead].map(v => v/size); };
const wayOf = ({ faces }, [x, y, z]) => asSeen({ at:[0, 0], faces }, [x, y, z], 1);
/** She sits on her heels. */
const sits = [{ at:[-.14, -.13], turn:.10, high:.02, heel:1.30 }, { at:[.14, -.14], turn:-.10, high:.02, heel:1.30 }];
const kneels = [{ at:[-.15, -.43], turn:.10, high:.02, heel:1.22 }, { at:[.15, -.45], turn:-.10, high:.02, heel:1.22 }];
/** She looks at the plate, and when the ship has called, up to where the pods come from. */
function sophiaLifts(after, lamp, { bow, far, eyes, hands }) {
  const size = .95, calm = breath(after, .4), up = soft(after, visit.looksUp+.08, visit.looksUp+.80), hold = ({ at, ahead, back }, side) => ({ at:asSeen(atTheEdge, at, size), ahead:wayOf(atTheEdge, ahead), back:wayOf(atTheEdge, back), pole:[side*.75, -.60, -.35], grips:palmAt/size });
  return posed({ at:atTheEdge.at, yaw:atTheEdge.faces*degrees, size, broad:.95, standing:lamp, hips:[0, .938-.290-.05*far, -.01], sway:.02,
    bow:bow-.42*up+.006*calm, twist:Math.PI/4*(1-far), tip:0, gaze:{ place:mixed(eyes, [-1.25, 1.55, -1.45], up), within:[-34, 9] }, feet:sits, hands:[hold(hands[0], -1), hold(hands[1], 1)] });
}
function companionSteadies(after, lamp) {
  const size = 1.03, calm = breath(after, 2.1), onLid = side => ({ at:asSeen(atTheCase, plus(plus([caseAt[0], .555, caseAt[1]], caseFrame[2], .275), caseFrame[0], side*.13), size), ahead:wayOf(atTheCase, plus([0, -.55, 0], caseFrame[2], -.8)), back:wayOf(atTheCase, plus([0, .85, 0], caseFrame[2], -.35)), pole:[-side*.9, -.2, -.5] });
  return posed({ at:atTheCase.at, yaw:atTheCase.faces*degrees, size, broad:1.02, standing:lamp, hips:[0, .938-.445, 0], sway:-.02, bow:.50+.006*calm, twist:.06, tip:0, gaze:{ place:[caseAt[0]-.25, .52, caseAt[1]-.35] }, feet:kneels, hands:[onLid(1), onLid(-1)] });
}
/** A plate catches the light of the lamp once along its edge, when it is turned. From the hall one sees that as a small spot, in the form of lampsAt. */
export function glintsAt(time) {
  const after = time-begins;
  if (after < above || after > visit.there-1.4) return [];
  const view = cameraAt(time), { records, moves, share } = packing(lifts, after), { at:picture, ahead } = onPicture(view, records[moves][3]);
  return [{ picture, size:.62+3/ahead, bright:.95*Math.exp(-(((share-.54)/.055)**2)) }].filter(({ bright }) => bright > .01);
}

// --- The ground they walked on -----------------------------------------------------------------------------------------------
/** The prints of somebody who has come along STATIONS [x, z] and stands at the last one: [x, z, way of the toes, 0]. */
function trail(stations, side = 1) {
  const prints = [], step = .58;
  let left = 0;
  for (const [i, to] of stations.slice(1).entries()) {
    const from = stations[i], way = plus(to, from, -1), long = Math.hypot(...way), [x, z] = way.map(v => v/long);
    for (let s = left; s < long; s += step) {
      side = -side;
      const wobble = Math.sin(prints.length*2.4);
      prints.push([from[0]+x*s+z*side*(.10+.015*wobble), from[1]+z*s-x*side*(.10+.015*wobble), Math.atan2(x, z)+side*.09+.05*wobble, 0]);
      left = s+step-long;
    }
  }
  return prints;
}
/** What is to be seen in the soil, for glass-soil.mjs: [x, z, turned by, kind]. */
export const tracks = [
  // Stones first, so that a boot can step on the dust beside them.
  ...[[4.62, .42, .3, .055], [5.35, 1.18, 1.1, .034], [4.05, 3.02, 2.2, .042], [6.35, .15, .7, .085], [2.35, 4.55, 1.9, .048], [-.85, 4.72, 2.8, .066], [.95, 5.55, .2, .036], [-2.4, 3.95, 1.4, .040], [3.86, -.62, 2.5, .031], [5.05, -1.35, .9, .070], [7.2, 2.35, 2.1, .050], [3.62, 4.25, .5, .028], [-1.75, 5.9, 1.7, .090], [4.45, 1.62, 2.9, .022]].map(([x, z, turn, size]) => [x, z, turn, 2+size]),
  // Both have come from their pods, one from each side.
  ...trail([[8.4, 3.2], [5.6, 2.6], [2.9, 1.95], [.75, 1.55], [.16, 1.36]]), ...trail([[-5.4, 4.6], [-3.4, 3.3], [-1.9, 1.9], [-1.28, 1.18]], -1),
  // Here he has knelt down, and there she has drawn her knees over the dust.
  [-1.02, 1.12, 2.3, 1], [-.05, .98, 2.9, 1], [.17, .94, 3.1, 1],
];

// --- What they wear ---------------------------------------------------------------------------------------------------------------
/** In each of the two scenes the cloth lies as it has fallen for it, and each hand has its grip. First hers, then his. */
const wears = { dust:[{ sleeves:'hers-dust', left:'lamp', right:'flat' }, { sleeves:'his-dust', left:'lamp', right:'rest' }], plate:[{ sleeves:'hers-plate', left:'carry', right:'carry' }, { sleeves:'his-plate', left:'rest', right:'rest' }] };

// --- All of it ----------------------------------------------------------------------------------------------------------------
const teal = [.68, .96, .95], owners = { sophia:[.31, .042, .019], companion:[.055, .115, .19] };
/** The light that comes back from where a lamp shines: a good part of it from dust, and next to nothing from bare glass, only what its rim and the last dust on it throw back. */
function bounceOf(lamp, after) {
  const place = plus(lamp.at, lamp.aim, -lamp.at[1]/lamp.aim[1]), inside = isBare([place[0], place[2]], after);
  return { at:[place[0], inside ? -.04 : -.08, place[2]], colour:(inside ? teal : lampNear).map(v => v*(inside ? .15 : .24)), inside };
}
/** Once her lamp stands over the bare glass, nearly all light that reaches her comes from her left: from the bright front of the lamp and the dust beside it, and only a little from the glass itself. */
const besideTheGlass = [.60, .27, .20];
function onHer(bounce, after) {
  const clear = soft(after, intoTheGlass-.12, intoTheGlass+.35);
  return { at:mixed(bounce.at, besideTheGlass, clear), colour:mixed(lampNear.map(v => .08*v), lampNear.map(v => .84*v), clear) };
}
/** Somebody as the shaft of light sees them on the clear floor: a round column, by where it stands, half how wide it is, and how tall. */
const columnOf = ({ trunk, size }) => { const [low, , head] = [0, 3, 6].map(i => trunk.slice(i, i+3)), [x, , z] = mixed(low, head, .55); return [x, z, .30*size, head[1]+.17*size]; };
/** The light in the hall, for createHall: the gold of the flashes, the two lamps, the night, and the gas in which one sees all of it. POSES are those of the two if they are on the clear floor, where their shadows fall into the shaft. */
function wellAt(after, lamps, { gold, rises }, poses, withCase) {
  return {
    gold, goldOver, goldRises:rises, lamps:lamps.map(({ at, aim }) => ({ at, aim, wide:38, bright:1 })), gas:drama, figures:[...poses.map(columnOf), ...Array.from({ length:3 }, () => [0, 0, 0, 0])].slice(0, 2).concat([withCase ? [...caseAt, .24, .56] : [0, 0, 0, 0]]),
    // Beside the gold the night gets less by itself. Where a lamp stands beside us our iris closes, and what lies in the hall is only a glimmer.
    night:nightAlone+(1-nightAlone)*gold, exposure:1-.84*soft(after, visit.there-1.25, visit.there-.05),
  };
}
/** Everything that the painter has to know, for a SHARE of the shot and the seconds AFTER its beginning. The sound asks for it, too: `bounceColour` turns to teal when the light of her lamp falls into the glass. */
export function visitAt(after) {
  // From far away one sees the lamps alone, as the library draws them. What they light comes up while we come nearer.
  const on = soft(after, .35, 1.45), working = after >= above, under = after >= lock && !working ? underneath(after) : undefined, flash = flashAt(after), nearThem = soft(after, visit.there-1.1, visit.there-.12);
  const burning = ({ at, aim, power = 1 }, focus = 0) => ({ at, aim, focus, power:on*power });
  const lamps = under ? under.two.map(({ lamp }) => burning(lamp)) : working ? lampsBeside.map(lamp => burning(lamp)) : [burning(inHerHand(after)), burning({ at:hisLamp(after), aim:aimOf(hisLamp(after), hisBeam(after)) })];
  const nothing = { at:[0, -90, 0], colour:[0, 0, 0] }, bounces = under ? [nothing, nothing] : [bounceOf(lamps[0], after), working ? { at:[-1.62, 0, -.30], colour:lampNear.map(v => .10*v) } : bounceOf(lamps[1], after)], packs = working ? packedAt(after) : undefined;
  const two = under?.two ?? (working ? farewell(after, lamps) : [sophia(after, lamps[0]), companion(after, lamps[1])]);
  const inTheGlassNow = soft(after, intoTheGlass-.1, intoTheGlass+.4);
  return {
    camera:cameraAt(begins+after), later:soonAt(begins+after), lamps, inTheHall:Boolean(under), held:under?.held, letters:under?.letters, smear:motionAt(begins+after).speed.map((v, i) => v/(i === 1 ? 150 : 700)),
    // Seen from the hall, the two on the clear floor are far away and small, and our iris is open. Near them, where a lamp stands beside us, it closes more than ever.
    exposure:(2.6-1.3*soft(after, 1.4, 2.6)*(1-inTheGlassNow))*(1+.5*inTheGlassNow)*(working ? 8**(1-nearThem) : 1)/(1+2.2*flash.gold)*(1-.28*nearThem),
    people:two.map((pose, i) => ({ pose, owner:[owners.sophia, owners.companion][i], wears:wears[working ? 'plate' : 'dust'][i] })), bounces:under ? bounces : [onHer(bounces[0], after), working ? bounces[1] : { ...bounces[1], colour:bounces[1].colour.map(v => .22*v) }], bounceColour:bounces[0].colour,
    fill:teal.map(v => v*.010*inTheGlassNow), strokes:strokesAt(after), packs, darkens:.55*soft(after, 1.2, 2.4)*(1-soft(after, lock-.5, lock))+.30*nearThem, sharp:[.74, 20*soft(after, 1.2, 2.4)*(1-soft(after, intoTheGlass+.1, intoTheGlass+.6))], cleared:clearedAt(after), bareWide:bareWideAt(after),
    ledFar:after < lock ? .05 : .80, gold:flash.gold, goldFrom:goldComesFrom(flash.rises), well:wellAt(after, lamps, flash, under ? [] : two, working),
  };
}
