// Crew check-ins and decisions called in (design sections 11 and 12, docs/stargazer-exercises.md "Handbook,
// check-ins and the quality sheet"; shared plan S8 and S9). A check-in is practice, not a gate: any answer lets the
// student go on, a missed check returns at each later check-in until it is right, and every check returns once more
// in the debrief. A decision called in shows what an earlier design does under a stimulus its tests never ran; it
// writes a "comes due" sheet entry and changes nothing that passed.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { beforeDocking, finishedDeadAirVoyage } = require('../../tests/helpers/stargazer-voyages.js');

const load = file => import('../../js/voidbound/' + file);

async function voyageWithCheckIns() {
  const { emptyVoyage } = await load('voyage-save.mjs');
  return {
    ...emptyVoyage(),
    checkIns: [
      { lesson: 'air', due: 'exercise-2', from: 'dead-air', answers: [] },
      { lesson: 'tactics', due: 'exercise-2', from: 'dead-air', answers: [] },
      { lesson: 'tradeoffs', due: 'debrief', from: 'dead-air', answers: [] },
    ],
  };
}

async function choiceIndex(lessonId, correct) {
  const { lessons } = await load('library-lessons.mjs');
  return lessons.find(lesson => lesson.id === lessonId).check.choices.findIndex(choice => choice.correct === correct);
}

test('checks due at an exercise are those it names and those missed before', async () => {
  const { dueCheckIns, answerCheckIn } = await load('check-ins.mjs');
  let voyage = await voyageWithCheckIns();
  assert.deepEqual(dueCheckIns(voyage, 'exercise-2').map(item => item.lesson), ['air', 'tactics']);
  assert.match(dueCheckIns(voyage, 'exercise-2')[0].check.prompt, /camera/);
  voyage = answerCheckIn(voyage, 'air', 'exercise-2', await choiceIndex('air', false));
  voyage = answerCheckIn(voyage, 'tactics', 'exercise-2', await choiceIndex('tactics', true));
  assert.deepEqual(dueCheckIns(voyage, 'exercise-2').map(item => item.lesson), ['air', 'tactics'], 'answered checks stay on the panel');
  assert.deepEqual(dueCheckIns(voyage, 'exercise-3').map(item => [item.lesson, item.returning]), [['air', true]]);
  assert.equal(dueCheckIns(voyage, 'exercise-2')[0].returning, false, 'asked where it was due, not returning');
});

test('a missed check returns at each check-in until it is right, and not after', async () => {
  const { dueCheckIns, answerCheckIn } = await load('check-ins.mjs');
  let voyage = await voyageWithCheckIns();
  const wrong = await choiceIndex('air', false);
  voyage = answerCheckIn(voyage, 'air', 'exercise-2', wrong);
  voyage = answerCheckIn(voyage, 'air', 'exercise-3', wrong);
  assert.deepEqual(dueCheckIns(voyage, 'exercise-4').map(item => item.lesson), ['air']);
  voyage = answerCheckIn(voyage, 'air', 'exercise-4', await choiceIndex('air', true));
  assert.deepEqual(dueCheckIns(voyage, 'exercise-5').map(item => item.lesson), []);
  assert.deepEqual(voyage.checkIns[0].answers.map(answer => [answer.at, answer.correct]),
    [['exercise-2', false], ['exercise-3', false], ['exercise-4', true]]);
});

test('answering keeps the voyage it was given and counts tries at one place', async () => {
  const { answerCheckIn } = await load('check-ins.mjs');
  const voyage = await voyageWithCheckIns();
  const once = answerCheckIn(voyage, 'air', 'exercise-2', await choiceIndex('air', false));
  assert.deepEqual(voyage.checkIns[0].answers, [], 'the voyage passed in is not changed');
  const twice = answerCheckIn(once, 'air', 'exercise-2', await choiceIndex('air', true));
  assert.deepEqual(twice.checkIns[0].answers, [{ at: 'exercise-2', choice: await choiceIndex('air', true), correct: true, tries: 2 }]);
});

test('any answer opens Listen', async () => {
  const { pendingCheckIns, answerCheckIn } = await load('check-ins.mjs');
  let voyage = await voyageWithCheckIns();
  const asked = { checkIns: { askedBy: 'engineer', framing: {} } };
  assert.deepEqual(pendingCheckIns(voyage, 'exercise-2', asked), [{ kind: 'check-in', text: 'answer Mara’s check-in', where: 'Listen' }]);
  voyage = answerCheckIn(voyage, 'air', 'exercise-2', await choiceIndex('air', false));
  assert.equal(pendingCheckIns(voyage, 'exercise-2', asked).length, 1, 'one check is still unanswered');
  voyage = answerCheckIn(voyage, 'tactics', 'exercise-2', await choiceIndex('tactics', false));
  assert.deepEqual(pendingCheckIns(voyage, 'exercise-2', asked), [], 'two wrong answers open Listen');
  assert.deepEqual(pendingCheckIns(voyage, 'dead-air', {}), [], 'nothing is due before the first exercise');
});

test('a registered exercise is due by its number, and the debrief asks every check once more', async () => {
  const { dueCheckIns, answerCheckIn, dueId } = await load('check-ins.mjs');
  assert.equal(dueId(2), 'exercise-2');
  let voyage = await voyageWithCheckIns();
  voyage.checkIns[0].due = 'dead-air';
  assert.deepEqual(dueCheckIns(voyage, 'dead-air').map(item => item.lesson), ['air'], 'an exercise id works as well as its number');
  voyage = answerCheckIn(voyage, 'tactics', 'exercise-2', await choiceIndex('tactics', true));
  assert.deepEqual(dueCheckIns(voyage, 'debrief').map(item => item.lesson), ['air', 'tactics', 'tradeoffs'], 'right or wrong, every check');
  voyage = answerCheckIn(voyage, 'tactics', 'debrief', await choiceIndex('tactics', true));
  assert.deepEqual(dueCheckIns(voyage, 'debrief').map(item => [item.lesson, item.answeredHere?.correct ?? null]),
    [['air', null], ['tactics', true], ['tradeoffs', null]]);
});

test('an exercise’s own checks stand beside the library’s', async () => {
  const { checkFor } = await load('check-ins.mjs');
  assert.equal(checkFor('air').title, 'Fault isolation');
  const own = { id: 'own-check', prompt: 'Which?', choices: [{ text: 'A', correct: true, feedback: 'Yes.' }, { text: 'B', correct: false, feedback: 'No.' }] };
  assert.equal(checkFor('own-check', [{ checks: [own] }]).check, own);
  assert.equal(checkFor('no-such-check'), null);
});

test('a check-in framing is at most two sentences and names no answer', async () => {
  const { exercises } = await load('exercise-registry.mjs');
  const { checkFor } = await load('check-ins.mjs');
  const contents = exercises.map(exercise => exercise.content);
  for (const content of contents) {
    for (const [lesson, framing] of Object.entries(content.checkIns?.framing ?? {})) {
      assert.ok((framing.match(/[.?!](\s|$)/g) ?? []).length <= 2, `${content.id} ${lesson}: two sentences at most`);
      for (const choice of checkFor(lesson, contents).check.choices) {
        assert.ok(!framing.includes(choice.label ?? choice.text), `${content.id} ${lesson} names the answer “${choice.label ?? choice.text}”`);
      }
    }
  }
});

test('a finished exercise is recorded, and an older save derives it from its check-ins', async () => {
  const { parseVoyage, emptyVoyage } = await load('voyage-save.mjs');
  assert.deepEqual(emptyVoyage().finished, []);
  const old = emptyVoyage();
  delete old.finished;
  old.checkIns = [{ lesson: 'air', due: 'exercise-2', from: 'dead-air', answers: [] }];
  assert.deepEqual(parseVoyage(JSON.stringify(old)).finished, ['dead-air']);
});

// ---------------------------------------------------------------- Called in

async function deadAirWith(model, optionId) {
  const voyage = await finishedDeadAirVoyage(optionId === 'active-redundancy' ? 'active' : 'passive');
  voyage.products['dead-air'].design.model = model;
  voyage.products['dead-air'].design.optionId = optionId;
  voyage.finished = ['dead-air'];
  return voyage;
}

test('Dead Air’s called-in wait follows the primary’s rail', async () => {
  const { calledInAt } = await load('called-in.mjs');
  const { loadEntries } = await load('exercise-registry.mjs');
  const { passiveDesign, activeDesign } = await load('exercises/dead-air-design.mjs');
  const entries = await loadEntries();
  const cases = [
    [passiveDesign('RailB', 'RailA'), 'passive-redundancy', '8 ticks', /took over, and the fans waited 8 ticks/],
    [passiveDesign('RailA', 'RailB'), 'passive-redundancy', '2 ticks', /runs with no spare/],
    [activeDesign('RailA', 'RailB'), 'active-redundancy', '2 ticks', /the 6 W you accepted/],
  ];
  for (const [model, optionId, value, words] of cases) {
    const [item, ...rest] = calledInAt(await deadAirWith(model, optionId), 4, entries);
    assert.deepEqual(rest, []);
    assert.equal(item.from, 'dead-air');
    assert.equal(item.label, 'Rail B failed for real');
    assert.equal(item.entry.value, value);
    assert.equal(item.entry.evidence, 'comes due');
    assert.equal(item.entry.exercise, 'Dead Air');
    assert.match(item.sentence, words);
    assert.match(item.readout.sentence, /^Rail B fails/, 'the replay is Dead Air’s own instrument');
  }
});

test('nothing is called in before the exercise that calls it, or from an unfinished exercise', async () => {
  const { calledInAt } = await load('called-in.mjs');
  const { loadEntries } = await load('exercise-registry.mjs');
  const entries = await loadEntries();
  const voyage = await finishedDeadAirVoyage();
  voyage.finished = ['dead-air'];
  assert.deepEqual(calledInAt(voyage, 2, entries), []);
  assert.deepEqual(calledInAt(voyage, 3, entries), []);
  voyage.finished = [];
  assert.deepEqual(calledInAt(voyage, 4, entries), []);
});

test('called in leaves every step state unchanged and writes its entry once', async () => {
  const { calledInAt, markSeen, pendingCalledIn } = await load('called-in.mjs');
  const { loadEntries, exercises } = await load('exercise-registry.mjs');
  const { stepStates } = await load('exercise-loop.mjs');
  const entries = await loadEntries();
  const contents = exercises.map(exercise => exercise.content);
  let voyage = await finishedDeadAirVoyage();
  voyage.finished = ['dead-air'];
  const view = { pins: new Set(['outage']) };
  const before = JSON.stringify(voyage.products);
  const states = stepStates(contents[0], voyage.products['dead-air'], view);
  const [item] = calledInAt(voyage, 4, entries);
  const at = 'last-light';
  assert.deepEqual(pendingCalledIn(voyage, at, 4, contents), [{ kind: 'called-in', text: 'read what came due from Dead Air', where: 'Listen' }]);
  voyage = markSeen(voyage, at, item);
  voyage = markSeen(voyage, at, item);
  assert.deepEqual(pendingCalledIn(voyage, at, 4, contents), []);
  assert.deepEqual(voyage.calledIn[at].seen, [item.id]);
  assert.equal(voyage.sheet.filter(entry => entry.evidence === 'comes due').length, 1);
  assert.equal(JSON.stringify(voyage.products), before);
  assert.deepEqual(stepStates(contents[0], voyage.products['dead-air'], view), states);
});

test('a called-in measurement takes under 50 ms', async () => {
  const { calledInAt } = await load('called-in.mjs');
  const { loadEntries } = await load('exercise-registry.mjs');
  const entries = await loadEntries();
  const voyage = await finishedDeadAirVoyage();
  voyage.finished = ['dead-air'];
  calledInAt(voyage, 4, entries);
  const start = performance.now();
  calledInAt(voyage, 4, entries);
  assert.ok(performance.now() - start < 50);
});

test('the Now line names whoever asks the check-ins, Sophia included', async () => {
  const { pendingCheckIns } = await import('../../js/voidbound/check-ins.mjs');
  const { exerciseById } = await import('../../js/voidbound/exercise-registry.mjs');
  const { finishedVoyage } = require('../../tests/helpers/stargazer-voyages.js');
  const voyage = await finishedVoyage('new-instrument');
  const [item] = pendingCheckIns(voyage, 'keep-watching', exerciseById('keep-watching').content);
  assert.equal(item.text, 'answer Sophia’s check-in');
});

test('every decision called in at Last Light names its exercise and the student’s decision on the quality sheet', async () => {
  const { calledInAt } = await import('../../js/voidbound/called-in.mjs');
  const { loadEntries } = await import('../../js/voidbound/exercise-registry.mjs');
  const { finishedVoyage } = require('../../tests/helpers/stargazer-voyages.js');
  const voyage = await finishedVoyage('keep-watching');
  const items = calledInAt(voyage, 4, await loadEntries());
  assert.deepEqual(items.map(item => item.entry.exercise), ['Dead Air', 'A New Instrument Before Dawn', 'Keep Watching the Star']);
  for (const item of items) assert.match(item.entry.decision, /\S/, item.id);
});

test('the camera, rail and archive consequences come from the same saved designs as the log', async () => {
  const { calledInAt, markSeen } = await load('called-in.mjs');
  const { loadEntries } = await load('exercise-registry.mjs');
  const entries = await loadEntries();
  const voyage = await beforeDocking();
  const [air, camera, archive] = calledInAt(voyage, 4, entries);
  assert.match(air.sentence, /active controller.*rail A kept sending/i);
  assert.match(air.readout.sentence, /Rail B/);
  assert.equal(air.entry.value, '2 ticks');
  assert.match(camera.entry.value, /three new optical filters.*31 minutes/);
  assert.match(camera.prediction.choices.find(choice => choice.correct).label, /three.*leave Report alone/);
  assert.match(archive.sentence, /queue of 40.*39 readings were lost/);
  assert.match(archive.entry.decision, /40 archive.*16 guidance/);
  const log = name => entries.find(entry => entry.content.id === name).logEntry(voyage.products[name]);
  const cameraLog = log('new-instrument');
  assert.match(cameraLog.trace.join(' '), /69.*70.*31/);
  assert.equal(cameraLog.sheetEntries[0].value, '69 of 70 minutes');
  assert.equal(cameraLog.sheetEntries[0].decision, camera.entry.decision);
  assert.match(log('keep-watching').design.review.decisions[0].choice, /40 archive.*16 guidance/);
  const read = markSeen(voyage, 'last-light', camera);
  assert.deepEqual(markSeen(read, 'last-light', camera).sheet.map(row => row.value), [camera.entry.value]);
});

test('a restored sheet corrects the old one-module camera report without showing unseen results', async () => {
  const { refreshedSheet } = await load('called-in.mjs');
  const { loadEntry } = await load('exercise-registry.mjs');
  const entry = await loadEntry('new-instrument');
  const voyage = await beforeDocking();
  const original = { exercise: entry.content.title, scenario: 'Replacing the optical camera', value: '1 module' };
  voyage.sheet = [{ ...original, evidence: 'counted' }, { ...original, evidence: 'comes due' }];
  assert.deepEqual(refreshedSheet(voyage, entry), voyage.sheet);
  voyage.calledIn['last-light'] = { seen: ['new-instrument:0'] };
  const [prior, due] = refreshedSheet(voyage, entry);
  assert.equal(prior.value, '1 module');
  assert.match(due.value, /three new optical filters.*31 minutes/);
});

test('restoring a default queue label preserves measurements and other decisions on the sheet', async () => {
  const { refreshedSheet } = await load('called-in.mjs');
  const { loadEntry } = await load('exercise-registry.mjs');
  const entry = await loadEntry('keep-watching');
  const voyage = await beforeDocking();
  const original = { exercise: entry.content.title, optionId: 'dispatcher-queues', evidence: 'measured',
    decision: 'The dispatcher with a queue of 64 for each consumer', value: 'Yes, longest wait 2.0 s' };
  const previous = { ...original, decision: 'Dispatcher with 80 archive places and 16 guidance places' };
  voyage.sheet = [original, previous];
  const [current, other] = refreshedSheet(voyage, entry);
  assert.match(current.decision, /40 archive.*16 guidance/);
  assert.equal(current.value, original.value);
  assert.deepEqual(other, previous);
});

test('older voyages without the original controls identify a reference design in the report and sheet', async () => {
  const { calledInAt } = await load('called-in.mjs');
  const { loadEntries } = await load('exercise-registry.mjs');
  const voyage = await beforeDocking();
  delete voyage.products['dead-air'].board.design.choices;
  delete voyage.products['new-instrument'].board.ni.ending;
  voyage.products['keep-watching'].design.model = null;
  const items = calledInAt(voyage, 4, await loadEntries());
  assert.equal(items.length, 3);
  for (const item of items) {
    assert.match(item.sentence, /Reference design/);
    assert.match(item.entry.decision, /Reference design/);
    assert.doesNotMatch(item.sentence, /your (design|record|warm spare)/i);
  }
});
