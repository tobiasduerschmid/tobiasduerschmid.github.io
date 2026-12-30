import { answered, at, closes, hisTurn, inLight, inLock, named, overHer, page, placed, sees, sideTurns, stroke, struck, toTheWalls, touches } from './archive-face-moments.mjs';
import { inHerMood } from './archive-face-moods.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { trail } from '../delivery.mjs';
import { betweenTheShelves, takeOf } from './first-word-acting.mjs';
import { ends, said, shot } from './first-word-times.mjs';
import { gas, scenes, begins, when } from './glass-scenes.mjs';
import { planTurns, trailing } from '../head-turn.mjs';
import { headGain } from '../opening-acting.mjs';
import { track } from '../other-astronomers/glass-track.mjs';
import { withinReach } from '../within-reach.mjs';

// What the faces of Sophia and Malik do behind their visors, wherever one sees them from near: at the door that has no handle, in the lock when the dust rises, and in the hall when the light comes. All times are seconds of the clip.
//
// Whatever somebody says moves the mouth as the recording has it, and brings along the breath before it, the beats of the head and the quick leaps of the eyes. All of that is in the take, see first-word-acting.mjs. Here is only what is added to it: where
// they look, and what goes over a face that is silent. What lights them is in archive-face-light.mjs.

/** Rows whose times count from a second. */
const from = (second, rows) => rows.map(([at, ...row]) => [second+at, ...row]);
/** Rows in the order of their times. Where the clip leaves no room between two of them, the later one is left out. */
const inOrder = rows => rows.sort((a, b) => a[0]-b[0]).reduce((kept, row) => kept.length && row[0]-kept.at(-1)[0] < .09 ? kept : [...kept, row], []);
/** Where somebody looks, as rows of [second, gazeX, gazeY, turn, nod, incline, pace]: to the right and down in our picture, and how slowly the head follows, 1 for usual. */
const looking = rows => planTurns(inOrder(rows).map(([at, gazeX, gazeY, turn, nod, incline, pace]) => ({ at, pace, aim:{ gazeX, gazeY, turn, nod, incline } })));
/** The lids follow the eyes over the next few pictures. */
const followed = (down, time) => .22*down(time)+.50*down(time-.037)+.28*down(time-.083);
/**
 * Something OF a time, read from samples that lie on a fixed grid of times. Whoever needs many earlier moments for every picture gets nearly all of them from pictures before, and the answer is the same however one gets there.
 */
function onGrid(of, aSecond = 24, most = 96) {
  const kept = new Map();
  function sample(n) {
    if (!kept.has(n)) {
      if (kept.size >= most) kept.delete(kept.keys().next().value);
      kept.set(n, of(n/aSecond));
    }
    return kept.get(n);
  }
  return (time, key) => { const n = Math.floor(time*aSecond), share = time*aSecond-n; return sample(n)[key]*(1-share)+sample(n+1)[key]*share; };
}
/**
 * How somebody acts, as a function of the second: their TAKE, aimed where LOOKS wants it. The take has a plan of its own for eyes and head, and words and feelings add their small movements to that. So only the difference between both plans is added, and all
 * small movements stay. Their hair comes after the head a little later.
 */
function acting(take, looks) {
  const own = t => take.plan(t-take.begins), off = (axis, t) => looks(t)[axis]-(own(t)[axis] ?? 0);
  function at(t) {
    const pose = take.pose(t), late = (axis, now) => now*off(axis, t)+(1-now)*off(axis, t-trail);
    return withinReach({
      ...pose, gazeX:pose.gazeX+off('gazeX', t), gazeY:pose.gazeY+off('gazeY', t), follow:pose.follow+.91*followed(s => off('gazeY', s), t),
      turn:pose.turn+headGain.turn*late('turn', .58), nod:pose.nod+headGain.nod*late('nod', .68), incline:pose.incline+off('incline', t),
    }, take.who);
  }
  const before = onGrid(at);
  return time => { const now = at(time); return { ...now, clock:time, hairLag:['turn', 'nod'].map(axis => trailing(t => t === time ? now[axis] : before(t, axis), time)) }; };
}
/** How far somebody is about to speak or speaking, 0 to 1. The mouth belongs to the voice from a moment before the first sound until a moment after the last. */
const speaks = ({ lines }, time) => lines.reduce((most, { begins:from, ends:to }) => Math.max(most, soft(time, from-.42, from-.10)*(1-soft(time, to+.05, to+.55))), 0);
/**
 * How far the mouth goes in each line. Somebody who is beside herself with joy opens it farther than somebody who whispers, and the farther away we are the more of it one has to see. Lips that meet still meet.
 */
const loud = [['Captain, we’ve found them!', 1.42], ['There’s a door here', 1.22], ['Look, the dust', 1.18], ['Malik, turn off', 1.15], ['They wanted somebody to see', 1.22], ['It goes down for', 1.45], ['There aren’t any stairs', 1.18], ['They swam in here', 1.30], ['Hold still.', 1.25], ['It’s the light through', 1.20], ['Look, now it’s on you!', 1.40], ['Sophia, it’s all of them!', 1.35]];
let louder;
function voiced(pose, take, time) {
  louder ??= loud.map(([words, much]) => [said(words)-.3, much]);
  const more = 1+((louder.findLast(([begins_]) => time >= begins_)?.[1] ?? 1)-1)*speaks(take, time);
  return { ...pose, jaw:pose.jaw*more, mandible:pose.mandible*more, depress:(pose.depress ?? 0)*(1+.5*(more-1)), raise:(pose.raise ?? 0)*(1+.4*(more-1)) };
}
/** What a silent face shows, laid over a POSE wherever nothing is said. */
function silently(pose, alone, { lips = 0, ...face }) {
  const shown = { ...pose, jaw:pose.jaw+.80*lips*alone, mandible:pose.mandible+.55*lips*alone };
  for (const key in face) shown[key] = (pose[key] ?? 0)+(face[key]-(pose[key] ?? 0))*alone;
  return shown;
}

// --- At the glass and at the door --------------------------------------------------------------------------------------------------------
/** She sees through the glass what is under them, and tells her father. Then her eyes go along the frame of the door while she speaks, first to one side and then to the other. She listens, tilts her lamp, and follows its beam down to the mark. */
function atTheDoor() {
  const take = takeOf('Sophia in the archive'), speaks_ = said('There’s a door'), looks = looking([
    [said('Captain, we’ve found')-3, .30, .50, .05, .08, 0], [said('Captain, we’ve found')-.5, .12, .62, .02, .10, .01], [said('found them!')+.10, .46, .30, .08, .04, .02], [said('Each plate holds')-.15, .20, .66, .03, .11, 0], [said('more data')-.1, .52, .56, .08, .08, .01],
    [said('all the monoliths')-.15, .04, -.12, -.01, -.03, .03], [ends('monoliths together')+.1, .24, .46, .04, .07, .01],
    [speaks_-1, .30, .62, .05, .09, 0], [said('door here')-.15, .66, .40, .10, .05, .01], [said('but it has')-.35, .12, .74, 0, .12, 0], [said('no handle')-.05, -.32, .52, -.08, .08, -.02],
    [ends('no handle')+.15, .12, .16, .01, .01, .03], [said('Tilt your lamp')+.35, .68, .28, .12, .05, .01], [said('until the light')+.2, .24, .72, .03, .11, 0], [said('meets the mark')+.1, .06, .84, 0, .14, .01], [said('meets the mark')+1.8, .22, .74, .02, .12, .03],
  ]);
  const acts = acting(take, looks);
  return time => voiced(acts(time), take, time);
}

// --- In the lock ------------------------------------------------------------------------------------------------------------------------
/** The dust begins to rise, and her eyes go up with it. She finds her own glove in it, and understands. Then she follows one flake for a while, and at last she looks down through the clear floor. */
function inTheLock() {
  const take = takeOf('Sophia in the archive'), looksAt = said('Look, the dust'), knows = said('gas in here'), { to } = shot('17d-the-lock'), looks = looking([
    [gas-1, .22, .66, .04, .10, 0], [gas+.35, .40, .52, .07, .08, .01], [looksAt-.12, .30, .16, .05, .03, .02], [said('dust is floating')-.05, .16, -.22, .01, -.03, .02], [said('floating!')+.25, .42, .46, .07, .07, 0],
    [knows-.28, .10, -.12, -.01, -.02, .03], [ends('gas in here')+.35, .46, -.26, .07, -.04, .03], [ends('gas in here')+1.6, .30, .06, .04, .01, .01], [ends('gas in here')+2.7, .50, .34, .08, .05, .01], [to-1.0, .20, .84, .02, .13, 0],
  ]);
  const acts = acting(take, looks);
  return time => voiced(acts(time), take, time);
}

// --- In the hall ---------------------------------------------------------------------------------------------------------------------------
/**
 * She follows her beam down, and it finds nothing. Without lamps she waits, until there is one thin line beside her, and another. The light makes her blink, and then her eyes go to where it comes from and up along the wall, as far as it goes. At last they
 * go to him, and her head follows slowly. In the moonlight both look down. When she speaks her eyes run along the walls and into the deep. At the shelf she looks for the stairs. Then she looks through her plate and waits, and when the letters fall on her
 * she reads, and looks past the plate at him.
 */
const hallLooks = () => looking([
  ...from(at.dark, [[.25, .24, .72, .03, .12, 0]]), [said('Malik, turn off')-.22, -.58, .10, -.26, .01, .03], [said('your lamp for')+.1, -.30, .46, -.14, .07, .02], [ends('for a moment')-.25, -.52, .04, -.24, .0, .03], ...from(at.lampsDown, [[-.3, .08, .80, 0, .13, 0, 1.4], [1.3, .30, .08, .04, .01, .01, 1.8]]), ...from(at.glimmer, [[.5, -.30, .06, -.06, 0, -.02], [1.6, .50, -.12, .07, -.03, .02], [2.7, .12, -.34, .01, -.06, .02]]),
  ...from(stroke, [[-1.05, .42, -.12, .06, -.03, .02], [-.35, .26, -.24, .03, -.04, .01], [.20, .50, -.08, .07, -.02, .02]]), ...from(at.full, [[.27, .34, .38, .04, .06, .01], [.76, .70, .10, .15, .00, .02, 1.3], [1.30, .26, -.30, .04, -.07, .02], [1.80, .64, -.50, .14, -.10, .03, 1.4], [2.30, .14, -.66, .02, -.14, .03, 1.4]]),
  ...from(at.smiles, [[.12, .50, -.30, .10, -.06, .03, 1.5], [.90, .74, .00, .16, .00, .02, 1.3], [1.55, .34, .16, .06, .03, .01], [2.10, .58, -.24, .12, -.05, .03, 1.3]]), ...from(at.flies, [[.02, -.66, .14, -.36, .02, .04, 1.4]]), ...from(sideTurns, [[.10, .48, -.06, .08, .00, .03, 2.0], [2.2, .40, .02, .06, .01, .04], [3.1, .54, -.10, .09, -.01, .03, 1.5], [5.2, .46, -.02, .07, .00, .04]]),
  [overHer-1.3, .24, -.40, .03, -.07, .02, 1.6], ...from(at.moonlit, [[-.70, .14, .62, .02, .11, .01, 2.2]]), [said('They wanted somebody to see')-.12, .54, -.02, .10, .00, .03, 1.8], [said('somebody to see')+.35, .40, -.14, .07, -.02, .03], [said('see this')-.05, .58, -.02, .10, .00, .05], [ends('see this')+.25, .16, .62, .02, .12, .01, 2.2],
  ...from(at.parts, [[.05, .46, -.08, .08, -.01, .03, 1.6]]), ...from(at.again, [ [.28, .24, -.40, .04, -.07, .02, 1.4]]),
  ...from(at.speaks, [[-.4, .44, -.10, .07, -.03, .02], [-.02, .20, .26, .03, .04, .01]]), [said('goes down for')+.10, .26, .76, .04, .12, 0], [said('for kilometres')+.60, .10, .34, .01, .05, .01], [said('and every wall')-.10, .58, -.06, .09, -.02, .02], [said('every wall')+.35, .30, -.30, .05, -.05, .02], [said('full of plates')-.10, -.10, -.22, -.02, -.04, .03],
  // She has said it and looks down into the deep. Then she hears her father. Her eyes come up from there and look at nothing: she listens. When he says her name she shuts them for a moment, and then she looks down again, and is ready.
  [ends('full of plates')+.12, .30, .86, .05, .17, .01, 1.5], [answered+.26, .16, .20, .02, .05, .04, 1.6], [answered+1.10, .08, .06, .00, .02, .05, 1.6], [answered+2.12, .22, .98, .04, .25, .03, 1.7],
  // They swim towards us. She looks up the well and around, and wonders, and then she knows it and tells him. At her shelf her eyes go to the plate.
  ...from(at.swims, [[.4, .30, .16, .05, .03, .01]]), [said('There aren’t any stairs')-.55, .36, -.54, .06, -.09, .03, 1.5], [said('any stairs')-.10, -.30, -.30, -.07, -.05, .02, 1.3], [ends('any stairs')+.12, .06, .12, .00, .03, .04], [said('They swam in here')-.30, .60, .00, .12, .00, .04, 1.5], [said('just like us')-.10, .66, -.05, .13, -.01, .07],
  ...from(at.glove, [[-.10, .34, .62, .06, .11, .02, 1.6]]), ...from(at.drawn, [[.6, .20, .30, .04, .06, .02, 1.5]]),
  // In the light of the star she looks up through her plate, and her eyes go over what is cut into it. He asks her to keep still: only her eyes go to him, as far as they get, and then down to her own cheek. The glass, her palm, the glass, her palm: now she knows. She looks at him, down to where the light lies on his
  // chest, and into his face, and laughs. Then she turns to the shelves on our left and up along them, her eyes go to those on our right, and at last up along the rays.
  ...from(page, [[-.55, .20, .04, .04, .01, .02], [.06, -.04, -.40, .00, -.06, .02], [.50, .16, -.50, .03, -.07, .02], [.86, -.14, -.36, -.02, -.05, .02], [1.24, .10, -.44, .02, -.06, .02], [1.88, .98, .02, .05, -.04, .03], [2.72, .30, -.30, .03, -.05, .03], [3.42, -.55, .40, -.02, -.04, .05]]),
  [inLight.shifts-.16, .06, -.42, .01, -.06, .02], [inLight.inHerPalm-.22, .06, .88, .01, .13, .03], [inLight.inHerPalm+.50, .12, -.16, .02, .01, .02], [inLight.inHerPalm+.82, .04, .84, .01, .12, .03], [inLight.moves-.12, .84, .06, .12, .02, .04], [inLight.letsGo-.02, .86, .48, .14, .05, .04],
  [inLight.onHim-.14, .98, -.02, .16, .00, .05], [toTheWalls-.14, -.80, -.08, -.16, -.01, .02], ...from(toTheWalls, [[.05, .92, -.12, .15, -.02, .02], [.46, .62, -.54, .10, -.08, .02], [.86, .95, -.32, .14, -.04, .03], [1.24, -.96, -.14, -.12, -.02, .02], [1.62, -.90, -.52, -.12, -.07, .03]]),
  [inLight.looksUp-.10, .12, -.94, .02, -.16, .03, 1.6], [inLight.looksUp+.72, .36, -.84, .06, -.15, .04, 1.7],
  // Near, both. She sees nothing but him.
  ...from(at.faces, [[-.02, .92, -.10, .15, -.02, .04], [1.15, 1.0, -.05, .17, -.01, .05]]),
  ...from(at.goes, [[1.2, .20, -.36, .03, -.06, .02, 1.6]]), 
  // She holds the last plate up and looks through it once more, and follows it down. Then past her glove, down through the clear floor, and there her eyes stay, until she hears her name.
  // When the two are beside the case, they have already come to rest: the look begins before the cut, behind visors that only mirror.
  [at.home-1, .10, -.12, .01, -.02, .02], ...from(at.there, [[.95, .14, .44, .02, .08, .02, 1.4], [1.7, .18, .74, .03, .13, .02]]), [placed+.60, -.14, .80, -.03, .14, .01, 1.5], [touches+.38, -.30, .70, -.07, .12, .00, 1.7], [named+.20, -.10, .46, -.02, .07, .02, 1.5], [closes+.12, -.18, .80, -.03, .14, .01, 1.4],
  ...from(at.looksUp, [[-.14, .18, -.08, .03, -.01, .02], [.24, .30, -.42, .05, -.08, .02, 1.4]]),
]);
/**
 * What goes over her face in the hall while she is silent. First the lids close against the light, then the eyes open wide. Her breath stops, her lips part. The smile comes late and slowly, and grows until she shares it with him. In the hush nothing is left
 * of it but calm. With the letters it begins once more: wonder, then it moves her, and then she could laugh. In columns: dazzled, awe, lips, smile, moved.
 */
const hallFeels = () => track(inOrder([
  ...from(at.dark, [[-.4, 0, .30, .04, .50, .2], [1.4, 0, .25, .08, .06, .1]]), ...from(at.lampsDown, [[0, 0, .28, .10, 0, .15]]), ...from(at.glimmer, [[.1, 0, .34, .10, 0, .2], [1.6, 0, .74, .32, 0, .4]]),
  ...from(stroke, [[-1.6, 0, .62, .24, 0, .4], [.10, 0, .60, .18, 0, .3], [.50, .06, .82, .24, 0, .35]]), ...from(at.full, [[.09, 1, .12, .06, 0, .3], [.21, 1, .10, .06, 0, .3], [.38, .25, .45, .15, 0, .35], [.66, 0, .92, .46, 0, .4], [1.10, 0, 1, .74, 0, .45], [2.05, 0, .97, .80, .04, .55]]),
  ...from(at.smiles, [[-.15, 0, .92, .62, .12, .6], [.80, 0, .86, .50, .66, .75], [1.9, 0, .80, .46, .98, .9]]), ...from(at.flies, [[.45, 0, .74, .42, 1.16, .95], [2.4, 0, .60, .30, 1.10, .9]]), ...from(at.together, [[.6, 0, .50, .22, 1.05, 1]]),
  ...from(at.moonlit, [[0, 0, .46, .16, .66, 1]]), ...from(at.again, [[-3.6, 0, .40, .12, .38, 1], [-.6, 0, .38, .12, .42, .9], [.20, .55, .50, .20, .40, .9], [.85, 0, 1, .50, .55, .9], [4, 0, .92, .40, .85, .8]]),
  ...from(at.speaks, [[-1, 0, .92, .34, .80, .7]]), [ends('full of plates')+.45, 0, .84, .28, .70, .7], [answered+.10, 0, .76, .22, .56, .9], [answered+.62, 0, .56, .12, .84, 1.25], [answered+1.35, 0, .46, .06, 1.22, 1.35], [answered+2.15, 0, .50, .08, .96, 1.2], [at.leaves+.3, 0, .74, .20, .62, .8], [said('There aren’t any stairs')-.4, 0, .45, .10, .30, .3], [ends('any stairs')+.15, 0, .60, .16, .20, .4], [said('They swam in here')+.1, 0, .72, .20, .80, .5], [said('just like us')+.25, 0, .50, .30, 1.35, .7], [ends('just like us')+.7, 0, .44, .18, 1.05, .7],
  ...from(page, [[-.5, 0, .50, .16, .34, .4], [.10, .35, .56, .18, .30, .4], [.55, 0, .82, .28, .28, .45], [1.70, 0, .80, .24, .26, .45], [1.98, 0, .74, .08, .14, .4], [2.75, 0, .70, .14, .40, .45], [3.62, 0, .62, .24, 1.0, .6], [4.30, 0, .72, .30, .62, .6]]),
  [inLight.inHerPalm+.10, 0, 1, .46, .56, .9], [inLight.inHerPalm+1.0, 0, .82, .26, 1.0, .9], [inLight.letsGo, 0, .60, .28, 1.24, .8], [inLight.onHim+.16, 0, .46, .62, 1.72, .7], [inLight.sees+.05, 0, .50, .46, 1.50, .7], [toTheWalls+.25, .12, .94, .54, .62, .9], [toTheWalls+1.35, 0, 1, .64, .62, .9], [inLight.looksUp+.25, 0, 1, .52, .84, 1], [inLight.looksUp+1.1, 0, .92, .40, .96, 1.1],
  ...from(at.faces, [[-.1, 0, .74, .26, .42, 1.2], [1.3, 0, .60, .18, .78, 1.35], [2.4, 0, .56, .14, 1.0, 1.3]]), ...from(at.goes, [[1.5, 0, .40, .12, .60, .6]]), ...from(at.there, [[-.6, 0, .30, .10, .45, .5], [.7, 0, .44, .16, .66, .7]]), [placed+.2, 0, .26, .08, .50, .7], [touches+.1, 0, .34, .10, .20, 1.05], [touches+.9, 0, .44, .16, .10, 1.2], [named+.40, 0, .34, .08, .60, 1.2], [closes+.35, 0, .30, .08, .26, 1.2], ...from(at.looksUp, [[.5, 0, .52, .18, .40, 1], [1.3, 0, .46, .12, .85, .9]]),
]));
/**
 * She does not blink while she waits in the dark, nor while she sees it for the first time, and he does not while the second gold comes to him: [from, to]. And where the lids do fall, with how many times the usual length: just before her smile comes, as
 * somebody does who cannot believe it, once more in it, and when he looks for her. Beside the case she does not blink while she looks down for the last time. Then she shuts her eyes for a moment, and it is done.
 */
const stares = { hana:[[at.swims+1.7, at.swims+3.0], [sideTurns-.70, sideTurns+.60], [at.herFace-.5, at.full], [at.full+.42, at.smiles-.62], [at.smiles+.1, at.smiles+1.5], [answered+.1, answered+1.6], [page+1.75, page+4.55], [inLight.inHerPalm-.1, inLight.inHerPalm+1.2], [at.faces-.1, at.faces+1.45], [touches+.3, named+.30]], pilot:[[at.parts+.2, at.again+1.6], [inLight.sees-.1, inLight.sees+1.8]] };
const lidsFall = { hana:[[at.smiles-.36, 1.5], [at.smiles+1.72, 1.1], [answered+1.88, 1.8], [at.faces+1.70, 1.7], [named+.44, 1.7]], pilot:[[at.again+1.72, 1.3], [inLight.onHim+.05, 1.5]] };
/** How far the lids of somebody are shut at a second, if by themselves they would be so far SHUT. */
function lids(who, time, shut) {
  const held = stares[who].reduce((most, [from_, to]) => Math.max(most, soft(time, from_, from_+.12)*(1-soft(time, to-.12, to))), 0);
  return lidsFall[who].reduce((most, [second, slow]) => Math.max(most, soft(time, second-.09*slow, second)*(1-soft(time, second+.03*slow, second+.22*slow))), shut*(1-held));
}
/** A laugh of which one hears nothing: some quick beats that get weaker. How far in a beat somebody is, 0 to 1. */
const laughAt = (time, begins_, lasts) => { const t = time-begins_; return t > 0 && t < lasts ? Math.sin(Math.PI*Math.min(1, t/.16)/2)*(1-t/lasts)*(.55+.45*Math.sin(2*Math.PI*4.4*t-Math.PI/2)) : 0; };
/** What a BEAT of it does: the jaw falls, the head goes back a little, the lower lids come up. */
const laughing = (pose, beat) => ({ ...pose, jaw:pose.jaw+.34*beat, mandible:(pose.mandible ?? 0)+.22*beat, nod:pose.nod-.030*beat, squint:pose.squint+.18*beat });
function inTheHall() {
  const take = takeOf('Sophia in the archive'), acts = acting(take, hallLooks()), feels = hallFeels();
  return function(time) {
    const pose = voiced(acts(time), take, time), [dazzled, awe, lips, smile, moved] = feels(time), voice = speaks(take, time), alone = 1-voice;
    // One corner of her mouth knows it before the other one.
    const leads = Math.max(0, smile-feels(time-.55)[3]);
    const shown = silently(pose, alone, { lips, smile:-.34+.64*smile, asymmetry:.03*smile+.55*leads, press:pose.press*(1-Math.min(1, 2*lips)), squint:.25*pose.squint+.50*dazzled+.10*smile+.08*moved, brow:.25*pose.brow+.42*awe-.14*dazzled, inner:.15*pose.inner+.20*awe+.14*moved, arch:pose.arch+.12*awe });
    // Awe holds her eyes open while she speaks, too. Against the sudden light she has to blink.
    return { ...laughing(shown, laughAt(time, ends('now it’s on you!')+.02, .80)), awake:Math.min(1, Math.max(.72*awe*(1-dazzled), (pose.awake ?? 0)*voice)), blink:Math.max(lids('hana', time, pose.blink ?? 0), dazzled) };
  };
}
// --- Malik ----------------------------------------------------------------------------------------------------------------------------------
// He says nothing, and he is with her all the time. At the door he watches her ray. In the lock he looks at her, not at the dust, and smiles. In the dark he is tense. The first gold is hers, and the second is his: they have let go of each other, she looks
// elsewhere, and it finds him alone. He does not even blink. Then he breathes out and looks for her. Beside the case he is calm and happy.
const watches = looking([
  [said('Captain, we’ve found')-3, .20, .60, .04, .10, 0], [said('found them!')+.35, .50, .36, .08, .05, .02], [said('all the monoliths')+.2, .16, .62, .03, .10, .01],
  [said('There’s a door')-2, .30, .40, .05, .07, 0], [said('no handle')+.2, .10, .62, .01, .10, .02], [said('Tilt your lamp')+.7, .52, .40, .09, .06, .01], [said('meets the mark')+.2, .26, .74, .04, .12, 0],
  // In the quiet after what Mara says they look at each other. He nods, and she nods back.
  [inLock.from-.02, .10, .66, .02, .11, 0], [gas+.6, .36, .22, .06, .03, .02], [sees+.5, .62, .10, .11, .02, .03], [ends('gas in here')+.9, .46, -.20, .08, -.03, .01], [ends('gas in here')+2.0, .64, .12, .11, .03, .03], [ends('ever rusts')+.55, .62, .06, .12, .01, .02], [inLock.to-.6, .15, .84, .02, .13, 0],
  ...from(at.dark, [[.7, .30, .78, .05, .13, 0]]), ...from(at.lampsDown, [[.5, .12, .82, .02, .13, 0, 1.4], [2.0, .40, .10, .06, .01, .01, 1.8]]), ...from(at.glimmer, [[1.1, .54, -.06, .08, -.02, .02], [2.4, -.10, -.20, -.01, -.04, .01]]),
  ...from(stroke, [[-1.2, .34, .10, .05, .01, 0], [.25, .40, .10, .05, .01, .01]]), ...from(at.full, [[.30, .30, .20, .04, .03, .01], [1.2, .34, -.40, .06, -.07, .02], [2.9, .10, -.28, .02, -.05, .02]]), ...from(at.flies, [[.9, .58, .06, .10, .01, .03, 1.8]]),
  // He comes down from the window to her. When he has gone over her he looks back at her, and while she says it, too, and a while longer.
  ...from(at.moonlit, [[.2, -.30, .34, -.10, .06, .01, 1.6]]), [hisTurn+.75, .62, .10, .11, .02, .03, 1.6], [said('somebody to see')+.2, .70, .06, .13, .01, .05, 1.6], [ends('see this')+.40, .34, .52, .05, .10, .03, 1.9],
  // Alone, he looks past us into the dark. There the wall begins to burn, and his eyes go up along it, slowly, and find no end. Then to her.
  ...from(at.parts, [[.30, -.34, .16, -.14, .03, .01, 1.9]]), ...from(at.again, [[.16, -.44, .22, -.17, .03, .00, 1.7], [.74, -.46, .12, -.18, .02, .00, 1.5], [1.12, -.30, .00, -.13, .00, .01, 1.5], [1.46, -.40, -.26, -.16, -.05, .01, 1.6], [1.78, .60, .16, .12, .03, .04, 1.7], [3.6, .52, -.06, .10, -.01, .03, 1.5]]),
  // He swims beside her and looks up the well, too, and then at her, and laughs. Over her shoulder he looks at the plate, at her when she knows, and up into the hall.
  ...from(at.swims, [[.3, .40, .10, .07, .02, .02]]), [said('any stairs')+.25, .34, -.46, .06, -.07, .02, 1.5], [said('They swam in here')+.35, .62, .04, .12, .01, .04, 1.5], [said('just like us')+.30, .68, .00, .13, .00, .06], ...from(at.drawn, [[-.2, .36, .44, .06, .08, .02]]),
  // He comes from behind and sees at once what she cannot see: her cheek, her eyes, her cheek. Then her palm, and the glass over it. She moves the light to him, he looks down at his chest, it is in his eyes, and he has to blink and laugh. And past her he sees what is outside, and up along it, looks whether she sees it, too, and
  // then both look up along the rays.
  ...from(page, [[-.55, -.10, .10, -.04, .02, .02]]), ...from(struck, [[.02, .74, .04, .12, .01, .02]]), ...from(page, [[.72, .95, .95, .16, .20, .05], [1.42, .98, 1.10, .17, .24, .05], [2.10, .90, 1.00, .16, .22, .07], [3.05, 1.0, 1.14, .17, .25, .06], [3.70, .95, 1.04, .17, .23, .05]]),
  [inLight.inHerPalm-.08, .90, 1.55, .15, .32, .03], [inLight.inHerPalm+.95, .82, 1.40, .14, .30, .03], [inLight.moves+.20, .30, -.06, .05, -.01, .02], [inLight.letsGo+.04, -.12, .94, -.02, .15, .02], [inLight.onHim+.26, .82, .00, .13, -.02, .05],
  [inLight.sees-.14, .98, -.22, .16, -.03, .01], [inLight.turns+.45, .82, -.62, .13, -.09, .02], [inLight.turns+1.25, .72, .02, .12, .00, .04], [inLight.looksUp-.26, -.50, -.34, -.11, -.04, .01], [inLight.looksUp+.03, .08, -.94, .01, -.16, .03, 1.6],
  ...from(at.faces, [[-.02, .92, .44, .15, .09, .05], [1.45, 1.0, .38, .17, .08, .06]]),

  // Beside the case he has eyes for her, not for what they take home.
  [at.home-1, .36, .46, .06, .08, .02], ...from(at.there, [[.7, .58, .12, .11, .02, .04, 1.5]]), [placed+.10, .46, .56, .08, .10, .03], [touches-.20, .60, .22, .12, .04, .05, 1.5], [named+.5, .56, .10, .11, .02, .04], ...from(at.looksUp, [[.42, .30, -.40, .05, -.07, .02, 1.5]]),
]);
// In columns: awe, tension, smile, and how much it moves him. He smiles because she does, a moment after her.
const his = track(inOrder([
  [said('Captain, we’ve found')-3, .15, .10, .10], [said('found them!')+.7, .45, .05, .55], [ends('monoliths together')+1, .20, .05, .30], [said('no handle')+.4, .20, .20, .08], [said('meets the mark')+.6, .45, .10, .30],
  [inLock.from-.2, .30, .10, .16], [gas+.8, .45, .10, .10], [sees+.9, .30, 0, .90], [ends('gas in here')+2, .24, 0, .92], [ends('ever rusts')+.8, .20, 0, .70], [inLock.to-.3, .18, .25, .20],
  ...from(at.dark, [[1.6, .20, .55, 0]]), ...from(at.lampsDown, [[.6, .16, .75, 0]]), ...from(at.glimmer, [[1.8, .72, .35, 0]]), ...from(stroke, [[-.8, .50, .55, 0], [.05, .45, .60, 0]]), ...from(at.full, [[.60, 1, .10, .04], [2.2, .95, 0, .10]]), ...from(at.smiles, [[1.4, .85, 0, .30]]),
  ...from(at.flies, [[1.2, .70, 0, .70], [3, .60, 0, .95]]), ...from(at.together, [[.8, .50, 0, 1]]), ...from(at.moonlit, [[.4, .42, 0, .55, .2]]), [said('see this')+.3, .44, 0, .62, .45], [ends('see this')+.45, .40, 0, .40, .8], ...from(at.parts, [[.55, .40, 0, .14, .6]]), ...from(at.again, [[0, .44, 0, .10, .6], [.70, .95, 0, .06, .7], [1.15, 1, 0, .10, 1], [1.64, .80, 0, .34, 1], [2.30, .62, 0, 1.50, .8], [4, .85, 0, .95, .3]]),
  [said('There aren’t any stairs')-.3, .40, .08, .30], [said('They swam in here')+.6, .60, 0, .55], [said('just like us')+.45, .45, 0, 1.45], [ends('just like us')+.9, .40, 0, 1.0],
  ...from(page, [[-.2, .45, 0, .50], [.90, .72, 0, .34], [1.55, .46, 0, .95], [3.6, .40, 0, 1.16]]), [inLight.inHerPalm+.15, .88, 0, .46, .4], [inLight.inHerPalm+1.3, .95, 0, .60, .6], [inLight.letsGo, .60, 0, .74, .4], [inLight.onHim+.20, .26, 0, 1.62, .3], [inLight.sees-.20, .40, 0, 1.24, .3], [inLight.sees+.16, 1, .06, .16, .5], [inLight.turns+.7, 1, 0, .34, .7], [inLight.looksUp+.3, 1, 0, .46, .9], ...from(at.faces, [[-.1, .72, 0, .40, 1.1], [1.6, .55, 0, .95, 1.2]]), ...from(at.goes, [[2, .40, 0, .55]]), [at.there+.7, .24, 0, .72, .3], [touches+.4, .28, 0, .32, .9], [named+.7, .24, 0, .78, .8], [at.looksUp+.9, .48, 0, .62, .6],
]).map(([second, awe, tense, smile, moved = 0]) => [second, awe, tense, smile, moved]));
/** When he remembers to breathe. */
const breathesOut = at.again+1.36;
/** The TAKE is the one of that name: one until they are between the shelves, where he says nothing, and one from there on. */
function malik(name) {
  const take = takeOf(name), acts = acting(take, watches);
  return function(time) {
    const pose = voiced(acts(time), take, time), voice = speaks(take, time), [awe, tense, smile, moved] = his(time), hit = second => Math.max(0, 1-Math.abs(time-second-.14)/.17), dazzled = hit(at.full), sigh = soft(time, breathesOut-.12, breathesOut+.22)*(1-soft(time, breathesOut+.62, breathesOut+1.2));
    const shown = silently(pose, 1-voice, {
      smile:.4*pose.smile+.62*smile-.10*tense, asymmetry:.10*smile, squint:.3*pose.squint+.20*smile+.10*tense+.4*dazzled+.24*hit(at.fullAgain)+.45*hit(inLight.onHim+.08), brow:.3*pose.brow+.28*awe-.16*tense+.05*moved, inner:.2*pose.inner+.14*awe+.18*tense+.30*moved,
      press:.3*pose.press+.20*tense+.16*moved*(1-sigh)*(1-.8*awe), jaw:pose.jaw+.22*awe*(1-tense)+.24*sigh,
    });
    return { ...laughing(shown, .85*laughAt(time, inLight.onHim+.14, .50)), awake:Math.max(.92*awe, (pose.awake ?? 0)*voice), blink:Math.max(lids('pilot', time, pose.blink ?? 0), dazzled) };
  };
}
// --- Her breath on the glass ----------------------------------------------------------------------------------------------------------------
/** When somebody breathes out, and how much of it one sees. It comes quickly and goes slowly. When the light comes she forgets to breathe for three seconds. */
const breaths = { hana:[[ends('no handle')+.25, .5], [said('Tilt your lamp')+.9, .4], [said('meets the mark')+1.5, .6], [ends('gas in here')+.2, .6], [shot('17d-the-lock').to-1.5, .5], [at.dark+1.2, .5], [at.lampsDown+1.0, .7], [at.glimmer+1.2, .5], [stroke-1.7, .5], [at.smiles+.25, 1], [at.speaks-.9, .5], [answered+2.3, .7], [ends('any stairs')+.1, .3], [ends('just like us')+.3, .5], [page-1.6, .4], [page+3.3, .8], [at.called+1.4, .6]], pilot:[...Array.from({ length:30 }, (_, n) => [shot('17c-the-door').from+4.3*n+.7*Math.sin(2.1*n), .45]).filter(([second]) => second < at.parts-.8 || second > breathesOut+2), [breathesOut, .8]] };
export const fogAt = (who, time) => breaths[who].reduce((sum, [at, much]) => { const t = time-at; return sum+(t > 0 ? much*Math.min(1, t/.45)*Math.exp(-Math.max(0, t-.45)*1.05) : 0); }, 0);

// --- All of it -------------------------------------------------------------------------------------------------------------------------------
/** What she does in a part, with the face that belongs to the moment. The laugh over the sign stays as it is. */
function moody(acts) {
  const take = takeOf('Sophia in the archive');
  return time => inHerMood(acts(time), time, speaks(take, time));
}
const parts = {
  hana:[{ to:begins+scenes.lock, part:() => moody(atTheDoor()) }, { to:begins+scenes.dark, part:() => moody(inTheLock()) }, { to:Infinity, part:() => moody(inTheHall()) }],
  pilot:[{ to:betweenTheShelves(), part:() => malik('Malik in the glass') }, { to:Infinity, part:() => malik('Malik in the light') }],
};
function partAt(who, time) {
  const one = parts[who].find(({ to }) => time < to);
  return one.acts ??= one.part();
}
/**
 * How far somebody lays the whole head to the side they look at, in degrees. Malik was painted from below, looking up. When he looks at the sign on her cheek and then at her palm his eyes alone do not get down there, so his head goes along.
 */
const lays = track([[page+.35, 0], [page+1.15, 15], [inLight.shifts, 14], [inLight.inHerPalm-.05, 21], [inLight.moves-.15, 20], [inLight.letsGo+.05, 5], [inLight.sees, 0]]);
export const laidAt = (who, time) => who === 'pilot' ? lays(time)[0] : 0;
/** The pose of somebody, `hana` or `pilot`, at a second, for the face engine. */
export const poseAt = (who, time) => partAt(who, time)(time);
