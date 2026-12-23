const assert = require('node:assert/strict');
const test = require('node:test');
const { gradingExercise } = require('./helpers/architecture-studio-exercise.js');

const rules = import('../../js/architecture-studio/exercise-progress.mjs');

// The fixture: step `brief` asks for a prediction; step `repair` for a written answer, two tests and a knowledge check.
const withClose = raw => { raw.steps.push({ key: 'close', title: 'The Close', instructions: 'Read what the repair cost.' }); };
const row = (id, status, show = 'verdict') => ({ id, kind: 'further', show, status, hints: [] });
const allPassed = [row('fast', 'passed', 'measure'), row('busy-graded', 'passed')];
const oneFailed = [row('fast', 'passed', 'measure'), row('busy-graded', 'not-yet')];

/** The fixture exercise, its steps by key, and the rules. */
async function setting(file) {
  const progress = await rules;
  const { exercise } = await gradingExercise(file);
  return { ...progress, exercise, steps: Object.fromEntries(exercise.steps.map(step => [step.key, step])) };
}

/** Progress in which everything the `repair` step asks for is done. */
function repaired({ withWritten, withComparison, withTests, withQuiz }, progress) {
  return withQuiz(withTests(withComparison(withWritten(progress, 'repair', 'One grader serves every submission.'), 'repair'), 'repair', allPassed), 'repair');
}

test('an exercise starts at its first step with nothing done', async () => {
  const { startProgress } = await rules;

  assert.deepEqual(startProgress(), { step: 0, predictions: {}, ran: {}, written: {}, tests: {}, quizzes: [], finished: false });
});

test('a step lists what it asks for in the order the panel shows it', async () => {
  const { elementsOf, steps } = await setting(withClose);

  assert.deepEqual(elementsOf(steps.brief), ['predict']);
  assert.deepEqual(elementsOf(steps.repair), ['written', 'tests', 'quiz']);
  assert.deepEqual(elementsOf(steps.close), []);
});

test('a step that only hidden tests check still asks for its tests', async () => {
  const { elementsOf } = await rules;
  const { exercisePublic } = await import('../../js/architecture-studio/exercise-spec.mjs');
  const { exercise } = await gradingExercise(raw => { raw.steps[1].tests = [{ ...raw.steps[1].tests[1], show: 'hidden' }]; });

  assert.deepEqual(elementsOf(exercisePublic(exercise).steps[1]), ['written', 'tests', 'quiz']);
});

test('a step that asks for nothing is done', async () => {
  const { stepDone, startProgress, exercise, steps } = await setting(withClose);

  assert.equal(stepDone(exercise, startProgress(), steps.close), true);
  assert.equal(stepDone(exercise, startProgress(), steps.brief), false);
});

test('a prediction is done once it is locked in, and cannot be changed', async () => {
  const { elementDone, startProgress, withPrediction, exercise, steps } = await setting();
  const locked = withPrediction(startProgress(), 'brief', 1);

  assert.equal(elementDone(exercise, startProgress(), steps.brief, 'predict'), false);
  assert.equal(elementDone(exercise, locked, steps.brief, 'predict'), true);
  assert.equal(withPrediction(locked, 'brief', 0).predictions.brief, 1);
});

test('a written answer is done once it is compared, and stays editable', async () => {
  const { elementDone, startProgress, withWritten, withComparison, withSelfCheck, exercise, steps } = await setting();
  const written = withWritten(startProgress(), 'repair', 'The grader is too slow.');
  const compared = withComparison(written, 'repair');
  const edited = withSelfCheck(withWritten(compared, 'repair', 'One grader serves every submission.'), 'repair', 0, true);

  assert.equal(elementDone(exercise, written, steps.repair, 'written'), false);
  assert.equal(elementDone(exercise, compared, steps.repair, 'written'), true);
  assert.deepEqual(edited.written.repair, { text: 'One grader serves every submission.', compared: true, selfCheck: [true] });
});

test('tests are done once every test of the step passed in one run', async () => {
  const { elementDone, startProgress, withTests, exercise, steps } = await setting();
  const doneAfter = rows => elementDone(exercise, withTests(startProgress(), 'repair', rows), steps.repair, 'tests');

  assert.equal(doneAfter(oneFailed), false);
  assert.equal(doneAfter([row('fast', 'passed', 'measure'), row('busy-graded', 'not-yet', 'hidden')]), false);
  assert.equal(doneAfter(allPassed), true);
});

test('credit for passed tests stays after a later run fails', async () => {
  const { startProgress, withTests } = await rules;

  const later = withTests(withTests(startProgress(), 'repair', allPassed), 'repair', oneFailed);

  assert.equal(later.tests.repair.passed, true);
  assert.deepEqual(later.tests.repair.rows, [{ id: 'fast', status: 'passed' }, { id: 'busy-graded', status: 'not-yet' }]);
});

test('test results are from an earlier design once the design changes, until the next run', async () => {
  const { startProgress, withTests, withStaleTests } = await rules;
  const tested = withTests(startProgress(), 'repair', oneFailed);

  assert.equal(tested.tests.repair.stale, false);
  assert.equal(withStaleTests(tested).tests.repair.stale, true);
  assert.equal(withTests(withStaleTests(tested), 'repair', oneFailed).tests.repair.stale, false);
});

test('a knowledge check is done once it is passed', async () => {
  const { elementDone, startProgress, withQuiz, exercise, steps } = await setting();

  assert.equal(elementDone(exercise, startProgress(), steps.repair, 'quiz'), false);
  assert.equal(elementDone(exercise, withQuiz(startProgress(), 'repair'), steps.repair, 'quiz'), true);
  assert.deepEqual(withQuiz(withQuiz(startProgress(), 'repair'), 'repair').quizzes, ['repair']);
});

test('the next step opens only when everything the step asks for is done', async () => {
  const all = await setting(withClose);
  const { unlockedThrough, startProgress, withPrediction, withWritten, withComparison, withTests, exercise } = all;
  const predicted = withPrediction(startProgress(), 'brief', 0);
  const compared = withComparison(withWritten(predicted, 'repair', 'One grader.'), 'repair');
  const tested = withTests(compared, 'repair', allPassed);

  assert.equal(unlockedThrough(exercise, startProgress()), 0);
  assert.equal(unlockedThrough(exercise, predicted), 1);
  assert.equal(unlockedThrough(exercise, tested), 1, 'the knowledge check is still open');
  assert.equal(unlockedThrough(exercise, repaired(all, predicted)), 2);
});

test('a locked Next says what the step still waits for, first things first', async () => {
  const all = await setting(withClose);
  const { lockReason, startProgress, withWritten, withComparison, withTests, exercise, steps } = all;
  const compared = withComparison(withWritten(startProgress(), 'repair', 'One grader.'), 'repair');

  assert.equal(lockReason(exercise, startProgress(), steps.brief), 'Lock in your prediction to continue.');
  assert.equal(lockReason(exercise, startProgress(), steps.repair), 'Compare your answer with the expert\'s to continue.');
  assert.equal(lockReason(exercise, compared, steps.repair), 'Pass the tests to continue.');
  assert.equal(lockReason(exercise, withTests(compared, 'repair', allPassed), steps.repair), 'Pass the knowledge check to continue.');
  assert.equal(lockReason(exercise, repaired(all, startProgress()), steps.repair), '');
  assert.equal(lockReason(exercise, startProgress(), steps.close), '');
});

test('on the last step the reason says what finishing the exercise waits for', async () => {
  const { lockReason, startProgress, withWritten, withComparison, exercise, steps } = await setting();
  const compared = withComparison(withWritten(startProgress(), 'repair', 'One grader.'), 'repair');

  assert.equal(exercise.steps.at(-1).key, 'repair', 'the fixture ends with the repair step');
  assert.equal(lockReason(exercise, startProgress(), steps.repair), 'Compare your answer with the expert\'s to finish the exercise.');
  assert.equal(lockReason(exercise, compared, steps.repair), 'Pass the tests to finish the exercise.');
});

test('without require_tests a step does not wait for its tests', async () => {
  const all = await setting(raw => { withClose(raw); raw.require_tests = false; });
  const { unlockedThrough, lockReason, startProgress, withPrediction, withWritten, withComparison, withQuiz, exercise, steps } = all;
  const compared = withComparison(withWritten(withPrediction(startProgress(), 'brief', 0), 'repair', 'One grader.'), 'repair');

  assert.equal(lockReason(exercise, compared, steps.repair), 'Pass the knowledge check to continue.');
  assert.equal(unlockedThrough(exercise, withQuiz(compared, 'repair')), 2);
});

test('with both require flags off every step is open from the start', async () => {
  const { unlockedThrough, lockReason, startProgress, exercise, steps } = await setting(raw => {
    withClose(raw);
    raw.require_tests = false;
    raw.require_quiz = false;
  });

  assert.equal(unlockedThrough(exercise, startProgress()), 2);
  assert.equal(lockReason(exercise, startProgress(), steps.brief), '');
});

test('a step shows as done only when everything it asks for is done, required or not', async () => {
  const all = await setting(raw => { raw.require_tests = false; raw.require_quiz = false; });
  const { stepDone, startProgress, exercise, steps } = all;

  assert.equal(stepDone(exercise, startProgress(), steps.repair), false);
  assert.equal(stepDone(exercise, repaired(all, startProgress()), steps.repair), true);
});

test('saved progress that fits the exercise is read as it was saved', async () => {
  const all = await setting(withClose);
  const { readProgress, startProgress, withPrediction, withRun, withStaleTests, atStep, finishedProgress, exercise } = all;
  const saved = finishedProgress(atStep(withStaleTests(repaired(all, withRun(withPrediction(startProgress(), 'brief', 1), 'brief'))), 2));

  assert.deepEqual(readProgress(JSON.parse(JSON.stringify(saved)), exercise), saved);
});

test('saved progress that does not fit the exercise is dropped, piece by piece', async () => {
  const { readProgress, startProgress, exercise } = await setting(withClose);
  const read = raw => readProgress(raw, exercise);

  for (const unusable of [undefined, null, 'progress', 7, []]) assert.deepEqual(read(unusable), startProgress());
  assert.deepEqual(read({ predictions: { brief: 9, repair: 0, gone: 1 }, ran: { brief: true } }).predictions, {});
  assert.deepEqual(read({ predictions: { brief: 1 }, ran: { brief: 'yes', gone: true } }).ran, {});
  assert.deepEqual(read({ written: { repair: { text: 7, compared: 'yes', selfCheck: ['no', true, true] }, brief: { text: 'x' } } }).written,
    { repair: { text: '', compared: false, selfCheck: [false] } });
  assert.deepEqual(read({ tests: { repair: { passed: 'yes', rows: [{ id: 'fast', status: 'passed' }, { id: 'gone', status: 'passed' }] }, brief: { passed: true } } }).tests,
    { repair: { passed: false, stale: true, rows: [] } });
  assert.deepEqual(read({ tests: { repair: { passed: true, stale: false, rows: [{ id: 'fast', status: 'won' }, { id: 'busy-graded', status: 'passed' }] } } }).tests,
    { repair: { passed: true, stale: true, rows: [] } });
  assert.deepEqual(read({ quizzes: ['repair', 'repair', 'brief', 7] }).quizzes, ['repair']);
  assert.equal(read({ finished: 'yes' }).finished, false);
});

test('a saved step that is locked or missing opens the furthest step that is open', async () => {
  const { readProgress, exercise } = await setting(withClose);

  assert.equal(readProgress({ step: 2 }, exercise).step, 0);
  assert.equal(readProgress({ step: 1, predictions: { brief: 0 } }, exercise).step, 1);
  assert.equal(readProgress({ step: 7, predictions: { brief: 0 } }, exercise).step, 1);
  assert.equal(readProgress({ step: 'two', predictions: { brief: 0 } }, exercise).step, 0);
});

test('an answer is counted in words', async () => {
  const { wordCount } = await rules;

  assert.deepEqual(['', '   ', 'one', '  one two\nthree  ', 'well-known words'].map(wordCount), [0, 0, 1, 3, 2]);
});
