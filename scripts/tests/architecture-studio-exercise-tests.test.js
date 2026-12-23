const assert = require('node:assert/strict');
const test = require('node:test');
const { changed, gradingExercise, engineRuns } = require('./helpers/architecture-studio-exercise.js');

const rules = import('../../js/architecture-studio/exercise-tests.mjs');

const repair = raw => raw.steps[1];
const further = raw => repair(raw).tests[1];
const graderOf = design => design.instances.find(instance => instance.id === 'grader');
const gradingTime = (design, ms) => changed(design, copy => {
  copy.types.find(type => type.id === 'Grader').handlers[0].outcomes[0].durationMs = ms;
});
// The given design meets `fast`, misses `slow`, and loses submissions in the busy hour. With a 20 ms grader it meets all.
const quickGrader = design => gradingTime(design, 20);
// With 64 waiting places the grader loses nothing in the busy hour and still grades too late.
const roomyGrader = design => changed(design, copy => { graderOf(copy).queue = 64; });

/** The rows of the fixture's second step for a design, run in the engine; `edit` changes the given design. */
async function rowsFor({ file, edit = design => design, runDesigns } = {}) {
  const { runStepTests } = await rules;
  const { exercise, studio } = await gradingExercise(file);
  const rows = await runStepTests(exercise, exercise.steps[1], edit(exercise.start.design), studio, runDesigns ?? await engineRuns());
  return Object.fromEntries(rows.map(row => [row.id, row]));
}

const statuses = rows => Object.fromEntries(Object.values(rows).map(row => [row.id, row.status]));

test('a test passes when its scenario is met and reads not yet when it is missed', async () => {
  const given = await rowsFor();
  const repaired = await rowsFor({ edit: quickGrader });

  assert.deepEqual(statuses(given), { fast: 'passed', 'busy-graded': 'not-yet' });
  assert.deepEqual(statuses(repaired), { fast: 'passed', 'busy-graded': 'passed' });
});

test('a modeled test reads the given scenario and workloads, not the student\'s copies', async () => {
  const file = raw => { repair(raw).tests = [{ scenario: 'fast' }, { scenario: 'slow' }]; };
  const edit = design => changed(design, copy => {
    copy.review.scenarios.find(scenario => scenario.id === 'slow').threshold = 0;
    copy.workloads.find(workload => workload.id === 'status-checks').intervalMs = 1;
    copy.workloads.push({ ...copy.workloads[0], id: 'mine', intervalMs: 50 });
  });

  assert.deepEqual(statuses(await rowsFor({ file, edit })), { fast: 'passed', slow: 'not-yet' });
});

test('a further test runs under its own workloads, which the given design does not hold', async () => {
  const { testDesign } = await rules;
  const { exercise, studio } = await gradingExercise();

  const { design } = testDesign(exercise, exercise.start.design, 'busy', studio);

  assert.deepEqual(design.workloads.map(workload => [workload.id, workload.intervalMs]), [['submissions', 431]]);
  assert.deepEqual(design.review.scenarios.map(scenario => scenario.id), ['busy-graded']);
  assert.deepEqual(exercise.start.design.workloads.map(workload => workload.intervalMs), [5000, 1000], 'the given design is unchanged');
});

test('the tests of a step run once for each workload set they use', async () => {
  const { runStepTests, workloadSets } = await rules;
  const { exercise, studio } = await gradingExercise(raw => {
    repair(raw).tests.push({ id: 'busy-receipts', description: 'A busy hour: receipts', workloads: 'busy',
      measure: { metric: 'on-time', workload: 'submissions', milestone: 'receipt', threshold: 95 } });
  });
  const ran = [];

  const rows = await runStepTests(exercise, exercise.steps[1], exercise.start.design, studio, await engineRuns(ran));

  assert.deepEqual(workloadSets(exercise.steps[1]), ['given', 'busy']);
  assert.equal(ran.length, 2);
  assert.deepEqual(rows.map(row => [row.id, row.status]), [['fast', 'passed'], ['busy-graded', 'not-yet'], ['busy-receipts', 'passed']]);
});

test('a design that changes a given part cannot pass, and its rows say what is given', async () => {
  const rows = await rowsFor({ edit: design => changed(quickGrader(design), copy => { copy.hosts[1].slots = 64; }) });

  assert.deepEqual(statuses(rows), { fast: 'could-not-run', 'busy-graded': 'could-not-run' });
  assert.equal(rows.fast.reason, 'Given by the exercise: the devices cannot be changed here.');
});

test('a design with something the exercise does not offer cannot pass', async () => {
  const file = raw => { raw.studio = { connectors: ['queue', 'dispatch'] }; };
  const edit = design => changed(design, copy => { copy.connections[0].mode = 'call'; });

  const rows = await rowsFor({ file, edit });

  assert.deepEqual(statuses(rows), { fast: 'could-not-run', 'busy-graded': 'could-not-run' });
  assert.equal(rows['busy-graded'].reason, 'Not part of this exercise: Blocking call.');
});

test('a design that cannot run reads could not run and points at Run readiness', async () => {
  const unhosted = await rowsFor({ edit: design => changed(design, copy => { delete graderOf(copy).host; }) });
  const withoutGradebook = await rowsFor({ edit: design => changed(design, copy => {
    copy.instances = copy.instances.filter(instance => instance.id !== 'gradebook');
    copy.connections = copy.connections.filter(connection => connection.id !== 'save-grade');
  }) });

  for (const rows of [unhosted, withoutGradebook]) {
    assert.deepEqual(statuses(rows), { fast: 'could-not-run', 'busy-graded': 'could-not-run' });
    assert.equal(rows.fast.reason, 'Fix the problems under Run readiness first.');
    assert.equal(rows['busy-graded'].reason, 'Fix the problems under Run readiness first.');
  }
});

test('a run the engine gives up on reads could not run with the engine\'s sentence, for its workload set only', async () => {
  const engine = await engineRuns();
  const budget = 'The simulation exceeded its event budget.';
  const runDesigns = async designs => (await engine(designs))
    .map((outcome, index) => (designs[index].workloads.length === 1 ? { error: budget } : outcome));

  const rows = await rowsFor({ runDesigns });

  assert.deepEqual(statuses(rows), { fast: 'passed', 'busy-graded': 'could-not-run' });
  assert.equal(rows['busy-graded'].reason, budget);
});

test('a measure without enough evidence is not a pass', async () => {
  // No submission has a full 95 s to be graded in before the run ends at 90 s.
  const rows = await rowsFor({ file: raw => { further(raw).measure.deadline_ms = 95000; }, edit: quickGrader });

  assert.equal(rows['busy-graded'].status, 'not-yet');
});

test('a test with facts passes only when every fact holds as well', async () => {
  const withFact = bound => raw => { repair(raw).tests[0].expect = [{ value: 'design.instances.length', at_most: bound }]; };

  assert.equal((await rowsFor({ file: withFact(3) })).fast.status, 'passed');
  assert.equal((await rowsFor({ file: withFact(2) })).fast.status, 'not-yet');
});

test('a fact about the run reads the run of its own test', async () => {
  // Submissions are lost in the busy hour and none in the given workloads.
  const lostNone = raw => { further(raw).expect = [{ value: 'run.workloads.submissions.lost', equals: 0 }]; };

  assert.equal((await rowsFor({ file: lostNone, edit: quickGrader }))['busy-graded'].status, 'passed');
  assert.equal((await rowsFor({ file: raw => { lostNone(raw); further(raw).measure.threshold = 1; } }))['busy-graded'].status, 'not-yet');
});

test('a failed test lists the hints without a condition and those whose condition holds in its run', async () => {
  const always = { key: 'step.repair.test.busy-graded.hint.2' };
  const whenLost = { title: 'Where a submission waits', key: 'step.repair.test.busy-graded.hint.1' };

  assert.deepEqual((await rowsFor())['busy-graded'].hints, [whenLost, always]);
  assert.deepEqual((await rowsFor({ edit: roomyGrader }))['busy-graded'].hints, [always]);
  assert.deepEqual((await rowsFor({ edit: quickGrader }))['busy-graded'].hints, [], 'a passed test needs no hint');
});

test('a hint that several failed tests share is listed once', async () => {
  const shared = { text: 'Compare what arrives with what one grader finishes.' };
  const file = raw => {
    repair(raw).tests = [{ scenario: 'slow', hints: [shared] }, { ...further(raw), hints: [shared, { text: 'Count the waiting places.' }] }];
  };

  const rows = await rowsFor({ file });

  assert.deepEqual(rows.slow.hints, [{ key: 'step.repair.test.slow.hint.1' }]);
  assert.deepEqual(rows['busy-graded'].hints, [{ key: 'step.repair.test.busy-graded.hint.2' }]);
});

test('a row shows the target and what was measured only when its test shows the measure', async () => {
  const rows = await rowsFor();

  assert.deepEqual(rows.fast, {
    id: 'fast', kind: 'modeled', show: 'measure', status: 'passed', scenario: 'fast', hints: [],
    target: 'Requests on time ≥ 100 % within 300 ms',
    measured: { actual: 100, unit: '%', detail: '20 of 20 eligible requests on time' },
  });
  assert.deepEqual(Object.keys(rows['busy-graded']).sort(), ['hints', 'id', 'kind', 'show', 'status']);
  assert.equal(rows['busy-graded'].show, 'verdict');
});

test('for an instructor a further scenario shows its target and what was measured', async () => {
  const { runStepTests } = await rules;
  const { forInstructor } = await import('../../js/architecture-studio/exercise-spec.mjs');
  const { exercise, studio } = await gradingExercise();
  const taught = forInstructor(exercise);

  const rows = await runStepTests(taught, taught.steps[1], taught.start.design, studio, await engineRuns());

  assert.equal(rows[1].target, 'Requests on time ≥ 97.5 % within 60000 ms');
  assert.equal(rows[1].measured.detail, '18 of 47 eligible requests on time');
});

test('a hidden test is judged, has no listed row and no hints', async () => {
  const { listedRows } = await rules;
  const rows = await rowsFor({ file: raw => { further(raw).show = 'hidden'; } });

  assert.deepEqual(listedRows(Object.values(rows)).map(row => row.id), ['fast']);
  assert.deepEqual(rows['busy-graded'], { id: 'busy-graded', kind: 'further', show: 'hidden', status: 'not-yet', hints: [] });
});

const row = (status, show = 'verdict') => ({ id: `${status}-${show}`, kind: 'further', show, status, hints: [] });

test('the summary counts the listed tests that passed', async () => {
  const { testSummary } = await rules;

  assert.deepEqual(testSummary([row('passed'), row('passed', 'measure'), row('not-yet'), row('could-not-run')]),
    { listed: 4, passed: 2, hidden: 0, hiddenPassed: 0, allPassed: false, text: '2 of 4 tests passed.' });
  assert.deepEqual(testSummary([row('passed'), row('passed', 'measure')]),
    { listed: 2, passed: 2, hidden: 0, hiddenPassed: 0, allPassed: true, text: '2 of 2 tests passed.' });
});

test('the summary counts hidden tests without naming them', async () => {
  const { testSummary } = await rules;
  const textOf = rows => testSummary(rows).text;

  assert.equal(textOf([row('passed'), row('not-yet', 'hidden')]),
    '1 of 1 listed tests passed. 1 more scenario is checked without being listed: not yet.');
  assert.equal(textOf([row('passed'), row('passed', 'hidden'), row('passed', 'hidden')]),
    '1 of 1 listed tests passed. 2 more scenarios are checked without being listed: passed.');
  assert.equal(textOf([row('passed', 'hidden'), row('could-not-run', 'hidden')]),
    '2 scenarios are checked without being listed: could not run.');
  assert.equal(testSummary([row('passed'), row('not-yet', 'hidden')]).allPassed, false);
  assert.equal(testSummary([row('passed'), row('passed', 'hidden')]).allPassed, true);
});
