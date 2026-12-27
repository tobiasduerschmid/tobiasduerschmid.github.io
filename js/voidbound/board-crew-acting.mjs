/**
 * How the crew acts its lines on the board (design section 39): a feeling, its strength and where the eyes and the head
 * go, for every line of dead-air-board-script.mjs and new-instrument-board-script.mjs by its id, so a line that is reworded keeps its row. The rows follow
 * the direction in words that each carries (`feeling`), which also names the mood of the line's facial solve.
 *
 * - `mood`: a feeling of the face engine (js/face-engine/emotions.mjs) and its level, there from the first word on;
 *   `cues`: changes on a word; `end: 'hold'` keeps the last one until the line has faded. A word that is no longer in
 *   the line drops its change alone.
 * - `looks`: where the eyes and the head go, the first from the start, each other one on its word.
 *
 * actingOf(lineId) → the row, or a calm one.
 * createCrewActing(voice) → { perform(create, stage, tracks), act(face, ms, person), still(person), react(event, person), hear(),
 *   watch(ms), onChange(listener), changed() }
 *   - voice: `{ audio, line() }`, the crew's voice on the board (board-crew-voice.mjs): the line on now and its audio.
 *   - `perform(create, stage, tracks)`: the face's sampler `(ms) → pose`, from the interview's own `create`
 *     (performance.mjs createPerformance) on the board's audio. The feelings go in by clip, as a film line's do: a facial
 *     solve in `tracks` moves the mouth, and plays around the feeling with brows and lids (speech-track.mjs `inflection`).
 *   - `hear()`: the student said something, which the face listens to; its own lines it never does. `watch(ms)`: the
 *     eyes go to the diagram for that long, while nobody speaks.
 *   - `callComing(signal?)`, `answer()` → Promise: how a call begins. Until it is answered the face holds the pose it is painted in;
 *     then it turns to the student, the eyes first, and the promise settles once the look has landed.
 *   - `act`: the face as sampled, with the row's looks, the feeling of a line that is only read, and a reaction.
 *   - `still(person)`: the feeling of the line without any movement, for reduced motion.
 *   - `react`: one small movement of about a second after something happened; resolves when it is over. Nobody reacts
 *     while a line is spoken.
 */
import { articulation } from './articulation.mjs';
import { direction, followLooks, subtext } from './acting.mjs';
import { marks, pose, toward } from './poses.mjs';
import { actorKey } from './crew-cast.mjs';
import { withinPainting } from './portrait-range.mjs';
import { performances } from './speech-cues.mjs';
import { createEmotionTrack, emotions } from '../face-engine/emotions.mjs';
import { createFollower } from '../face-engine/soft-move.mjs';

// ---------------------------------------------------------------- Where they look
// The student is whoever looks at the picture: the calibrated look at the camera of each portrait (poses.mjs `lens`),
// which the film uses. The portraits are painted looking up past the viewer to one side, and the board mirrors them
// (css/voidbound-board.css), so that this side is the middle of the screen, where the diagram is: a look at the diagram
// goes the way the portrait is painted, a look away the other way, to the edge of the screen.
const student = toward('lens');
const diagram = { ...pose(.34, .5, .16, .14, 0, 0), incline: 0 };
// Lower than the look at the camera, which already brings the chin down.
const down = { ...pose(.05, 2, -.05, 1, 0, 0), incline: -.2 };
const away = { ...pose(-.98, .62, -.62, .22, 0, 0), incline: -.35 };
const log = { ...pose(.35, 1.7, .05, .75, 0, 0), incline: -.1 };

// ---------------------------------------------------------------- Movements that are no feeling by themselves
// The look at the camera already lowers the chin as far as a painted face can take: further down the nose is pulled long.
// So a nod lifts the chin and brings it back, and a feeling moves the face alone.
const nod = (at, { depth = .22, slow = false } = {}) => ({ at, emotion: { nod: -depth }, offset: -.1, attack: slow ? .5 : .22, hold: slow ? .15 : .04, release: slow ? .7 : .36 });
/** A feeling of the face engine without its own movement of the head. */
const onFace = emotion => {
  if (typeof emotion !== 'string') return emotion;
  const { nod: _nod, incline: _incline, ...face } = emotions[emotion];
  return face;
};
const change = (at, emotion, intensity, more = {}) => ({ at, emotion, intensity, offset: -.16, attack: .44, hold: 1.4, ...more });
const searching = { brow: -.5, inner: -.3, squint: .42, press: .3 };
const wry = { smile: .44, asymmetry: .5, brow: .1, squint: .24 };
const wince = { brow: -.62, inner: .5, squint: .86, smile: -.5, press: .6 };
const puzzled = { brow: .34, tilt: .6, squint: .16, incline: .5 };
// The strong ones, further than the face engine's own go: they have to read in a still picture at the size on the board.
const bitter = { brow: -.86, inner: .3, arch: -.3, squint: .62, smile: -.72, press: .72, asymmetry: -.2 };
const hard = { brow: -1, inner: -.5, arch: -.4, squint: .74, smile: -.5, press: .7, lean: .3 };
const warm = { brow: .34, inner: .5, squint: .6, smile: 1, asymmetry: .1, press: 0 };
const relieved = { brow: .36, inner: .55, squint: .4, smile: .9, press: 0 };

export const ACTING = Object.freeze({
  // The captain: responsible for twenty-four people, no engineer
  'cap-open-1': { feeling: 'grave, weighed down', mood: ['worry', .65], looks: [student, ['sealed', down], ['myself', student, .3]] },
  'cap-open-2': { feeling: 'made up his mind, caring; the last sentence lighter, almost an aside', mood: ['concern', .24], cues: [nod('ask')], end: 'hold', looks: [student] },
  'cap-a-never': { feeling: 'fear turning into resolve', mood: ['tension', .8], cues: [change('stopping', 'tension', 1, { hold: .8 }), change('whatever', hard, .85)], end: 'hold', looks: [student] },
  'cap-a-know': { feeling: 'plain, a little rueful on "I signed off"; grave on the second sentence', mood: ['regret', .3], cues: [change('signed', 'regret', .7), change('today', 'worry', .6)], end: 'hold', looks: [student, ['signed', away], ['today', student]] },
  'cap-a-know-2': { feeling: 'firm, direct, on the student', mood: ['regret', .3], cues: [change('show', hard, .6)], end: 'hold', looks: [student] },
  'cap-a-build': { feeling: 'dry, kind; a small smile on "because I’m the captain"', mood: ['resolve', .16], cues: [change('because', wry, .8, { hold: .5 }), nod('walk')], looks: [student] },
  'cap-close': { feeling: 'resolute', mood: ['resolve', .32], cues: [nod('read', { slow: true })], looks: [student] },
  'cr-covers': { feeling: 'relieved, approving; reads the table, then looks up on "Good"', mood: [relieved, .6], cues: [nod('good')], looks: [diagram, ['good', student]] },
  'cr-missing-rail-a': { feeling: 'concerned, searching', mood: ['concern', .6], cues: [change('see', searching, 1)], looks: [student, ['was', diagram], ['here', student, .2]] },
  'cr-missing-rail-b': { feeling: 'careful, probing', mood: ['interest', .24], cues: [change('other', { incline: .4, tilt: .2, brow: .16 }, .8)], end: 'hold', looks: [diagram, ['if', student]] },
  'cr-missing-program': { feeling: 'calm, a little wry on "the one thing that worked"', mood: ['resolve', .28], cues: [change('one', wry, .6)], looks: [student] },
  'st-captain': { feeling: 'uneasy, then two honest questions', mood: ['worry', .6], cues: [change('can', { brow: .5, inner: .5, smile: .3, squint: -.2 }, 1)], end: 'hold', looks: [diagram, ['sleep', student]] },
  'rec-warm-captain': { feeling: 'accepting, settled', mood: ['relief', .26], cues: [nod('agreed', { slow: true })], looks: [student] },
  'rec-active-captain': { feeling: 'satisfied, decisive', mood: [relieved, .5], cues: [change('do', 'resolve', .9), nod('do')], end: 'hold', looks: [student] },
  'd-captain': { feeling: 'relief and warmth', mood: [relieved, .85], cues: [change('thank', warm, 1, { attack: .6 })], end: 'hold', looks: [student] },

  // Mara: the power budget is hers; her own test passed yesterday, and she is angry at it
  'mara-open-1': { feeling: 'brisk, firm, not unfriendly', mood: ['resolve', .3], looks: [student, ['pinning', diagram]] },
  'mara-pin-power': { feeling: 'firm, not negotiable', mood: ['resolve', .9], looks: [student, ['watts', diagram], ['every', student]] },
  'mara-pin-reserve': { feeling: 'serious, warning', mood: ['resolve', .7], cues: [change('browns', 'worry', .8)], end: 'hold', looks: [student, ['rated', diagram], ['if', student]] },
  'mara-a-build': { feeling: 'keen, then candid on "I haven’t measured"', mood: ['interest', 1], looks: [student] },
  'mara-a-never': { feeling: 'rueful; away on "we all relaxed", back and plain on the last sentence', mood: [bitter, .8], end: 'hold', looks: [student, ['relaxed', away], ['only', student]] },
  'mara-a-know': { feeling: 'matter-of-fact, wry on "just"', mood: ['strain', .8], cues: [change('just', wry, .8)], looks: [student] },
  'mara-a-know-2': { feeling: 'determined', mood: ['resolve', 1], looks: [student] },
  'mara-close': { feeling: 'fair, half a smile; a nod toward the diagram', mood: [wry, .5], cues: [nod('show')], looks: [student, ['idea\'s', diagram], ['show', student]] },
  'mara-reserve': { feeling: 'matter-of-fact, explaining', mood: ['resolve', .16], looks: [student, ['fans', diagram], ['that\'s', student]] },
  'mara-close-idea': { feeling: 'an afterthought, keen', mood: ['interest', .3], cues: [change('stick', wry, .6)], looks: [student, ['board', diagram]] },
  'mara-own-idea': { feeling: 'surprised, a short rueful breath, then glad', mood: ['interest', .1], cues: [change('watts', { brow: .8, squint: -.6 }, 1, { hold: .5 }), change('own', wry, 1)], end: 'hold', looks: [diagram, ['own', student]] },
  'mara-sixth-watt': { feeling: 'weighing, reluctant', mood: ['strain', 1], cues: [change('take', 'worry', .6)], looks: [away, ['only', student]] },
  'rec-warm-mara': { feeling: 'relieved, grateful', mood: [relieved, .7], looks: [student] },
  'rec-active-mara': { feeling: 'a firm concession', mood: ['resolve', .8], cues: [nod('only'), nod('record')], looks: [student, ['pin', diagram], ['only', student]] },
  'out-reserve': { feeling: 'quick alarm, then patient', mood: ['resolve', .16], cues: [change(.05, 'alarm', 1, { offset: 0, attack: .2, hold: .5 })], looks: [student] },

  // Malik: reports what the log says
  's2-malik-1': { feeling: 'sober, steady, helpful', mood: ['concern', .26], looks: [student] },
  's2-malik-2': { feeling: 'factual, concerned', mood: ['concern', .3], looks: [log, ['late', student]] },

  // ---------------------------------------------------------------- Exercise 2, A New Instrument Before Dawn
  // Every crew line of new-instrument-board-script.mjs by its id, from the script's moods and the directions for the
  // face layer (tmp/stargazer-exercise-2/crew-acting-directions.md). No conversation is open while a replay plays in
  // exercise 2 (Kite says what a replay showed in his own column), so exercise 2 adds no rows to REACTIONS.
  // Sophia, exercise 2 (new-instrument-board-script.mjs; tmp/stargazer-exercise-2/crew-acting-directions.md)
  // Sophia's opening (round 7): glad to see the student, a smile on the greeting and every thanks, lit up when she
  // speaks of the heat camera, eyes on the student when she asks for help; serious, never cold, about the twelve.
  'u-open-1': { feeling: 'glad to see the student; a warm smile on the thanks', mood: [warm, .5], cues: [change('thank', warm, 1, { attack: .5 })], looks: [student] },
  'u-open-1b': { feeling: 'lit up by the heat camera, then gently asking', mood: [warm, .45], cues: [change('waited', 'interest', .8), change('read', warm, .6)], looks: [student] },
  'u-open-2': { feeling: 'warm, showing the report', mood: [warm, .3], looks: [student] },
  'u-open-3': { feeling: 'warm, counting along', mood: [warm, .35], cues: [nod('five')], looks: [student] },
  'u-open-3b': { feeling: 'warm, showing', mood: [warm, .35], cues: [nod('line')], looks: [student] },
  'u-line-5': { feeling: 'glad they found it; serious about the twelve, never cold', mood: [warm, .3], cues: [nod('yes'), change('never', 'concern', .55)], looks: [student] },
  'u-line-7-first': { feeling: 'impressed and warm, then pointing up the list', mood: [warm, .45], cues: [change('further', warm, .8)], looks: [student] },
  'u-line-7-after': { feeling: 'impressed, a little uneasy', mood: [warm, .35], cues: [change('wrong', 'concern', .5)], looks: [student] },
  'u-line-8': { feeling: 'gentle', mood: [warm, .3], looks: [student] },
  'u-line-other': { feeling: 'kind, patient', mood: [warm, .4], looks: [student] },
  'u-close-1': { feeling: 'caring, earnest, eyes on the student', mood: ['concern', .35], cues: [change('believe', warm, .5)], looks: [student] },
  'u-close-2': { feeling: 'asking for help, warm', mood: [warm, .45], cues: [nod('help')], looks: [student] },
  'u-close-3': { feeling: 'warm, handing over to Kite', mood: [warm, .5], looks: [student] },
  'u-a-before': { feeling: 'puzzled, honest', mood: [puzzled, .45], looks: [student] },
  'u-sophia-fixed': { feeling: 'relieved, warm; a real smile on the thanks', mood: [relieved, .6], cues: [change('thank', warm, .9, { attack: .6 })], end: 'hold', looks: [student] },
  's-open-1': { feeling: 'glad, lit up by the heat camera', mood: [warm, .5], cues: [change('heat', 'interest', .8)], looks: [student] },
  's-a-see-1': { feeling: 'focused, hands shaping it', mood: ['interest', .3], looks: [student] },
  's-a-see-2': { feeling: 'focused, hands shaping it', mood: ['interest', .3], looks: [student] },
  'sc-p-again': { feeling: 'warm, glad to help', mood: [warm, .45], looks: [student] },
  'sc-p-meas-ok': { feeling: 'pleased', mood: [warm, .35], looks: [student] },
  'sc-p-meas-every': { feeling: 'gentle', mood: [warm, .25], looks: [student] },
  'sc-p-time-ok': { feeling: 'pleased', mood: [warm, .35], looks: [student] },
  'sc-p-time-dawn': { feeling: 'kind, firm', mood: ['concern', .2], looks: [student] },
  's-a-when-1': { feeling: 'animated', mood: ['interest', .65], looks: [student] },
  's-a-every-1': { feeling: 'thoughtful', mood: ['concern', .2], looks: [student] },
  's-close': { feeling: 'warm, a smile on the thanks, hopeful', mood: [warm, .5], cues: [change('thank', warm, 1, { attack: .5 })], looks: [student] },
  'sc-c-stim-ok': { feeling: 'pleased', mood: [warm, .35], looks: [student] },
  'sc-read-ok': { feeling: 'satisfied; brows lift on the question', mood: [relieved, .4], cues: [change('mara', { brow: .55, inner: .3, squint: -.15 }, .8)], looks: [student] },
  'd-sophia-heat': { feeling: 'hushed, holding back; eyes to the readings, then back', mood: ['tension', .4], looks: [diagram, ['i', student]] },
  'd-g3-sophia': { feeling: 'lit up, brows up', mood: ['interest', .9], cues: [change('whether', { brow: .6, squint: -.3 }, .8)], looks: [student] },
  'd-sophia-laser': { feeling: 'hushed, holding back; eyes to the readings, then back', mood: ['tension', .4], looks: [diagram, ['a', student]] },
  's-drift': { feeling: 'disappointed, then steady; down a moment, then back', mood: ['regret', .45], end: 'hold', looks: [down, ['these', student]] },
  'x-clock-sophia': { feeling: 'disappointed, then steady; down a moment, then back', mood: ['regret', .45], end: 'hold', looks: [down, ['i\'d', student]] },
  // Mara, exercise 2 (new-instrument-board-script.mjs; tmp/stargazer-exercise-2/crew-acting-directions.md)
  'm-open-1': { feeling: 'busy, matter-of-fact, kind', mood: ['resolve', .25], looks: [student] },
  'm-open-2': { feeling: 'busy, matter-of-fact, kind', mood: ['resolve', .25], looks: [student] },
  'm-a-format-1': { feeling: 'firm, not unfriendly; a small nod at the end', mood: ['resolve', .4], cues: [nod('there')], looks: [student] },
  'm-a-format-2': { feeling: 'firm, not unfriendly; a small nod at the end', mood: ['resolve', .4], cues: [nod('discussion')], looks: [student] },
  'm-a-data-1': { feeling: 'precise', mood: ['resolve', .3], looks: [student] },
  'm-a-data-2': { feeling: 'precise', mood: ['resolve', .3], looks: [student] },
  'm-a-time-1': { feeling: 'planning out loud; a glance at the board, back at the end', mood: ['strain', .3], looks: [diagram, ['rewire', student]] },
  'm-a-time-2': { feeling: 'planning out loud; a glance at the board, back at the end', mood: ['strain', .3], looks: [diagram, ['anything', student]] },
  'm-a-after-1': { feeling: 'looking forward', mood: ['interest', .3], looks: [student] },
  'm-a-after-2': { feeling: 'looking forward', mood: ['interest', .3], looks: [student] },
  'm-a-where-1': { feeling: 'looking forward', mood: ['interest', .3], looks: [student] },
  'm-close': { feeling: 'fair, half a smile', mood: [wry, .4], looks: [student] },
  // Her talk opened again for what a scenario still needs (play-through 5, item 1).
  'sc-m-again': { feeling: 'busy, kind', mood: [warm, .3], looks: [student] },
  'sc-c-stim-camera': { feeling: 'looking forward, plain; a glance at the board on "record"', mood: ['interest', .3], looks: [student, ['record', diagram]] },
  'sc-c-meas-ok': { feeling: 'firm, not unfriendly; a small nod at the end', mood: ['resolve', .4], cues: [nod('watching')], looks: [student] },
  'sc-read-ok-mara': { feeling: 'firm, not unfriendly; a small nod at the end', mood: ['resolve', .4], cues: [nod('it')], looks: [student] },
  'd-built-red-mara': { feeling: 'even, not reproachful', mood: ['resolve', .3], looks: [student] },
  'd-g3-mara-1': { feeling: 'excited, practical', mood: ['interest', .7], cues: [change('one', { brow: .55, squint: -.25 }, .7)], looks: [student] },
  'd-g3-mara-2': { feeling: 'excited, practical', mood: ['interest', .7], cues: [change('its', { brow: .55, squint: -.25 }, .7)], looks: [student] },
  'e2-1': { feeling: 'thinking aloud; a glance at the board while working it out, back at the end', mood: ['interest', .25], looks: [diagram, ['the', student]] },
  'e2-2': { feeling: 'thinking aloud; brows lift on the question', mood: ['interest', .25], cues: [change('when', { brow: .55, inner: .3, squint: -.15 }, .8)], looks: [student] },
  'e2-r-right': { feeling: 'thinking aloud; a glance at the board while working it out, back at the end; brows lift on the question', mood: ['interest', .25], cues: [change('which', { brow: .5, inner: .25 }, .8)], looks: [diagram, ['the', student]] },
  'e2-p-battery': { feeling: 'glad', mood: [warm, .45], looks: [student] },
  'e2-p-panels': { feeling: 'kind, correcting', mood: ['interest', .2], looks: [student] },
  'e2-p-after': { feeling: 'rueful', mood: [wry, .35], looks: [student] },
  'e2-r-once': { feeling: 'looking forward', mood: ['interest', .3], looks: [student] },
  'e2-r-never': { feeling: 'even, not reproachful', mood: ['resolve', .3], looks: [student] },
  'x3-2-a': { feeling: 'even; brows lift on the question', mood: ['resolve', .3], cues: [change('with', { brow: .55, inner: .3, squint: -.15 }, .8)], looks: [student] },
  'x3-2-r-general': { feeling: 'even, not reproachful', mood: ['resolve', .3], looks: [student] },
  'x3-2-r-copies': { feeling: 'even, not reproachful', mood: ['resolve', .3], looks: [student] },
  'x3-2-r-nothing': { feeling: 'even, not reproachful', mood: ['resolve', .3], looks: [student] },
  'x3-2-r-every': { feeling: 'even, not reproachful', mood: ['resolve', .3], looks: [student] },
  // Malik, exercise 2 (new-instrument-board-script.mjs; tmp/stargazer-exercise-2/crew-acting-directions.md)
  'k-malik-0': { feeling: 'steady, protective of his buoy', mood: ['concern', .3], looks: [student] },
  'k-malik-2': { feeling: 'steady, protective of his buoy', mood: ['concern', .3], looks: [student] },
  'k-malik-call': { feeling: 'steady, wary; brows lift on the question', mood: ['concern', .45], cues: [change('what', { brow: .55, inner: .3, squint: -.15 }, .8)], looks: [student] },
  'k-malik-ok-b': { feeling: 'relieved, grateful', mood: [relieved, .4], cues: [nod('free')], looks: [student] },
  'k-malik-ok': { feeling: 'steady, protective of his buoy', mood: ['concern', .3], looks: [student] },
  'x3-1-a': { feeling: 'concerned, practical', mood: ['concern', .4], looks: [student] },
  'x3-1-b': { feeling: 'concerned; brows lift on the question', mood: ['concern', .4], cues: [change('what', { brow: .55, inner: .3, squint: -.15 }, .8)], looks: [student] },
  'x3-1-r-right': { feeling: 'agreeing; a slow nod at the start', mood: ['resolve', .3], cues: [nod('that\'s', { slow: true })], looks: [student] },
  'x3-1-r-job': { feeling: 'agreeing; a slow nod at the start', mood: ['resolve', .3], cues: [nod('that\'s', { slow: true })], looks: [student] },
  'x3-1-r-half': { feeling: 'concerned, practical', mood: ['concern', .4], looks: [student] },
  // Captain, exercise 2 (new-instrument-board-script.mjs; tmp/stargazer-exercise-2/crew-acting-directions.md)
  'x-clock-captain': { feeling: 'calm, decided', mood: ['resolve', .45], looks: [student] },
  'rec-captain': { feeling: 'warm, brief; a real smile on the thanks', mood: [warm, .55], cues: [change('thank', warm, 1, { attack: .6 })], end: 'hold', looks: [student] },
  'rec-captain-late': { feeling: 'warm, brief; content with what came at dawn', mood: [warm, .5], cues: [change('thank', warm, .9, { attack: .6 })], end: 'hold', looks: [student] },
  'rec-captain-patch-late': { feeling: 'warm, brief; both cameras in, the patch a small thing for later', mood: [warm, .55], cues: [change('thank', warm, 1, { attack: .6 })], end: 'hold', looks: [student] },
});

const CALM = { feeling: 'calm', mood: ['resolve', .08], looks: [student] };
export const actingOf = id => ACTING[id] ?? CALM;

/** One small movement after something happened, by the event and the person it matters to. */
export const REACTIONS = Object.freeze({
  'air-stopped': { captain: { emotion: 'worry', intensity: 1 }, engineer: { emotion: wince, intensity: 1 } },
  'all-pass': { captain: { emotion: relieved, intensity: .9 }, engineer: { emotion: { nod: -.22, smile: .3 }, intensity: 1 } },
  'over-power': { engineer: { emotion: hard, intensity: .9 } },
  'nothing-failed': { pilot: { emotion: puzzled, intensity: 1 } },
});
const REACTION = { attack: .28, hold: .34, release: .5 };
const REACTION_MS = 1150;

const LOOKED = ['gazeX', 'gazeY', 'turn', 'nod', 'incline'];
const EYES = new Set(['gazeX', 'gazeY']);
const HEAD = LOOKED.filter(key => !EYES.has(key));
const NOWHERE = Object.fromEntries(LOOKED.map(key => [key, 0]));
/** The listener's own look (performance.mjs), past the camera, and what takes the eyes and the head from it to `look`. */
const listening = person => {
  const { viewer } = marks[person];
  return { gazeX: viewer.gazeX, gazeY: viewer.gazeY, turn: .24 * viewer.gazeX, nod: .15 * viewer.gazeY, incline: 0 };
};
const fromListening = (look, person) => {
  const rests = listening(person);
  return Object.fromEntries(LOOKED.map(key => [key, (look[key] ?? 0) - rests[key]]));
};
const HEAD_PACE = .07;
// Answering a call, in milliseconds: the head sets out this long after the eyes; a blink falls into the turn, as it does
// when people turn their heads; the look has landed after about 750 and is held a moment before the first word.
const EYES_LEAD = 140;
const BLINK = { at: 300, half: 110 };
const ANSWERED = 1200;
const blinkOfTurn = since => (Math.abs(since - BLINK.at) < BLINK.half ? Math.cos((since - BLINK.at) / BLINK.half * Math.PI / 2) ** 2 : 0);
// The eyes of a portrait meet the camera beyond the range of a pose.
const REACH = { gazeX: 1.3, gazeY: 2, turn: 1, nod: 1, incline: 1 };
// How long a line that is only on screen is read, in seconds.
const readingTime = text => 1.2 + text.length / 17;

export function createCrewActing(voice) {
  const listeners = new Set();
  let feeling = null;
  let feelingSince = 0;
  let offset = { ...NOWHERE };
  // The head sets out softly however far its target leaps (the film's movement of a head).
  const headFollows = createFollower(HEAD_PACE);
  let last;
  let shown = null;
  let heard = 0;
  let watching = 0;
  // A call: 'coming', then the moment it was answered, then null.
  let call = null;
  let cancelTurn;

  // The face is drawn in a frame of its own, whose clock started later than the page's: what happens to it is timed by
  // the last picture drawn, never by the page's clock.
  const faceNow = () => last ?? 0;
  const speaking = () => Boolean(voice.line()?.clip) && !voice.audio.paused && !voice.audio.ended;

  /** The feeling of a line without a voice, for as long as it takes to read. */
  function read(line, ms) {
    const { mood: [emotion, level], cues = [] } = actingOf(line.id);
    const turn = cues.findLast(cue => cue.intensity) ?? { emotion, intensity: level };
    const half = readingTime(line.text) / 2;
    feeling = createEmotionTrack({ cues: [
      { at: 0, emotion: onFace(emotion), intensity: level, attack: .5, hold: half - .5, release: .8 },
      { at: half, emotion: onFace(turn.emotion), intensity: turn.intensity, attack: .6, hold: half, release: .9 },
    ] });
    feelingSince = ms;
  }

  // Sophia is 'sophia' to the interviews and the board, 'hana' to her fitted head and its marks (crew-cast.mjs).
  function act(face, ms, who) {
    const person = actorKey(who);
    const seconds = Math.min(.075, Math.max(0, (ms - (last ?? ms)) / 1000));
    last = ms;
    const line = voice.line();
    if (line !== shown) {
      shown = line;
      feeling = null;
      if (line && !line.clip) read(line, ms);
    }
    // At rest the eyes are on the student, during a run on the diagram.
    let target = fromListening(ms < watching ? diagram : marks[person].lens, person);
    if (speaking() && Number.isFinite(voice.audio.duration)) {
      target = followLooks(actingOf(line.id).looks, voice.audio.currentTime, voice.audio.duration, performances[line.clip]?.[1], person);
    }
    const since = call === null ? Infinity : call === 'coming' ? -1 : ms - call;
    if (since >= ANSWERED) call = null;
    const painted = fromListening(NOWHERE, person);
    if (since < 0) {
      target = painted;
      offset = painted;
    } else if (since < EYES_LEAD) target = { ...target, ...Object.fromEntries(HEAD.map(key => [key, painted[key]])) };
    // The eyes jump, the head follows; at the end of the line both come back to the listener's own.
    const head = headFollows(Object.fromEntries(HEAD.map(key => [key, target[key]])), seconds);
    const jump = 1 - Math.exp(-seconds * 26);
    offset = Object.fromEntries(LOOKED.map(key => [key, EYES.has(key) ? offset[key] + (target[key] - offset[key]) * jump : head[key]]));
    const result = { ...(feeling && !speaking() ? feeling((ms - feelingSince) / 1000, face) : face) };
    for (const key of LOOKED) result[key] = Math.min(REACH[key], Math.max(-REACH[key], (result[key] ?? 0) + offset[key]));
    if (since < ANSWERED) {
      // A painting does not sway: the listener's own small movements come in with the turn.
      const share = Math.max(0, since) / ANSWERED;
      result.blink = blinkOfTurn(since);
      const rests = listening(person);
      for (const key of LOOKED) result[key] -= (1 - share) * ((face[key] ?? 0) - rests[key]);
    }
    result.follow = (face.follow ?? 0) + offset.gazeY;
    return withinPainting(result, person);
  }

  const settings = new Proxy({}, { get: (_, clip) => {
    const line = voice.line();
    if (typeof clip !== 'string' || line?.clip !== clip) return undefined;
    const { mood, cues, end } = actingOf(line.id);
    return { mood: [onFace(mood[0]), mood[1]], cues: cues?.map(cue => ({ ...cue, emotion: onFace(cue.emotion) })), end };
  } });

  return {
    perform(create, stage, tracks) {
      // What the sampler reads of a stage: whose face, the audio, and what the student said last.
      const seen = {
        querySelector: selector => (selector === '[data-stage-audio]' ? voice.audio : null),
        dataset: { get person() { return stage.dataset.person; }, speaking: 'stakeholder', get reply() { return heard ? 'student-' + heard : ''; } },
      };
      const sample = create(seen, null, tracks, settings);
      // The stage knows whose face it is once the portrait has loaded.
      return ms => (stage.dataset.person ? act(sample(ms), ms, stage.dataset.person) : undefined);
    },
    act,
    callComing(signal) {
      call = 'coming';
      // A late portrait must not stay frozen in its painted pose once speech has started.
      signal?.addEventListener('abort', () => {
        call = null;
        cancelTurn?.();
      }, { once: true });
    },
    answer(from = faceNow()) {
      call = from;
      return new Promise(resolve => {
        const timer = setTimeout(() => { cancelTurn = null; resolve(); }, ANSWERED);
        cancelTurn = () => { clearTimeout(timer); cancelTurn = null; resolve(); };
      });
    },
    hear() { heard += 1; },
    watch(ms, from = faceNow()) { watching = from + ms; },
    still(who) {
      const person = actorKey(who);
      const line = voice.line();
      const rest = { ...direction(null), ...subtext(null), ...articulation(null, 0, 0), blink: 0, breath: 0,
        ...marks[person].lens, follow: marks[person].lens.gazeY };
      if (!line) return rest;
      const { mood: [emotion, level] } = actingOf(line.id);
      return createEmotionTrack({ mood: [onFace(emotion), level] })(1, rest);
    },
    react(event, who, ms = faceNow()) {
      const person = actorKey(who);
      const reaction = REACTIONS[event]?.[person];
      if (!reaction || speaking()) return Promise.resolve(false);
      feeling = createEmotionTrack({ cues: [{ at: 0, ...reaction, emotion: onFace(reaction.emotion), ...REACTION }] });
      feelingSince = ms;
      return new Promise(resolve => setTimeout(() => resolve(true), REACTION_MS));
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    changed() { for (const listener of listeners) listener(); },
  };
}
