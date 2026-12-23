const assert = require('node:assert/strict');
const test = require('node:test');
const { designText, exerciseFile, gradingExercise } = require('./helpers/architecture-studio-exercise.js');

const rules = import('../../js/architecture-studio/exercise-spec.mjs');
const adapter = import('../../js/architecture-studio/exercise-engine.mjs');

/** The fault `checkExercise` reports for the fixture file after `change`, or undefined when it accepts the file. */
async function faultOf(change) {
  const { checkExercise } = await rules;
  const { exerciseEngine } = await adapter;
  try {
    checkExercise(exerciseFile(change), exerciseEngine);
  } catch (error) {
    if (error.name !== 'ExerciseError') throw error;
    return error;
  }
  return undefined;
}

/** Every key that occurs anywhere inside `value`. */
function keysOf(value, found = new Set()) {
  if (value !== null && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      if (!Array.isArray(value)) found.add(key);
      keysOf(inner, found);
    }
  }
  return found;
}

const repair = raw => raw.steps[1];
const modeled = raw => repair(raw).tests[0];
const further = raw => repair(raw).tests[1];
const manualScenario = designText.replace('Metric on-time;\n      Threshold 100;\n      DeadlineMs 300;', 'Metric manual;');

test('accepts an exercise file and fills the defaults', async () => {
  const { exercise } = await gradingExercise();
  const [brief, repairStep] = exercise.steps;
  const [fast, busy] = repairStep.tests;

  assert.deepEqual([exercise.requireTests, exercise.requireQuiz], [true, true]);
  assert.equal(exercise.offer.assistant, false);
  assert.equal(exercise.start.view, 'architecture');
  assert.equal(exercise.start.text, designText);
  assert.deepEqual(exercise.start.design.hosts.map(host => host.id), ['WebVM', 'GradeBox']);
  assert.deepEqual([brief.number, repairStep.number], [1, 2]);
  assert.deepEqual([brief.estimatedMinutes, repairStep.estimatedMinutes], [5, undefined]);
  assert.deepEqual(brief.tests, []);
  assert.deepEqual({ id: fast.id, kind: fast.kind, show: fast.show, workloads: fast.workloads },
    { id: 'fast', kind: 'modeled', show: 'measure', workloads: 'given' });
  assert.deepEqual({ id: busy.id, kind: busy.kind, show: busy.show, workloads: busy.workloads },
    { id: 'busy-graded', kind: 'further', show: 'verdict', workloads: 'busy' });
  assert.equal(repairStep.written.minWords, 15);
  assert.equal(repairStep.quiz.min_score, 0.8);
});

test('a further scenario runs under the given workloads unless it names a set', async () => {
  const { exercise } = await gradingExercise(raw => { delete further(raw).workloads; });

  assert.equal(exercise.steps[1].tests[1].workloads, 'given');
});

test('a scenario modeled in the viewer may be tested in several steps', async () => {
  const { exercise } = await gradingExercise(raw => { raw.steps[0].tests = [{ scenario: 'fast' }]; });

  assert.deepEqual(exercise.steps.map(step => step.tests[0].id), ['fast', 'fast']);
});

test('a further scenario reads as a Studio scenario of the design it runs in', async () => {
  const { testScenario } = await rules;
  const { exercise, studio } = await gradingExercise(raw => { further(raw).measure.milestone = 'receipt'; });
  const busy = studio.applyWorkloads(exercise.start.design, exercise.workloads.busy);
  const [fast, graded] = exercise.steps[1].tests;

  const { id, workload, milestone, metric, threshold, deadlineMs } = testScenario(graded, busy);

  assert.deepEqual({ id, workload, milestone, metric, threshold, deadlineMs },
    { id: 'busy-graded', workload: 'submissions', milestone: 'receipt', metric: 'on-time', threshold: 97.5, deadlineMs: 2000 });
  assert.deepEqual(studio.runFaults({ ...busy, review: { scenarios: [testScenario(graded, busy)] } }), [],
    'the Studio accepts the record as a scenario of a design that can run');
  assert.equal(testScenario(fast, exercise.start.design), exercise.start.design.review.scenarios[0]);
});

test('an on-time measure takes its own deadline, or else its workload\'s', async () => {
  const { testScenario } = await rules;
  const own = await gradingExercise(raw => { further(raw).measure.deadline_ms = 5000; });
  const inherited = await gradingExercise();
  const deadlineOf = ({ exercise, studio }) => testScenario(exercise.steps[1].tests[1],
    studio.applyWorkloads(exercise.start.design, exercise.workloads.busy)).deadlineMs;

  assert.deepEqual([deadlineOf(own), deadlineOf(inherited)], [5000, 60000]);
});

const faults = [
  ['an id that is not lowercase words with hyphens', raw => { raw.id = 'Grading Night'; }, 'id'],
  ['a version that is not a whole number', raw => { raw.version = 'one'; }, 'version'],
  ['a missing title', raw => { delete raw.title; }, 'title'],
  ['minutes that are not a number', raw => { raw.estimated_minutes = 'long'; }, 'estimated_minutes'],
  ['no learning objectives', raw => { raw.learning_objectives = []; }, 'learning_objectives'],
  ['an unknown key at the top', raw => { raw.grading = true; }, 'exercise'],
  ['a feature the Studio does not have', raw => { raw.studio = { connectors: ['tube'] }; }, 'studio.connectors'],
  ['a given design that does not parse', raw => { raw.start.design = 'System "Broken" {'; }, 'start.design'],
  ['a view the Studio does not open', raw => { raw.start.view = 'kitchen'; }, 'start.view'],
  ['a given path that selects nothing', raw => { raw.given.push({ path: 'hosts.Nowhere', name: 'a device' }); }, 'given[1]'],
  ['a workload set named like the given one', raw => { raw.workloads.given = raw.workloads.busy; }, 'workloads.given'],
  ['a workload set that does not apply', raw => { raw.workloads.busy = 'Workloads { Workload w { Target nowhere.in; } }'; }, 'workloads.busy'],
  ['no steps', raw => { raw.steps = []; }, 'steps'],
  ['a step key used twice', raw => { repair(raw).key = 'brief'; }, 'steps[1].key'],
  ['a step without instructions', raw => { delete raw.steps[0].instructions; }, 'steps[0].instructions'],
  ['an unknown key in a step', raw => { raw.steps[0].homework = true; }, 'steps[0]'],
  ['a prediction with one option', raw => { raw.steps[0].predict.options.pop(); }, 'steps[0].predict.options'],
  ['a prediction option without what the run says to it', raw => { delete raw.steps[0].predict.options[0].resolved; },
    'steps[0].predict.options[0].resolved'],
  ['a written answer without an expert\'s', raw => { delete repair(raw).written.expert; }, 'steps[1].written.expert'],
  ['a word count that is not a whole number', raw => { repair(raw).written.min_words = 2.5; }, 'steps[1].written.min_words'],
  ['a knowledge check without questions', raw => { repair(raw).quiz.questions = []; }, 'steps[1].quiz.questions'],
  ['a passing score above 1', raw => { repair(raw).quiz.min_score = 80; }, 'steps[1].quiz.min_score'],
  ['a solution design that does not parse', raw => { repair(raw).solution.design = 'System {'; }, 'steps[1].solution.design'],
  ['an unknown key in a test', raw => { modeled(raw).points = 5; }, 'steps[1].tests[0]'],
  ['a scenario the given design does not have', raw => { modeled(raw).scenario = 'missing'; }, 'steps[1].tests[0].scenario'],
  ['a scenario that only a person can verify',
    raw => { raw.start.design = manualScenario; repair(raw).solution.design = manualScenario; }, 'steps[1].tests[0].scenario'],
  ['a show that is not one of the three', raw => { modeled(raw).show = 'secret'; }, 'steps[1].tests[0].show'],
  ['a test listed twice in a step', raw => { repair(raw).tests.push({ scenario: 'fast' }); }, 'steps[1].tests[2]'],
  ['a further scenario with an id used in another step',
    raw => { raw.steps[0].tests = [structuredClone(further(raw))]; }, 'steps[1].tests[1].id'],
  ['a further scenario named like a scenario of the given design', raw => { further(raw).id = 'slow'; }, 'steps[1].tests[1].id'],
  ['a further scenario without a description', raw => { delete further(raw).description; }, 'steps[1].tests[1].description'],
  ['a further scenario without a measure', raw => { delete further(raw).measure; }, 'steps[1].tests[1].measure'],
  ['a metric the Studio does not measure', raw => { further(raw).measure.metric = 'happiness'; }, 'steps[1].tests[1].measure.metric'],
  ['a metric only a person can verify', raw => { further(raw).measure.metric = 'manual'; }, 'steps[1].tests[1].measure.metric'],
  ['a measure without a threshold', raw => { delete further(raw).measure.threshold; }, 'steps[1].tests[1].measure.threshold'],
  ['a workload its workload set does not have', raw => { further(raw).measure.workload = 'status-checks'; },
    'steps[1].tests[1].measure.workload'],
  ['a milestone its workload does not have', raw => { further(raw).measure.milestone = 'graded'; },
    'steps[1].tests[1].measure.milestone'],
  ['a workload set the file does not have', raw => { further(raw).workloads = 'storm'; }, 'steps[1].tests[1].workloads'],
  ['a fact that is not in the expect language', raw => { further(raw).expect = [{ value: 'run.workloads.submissions.lost' }]; },
    'steps[1].tests[1].expect[0]'],
  ['a fact about something other than the design or its run', raw => { further(raw).expect = [{ run: 'current' }]; },
    'steps[1].tests[1].expect[0]'],
  ['a hint without text', raw => { delete further(raw).hints[1].text; }, 'steps[1].tests[1].hints[1].text'],
  ['a hint condition that is not in the expect language', raw => { further(raw).hints[0].when = { value: 'lost' }; },
    'steps[1].tests[1].hints[0].when'],
];

for (const [name, change, where] of faults) {
  test(`reports ${name} at ${where}`, async () => {
    const fault = await faultOf(change);

    assert.equal(fault?.where, where);
  });
}

test('the public projection holds nothing a test grades with', async () => {
  const { exercisePublic } = await rules;
  const { exercise } = await gradingExercise(raw => {
    repair(raw).tests.push({
      id: 'quiet-cost', description: 'A quiet hour stays cheap', show: 'hidden',
      measure: { metric: 'energy', workload: 'submissions', threshold: 4321 }, expect: [{ value: 'design.hosts.length', at_most: 2 }],
    });
  });

  const shown = exercisePublic(exercise);
  const text = JSON.stringify(shown);

  for (const secret of ['97.5', '431', '4321', 'quiet-cost', 'Open the grader', 'Add graders']) {
    assert.ok(!text.includes(secret), `the projection contains "${secret}"`);
  }
  for (const key of ['measure', 'threshold', 'workloads', 'expect', 'hints', 'when', 'solution', 'offer', 'given', 'start']) {
    assert.ok(!keysOf(shown).has(key), `the projection has a key "${key}"`);
  }
  assert.deepEqual(shown.steps[1].tests, [
    { id: 'fast', kind: 'modeled', show: 'measure', scenario: 'fast', title: 'Status page' },
    { id: 'busy-graded', kind: 'further', show: 'verdict' },
  ]);
  assert.equal(shown.steps[1].hiddenCount, 1);
});

test('the public projection says what each step asks for', async () => {
  const { exercisePublic } = await rules;
  const { exercise } = await gradingExercise();

  const { steps, ...head } = exercisePublic(exercise);

  assert.deepEqual(head, {
    version: 1, id: 'grading-night', title: 'Grading Night', description: 'Find out why grades arrive late.',
    estimatedMinutes: 30, requireTests: true, requireQuiz: true, instructor: false,
  });
  assert.deepEqual(steps[0], {
    key: 'brief', title: 'The Brief', number: 1, estimatedMinutes: 5, predict: { options: 2 }, tests: [], hiddenCount: 0,
  });
  assert.deepEqual(steps[1].written, { minWords: 15, checks: 1 });
  assert.equal(steps[1].quiz.title, 'Step 2 — Knowledge Check');
});

test('for an instructor every test is listed with its measure, nothing locks, and solutions are named', async () => {
  const { exercisePublic, forInstructor } = await rules;
  const { exercise } = await gradingExercise(raw => { further(raw).show = 'hidden'; });

  const taught = forInstructor(exercise);
  const shown = exercisePublic(taught);

  assert.deepEqual([taught.requireTests, taught.requireQuiz, shown.instructor], [false, false, true]);
  assert.deepEqual(shown.steps[1].tests.map(listed => listed.show), ['measure', 'measure']);
  assert.equal(shown.steps[1].hiddenCount, 0);
  assert.deepEqual(shown.steps[1].solution, { design: true });
  assert.equal(exercise.steps[1].tests[1].show, 'hidden', 'the exercise itself is unchanged');
});

test('a step may name the views it works in, and the public form lists them in that order', async () => {
  const { checkExercise, exercisePublic } = await rules;
  const { exerciseEngine } = await adapter;

  const exercise = checkExercise(exerciseFile(raw => { raw.steps[1].views = ['deployment', 'results']; }), exerciseEngine);

  assert.deepEqual(exercise.steps[1].views, ['deployment', 'results']);
  assert.deepEqual(exercisePublic(exercise).steps[1].views, ['deployment', 'results']);
  assert.equal(exercise.steps[0].views, undefined, 'a step without views has none');
});

test('a step\'s views are views the Studio has, each named once', async () => {
  assert.equal((await faultOf(raw => { raw.steps[0].views = ['canvas']; }))?.where, 'steps[0].views');
  assert.equal((await faultOf(raw => { raw.steps[0].views = ['results', 'results']; }))?.where, 'steps[0].views');
  assert.equal((await faultOf(raw => { raw.steps[0].views = 'results'; }))?.where, 'steps[0].views');
});

test('a step is found by its key', async () => {
  const { exerciseStepIndex } = await rules;
  const { exercise } = await gradingExercise();

  assert.deepEqual(['brief', 'repair', 'missing'].map(key => exerciseStepIndex(exercise, key)), [0, 1, -1]);
});
