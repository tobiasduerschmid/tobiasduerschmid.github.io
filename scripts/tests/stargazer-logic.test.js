// Stargazer exercise logic without a browser: Dead Air's design and options, the measuring adapter, the quality
// impact table, the quality sheet and the decision record.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const designs = import('../../js/voidbound/exercises/dead-air-design.mjs');
const studio = import('../../js/architecture-studio/analysis.mjs');
const guidance = import('../../js/architecture-studio/style-guidance.mjs');

test('the starting loop conforms to process control and runs', async () => {
  const { startingDesign, recognise } = await designs;
  const { validateArchitecture } = await studio;
  const { styleStatus } = await guidance;
  const d = startingDesign();
  assert.deepEqual(validateArchitecture(d, { forRun: true }), []);
  assert.deepEqual(styleStatus(d), { label: 'Process control', violations: 0 });
  assert.equal(recognise(d, { readiness: 'passive' }).optionId, 'as-found');
});

test('recognise names every option and refuses changed given parts', async () => {
  const { startingDesign, recognise, options } = await designs;
  for (const o of options) assert.equal(recognise(o.build(startingDesign()), { readiness: o.readiness }).optionId, o.id);
  const swapped = startingDesign();
  swapped.instances.find(i => i.id === 'primary').host = 'RailB';
  swapped.instances.find(i => i.id === 'spare').host = 'RailA';
  assert.equal(recognise(swapped, { readiness: 'passive' }).optionId, 'passive-redundancy');
  const edits = {
    'an instance deleted': d => d.instances.pop(),
    'a service time changed': d => { d.types[2].handlers[0].outcomes[0].durationMs = 3; },
    'a connection added': d => d.connections.push({ ...d.connections[0], id: 'extra' }),
    'the sensor moved off reserve': d => { d.instances[0].host = 'RailA'; },
  };
  for (const [name, edit] of Object.entries(edits)) {
    const d = startingDesign();
    edit(d);
    const r = recognise(d, { readiness: 'passive' });
    assert.equal(r.optionId, null, name);
    assert.match(r.fixedPart, /\S/, name);
  }
});

test('recognise names a fixed part for a design missing whole sections', async () => {
  const { recognise } = await designs;
  for (const design of [{}, { instances: [] }, null]) assert.match(recognise(design, { readiness: 'passive' }).fixedPart, /^Dead Air keeps/);
});

test('Kite moves the spare onto the primary’s rail', async () => {
  const { startingDesign, recognise, options, kitePatch } = await designs;
  const d = options[2].build(startingDesign());
  const { design, sharedRail, otherRail } = kitePatch(d);
  assert.deepEqual([sharedRail, otherRail], ['A', 'B']);
  assert.equal(recognise(design, { readiness: 'passive' }).optionId, 'as-found');
});

test('a design reopened from its Studio project is still recognised', async () => {
  const { startingDesign, recognise } = await designs;
  const { projectOf, printProjectDsl, parseProject, openEntry } = await import('../../js/architecture-studio/project-versions.mjs');
  const reopened = openEntry(parseProject(printProjectDsl(projectOf(startingDesign())))).design;
  assert.equal(recognise(reopened, { readiness: 'passive' }).optionId, 'as-found');
});

const measuring = import('../../js/voidbound/measure.mjs');

test('a fault at a set time joins the runs at the fault tick', async () => {
  const { faultAtSetTime } = await measuring;
  assert.deepEqual(faultAtSetTime({ cycleTicks: 2, periodTicks: 40, faultTick: 10, recoverTick: 30, firstCommandAfterFault: 16 }).slice(0, 8),
    [0, 2, 4, 6, 8, 16, 18, 20]);
});

test('a warm spare closes the gap after heartbeat timeout plus takeover', async () => {
  const { warmSpare } = await measuring;
  assert.equal(warmSpare({ faultTick: 10, primaryUp: false, spareUp: true, readiness: 'passive' }), 16);
  assert.equal(warmSpare({ faultTick: 10, primaryUp: false, spareUp: true, readiness: 'active' }), 10);
  assert.equal(warmSpare({ faultTick: 10, primaryUp: false, spareUp: false, readiness: 'active' }), null);
});

async function measured(id, stimulusId) {
  const { options, startingDesign } = await designs;
  const { measure } = await measuring;
  const option = options.find(o => o.id === id);
  return measure(option.build(startingDesign()), { stimulusId, readiness: option.readiness });
}

async function cardMet(id) {
  const { options, startingDesign } = await designs;
  const { measureAll, meetsCard } = await measuring;
  const option = options.find(o => o.id === id);
  return meetsCard(measureAll(option.build(startingDesign()), { readiness: option.readiness }));
}

test('as found, rail A stops the air for 11 ticks a period', async () => {
  const r = await measured('as-found', 'rail-a');
  assert.equal(r.commandDelayTicks, null);
  assert.equal(r.stoppedTicks, 11);
  assert.equal(r.airShare, 0.725);
  assert.deepEqual([r.timeline[18].air, r.timeline[19].air, r.timeline[30].air], ['coasting', 'stopped', 'driven']);
});

test('passive redundancy gaps 6 ticks; active none; both meet the card', async () => {
  assert.equal((await measured('passive-redundancy', 'rail-a')).commandDelayTicks, 6);
  assert.equal((await measured('passive-redundancy', 'rail-b')).commandDelayTicks, 0);
  assert.equal((await measured('active-redundancy', 'rail-a')).commandDelayTicks, 0);
  assert.ok(Math.abs((await measured('passive-redundancy', 'rail-a')).powerUnits - 4 / 3) < 1e-9);
  assert.equal((await measured('active-redundancy', 'rail-a')).powerUnits, 2);
  for (const id of ['passive-redundancy', 'active-redundancy']) assert.equal(await cardMet(id), true, id);
});

test('both-on-b fails rail B; yesterday’s drill passes as found', async () => {
  assert.equal((await measured('both-on-b', 'rail-b')).commandDelayTicks, null);
  assert.equal(await cardMet('both-on-b'), false);
  assert.equal((await measured('as-found', 'program-stop')).commandDelayTicks, 6);
  assert.equal((await measured('passive-redundancy', 'both-rails')).commandDelayTicks, null);
});

test('all measurements for one change take under 50 ms', async () => {
  const { options, startingDesign } = await designs;
  const { measureAll } = await measuring;
  const d = options.find(o => o.id === 'passive-redundancy').build(startingDesign());
  measureAll(d, { readiness: 'passive' });
  const t = performance.now();
  measureAll(d, { readiness: 'passive' });
  assert.ok(performance.now() - t < 50);
});

const sheets = import('../../js/voidbound/quality-sheet.mjs');
const gapEntry = {
  quality: 'Availability', scenario: 'Air gap after a rail fails', value: '6 ticks', evidence: 'measured',
  exercise: 'Dead Air', decision: 'Passive redundancy on two rails', optionId: 'passive-redundancy',
};

test('appending the same entries twice adds nothing', async () => {
  const { appendEntries, sheetRows } = await sheets;
  const once = appendEntries([], [gapEntry]);
  const twice = appendEntries(once, [{ ...gapEntry }]);
  assert.deepEqual(sheetRows(twice), [gapEntry]);
});

test('a revised decision appends without removing the first', async () => {
  const { appendEntries, sheetRows } = await sheets;
  const revised = { ...gapEntry, value: 'None', decision: 'Active redundancy on two rails', optionId: 'active-redundancy' };
  const first = appendEntries([], [gapEntry]);
  const sheet = appendEntries(first, [revised]);
  assert.deepEqual(sheetRows(sheet), [gapEntry, revised]);
  assert.deepEqual(sheetRows(first), [gapEntry], 'appending leaves the earlier sheet unchanged');
});

test('the module exports no total', async () => {
  const sheetModule = await sheets;
  assert.deepEqual(Object.keys(sheetModule).sort(), ['appendEntries', 'sheetRows']);
});

const instruments = import('../../js/voidbound/air-instrument.mjs');

async function readout(id, stimulusId) {
  const { options, startingDesign } = await designs;
  const { airReadout } = await instruments;
  const design = options.find(o => o.id === id).build(startingDesign());
  return airReadout(await measured(id, stimulusId), design);
}

test('the air instrument says how the spare takes over on the other rail', async () => {
  assert.equal((await readout('passive-redundancy', 'rail-a')).sentence,
    'Rail A fails at tick 10. The spare on rail B takes over at tick 16, 6 ticks later. The air never stops.');
});

test('the air instrument says the other controller keeps deciding', async () => {
  assert.equal((await readout('active-redundancy', 'rail-a')).sentence,
    'Rail A fails at tick 10. The controller on rail B keeps commanding the fans. The air never stops.');
});

test('the air instrument says when the air stops on a shared rail', async () => {
  assert.equal((await readout('as-found', 'rail-a')).sentence,
    'Rail A fails at tick 10. No controller has power. The fans coast until tick 18, and the air stops from tick 19 until rail A returns at tick 30.');
});

test('the air instrument says a rail without controllers changes nothing', async () => {
  assert.equal((await readout('as-found', 'rail-b')).sentence,
    'Rail B fails at tick 10. No controller runs on rail B, so the fans keep their commands.');
});

test('the air instrument shows one cell per tick of a period', async () => {
  const r = await readout('as-found', 'rail-a');
  assert.equal(r.cells.length, 40);
  assert.deepEqual(r.cells[19], { tick: 19, air: 'stopped', commanded: false });
});

function fakeInstrument() {
  const writes = [];
  const sink = () => ({ textContent: '', innerHTML: '', hidden: false });
  const status = { set textContent(text) { writes.push(text); }, get textContent() { return writes.at(-1) ?? ''; } };
  const elements = new Map();
  const container = {
    innerHTML: '',
    querySelector(selector) {
      if (selector === '[role="status"]') return status;
      if (!elements.has(selector)) elements.set(selector, sink());
      return elements.get(selector);
    },
  };
  return { container, writes };
}

test('same sentence is not re-announced', async () => {
  const { mountAirInstrument } = await instruments;
  const { container, writes } = fakeInstrument();
  const instrument = mountAirInstrument(container);
  const r = await readout('passive-redundancy', 'rail-a');
  instrument.show(r);
  instrument.show({ ...r });
  assert.deepEqual(writes, [r.sentence]);
});

const content = import('../../js/voidbound/exercises/dead-air.mjs');
const tables = import('../../js/voidbound/quality-table.mjs');

test('Dead Air table cells match the exercises document', async () => {
  const { deadAir } = await content;
  const { qualityTable } = await tables;
  const t = qualityTable(deadAir, 'passive-redundancy');
  const row = id => t.rows.find(r => r.optionId === id).cells.map(c => c.value);
  assert.deepEqual(row('active-redundancy'), ['None', '2 units', 'Both paths run all the time']);
  assert.deepEqual(row('passive-redundancy'), ['6 ticks', 'About 1⅓ units', 'The takeover runs only in a failure and needs its own drill']);
  assert.deepEqual(row('as-found').slice(0, 1), ['Air stops when rail A fails']);
  assert.deepEqual(row('both-on-b').slice(0, 1), ['Air stops when rail B fails']);
  assert.deepEqual(t.rows.filter(r => r.isYours).map(r => r.optionId), ['passive-redundancy']);
  assert.deepEqual(t.columns.map(c => c.evidence), ['measured', 'measured', 'argued']);
});

test('only the two-rail rows meet the card', async () => {
  const { deadAir } = await content;
  const { qualityTable } = await tables;
  const t = qualityTable(deadAir, 'passive-redundancy');
  assert.deepEqual(t.rows.filter(r => r.meetsCard).map(r => r.optionId), ['passive-redundancy', 'active-redundancy']);
});

test('costs are the cells where the chosen design is worse', async () => {
  const { deadAir } = await content;
  const { qualityTable, costsAgainst } = await tables;
  assert.deepEqual(costsAgainst(qualityTable(deadAir, 'active-redundancy'), 'active-redundancy').map(c => c.columnId), ['power']);
  assert.deepEqual(costsAgainst(qualityTable(deadAir, 'passive-redundancy'), 'passive-redundancy').map(c => c.columnId), ['gap', 'testability']);
  assert.equal(costsAgainst(qualityTable(deadAir, 'passive-redundancy'), 'passive-redundancy')[0].text,
    'Air gap after a rail fails: 6 ticks (measured), against None with Active redundancy on two rails');
});

test('the quality sheet gets one entry per column of the student’s row', async () => {
  const { deadAir } = await content;
  const { qualityTable, sheetEntriesFor } = await tables;
  const entries = sheetEntriesFor(qualityTable(deadAir, 'passive-redundancy'), deadAir);
  assert.deepEqual(entries[0], {
    quality: 'Availability', scenario: 'Air gap after a rail fails', value: '6 ticks', evidence: 'measured',
    exercise: 'Dead Air', decision: 'Passive redundancy on two rails', optionId: 'passive-redundancy',
  });
  assert.deepEqual(entries.map(e => e.quality), ['Availability', 'Energy', 'Testability']);
});

const records = import('../../js/voidbound/decision-record.mjs');

async function draftFor(optionId) {
  const { deadAir } = await content;
  const { qualityTable } = await tables;
  const { draftRecord } = await records;
  return draftRecord(deadAir, qualityTable(deadAir, optionId), optionId);
}

test('a draft fills costs and alternatives from the table', async () => {
  const { deadAir } = await content;
  const record = await draftFor('passive-redundancy');
  assert.equal(record.scenario, deadAir.card.statement);
  assert.equal(record.decision, deadAir.options.find(o => o.id === 'passive-redundancy').decision);
  assert.equal(record.costs.length, 2);
  assert.equal(record.alternatives.length, 3);
  assert.match(record.alternatives[0], /^Both controllers on rail A.*: fails the card \(Air stops when rail A fails\)$/);
  assert.match(record.alternatives[2], /^Active redundancy on two rails: meets the card; costs /);
  assert.deepEqual([record.revisitIf, record.sentence], [[], '']);
});

test('revisit choices are the stimuli the design does not survive', async () => {
  const { deadAir } = await content;
  const { revisitChoices } = await records;
  assert.deepEqual(revisitChoices(deadAir, 'passive-redundancy').map(c => c.id), ['both-rails', 'shared-defect', 'tighter-card']);
  assert.deepEqual(revisitChoices(deadAir, 'active-redundancy').map(c => c.id), ['both-rails', 'shared-defect']);
});

test('a record without a reason is incomplete', async () => {
  const { recordProblems } = await records;
  const draft = await draftFor('passive-redundancy');
  assert.deepEqual(recordProblems(draft), ['Choose at least one condition for revisiting this decision.', 'Write your reason in your own words.']);
  assert.deepEqual(recordProblems({ ...draft, revisitIf: ['both-rails'], sentence: '  \n ' }), ['Write your reason in your own words.']);
  assert.deepEqual(recordProblems({ ...draft, revisitIf: ['both-rails'], sentence: 'x'.repeat(2000) }), []);
  assert.deepEqual(recordProblems({ ...draft, revisitIf: ['both-rails'], sentence: 'x'.repeat(2001) }), ['Keep your reason under 2,000 characters.']);
});

test('record lines name each part the student can point to', async () => {
  const { deadAir } = await content;
  const { recordLines } = await records;
  const record = { ...(await draftFor('passive-redundancy')), revisitIf: ['both-rails'], sentence: 'Because.' };
  const lines = recordLines(record, deadAir);
  assert.deepEqual(lines.map(l => l.id), ['scenario', 'decision', 'costs', 'revisit', 'reason']);
  assert.equal(lines.find(l => l.id === 'revisit').text, 'Both rails fail together');
});

test('the decision lands in the Studio review', async () => {
  const { deadAir } = await content;
  const { withReview } = await records;
  const { startingDesign, options } = await designs;
  const { analyzeArchitecture } = await studio;
  const record = { ...(await draftFor('passive-redundancy')), revisitIf: ['both-rails'], sentence: 'One rail can no longer stop both.' };
  const design = options[2].build(startingDesign());
  const reviewed = withReview(design, {
    exercise: deadAir, record, quotes: ['Mara Voss — Rail A tripped.'], notes: 'Both share rail A.', measurements: ['Rail A fails at tick 10.'],
  });
  const [decision] = reviewed.review.decisions;
  assert.equal(decision.id, 'dead-air-decision');
  assert.equal(decision.driver, 'dead-air');
  assert.equal(decision.choice, record.decision);
  assert.match(decision.consequences, /Revisit if: Both rails fail together/);
  assert.match(decision.evidence, /Rail A fails at tick 10\./);
  assert.equal(reviewed.review.requirements[0].markdown, 'Mara Voss — Rail A tripped.\n\nBoth share rail A.');
  assert.equal(design.review, undefined, 'the given design is left unchanged');
  assert.equal(analyzeArchitecture(reviewed).simulated.workloads[0].observations[0].observed, 20);
  assert.equal(withReview(reviewed, { exercise: deadAir, record, quotes: [], notes: '' }).review.decisions.length, 1);
});
