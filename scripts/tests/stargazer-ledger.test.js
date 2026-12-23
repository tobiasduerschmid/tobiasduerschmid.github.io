// Section 23 of the Stargazer exercises design: every line makes sense to the student at the moment they meet it.
// The walker (js/voidbound/student-ledger.mjs) walks each registered exercise's ledger in order, reading the words
// the game shows, and fails when a line uses a word the student has not met, asks what they cannot answer yet, or
// tells them what they are meant to find out later. Recorded lines keep their words; the rules they break are listed
// in the ledger's `recordedBreaks` for re-recording, and this test fails when that list and the lines differ.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = file => import('../../js/voidbound/' + file);

/** Every registered exercise with its ledger and what the earlier exercises carry into it. */
async function walkedExercises() {
  const { loadEntries } = await load('exercise-registry.mjs');
  const { carriedLedger } = await load('student-ledger.mjs');
  const entries = await loadEntries();
  const ledgers = await Promise.all(entries.map(entry => entry.loadLedger()));
  return Promise.all(entries.map(async (entry, index) => ({
    entry, ledger: ledgers[index], src: await ledgers[index].sources(), carried: carriedLedger(ledgers.slice(0, index)),
  })));
}

// A ledger of one exercise, with lines given as text, for the walker's own tests.
function fakeLedger({ vocabulary = [], facts = [], findings = [], moments }) {
  return {
    vocabulary, facts, findings, recordedBreaks: [], offScreen: [],
    moments: moments.map(([id, text, extra = {}]) => ({ id, where: 'here', text: () => [text], ...extra })),
    worthFindingOut: { listen: 'a', diagnose: 'b', design: 'c', decide: 'd', guard: 'e' },
  };
}
const rules = problems => problems.map(({ moment, rule }) => moment + ': ' + rule);

// ---------------------------------------------------------------- The walker

test('a term used before it is introduced is named', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const ledger = fakeLedger({
    vocabulary: [{ id: 'heartbeat', pattern: /heartbeat/i, by: 'two' }],
    moments: [['one', 'The heartbeat stops.'], ['two', 'A heartbeat is a sign of life.']],
  });
  assert.deepEqual(rules(walkProblems(ledger, {})), ['one: uses heartbeat before two']);
});

test('a discovery told early is refused', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const ledger = fakeLedger({
    findings: [{ id: 'shared-rail', pattern: /share a rail/, by: 'blocker' }],
    moments: [['listen', 'Both controllers share a rail.'], ['blocker', 'What blocks the measure?', { question: true, needs: ['x'] }]],
    facts: [{ id: 'x', kind: 'seen', by: 'listen', text: 'x' }],
  });
  assert.deepEqual(rules(walkProblems(ledger, {})), ['listen: gives away shared-rail']);
});

test('a question answered by what was just shown is a look-up, and one that needs nothing is named', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const ledger = fakeLedger({
    facts: [{ id: 'x', kind: 'seen', by: 'ask', text: 'x' }],
    moments: [['ask', 'What did you see?', { question: true, needs: ['x'] }], ['guess', 'Which is it?', { question: true }]],
  });
  assert.deepEqual(rules(walkProblems(ledger, {})), ['ask: asks before x (ask)', 'guess: is a question that names nothing it needs']);
});

test('a fact or a term an earlier exercise holds is carried into the next', async () => {
  const { walkProblems, carriedLedger, ledgerAt, ledgerProblems } = await load('student-ledger.mjs');
  const first = fakeLedger({ facts: [{ id: 'coast', kind: 'told', by: 'one', text: 'The fans coast.' }],
    vocabulary: [{ id: 'tick', pattern: /tick/, by: 'one' }], moments: [['one', 'The fans coast for ten ticks.']] });
  const second = fakeLedger({ vocabulary: [{ id: 'tick', pattern: /tick/, by: 'carried' }],
    moments: [['start', 'How many ticks do they coast?', { question: true, needs: ['coast'] }]] });
  const carried = carriedLedger([first]);
  assert.deepEqual(walkProblems(second, {}, carried), []);
  assert.deepEqual(ledgerProblems(second, carried), []);
  assert.deepEqual(ledgerProblems(second), ['tick is carried, but no earlier exercise holds it']);
  assert.deepEqual(ledgerAt(second, 'start', carried).told, ['The fans coast.']);
});

test('every text in the content is walked or listed as off screen', async () => {
  const { unwalkedTexts, textRefs } = await load('student-ledger.mjs');
  const content = {
    diagnose: { prediction: { choices: [{ label: 'It stops at once.', feedback: 'The fans coast for ten ticks first.' }] } },
    guard: { patchText: ({ rail }) => 'I started the spare on rail ' + rail + '.' }, sampleWords: { rail: 'A' }, id: 'x',
  };
  assert.deepEqual(textRefs(content).map(ref => ref.path), ['diagnose.prediction.choices.0.label', 'diagnose.prediction.choices.0.feedback', 'guard.patchText()']);
  const ledger = fakeLedger({ moments: [['one', 'It stops at once.']] });
  assert.deepEqual(unwalkedTexts(content, ledger, {}), ['diagnose.prediction.choices.0.feedback', 'guard.patchText()']);
  ledger.offScreen = [{ text: 'The fans coast for ten ticks first.', why: 'never shown' }];
  assert.deepEqual(unwalkedTexts(content, ledger, {}), ['guard.patchText()']);
});

test('a ledger names each step’s thing worth finding out, and every moment once', async () => {
  const { ledgerProblems } = await load('student-ledger.mjs');
  const ledger = fakeLedger({ moments: [['one', 'a'], ['one', 'b']], vocabulary: [{ id: 'w', pattern: /w/, by: 'later' }] });
  delete ledger.worthFindingOut.guard;
  assert.deepEqual(ledgerProblems(ledger), ['moment one appears more than once', 'w arrives at later, which is no moment', 'the guard step names nothing worth finding out']);
});

// ---------------------------------------------------------------- Every registered exercise

test('every exercise’s ledger is sound', async () => {
  for (const { entry, ledger, carried } of await walkedExercises()) assert.deepEqual((await load('student-ledger.mjs')).ledgerProblems(ledger, carried), [], entry.content.id);
});

test('every line the student reads in each exercise fits what they hold at that moment', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  for (const { entry, ledger, src, carried } of await walkedExercises()) {
    assert.deepEqual(rules(walkProblems(ledger, src, carried).filter(problem => !problem.recorded)), [], entry.content.id);
  }
});

test('the recorded lines that break a rule are exactly the ones listed for re-recording', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  for (const { entry, ledger, src, carried } of await walkedExercises()) {
    const found = rules(walkProblems(ledger, src, carried).filter(problem => problem.recorded));
    assert.deepEqual(found, ledger.recordedBreaks.map(({ moment, rule }) => moment + ': ' + rule), entry.content.id);
  }
});

test('every text of each exercise is walked or listed as off screen', async () => {
  const { unwalkedTexts } = await load('student-ledger.mjs');
  for (const { entry, ledger, src } of await walkedExercises()) assert.deepEqual(unwalkedTexts(entry.content, ledger, src), [], entry.content.id);
});

test('the walk catches a line in Dead Air that uses a word too early or gives a finding away', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const { ledger, src } = (await walkedExercises()).find(item => item.entry.content.id === 'dead-air');
  const early = 'Watch the warm spare: both controllers lost power with rail A.';
  const changed = { ...ledger, moments: ledger.moments.map(moment => moment.id === 'loop-hello' ? { ...moment, text: () => [early] } : moment) };
  const found = rules(walkProblems(changed, src)).filter(rule => rule.startsWith('loop-hello'));
  assert.ok(found.some(rule => /uses \S+ before/.test(rule)), 'a word met later is caught');
  assert.ok(found.includes('loop-hello: gives away both-lost-power'), 'a finding said early is caught');
});

test('Dead Air’s ledger says what the student knows, was told, has seen and has done at a moment', async () => {
  const { ledgerAt } = await load('student-ledger.mjs');
  const { ledger } = (await walkedExercises()).find(item => item.entry.content.id === 'dead-air');
  const atPick = ledgerAt(ledger, 'where-pick');
  assert.ok(atPick.terms.includes('rail-a') && !atPick.terms.includes('single-point'));
  assert.ok(atPick.told.some(text => /wakes the warm spare/.test(text)));
  assert.ok(atPick.seen.some(text => /air stopped/.test(text)));
  assert.ok(atPick.done.some(text => /pointed at/.test(text)));
  assert.equal(ledgerAt(ledger, 'bridge-line').done.length, 0);
});

// Parked (design section 25): Dead Air plays on the board, not as five places. This and the next test walk the
// places' ledger (dead-air-ledger.mjs), which stays in the repository unused; stargazer-board.test.js checks the board.
test.skip('in Dead Air, a picture shown before the beat it belongs to is caught', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const { ledger, src } = (await walkedExercises()).find(item => item.entry.content.id === 'dead-air');
  const pictures = ledger.findings.filter(finding => finding.id.startsWith('picture-'));
  assert.equal(pictures.length, 9);
  for (const picture of pictures) {
    // The description of the picture, shown on arrival on the bridge, before its background's moment.
    const description = picture.pattern.source.replace(/\\(.)/g, '$1');
    const early = { ...ledger, moments: ledger.moments.map(moment => moment.id === 'bridge-arrival' ? { ...moment, text: () => [description] } : moment) };
    const found = rules(walkProblems(early, src)).filter(rule => rule.startsWith('bridge-arrival'));
    assert.ok(found.includes('bridge-arrival: gives away ' + picture.id), picture.id + ' ' + found.join('; '));
  }
});

test.skip('in Dead Air, nothing says both controllers lost power or share anything before engineering’s breakers', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const { ledger, src } = (await walkedExercises()).find(item => item.entry.content.id === 'dead-air');
  const early = rules(walkProblems(ledger, src)).filter(rule => rule.endsWith('gives away both-lost-power'));
  // The mission line was re-recorded without naming the controllers, so no line says it before the breakers.
  assert.deepEqual(early, []);
  for (const line of ['Both oxygen controllers stopped when rail A tripped.', 'The two controllers share rail A.']) {
    const told = { ...ledger, moments: ledger.moments.map(moment => moment.id === 'engineering-arrival' ? { ...moment, text: () => [line] } : moment) };
    assert.ok(rules(walkProblems(told, src)).includes('engineering-arrival: gives away both-lost-power'), line);
  }
});
