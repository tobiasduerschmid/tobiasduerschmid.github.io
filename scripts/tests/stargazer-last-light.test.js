// Exercise 4 of Stargazer, Last Light: one processor, four jobs that depend on the pods' position report, and ten
// ticks a frame. Who is served first is the processor's scheduling, who must be sure is the connection, and who
// gets less is the sampling. Every expected number here was checked by a Studio run or by hand (see each test).
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = file => import('../../js/voidbound/' + file);
const design = () => load('exercises/last-light-design.mjs');

// ---------------------------------------------------------------- E4.1 and E4.2: the design and its named options

test('the design as found validates for a run, and every named option is recognised as itself', async () => {
  const { validateArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { startingDesign, options, recognise } = await design();
  assert.deepEqual(validateArchitecture(startingDesign(), { forRun: true }), []);
  assert.deepEqual(options.map(option => option.id),
    ['as-found', 'all-subscribe', 'call-both-full', 'call-voice-full', 'call-charts-full', 'call-both-sampled']);
  for (const option of options) {
    const built = option.build(startingDesign());
    assert.deepEqual(validateArchitecture(built, { forRun: true }), [], option.id + ' validates');
    assert.equal(recognise(built).optionId, option.id);
  }
});

test('the frame plan is read from the design: the processor’s scheduling and what runs sampled', async () => {
  const { startingDesign, withFrame, frameOf, recognise } = await design();
  assert.deepEqual(frameOf(startingDesign()), { connection: 'called-in-turn', scheduling: 'arrival', voice: 'full', charts: 'full' });
  const planned = withFrame(startingDesign(), { connection: 'call-for-pod-air', scheduling: 'priority', voice: 'sampled' });
  assert.deepEqual(frameOf(planned), { connection: 'call-for-pod-air', scheduling: 'priority', voice: 'sampled', charts: 'full' });
  // The scheduling is a control, not an option: both passing policies are the same named design.
  assert.equal(recognise(planned).optionId, 'call-charts-full');
  assert.equal(recognise(withFrame(planned, { scheduling: 'deadline' })).optionId, 'call-charts-full');
});

test('a changed fixed part is named, not measured', async () => {
  const { startingDesign, recognise } = await design();
  const faster = structuredClone(startingDesign());
  faster.types.find(type => type.id === 'PodAir').handlers[0].outcomes[0].durationMs = 1;
  assert.deepEqual(recognise(faster), { optionId: null, fixedPart: 'Last Light keeps crew air’s and pod air’s service times as Mara measured them: 2 ticks each.' });
  const twoLanes = structuredClone(startingDesign());
  twoLanes.hosts.find(host => host.id === 'Processor').slots = 2;
  assert.match(recognise(twoLanes).fixedPart, /one processor with one lane/);
  const reordered = structuredClone(startingDesign());
  reordered.workloads.reverse();
  assert.match(recognise(reordered).fixedPart, /crew air’s report first/);
  const later = structuredClone(startingDesign());
  later.workloads.find(item => item.id === 'podAir').deadlineMs = 6;
  assert.match(recognise(later).fixedPart, /deadlines/);
});

// ---------------------------------------------------------------- E4.3: the docking frame, from Studio runs

// Each row: a frame plan on a design whose reports all wait at the processor together (subscriptions and a call for
// pod air), and the tick each job finished, from the Studio's run (scratch run 2026-12-21; the plan's E4.3 table).
const frameRows = [
  ['arrival', 'full', 'full', { crewAir: 2, charts: 6, voice: 9, podAir: 11 }, ['voice', 'podAir']],
  ['arrival', 'sampled', 'sampled', { crewAir: 2, charts: 4, voice: 5, podAir: 7 }, ['podAir']],
  ['deadline', 'full', 'full', { crewAir: 2, charts: 11, voice: 7, podAir: 4 }, ['charts']],
  ['deadline', 'sampled', 'full', { crewAir: 2, charts: 9, voice: 5, podAir: 4 }, []],
  ['deadline', 'full', 'sampled', { crewAir: 2, charts: 9, voice: 7, podAir: 4 }, []],
  ['deadline', 'sampled', 'sampled', { crewAir: 2, charts: 7, voice: 5, podAir: 4 }, []],
];

test('the docking frame finishes each job at the tick the Studio measures, for every scheduling policy', async () => {
  const { startingDesign, withFrame } = await design();
  const { measure } = await load('measure-frame.mjs');
  for (const [scheduling, voice, charts, finish, late] of frameRows) {
    const policies = scheduling === 'deadline' ? ['deadline', 'priority'] : [scheduling];
    for (const policy of policies) {
      const planned = withFrame(startingDesign(), { connection: 'call-for-pod-air', scheduling: policy, voice, charts });
      const frame = measure(planned, { stimulusId: 'frame' });
      assert.deepEqual(frame.finish, finish, `${policy}, voice ${voice}, charts ${charts}`);
      assert.deepEqual(frame.late, late, `${policy}, voice ${voice}, charts ${charts}: late`);
    }
  }
});

test('the frame agrees with a one-lane scheduler that ranks every report waiting at tick 0', async () => {
  // The Studio on master starts the first report to reach an idle lane before the others arrive; a fix on a branch
  // ranks them all. Crew air's report is listed first and goes first under every policy either way, so the Studio's
  // frame equals this hand scheduler's, which ranks everything waiting, now and once the fix lands.
  const { startingDesign, withFrame } = await design();
  const { measure } = await load('measure-frame.mjs');
  const { LISTENERS } = await load('exercises/last-light-frame.mjs');
  const rank = {
    arrival: () => 0,
    deadline: (a, b) => a.deadline - b.deadline,
    priority: (a, b) => b.priority - a.priority,
  };
  for (const scheduling of ['arrival', 'deadline', 'priority']) {
    for (const voice of ['full', 'sampled']) {
      for (const charts of ['full', 'sampled']) {
        const ticks = { voice, charts };
        let now = 0;
        const expected = {};
        const waiting = LISTENERS.map((job, order) => ({ ...job, order }));
        waiting.sort((a, b) => rank[scheduling](a, b) || a.order - b.order);
        for (const job of waiting) {
          now += job.ticks[ticks[job.id] ?? 'full'];
          expected[job.id] = now;
        }
        const planned = withFrame(startingDesign(), { connection: 'call-for-pod-air', scheduling, voice, charts });
        assert.deepEqual(measure(planned, { stimulusId: 'frame' }).finish, expected, `${scheduling}, ${voice}, ${charts}`);
      }
    }
  }
});

test('calls in turn leave the processor nothing to choose: every policy takes the reports in the tracker’s order', async () => {
  // The tracker waits for each reply before its next call, so one report at a time reaches the processor: crew air
  // 0 to 2, the charts 2 to 6, the voice channel 6 to 9, then docking calls pod air, 9 to 11 (by hand).
  const { startingDesign, withFrame } = await design();
  const { measure } = await load('measure-frame.mjs');
  for (const scheduling of ['arrival', 'deadline', 'priority']) {
    const planned = withFrame(startingDesign(), { scheduling });
    const frame = measure(planned, { stimulusId: 'frame' });
    assert.deepEqual(frame.finish, { crewAir: 2, charts: 6, voice: 9, podAir: 11 }, scheduling);
    assert.equal(frame.oneAtATime, true);
  }
  const sampled = measure(withFrame(startingDesign(), { scheduling: 'deadline', voice: 'sampled', charts: 'sampled' }), { stimulusId: 'frame' });
  assert.deepEqual(sampled.finish, { crewAir: 2, charts: 4, voice: 5, podAir: 7 });
});

test('Kite’s sampled run in Diagnose: sampling alone leaves pod air late at tick 7', async () => {
  const { startingDesign } = await design();
  const { measure } = await load('measure-frame.mjs');
  const run = measure(startingDesign(), { stimulusId: 'kite-sampled' });
  assert.deepEqual(run.finish, { crewAir: 2, charts: 4, voice: 5, podAir: 7 });
  assert.deepEqual(run.late, ['podAir']);
});

test('three frame plans meet the card, each with pod air at tick 4 and no slack', async () => {
  const { options, startingDesign } = await design();
  const { measureAll, meetsCard } = await load('measure-frame.mjs');
  const passing = options.filter(option => meetsCard(measureAll(option.build(startingDesign()))));
  assert.deepEqual(passing.map(option => option.id), ['call-voice-full', 'call-charts-full', 'call-both-sampled']);
  for (const option of passing) assert.equal(measureAll(option.build(startingDesign())).frame.finish.podAir, 4);
});

test('publishing pod air loses docking’s answer', async () => {
  const { options, startingDesign, dockingKnows, kitePatch } = await design();
  const built = id => options.find(option => option.id === id).build(startingDesign());
  assert.equal(dockingKnows(built('call-both-sampled')), true);
  assert.equal(dockingKnows(built('as-found')), true);
  assert.equal(dockingKnows(built('all-subscribe')), false);
  const patched = kitePatch(built('call-both-sampled')).design;
  assert.equal(dockingKnows(patched), false);
  // The patch keeps the timing: pod air still finishes at tick 4.
  const { measure, meetsMeasure, meetsCard, measureAll } = await load('measure-frame.mjs');
  assert.equal(measure(patched, { stimulusId: 'frame' }).finish.podAir, 4);
  assert.equal(meetsMeasure(measure(patched, { stimulusId: 'frame' })), true);
  assert.equal(meetsCard(measureAll(patched)), false);
});

test('every named design’s own style claims pass the Studio’s style check', async () => {
  const { evaluateStyleClaim } = await import('../../js/architecture-studio/analysis.mjs');
  const { options, startingDesign } = await design();
  for (const option of options) {
    const built = option.build(startingDesign());
    for (const claim of built.styleClaims) assert.deepEqual(evaluateStyleClaim(built, claim), [], option.id + ' ' + claim.id);
  }
});

test('adding the bridge display edits the tracker only when it calls each listener in turn', async () => {
  const { options, startingDesign, bridgeDisplayEdits } = await design();
  const built = id => options.find(option => option.id === id).build(startingDesign());
  assert.deepEqual(bridgeDisplayEdits(built('as-found')), ['tracker']);
  assert.deepEqual(bridgeDisplayEdits(built('all-subscribe')), []);
  assert.deepEqual(bridgeDisplayEdits(built('call-both-sampled')), []);
});

test('a buffer twice as large lasts twice as long, and docking outlasts both', async () => {
  // Crew air, pod air and the voice channel in full take 7 of 10 ticks, so the charts get 3 of their 4: one tick
  // piles up a frame. Two frames of charts are 8 ticks, so 8 frames; four are 16 ticks, so 16 frames (by hand).
  const { bufferLastsFrames, lostAt, CHART_SHORTFALL_TICKS } = await load('measure-frame.mjs');
  assert.equal(CHART_SHORTFALL_TICKS, 1);
  assert.equal(bufferLastsFrames(2), 8);
  assert.equal(bufferLastsFrames(4), 16);
  assert.equal(lostAt(2, 20), 9);
  assert.equal(lostAt(4, 20), 17);
  assert.equal(lostAt(4, 12), null);
});

test('one measurement of a design change takes under 50 ms', async () => {
  const { options, startingDesign } = await design();
  const { measureAll } = await load('measure-frame.mjs');
  const built = options.at(-1).build(startingDesign());
  measureAll(built);
  const start = performance.now();
  measureAll(built);
  assert.ok(performance.now() - start < 50);
});

// ---------------------------------------------------------------- E4.5: the frame instrument's readout

async function readoutOf(frame, stimulusId = 'frame') {
  const { startingDesign, withFrame } = await design();
  const { measure } = await load('measure-frame.mjs');
  const { frameReadout } = await load('frame-readout.mjs');
  const planned = withFrame(startingDesign(), frame);
  return frameReadout(measure(planned, { stimulusId }), planned);
}

test('the readout sentence names when each job finished, what ran sampled, and a deadline met exactly', async () => {
  const passing = await readoutOf({ connection: 'call-for-pod-air', scheduling: 'deadline', voice: 'sampled', charts: 'full' });
  assert.equal(passing.sentence, 'Crew air finished at tick 2 and pod air at tick 4, exactly on its deadline. ' +
    'The voice channel ran sampled and finished at tick 5, the charts in full at tick 9.');
  const late = await readoutOf({ connection: 'call-for-pod-air', scheduling: 'deadline' });
  assert.match(late.sentence, /the charts in full at tick 11, 1 tick after their deadline of 10\.$/);
});

test('the readout says why scheduling changes nothing when the tracker calls each listener in turn', async () => {
  const asFound = await readoutOf({ scheduling: 'deadline' }, 'kite-sampled');
  assert.match(asFound.sentence, /^The tracker called each job in turn and waited for each reply, so the processor took one report at a time, in the tracker’s order\. /);
  assert.match(asFound.sentence, /pod air at tick 7, 3 ticks after its deadline of 4\./);
  // In Diagnose the processor takes the reports first come, first served, so the readout does not tell the blocker.
  const diagnosed = await readoutOf({}, 'kite-sampled');
  assert.match(diagnosed.sentence, /^Crew air finished at tick 2 and pod air at tick 7, 3 ticks after its deadline of 4\. /);
});

test('the readout says when docking was never told that pod air acted', async () => {
  const published = await readoutOf({ connection: 'all-subscribe', scheduling: 'deadline', voice: 'sampled', charts: 'sampled' });
  assert.match(published.sentence, /Docking was never told that pod air acted: pod air only received the publication, and nothing replied\.$/);
  assert.equal(published.answer, 'No: pod air only received the publication');
  const called = await readoutOf({ connection: 'call-for-pod-air', scheduling: 'deadline', voice: 'sampled', charts: 'sampled' });
  assert.equal(called.answer, 'Yes: docking called pod air and waited for its reply');
});

test('the readout draws each job once, from when it started to when it finished, against its deadline', async () => {
  const { bars, limit } = await readoutOf({ connection: 'call-for-pod-air', scheduling: 'deadline', voice: 'sampled', charts: 'full' });
  assert.equal(limit, 10);
  assert.deepEqual(bars.map(({ id, from, to, due, late, ran }) => [id, from, to, due, late, ran]), [
    ['crewAir', 0, 2, 4, false, 'in full'],
    ['podAir', 2, 4, 4, false, 'in full'],
    ['voice', 4, 5, 7, false, 'sampled'],
    ['charts', 5, 9, 10, false, 'in full'],
  ]);
});

// ---------------------------------------------------------------- E4.6 to E4.9: the content against the contract

const lastLightEntry = async () => (await load('exercises/last-light-entry.mjs')).entry;

test('Last Light meets the exercise contract after Dead Air, and its reveals keep the console’s rules', async () => {
  const { contractProblems } = await load('exercise-contract.mjs');
  const { revealProblems } = await load('scaffold.mjs');
  const { entry: deadAir } = await load('exercises/dead-air-entry.mjs');
  const entry = await lastLightEntry();
  assert.deepEqual(contractProblems(entry, [deadAir, entry]), []);
  assert.deepEqual(revealProblems([deadAir.content, entry.content]), []);
});

test('the ranking puts both air cards first, in either order, and leaves the voice channel and the charts to the student', async () => {
  const { content: { card } } = await lastLightEntry();
  for (const order of [['crew-air', 'pod-air', 'voice', 'charts'], ['pod-air', 'crew-air', 'charts', 'voice']]) assert.equal(card.rankRule(order).ok, true);
  const wrong = card.rankRule(['crew-air', 'voice', 'pod-air', 'charts']);
  assert.equal(wrong.ok, false);
  assert.match(wrong.feedback, /Put the two air cards first/);
  const modelHolds = card.write.checklist.every(item => item.holds(card.write.modelAnswer));
  assert.equal(modelHolds, true, 'the measure the card keeps has every checklist item');
});

test('the plan’s calculated result quotes the buffer arithmetic', async () => {
  const { content } = await lastLightEntry();
  const text = content.design.plan.result.lines.join(' ');
  assert.match(text, /first chart is late in frame 1/);
  assert.match(text, /full after 8 frames.*lost in frame 9/);
  assert.match(text, /fills after 16 frames.*loses a position in frame 17/);
  const { plan } = content.design;
  const correct = Object.fromEntries(plan.questions.map(question => [question.id, question.choices.find(choice => choice.right).id]));
  assert.match(plan.sentence(correct), /late chart in frame 1, first loss in frame 9.*Only the first loss moves to frame 17/);
  assert.match(plan.sentence({ first: '8', twice: 'twice' }), /8 frames.*twice as long/, 'previous predictions survive a reload');
});

test('the quality impact table marks three plans as meeting the cards, and the frame table shows when each job finished', async () => {
  const { qualityTable, extraTables } = await load('quality-table.mjs');
  const { emptyProducts } = await load('voyage-save.mjs');
  const entry = await lastLightEntry();
  const table = qualityTable(entry, 'call-charts-full');
  assert.deepEqual(table.rows.filter(row => row.meetsCard).map(row => row.optionId), ['call-voice-full', 'call-charts-full', 'call-both-sampled']);
  const yours = table.rows.find(row => row.isYours);
  assert.deepEqual(yours.cells.map(cell => cell.value), [
    'On time; pod air done at tick 4, due 4: no slack', 'Yes: docking calls pod air and waits for its reply',
    'No existing component edited: the display subscribes', 'Malik: the voice channel runs sampled',
  ]);
  assert.equal(table.rows.find(row => row.optionId === 'all-subscribe').cells[1].value, 'No: pod air only receives the publication');
  assert.equal(table.rows.find(row => row.optionId === 'as-found').cells[2].value, '1 existing component edited: the tracker gains a call');
  const products = emptyProducts();
  products.design.optionId = 'call-charts-full';
  const [frame] = extraTables(entry, products);
  assert.deepEqual(frame.rows.map(row => [row.label, row.isYours, row.meetsCard, row.cells.map(cell => cell.value).join(' | ')]), [
    ['The tracker calls each job in turn (as found)', false, false, 'tick 2, on time | tick 11, late | tick 9, late | tick 6, on time'],
    ['A publication and a call for pod air, the charts sampled', false, true, 'tick 2, on time | tick 4, on time | tick 7, on time | tick 9, on time'],
    ['A publication and a call for pod air, the voice channel sampled', true, true, 'tick 2, on time | tick 4, on time | tick 5, on time | tick 9, on time'],
    ['A publication and a call for pod air, both sampled', false, true, 'tick 2, on time | tick 4, on time | tick 5, on time | tick 7, on time'],
  ]);
});

test('the weak checks pass Kite’s patch and the style check fails it', async () => {
  const entry = await lastLightEntry();
  const { guard } = entry.content;
  for (const { design: planned, controls } of entry.design.guardedDesigns()) {
    const patched = entry.design.kitePatch(planned, controls).design;
    const words = entry.guardWords(planned, controls);
    assert.deepEqual(words, { podAir: 4 });
    const results = guard.checks(words).map(check => [check.id, check.run ? check.run(patched, entry, controls)
      : entry.measuring.meetsMeasure(entry.measuring.measure(patched, { stimulusId: check.stimulusId, ...controls }))]);
    assert.deepEqual(results, [['frame', true], ['display', true], ['style', false]]);
    // Kite's repair, the student's own design, passes the style check.
    assert.equal(guard.checks(words).find(check => check.right).run(planned, entry, controls), true);
  }
});

test('the ending follows what was kept in full during docking', async () => {
  const { ending } = await load('voyage.mjs');
  const entry = await lastLightEntry();
  const titles = {};
  for (const option of ['call-both-sampled', 'call-voice-full', 'call-charts-full']) {
    const model = entry.design.options.find(item => item.id === option).build(entry.design.startingDesign());
    const products = (await load('voyage-save.mjs')).emptyProducts();
    products.design = { ...products.design, model, controls: entry.design.controlValues(model), optionId: option };
    products.decide.record = { optionId: option, scenario: '', decision: '', mechanism: '', alternatives: [], cost: '', evidenceRun: null, revisitIf: [], fields: {} };
    titles[option] = ending(entry.logEntry(products).plan).title;
  }
  assert.deepEqual(titles, { 'call-both-sampled': 'A Second Reading', 'call-voice-full': 'First Rain', 'call-charts-full': 'Another Blue World' });
});

// ---------------------------------------------------------------- E4.9: the student's ledger

async function walked() {
  const { carriedLedger } = await load('student-ledger.mjs');
  const { entry: deadAir } = await load('exercises/dead-air-entry.mjs');
  const entry = await lastLightEntry();
  const ledger = await entry.loadLedger();
  return { entry, ledger, src: await ledger.sources(), carried: carriedLedger([await deadAir.loadLedger()]) };
}

test('Last Light’s ledger is sound with what Dead Air carries in', async () => {
  const { ledgerProblems } = await load('student-ledger.mjs');
  const { ledger, carried } = await walked();
  assert.deepEqual(ledgerProblems(ledger, carried), []);
});

test('every line of Last Light fits what the student holds at that moment', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const { ledger, src, carried } = await walked();
  assert.deepEqual(walkProblems(ledger, src, carried).map(({ moment, rule }) => moment + ': ' + rule), []);
});

test('every text of Last Light is walked or listed as off screen', async () => {
  const { unwalkedTexts } = await load('student-ledger.mjs');
  const { entry, ledger, src } = await walked();
  assert.deepEqual(unwalkedTexts(entry.content, ledger, src), []);
});

test('the walk catches a line in Last Light that tells the blocker before Diagnose', async () => {
  const { walkProblems } = await load('student-ledger.mjs');
  const { ledger, src, carried } = await walked();
  const early = 'The processor takes one report at a time, so pod air waits.';
  const changed = { ...ledger, moments: ledger.moments.map(moment => moment.id === 'listen-intro' ? { ...moment, text: () => [early] } : moment) };
  assert.ok(walkProblems(changed, src, carried).some(({ moment, rule }) => moment === 'listen-intro' && rule === 'gives away pod-air-reaches-last'));
});
