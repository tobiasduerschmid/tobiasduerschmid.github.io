// Exercise 5, The Builders' Machine: the shell the student reads, the twelve probes they decide for, the fixed trace
// that measures the probes, the instrument's words, the exercise's content against the contract, and its ledger.
// Every expected number is worked out by hand in the comment beside it.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = file => import('../../js/voidbound/' + file);
const design = () => load('exercises/builders-machine-design.mjs');
const trace = () => load('measure-trace.mjs');

const central = { authority: 'central', versions: false, expiry: false };
const centralVersioned = { authority: 'central', versions: true, expiry: false };
const delegated = { authority: 'delegated', versions: true, expiry: true };
const kitesPatch = { authority: 'delegated', versions: true, expiry: false };

// ---------------------------------------------------------------- The fixed trace (plan E5.3)

test('last count’s plan, repeated without an expiry, would open 300 ms after the dim', async () => {
  const { TRACE } = await trace();
  // −1 140 000 + 1 140 300 = +300: the dim v6 predicted, before Sophia's revision moved it to 0.
  assert.equal(TRACE.previous.opensAtMs + TRACE.previous.repeatsEveryMs, 300);
  assert.equal(TRACE.offsetsMs.length, 12);
  assert.ok(TRACE.offsetsMs.every(offset => Math.abs(offset) <= 10), 'Mara: each clock is within ten milliseconds of the ship');
});

test('the link failing 250 ms before the dim: central opens none, delegated opens all twelve within 10 ms', async () => {
  const { traceRun } = await trace();
  for (const flags of [central, centralVersioned]) {
    const run = traceRun(flags, 'link-fails');
    // The command leaves at −100 ms, after the link went down at −250 ms: no probe hears it.
    assert.deepEqual([run.onTime, run.wrongMoment, run.noCommand.length], [0, 0, 12]);
  }
  for (const flags of [delegated, kitesPatch]) {
    const run = traceRun(flags, 'link-fails');
    // Plan 7 arrived at −59 900 ms. Each probe opens at its own 0, ship time −offset: from −10 (probe 12) to +9 (probe 1).
    assert.deepEqual([run.onTime, run.wrongMoment, run.spreadMs], [12, 0, 10]);
    assert.deepEqual(run.opened.map(item => item.atMs), [9, 7, 5, 3, 1, 0, -1, -2, -4, -6, -8, -10]);
    assert.ok(run.outcomes.every(item => item.heard === false), 'no report crosses a link that is down');
  }
});

test('last count’s command arriving 500 ms early fires every shutter unless commands carry a version', async () => {
  const { traceRun } = await trace();
  const plain = traceRun(central, 'late-command');
  assert.deepEqual([plain.onTime, plain.wrongMoment], [0, 12]);
  assert.ok(plain.opened.every(item => item.atMs === -500));
  // With a version, the probe has already acted on command 6 and ignores it; command 7 opens it at 0.
  for (const flags of [centralVersioned, delegated, kitesPatch]) {
    const run = traceRun(flags, 'late-command');
    assert.deepEqual([run.onTime, run.wrongMoment], [12, 0], flags.authority);
  }
});

test('the ship hears an opening 100 ms later, or has no report during a disconnection', async () => {
  const { traceRun } = await trace();
  const { probeReadout } = await load('probe-readout.mjs');
  // Ship time = opening by the probe’s clock minus its offset. The report spends another 100 ms on the link.
  const live = traceRun(centralVersioned, 'late-command');
  assert.ok(live.outcomes.every(item => item.atMs === 0 && item.reportAtMs === 100));
  assert.deepEqual(probeReadout(live).table.rows[0].slice(2), ['0 ms', '+100 ms']);
  const local = traceRun(delegated, 'late-command');
  assert.deepEqual([local.outcomes[11].reportAtMs, local.outcomes[0].reportAtMs], [90, 109]);
  assert.equal(traceRun(central, 'late-command').outcomes[0].reportAtMs, -400, 'a shutter opened at −500 ms');
  assert.ok(traceRun(delegated, 'link-fails').outcomes.every(item => item.reportAtMs === null));
  assert.equal(traceRun(kitesPatch, 'cut-off-probe').outcomes[6].reportAtMs, null, 'a late opening can go unreported');
});

test('a probe cut off before plan 7 reaches it rests with an expiry, and opens at ship time +299 ms without one', async () => {
  const { traceRun } = await trace();
  const resting = traceRun(delegated, 'cut-off-probe');
  assert.deepEqual([resting.onTime, resting.wrongMoment, resting.restingAndSaidWhy], [11, 0, [7]]);
  // Probe 7's plan 6 expired at −1 139 000 ms; its report waits for its link.
  assert.equal(resting.outcomes.find(item => item.probe === 7).heard, false);
  const patched = traceRun(kitesPatch, 'cut-off-probe');
  // Plan 6 repeats at +300 ms by probe 7's own clock, which reads 1 ms ahead of the ship's (offsets[6] = 1), so
  // the shutter opens at ship time +299. (The plan's table says +300, which is the probe's own clock.)
  assert.deepEqual([patched.onTime, patched.wrongMoment], [11, 1]);
  assert.deepEqual(patched.opened.find(item => item.probe === 7), { probe: 7, atMs: 299 });
  // Central sends live: probe 7 simply never hears the command.
  for (const flags of [central, centralVersioned]) {
    const run = traceRun(flags, 'cut-off-probe');
    assert.deepEqual([run.onTime, run.wrongMoment, run.noCommand], [11, 0, [7]]);
  }
});

test('only delegated control with a version and an expiry meets the card on the fixed trace', async () => {
  const { traceRun, meetsTraceMeasure, TRACE_STIMULI } = await trace();
  const meets = flags => TRACE_STIMULI.every(stimulusId => meetsTraceMeasure(traceRun(flags, stimulusId)));
  assert.deepEqual([central, centralVersioned, delegated, kitesPatch].map(meets), [false, false, true, false]);
  assert.throws(() => traceRun(delegated, 'ring-b-power'), /no stimulus ring-b-power/);
});

// ---------------------------------------------------------------- Part 1: the builders' shell (plan E5.1)

test('the shell validates, its peer-to-peer claim passes, and losing ring B leaves ring A turning', async () => {
  const { shellDesign, plateWorkloads } = await design();
  const { analyzeArchitecture, validateArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  assert.deepEqual(validateArchitecture(shellDesign(), { forRun: true }), []);
  const result = analyzeArchitecture(shellDesign(['B']));
  assert.deepEqual(result.styles, [], 'every plate’s rule both tells and hears a peer');
  const turned = Object.fromEntries(result.simulated.workloads.map(workload => [workload.id, [workload.observed, workload.arrivals]]));
  // A sense every 10 ms from 0 to 390 ms: 40 per plate. Ring B is down from 100 to 300 ms: the 20 senses at
  // 100, 110, …, 290 ms are lost.
  for (const { id, ring } of plateWorkloads) assert.deepEqual(turned[id], ring === 'A' ? [40, 40] : [20, 40], id);
});

// ---------------------------------------------------------------- Part 2: the probes (plan E5.2)

test('every probe design validates for a run, and central control is client–server', async () => {
  const { options } = await design();
  const { analyzeArchitecture, validateArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  for (const option of options) assert.deepEqual(validateArchitecture(option.build(), { forRun: true }), [], option.id);
  assert.deepEqual(analyzeArchitecture(options[0].build()).styles, []);
});

test('every named option is recognised; a changed fixed part is named', async () => {
  const { options, recognise, flagsOf, startingDesign, kitePatch } = await design();
  for (const option of options) assert.equal(recognise(option.build()).optionId, option.id);
  assert.equal(recognise(startingDesign()).optionId, 'central');
  const slower = structuredClone(options[3].build());
  slower.networkLinks[6].latencyMs = 50;
  assert.deepEqual(recognise(slower), { optionId: null, fixedPart: 'The Builders’ Machine keeps the link as Malik measured it: 100 ms each way between the ship and every probe.' });
  const moved = structuredClone(options[0].build());
  moved.instances[1].host = 'Stargazer';
  assert.match(recognise(moved).fixedPart, /each probe’s parts on that probe’s own computer/);
  // The Studio's editor may reorder fields; that is no change.
  const reordered = structuredClone(options[3].build());
  reordered.hosts = reordered.hosts.map(host => Object.fromEntries(Object.entries(host).reverse()));
  assert.equal(recognise(reordered).optionId, 'delegated');
  assert.deepEqual(flagsOf(kitePatch(options[3].build()).design), { authority: 'delegated', versions: true, expiry: false });
});

// ---------------------------------------------------------------- The entry against the contract

const entryOf = async () => (await load('exercises/builders-machine-entry.mjs')).entry;

test('The Builders’ Machine meets the contract after Dead Air, and its console reveal keeps the rules', async () => {
  const { contractProblems } = await load('exercise-contract.mjs');
  const { revealProblems, revealedParts } = await load('scaffold.mjs');
  const { entry: deadAir } = await load('exercises/dead-air-entry.mjs');
  const entry = await entryOf();
  assert.deepEqual(contractProblems(entry, [deadAir, entry]), []);
  assert.deepEqual(revealProblems([deadAir.content, entry.content]), []);
  const [reveal] = entry.content.console.reveals;
  // Everything Dead Air left hidden comes back at once.
  assert.ok(revealedParts(reveal, ['deployment-view', 'architecture-view']).includes('module-check'));
  assert.equal(entry.content.design.stuck, null, 'no coach');
});

test('only the delegated design with an expiry meets the card, and it is the only one that reaches Guard', async () => {
  const entry = await entryOf();
  const passing = entry.design.options.filter(option => entry.measuring.meetsCard(entry.measuring.measureAll(option.build())));
  assert.deepEqual(passing.map(option => option.id), ['delegated']);
  assert.deepEqual(entry.design.guardedDesigns().map(({ design }) => entry.design.recognise(design).optionId), ['delegated']);
});

test('the simple controls reach every named option and read back what the design is', async () => {
  const entry = await entryOf();
  const { applySimple, simpleValues, startingDesign, recognise } = entry.design;
  const id = design => recognise(design).optionId;
  let design = startingDesign();
  assert.deepEqual(simpleValues(design), { authority: 'central', versions: 'off', expiry: null });
  design = applySimple(design, 'versions', 'on');
  assert.equal(id(design), 'central-versioned');
  assert.equal(id(applySimple(design, 'expiry', 'on')), 'central-versioned', 'an expiry belongs to a delegated plan');
  design = applySimple(design, 'authority', 'delegated');
  assert.equal(id(design), 'delegated');
  assert.deepEqual(simpleValues(design), { authority: 'delegated', versions: null, expiry: 'on' });
  assert.equal(id(applySimple(design, 'expiry', 'off')), 'delegated-no-expiry');
  assert.equal(id(applySimple(design, 'authority', 'central')), 'central');
});

test('a plan without expiry acts on a superseded plan: the weak checks pass Kite’s patch and the right one fails it', async () => {
  const entry = await entryOf();
  const delegated = entry.design.options.find(option => option.id === 'delegated').build();
  const patch = entry.design.kitePatch(delegated).design;
  const { measure, meetsMeasure } = entry.measuring;
  // As step-guard.mjs runCheck runs a check: every stimulus it names, against the card's measure.
  const passes = (design, check) => (check.stimulusIds ?? [check.stimulusId]).every(stimulusId => meetsMeasure(measure(design, { stimulusId })));
  const checks = entry.content.guard.checks(entry.guardWords(delegated));
  assert.deepEqual(checks.map(check => [check.id, passes(patch, check)]), [['link', true], ['late', true], ['cut-off', false]]);
  assert.ok(checks.every(check => passes(delegated, check)), 'the student’s design passes every check');
  const words = entry.guardWords(delegated);
  assert.deepEqual(words, { probe: 7, atMs: 299 });
  const feedback = entry.content.guard.rightFailed(words);
  assert.match(feedback, /probe 7 opened 299 ms after the dim/);
  assert.match(feedback, /version can order only plans the probe has seen/i);
});

test('the shell diagnosis distinguishes independent work from covering lost work, with varied answer positions', async () => {
  const { diagnose } = (await entryOf()).content;
  const questions = [diagnose.prediction, ...diagnose.questions];
  const positions = questions.map(question => question.choices.findIndex(choice => choice.correct));
  assert.equal(new Set(positions).size, 3);
  const isolation = diagnose.questions.find(question => question.id === 'isolation');
  const right = isolation.choices.find(choice => choice.correct);
  assert.match(right.label, /A kept doing its own work.*required output/);
  assert.match(right.feedback, /40 of 40.*20 of 40.*fault isolation.*redundancy/);
});

test('the first comparison shows just the three measurements from the chosen design', async () => {
  const entry = await entryOf();
  const { qualityTable, measuredResults } = await load('quality-table.mjs');
  const table = measuredResults(qualityTable(entry, 'delegated'));
  assert.deepEqual(table.rows.map(row => row.optionId), ['delegated']);
  assert.deepEqual(table.columns.map(column => column.evidence), ['measured', 'measured', 'measured']);
  assert.deepEqual(table.rows[0].cells.map(cell => cell.value),
    ['12 of 12 open on time', 'No shutter acts on it', 'Probe 7 stays closed and reports why later; 11 others on time']);
});

test('the comparison and record reserve an unseen cutoff for Guard, then show it once tested', async () => {
  const entry = await entryOf();
  const { qualityTable } = await load('quality-table.mjs');
  const { draftRecord } = await load('decision-record.mjs');
  const { guard } = entry.content;
  const products = { design: { runs: [{ optionId: 'delegated-no-expiry', stimulusId: 'late-command' }] }, guard: { checks: [] } };
  const comparison = () => qualityTable(entry, 'delegated', products);
  const alternatives = () => draftRecord(entry.content, comparison(), 'delegated').alternatives.join(' ');
  const prompt = () => guard.checkQuestion(products);
  const checks = () => guard.checks(entry.content.sampleWords, products);
  const questions = () => [prompt(), ...checks().map(check => check.prediction)];
  const weak = checks().filter(check => !check.right).map(check => guard.weakPassed(entry.content.sampleWords, check));
  assert.ok(weak[0] !== weak[1]);
  assert.doesNotMatch([...questions(), ...weak, alternatives()].join(' '), /299 ms/);
  assert.ok(!comparison().rows.some(row => row.optionId === 'delegated-no-expiry'));
  assert.match(prompt(), /what do you expect/);
  products.guard.checks.push({ checkId: 'link', passed: true });
  assert.doesNotMatch(alternatives(), /299 ms/);
  products.guard.checks.push({ checkId: 'cut-off', passed: false });
  assert.match(alternatives(), /299 ms/);
  products.guard.checks = [];
  products.design.runs.push({ optionId: 'delegated-no-expiry', stimulusId: 'cut-off-probe' });
  assert.match(alternatives(), /299 ms/);
  assert.match(prompt(), /Why couldn’t its version/);
  assert.match(checks().find(check => check.right).prediction, /no newer version/);
});

// ---------------------------------------------------------------- What is on screen

test('the trace says it is not a simulation wherever one of its numbers is shown', async () => {
  const entry = await entryOf();
  const { TRACE_STIMULI } = await trace();
  for (const option of entry.design.options) {
    for (const stimulusId of TRACE_STIMULI) {
      const readout = entry.instrument.readout(entry.measuring.measure(option.build(), { stimulusId }));
      assert.match(readout.sentence, /^Calculated on a fixed trace, not simulated: /, option.id + ' ' + stimulusId);
      assert.ok(readout.assumes.some(text => /fixed trace, not simulated/.test(text)));
      assert.ok(readout.numbers.every(number => /fixed trace/.test(number.label)));
      assert.match(readout.table.caption, /fixed trace/);
    }
  }
  const { columns, notes } = entry.content.table;
  for (const column of columns.filter(item => item.evidence === 'measured')) assert.match(column.scenario, /\(fixed trace\)$/, column.id);
  assert.match(notes[0], /fixed trace, not simulated/);
  const guard = entry.content.guard;
  const words = entry.content.sampleWords;
  for (const text of [guard.patchText(words), guard.weakPassed(words), guard.rightFailed(words), guard.repairPassed(words)]) {
    assert.match(text, /fixed trace/, text);
  }
  assert.match(entry.content.words.designIntro, /fixed trace, not simulated/);
  // The shell's run is the Studio's own, and says that instead.
  const shell = entry.instrument.readout(entry.measuring.measure(entry.design.startingDesign(), { stimulusId: 'ring-b-power' }));
  assert.match(shell.sentence, /^Simulated in Architecture Studio: /);
  assert.match(shell.sentence, /ring A turns its mirrors 40 times of 40; every plate of ring B turns 20 of 40/);
});

test('the instrument’s sentences name what each design does on each test', async () => {
  const entry = await entryOf();
  const sentence = (optionId, stimulusId) => entry.instrument.readout(entry.measuring.measure(
    entry.design.options.find(option => option.id === optionId).build(), { stimulusId })).sentence;
  assert.match(sentence('central', 'link-fails'), /all twelve shutters stay closed and the dim is missed/);
  assert.match(sentence('delegated', 'link-fails'), /12 of 12 open within 10 ms of the dim\. No report reaches the ship while the link is down\./);
  assert.match(sentence('central', 'late-command'), /All 12 shutters open on it, 500 ms early/);
  assert.match(sentence('central-versioned', 'late-command'), /ignores it/);
  assert.match(sentence('delegated', 'cut-off-probe'), /Probe 7 still holds plan 6, whose expiry has passed\. It keeps its shutter closed and will report why when its link returns\. The other 11 open/);
  assert.match(sentence('delegated-no-expiry', 'cut-off-probe'), /opens 299 ms after the dim, on a plan that had been replaced/);
});

// What the exercises file says the exercise never claims, as patterns over every text the student can read.
const neverClaimed = [
  ['a cancellation reaches a probe that is cut off',
    /\b(cancel\w*|change\w*|new plan|plan 7)\b[^.;]*\b(reach\w*|arriv\w*|gets? through)\b[^.;]*\bcut off\b|\bcut off\b[^.;]*\b(still )?(gets?|receives?|hears?)\b[^.;]*\b(cancel\w*|change|new plan|plan 7)\b/i],
  ['an action completed when no trace came back',
    /\b(ship|crew|we|you)\b[^.;]*\b(knows?|confirm\w*|hears?|learns?|sees?)\b[^.;]*\b(opened|open on time|all twelve open)\b/i],
  ['the delegated design is safe beyond the tests shown',
    /\b(always|completely|fully|perfectly|guarantee\w*|in every case)\b[^.;]*\bsafe\b|\bsafe\b[^.;]*\b(always|in every case|whatever happens|from every)\b|\bcan(no|’)t go wrong\b/i],
  ['the builders’ shell cannot fail',
    /\b(shell|plates?)\b[^.;]*\b(cannot|can’t|never|could not)\b[^.;]*\b(fail|stop)\w*\b/i],
];

async function everyText() {
  const entry = await entryOf();
  const { textRefs } = await load('student-ledger.mjs');
  const { TRACE_STIMULI } = await trace();
  const readouts = entry.design.options.flatMap(option => TRACE_STIMULI.map(stimulusId =>
    entry.instrument.readout(entry.measuring.measure(option.build(), { stimulusId }))));
  readouts.push(entry.instrument.readout(entry.measuring.measure(entry.design.startingDesign(), { stimulusId: 'ring-b-power' })));
  const scenario = entry.scenario();
  const texts = [
    ...textRefs(entry.content).map(ref => ref.text),
    ...readouts.flatMap(readout => [readout.sentence, ...readout.assumes, readout.caption, readout.table.caption]),
    ...scenario.stakeholders.flatMap(person => [person.intro, ...person.turns.flatMap(turn => [turn.label, turn.reply])]),
  ];
  return texts;
}

test('no text claims what the exercise never claims', async () => {
  const texts = await everyText();
  assert.ok(texts.length > 100);
  for (const [claim, pattern] of neverClaimed) {
    assert.deepEqual(texts.filter(text => pattern.test(text)), [], claim);
  }
  const entry = await entryOf();
  const comparison = entry.content.record.comparison.feedback.join(' ');
  assert.match(comparison, /without a report the crew cannot confirm/i);
  assert.match(comparison, /these three tests/i);
});

test('each never-claimed pattern catches the claim it names', () => {
  const claims = [
    'The cancellation reaches probe 7 even though it is cut off.',
    'The ship knows all twelve opened.',
    'The delegated design is always safe.',
    'The builders’ shell cannot fail.',
  ];
  claims.forEach((text, index) => assert.match(text, neverClaimed[index][1], neverClaimed[index][0]));
});

// ---------------------------------------------------------------- The student's ledger (design section 23)

async function walked() {
  const { carriedLedger } = await load('student-ledger.mjs');
  const { entry: deadAir } = await load('exercises/dead-air-entry.mjs');
  const entry = await entryOf();
  const ledger = await entry.loadLedger();
  return { entry, ledger, src: await ledger.sources(), carried: carriedLedger([await deadAir.loadLedger()]) };
}
const rules = problems => problems.map(({ moment, rule }) => moment + ': ' + rule);

test('The Builders’ Machine’s ledger is sound with what Dead Air carries in', async () => {
  const { ledgerProblems } = await load('student-ledger.mjs');
  const { ledger, carried } = await walked();
  assert.deepEqual(ledgerProblems(ledger, carried), []);
});

test('every line of The Builders’ Machine fits what the student holds at that moment', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const { ledger, src, carried } = await walked();
  const problems = walkProblems(ledger, src, carried);
  assert.deepEqual(rules(problems.filter(problem => !problem.recorded)), []);
  assert.deepEqual(rules(problems.filter(problem => problem.recorded)), ledger.recordedBreaks.map(({ moment, rule }) => moment + ': ' + rule));
});

test('every text of The Builders’ Machine is walked', async () => {
  const { unwalkedTexts } = await load('student-ledger.mjs');
  const { entry, ledger, src } = await walked();
  assert.deepEqual(unwalkedTexts(entry.content, ledger, src), []);
});

test('the walk catches a line that tells the student what they find out later', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const { ledger, src, carried } = await walked();
  const early = 'With the link down, the ship’s commands cannot cross the link, so central control loses the dim.';
  const changed = { ...ledger, moments: ledger.moments.map(moment => moment.id === 'a-link' ? { ...moment, text: () => [early] } : moment) };
  assert.ok(rules(walkProblems(changed, src, carried)).includes('a-link: gives away link-kills-central'));
});
