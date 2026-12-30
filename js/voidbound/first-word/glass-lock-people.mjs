import { lowered } from './archive-poses.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { smoothly } from './glass-curves.mjs';
import { between as mixedForms, forms, living } from './glass-fingers.mjs';
import { aroundBar } from './glass-grips.mjs';
import { around, lock, stemAt } from './glass-lock-measures.mjs';
import { posed, turned } from './glass-suit-pose.mjs';
import { inFrame, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';

// The two in the lock, at any second of the film. They come down softly through the door, she first, and their knees give. He takes hold of a stem of the wall and switches on his lamp. Gas streams
// in, and she sees that the dust floats: she holds out her glove, a flake comes down on it, she turns the hand and lets it go, and looks after it. While they listen, the gas has become so dense that
// it carries them. Their heels leave the floor, she notices it and spreads an arm, and he pulls himself down at his stem. Then the floor moves, and both look down. Places are metres in the lock, see
// glass-lock-measures.mjs; what somebody does is told as that body has it: to the right, up from the floor under the feet, and ahead.

const degrees = Math.PI/180, breath = (time, seed) => Math.sin(time*1.35+seed)*.6+Math.sin(time*.52+2*seed)*.4;
/** So many seconds before the trunk the head goes where both are going. */
const headLeads = .16;
/** Where they stand, and which way they face, in degrees to the right of ahead. */
const hers = { at:[-.20, -.04], yaw:128*degrees, size:.95, broad:.95 }, his = { at:[.60, .56], yaw:236*degrees, size:1.01, broad:.96 };
/** A place that somebody has so far to the right, up and ahead, in the lock. */
const before = (one, place) => plus([one.at[0], 0, one.at[1]], through(turned(one.yaw), scaled(place, one.size)));
/** And back. */
const asHeHas = (one, place) => scaled(inFrame(turned(one.yaw), plus(place, [one.at[0], 0, one.at[1]], -1)), 1/one.size);

/** A curve of single numbers. */
function oneNumber(marks, rests) {
  const curve = smoothly(marks, rests);
  return time => curve(time)[0];
}
/** How high their boots are over the floor: they fall softly, stand, and are carried at last. And how far the knees give when they land. */
const herRise = oneNumber([[356.9, .78], [357.5, .44], [357.95, .13], [358.22, 0], [359, 0], [364.1, 0], [364.8, .015], [365.6, .055], [366.5, .105], [367.5, .145], [368.6, .175]], ['last']);
const hisRise = oneNumber([[356.9, 1.12], [357.6, .68], [358.15, .24], [358.56, 0], [359.4, 0], [364.5, 0], [365.2, .03], [365.85, .075], [366.4, .045], [366.9, .015], [367.6, .045], [368.6, .095]], ['last']);
const herKnees = oneNumber([[357, .04], [358.1, .03], [358.55, .135], [359.1, .040], [359.6, .012], [364.2, .012], [365.4, .045], [366.6, .030], [368.6, .055]], ['first', 'last']);
const hisKnees = oneNumber([[357, .05], [358.45, .03], [358.92, .155], [359.6, .045], [360.2, .012], [364.6, .012], [365.8, .060], [366.7, .020], [368.6, .045]], ['first', 'last']);

/**
 * Her right glove: where the wrist is, the way of the fingers, the way of the back of the hand, and how open the hand is. Out for balance, then up under the flake, with the palm up; then the hand
 * turns over and lets it go; later it spreads out again, because nothing carries her any more.
 */
const herGlove = smoothly([
  [357, .50, 1.16, .20, .75, -.10, .65, .20, .95, .20, .5], [358.2, .46, 1.10, .18, .70, -.35, .60, .35, .90, .20, .4], [359.05, .31, .90, .19, .15, -.90, .40, .95, .15, .20, .1],
  [359.45, .27, .95, .26, 0, -.55, .85, .95, -.25, .15, .3],
  [360.15, .12, 1.20, .35, -.36, .22, .90, .30, -.92, .10, .8], [360.65, .085, 1.262, .358, -.42, .28, .86, .12, -.95, .05, 1], [361.05, .080, 1.250, .360, -.42, .24, .87, .10, -.95, .04, .9],
  [361.45, .095, 1.262, .360, -.38, .26, .89, .30, -.92, .10, .9],
  [361.95, .160, 1.245, .355, -.22, .22, .95, .95, -.10, .12, .8], [362.45, .230, 1.195, .325, -.05, .08, 1, .55, .82, .02, .6], [363.3, .335, 1.02, .24, .15, -.55, .80, .75, .60, .20, .2],
  [364.4, .345, .93, .20, .10, -.90, .42, .95, .20, .20, .1],
  [365.35, .44, 1.00, .18, .55, -.45, .70, .55, .80, .15, .5], [366.1, .50, 1.10, .20, .80, -.10, .60, .25, .95, .10, .8], [367.1, .43, 1.04, .26, .45, -.35, .82, .55, .80, .10, .4],
  [367.8, .48, 1.10, .22, .72, -.15, .68, .30, .93, .15, .7], [368.6, .46, 1.06, .25, .65, -.25, .72, .35, .90, .15, .6],
], ['first', 'last']);
/** The middle of her palm as a place in the lock, for the gas that it takes along, see glass-lock-dust.mjs. */
export const gloveInTheRoom = time => { const [right, high, far] = herGlove(time); return plus(before(hers, [right-.02, high+.06, far+.09]), [0, herRise(time), 0]); };

/** Her lamp hangs beside her and lights the dust on the floor. While she comes down she holds it away from her. */
const herLampAt = smoothly([[357, -.52, 1.14, .24], [358.2, -.47, 1.05, .24], [359.2, -.36, .92, .24], [362, -.36, .90, .22], [365.4, -.42, .96, .22], [368.6, -.40, .94, .24]], ['first', 'last']);
const herLampTo = smoothly([[357, .34, .02, -.46], [360.3, .30, .02, -.34], [364.6, .26, .02, -.30], [365.5, .10, 0, -.28], [368.6, .16, 0, -.12]], ['first', 'last']);
/** His lamp: he switches it on when he stands. Its beam finds her open hand, and the lit palm is what lights her face. Then it follows the flake, later her boots, and at last the floor. */
const hisLampAt = smoothly([[357, -.34, 1.02, .30], [358.9, -.35, 1.14, .33], [360.4, -.38, 1.36, .33], [364.5, -.38, 1.37, .33], [366, -.40, 1.32, .33], [368.6, -.38, 1.34, .34]], ['first', 'last']);
const hisLampTo = smoothly([[358.4, -.50, .10, .06], [359.6, -.10, .70, -.30], [362.2, -.04, 1.30, -.42], [363.4, -.02, 1.62, -.46], [364.8, -.06, 1.38, -.44], [365.7, -.10, .42, -.24], [366.5, -.08, .95, -.36], [367.5, -.02, .60, -.24], [368.2, .02, .02, -.06]], ['first', 'last']);
/** How far their left elbows have gone around, in degrees from where they usually point, so that the wrist need not bend much with the lamp: when his beam goes up his elbow comes forward under it. */
const herElbow = oneNumber([[357, 0], [358.3, 5], [359.6, 55], [361, 70], [363.4, 72], [364.6, 55], [366, 25], [368.6, 32]], ['first', 'last']), hisElbow = oneNumber([[357, 55], [358.6, 58], [360, 38], [361.6, 45], [363, 72], [363.7, 86], [364.5, 82], [365.2, 35], [366, -8], [367.8, -28], [368.6, -30]], ['first', 'last']);
/** How much of the beam lies on her hand instead. */
const onHerHand = time => soft(time, 359.75, 360.5)*(1-soft(time, 361.95, 362.6)), switchedOn = time => soft(time, 358.75, 358.95);
export function lampsInTheLock(time) {
  const at = plus(before(hers, herLampAt(time)), [0, herRise(time), 0]), from = plus(before(his, hisLampAt(time)), [0, hisRise(time), 0]);
  // Nobody holds a lamp quite still.
  const hand = plus(gloveInTheRoom(time-.09), [.010*Math.sin(time*1.7), .008*Math.sin(time*2.3+1), .010*Math.sin(time*1.3+2)]);
  return [{ at, aim:unit(plus(herLampTo(time), at, -1)), power:.20, inDust:.5 }, { at:from, aim:unit(plus(mixed(hisLampTo(time), hand, onHerHand(time)), from, -1)), power:.13*switchedOn(time), inDust:1.55*switchedOn(time) }];
}

/**
 * Where they look. Her helmet stays open to us, and the eyes do the rest: the floor, the dust that rises, the flake on her hand, then after it; up along the plates while Mara speaks; down at her
 * boots; to him; and into the floor that opens.
 */
const herGaze = smoothly([[357.4, .42, .05, -.62], [358.7, .40, .20, -.66], [359.4, .34, .80, -.74], [360.4, .22, 1.24, -.52], [361.5, .22, 1.26, -.52], [362.3, .28, 1.62, -.70], [363.3, .42, 1.95, -.72], [364.3, .72, 1.78, -.70], [365.1, .60, 1.40, -.76], [365.6, .22, .10, -.50], [366.3, .34, .40, -.62], [366.9, .86, 1.45, -.52], [367.5, .60, 1.0, -.70], [368, .34, .15, -.55], [368.6, .33, .05, -.52]], ['first', 'last']);
const hisGaze = smoothly([[357.4, .10, 0, .05], [358.8, .05, .30, -.10], [359.8, -.15, 1.10, -.35], [361.8, -.20, 1.25, -.35], [362.9, -.12, 1.60, -.42], [364.1, -.55, 1.95, -.55], [365.2, -.60, 1.60, -.40], [365.9, .20, .35, -.10], [366.8, -.30, 1.40, -.30], [367.5, -.10, .80, -.20], [368.2, 0, .05, 0]], ['first', 'last']);
/**
 * How the trunk bows, turns and tips, in degrees, and the hips go to the right and ahead: they catch themselves when they land, lean after what they look at, and tip a little when nothing holds them.
 */
const herTrunk = smoothly([[357.2, 7, -4, 2, 0, 0], [358.2, 5, -2, 1, 0, 0], [358.6, 17, 3, -2, .01, -.05], [359.3, 6, 2, 0, 0, 0], [360.4, 5, 6, 2, .01, 0], [361.5, 6, 5, 2, .01, 0], [362.6, 1, 1, 0, -.01, .01], [363.8, 0, -3, -1, -.015, .01], [365.0, 4, 0, 1, 0, 0], [365.7, 11, 5, 4, .015, -.02], [366.6, 5, 9, 5, .02, 0], [367.6, 8, 4, 1, .01, -.01], [368.6, 14, 2, -3, 0, -.02]], ['first', 'last']);
const hisTrunk = smoothly([[357.2, 6, 5, -3, 0, 0], [358.5, 5, 4, -2, 0, 0], [359, 19, 9, 2, .015, -.06], [359.9, 7, 6, 1, .01, 0], [361.5, 5, 3, 0, 0, 0], [363.4, 1, 6, 2, .015, 0], [364.8, 2, 9, 3, .02, .01], [365.8, 7, 14, 6, .03, .02], [366.6, 9, 10, 3, .02, -.02], [367.6, 11, 6, 1, .01, -.02], [368.6, 16, 5, 0, .01, -.03]], ['first', 'last']);
/** What boots do that stand on nothing: the toes hang, and one is a little higher than the other. */
const hanging = (rise, time, seed) => { const free = Math.min(1, rise/.05), beats = .012*breath(time, seed); return [[.035, .42], [.075, .62]].map(([high, heel], i) => ({ high:free*(high+(i ? beats : -beats)), heel:free*heel })); };

function sophia(time, lamp) {
  const calm = breath(time, .4), rise = herRise(time), [right, up, far, ...ways] = herGlove(time), [bow, twist, tip, aside, ahead] = herTrunk(time), boots = hanging(rise, time, .7);
  const pose = posed({
    at:hers.at, yaw:hers.yaw, size:hers.size, broad:hers.broad, hips:[aside, herKnees(time)+.004*calm, ahead], sway:.012*calm, bow:(bow+.8*calm)*degrees, twist:twist*degrees, tip:tip*degrees, gaze:{ place:plus(herGaze(time+headLeads), [0, -rise, 0]), within:[-13, 9] },
    feet:[{ at:[-.11, -.02], turn:-.10, ...boots[0] }, { at:[.12, .05], turn:.12, ...boots[1] }],
    hands:[{ lamp:{ ...lamp, at:plus(lamp.at, [0, -rise, 0]) }, pole:[-1, -.6, -.35], around:herElbow(time)*degrees }, { at:[right, up+.004*calm, far], ahead:unit(ways.slice(0, 3)), back:unit(ways.slice(3, 6)), pole:[1, -.9, -.35] }],
  });
  return { ...lowered(pose, -rise), fingers:[undefined, living(mixedForms(forms.loose, forms.open, ways[6]), time, 1.7, .8)] };
}
/** The stem of the wall that he holds on to with the right hand, from when on, and how high. */
const stem = { n:2, high:1.30, from:358.75 };
function malik(time, lamp) {
  const calm = breath(time, 2.1), rise = hisRise(time), [bow, twist, tip, aside, ahead] = hisTrunk(time), boots = hanging(rise, time, 2.6), holds = soft(time, stem.from-.7, stem.from);
  const place = asHeHas(his, plus(around(lock.wide, stemAt(stem.n), stem.high), [0, -rise, 0])), grip = aroundBar(1, 1, place, [0, 1, 0], [.17, 1.35, 0], [.62, -.50, -.60]), free = { at:[.44, 1.12, .10], ahead:unit([.55, -.30, .75]), back:unit([.35, .90, .20]) };
  const pose = posed({
    at:his.at, yaw:his.yaw, size:his.size, broad:his.broad, hips:[aside, hisKnees(time)+.004*calm, ahead], sway:-.012*calm, bow:(bow+.8*calm)*degrees, twist:twist*degrees, tip:tip*degrees, gaze:{ place:plus(hisGaze(time+headLeads), [0, -rise, 0]), within:[-30, 12] },
    feet:[{ at:[-.13, .04], turn:-.14, ...boots[1] }, { at:[.12, -.03], turn:.10, ...boots[0] }],
    hands:[{ lamp:{ ...lamp, at:plus(lamp.at, [0, -rise, 0]) }, pole:[-1, -.6, -.35], around:hisElbow(time)*degrees }, { at:mixed(free.at, grip.at, holds), ahead:unit(mixed(free.ahead, grip.ahead, holds)), back:unit(mixed(free.back, grip.back, holds)), pole:[.62, -.50, -.60] }],
  });
  return { ...lowered(pose, -rise), fingers:[undefined, living(mixedForms(forms.open, forms.bar, soft(time, stem.from-.32, stem.from+.08)), time, 3.1, .3)] };
}
const wears = [{ sleeves:'hers-dust', left:'lamp', right:'flat' }, { sleeves:'his-dust', left:'lamp', right:'rest' }];
/** The two at a second of the film as { pose, wears }, hers first, with their LAMPS. */
export const peopleInTheLock = (time, lamps) => [sophia, malik].map((pose, i) => ({ pose:pose(time, lamps[i]), wears:wears[i] }));
