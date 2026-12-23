const assert = require('node:assert/strict');
const test = require('node:test');
const { changed, exerciseFile, gradingExercise, engineRuns } = require('./helpers/architecture-studio-exercise.js');

const hosting = import('../../js/architecture-studio/exercise-host.mjs');
const versions = import('../../js/architecture-studio/project-versions.mjs');

const quickGrader = design => changed(design, copy => {
  copy.types.find(type => type.id === 'Grader').handlers[0].outcomes[0].durationMs = 20;
});
const moreLanes = design => changed(design, copy => { copy.hosts[1].slots = 64; });

/**
 * The editor as the exercise host sees it, in memory: a project of versions whose open design can be edited (`edit`),
 * can get results (`showResults`), and counts the changes that affect a run (`revision`).
 */
async function fakeSeam(design) {
  const { projectOf, openEntry, addVersion } = await versions;
  const listeners = {};
  const seam = {
    versions: projectOf(structuredClone(design)), revisionCount: 0, state: 'none', saves: 0, opened: [], shown: 'topology',
    flush() {},
    project: () => seam.versions,
    design: () => openEntry(seam.versions).design,
    revision: () => seam.revisionCount,
    runState: () => seam.state,
    onChange(listener) { listeners.change = listener; },
    onEvidence(listener) { listeners.evidence = listener; },
    openView(view) { seam.opened.push(view); },
    view: () => seam.shown,
    save() { seam.saves += 1; },
    replaceProject(next) {
      seam.versions = next;
      seam.revisionCount += 1;
      seam.state = 'none';
      listeners.change?.();
      return true;
    },
    addVersion(name, added) { seam.versions = addVersion(seam.versions, { name, design: added }).project; },
    // What a student does.
    edit(next) {
      seam.versions = projectOf(next);
      seam.revisionCount += 1;
      seam.state = seam.state === 'none' ? 'none' : 'stale';
      listeners.change?.();
    },
    // The student opens another view: the editor reports it as a change that leaves the revision as it was.
    showView(view) {
      seam.shown = view;
      listeners.change?.();
    },
    showResults() {
      seam.state = 'current';
      listeners.evidence?.();
    },
  };
  return seam;
}

/** An exercise host on the fixture exercise, with its seam and its session. */
async function hosted({ file, confirm = async () => true, runDesigns, stored } = {}) {
  const { createExerciseHost, exerciseSession } = await hosting;
  const { exercise } = await gradingExercise(file);
  const session = exerciseSession(exercise);
  if (stored) session.decode(stored);
  const seam = await fakeSeam(exercise.start.design);
  const host = createExerciseHost(seam, exercise, { session, confirm, runDesigns: runDesigns ?? await engineRuns() });
  return { host, seam, session, exercise };
}

const rowStatuses = rows => rows.map(row => [row.id, row.status]);

test('a page without an exercise has none', async () => {
  const { readPageExercise } = await hosting;

  assert.equal(readPageExercise({ dataset: {}, querySelector: () => null }, ''), null);
});

test('a page reads its exercise from its data block', async () => {
  const { readPageExercise } = await hosting;
  const page = { dataset: { studioExercise: 'grading-night' }, querySelector: () => ({ textContent: JSON.stringify(exerciseFile()) }) };

  const { exercise, fault } = readPageExercise(page, '');

  assert.equal(fault, undefined);
  assert.deepEqual([exercise.id, exercise.instructor, exercise.steps.length], ['grading-night', false, 2]);
  assert.equal(readPageExercise(page, '?instructor-mode=true').exercise.instructor, true);
});

test('a page whose exercise file is faulty says where, and has no exercise', async () => {
  const { readPageExercise } = await hosting;
  const pageWith = raw => ({ dataset: { studioExercise: 'grading-night' }, querySelector: () => ({ textContent: JSON.stringify(raw) }) });

  assert.deepEqual(readPageExercise(pageWith(exerciseFile(raw => { delete raw.title; })), ''),
    { fault: 'title: Give the exercise a title.' });
  assert.match(readPageExercise(pageWith(exerciseFile(raw => { raw.id = 'another-night'; })), '').fault, /^id: /);
  assert.match(readPageExercise({ dataset: { studioExercise: 'grading-night' }, querySelector: () => ({ textContent: '{' }) }, '').fault, /\S/);
});

test('the host shows the panel the public form of the exercise', async () => {
  const { host } = await hosted();

  assert.deepEqual(host.exercise.steps.map(step => step.key), ['brief', 'repair']);
  assert.equal(JSON.stringify(host.exercise).includes('97.5'), false);
});

test('testing a step gives its listed rows and a summary, and records the run', async () => {
  const { host, seam } = await hosted();
  host.lockPrediction('brief', 0);

  const outcome = await host.test('repair');

  assert.deepEqual(rowStatuses(outcome.rows), [['fast', 'passed'], ['busy-graded', 'not-yet']]);
  assert.equal(outcome.summary.text, '1 of 2 tests passed.');
  assert.deepEqual(host.progress().tests.repair, { passed: false, stale: false, rows: [{ id: 'fast', status: 'passed' }, { id: 'busy-graded', status: 'not-yet' }] });
  assert.ok(seam.saves >= 2, 'the prediction and the test run were saved');
});

test('a repaired design passes, and the credit stays when a later design fails', async () => {
  const { host, seam, exercise } = await hosted();

  seam.edit(quickGrader(exercise.start.design));
  assert.equal((await host.test('repair')).summary.allPassed, true);
  seam.edit(exercise.start.design);
  assert.equal((await host.test('repair')).summary.allPassed, false);

  assert.equal(host.progress().tests.repair.passed, true);
});

test('results of a design that changed while it was tested are discarded', async () => {
  const engine = await engineRuns();
  let seam;
  const { host, seam: made, exercise } = await hosted({
    runDesigns: async designs => {
      seam.edit(quickGrader(exercise.start.design));
      return engine(designs);
    },
  });
  seam = made;

  assert.deepEqual(await host.test('repair'), { discarded: true });
  assert.equal(host.progress().tests.repair, undefined);
});

test('a second test run started while one is under way is not started', async () => {
  const engine = await engineRuns();
  let release;
  const { host } = await hosted({ runDesigns: designs => new Promise(resolve => { release = () => resolve(engine(designs)); }) });

  const first = host.test('repair');
  const second = await host.test('repair');
  release();

  assert.deepEqual(second, { busy: true });
  assert.equal((await first).rows.length, 2);
});

test('a design that cannot be tested gives rows that say why, and nothing throws', async () => {
  const { host, seam, exercise } = await hosted();

  seam.edit(moreLanes(exercise.start.design));
  const { rows, summary } = await host.test('repair');

  assert.deepEqual(rows.map(row => [row.status, row.reason]), Array(2).fill(['could-not-run', 'Given by the exercise: the devices cannot be changed here.']));
  assert.equal(summary.allPassed, false);
});

test('a runner that fails gives rows that could not run', async () => {
  const { host } = await hosted({ runDesigns: async designs => designs.map(() => ({ error: 'The simulation took too long.' })) });

  const { rows } = await host.test('repair');

  assert.deepEqual(rows.map(row => row.reason), ['The simulation took too long.', 'The simulation took too long.']);
});

test('test results are from an earlier design once a change affects a run', async () => {
  const { host, seam, exercise } = await hosted();
  let updates = 0;
  host.onUpdate(() => { updates += 1; });
  await host.test('repair');
  const afterTest = updates;

  assert.equal(host.lastTest('repair').stale, false);
  seam.edit(quickGrader(exercise.start.design));

  assert.equal(host.lastTest('repair').stale, true);
  assert.equal(host.progress().tests.repair.stale, true);
  assert.ok(updates > afterTest, 'the panel hears of it');
});

test('after a reload the last test run shows its verdicts without measures', async () => {
  const { exerciseSession } = await hosting;
  const { host, seam, session, exercise } = await hosted();
  await host.test('repair');
  const stored = session.encode(seam.project());

  const later = exerciseSession(exercise);
  later.decode(stored);
  const { createExerciseHost } = await hosting;
  const reloaded = createExerciseHost(await fakeSeam(exercise.start.design), exercise, { session: later, confirm: async () => true, runDesigns: await engineRuns() });

  assert.deepEqual(reloaded.lastTest('repair').rows, [
    { id: 'fast', kind: 'modeled', show: 'measure', scenario: 'fast', status: 'passed', hints: [] },
    { id: 'busy-graded', kind: 'further', show: 'verdict', status: 'not-yet', hints: [] },
  ]);
  assert.equal(reloaded.lastTest('repair').summary.text, '1 of 2 tests passed.');
  assert.equal(reloaded.lastTest('brief'), null);
});

test('a prediction is resolved by results that come after it was locked in', async () => {
  const { host, seam } = await hosted();

  seam.showResults();
  host.lockPrediction('brief', 1);
  assert.equal(host.progress().ran.brief, undefined, 'results from before the prediction do not resolve it');
  seam.showResults();

  assert.deepEqual([host.progress().predictions.brief, host.progress().ran.brief], [1, true]);
});

test('a prediction locked in before a reload is resolved by the next results', async () => {
  const { createExerciseHost, exerciseSession } = await hosting;
  const { host, seam, session, exercise } = await hosted();
  host.lockPrediction('brief', 1);
  const stored = session.encode(seam.project());

  const later = exerciseSession(exercise);
  later.decode(stored);
  const laterSeam = await fakeSeam(exercise.start.design);
  const reloaded = createExerciseHost(laterSeam, exercise, { session: later, confirm: async () => true, runDesigns: await engineRuns() });
  assert.equal(reloaded.progress().ran.brief, undefined, 'nothing has run since the prediction');
  laterSeam.showResults();

  assert.deepEqual([reloaded.progress().predictions.brief, reloaded.progress().ran.brief], [1, true]);
});

test('a prediction still waits for results after the given design is put back', async () => {
  const { host, seam } = await hosted();
  host.lockPrediction('brief', 0);

  assert.equal(await host.putGivenBack(), true);
  assert.equal(host.progress().ran.brief, undefined);
  seam.showResults();

  assert.deepEqual([host.progress().predictions.brief, host.progress().ran.brief], [0, true]);
});

test('the panel hears when another view opens, and knows it by the exercise file\'s name', async () => {
  const { host, seam } = await hosted();
  let heard = 0;
  host.onUpdate(() => { heard += 1; });

  assert.equal(host.currentView(), 'architecture');
  seam.showView('deployment-diagram');

  assert.equal(heard, 1);
  assert.equal(host.currentView(), 'deployment');
  host.openView('results');
  assert.deepEqual(seam.opened, ['results']);
});

test('a step opens only when the steps before it are done', async () => {
  const { host } = await hosted();

  assert.equal(host.open(1), false);
  assert.equal(host.progress().step, 0);
  assert.equal(host.lockReason(0), 'Lock in your prediction to continue.');
  host.lockPrediction('brief', 0);

  assert.equal(host.open(1), true);
  assert.equal(host.progress().step, 1);
});

test('for an instructor every step is open, and nothing is saved', async () => {
  const { createExerciseHost, memorySession } = await hosting;
  const { forInstructor } = await import('../../js/architecture-studio/exercise-spec.mjs');
  const { exercise } = await gradingExercise();
  const seam = await fakeSeam(exercise.start.design);
  const host = createExerciseHost(seam, forInstructor(exercise), { session: memorySession(), confirm: async () => true, runDesigns: await engineRuns() });

  assert.equal(host.open(1), true);
  assert.equal(host.instructor, true);
  assert.equal((await host.test('repair')).rows[1].target, 'Requests on time ≥ 97.5 % within 60000 ms');
});

test('an instructor adds a step\'s solution as a version', async () => {
  const { createExerciseHost, memorySession } = await hosting;
  const { forInstructor } = await import('../../js/architecture-studio/exercise-spec.mjs');
  const { exercise } = await gradingExercise();
  const seam = await fakeSeam(exercise.start.design);
  const host = createExerciseHost(seam, forInstructor(exercise), { session: memorySession(), confirm: async () => true, runDesigns: await engineRuns() });

  host.addSolution('repair');

  assert.deepEqual(seam.project().versions.map(version => version.name), ['main', 'solution']);
});

test('putting the given design back keeps the answers', async () => {
  const { host, seam, exercise } = await hosted();
  host.lockPrediction('brief', 0);
  seam.edit(quickGrader(exercise.start.design));

  assert.equal(await host.putGivenBack(), true);

  assert.deepEqual(seam.design(), exercise.start.design);
  assert.equal(host.progress().predictions.brief, 0);
});

test('starting over clears the design and the answers', async () => {
  const { host, seam, exercise } = await hosted();
  host.lockPrediction('brief', 0);
  host.open(1);
  seam.edit(quickGrader(exercise.start.design));

  assert.equal(await host.startOver(), true);

  assert.deepEqual(seam.design(), exercise.start.design);
  assert.deepEqual([host.progress().step, host.progress().predictions], [0, {}]);
});

test('a reset the student does not confirm changes nothing', async () => {
  const { host, seam, exercise } = await hosted({ confirm: async () => false });
  host.lockPrediction('brief', 0);
  const edited = quickGrader(exercise.start.design);
  seam.edit(edited);

  assert.deepEqual([await host.putGivenBack(), await host.startOver()], [false, false]);

  assert.deepEqual(seam.design(), edited);
  assert.equal(host.progress().predictions.brief, 0);
});

test('a saved exercise is read back with its design and its progress', async () => {
  const { exerciseSession } = await hosting;
  const { projectOf } = await versions;
  const { host, session, exercise } = await hosted();
  host.lockPrediction('brief', 1);
  const design = quickGrader(exercise.start.design);

  const later = exerciseSession(exercise);
  const read = later.decode(session.encode(projectOf(design)));

  assert.deepEqual(read.project.versions[0].design.types, design.types);
  assert.equal(read.notice, undefined);
  assert.equal(later.progress().predictions.brief, 1);
  assert.equal(later.earlier(), null);
});

test('a saved design that no longer fits the exercise gives way to the given design and stays downloadable', async () => {
  const { exerciseSession } = await hosting;
  const { projectOf, printProjectDsl } = await versions;
  const { host, session, exercise } = await hosted();
  host.lockPrediction('brief', 1);
  const unfit = projectOf(moreLanes(exercise.start.design));

  const later = exerciseSession(exercise);
  const read = later.decode(session.encode(unfit));

  assert.deepEqual(read.project.versions[0].design, exercise.start.design);
  assert.match(read.notice, /given design is open/);
  assert.equal(later.earlier(), printProjectDsl(unfit));
  assert.equal(later.progress().predictions.brief, 1, 'the answers are kept');
});

test('an entry saved under another version of the exercise file starts over and stays downloadable', async () => {
  const { exerciseSession } = await hosting;
  const { printProjectDsl } = await versions;
  const { host, seam, session } = await hosted();
  host.lockPrediction('brief', 1);
  const stored = session.encode(seam.project());
  const { exercise: revised } = await gradingExercise(raw => { raw.version = 2; });

  const later = exerciseSession(revised);
  const read = later.decode(stored);

  assert.deepEqual(read.project.versions[0].design, revised.start.design);
  assert.match(read.notice, /has changed since you last worked on it/);
  assert.equal(later.earlier(), printProjectDsl(seam.project()));
  assert.deepEqual(later.progress().predictions, {}, 'answers given to another version are not kept');
});

test('a saved entry that cannot be read is refused and stays downloadable', async () => {
  const { exerciseSession } = await hosting;
  const { exercise } = await gradingExercise();
  const session = exerciseSession(exercise);

  assert.throws(() => session.decode('{"v":1,"version":1,"project":"System {","progress":{}}'));
  assert.equal(session.earlier(), 'System {');
  assert.throws(() => session.decode('not an entry'));
  assert.equal(session.earlier(), 'not an entry');
});

test('an entry whose design text cannot be read keeps the answers it holds', async () => {
  const { exerciseSession } = await hosting;
  const { exercise } = await gradingExercise();
  const session = exerciseSession(exercise);
  const entry = { v: 1, version: exercise.version, project: 'System {', progress: { predictions: { brief: 1 } } };

  assert.throws(() => session.decode(JSON.stringify(entry)));

  assert.equal(session.earlier(), 'System {');
  assert.equal(session.progress().predictions.brief, 1);
});
