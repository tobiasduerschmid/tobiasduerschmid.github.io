// Stargazer exercise logic without a browser: Dead Air's design and options, the measuring adapter, the quality
// impact table, the quality sheet and the decision record.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const designs = import('../../js/voidbound/exercises/dead-air-design.mjs');
const studio = import('../../js/architecture-studio/analysis.mjs');
const guidance = import('../../js/architecture-studio/style-guidance.mjs');

test('the starting loop conforms to process control and runs', async () => {
  const { startingDesign, recognise, controllerHosts, readinessOf } = await designs;
  const { validateArchitecture } = await studio;
  const { styleStatus } = await guidance;
  const d = startingDesign();
  assert.deepEqual(validateArchitecture(d, { forRun: true }), []);
  assert.deepEqual(styleStatus(d), { label: 'Process control', violations: 0 });
  assert.equal(recognise(d).optionId, 'as-found');
  assert.deepEqual(controllerHosts(d), { primary: 'RailA', spare: 'RailA' });
  assert.equal(readinessOf(d), 'passive');
});

test('as found, the spare is a warm spare that the Studio adds to the primary', async () => {
  const { startingDesign } = await designs;
  const d = startingDesign();
  const [application] = d.tacticApplications;
  assert.equal(application.request.id, 'replicate-and-distribute');
  assert.equal(application.request.instanceId, 'primary');
  assert.deepEqual(application.request.replicas, [{ id: 'spare', host: 'RailA', standby: true }]);
  const watch = d.types.find(type => type.watch).watch;
  assert.deepEqual([watch.method, watch.intervalMs, watch.timeoutMs], ['heartbeat', 1, 4]);
  assert.equal(d.instances.find(item => item.id === 'primary').startupMs, 2);
});

test('recognise names every option and refuses changed given parts', async () => {
  const { startingDesign, recognise, options, withControllerHosts } = await designs;
  for (const o of options) assert.equal(recognise(o.build()).optionId, o.id);
  assert.equal(recognise(withControllerHosts(startingDesign(), 'RailB', 'RailA')).optionId, 'passive-redundancy');
  const replica = d => d.tacticApplications[0].request.replicas[0];
  const edits = {
    'an instance deleted': d => d.instances.pop(),
    'a service time changed': d => { d.types.find(t => t.id === 'OxygenController').handlers[0].outcomes[0].durationMs = 3; },
    'a connection added': d => d.connections.push({ ...d.connections[0], id: 'extra' }),
    'the sensor moved off reserve': d => { d.instances[0].host = 'RailA'; },
    'the heartbeat timeout set past the dial': d => { d.types.find(t => t.watch).watch.timeoutMs = 12; },
    'the heartbeat interval changed': d => { d.types.find(t => t.watch).watch.intervalMs = 2; },
    'the spare no longer a warm spare': d => { delete replica(d).standby; },
    'the spare on reserve power': d => { replica(d).host = 'Reserve'; },
  };
  for (const [name, edit] of Object.entries(edits)) {
    const d = startingDesign();
    edit(d);
    const r = recognise(d);
    assert.equal(r.optionId, null, name);
    assert.match(r.fixedPart, /\S/, name);
  }
});

test('recognise names a fixed part for a design missing whole sections', async () => {
  const { recognise } = await designs;
  for (const design of [{}, { instances: [] }, null]) assert.match(recognise(design).fixedPart, /^Dead Air keeps/);
});

test('the coach’s readiness control turns one shape into the other on the same rails', async () => {
  const { recognise, options, withReadiness, controllerHosts } = await designs;
  const active = withReadiness(options.find(o => o.id === 'passive-redundancy').build(), 'active');
  assert.equal(recognise(active).optionId, 'active-redundancy');
  assert.deepEqual(controllerHosts(active), { primary: 'RailA', spare: 'RailB' });
  assert.equal(recognise(withReadiness(active, 'passive')).optionId, 'passive-redundancy');
  assert.equal(active.tacticApplications, undefined, 'both decide: no warm spare tactic');
});

test('Kite moves the spare onto the primary’s rail', async () => {
  const { recognise, options, kitePatch, withControllerHosts } = await designs;
  for (const id of ['passive-redundancy', 'active-redundancy']) {
    const d = options.find(o => o.id === id).build();
    const { design, sharedRail, otherRail } = kitePatch(d);
    assert.deepEqual([sharedRail, otherRail], ['A', 'B'], id);
    assert.equal(recognise(design).optionId, 'as-found', id);
    assert.deepEqual(kitePatch(withControllerHosts(d, 'RailB', 'RailA')).sharedRail, 'B', id);
  }
});

test('a design reopened from its Studio project is still recognised', async () => {
  const { recognise, options } = await designs;
  const { projectOf, printProjectDsl, parseProject, openEntry } = await import('../../js/architecture-studio/project-versions.mjs');
  for (const o of options) {
    const reopened = openEntry(parseProject(printProjectDsl(projectOf(o.build())))).design;
    assert.equal(recognise(reopened).optionId, o.id, o.id);
  }
});

const measuring = import('../../js/voidbound/measure.mjs');

async function measured(id, stimulusId) {
  const { options } = await designs;
  const { measure } = await measuring;
  return measure(options.find(o => o.id === id).build(), { stimulusId });
}

async function cardMet(id) {
  const { options } = await designs;
  const { measureAll, meetsCard } = await measuring;
  return meetsCard(measureAll(options.find(o => o.id === id).build()));
}

test('as found, rail A stops the air until the controllers have started after the rail returns', async () => {
  const r = await measured('as-found', 'rail-a');
  assert.equal(r.commandDelayTicks, null);
  assert.equal(r.resumeTick, 34);
  assert.equal(r.stoppedTicks, 15);
  assert.equal(r.airShare, 0.625);
  assert.deepEqual([18, 19, 33, 34].map(tick => r.timeline[tick].air), ['coasting', 'stopped', 'stopped', 'driven']);
});

test('the fans wait 8 ticks for a command with a warm spare, one cycle with both deciding; both meet the card', async () => {
  assert.equal((await measured('passive-redundancy', 'rail-a')).longestSilenceTicks, 8);
  assert.equal((await measured('passive-redundancy', 'rail-b')).longestSilenceTicks, 2);
  assert.equal((await measured('active-redundancy', 'rail-a')).longestSilenceTicks, 2);
  assert.equal((await measured('active-redundancy', 'rail-b')).longestSilenceTicks, 2);
  assert.equal((await measured('as-found', 'rail-a')).longestSilenceTicks, 26);
  assert.equal((await measured('passive-redundancy', 'rail-a')).commandDelayTicks, 6);
  assert.equal((await measured('passive-redundancy', 'rail-a')).servingAfterFault, 'spare');
  assert.equal((await measured('passive-redundancy', 'rail-b')).commandDelayTicks, 0);
  assert.equal((await measured('active-redundancy', 'rail-a')).commandDelayTicks, 0);
  for (const [id, watts] of [['passive-redundancy', 4], ['active-redundancy', 6], ['as-found', 4]]) {
    assert.ok(Math.abs((await measured(id, 'rail-a')).controllerPowerW - watts) < 1e-6, `${id} draws ${watts} W`);
  }
  for (const id of ['passive-redundancy', 'active-redundancy']) assert.equal(await cardMet(id), true, id);
});

test('the warm spare serves well between two cycles, so a small timing change cannot move the gap', async () => {
  const { options, normalize } = await designs;
  const { analyzeArchitecture } = await studio;
  const model = { ...normalize(options.find(o => o.id === 'passive-redundancy').build()), styleClaims: [] };
  model.hosts.find(host => host.id === 'RailA').outages = [{ atMs: 10, forMs: 20 }];
  const spare = analyzeArchitecture(model).availabilityTimeline.rows.find(row => row.id === 'spare').intervals;
  const servesFrom = spare.find(interval => interval.state === 'serving').fromMs;
  // The cycle at tick 14 must find it starting and the one at 16 serving, each with half a tick to spare.
  assert.ok(servesFrom > 14.5 && servesFrom < 15.5, `the spare serves from ${servesFrom} ms`);
});

test('a warm spare on the primary’s rail cannot take over, and both-on-b fails rail B', async () => {
  assert.equal((await measured('both-on-b', 'rail-b')).commandDelayTicks, null);
  assert.equal(await cardMet('both-on-b'), false);
  assert.equal(await cardMet('as-found'), false);
  assert.equal((await measured('passive-redundancy', 'both-rails')).commandDelayTicks, null);
});

test('yesterday’s drill passes as found, computed by hand because the Studio has no crash at a set time', async () => {
  const { yesterdaysDrill } = await measuring;
  const { options } = await designs;
  assert.equal((await measured('as-found', 'program-stop')).commandDelayTicks, 6);
  assert.deepEqual(yesterdaysDrill(options.find(o => o.id === 'active-redundancy').build()).resumeTick, 10);
});

test('all measurements for one change take under 50 ms', async () => {
  const { options } = await designs;
  const { measureAll } = await measuring;
  const d = options.find(o => o.id === 'passive-redundancy').build();
  measureAll(d);
  const t = performance.now();
  measureAll(d);
  assert.ok(performance.now() - t < 50);
});

// ---------------------------------------------------------------- The heartbeat timeout as a measured setting

const passive = async () => (await designs).options.find(o => o.id === 'passive-redundancy').build();

test('the longest wait follows the timeout as the Studio simulates it', async () => {
  const { withTimeout, recognise, timeoutOf } = await designs;
  const { measure } = await measuring;
  // Measured on the Studio: the watchdog waits out the timeout from the last heartbeat, then the spare starts in 2.
  const want = { 2: 6, 3: 8, 4: 8, 5: 10, 6: 10, 7: 12, 8: 12 };
  for (const [ticks, wait] of Object.entries(want)) {
    const d = withTimeout(await passive(), Number(ticks));
    assert.equal(timeoutOf(d), Number(ticks));
    assert.equal(recognise(d).optionId, 'passive-redundancy', `timeout ${ticks} is still the warm spare`);
    const railA = measure(d, { stimulusId: 'rail-a' });
    assert.equal(railA.longestSilenceTicks, wait, `timeout ${ticks}`);
    assert.ok(Math.abs(railA.controllerPowerW - 4) < 1e-6, `timeout ${ticks} draws 4 W`);
  }
});

test('the timeout of the dial runs from 2 to 8 ticks and starts at the watchdog’s own', async () => {
  const { TIMEOUT_RANGE, timeoutOf, startingDesign, HEARTBEAT } = await designs;
  assert.deepEqual(TIMEOUT_RANGE, { min: 2, max: 8 });
  assert.equal(timeoutOf(startingDesign()), HEARTBEAT.timeoutMs);
});

test('the drill uses the design’s own timeout', async () => {
  const { withTimeout } = await designs;
  const { yesterdaysDrill } = await measuring;
  const at = async ticks => yesterdaysDrill(withTimeout(await passive(), ticks)).resumeTick;
  assert.equal(await at(2), 14);
  assert.equal(await at(8), 20);
});

test('a timeout outside the dial is a fixed part', async () => {
  const { withTimeout, recognise } = await designs;
  for (const ticks of [1, 9, 12, 4.5]) {
    const r = recognise(withTimeout(await passive(), ticks));
    assert.equal(r.optionId, null, `timeout ${ticks}`);
    assert.equal(r.fixedPart, 'Dead Air keeps the heartbeat timeout between 2 and 8 ticks.', `timeout ${ticks}`);
  }
});

test('the timeout stays when the readiness, the rails or Kite’s patch change the design', async () => {
  const { withTimeout, withReadiness, withControllerHosts, kitePatch, timeoutOf } = await designs;
  const d = withTimeout(await passive(), 3);
  const active = withReadiness(d, 'active');
  assert.equal(timeoutOf(active), 3);
  assert.equal(timeoutOf(withReadiness(active, 'passive')), 3);
  assert.equal(timeoutOf(withControllerHosts(d, 'RailB', 'RailA')), 3);
  assert.equal(timeoutOf(kitePatch(d).design), 3);
});

test('at the default timeout every measurement is as before', async () => {
  const { options } = await designs;
  const { measure } = await measuring;
  // Recorded from the code before the timeout became a setting: resume tick, longest wait, stopped ticks, watts,
  // who serves after the fault, and the air at each tick (driven, coasting, stopped).
  const before = {
    'as-found rail-a': [34, 26, 15, 4, null, 'ddddddddddcccccccccsssssssssssssssdddddd'],
    'as-found rail-b': [10, 2, 0, 4, 'primary', 'dddddddddddddddddddddddddddddddddddddddd'],
    'as-found program-stop': [16, 8, 0, 4, 'spare', 'ddddddddddccccccdddddddddddddddddddddddd'],
    'both-on-b rail-a': [10, 2, 0, 4, 'primary', 'dddddddddddddddddddddddddddddddddddddddd'],
    'both-on-b rail-b': [34, 26, 15, 4, null, 'ddddddddddcccccccccsssssssssssssssdddddd'],
    'both-on-b program-stop': [16, 8, 0, 4, 'spare', 'ddddddddddccccccdddddddddddddddddddddddd'],
    'passive-redundancy rail-a': [16, 8, 0, 4, 'spare', 'ddddddddddccccccdddddddddddddddddddddddd'],
    'passive-redundancy rail-b': [10, 2, 0, 4, 'primary', 'dddddddddddddddddddddddddddddddddddddddd'],
    'passive-redundancy program-stop': [16, 8, 0, 4, 'spare', 'ddddddddddccccccdddddddddddddddddddddddd'],
    'active-redundancy rail-a': [10, 2, 0, 6, 'spare', 'dddddddddddddddddddddddddddddddddddddddd'],
    'active-redundancy rail-b': [10, 2, 0, 6, 'primary', 'dddddddddddddddddddddddddddddddddddddddd'],
    'active-redundancy program-stop': [10, 2, 0, 6, 'spare', 'dddddddddddddddddddddddddddddddddddddddd'],
  };
  for (const [key, expected] of Object.entries(before)) {
    const [id, stimulusId] = key.split(' ');
    const r = measure(options.find(o => o.id === id).build(), { stimulusId });
    assert.deepEqual([r.resumeTick, r.longestSilenceTicks, r.stoppedTicks, Math.round(r.controllerPowerW * 1000) / 1000,
      r.servingAfterFault, r.timeline.map(entry => entry.air[0]).join('')], expected, key);
  }
});

test('the coach controls report the timeout, and the timeout control sets it', async () => {
  const { loadEntry } = await import('../../js/voidbound/exercise-registry.mjs');
  const { timeoutOf } = await designs;
  const { design } = await loadEntry('dead-air');
  const d = design.applyControl(await passive(), 'timeout', 6);
  assert.equal(timeoutOf(d), 6);
  assert.deepEqual(design.controlValues(d), { readiness: 'passive', timeout: 6 });
  assert.equal(design.controlValues(design.applyControl(d, 'readiness', 'active')).timeout, 6);
});

test('every timeout that meets the card can reach Guard, and none that fails it', async () => {
  const { loadEntry } = await import('../../js/voidbound/exercise-registry.mjs');
  const { timeoutOf, readinessOf } = await designs;
  const { design } = await loadEntry('dead-air');
  const guarded = design.guardedDesigns();
  const passiveTimeouts = [...new Set(guarded.filter(g => readinessOf(g.design) === 'passive').map(g => timeoutOf(g.design)))].sort();
  assert.deepEqual(passiveTimeouts, [2, 3, 4, 5, 6]);
  for (const { design: d, controls } of guarded) assert.equal(controls.timeout, timeoutOf(d));
});

const sheets = import('../../js/voidbound/quality-sheet.mjs');
const gapEntry = {
  quality: 'Availability', scenario: 'Longest wait for a fan command', value: '8 ticks', evidence: 'measured',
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
    'Rail A fails at tick 10. The spare on rail B takes over and commands the fans at tick 16, 6 ticks after the cut and 8 after the last command. The air never stops.');
});

test('the air instrument says the other controller keeps deciding', async () => {
  assert.equal((await readout('active-redundancy', 'rail-a')).sentence,
    'Rail A fails at tick 10. The controller on rail B keeps commanding the fans. The air never stops.');
});

test('the air instrument says when the air stops on a shared rail', async () => {
  assert.equal((await readout('as-found', 'rail-a')).sentence,
    'Rail A fails at tick 10. No controller has power. The fans coast until tick 18, and the air stops from tick 19 until tick 34, after rail A returns at tick 30.');
});

test('the air instrument says a rail without controllers changes nothing', async () => {
  assert.equal((await readout('as-found', 'rail-b')).sentence,
    'Rail B fails at tick 10. No controller runs on rail B, so the fans keep their commands.');
});

test('the air instrument shows one cell per tick of a period', async () => {
  const r = await readout('as-found', 'rail-a');
  assert.equal(r.cells.length, 40);
  assert.deepEqual(r.cells[19], { tick: 19, air: 'stopped', commanded: false, railA: false, railB: true });
});

test('the instrument’s timeline is also a table, one row per tick, with each rail and the air in words', async () => {
  const { mountAirInstrument } = await instruments;
  const { container, elements } = fakeInstrument();
  mountAirInstrument(container).show(await readout('as-found', 'rail-a'));
  const rows = elements.get('[data-air-table]').innerHTML.match(/<tr>.*?<\/tr>/g);
  assert.equal(rows.length, 40);
  assert.equal(rows[19], '<tr><th scope="row">19</th><td>Down</td><td>Up</td><td>No</td><td>Stopped</td></tr>');
  assert.equal(rows[34], '<tr><th scope="row">34</th><td>Up</td><td>Up</td><td>Yes</td><td>Driven</td></tr>');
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
  return { container, writes, elements };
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
const deadAirEntry = import('../../js/voidbound/exercise-registry.mjs').then(registry => registry.loadEntry('dead-air'));

test('Dead Air table cells match the exercises document', async () => {
  const { deadAir } = await content;
  const { qualityTable } = await tables;
  const t = qualityTable(await deadAirEntry, 'passive-redundancy');
  const row = id => t.rows.find(r => r.optionId === id).cells.map(c => c.value);
  assert.deepEqual(row('active-redundancy'), ['2 ticks', '6 W', 'Both paths run all the time']);
  assert.deepEqual(row('passive-redundancy'), ['8 ticks', '4 W', 'The takeover runs only in a failure and needs its own drill']);
  assert.deepEqual(row('as-found').slice(0, 1), ['Air stops when rail A fails']);
  assert.deepEqual(row('both-on-b').slice(0, 1), ['Air stops when rail B fails']);
  assert.deepEqual(t.rows.filter(r => r.isYours).map(r => r.optionId), ['passive-redundancy']);
  assert.deepEqual(t.columns.map(c => c.evidence), ['measured', 'measured', 'argued']);
});

test('only the two-rail rows meet the card', async () => {
  const { deadAir } = await content;
  const { qualityTable } = await tables;
  const t = qualityTable(await deadAirEntry, 'passive-redundancy');
  assert.deepEqual(t.rows.filter(r => r.meetsCard).map(r => r.optionId), ['passive-redundancy', 'active-redundancy']);
});

test('the student’s row of the table is their own design', async () => {
  const { qualityTable } = await tables;
  const { withTimeout } = await designs;
  const entry = await deadAirEntry;
  const products = { design: { model: withTimeout(await passive(), 2) } };
  const cells = (t, id) => t.rows.find(r => r.optionId === id).cells.map(c => c.value);
  const yours = qualityTable(entry, 'passive-redundancy', products);
  assert.deepEqual(cells(yours, 'passive-redundancy').slice(0, 2), ['6 ticks', '4 W']);
  assert.deepEqual(cells(yours, 'active-redundancy').slice(0, 2), ['2 ticks', '6 W'], 'the other rows keep the option as built');
  const theirs = qualityTable(entry, 'active-redundancy', products);
  assert.deepEqual(cells(theirs, 'passive-redundancy').slice(0, 2), ['8 ticks', '4 W'], 'a model of another option is not the student’s row');
});

test('exercises 2 to 5 tables are unchanged by the student’s own model', async () => {
  const { qualityTable } = await tables;
  const { loadEntry } = await import('../../js/voidbound/exercise-registry.mjs');
  const { finishedVoyage } = require('../../tests/helpers/stargazer-voyages.js');
  const { projectOf, printProjectDsl, parseProject, openEntry } = await import('../../js/architecture-studio/project-versions.mjs');
  const voyage = await finishedVoyage('builders-machine');
  for (const id of ['new-instrument', 'keep-watching', 'last-light', 'builders-machine']) {
    const entry = await loadEntry(id);
    const { model, optionId } = voyage.products[id].design;
    // The model as the Studio reports it back: saved as its project and reopened.
    const reported = openEntry(parseProject(printProjectDsl(projectOf(model)))).design;
    const predictions = Object.fromEntries(entry.content.table.columns.filter(c => c.predict).map(c => [c.id, { choice: null }]));
    const asBuilt = qualityTable(entry, optionId, { decide: { predictions } });
    assert.deepEqual(qualityTable(entry, optionId, { decide: { predictions }, design: { model: reported } }), asBuilt, id);
  }
});

test('costs are the cells where the chosen design is worse', async () => {
  const { deadAir } = await content;
  const { qualityTable, costsAgainst } = await tables;
  assert.deepEqual(costsAgainst(qualityTable(await deadAirEntry, 'active-redundancy'), 'active-redundancy').map(c => c.columnId), ['power']);
  assert.deepEqual(costsAgainst(qualityTable(await deadAirEntry, 'passive-redundancy'), 'passive-redundancy').map(c => c.columnId), ['gap', 'testability']);
  assert.equal(costsAgainst(qualityTable(await deadAirEntry, 'passive-redundancy'), 'passive-redundancy')[0].text,
    'Longest wait for a fan command: 8 ticks (measured), against 2 ticks with Active redundancy on two rails');
});

test('the quality sheet gets one entry per column of the student’s row', async () => {
  const { deadAir } = await content;
  const { qualityTable, sheetEntriesFor } = await tables;
  const entries = sheetEntriesFor(qualityTable(await deadAirEntry, 'passive-redundancy'), deadAir);
  assert.deepEqual(entries[0], {
    quality: 'Availability', scenario: 'Longest wait for a fan command', value: '8 ticks', evidence: 'measured',
    exercise: 'Dead Air', decision: 'Passive redundancy on two rails', optionId: 'passive-redundancy',
  });
  assert.deepEqual(entries.map(e => e.quality), ['Availability', 'Energy', 'Testability']);
});

const records = import('../../js/voidbound/decision-record.mjs');

async function draftFor(optionId) {
  const { deadAir } = await content;
  const { qualityTable } = await tables;
  const { draftRecord } = await records;
  return draftRecord(deadAir, qualityTable(await deadAirEntry, optionId), optionId);
}

test('a draft fills the driver, the mechanism and the table’s other passing row, and leaves the cost to the student', async () => {
  const { deadAir } = await content;
  const record = await draftFor('passive-redundancy');
  assert.equal(record.scenario, deadAir.card.statement);
  assert.equal(record.decision, deadAir.options.find(o => o.id === 'passive-redundancy').decision);
  assert.equal(record.mechanism, deadAir.record.mechanism);
  assert.deepEqual(record.alternatives, ['Active redundancy on two rails: meets the card; longest wait for a fan command: 2 ticks; ' +
    'power for the oxygen controllers with both rails up: 6 W; exercising the recovery path: Both paths run all the time']);
  assert.deepEqual([record.cost, record.evidenceRun, record.revisitIf], ['', null, []]);
});

test('the cost must cite a number from the student’s own row to pass without a question', async () => {
  const { deadAir } = await content;
  const { qualityTable } = await tables;
  const { citesOwnNumber } = await records;
  const passive = qualityTable(await deadAirEntry, 'passive-redundancy');
  assert.equal(citesOwnNumber('An 8-tick wait after a rail fails', passive), true);
  assert.equal(citesOwnNumber('It draws 4 W', passive), true);
  assert.equal(citesOwnNumber('Active would cost 6 W', passive), false, '6 W is the other row’s number');
  assert.equal(citesOwnNumber('A slower takeover', passive), false);
  assert.equal(citesOwnNumber('Half as much power again, 6 W', qualityTable(await deadAirEntry, 'active-redundancy')), true);
});

test('the run that could have proved the decision wrong is chosen from the runs the student made', async () => {
  const { deadAir } = await content;
  const { runChoices } = await records;
  const { emptyProducts } = await import('../../js/voidbound/voyage-save.mjs');
  const products = emptyProducts();
  products.diagnose.ranBroken = true;
  products.design.runs = [
    { optionId: 'both-on-b', stimulusId: 'rail-a' }, { optionId: 'passive-redundancy', stimulusId: 'rail-a' },
    { optionId: 'passive-redundancy', stimulusId: 'rail-b' }, { optionId: 'passive-redundancy', stimulusId: 'rail-a' },
  ];
  const choices = runChoices(deadAir, products, 'passive-redundancy');
  assert.deepEqual(choices.map(c => c.label), [
    'Cut rail A on Both controllers on rail A, warm spare (as found)', 'Cut rail A on Both controllers on rail B, warm spare',
    'Cut rail A on Passive redundancy on two rails, your design', 'Cut rail B on Passive redundancy on two rails, your design',
  ]);
  assert.deepEqual(choices.map(c => c.correct), [false, false, true, true]);
  assert.equal(choices[0].feedback, 'That run tested Both controllers on rail A, warm spare (as found), not your design, so nothing it showed could prove your decision wrong.');
});

test('revisit choices are the stimuli the design does not survive', async () => {
  const { deadAir } = await content;
  const { revisitChoices } = await records;
  assert.deepEqual(revisitChoices(deadAir, 'passive-redundancy').map(c => c.id), ['both-rails', 'shared-defect', 'tighter-card']);
  assert.deepEqual(revisitChoices(deadAir, 'active-redundancy').map(c => c.id), ['both-rails', 'shared-defect']);
});

test('a record needs the cost, a run of the student’s own design and a condition', async () => {
  const { recordProblems } = await records;
  const { deadAir } = await content;
  const draft = await draftFor('passive-redundancy');
  const mine = { id: 'passive-redundancy:rail-a', label: 'Cut rail A', correct: true };
  assert.deepEqual(recordProblems(draft, deadAir), ['Write the cost you accept.', 'Choose the run that could have proved this decision wrong.',
    'Choose at least one condition that would reverse this decision.']);
  const complete = { ...draft, cost: 'An 8-tick wait.', evidenceRun: mine, revisitIf: ['both-rails'] };
  assert.deepEqual(recordProblems(complete, deadAir), []);
  assert.deepEqual(recordProblems({ ...complete, cost: '  \n ' }, deadAir), ['Write the cost you accept.']);
  assert.deepEqual(recordProblems({ ...complete, cost: 'x'.repeat(2001) }, deadAir), ['Keep the cost under 2,000 characters.']);
  assert.deepEqual(recordProblems({ ...complete, evidenceRun: { ...mine, correct: false } }, deadAir),
    ['Choose a run of your own design: only that run could have proved this decision wrong.']);
});

test('record lines name each part the student can point to', async () => {
  const { deadAir } = await content;
  const { recordLines } = await records;
  const record = { ...(await draftFor('passive-redundancy')), revisitIf: ['both-rails'], cost: 'An 8-tick wait.',
    evidenceRun: { id: 'passive-redundancy:rail-a', label: 'Cut rail A on Passive redundancy on two rails, your design', correct: true } };
  const lines = recordLines(record, deadAir);
  assert.deepEqual(lines.map(l => l.id), ['scenario', 'decision', 'mechanism', 'alternatives', 'costs', 'evidence', 'revisit']);
  assert.equal(lines.find(l => l.id === 'revisit').text, 'Both rails fail together');
  assert.equal(lines.find(l => l.id === 'costs').text, 'An 8-tick wait.');
});

test('the decision lands in the Studio review', async () => {
  const { deadAir } = await content;
  const { withReview } = await records;
  const { startingDesign, options } = await designs;
  const { analyzeArchitecture } = await studio;
  const record = { ...(await draftFor('passive-redundancy')), revisitIf: ['both-rails'], cost: 'An 8-tick wait.',
    evidenceRun: { id: 'passive-redundancy:rail-a', label: 'Cut rail A on Passive redundancy on two rails, your design', correct: true } };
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
  assert.match(decision.evidence, /Cut rail A on Passive redundancy on two rails, your design$/);
  assert.match(decision.consequences, /^What blocked the measure: .*\nAn 8-tick wait\./);
  assert.equal(reviewed.review.requirements[0].markdown, 'Mara Voss — Rail A tripped.\n\nBoth share rail A.');
  assert.equal(design.review, undefined, 'the given design is left unchanged');
  // The frame's design runs both card checks: each rail cut costs three cycles while the warm spare takes over,
  // the second time in the other direction, because the roles stay swapped after the first takeover.
  const run = analyzeArchitecture(reviewed).simulated.workloads[0];
  assert.deepEqual([run.arrivals, run.observations[0].observed], [40, 34]);
  assert.equal(withReview(reviewed, { exercise: deadAir, record, quotes: [], notes: '' }).review.decisions.length, 1);
});
