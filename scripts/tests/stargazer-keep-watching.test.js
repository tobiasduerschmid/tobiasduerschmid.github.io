// Exercise 3, Keep Watching the Star, without a browser: its designs and how they are recognised, the stream
// measurement from Architecture Studio runs, the quality impact table, the stream readout, the entry's contract,
// Guard's checks and the student's ledger. Every number below was read from a Studio run of the design it names
// (docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md, E3.3).
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = file => import('../../js/voidbound/' + file);
const designs = load('exercises/keep-watching-design.mjs');
const measuring = load('measure-stream.mjs');
const studio = import('../../js/architecture-studio/analysis.mjs');

const built = async id => {
  const { options, startingDesign, waitingBroker } = await designs;
  if (id === 'waiting-broker') return waitingBroker(startingDesign());
  return options.find(option => option.id === id).build(startingDesign());
};
const stall = async id => (await measuring).measure(await built(id), { stimulusId: 'stall' });

// ---------------------------------------------------------------- E3.1 Starting design

test('the starting design validates for a run and its call–return claim passes the style check', async () => {
  const { startingDesign, recognise } = await designs;
  const { validateArchitecture, evaluateStyleClaim } = await studio;
  const design = startingDesign();
  assert.deepEqual(validateArchitecture(design, { forRun: true }), []);
  assert.deepEqual(design.styleClaims.map(claim => claim.profile), ['call-return']);
  assert.deepEqual(evaluateStyleClaim(design, design.styleClaims[0]), []);
  assert.equal(recognise(design).optionId, 'as-found');
  // The student sees one periodic workload of readings and the recalibration.
  assert.deepEqual(design.workloads.map(workload => workload.id), ['readings', 'recalibrate']);
});

test('the run splits the readings into 30 windows of 200 ms, within the Studio’s 32 workloads', async () => {
  const { startingDesign, windowed } = await designs;
  const { validateArchitecture } = await studio;
  const split = windowed(startingDesign());
  const windows = split.workloads.filter(workload => workload.id !== 'recalibrate');
  assert.equal(windows.length, 30);
  assert.deepEqual([windows[0].id, windows.at(-1).id], ['r0', 'r5800']);
  assert.deepEqual(validateArchitecture(split, { forRun: true }), []);
});

// ---------------------------------------------------------------- E3.2 Named designs and recognition

test('every named option is recognised; a changed fixed part is named', async () => {
  const { options, startingDesign, recognise } = await designs;
  for (const option of options) assert.equal(recognise(option.build(startingDesign())).optionId, option.id, option.id);
  const faster = startingDesign();
  faster.types.find(type => type.id === 'Guidance').handlers[0].outcomes[0].durationMs = 5;
  assert.deepEqual(recognise(faster), {
    optionId: null,
    fixedPart: 'Keep Watching the Star keeps the collector’s rate, the archive’s recalibration and every service time as Mara measured them.',
  });
  const edits = {
    'the collector faster': d => { d.workloads[0].intervalMs = 25; },
    'no recalibration': d => { d.workloads.pop(); },
    'a component removed': d => { d.instances = d.instances.filter(item => item.id !== 'guidance'); },
    'the dispatcher’s inbox shrunk': d => { d.instances.find(item => item.id === 'dispatcher').queue = 8; },
    'the archive moved to another computer': d => { d.hosts.push({ ...d.hosts[0], id: 'Spare' }); d.instances.find(item => item.id === 'archive').host = 'Spare'; },
  };
  for (const [name, edit] of Object.entries(edits)) {
    const design = startingDesign();
    edit(design);
    const result = recognise(design);
    assert.equal(result.optionId, null, name);
    assert.match(result.fixedPart, /^Keep Watching the Star keeps /, name);
  }
  for (const design of [null, {}, { instances: [] }]) assert.match(recognise(design).fixedPart, /^Keep Watching the Star keeps /);
});

test('a dispatcher whose consumers are reached in two different ways is no named design', async () => {
  const { startingDesign, recognise, options } = await designs;
  const queues = options.find(option => option.id === 'dispatcher-queues').build(startingDesign());
  // Guidance through its queue, the archive called again.
  const mixed = structuredClone(queues);
  mixed.connectorInstances = mixed.connectorInstances.filter(item => !item.attachments.some(a => a.endpoint === 'archive.store'));
  mixed.connections.push({ id: 'a', from: 'dispatcher.archive', to: 'archive.store', mode: 'call', delayMs: 0 });
  const result = recognise(mixed);
  assert.equal(result.optionId, null);
  assert.match(result.fixedPart, /both consumers/);
});

test('Kite’s patch is the waiting broker whatever the student built', async () => {
  const { options, startingDesign, kitePatch, feeds } = await designs;
  for (const id of ['publish-subscribe', 'dispatcher-queues']) {
    const patch = kitePatch(options.find(option => option.id === id).build(startingDesign()));
    const { archive, guidance } = feeds(patch.design);
    assert.deepEqual([archive.kind, archive.capacity, archive.whenFull, archive.from], ['message-queue', 16, 'block', 'broker.archive'], id);
    assert.deepEqual([guidance.capacity, guidance.whenFull], [64, 'block'], id);
    assert.deepEqual(patch.consumers, ['archive', 'guidance']);
  }
});

test('the Studio’s publish–subscribe check passes publish–subscribe and rejects the broker that waits', async () => {
  const { evaluateStyleClaim } = await studio;
  const { withStyleClaim, claimedStyle } = await designs;
  // The student claims the style of a design they build; the named designs come without a claim.
  assert.deepEqual((await built('publish-subscribe')).styleClaims, []);
  const pubsub = withStyleClaim(await built('publish-subscribe'), 'publish-subscribe');
  const broker = await built('waiting-broker');
  assert.deepEqual(evaluateStyleClaim(pubsub, pubsub.styleClaims[0]), []);
  assert.deepEqual(claimedStyle(pubsub), { profile: 'publish-subscribe', problems: 0 });
  const queues = withStyleClaim(await built('dispatcher-queues'), 'asynchronous-messaging');
  assert.deepEqual(claimedStyle(queues), { profile: 'asynchronous-messaging', problems: 0 });
  assert.ok(claimedStyle(withStyleClaim(await built('dispatcher-queues'), 'call-return')).problems > 0);
  // Kite claims publish–subscribe for his broker; the check reads the queues that wait and disagrees.
  assert.deepEqual(broker.styleClaims.map(claim => claim.profile), ['publish-subscribe']);
  const rules = evaluateStyleClaim(broker, broker.styleClaims[0]).map(violation => violation.ruleId);
  assert.ok(rules.includes('channel-bindings'), rules.join());
});

// ---------------------------------------------------------------- E3.3 Measurement, from Studio runs

test('as found, the archive’s stall reaches guidance through the dispatcher’s call', async () => {
  const m = await stall('as-found');
  assert.equal(m.worstAgeMs, 2010);
  assert.equal(m.worstArchiveDelayMs, 2000);
  assert.equal(m.missingArchive, 0);
  assert.equal(m.missingGuidance, 0);
  assert.equal(m.firstStaleWindowMs, 1000);
  assert.equal(m.windows.length, 30);
});

test('reordering the dispatcher’s calls saves only the first reading of the stall', async () => {
  const m = await stall('reordered');
  assert.equal(m.worstAgeMs, 1985);
  assert.equal(m.worstArchiveDelayMs, 2025);
  assert.equal(m.firstStaleWindowMs, 1000);
});

test('publish–subscribe keeps guidance fresh and the archive complete through the stall', async () => {
  const m = await stall('publish-subscribe');
  assert.equal(m.worstAgeMs, 10);
  assert.equal(m.gapBoundMs, 50);
  assert.equal(m.worstArchiveDelayMs, 2000);
  assert.equal(m.missingArchive, 0);
  assert.equal(m.firstStaleWindowMs, null);
  assert.equal(m.windows.find(window => window.atMs === 5000).archiveDelayMs, 25);
});

test('the waiting broker lets guidance go stale', async () => {
  const m = await stall('waiting-broker');
  assert.equal(m.worstAgeMs, 1135);
  assert.equal(m.firstStaleWindowMs, 1800);
  assert.equal(m.missingArchive, 0);
  assert.equal(m.worstArchiveDelayMs, 2000);
});

// The plan said 1850 (0.85 s). The Studio stores the reading captured at second 1 before the recalibration starts,
// so the archive stalls from 1025 ms; its queue of 16 and its own waiting place then fill with the readings from
// 1050 to 1850, and the reading at 1900 is the first the broker holds back. Its age, 3035 − 1900 = 1135 ms, is the
// worst age the windowed run reports, so both runs agree.
test('the broker’s archive queue fills about 0.9 s into the stall: the first reading guidance gets late', async () => {
  const { queueFullAtMs } = await measuring;
  assert.equal(queueFullAtMs(await built('waiting-broker')), 1900);
  assert.equal(queueFullAtMs(await built('publish-subscribe')), null);
});

test('meetsCard holds for exactly publish–subscribe and the dispatcher’s own queues', async () => {
  const { options, startingDesign } = await designs;
  const { measureAll, meetsCard } = await measuring;
  const passing = options.filter(option => meetsCard(measureAll(option.build(startingDesign())))).map(option => option.id);
  assert.deepEqual(passing, ['publish-subscribe', 'dispatcher-queues']);
});

test('a run with no stall fails none of the named designs', async () => {
  const { options, startingDesign } = await designs;
  const { measure, meetsMeasure } = await measuring;
  for (const option of options) assert.equal(meetsMeasure(measure(option.build(startingDesign()), { stimulusId: 'calm' })), true, option.id);
});

test('a four-second stall overflows the queues of 64 and the queues that wait let guidance go stale', async () => {
  const { measure } = await measuring;
  const long = async id => measure(await built(id), { stimulusId: 'long-stall' });
  const pubsub = await long('publish-subscribe');
  assert.deepEqual([pubsub.missingArchive, pubsub.worstAgeMs], [16, 10]);
  assert.equal((await long('dispatcher-queues')).missingArchive, 15);
  const { startingDesign, withQueues } = await designs;
  const blocking = measure(withQueues(startingDesign(), { archive: 64, guidance: 64, overflow: 'block' }), { stimulusId: 'long-stall' });
  assert.deepEqual([blocking.missingArchive, blocking.worstAgeMs], [0, 735]);
});

test('one measurement of every card stimulus takes under 50 ms after a warm-up run', async () => {
  const { measureAll } = await measuring;
  const design = await built('publish-subscribe');
  measureAll(design);
  const started = performance.now();
  measureAll(design);
  assert.ok(performance.now() - started < 50);
});

// ---------------------------------------------------------------- E3.4 Table

test('adding a third consumer edits the dispatcher in call-and-return and no existing component in publish–subscribe', async () => {
  const { existingComponentsEdited } = await designs;
  const counts = {};
  for (const id of ['as-found', 'reordered', 'publish-subscribe', 'dispatcher-queues', 'waiting-broker']) counts[id] = existingComponentsEdited(await built(id));
  // The broker is a dispatcher by another name: a third consumer edits it too.
  assert.deepEqual(counts, {
    'as-found': ['Dispatcher'], reordered: ['Dispatcher'], 'publish-subscribe': [],
    'dispatcher-queues': ['Dispatcher'], 'waiting-broker': ['Broker'],
  });
});

test('the quality impact table measures freshness and completeness and counts the third consumer', async () => {
  const { entry } = await load('exercises/keep-watching-entry.mjs');
  const { qualityTable } = await load('quality-table.mjs');
  // The student predicts the counted cell of their own row before the table shows it.
  const hidden = qualityTable(entry, 'publish-subscribe', { decide: { predictions: {} } });
  assert.deepEqual(hidden.pending, ['third-consumer']);
  assert.equal(hidden.rows.find(item => item.isYours).cells[2].hidden, true);
  const predicted = { decide: { predictions: { 'third-consumer': { choice: 'none', correct: true } } } };
  const table = qualityTable(entry, 'publish-subscribe', predicted);
  assert.equal(entry.content.table.columns[2].predict.correct('publish-subscribe'), 'none');
  assert.equal(entry.content.table.columns[2].predict.correct('dispatcher-queues'), 'one');
  const row = id => table.rows.find(item => item.optionId === id).cells.map(cell => cell.value);
  assert.deepEqual(table.columns.map(column => column.evidence), ['measured', 'measured', 'counted']);
  assert.deepEqual(row('as-found'), ['No, oldest reading 2010 ms, gap at most 2025 ms.', 'Yes, longest wait 2.0 s', '1 existing component edited']);
  assert.deepEqual(row('publish-subscribe'), ['Yes, oldest reading 10 ms, gap at most 50 ms.', 'Yes, longest wait 2.0 s', 'No existing component edited']);
  assert.deepEqual(row('dispatcher-queues'), ['Yes, oldest reading 10 ms, gap at most 50 ms.', 'Yes, longest wait 2.0 s', '1 existing component edited']);
  // Kite's waiting broker is Guard's patch, not a row: showing it in Decide would give away what Guard finds.
  assert.deepEqual(table.rows.map(item => item.optionId), ['as-found', 'reordered', 'publish-subscribe', 'dispatcher-queues']);
  assert.deepEqual(table.rows.filter(item => item.meetsCard).map(item => item.optionId), ['publish-subscribe', 'dispatcher-queues']);
});

test('the decision and sheet use the two queue sizes the student tested and the record explains overflow', async () => {
  const { entry } = await load('exercises/keep-watching-entry.mjs');
  const { qualityTable, sheetEntriesFor } = await load('quality-table.mjs');
  const { draftRecord } = await load('decision-record.mjs');
  const { withQueues } = await designs;
  for (const [overflow, expected] of [['block', /sender waits/], ['drop', /new reading is dropped/]]) {
    const model = withQueues(null, { archive: 40, guidance: 16, overflow });
    const table = qualityTable(entry, 'dispatcher-queues', {
      design: { model }, decide: { predictions: { 'third-consumer': { choice: 'one', correct: true } } },
    });
    const record = draftRecord(entry.content, table, 'dispatcher-queues');
    assert.match(record.decision, /40 archive places and 16 guidance places/);
    assert.match(record.decision, expected);
    const sheet = sheetEntriesFor(table);
    assert.equal(sheet.length, 3);
    for (const row of sheet) assert.match(row.decision, /40 archive places and 16 guidance places/);
  }
});

// ---------------------------------------------------------------- E3.5 Readout

test('the readout says how old guidance’s readings got and how late the archive was', async () => {
  const { streamReadout } = await load('stream-readout.mjs');
  const asFound = streamReadout(await stall('as-found'));
  assert.equal(asFound.sentence, 'During the stall guidance’s readings were up to 2,010 ms old; the archive was complete, its worst reading 2,000 ms late.');
  const fresh = streamReadout(await stall('publish-subscribe'));
  assert.equal(fresh.sentence, 'Guidance stayed fresh, every reading at most 10 ms old; the archive was complete and caught up by second 5.');
  assert.equal(fresh.limitMs, 200);
  assert.equal(fresh.rows.guidance.length, 30);
  assert.equal(fresh.rows.archive.length, 30);
  assert.deepEqual(fresh.rows.archive.find(bar => bar.atMs === 5000), { atMs: 5000, delayMs: 25 });
});

test('the readout’s sentence changes when the dispatcher’s calls are reordered', async () => {
  const { streamReadout } = await load('stream-readout.mjs');
  const before = streamReadout(await stall('as-found')).sentence;
  const after = streamReadout(await stall('reordered')).sentence;
  assert.notEqual(before, after);
  assert.equal(after, 'During the stall guidance’s readings were up to 1,985 ms old; the archive was complete, its worst reading 2,025 ms late.');
});

test('the readout names lost readings and a calm run', async () => {
  const { streamReadout } = await load('stream-readout.mjs');
  const { measure } = await measuring;
  const lost = streamReadout(measure(await built('publish-subscribe'), { stimulusId: 'long-stall' }));
  assert.match(lost.sentence, /16 readings never reached the archive/);
  const calm = streamReadout(measure(await built('as-found'), { stimulusId: 'calm' }));
  assert.match(calm.sentence, /^With no stall/);
});

// ---------------------------------------------------------------- E3.6 to E3.9 The entry

const deadAirEntry = () => load('exercises/dead-air-entry.mjs').then(module => module.entry);
const kwEntry = () => load('exercises/keep-watching-entry.mjs').then(module => module.entry);

test('the entry meets the contract after Dead Air, apart from the console parts W1 adds', async () => {
  const { contractProblems } = await load('exercise-contract.mjs');
  const { consoleParts } = await load('console-parts.mjs');
  const entry = await kwEntry();
  // W1 adds connection-properties (and queue-depth) to console-parts.mjs; until then the reveal names a part the
  // catalogue lacks, and nothing else may be wrong.
  const pending = consoleParts.some(part => part.id === 'connection-properties') ? [] : [
    'keep-watching: keep-watching-connection-properties: connection-properties is not a part of the console.',
    'keep-watching: keep-watching-connection-properties: Kite names no part he reveals.',
  ];
  assert.deepEqual(contractProblems(entry, [await deadAirEntry(), entry]), pending);
});

test('the simple control and the coach’s style control build what they name', async () => {
  const entry = await kwEntry();
  const { startingDesign, recognise, applySimple, applyControl, controlValues } = entry.design;
  for (const choice of entry.content.design.simpleControls[0].choices) {
    assert.equal(recognise(applySimple(startingDesign(), 'delivery', choice.id)).optionId, choice.id);
  }
  const pubsub = applySimple(startingDesign(), 'delivery', 'publish-subscribe');
  assert.deepEqual(controlValues(pubsub), { style: null, styleCheck: 'none' });
  assert.deepEqual(controlValues(applyControl(pubsub, 'style', 'publish-subscribe')), { style: 'publish-subscribe', styleCheck: 'passes' });
  assert.deepEqual(controlValues(applyControl(pubsub, 'style', 'call-return')).styleCheck, 'fails');
  // A claim does not change which design it is.
  assert.equal(recognise(applyControl(pubsub, 'style', 'call-return')).optionId, 'publish-subscribe');
});

test('the plan’s marks of each connection are read from the design', async () => {
  const entry = await kwEntry();
  const { marksOf, options, startingDesign } = entry.design;
  const marks = id => marksOf(options.find(option => option.id === id).build(startingDesign()));
  assert.deepEqual(marks('as-found').archive, { waits: 'yes', holds: 0, whenFull: 'wait' });
  assert.deepEqual(marks('publish-subscribe'), { archive: { waits: 'no', holds: 64, whenFull: 'drop-newest' }, guidance: { waits: 'no', holds: 64, whenFull: 'drop-newest' } });
  assert.deepEqual(marks('dispatcher-queues').archive, { waits: 'no', holds: 64, whenFull: 'drop-newest' });
  const { plan } = entry.content.design;
  const planned = { archive: { waits: 'no', holds: 64, whenFull: 'drop-newest' }, guidance: { waits: 'no', holds: 16, whenFull: 'drop-newest' } };
  assert.deepEqual(plan.compare(planned, marks('publish-subscribe')), [
    'To the archive: built as you planned.',
    'To guidance: you planned that the sender does not wait, it holds 16 readings, and when it is full the new reading is dropped; in your design the sender does not wait, it holds 64 readings, and when it is full the new reading is dropped.',
  ]);
});

test('the weak checks pass Kite’s patch and the stall replay fails it, then passes the repair', async () => {
  const { runCheck } = { runCheck: (entry, check, design) => (check.run ? check.run(design, entry)
    : (check.stimulusIds ?? [check.stimulusId]).every(id => entry.measuring.meetsMeasure(entry.measuring.measure(design, { stimulusId: id })))) };
  const entry = await kwEntry();
  for (const { design } of entry.design.guardedDesigns()) {
    const words = entry.guardWords(design);
    const patch = entry.design.kitePatch(design).design;
    const results = Object.fromEntries(entry.content.guard.checks(words).map(check => [check.id, runCheck(entry, check, patch)]));
    assert.deepEqual(results, { calm: true, complete: true, stall: false });
    const right = entry.content.guard.checks(words).find(check => check.right);
    assert.equal(runCheck(entry, right, design), true, 'the student’s own design passes the right check');
    assert.match(entry.content.guard.rightFailed(words), /^Failed: after the archive’s queue filled, about 0\.9 s into the stall, /);
    assert.match(entry.content.guard.rightFailed(words), /up to 1,135 ms old/);
    assert.match(entry.content.guard.repairPassed(words), /at most 10 ms old/);
  }
});

test('the ship log names each check run and the instrument’s sentences', async () => {
  const entry = await kwEntry();
  const { emptyProducts } = await load('voyage-save.mjs');
  const { draftRecord } = await load('decision-record.mjs');
  const { qualityTable } = await load('quality-table.mjs');
  const products = emptyProducts();
  products.design.model = entry.design.options[2].build(entry.design.startingDesign());
  products.decide.record = { ...draftRecord(entry.content, qualityTable(entry, 'publish-subscribe'), 'publish-subscribe'), cost: 'A queue of 64.', revisitIf: ['long-stall'] };
  products.guard.checks = [{ checkId: 'calm', passed: true }, { checkId: 'stall', passed: false }, { checkId: 'stall', passed: true }];
  const log = entry.logEntry(products);
  assert.deepEqual(log.verification, [
    'Run normal collection with no stall: passed on Kite’s patch',
    'Replay the stall and read guidance’s worst age: failed on Kite’s patch',
    'Replay the stall and read guidance’s worst age: passed after Kite’s repair',
  ]);
  assert.equal(log.trace.length, 2);
  assert.match(log.design.review.decisions[0].choice, /Publish–subscribe.*64 archive places and 64 guidance places/);
});

test('the called-in four-second stall says what the student’s design lost', async () => {
  const entry = await kwEntry();
  const [item] = entry.content.calledIn;
  const m = entry.measuring.measure(entry.design.options[2].build(entry.design.startingDesign()), { stimulusId: item.stimulusId });
  const lost = 'The archive stalled for four seconds. Guidance stayed fresh, and the archive’s queue of 64 overflowed. 16 readings were lost. ';
  // The last sentence follows what the student's own record said would reverse the decision.
  const named = { decide: { record: { revisitIf: ['long-stall'] } } };
  const other = { decide: { record: { revisitIf: ['faster-readings'] } } };
  assert.equal(item.sentence(m, null, named), lost + 'Your record named a longer stall as a condition to revisit.');
  assert.equal(item.sentence(m, null, other), lost + 'Your record did not name a longer stall. Would you add it now?');
  assert.deepEqual(item.entry(m), { quality: 'Completeness', scenario: 'A four-second stall', value: '16 readings lost', evidence: 'comes due' });
});

// ---------------------------------------------------------------- The student's ledger

/** The ledgers of the exercises before this one that exist in the checkout: Dead Air's, and exercise 2's once built. */
async function earlierLedgers() {
  const { existsSync } = require('node:fs');
  const path = require('node:path');
  const ids = ['dead-air', 'new-instrument'].filter(id => existsSync(path.join(__dirname, '../../js/voidbound/exercises', id + '-ledger.mjs')));
  return Promise.all(ids.map(id => load('exercises/' + id + '-entry.mjs').then(module => module.entry.loadLedger())));
}

test('Keep Watching the Star walks its ledger without a gap, carrying what the earlier exercises taught', async () => {
  const { walkProblems, ledgerProblems, unwalkedTexts, carriedLedger } = await load('student-ledger.mjs');
  const entry = await kwEntry();
  const ledger = await entry.loadLedger();
  const carried = carriedLedger(await earlierLedgers());
  const src = await ledger.sources();
  assert.deepEqual(ledgerProblems(ledger, carried), []);
  assert.deepEqual(walkProblems(ledger, src, carried).map(({ moment, rule }) => moment + ': ' + rule), []);
  assert.deepEqual(unwalkedTexts(entry.content, ledger, src), []);
});

test('the walk catches a line that tells the student what the stall does to guidance before they run it', async () => {
  const { walkProblems, carriedLedger } = await load('student-ledger.mjs');
  const ledger = await (await kwEntry()).loadLedger();
  const src = await ledger.sources();
  const early = 'The dispatcher waits for the archive, so the archive’s stall reaches guidance.';
  const changed = { ...ledger, moments: ledger.moments.map(moment => (moment.id === 'diagnose-intro' ? { ...moment, text: () => [early] } : moment)) };
  const rules = walkProblems(changed, src, carriedLedger(await earlierLedgers())).map(({ moment, rule }) => moment + ': ' + rule);
  assert.ok(rules.includes('diagnose-intro: gives away waiting-connection-spreads-stall'), rules.join('; '));
});
