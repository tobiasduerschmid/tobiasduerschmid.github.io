// The board (design section 25): one screen for an exercise that supplies `content.board`, with Architecture Studio
// as the stage, the air strip, the criteria gauges, Kite's column and the three phases. These tests read the board's
// pure model (js/voidbound/board-model.mjs) and Dead Air's phase 1 data, without a browser.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = file => import('../../js/voidbound/' + file);

// A board of two phases, the second still to be built, for the model's own tests.
function smallBoard() {
  return {
    phases: [{ id: 'understand', label: 'Understand' }, { id: 'criteria', label: 'Criteria', holding: 'The crew is next.' }],
    studio: { mission: { show: {} } },
    stimuli: { normal: { label: 'Run it' } },
    kite: { setting: 'full', concepts: {}, followUps: {}, problem: [{ id: 'job', variants: [{ text: 'Keep the air moving.' }] }] },
    beats: [
      { id: 'loop', phase: 'understand', view: 'topology', followUps: [], stops: [
        { id: 'sensor', say: 'This box is the sensor.', point: { component: 'sensor' } },
        { id: 'run', say: 'Watch it run.', act: { kind: 'run', stimulus: 'normal' } },
      ] },
      { id: 'after', phase: 'understand', followUps: [], stops: [
        { id: 'said', say: facts => `The air held for ${facts.normal.ticks} ticks.` },
      ] },
    ],
  };
}

test('the board starts at its first stop and moves on stop by stop', async () => {
  const { boardPosition, emptyBoardState, completeStop } = await load('board-model.mjs');
  const board = smallBoard();
  let state = emptyBoardState();
  assert.deepEqual(boardPosition(board, state), { phase: 'understand', beat: 'loop', stop: 'sensor' });
  state = completeStop(state, 'loop/sensor');
  assert.deepEqual(boardPosition(board, state), { phase: 'understand', beat: 'loop', stop: 'run' });
  state = completeStop(completeStop(state, 'loop/run'), 'after/said');
  assert.deepEqual(boardPosition(board, state), { phase: 'criteria', beat: null, stop: null, holding: 'The crew is next.' });
  // Completing a stop twice changes nothing.
  assert.equal(completeStop(state, 'loop/run'), state);
});

test('a phase is done, open or still to come on the strip', async () => {
  const { emptyBoardState, completeStop } = await load('board-model.mjs');
  const { phaseStates } = await load('board-navigation.mjs');
  const board = smallBoard();
  assert.deepEqual(phaseStates(board, emptyBoardState()).map(item => item.state), ['open', 'locked']);
  let state = emptyBoardState();
  for (const id of ['loop/sensor', 'loop/run', 'after/said']) state = completeStop(state, id);
  assert.deepEqual(phaseStates(board, state).map(item => item.state), ['done', 'open']);
});

test('the views the Studio shows grow with the beats reached, and none from a beat not reached', async () => {
  const { viewsUpTo } = await load('board-model.mjs');
  const board = {
    ...smallBoard(),
    beats: [
      { id: 'a', phase: 'understand', view: 'topology', stops: [{ id: 'x', say: 'One.' }] },
      { id: 'b', phase: 'understand', view: 'availability', stops: [{ id: 'y', say: 'Two.' }] },
      { id: 'c', phase: 'understand', view: 'deployment-diagram', stops: [{ id: 'z', say: 'Three.' }] },
    ],
  };
  assert.deepEqual(viewsUpTo(board, 'a'), ['topology']);
  assert.deepEqual(viewsUpTo(board, 'b'), ['topology', 'availability']);
  assert.deepEqual(viewsUpTo(board, null), ['topology', 'availability', 'deployment-diagram']);
});

test('a stop’s words are counted with what it asks the student to do', async () => {
  const { stopWords } = await load('board-model.mjs');
  assert.equal(stopWords({ say: 'One two three.', todo: 'Press four.' }, {}), 5);
  assert.equal(stopWords({ say: facts => `It took ${facts.n} ticks.` }, { n: 8 }), 4);
});

test('the board’s problems name a stop with too many words, an unknown phase, view, act or concept', async () => {
  const { boardProblems } = await load('board-model.mjs');
  assert.deepEqual(boardProblems({ id: 'x', board: smallBoard() }, { sample: { normal: { ticks: 40 } } }), []);
  const board = smallBoard();
  board.beats[0].phase = 'nowhere';
  board.beats[0].view = 'kitchen';
  board.beats[0].stops[0].say = Array.from({ length: 41 }, () => 'word').join(' ') + '.';
  board.beats[0].stops[1].act = { kind: 'dance' };
  board.beats[1].stops[0].concept = 'unknown';
  assert.deepEqual(boardProblems({ id: 'x', board }, { sample: { normal: { ticks: 40 } }, views: ['topology'] }), [
    'x board: beat loop is in no phase of the board.',
    'x board: beat loop opens the view kitchen, which the Studio does not have.',
    'x board: stop loop/sensor shows 41 words before the student acts; at most 40.',
    'x board: stop loop/run asks for an act dance the board cannot do.',
    'x board: stop after/said offers the unknown background unknown.',
  ]);
});

test('the expectation the student pointed at is compared with what lost power', async () => {
  const { compareExpectation } = await load('board-model.mjs');
  assert.deepEqual(compareExpectation(['primary'], ['RailA', 'primary', 'spare']),
    { right: ['primary'], missed: ['RailA', 'spare'], extra: [], exact: false });
  assert.deepEqual(compareExpectation(['spare', 'primary', 'RailA'], ['RailA', 'primary', 'spare']),
    { right: ['spare', 'primary', 'RailA'], missed: [], extra: [], exact: true });
  assert.deepEqual(compareExpectation(['fans'], ['primary']), { right: [], missed: ['primary'], extra: ['fans'], exact: false });
});

// ---------------------------------------------------------------- Dead Air, phase 1

/** Each stimulus of Dead Air's board run in the Studio's engine, read as the board reads a run in the frame. */
async function deadAirRuns() {
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { boardRuns } = await load('exercises/dead-air-board-runs.mjs');
  const runs = {};
  for (const id of ['normal', 'program-stop', 'rail-a']) {
    const model = boardRuns.prepare(boardRuns.design(), id);
    runs[id] = boardRuns.read(analyzeArchitecture(model), model, id);
  }
  return runs;
}

test('Dead Air’s runs read from the Studio: the loop holds, the drill ends in a takeover, rail A stops the air', async () => {
  const runs = await deadAirRuns();
  assert.equal(runs.normal.airStopsAt, null);
  assert.equal(runs.normal.longestSilenceTicks, 2);
  assert.equal(runs['program-stop'].longestSilenceTicks, 8);
  assert.equal(runs['program-stop'].airStopsAt, null);
  assert.equal(runs['program-stop'].takeover?.component, 'spare');
  assert.equal(runs['rail-a'].faultTick, 10);
  assert.equal(runs['rail-a'].coastTicks, 16);
  assert.ok(runs['rail-a'].airStopsAt > runs['rail-a'].lastCommandTick);
  assert.equal(runs['rail-a'].takeover, null);
  // What lost power is what the Studio's run says went down: the rail A computer and everything on it.
  assert.deepEqual(runs['rail-a'].lost, ['RailA', 'monitor', 'primary', 'spare']);
  assert.equal(runs['rail-a'].cells.length, 60);
  assert.equal(runs['rail-a'].cells.filter(cell => cell.commanded).length, runs['rail-a'].commands);
});

test('the strip says why the air moved again: rail A’s computer had power again and the primary had restarted, each tick from the run', async () => {
  const { airSentence } = await load('board-model.mjs');
  const { PART_NAMES } = await load('exercises/dead-air-board-parts.mjs');
  const names = id => PART_NAMES[id]?.said ?? id;
  const runs = await deadAirRuns();
  const railA = runs['rail-a'];
  const back = railA.down.find(item => item.id === 'RailA').toTick;
  assert.equal(airSentence(railA, { title: 'Rail A fails', names }),
    `Rail A fails at tick ${railA.faultTick}. The last command reached the fans at tick ${railA.lastCommandTick}; the air stopped at tick ${railA.airStopsAt}` +
    ` and moved again after a command at tick ${railA.resumeTick}, once the rail A computer had power again (tick ${back}) and the primary had restarted.`);
  assert.deepEqual([railA.lastCommandTick, railA.airStopsAt, back, railA.resumeTick], [9, 26, 30, 33]);
  // The ticks are read from the run: the same facts a few ticks later say the later ticks.
  const shift = 5;
  const later = { ...railA, resumeTick: railA.resumeTick + shift, down: railA.down.map(item => ({ ...item, toTick: item.toTick + shift })),
    ...(railA.outages && { outages: railA.outages.map(item => ({ ...item, toTick: item.toTick + shift })) }),
    duty: railA.duty.map(row => ({ ...row, intervals: row.intervals.map(interval => (interval.fromTick > 0 ? { ...interval, fromTick: interval.fromTick + shift } : interval)) })) };
  assert.match(airSentence(later, { title: 'Rail A fails', names }), /tick 38, once the rail A computer had power again \(tick 35\) and the primary had restarted\.$/);
  // A takeover, or a run where nothing lost power, says nothing of a restart.
  const stop = airSentence(runs['program-stop'], { title: 'The program stops', names });
  assert.doesNotMatch(stop, /power again|restarted/);
  const tookOver = { ...railA, takeover: { component: 'spare', tick: 31.2 } };
  assert.doesNotMatch(airSentence(tookOver, { title: 'Rail A fails', names }), /power again|restarted/);
  assert.match(airSentence(tookOver, { title: 'Rail A fails', names }), /moved again after a command at tick 33\.$/);
});

test('Dead Air’s board is sound, and every stop shows at most 40 words before the student acts', async () => {
  const { deadAir } = await load('exercises/dead-air.mjs');
  const { boardProblems, boardEntryProblems, stopWords } = await load('board-model.mjs');
  const { entry } = await load('exercises/dead-air-entry.mjs');
  const runs = await deadAirRuns();
  const views = ['topology', 'availability', 'deployment-diagram', 'workload-diagram', 'results'];
  for (const picked of [null, [], ['primary'], ['fans', 'sensor', 'cabin', 'RailB', 'Reserve'], ['primary', 'spare', 'monitor', 'RailA']]) {
    assert.deepEqual(boardProblems(deadAir, { sample: { ...runs, picked }, views, extraActs: Object.keys(entry.board.acts) }), []);
    for (const beat of deadAir.board.beats) for (const stop of beat.stops) assert.ok(stopWords(stop, { ...runs, picked }) <= 40, beat.id + '/' + stop.id);
  }
  assert.deepEqual(boardEntryProblems(entry), []);
});

test('phase 1 never says what the fix is, and nothing before the Deployment view says both controllers lost power', async () => {
  const { deadAir } = await load('exercises/dead-air.mjs');
  const { sayOf } = await load('board-model.mjs');
  const runs = await deadAirRuns();
  // The watchdog's timeout may be named as the value on its box ("The watchdog waits 4 silent ticks, its timeout"),
  // never as something to change.
  const fix = /\b(different|separate|other|own) (rails?|computers?|hosts?)\b|\bmove\b|\bon rail B\b|\bboth (decid|command)|\b(change|shorten|lengthen|raise|lower|set|longer|shorter)\w* (the |a )?timeout\b|\blate\b/i;
  const both = /\b(both|two)\b[^.]*\b(lost|lose|dark|share\w*)\b|\bshar\w* (a |the )?rail\b|\bsame (rail|computer)\b/i;
  let deployment = false;
  for (const beat of deadAir.board.beats.filter(item => item.phase === 'understand')) {
    deployment ||= beat.view === 'deployment-diagram';
    for (const stop of beat.stops) {
      const text = [sayOf(stop, { ...runs, picked: ['primary'] }), stop.todo ?? '', beat.why].join(' ');
      assert.doesNotMatch(text, fix, beat.id + '/' + stop.id);
      if (!deployment) assert.doesNotMatch(text, both, beat.id + '/' + stop.id);
    }
  }
});

test('Kite’s words after the replay start from what the student pointed at, a sentence at a time', async () => {
  const { expectationWords } = await load('exercises/dead-air-board.mjs');
  const lost = ['RailA', 'monitor', 'primary', 'spare'];
  assert.deepEqual(expectationWords(['primary'], lost),
    ['You expected the primary to lose power, and it did.', 'The watchdog and the warm spare went dark too: they run on the rail A computer.']);
  assert.match(expectationWords(['primary', 'spare', 'monitor'], lost).join(' '), /^Exactly right/);
  assert.match(expectationWords(['fans'], lost).join(' '), /The fan drive kept its power\./);
  assert.match(expectationWords(null, lost).join(' '), /^Here is what lost power/);
});

test('the guess comparison names parts in the order the pointing task lists them, whatever order they were pressed in', async () => {
  const { expectationWords, POINTING_ORDER, deadAirBoard } = await load('exercises/dead-air-board.mjs');
  const { pickableIds } = await load('board-model.mjs');
  const { asFound } = await load('exercises/dead-air-board-design.mjs');
  assert.deepEqual(POINTING_ORDER, pickableIds(asFound(), deadAirBoard.parts));
  const lost = ['RailA', 'monitor', 'primary', 'spare'];
  assert.deepEqual(expectationWords(['spare', 'fans', 'primary'], lost), expectationWords(['fans', 'primary', 'spare'], lost));
  assert.deepEqual(expectationWords(['spare', 'primary'], lost)[0], 'You expected the primary and the warm spare to lose power, and they did.');
});

test('when three or more picked parts kept their power, Kite names none of them', async () => {
  const { expectationWords } = await load('exercises/dead-air-board.mjs');
  const { script } = await load('exercises/dead-air-board-script.mjs');
  const lost = ['RailA', 'monitor', 'primary', 'spare'];
  const many = script.phase1.compared['kept-power-many'];
  assert.equal(many.text, 'Everything else you picked kept its power: none of it runs on the rail A computer.');
  assert.deepEqual(expectationWords(['primary', 'fans', 'cabin', 'Reserve'], lost).at(-1), many.text);
  assert.equal(expectationWords(['primary', 'fans', 'cabin'], lost).at(-1), 'The cabin air and the fan drive kept their power.');
});

test('a stop that says several sentences is spoken whole if that wording is recorded, else sentence by sentence only if each is', async () => {
  const { spokenOf } = await load('board-model.mjs');
  const stop = { say: () => ['One.', 'Two.'] };
  assert.deepEqual(spokenOf(stop, {}, text => text === 'One. Two.'), ['One. Two.']);
  assert.deepEqual(spokenOf(stop, {}, text => text === 'One.' || text === 'Two.'), ['One.', 'Two.']);
  assert.deepEqual(spokenOf(stop, {}, text => text === 'One.'), []);
  assert.deepEqual(spokenOf({ say: 'Plain.' }, {}, () => true), ['Plain.']);
});

test('the strip’s sentence names when each fault of a drill strikes, read from the run’s own outages, in every drill and condition', async () => {
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { airSentence } = await load('board-model.mjs');
  const { boardRuns } = await load('exercises/dead-air-board-runs.mjs');
  const { CRITERION_DRILLS } = await load('exercises/dead-air-board-measure.mjs');
  const { saidOf } = await load('exercises/dead-air-board-parts.mjs');
  for (const drillId of Object.values(CRITERION_DRILLS)) {
    const model = boardRuns.prepare(boardRuns.design(), drillId);
    const result = analyzeArchitecture(model);
    const facts = boardRuns.read(result, model, drillId);
    const sentence = airSentence(facts, { title: drillId, names: saidOf });
    // Each computer without power, as the Studio's own timeline reports it, is named with the tick its outage starts.
    for (const outage of result.availabilityTimeline.outages ?? []) {
      assert.ok(sentence.includes(`${saidOf(outage.host)} loses power at tick ${Math.round(outage.fromMs)}`) || sentence.startsWith(`${drillId} at tick ${Math.round(outage.fromMs)}.`),
        `${drillId}: ${sentence}`);
    }
    if (drillId.startsWith('after-jump-rail')) {
      assert.match(sentence, /data cable between the rail computers stalls from tick 10 to tick 14, then the rail [AB] computer loses power at tick 20\./, sentence);
      assert.doesNotMatch(sentence, /fails at tick 10/);
    }
  }
});

test('the jump’s strip draws as many coasting squares as the fans coast, so a student counting squares gets Kite’s number', async () => {
  const { COAST_TICKS } = await load('exercises/dead-air-board-measure.mjs');
  const runs = await deadAirRuns();
  const railA = runs['rail-a'];
  const coasting = railA.cells.filter(cell => cell.air === 'coasting');
  assert.equal(coasting.length, COAST_TICKS, 'the coasting squares of the jump');
  // Every coasting square lies between the last command and the tick the air stopped.
  assert.deepEqual(coasting.map(cell => cell.tick), Array.from({ length: COAST_TICKS }, (_, index) => railA.lastCommandTick + 1 + index));
  assert.equal(railA.airStopsAt, railA.lastCommandTick + COAST_TICKS + 1);
  // In normal operation the fans get a command every cycle and are drawn driven throughout: nothing coasts.
  assert.equal(runs.normal.cells.filter(cell => cell.air !== 'driven').length, 0);
});

/** A run of one of Dead Air's board designs (dead-air-board-design.mjs boardDesign) under `drillId`, read as the strip plays it. */
async function boardRunOf(choices, drillId) {
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { boardRuns } = await load('exercises/dead-air-board-runs.mjs');
  const { boardDesign } = await load('exercises/dead-air-board-design.mjs');
  const model = boardRuns.prepare(boardDesign(choices), drillId);
  return boardRuns.read(analyzeArchitecture(model), model, drillId);
}

test('who was on duty is one row per controller, so both deciding shows both serving at once and a takeover shows the spare starting', async () => {
  const { dutyRows } = await load('board-model.mjs');
  const both = dutyRows(await boardRunOf({ spare: 'RailB', detector: 'RailB', readiness: 'active' }, 'after-jump-rail-a'));
  assert.deepEqual(both.map(row => row.id), ['primary', 'spare']);
  const together = both[0].serving.filter((serving, tick) => serving && both[1].serving[tick]).length;
  assert.ok(together >= 5, `both controllers serve in the same ticks (${together})`);
  // A warm spare that never wakes still has its row, which never serves.
  const asFound = dutyRows(await boardRunOf({}, 'rail-a'));
  assert.deepEqual(asFound.map(row => row.id), ['primary', 'spare']);
  assert.equal(asFound[1].serving.filter(Boolean).length, 0);
  // The drill in which the spare takes over: the primary serves before, the spare after.
  const drill = dutyRows(await boardRunOf({}, 'program-stop'));
  assert.equal(drill[0].serving[5], true);
  assert.equal(drill[1].serving[5], false);
  assert.equal(drill[1].serving[40], true);
});

test('the folded strip says who was on duty in one short line: each controller that served, with its ticks', async () => {
  const { dutySummary } = await load('board-model.mjs');
  const { STARTUP_TICKS } = await load('exercises/dead-air-board-design.mjs');
  // The drill in which the warm spare takes over: the primary serves until its program stops, the spare from when it
  // has started to the end of the run.
  const drill = await boardRunOf({}, 'program-stop');
  const stop = Math.floor(drill.faults[0].fromTick);
  const serving = Math.floor(drill.takeover.tick) + STARTUP_TICKS;
  const last = drill.cells.length - 1;
  assert.equal(dutySummary(drill), `On duty: primary 0–${stop - 1}; spare ${serving}–${last}`);
  // Both deciding: each controller's own stretches, so both serving at once shows in both.
  const both = await boardRunOf({ spare: 'RailB', detector: 'RailB', readiness: 'active' }, 'after-jump-rail-a');
  assert.match(dutySummary(both), new RegExp(`^On duty: primary 0–\\d+, .*; spare 0–${last}$`));
  // A controller that never served is left out; a run in which none served says so.
  assert.doesNotMatch(dutySummary(await boardRunOf({}, 'rail-a')), /spare/);
  assert.equal(dutySummary({ cells: [{ tick: 0 }, { tick: 1 }], duty: [] }), 'On duty: nobody');
});

test('the strip labels each fault of the drill at its own tick, and the takeover, from the run’s own facts', async () => {
  const { stripEvents } = await load('board-model.mjs');
  const { PART_NAMES } = await load('exercises/dead-air-board-parts.mjs');
  const labels = id => PART_NAMES[id]?.label ?? id;
  const jump = await boardRunOf({ spare: 'RailB', detector: 'RailB' }, 'after-jump-rail-b');
  const events = stripEvents(jump, labels);
  assert.deepEqual(events.filter(item => item.kind !== 'takeover').map(item => [item.tick, item.words]),
    jump.faults.map(fault => [Math.floor(fault.fromTick), fault.kind === 'stall' ? 'Link stalls' : 'Rail B computer fails']));
  assert.deepEqual(events.filter(item => item.kind !== 'takeover').map(item => item.tick), [10, 20]);
  const takeover = events.find(item => item.kind === 'takeover');
  assert.ok(takeover, 'the false alarm’s takeover is labelled');
  assert.equal(takeover.tick, Math.floor(jump.takeover.tick));
  assert.equal(takeover.words, 'Warm spare takes over');
  // In tick order.
  assert.deepEqual(events.map(item => item.tick), [...events.map(item => item.tick)].sort((a, b) => a - b));
});

test('the Deployment view’s text alternative says where each part runs, the warm spare included, as the design stands', async () => {
  const { deploymentSentence } = await load('board-model.mjs');
  const { saidOf } = await load('exercises/dead-air-board-parts.mjs');
  const { asFound, boardDesign } = await load('exercises/dead-air-board-design.mjs');
  assert.equal(deploymentSentence(asFound(), saidOf),
    'Deployment: the reserve computer runs the air sensor, the cabin air and the fan drive; the rail A computer runs the watchdog, the primary and the warm spare; the rail B computer runs nothing.');
  assert.match(deploymentSentence(boardDesign({ spare: 'RailB', detector: 'RailB' }), saidOf),
    /the rail A computer runs the primary; the rail B computer runs the watchdog and the warm spare\.$/);
});

test('phase 1 explains yesterday’s wait with the design’s own timeout and start-up time, and shows who is on duty from the drill on', async () => {
  const { deadAir } = await load('exercises/dead-air.mjs');
  const { HEARTBEAT, STARTUP_TICKS } = await load('exercises/dead-air-board-design.mjs');
  const { sayOf } = await load('board-model.mjs');
  const runs = await deadAirRuns();
  const stops = deadAir.board.beats.flatMap(beat => beat.stops);
  const why = sayOf(stops.find(stop => stop.id === 'drill-why'), runs);
  const silence = runs['program-stop'].longestSilenceTicks;
  assert.equal(why, `Why ${silence} ticks? The watchdog waits ${HEARTBEAT.timeoutMs} silent ticks, its timeout. The spare needs ${STARTUP_TICKS} to start. Then the next reading must arrive.`);
  // The wait is the timeout, the start-up and the reading after it: the line's parts add up to the run's own number.
  assert.ok(silence > HEARTBEAT.timeoutMs + STARTUP_TICKS, `${silence} ticks`);
  // The normal run shows the air alone; every run from yesterday's drill on adds who was on duty.
  const runsOf = stops.filter(stop => ['run', 'pick'].includes(stop.act?.kind));
  assert.deepEqual(runsOf.map(stop => [stop.id, Boolean(stop.act.duty)]), [['run-normal', false], ['drill', true], ['run-jump', true], ['pick', true]]);
  assert.match(sayOf(stops.find(stop => stop.id === 'drill'), runs), /the row under the air shows who is on duty/);
});
