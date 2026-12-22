/**
 * Crew check-ins (design section 12, item 6): before an exercise, a crew member asks the checks an earlier exercise
 * left due, in a new context. A check-in is practice, not a gate: any answer lets the student go on. A check whose
 * last answer was wrong returns at each later check-in until it is answered right, and the debrief asks every check
 * once more, right or wrong.
 *
 * The voyage keeps `checkIns: [{ lesson, due, from, answers: [{ at, choice, correct, tries }] }]`, written when an
 * exercise finishes. `due` is an exercise's id, `dueId(number)` ('exercise-2', so an exercise can name a later one
 * before it is registered), or 'debrief'; `at` is where an answer was given, in the same terms. A check is a library
 * lesson's `check`, or one of a registered exercise's own `checks`. Pure: voyages in, copies out.
 */
import { lessons } from './library-lessons.mjs';
import { exercises } from './exercise-registry.mjs';
import { engineer, captain, pilot, astrophysicist } from './voyage.mjs';

export const DEBRIEF = 'debrief';
const crew = { engineer, captain, pilot, sophia: astrophysicist };

/** The `due` id of the exercise numbered `number`, valid before that exercise is registered. */
export const dueId = number => 'exercise-' + number;

const registered = () => exercises.map(exercise => exercise.content);

/** Where a place falls in play order: an exercise's number, or the end of the voyage for the debrief. */
function position(place) {
  if (place === DEBRIEF) return Infinity;
  const content = registered().find(item => item.id === place);
  if (content) return content.number;
  const numbered = /^exercise-(\d+)$/.exec(place ?? '');
  return numbered ? Number(numbered[1]) : NaN;
}

const samePlace = (due, place) => due === place || position(due) === position(place);

/** The crew member who asks the check-ins at an exercise: `{ name, role, portrait }`, or null. */
export function askerOf(content) {
  return crew[content?.checkIns?.askedBy] ?? null;
}

/**
 * The check for `lessonId`: `{ title, check }` from the library lesson, or from an exercise's own `checks`
 * (each `{ id, prompt, choices }`), or null.
 */
export function checkFor(lessonId, contents = registered()) {
  const lesson = lessons.find(item => item.id === lessonId);
  if (lesson) return { title: lesson.title, check: lesson.check };
  for (const content of contents) {
    const own = (content.checks ?? []).find(item => item.id === lessonId);
    if (own) return { title: own.title ?? content.title, check: own };
  }
  return null;
}

/**
 * The checks asked at `place` (an exercise id or 'debrief'), one per lesson in the order they were written:
 * `[{ lesson, from, title, check, answeredHere, returning }]`, `returning` for a check missed at an earlier place. At an exercise: those due there, and those whose last answer at
 * an earlier place was wrong. At the debrief: every check. A check answered here stays on the list with its answer.
 */
export function dueCheckIns(voyage, place, contents = registered()) {
  const here = position(place);
  const seen = new Set();
  return voyage.checkIns.flatMap(checkIn => {
    if (seen.has(checkIn.lesson)) return [];
    const earlier = checkIn.answers.filter(answer => position(answer.at) < here);
    const missed = earlier.length > 0 && earlier.at(-1).correct !== true;
    if (place !== DEBRIEF && !samePlace(checkIn.due, place) && !missed) return [];
    const found = checkFor(checkIn.lesson, contents);
    if (!found) return [];
    seen.add(checkIn.lesson);
    const answeredHere = checkIn.answers.find(answer => answer.at === place) ?? null;
    const returning = place !== DEBRIEF && missed;
    return [{ lesson: checkIn.lesson, from: checkIn.from, title: found.title, check: found.check, answeredHere, returning }];
  });
}

/**
 * A copy of `voyage` with the answer `choiceIndex` to the check `lessonId`, asked at `place`. Answering again at the
 * same place replaces the answer and counts the try.
 */
export function answerCheckIn(voyage, lessonId, place, choiceIndex, contents = registered()) {
  const { check } = checkFor(lessonId, contents);
  const correct = check.choices[choiceIndex]?.correct === true;
  let done = false;
  const checkIns = voyage.checkIns.map(checkIn => {
    if (done || checkIn.lesson !== lessonId) return checkIn;
    done = true;
    const before = checkIn.answers.find(answer => answer.at === place);
    const answer = { at: place, choice: choiceIndex, correct, tries: (before?.tries ?? 0) + 1 };
    return { ...checkIn, answers: [...checkIn.answers.filter(item => item !== before), answer] };
  });
  return { ...voyage, checkIns };
}

/**
 * What the check-ins add to Listen's preface at the exercise `place` whose content is `content`: one item while a
 * check due there has no answer there, none once every one has (any answer will do).
 */
export function pendingCheckIns(voyage, place, content, contents = registered()) {
  const unanswered = dueCheckIns(voyage, place, contents).filter(item => !item.answeredHere);
  if (!unanswered.length) return [];
  const asker = askerOf(content);
  const text = asker ? 'answer ' + asker.name.split(' ')[0] + '’s check-in' : 'answer the crew’s check-in';
  return [{ kind: 'check-in', text, where: 'Listen' }];
}

/** The lessons whose check the student has answered right at a check-in: they count as the library's checks passed. */
export function lessonsCheckedIn(voyage) {
  return [...new Set(voyage.checkIns.filter(checkIn => checkIn.answers.some(answer => answer.correct)).map(checkIn => checkIn.lesson))];
}

/** Where the student first answered `lessonId` right at a check-in, as a place id, or null. */
export function checkedInAt(voyage, lessonId) {
  for (const checkIn of voyage.checkIns) {
    if (checkIn.lesson !== lessonId) continue;
    const right = checkIn.answers.find(answer => answer.correct);
    if (right) return right.at;
  }
  return null;
}

/** A place's name for the student: an exercise's title, or "the debrief". */
export function placeName(place, contents = registered()) {
  if (place === DEBRIEF) return 'the debrief';
  return contents.find(content => content.id === place || dueId(content.number) === place)?.title ?? place;
}
