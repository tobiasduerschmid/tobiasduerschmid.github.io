import { timing } from './edit.mjs';
import { openingAudio } from './opening-cues.mjs';
import { interludes, prologue } from './narrative.mjs';
import { inPicture } from './speaker-frame.mjs';
import { faces } from './crew-geometry.mjs';
import { lidPosition, longestRest, watchListener } from './attention.mjs';
import { lidFollow } from './eye-motion.mjs';
import { marks } from './poses.mjs';
import { seedOf } from './seed.mjs';

// Somebody who is back in the same corner this soon never leaves it. Nor does anybody who
// listens to the answer, see `listens` in film-score.mjs.
const patience = 2.5; // seconds
const clamp01 = x => Math.max(0,Math.min(1,x));
const ease = x => { const u = clamp01(x); return u*u*(3-2*u); };

// The shots of the film, the opening or a clip, that a shot belongs to.
const films = [prologue, ...Object.values(interludes)];
const filmOf = shot => films.find(film => film.some(({ id }) => id === shot.id)) ?? [];

// Seconds from the first word of one shot to the first word of the next.
function voiceGap(shot, next) {
  return openingAudio[shot.id].duration+(timing(shot.id).tail+timing(next.id).lead)/1000;
}

// The turns before, in and after a shot, on the clock of its recording.
// `ahead` is where the recording of the turn's own shot begins.
function around(shot, cuts, turnsOf) {
  const film = filmOf(shot), i = film.findIndex(({ id }) => id === shot.id);
  const before = film[i-1], after = film[i+1];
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
  return first.cut.person === second.cut.person && (first.cut.listens || second.start-first.end < patience)
    && !first.cut.fadeBy;
}

// Whoever speaks into the pause has the attention of the one who stays.
function questionFor(first, second, turns) {
  const question = turns.find(({ cut, start, end }) => !cut.listening
    && cut.person !== first.cut.person && end > first.end && start < second.start);
  if (!question) return;
  const { person } = first.cut;
  const mark = marks[person]?.[question.cut.person];
  const focus = mark && (() => ({ look:mark.gazeX, down:mark.gazeY }));
  // The listener has been resting since their last word. Leave room for
  // the blink that accompanies the turn back to their own answer.
  const pause = second.start-first.end;
  const eyes = watchListener(person,faces[person].column*.43+question.index*.59,focus,{
    longest:longestRest, busy:[[pause-recollect-1.2,Infinity]],
  });
  return { from:question.start, to:question.end, seed:seedOf(person)%89, eyes:t => eyes(t-first.end) };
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
    // A turn away from the speaker takes a blink along. Sophia also
    // lets go of the count after “two”, eyes open again for the photo.
    if (pause.question || first.shot.id === 'lost') {
      const at = pause.question ? lastLeap(pause) : pause.from+.28;
      pause.blinks = [{ at, closing:.083, shut:.032, opening:.15 }];
    }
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
  // A large leap takes longer than a small one.
  const leap = (time,at,far) => ease((time-at)/(leapTime+.16*Math.max(0,far-.3)));
  return time => {
    const a = first(time), b = second(time);
    let look = a.gazeX, down = a.gazeY;
    if (question) {
      const face = question.eyes(time);
      const asked = leap(time,question.from+reaction,Math.hypot(face.look-look,face.down-down));
      look += asked*(face.look-look);
      down += asked*(face.down-down);
    }
    const own = leap(time,lastLeap(pause),Math.hypot(b.gazeX-look,b.gazeY-down));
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
function lidsBetween(first, second, pause, time) {
  const { blink } = time < eyesOpen(first,second,pause) ? first(time) : second(time);
  if (!pause.blinks) return blink;
  return Math.max(blink,pause.question?.eyes(time).blink ?? 0,lidPosition(pause.blinks,time));
}

// In a long pause somebody listens. The emotion of the last words can subside
// while the head goes along a little. It drifts in its own
// slow time, and once the other person has finished it sinks for a moment, as they take it in.
const beforeTheNext = patience;
const drift = { turn:[.030, 4.7], nod:[.026, 3.3] }, takesIn = .075; // units of the pose, seconds
function listening({ from, to, question }, time) {
  if (!question || to-from <= patience) return { turn:0, nod:0 };
  const there = ease((time-from)/.9)*ease((to-.25-time)/.9), at = key => drift[key][0]*Math.sin(2*Math.PI*((time-from)/drift[key][1]+question.seed*.37));
  const heard = time-question.to-.15, sinks = to-question.to > 1 ? takesIn*(ease(heard/.45)-ease((heard-.65)/.8)) : 0;
  return { turn:there*at('turn'), nod:there*at('nod')+sinks };
}

/**
 * The pose in the pause between two turns. `first` and `second` give the pose of each turn at a
 * time, before and after it as well. Both sides of a cut ask with the same turns and get the
 * same face. Optional eye samplers skip the rest of the pose when looking back for lid movement.
 */
export function poseBetween(first, second, pause, time, firstEyes = first, secondEyes = second) {
  const { to } = pause, from = Math.max(pause.from,to-beforeTheNext);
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
  const heeds = listening(pause,time);
  pose.turn += heeds.turn;
  pose.nod += heeds.nod;
  // Two breaths out of step would add up to a gasp. Finish the first.
  const drawn = Math.max(from+.01,to-intake), left = Math.max(from,drawn-exchange);
  pose.breath = a.breath+ease((time-left)/(drawn-left))*(b.breath-a.breath);
  const eyes = eyesBetween(firstEyes,secondEyes,pause);
  const { look, down } = eyes(time);
  return { ...pose, gazeX:look, gazeY:down, follow:lidFollow(eyes,time,down),
    blink:lidsBetween(firstEyes,secondEyes,pause,time) };
}
