import { timing } from './edit.mjs';
import { openingAudio } from './opening-cues.mjs';
import { prologue } from './narrative.mjs';
import { inPicture } from './speaker-frame.mjs';
import { faces } from './crew-geometry.mjs';
import { lidPosition, watchListener } from './attention.mjs';
import { lidFollow } from './eye-motion.mjs';

// Somebody who is back in the same corner this soon never leaves it.
const patience = 2.5; // seconds
const clamp01 = x => Math.max(0,Math.min(1,x));
const ease = x => { const u = clamp01(x); return u*u*(3-2*u); };

// Seconds from the first word of one shot to the first word of the next.
function voiceGap(shot, next) {
  return openingAudio[shot.id].duration+(timing(shot.id).tail+timing(next.id).lead)/1000;
}

// The turns before, in and after a shot, on the clock of its recording.
// `ahead` is where the recording of the turn's own shot begins.
function around(shot, cuts, turnsOf) {
  const i = prologue.findIndex(({ id }) => id === shot.id);
  const before = prologue[i-1], after = i < 0 ? undefined : prologue[i+1];
  const place = (other,turns,ahead) => turns.map((cut,index) => ({
    shot:other, cut, index, ahead, start:ahead+cut.start, end:ahead+cut.end,
  }));
  return [
    ...before ? place(before,turnsOf(before),-voiceGap(before,shot)) : [],
    ...place(shot,cuts,0),
    ...after ? place(after,turnsOf(after),voiceGap(shot,after)) : [],
  ].filter(turn => !inPicture(turn.shot,turn.cut));
}

function remains(first, second) {
  return first.cut.person === second.cut.person && second.start-first.end < patience
    && !first.cut.fadeBy;
}

// Whoever speaks into the pause has the attention of the one who stays.
function questionFor(first, second, turns) {
  const question = turns.find(({ cut, start, end }) => !cut.listening
    && cut.person !== first.cut.person && end > first.end && start < second.start);
  if (!question) return;
  const { person } = first.cut;
  return { from:question.start, eyes:watchListener(person,faces[person].column*.43+question.index*.59) };
}

/**
 * Find the pauses in which a person stays in the corner between two turns, within the shot or
 * across a cut in the script. The turn before the pause gets it as `departure`, the turn after
 * it as `arrival`. `neighbour` is the turn on the other side of the pause.
 */
export function linkReturns(shot, cuts, turnsOf) {
  const turns = around(shot,cuts,turnsOf);
  for (const first of turns) {
    const second = turns.find(({ start, cut }) => start > first.start && cut.placement === first.cut.placement);
    if (!second || !remains(first,second)) continue;
    const pause = { from:first.end, to:second.start, question:questionFor(first,second,turns),
      acrossCut:first.shot !== second.shot };
    if (first.shot === shot) first.cut.departure = { ...pause, neighbour:second };
    if (second.shot === shot) second.cut.arrival = { ...pause, neighbour:first };
  }
}

// The head is slower than the face. It arrives this long after the first word, so
// that it goes through the pause into the next line without a stop.
const headSettles = .45; // seconds
const head = ['nod','turn','incline','lean'];
/** When somebody who stayed has nothing left of the turn before. */
export const returned = ({ to }) => to+headSettles;

// The breath has changed over when the body track draws the next one, this long
// before the first word. A snatched breath and the change would add up.
const intake = .36, exchange = .5; // seconds
// Eyes leap. They find a voice after a moment, and return to their own
// thought just before the answer.
const leapTime = .06, reaction = .17, recollect = .28;

const lastLeap = ({ from, to, question }) => question ? to-recollect : (from+to)/2;

function eyesBetween(first, second, pause) {
  const { question } = pause;
  const leap = (time,at) => ease((time-at)/leapTime);
  return time => {
    const a = first(time), b = second(time);
    let look = a.gazeX, down = a.gazeY;
    if (question) {
      const asked = leap(time,question.from+reaction);
      const face = question.eyes(time-question.from);
      look += asked*(face.look-look);
      down += asked*(face.down-down);
    }
    const own = leap(time,lastLeap(pause));
    return { look:look+own*(b.gazeX-look), down:down+own*(b.gazeY-down) };
  };
}

// The moment nearest the middle of the pause at which neither turn blinks.
function eyesOpen(first, second, { from, to }) {
  const middle = (from+to)/2, step = 1/60;
  for (let away = 0; away <= middle-from; away += step) {
    const open = [middle-away,middle+away].find(t => first(t).blink < .001 && second(t).blink < .001);
    if (open !== undefined) return open;
  }
  return middle;
}

// Half of one blink and half of another would leave the lids half closed.
// Change from one plan to the next while the eyes are open in both.
// Looking away from a question takes a blink along, like any large leap.
function lidsBetween(first, second, pause, time) {
  const { blink } = time < eyesOpen(first,second,pause) ? first(time) : second(time);
  if (!pause.question) return blink;
  return Math.max(blink,lidPosition([{ at:lastLeap(pause), closing:.083, shut:.032, opening:.15 }],time));
}

/**
 * The pose in the pause between two turns. `first` and `second` give the pose of each turn at a
 * time, before and after it as well. Both sides of a cut ask with the same turns and get the
 * same face.
 */
export function poseBetween(first, second, pause, time) {
  const { from, to } = pause;
  const a = first(time), b = second(time);
  const share = ease((time-from)/(to-from));
  const pose = {};
  // A mouth at rest leaves out the pull on the cheeks.
  for (const key of new Set([...Object.keys(a),...Object.keys(b)])) {
    const start = a[key] ?? 0;
    pose[key] = start+share*((b[key] ?? 0)-start);
  }
  const along = ease((time-from)/(returned(pause)-from));
  for (const key of head) pose[key] = a[key]+along*(b[key]-a[key]);
  // Two breaths out of step would add up to a gasp. Finish the first.
  const drawn = Math.max(from+.01,to-intake), left = Math.max(from,drawn-exchange);
  pose.breath = a.breath+ease((time-left)/(drawn-left))*(b.breath-a.breath);
  const eyes = eyesBetween(first,second,pause);
  const { look, down } = eyes(time);
  return { ...pose, gazeX:look, gazeY:down, follow:lidFollow(eyes,time,down),
    blink:lidsBetween(first,second,pause,time) };
}
