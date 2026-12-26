// Use the same fixation and saccade planner as the Mars Friends cast.
// Here the target is a physical point on the bridge, or the other speaker.
import { findLast } from '../stakeholder-interview/reverse-search.mjs';
import { eyeTrack } from '../stakeholder-interview/portrait-eyes.mjs';
import { stressOf, viewerMark } from './acting.mjs';
import { lidFollow } from './eye-motion.mjs';
import { recordedBlinks } from './articulation.mjs';
import { seedOf } from './seed.mjs';
import { cast } from './crew-cast.mjs';
import { beforeStress, planBlinks } from '../face-engine/blink-plan.mjs';
import { afterWord, beforeWord, planGlances } from '../face-engine/glances.mjs';

const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
const pace = { captain:.38, engineer:.55, pilot:.68, hana:.51 };

// Beyond this the eyes look at something else than the person they talk to.
const distant = ({ look, down }) => Math.hypot(look,down) > .28;

// Plan small eye movements around the listener even in a three-quarter
// portrait. The shared planner leaves distant points alone. A blink waits
// for the `accents` and never begins in a `busy` stretch. All times count
// from the first moment of the track. `longest` is the longest rest on one
// point, in seconds.
export function watchListener(person, seed, focus, { accents = [], busy = [], longest } = {}) {
  const { gazeX:x, gazeY:y } = viewerMark(person);
  const offset = t => {
    const { look=x, down=y } = focus?.(t) ?? {};
    return { look:look-x, down:down-y };
  };
  const track = eyeTrack(t => ({ ...offset(t), lock:.30 }), {
    seed, listening:true, gaze:pace[person], accents, busy, longest,
    // Nobody stares at a distant thing either.
    explore:longest && (t => distant(offset(t)) ? 1 : 0),
  });
  return t => {
    const { look, down, blink } = track(t);
    return { look:look+x, down:down+y, blink };
  };
}

// The moments in a pause at which a blink disturbs nobody.
function restsOf(lines) {
  return lines.flatMap((line,i) => {
    const gaps = line.pauses.filter(pause => pause.to-pause.from >= .14).map(pause => pause.from+.10);
    if (i && line.start-lines[i-1].end > .24) gaps.push(lines[i-1].end+.14);
    return gaps;
  });
}

// A narrated reaction takes another beat to reach the cheeks. Keep a blink
// off the build as well as the stressed syllable.
const holdAfter = lines => lines[0].narration ? .56 : beforeStress;

// Whoever pauses before a word that matters is with the listener from the pause
// on. So the word counts from there, and again when it sounds.
const vowelAfterPause = .3; // seconds
function attended(line, words) {
  return words.flatMap(at => {
    const pause = (line.shortPauses ?? []).find(([,to]) => at >= to-.01 && at < to+vowelAfterPause);
    return pause ? [at-(pause[1]-pause[0]),at] : [at];
  });
}

// Whoever has just turned to the viewer keeps the eyes open for the first words, or
// the look would not be met. A blink may still cover the leap there.
const meeting = { from:.1, to:2.1 }; // seconds after the eyes set off
function meetings(lines) {
  const facing = lines.flatMap(line => line.facing);
  return facing.filter(([from],i) => !i || from > facing[i-1][1]+.01)
    .map(([from]) => [from+meeting.from,from+meeting.to]);
}

// The blinks of a speaker, planned over the whole take to avoid double closures
// at a cut. The solver only hears the recording, so its blinks are proposals. `appears`
// is when the face comes into the picture.
const wholeOf = lines => [lines[0].start,lines.at(-1).end];

function blinksOf(lines, stresses, seed, { written, glances, appears, seen = wholeOf(lines), turning }) {
  const firstWords = lines.flatMap(({ phrases }) => phrases.slice(0,1)).map(([at]) => [at-.12,at+.3]);
  return withTurns(turning?.blinks ?? [],stresses,[...firstWords,...meetings(lines)],planBlinks({
    start:seen[0], end:seen[1], appears, seed, stresses, hold:holdAfter(lines),
    rests:restsOf(lines),
    looks:[...written.filter(isSubject).map(({ leap }) => leap), ...glances.flatMap(({ from, to }) => [from,to])],
    recorded:lines.flatMap(({ start, track }) => recordedBlinks(track).map(blink => ({ ...blink, at:start+blink.at }))),
    met:meetings(lines),
    absorbed:lines.flatMap(({ start, follows },i) => follows ? [[lines[i-1]?.end ?? lines[0].start,start]] : []),
  }));
}

// A long look takes a blink along: the lids go down with the leap, and the eyes open on the new target. The
// blinks that were planned around it make room. A stressed word, the
// first words and the first moment of eye contact still keep the eyes open.
const roomForTurn = .8; // seconds
function withTurns(turns, stresses, open, blinks) {
  const moments = turns.filter((at,i) => !during(open,at) && !stresses.some(stress => at > stress-beforeStress && at < stress+.1) && !(turns[i-1] > at-roomForTurn));
  return [...blinks.filter(({ at }) => moments.every(turn => Math.abs(turn-at) >= roomForTurn)),
    ...moments.map(at => ({ at, closing:.085, shut:.03, opening:.17, depth:1 }))].sort((a,b) => a.at-b.at);
}

export function lidPosition(blinks, time) {
  for (const {at,closing,shut,opening,depth=1} of blinks) {
    const age = time-at;
    if (age < -closing || age > shut+opening) continue;
    // A blink closes quickly. After contact the lid clears the pupil
    // first, then eases back to its resting height over the last frames.
    const release = Math.max(0,(age-shut)/opening);
    return depth*ease(1+age/closing)*(1-ease(release+.37*release*(1-release)));
  }
  return 0;
}

const apart = (a,b) => Math.hypot(b.gazeX-a.gazeX,b.gazeY-a.gazeY);

// The changes of the authored gaze, on the clock of the lines: from when to
// when, when the eyes set off (`leap`), how far, to which side and to where.
function gazeChanges([start, end], target) {
  const step = 1/60, travelling = .004;
  const changes = [];
  let from, before, leap, last = target(start);
  for (let time=start+step; time<=end; time+=step) {
    const now = target(time);
    if (apart(last,now) > travelling) {
      from ??= time-step;
      before ??= last;
      // The eyes set off once the target has moved this far.
      if (apart(before,now) > .07) leap ??= time;
    } else if (before) {
      const travel = apart(before,now);
      changes.push({ from, to:time, leap:leap ?? from, travel, aim:now,
        side:Math.sign(now.gazeX-before.gazeX) });
      from = before = leap = undefined;
    }
    last = now;
  }
  return changes;
}

// Somebody rests on one point of a face this long at most.
export const longestRest = 2.2; // seconds

// In an emergency the eyes go from one display to the next. They rest shorter,
// and each step goes further than from one detail to another.
const hurried = { dwell:[.4,.8], longest:1.4, reach:1.6 };

const isSubject = ({ travel }) => travel > .3;

const during = (stretches, time) => stretches.some(([from,to]) => time >= from && time < to);

// Every portrait faces the right side of its picture, so the head comes round
// to the viewer with a negative turn.
const viewerSide = -1;

/**
 * Where the eyes of a speaker go: `changes` are all changes of the authored gaze, `written` those
 * to another place, and `glances` the looks away to think of somebody who addresses the viewer.
 * `kept` are the phrases that begin eye to eye with the viewer: the head stays turned to them.
 * `appears` is when the face came into the picture, for somebody who stays through a cut. `seen` is the
 * stretch in which the face is on screen: its eyes live before the first word and after the last one
 * as well. `turning` is the plan of the turns (head-turn.mjs).
 */
export function planLooks(person, lines, target, appears, { seen = wholeOf(lines), turning } = {}) {
  appears ??= seen[0];
  // The head follows a smaller change than one that means another subject.
  const changes = gazeChanges(seen,target), written = changes.filter(({ travel }) => travel > .2);
  const kept = lines.flatMap(({ phrases, facing }) => phrases.map(([from]) => from).filter(at => during(facing,at)));
  if (lines.some(({ to }) => to !== 'viewer')) return { appears, changes, written, kept, glances:[], seen, turning };
  const points = lines.flatMap(({ start, accents }) => accents.map(at => start+at));
  const glances = planGlances({
    phrases:lines.flatMap(line => line.phrases),
    beats:[...points,...lines.flatMap(line => attended(line,line.stresses.map(({ at }) => at)))],
    keepClear:[
      ...written.filter(isSubject).map(({ from, to }) => [from-1.5,to+1.5]),
      ...points.map(at => [at,at+.5]),
      ...lines.flatMap(({ cued }) => cued.map(at => [at-.6,at+.4])),
      ...lines.flatMap(({ held, facing }) => [...held,...facing]),
    ],
    // With this divisor the looks spread well over all three narrations.
    seed:seedOf(lines[0].clip)/76, directions:cast[person].glances,
    from:lines[0].start, to:lines.at(-1).end,
  });
  return { appears, changes, written, kept, glances, seen, turning };
}

/** The leaps of these looks, there and back, for the head that follows them. */
export function turnsOf({ written, glances, kept }) {
  return [
    ...kept.map(at => ({ at, side:viewerSide })),
    ...written.map(({ from, side }) => ({ at:from, side })),
    ...glances.flatMap(({ from, to, look }) => [{ at:from, side:Math.sign(look) }, { at:to, side:-Math.sign(look) }]),
  ].sort((a,b) => a.at-b.at);
}

// How firmly somebody holds a look, from 0 to 1, and how far the eyes look
// around on a distant thing. They keep still while the face makes a point
// and for a while on a new target. In between they live.
function holdOf(lines, stresses, target, viewer, changes, [start,end]) {
  // A step too small for the eyes to follow is no new target. From .07 on
  // they follow most steps, from .09 on every one.
  let held = target(start);
  const arrivals = changes.filter(({ travel, aim }) => {
    const followed = travel > .065 && apart(held,aim) > .09;
    if (followed) held = aim;
    return followed;
  });
  // The leap back to the listener takes its time before the word.
  const pointing = time => stresses.some(at => time >= at-beforeWord-.09 && time < at+afterWord);
  const arriving = time => arrivals.some(({ from, to }) => time >= from && time < to+1.5);
  const staying = time => lines.some(({ held }) => during(held,time));
  const offset = time => {
    const { gazeX, gazeY } = target(time);
    return { look:gazeX-viewer.gazeX, down:gazeY-viewer.gazeY };
  };
  // From one eye of the viewer to the other is less than across a thing.
  const reach = time => lines.some(({ facing }) => during(facing,time)) ? .6 : 1;
  return {
    lock:time => {
      if (time < start+.52 || time > end-.62 || pointing(time) || arriving(time)) return 1;
      // Calmer, from one eye to the other. Held completely it would be a stare.
      if (staying(time)) return .45;
      const line = findLast(lines,({ start:from }) => time >= from) ?? lines[0];
      return line.to === 'viewer' ? .2 : .44;
    },
    // A small leap is over before the point is made.
    explore:time => distant(offset(time)) && !pointing(time) && !pointing(time+.05) ? reach(time) : 0,
  };
}

/**
 * The eyes of a speaker, with the `looks` of `planLooks`. Sample on the recording clock, even
 * after a jump back or a dropped frame.
 */
export function speakingEyes(person, lines, target, looks) {
  const strained = stressOf(lines) > .5;
  const { glances } = looks;
  const { seen = wholeOf(lines) } = looks, [start] = seen;
  const stresses = lines.flatMap(line => line.accents.map(at => line.start+at));
  const seed = seedOf(lines[0].clip);
  const blinks = blinksOf(lines,lines.flatMap(line => attended(line,line.accents.map(at => line.start+at))),seedOf('lids '+lines[0].clip),looks);
  const { gazeX:listenerX, gazeY:listenerY } = viewerMark(person);
  const hold = holdOf(lines,stresses,target,viewerMark(person),looks.changes,seen);
  const eyes = eyeTrack(t => {
    // A face appears with its first look taken, not on the way to it.
    const time = start+Math.max(t,.17);
    const away = glances.find(({ from, to }) => time >= from && time < to);
    if (away) return { look:away.look, down:away.down, lock:1 };
    const { gazeX:look, gazeY:down } = target(time);
    // The eyes rest before and after a look away. More would be restless.
    const resting = glances.some(({ from, to }) => time >= from-.6 && time < to+.5);
    return { look:look-listenerX, down:down-listenerY, lock:resting ? 1 : hold.lock(time) };
  }, {
    seed, gaze:pace[person], explore:t => (strained ? hurried.reach : 1)*hold.explore(start+t),
    longest:strained ? hurried.longest : longestRest, ...strained && { dwell:hurried.dwell },
  });
  return time => {
    const t = time-start;
    const {look,down} = eyes(t);
    const follow = listenerY+lidFollow(eyes,t,down);
    return { gazeX:look+listenerX, gazeY:down+listenerY, follow,
      blink:lidPosition(blinks,time) };
  };
}
