// Use the same fixation and saccade planner as the Mars Friends cast.
// Here the target is a physical point on the bridge, or the other speaker.
import { findLast } from '../stakeholder-interview/reverse-search.mjs';
import { eyeTrack } from '../stakeholder-interview/portrait-eyes.mjs';
import { viewerMark } from './acting.mjs';
import { lidFollow } from './eye-motion.mjs';
import { recordedBlinks } from './articulation.mjs';

const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
const pace = { captain:.38, engineer:.55, pilot:.68, hana:.51 };

// Beyond this the eyes look at something else than the person they talk to.
const distant = ({ look, down }) => Math.hypot(look,down) > .3;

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

// The solver only hears the recording. If it blinks just after a big
// change of subject, move the closure onto the eye movement. The eyes
// should be open when the slower turn of the head reaches its target.
function glanceBlink(at, start, target) {
  for (let t=at-.16; t>=Math.max(at-.76,start+.16); t-=.04) {
    const a = target(t-.09), b = target(t+.09);
    if (Math.hypot(a.gazeX-b.gazeX,a.gazeY-b.gazeY) > .45) return t-.04;
  }
  return at;
}

// Plan the entire shot together to avoid double closures at a cut.
// Fill long gaps with a blink during a pause away from stressed words.
function blinkPlan(lines, stresses, seed, target) {
  const start = lines[0].start, end = lines.at(-1).end;
  const result = [];
  // A blink proposed by the audio solve can cover the very word the
  // actor stresses. Leave those beats open and let a nearby rest take it.
  // A narrated reaction takes another beat to reach the cheeks.
  // Keep a blink off the build as well as the stressed syllable.
  const hold = lines[0].narration ? .56 : .31;
  const clear = t => !stresses.some(stress => t > stress-.31 && t < stress+hold);
  for (const line of lines) {
    for (const blink of recordedBlinks(line.track)) {
      const at = glanceBlink(line.start+blink.at,line.start,target);
      if (!clear(at)) continue;
      if (result.length && at-result.at(-1).at < .94) continue;
      result.push({ ...blink, at, shut:.021 });
    }
  }
  const rests = lines.flatMap((line,i) => {
    const gaps = line.pauses.filter(pause => pause.to-pause.from >= .14).map(pause => pause.from+.10);
    if (i && line.start-lines[i-1].end > .24) gaps.push(lines[i-1].end+.14);
    return gaps;
  });
  let left = start;
  for (const right of [...result.map(blink => blink.at),end]) {
    const span = right-left;
    const count = Math.floor(span/3.95);
    for (let i=1; i<=count; i++) {
      // The same take has its own cadence on every replay. Keep enough
      // room either side for a full recovery, including at a scene cut.
      const variation = Math.sin(seed+right*1.8+i*2.47);
      const center = left+span*i/(count+1)+variation*.32;
      const options = rests.filter(t => Math.abs(t-center)<.81 && clear(t));
      const at = options.sort((a,b) => Math.abs(a-center)-Math.abs(b-center))[0]
        ?? [center,center+.42,center-.42].find(clear);
      if (at !== undefined) result.push({
        at, closing:.083+.01*variation, shut:.032, opening:(options.length ? .181 : .15)+.017*variation,
      });
    }
    left = right;
  }
  return result;
}

export function lidPosition(blinks, time) {
  for (const {at,closing,shut,opening} of blinks) {
    const age = time-at;
    if (age < -closing || age > shut+opening) continue;
    // A blink closes quickly. After contact the lid clears the pupil
    // first, then eases back to its resting height over the last frames.
    const release = Math.max(0,(age-shut)/opening);
    return ease(1+age/closing)*(1-ease(release+.37*release*(1-release)));
  }
  return 0;
}

// The moments between which the authored gaze travels by more than `size`,
// on the clock of the lines.
export function gazeChanges(lines, target, size) {
  const step = 1/60, end = lines.at(-1).end, travelling = .004;
  const changes = [];
  const apart = (a,b) => Math.hypot(b.gazeX-a.gazeX,b.gazeY-a.gazeY);
  let from, before, last = target(lines[0].start);
  for (let time=lines[0].start+step; time<=end; time+=step) {
    const now = target(time);
    if (apart(last,now) > travelling) {
      from ??= time-step;
      before ??= last;
    } else if (before) {
      if (apart(before,now) > size) changes.push({ from, to:time, side:Math.sign(now.gazeX-before.gazeX) });
      from = before = undefined;
    }
    last = now;
  }
  return changes;
}

// Somebody rests on one point of a face this long at most.
export const longestRest = 2.2; // seconds

// How firmly somebody holds a look, from 0 to 1, and how far the eyes look
// around on a distant thing. They keep still while the face makes a point
// and for a while on a new target. In between they live.
function livelyHold(lines, stresses, target, viewer) {
  const start = lines[0].start, end = lines.at(-1).end;
  const arrivals = gazeChanges(lines,target,.065);
  const pointing = time => stresses.some(at => time >= at-.29 && time < at+.25);
  const arriving = time => arrivals.some(({ from, to }) => time >= from && time < to+1.5);
  const offset = time => {
    const { gazeX, gazeY } = target(time);
    return { look:gazeX-viewer.gazeX, down:gazeY-viewer.gazeY };
  };
  return {
    lock:time => {
      if (time < start+.52 || time > end-.62 || pointing(time) || arriving(time)) return 1;
      const line = findLast(lines,({ start:from }) => time >= from) ?? lines[0];
      return line.to === 'viewer' ? .2 : .44;
    },
    // A small leap is over before the point is made.
    explore:time => distant(offset(time)) && !pointing(time) && !pointing(time+.05) ? 1 : 0,
  };
}

/** Sample on the recording clock, even after a jump back or a dropped frame. */
export function speakingEyes(person, lines, target) {
  const start = lines[0].start;
  const stresses = lines.flatMap(line => line.accents.map(at => line.start+at));
  let seed = 0;
  for (const letter of lines[0].clip) seed = (seed*31+letter.charCodeAt(0)) % 65521;
  const blinks = blinkPlan(lines,stresses,seed,target);
  // Sophia's narration uses a different camera angle.
  const narrating = lines[0].narration;
  const { gazeX:listenerX, gazeY:listenerY } = viewerMark(person);
  const lively = lines[0].alive ? livelyHold(lines,stresses,target,viewerMark(person)) : null;
  const eyes = eyeTrack(t => {
    // A face appears with its first look taken, not on the way to it.
    const time = start+(lively ? Math.max(t,.17) : t);
    const {gazeX:look, gazeY:down} = target(time);
    if (lively) return { look:look-listenerX, down:down-listenerY, lock:lively.lock(time) };
    // Hold the listener for a point and let the gaze move across their
    // face in between. A distant instrument already has a fixed target.
    // A deliberate shift across the lens is already a fixation. Layering
    // another dart on it can reverse the gaze twice in half a second.
    const recalling = narrating && Math.hypot(look-listenerX, down-listenerY) > .065;
    const direct = recalling || t < .52 || time > lines.at(-1).end-.62;
    const lock = direct || stresses.some(at => time >= at-.29 && time < at+.37) ? 1 : narrating ? .67 : .44;
    return { look:look-listenerX, down:down-listenerY, lock };
  }, {seed, gaze:pace[person], ...lively && { explore:t => lively.explore(start+t), longest:longestRest }});
  return time => {
    const t = time-start;
    const {look,down} = eyes(t);
    const follow = listenerY+lidFollow(eyes,t,down);
    return { gazeX:look+listenerX, gazeY:down+listenerY, follow,
      blink:lidPosition(blinks,time) };
  };
}
