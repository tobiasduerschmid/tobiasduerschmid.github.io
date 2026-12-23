/**
 * A student's progress through an exercise: what is done, what that opens, and how each action changes it. Pure.
 *
 * Progress is `{ step, predictions, ran, written, tests, quizzes, finished }`, with entries by step key:
 * - `step`: the index of the open step;
 * - `predictions[key]`: the index of the option locked in; `ran[key]`: the design has run since then;
 * - `written[key]`: `{ text, compared, selfCheck: [boolean] }`;
 * - `tests[key]`: `{ passed, stale, rows: [{ id, status }] }`: `passed` once every test of the step passed in one run,
 *   and from then on; `rows` are the last run's; `stale` when the design changed after it;
 * - `quizzes`: the keys of the steps whose knowledge check is passed.
 *
 * A step is an exercise's (exercise-spec.mjs), or its public form. What a step asks for are its elements: `predict`,
 * `written`, `tests`, `quiz`. The next step opens when the elements that are required are done: a prediction and a
 * written answer always, tests with `requireTests`, a knowledge check with `requireQuiz`. With both of these off,
 * every step is open from the start.
 */

const elements = ['predict', 'written', 'tests', 'quiz'];
const statuses = ['passed', 'not-yet', 'could-not-run'];
// What a step still waits for; the sentence ends with what it leads to (`lockReason`).
const lockReasons = {
  predict: 'Lock in your prediction',
  written: 'Compare your answer with the expert\'s',
  tests: 'Pass the tests',
  quiz: 'Pass the knowledge check',
};

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export const startProgress = () => ({ step: 0, predictions: {}, ran: {}, written: {}, tests: {}, quizzes: [], finished: false });

/** How many tests check a step: the listed ones and, in its public form, the hidden ones that are only counted. */
const testCount = step => step.tests.length + (step.hiddenCount ?? 0);

const asksFor = {
  predict: step => step.predict !== undefined,
  written: step => step.written !== undefined,
  tests: step => testCount(step) > 0,
  quiz: step => step.quiz !== undefined,
};

/** What a step asks for, in the order the panel shows it. */
export const elementsOf = step => elements.filter(element => asksFor[element](step));

const done = {
  predict: (progress, key) => progress.predictions[key] !== undefined,
  written: (progress, key) => progress.written[key]?.compared === true,
  tests: (progress, key) => progress.tests[key]?.passed === true,
  quiz: (progress, key) => progress.quizzes.includes(key),
};

export const elementDone = (_exercise, progress, step, element) => done[element](progress, step.key);

/** Whether everything the step asks for is done, required or not. */
export const stepDone = (exercise, progress, step) => elementsOf(step).every(element => elementDone(exercise, progress, step, element));

/** The elements the next step waits for. */
function requiredOf(exercise, step) {
  if (!exercise.requireTests && !exercise.requireQuiz) return [];
  return elementsOf(step).filter(element => (element === 'tests' ? exercise.requireTests : element === 'quiz' ? exercise.requireQuiz : true));
}

/**
 * Why the step after `step` is still locked, as the sentence beside Next; empty when it is open. On the last step it
 * is the exercise's end that waits, beside Finish.
 */
export function lockReason(exercise, progress, step) {
  const open = requiredOf(exercise, step).find(element => !elementDone(exercise, progress, step, element));
  if (!open) return '';
  const last = exercise.steps.at(-1)?.key === step.key;
  return `${lockReasons[open]} to ${last ? 'finish the exercise' : 'continue'}.`;
}

/** The index of the furthest step that may be opened. */
export function unlockedThrough(exercise, progress) {
  const waiting = exercise.steps.findIndex(step => lockReason(exercise, progress, step) !== '');
  return waiting === -1 ? exercise.steps.length - 1 : waiting;
}

const entry = (progress, group, key, value) => ({ ...progress, [group]: { ...progress[group], [key]: value } });

/** Lock in option `index` for the step `key`. A prediction that is locked in stays as it is. */
export function withPrediction(progress, key, index) {
  return progress.predictions[key] === undefined ? entry(progress, 'predictions', key, index) : progress;
}

/** The design has run since the prediction of step `key` was locked in. */
export const withRun = (progress, key) => entry(progress, 'ran', key, true);

const writtenOf = (progress, key) => progress.written[key] ?? { text: '', compared: false, selfCheck: [] };

export const withWritten = (progress, key, text) => entry(progress, 'written', key, { ...writtenOf(progress, key), text });

export const withComparison = (progress, key) => entry(progress, 'written', key, { ...writtenOf(progress, key), compared: true });

export function withSelfCheck(progress, key, index, on) {
  const written = writtenOf(progress, key);
  const selfCheck = Array.from({ length: Math.max(written.selfCheck.length, index + 1) }, (_, at) => (at === index ? on : written.selfCheck[at] === true));
  return entry(progress, 'written', key, { ...written, selfCheck });
}

/** Record a test run of step `key` from its rows (exercise-tests.mjs), hidden ones included. Credit, once earned, stays. */
export function withTests(progress, key, rows) {
  const passed = progress.tests[key]?.passed === true || rows.every(row => row.status === 'passed');
  return entry(progress, 'tests', key, { passed, stale: false, rows: rows.map(({ id, status }) => ({ id, status })) });
}

/** The design changed: every recorded test run is from an earlier design. */
export function withStaleTests(progress) {
  return { ...progress, tests: Object.fromEntries(Object.entries(progress.tests).map(([key, tests]) => [key, { ...tests, stale: true }])) };
}

export const withQuiz = (progress, key) => (progress.quizzes.includes(key) ? progress : { ...progress, quizzes: [...progress.quizzes, key] });

export const atStep = (progress, index) => ({ ...progress, step: index });

export const finishedProgress = progress => ({ ...progress, finished: true });

/** The words of an answer. */
export const wordCount = text => text.trim().split(/\s+/).filter(Boolean).length;

/** The rows of a saved test run, when they are the step's tests in order with a known status each; else none. */
function savedRows(rows, step) {
  const fits = Array.isArray(rows) && rows.length === step.tests.length
    && rows.every((row, index) => isRecord(row) && row.id === step.tests[index].id && statuses.includes(row.status));
  return fits ? rows.map(({ id, status }) => ({ id, status })) : [];
}

const readers = {
  predictions: (value, step) => (step.predict && Number.isInteger(value) && value >= 0 && value < step.predict.options ? value : undefined),
  ran: (value, step) => (step.predict && value === true ? true : undefined),
  written: (value, step) => (step.written && isRecord(value) ? {
    text: typeof value.text === 'string' ? value.text : '',
    compared: value.compared === true,
    selfCheck: (Array.isArray(value.selfCheck) ? value.selfCheck : []).slice(0, step.written.checks).map(checked => checked === true),
  } : undefined),
  tests: (value, step) => {
    if (!step.tests.length || !isRecord(value)) return undefined;
    const rows = savedRows(value.rows, step);
    return { passed: value.passed === true, stale: value.stale !== false || !rows.length, rows };
  },
};

/**
 * The progress that `raw` (a saved entry's, as its JSON parses) holds for `exercise`. Whatever does not fit the
 * exercise as it is now (a step it no longer has, an option out of range, a value of the wrong kind) is left out, and a
 * saved step that is locked or missing gives way to the furthest step that is open.
 */
export function readProgress(raw, exercise) {
  if (!isRecord(raw)) return startProgress();
  const progress = startProgress();
  for (const [group, read] of Object.entries(readers)) {
    for (const step of exercise.steps) {
      const value = isRecord(raw[group]) ? read(raw[group][step.key], step) : undefined;
      if (value !== undefined) progress[group][step.key] = value;
    }
  }
  const saved = Array.isArray(raw.quizzes) ? raw.quizzes : [];
  progress.quizzes = exercise.steps.filter(step => step.quiz && saved.includes(step.key)).map(step => step.key);
  progress.finished = raw.finished === true;
  const open = unlockedThrough(exercise, progress);
  progress.step = Number.isInteger(raw.step) && raw.step >= 0 ? Math.min(raw.step, open) : 0;
  return progress;
}
