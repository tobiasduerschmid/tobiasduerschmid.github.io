// Exercise 2 of Stargazer, A New Instrument Before Dawn: the heat camera joins the analysis as pipes and filters or
// through a shared repository, and each design is judged by what a change touches. These tests read the exercise's
// own modules (js/voidbound/exercises/new-instrument*.mjs, measure-change.mjs, change-readout.mjs) without a browser.
// Every count below was worked out by hand from the counting rules in docs/stargazer-exercises.md and the module
// lists in new-instrument-design.mjs; the replay counts come from Studio runs.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = file => import('../../js/voidbound/' + file);
const design = () => load('exercises/new-instrument-design.mjs');
const measuring = () => load('measure-change.mjs');
const right = choice => ({ choice, correct: true, tries: 1 });

// ---------------------------------------------------------------- E2.1 The starting design

test('the starting design validates for a run, its pipes-and-filters claim passes and the replay gives 10 lines of 10', async () => {
  const { startingDesign, styleViolations, moduleViolations } = await design();
  const { validateArchitecture, analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const start = startingDesign();
  assert.deepEqual(validateArchitecture(start, { forRun: true }), []);
  assert.equal(start.styleClaims[0].profile, 'pipes-and-filters');
  assert.deepEqual(styleViolations(start), []);
  assert.deepEqual(moduleViolations(start), []);
  const replay = analyzeArchitecture(start).simulated.workloads.find(workload => workload.id === 'replay');
  assert.deepEqual([replay.arrivals, replay.observed], [10, 10]);
});

test('every named design validates, keeps its style claim and replays all 10 report lines', async () => {
  const { options, startingDesign, styleViolations } = await design();
  const { validateArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { replayLines } = await measuring();
  for (const option of options) {
    const built = option.build(startingDesign());
    assert.deepEqual(validateArchitecture(built, { forRun: true }), [], option.id);
    assert.deepEqual(styleViolations(built), [], option.id);
    assert.equal(replayLines(built), 10, option.id);
  }
});

// ---------------------------------------------------------------- E2.2 Named designs and recognition

test('every named option is recognised; a changed fixed part is named', async () => {
  const { options, recognise, startingDesign, pipelineWithHeat } = await design();
  for (const option of options) assert.equal(recognise(option.build(startingDesign())).optionId, option.id);
  const faster = structuredClone(pipelineWithHeat(startingDesign()));
  faster.types.find(type => type.id === 'DetectPulses').handlers[0].outcomes[0].durationMs = 1;
  assert.deepEqual(recognise(faster), { optionId: null, fixedPart: 'A New Instrument keeps every service time as the crew measured it.' });
});

test('a second reader on a pipe and a renamed module are named as fixed parts', async () => {
  const { recognise, startingDesign, pipelineWithHeat } = await design();
  const twoReaders = pipelineWithHeat(startingDesign());
  twoReaders.connectorInstances.find(pipe => pipe.id === 'p3').attachments.push({ role: 'reader', endpoint: 'report.pulse' });
  assert.deepEqual(recognise(twoReaders), { optionId: null, fixedPart: 'A New Instrument keeps each pipe with one reader, as the crew wired them.' });
  const renamed = startingDesign();
  renamed.review.modules.find(module => module.id === 'report').id = 'printer';
  assert.deepEqual(recognise(renamed), { optionId: null, fixedPart: 'A New Instrument counts changes against the crew’s module list, so it keeps the modules as they are named there.' });
});

test('the raw-format repository breaks a module rule', async () => {
  const { moduleViolations, styleViolations, repositoryRawHeat, startingDesign } = await design();
  const raw = repositoryRawHeat(startingDesign());
  assert.deepEqual(moduleViolations(raw).map(violation => violation.id), ['matchHeat']);
  assert.match(moduleViolations(raw)[0].message, /matchHeat on layer 3 uses heatInstrument on layer 1/);
  assert.deepEqual(styleViolations(raw), []);
});

// ---------------------------------------------------------------- E2.3 Counting what a change touches

const footprint = (added, edited, contracts, schemaReaders) => ({ added, edited, contracts, schemaReaders, counted: edited.length + contracts.length + schemaReaders.length });

test('the counting rules: an edit counts one, a changed contract one more, each reader of a changed format one', async () => {
  const { changeFootprint } = await measuring();
  const row = (id, extra = {}) => ({ id, layer: 3, uses: [], contract: 'c', params: {}, reads: [], writes: [], ...extra });
  const before = { modules: [row('a', { writes: ['k'] }), row('b', { reads: ['k'] }), row('c', { reads: ['k'] })], formats: { k: 'v1' } };
  const after = structuredClone(before);
  after.modules[0].contract = 'c2';
  after.modules.push(row('d'));
  after.formats.k = 'v2';
  after.formats.n = 'v1';
  assert.deepEqual(changeFootprint(before, after), footprint(['d'], ['a'], ['a'], ['b', 'c']));
  assert.equal(changeFootprint(before, after).counted, 4);
});

test('adding the heat stream, widening the window and replacing the optical camera, counted for each design', async () => {
  const { options, startingDesign } = await design();
  const { measure } = await measuring();
  const built = id => options.find(option => option.id === id).build(startingDesign());
  const count = (id, stimulusId) => {
    const { added, edited, contracts, schemaReaders, counted } = measure(built(id), { stimulusId });
    return { added, edited, contracts, schemaReaders, counted };
  };
  // Pipes and filters: the matcher goes into the pipe between the detector and the report, so the report's input moves.
  assert.deepEqual(count('pipeline-heat', 'add-heat'), footprint(['heatInstrument', 'heatInput', 'matchHeat', 'matchLog'], ['report'], [], []));
  assert.deepEqual(count('pipeline-heat', 'widen-window'), footprint([], ['matchHeat'], [], []));
  assert.deepEqual(count('pipeline-heat', 'replace-optical'), footprint([], [], [], ['opticalInput']));
  // Shared repository: the heat camera's adapter writes a new kind of observation; no reader changes.
  assert.deepEqual(count('repository-heat', 'add-heat'), footprint(['heatInstrument', 'heatAdapter', 'matchHeat', 'matchLog'], [], [], []));
  assert.deepEqual(count('repository-heat', 'widen-window'), footprint([], ['matchHeat'], [], []));
  assert.deepEqual(count('repository-heat', 'replace-optical'), footprint([], [], [], ['opticalAdapter']));
  assert.deepEqual(count('repository-raw-heat', 'add-heat'), footprint(['heatInstrument', 'heatAdapter', 'matchHeat', 'matchLog'], [], [], []));
  assert.equal(count('repository-raw-heat', 'widen-window').counted, 1);
  assert.equal(count('repository-raw-heat', 'replace-optical').counted, 1);
  // The design as found is measured as Kite would add the heat stream to it, which Diagnose runs.
  assert.deepEqual(count('as-found', 'add-heat'), footprint(['heatInstrument', 'heatInput', 'matchHeat', 'matchLog'], ['report'], [], []));
});

test('the card is met by the pipeline and the repository with the heat stream, not by the design as found or the raw-format repository', async () => {
  const { options, startingDesign } = await design();
  const { measure, measureAll, meetsCard } = await measuring();
  const all = id => measureAll(options.find(option => option.id === id).build(startingDesign()));
  assert.deepEqual(options.map(option => [option.id, meetsCard(all(option.id))]),
    [['as-found', false], ['pipeline-heat', true], ['repository-heat', true], ['repository-raw-heat', false]]);
  assert.equal(all('repository-raw-heat')['add-heat'].rulesBroken, 1);
  assert.equal(all('as-found')['add-heat'].heatJoined, false);
  // One change measured in under 50 ms once the engine is warm.
  const raw = options.at(-1).build(startingDesign());
  const started = performance.now();
  measure(raw, { stimulusId: 'widen-window' });
  assert.ok(performance.now() - started < 50);
});

// ---------------------------------------------------------------- E2.5 The change count's readout

test('the readout sentence names the edited module and why it counts', async () => {
  const { options, startingDesign } = await design();
  const { measure } = await measuring();
  const { changeReadout } = await load('change-readout.mjs');
  const built = id => options.find(option => option.id === id).build(startingDesign());
  assert.equal(changeReadout(measure(startingDesign(), { stimulusId: 'add-heat' })).sentence,
    'Adding the heat stream to today’s pipeline: 4 modules added, 1 existing module edited (report: its input now comes from matchHeat), ' +
    'no public contract changed and module rules hold. The replay gives 10 report lines of 10.');
  assert.equal(changeReadout(measure(built('repository-heat'), { stimulusId: 'widen-window' })).sentence,
    'Widening the match window from 100 to 200 ms: 1 existing module edited (matchHeat: its window changed from 100 to 200 ms), ' +
    'no public contract changed and module rules hold. The replay gives 10 report lines of 10.');
  assert.match(changeReadout(measure(built('pipeline-heat'), { stimulusId: 'replace-optical' })).sentence,
    /^Replacing the optical camera: 1 existing module edited \(opticalInput: it reads the optical camera’s raw format, which changed\)/);
  assert.match(changeReadout(measure(built('repository-raw-heat'), { stimulusId: 'add-heat' })).sentence,
    /no existing module edited, no public contract changed and 1 module rule broken \(matchHeat on layer 3 uses heatInstrument on layer 1\)/);
});

test('the readout marks every module of the design once, layer by layer, each with a word', async () => {
  const { options, startingDesign } = await design();
  const { measure } = await measuring();
  const { changeReadout, MARK_WORDS } = await load('change-readout.mjs');
  for (const option of options) {
    const built = option.build(startingDesign());
    const { rows } = changeReadout(measure(built, { stimulusId: 'add-heat' }));
    const names = rows.map(row => row.module);
    const listed = (option.id === 'as-found' ? options[1].build(startingDesign()) : built).review.modules.map(item => item.id);
    assert.deepEqual([...names].sort(), [...listed].sort(), option.id);
    assert.deepEqual(rows.map(row => row.layer), [...rows.map(row => row.layer)].sort(), option.id + ' in layer order');
    for (const row of rows) assert.equal(row.word, MARK_WORDS[row.mark]);
  }
});

// ---------------------------------------------------------------- E2.4 to E2.9 The entry against the contract

const entries = async () => {
  const { entry: deadAir } = await load('exercises/dead-air-entry.mjs');
  const { entry } = await load('exercises/new-instrument-entry.mjs');
  return { deadAir, entry };
};
// The change count is a console part W1 adds to console-parts.mjs when it registers the exercise; until then the
// reveal that brings it back is the one problem the contract finds.
const awaitingChangeCountPart = problem => /new-instrument-change-count: (change-count is not a part of the console|Kite names no part he reveals)/.test(problem);

test('the entry meets the contract after Dead Air, apart from the console part W1 adds', async () => {
  const { contractProblems } = await load('exercise-contract.mjs');
  const { deadAir, entry } = await entries();
  assert.deepEqual(contractProblems(entry, [deadAir, entry]).filter(problem => !awaitingChangeCountPart(problem)), []);
});

test('the predicted cells stay hidden until predicted, and their right choices are the counted cells of each passing design', async () => {
  const { qualityTable } = await load('quality-table.mjs');
  const { entry: own } = await entries();
  const hidden = qualityTable(own, 'repository-heat', { decide: { predictions: {} } });
  assert.deepEqual(hidden.pending, ['add-heat', 'widen-window']);
  assert.deepEqual(hidden.rows.find(row => row.isYours).cells.filter(cell => cell.hidden).map(cell => cell.columnId), ['add-heat', 'widen-window']);
  const entry = own;
  const predicted = { decide: { predictions: { 'add-heat': { choice: '1' }, 'widen-window': { choice: '1' } } } };
  const table = qualityTable(entry, 'pipeline-heat', predicted);
  for (const column of entry.content.table.columns.filter(item => item.predict)) {
    const index = table.columns.findIndex(item => item.id === column.id);
    for (const row of table.rows.filter(item => item.meetsCard)) {
      assert.equal(column.predict.correct(row.optionId), String(row.cells[index].rank), column.id + ' ' + row.optionId);
    }
  }
  // The window costs the same in both designs; adding the heat stream does not.
  const cells = id => table.rows.filter(row => row.meetsCard).map(row => row.cells[table.columns.findIndex(item => item.id === id)].value);
  assert.deepEqual(cells('widen-window'), ['1 module edited: matchHeat', '1 module edited: matchHeat']);
  assert.deepEqual(cells('add-heat'), ['1 module edited: report', '0 modules edited']);
});

test('each passing design costs something against the other', async () => {
  const { qualityTable, costsAgainst } = await load('quality-table.mjs');
  const { entry } = await entries();
  const predicted = { decide: { predictions: { 'add-heat': { choice: '1' }, 'widen-window': { choice: '1' } } } };
  const qualityTableOf = id => qualityTable(entry, id, predicted);
  assert.deepEqual(costsAgainst(qualityTableOf('pipeline-heat'), 'pipeline-heat').map(cost => cost.columnId), ['add-heat']);
  assert.deepEqual(costsAgainst(qualityTableOf('repository-heat'), 'repository-heat').map(cost => cost.columnId), ['mid-run']);
});

test('the weak checks pass the patch and the rules check fails it; the repair passes', async () => {
  const { runCheck } = await import('../../js/voidbound/step-guard.mjs').catch(() => ({}));
  const { entry } = await entries();
  const run = (check, model) => (runCheck ? runCheck(entry, check, model, {}) : check.run(model, entry, {}));
  for (const { design: model, controls } of entry.design.guardedDesigns()) {
    const words = entry.guardWords(model, controls);
    const patch = entry.design.kitePatch(model, controls).design;
    const checks = entry.content.guard.checks(words);
    assert.deepEqual(checks.map(check => [check.id, run(check, patch)]), [['replay', true], ['window', true], ['rules', false]], controls.style);
    assert.equal(run(checks.find(check => check.right), model), true, controls.style);
    assert.equal(entry.content.guard.rightFailed(words), 'Failed: matchHeat on layer 3 uses heatInstrument on layer 1.');
    assert.equal(entry.measuring.measure(patch, { stimulusId: entry.content.guard.missedStimulus(words) }).rulesBroken, 1);
  }
});

test('Kite’s correction names what the matcher reads in the student’s own style', async () => {
  const { entry } = await entries();
  const corrections = entry.design.guardedDesigns().map(({ design: model, controls }) => entry.content.guard.correction(entry.guardWords(model, controls)));
  assert.deepEqual(corrections, [
    'You caught a layer bypass. The matcher reads the heat input’s readings again, and the module rules check is clean.',
    'You caught a layer bypass. The matcher reads heat observations from the store again, and the module rules check is clean.',
  ]);
});

test('the coach’s style control and the simple control build each style, and the design reads back the style', async () => {
  const { entry } = await entries();
  const start = entry.design.startingDesign();
  for (const style of ['pipeline', 'repository']) {
    const built = entry.design.applyControl(start, 'style', style);
    assert.deepEqual(entry.design.controlValues(built), { style });
    assert.equal(entry.design.recognise(built).optionId, style + '-heat');
    assert.deepEqual(entry.design.applySimple(start, 'style', style), built);
  }
  assert.deepEqual(entry.design.simpleValues(start), { style: null });
});

test('Design’s tasks follow the student’s design and the change requests read on it', async () => {
  const { newInstrument } = await load('exercises/new-instrument.mjs');
  const { emptyProducts } = await load('voyage-save.mjs');
  const products = emptyProducts();
  const state = () => Object.fromEntries(newInstrument.design.tasks.map(task => [task.id, task.done(products, {})]));
  products.design.optionId = 'as-found';
  assert.deepEqual(state(), { build: false, rules: false, compare: false, count: false });
  products.design.optionId = 'repository-raw-heat';
  products.design.runs = [{ optionId: 'repository-raw-heat', stimulusId: 'add-heat' }];
  assert.deepEqual(state(), { build: true, rules: false, compare: true, count: false });
  products.design.optionId = 'repository-heat';
  products.design.runs = ['add-heat', 'widen-window', 'replace-optical'].map(stimulusId => ({ optionId: 'repository-heat', stimulusId }));
  assert.deepEqual(state(), { build: true, rules: true, compare: true, count: true });
});

test('Diagnose and Guard finish on the right answers, and the plan reads as one line', async () => {
  const { newInstrument } = await load('exercises/new-instrument.mjs');
  const { emptyProducts } = await load('voyage-save.mjs');
  const products = emptyProducts();
  const step = id => newInstrument.steps.find(item => item.id === id);
  products.diagnose = { ...products.diagnose, prediction: right('report'), ranBroken: true, questions: { blocker: right('wired-in-order') } };
  assert.equal(step('diagnose').done(products), true);
  products.guard = { ...products.guard, brokenLine: right('decision'), checks: [{ checkId: 'replay', passed: true }, { checkId: 'rules', passed: false }] };
  assert.equal(step('guard').done(products), false);
  assert.equal(step('guard').next(products).text, 'ask Kite to repair the patch');
  products.guard.checks.push({ checkId: 'rules', passed: true });
  assert.equal(step('guard').done(products), true);
  assert.equal(newInstrument.design.plan.sentence({ style: 'repository', 'add-heat': '0', 'widen-window': '1' }),
    'I will build a shared repository; adding the heat stream will edit 0 existing modules, and widening the window 1.');
});

test('the interview gives Sophia, Mara and the captain, recorded openings and unrecorded turns, and backs each card part with a quote', async () => {
  const { newInstrument, newInstrumentScenario } = await load('exercises/new-instrument.mjs');
  const { crewScenario } = await load('crew-dialogue.mjs');
  const scenario = newInstrumentScenario(crewScenario(1));
  assert.deepEqual(scenario.stakeholders.map(person => person.name), ['Sophia Ko', 'Mara Chawla', 'Minho Ko']);
  // The openings are recorded (voidbound-recordings.test.js checks each recording); the turns wait for the
  // student's questions to be recorded.
  for (const person of scenario.stakeholders) {
    assert.equal(person.unrecorded, undefined);
    for (const turn of person.turns) assert.equal(turn.unrecorded, true, turn.id);
  }
  const evidence = new Set(scenario.stakeholders.flatMap(person => person.turns).filter(turn => turn.evidence).map(turn => turn.id));
  for (const part of newInstrument.card.parts) assert.ok(evidence.has(part.quotes), part.id);
  assert.equal(newInstrument.payoff.unrecorded, true);
});

// ---------------------------------------------------------------- The student's ledger, carried from Dead Air

async function walked() {
  const { carriedLedger, ledgerProblems, walkProblems, unwalkedTexts } = await load('student-ledger.mjs');
  const { deadAir, entry } = await entries();
  const carried = carriedLedger([await deadAir.loadLedger()]);
  const ledger = await entry.loadLedger();
  const src = await ledger.sources();
  return { entry, ledger, src, carried, ledgerProblems, walkProblems, unwalkedTexts };
}

test('A New Instrument’s ledger is sound and every line fits what the student holds at that moment', async () => {
  const { entry, ledger, src, carried, ledgerProblems, walkProblems, unwalkedTexts } = await walked();
  assert.deepEqual(ledgerProblems(ledger, carried), []);
  assert.deepEqual(walkProblems(ledger, src, carried).map(({ moment, rule }) => moment + ': ' + rule), []);
  assert.deepEqual(unwalkedTexts(entry.content, ledger, src), []);
});

test('the walk catches a line that names the pipeline’s edit before Diagnose runs it', async () => {
  const { ledger, src, carried, walkProblems } = await walked();
  const early = { ...ledger, moments: ledger.moments.map(moment => (moment.id === 'listen-intro'
    ? { ...moment, text: () => ['Adding the heat stream: 1 existing module edited (report: its input now comes from matchHeat).'] } : moment)) };
  const found = walkProblems(early, src, carried).filter(problem => problem.moment === 'listen-intro').map(problem => problem.rule);
  assert.ok(found.includes('gives away downstream-edit'));
  assert.ok(found.some(rule => /^uses (module|matcher) before/.test(rule)));
});

test('the camera replacement called in at Last Light names the module the student’s own design touched', async () => {
  const { newInstrument } = await import('../../js/voidbound/exercises/new-instrument.mjs');
  const [item] = newInstrument.calledIn;
  const products = optionId => ({ design: { optionId } });
  assert.match(item.sentence({}, null, products('repository-heat')), /touched one module, its adapter,/);
  assert.match(item.sentence({}, null, products('pipeline-heat')), /touched one module, its input filter,/);
});
