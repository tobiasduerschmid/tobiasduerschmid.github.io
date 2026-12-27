// Moving between a board's phases and among its seen stops (js/voidbound/board-navigation.mjs), and what Dead Air fills
// in for a phase passed over (exercises/dead-air-board-phases.mjs). The screen is tests/stargazer-board-navigation.spec.js.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = async () => ({
  ...await import('../../js/voidbound/board-model.mjs'),
  ...await import('../../js/voidbound/board-navigation.mjs'),
  board: (await import('../../js/voidbound/exercises/dead-air-board.mjs')).deadAirBoard,
});
const keysOf = (nav, phase) => nav.stopsOf(nav.board, phase).map(item => item.key);
const at = (nav, state) => { const { phase, beat, stop } = nav.shownPosition(nav.board, state); return `${phase}: ${beat}/${stop}`; };
const words = (nav, state) => nav.phaseStates(nav.board, state).map(phase => phase.state + (phase.shown ? '*' : ''));
/** A student who played forward through phases 1 and 2, now in Design. */
const inDesign = nav => ({ ...nav.emptyBoardState(), done: [...keysOf(nav, 'understand'), ...keysOf(nav, 'criteria')] });

test('a game saved before phases could be reopened opens in its phase in progress', async () => {
  const nav = await load();
  assert.equal(at(nav, nav.emptyBoardState()), 'understand: loop/hello');
  assert.equal(at(nav, inDesign(nav)), 'design: design/work');
  assert.deepEqual(words(nav, inDesign(nav)), ['done', 'done', 'open*']);
});

test('a finished phase reopens at its last stop, each phase keeps its own place, and nothing done is undone', async () => {
  const nav = await load();
  const start = inDesign(nav);
  const back = nav.goToPhase(nav.board, start, 'understand');
  assert.equal(at(nav, back), 'understand: where/named');
  assert.deepEqual(words(nav, back), ['done*', 'done', 'open']);
  const reread = nav.stepBack(nav.board, nav.stepBack(nav.board, back));
  assert.equal(at(nav, reread), 'understand: where/pick');
  const away = nav.goToPhase(nav.board, reread, 'criteria');
  assert.equal(at(nav, away), 'criteria: criterion/try');
  assert.equal(at(nav, nav.goToPhase(nav.board, away, 'understand')), 'understand: where/pick');
  assert.equal(at(nav, nav.goToPhase(nav.board, away, 'design')), 'design: design/work');
  assert.deepEqual(away.done, start.done);
});

test('Back and Next walk the seen stops of the phase in progress and end at the open stop, which only its act passes', async () => {
  const nav = await load();
  const start = { ...nav.emptyBoardState(), done: ['loop/hello', 'loop/sensor'] };
  assert.equal(at(nav, start), 'understand: loop/edges');
  let state = nav.stepBack(nav.board, nav.stepBack(nav.board, start));
  assert.equal(at(nav, state), 'understand: loop/hello');
  assert.equal(nav.canStepBack(nav.board, state), false);
  assert.equal(nav.stepBack(nav.board, state), state);
  state = nav.stepOn(nav.board, nav.stepOn(nav.board, state));
  assert.equal(at(nav, state), 'understand: loop/edges');
  assert.equal(nav.shownPosition(nav.board, state).revisited, false);
  assert.equal(nav.stepOn(nav.board, state), state);
  assert.equal(at(nav, nav.completeStops(nav.board, state, ['loop/edges'])), 'understand: loop/reading');
});

test('Next past the last stop of a finished phase goes to the phase after it', async () => {
  const nav = await load();
  const back = nav.goToPhase(nav.board, inDesign(nav), 'understand');
  assert.equal(at(nav, nav.stepOn(nav.board, back)), 'criteria: criterion/try');
});

test('a fresh game may go straight to Design: the phases passed over read skipped, can be done later, and then lead on', async () => {
  const nav = await load();
  const design = nav.goToPhase(nav.board, nav.emptyBoardState(), 'design');
  assert.equal(at(nav, design), 'design: design/work');
  assert.deepEqual(words(nav, design), ['skipped', 'skipped', 'open*']);
  assert.equal(nav.phaseSkipped(nav.board, design, 'criteria'), true);
  const criteria = nav.goToPhase(nav.board, design, 'criteria');
  assert.equal(at(nav, criteria), 'criteria: talk/crew');
  assert.deepEqual(words(nav, criteria), ['skipped', 'open*', 'locked']);
  const finished = nav.completeStops(nav.board, criteria, keysOf(nav, 'criteria'));
  assert.equal(at(nav, finished), 'design: design/work');
  assert.deepEqual(words(nav, finished), ['skipped', 'done', 'open*']);
});

test('once the exercise is finished, Design says so and the earlier phases still open', async () => {
  const nav = await load();
  const done = { ...inDesign(nav), done: [...inDesign(nav).done, ...keysOf(nav, 'design')] };
  const back = nav.goToPhase(nav.board, done, 'criteria');
  assert.equal(at(nav, back), 'criteria: criterion/try');
  const position = nav.shownPosition(nav.board, nav.goToPhase(nav.board, back, 'design'));
  assert.equal(position.stop, null);
  assert.match(position.holding, /Dead Air is done/);
});

test('the views met stay on offer while an early stop is re-read', async () => {
  const nav = await load();
  let state = nav.goToPhase(nav.board, inDesign(nav), 'understand');
  while (nav.canStepBack(nav.board, state)) state = nav.stepBack(nav.board, state);
  assert.equal(at(nav, state), 'understand: loop/hello');
  assert.deepEqual(nav.viewsUpTo(nav.board, nav.furthestBeat(nav.board, state)), ['topology', 'availability', 'deployment-diagram']);
  assert.deepEqual(nav.viewsUpTo(nav.board, nav.furthestBeat(nav.board, nav.emptyBoardState())), ['topology']);
  // A view its open stop has just brought counts as met.
  const atSpares = { ...nav.emptyBoardState(), done: keysOf(nav, 'understand').filter(key => /^(loop|watch)\//.test(key)) };
  assert.equal(at(nav, atSpares), 'understand: survive/spares');
  assert.deepEqual(nav.viewsUpTo(nav.board, nav.furthestBeat(nav.board, nav.stepBack(nav.board, atSpares))), ['topology', 'availability']);
});

test('the bridge names the task of the phase on screen, or what that phase is about while it is re-read', async () => {
  const nav = await load();
  const content = { title: 'Dead Air', board: nav.board };
  const line = state => nav.boardNowLine(content, { board: state }).text;
  assert.equal(line({ ...nav.emptyBoardState(), done: keysOf(nav, 'understand') }), 'Next: Talk to the captain and to Mara, in any order');
  assert.equal(line(nav.goToPhase(nav.board, inDesign(nav), 'understand')), 'Next: read how the air system works, with Kite');
});

// ---------------------------------------------------------------- Dead Air: what a phase passed over leaves, and changed scenarios

const phasesModule = import('../../js/voidbound/exercises/dead-air-board-phases.mjs');
const playModule = import('../../js/voidbound/exercises/dead-air-board-play.mjs');
const designModule = import('../../js/voidbound/exercises/dead-air-board-design.mjs');
const notesModule = import('../../js/voidbound/exercises/dead-air-board-notes.mjs');

const OWN = { conditions: ['calm'], failures: ['rail-a', 'rail-b', 'program-stop', 'watchdog-stop'], measure: 'longest-silence', limitTicks: 16, assumptions: ['reserve-power'] };
const split = { primary: 'RailA', spare: 'RailB', detector: 'RailB', timeoutTicks: 5 };

/** Design's saved state after a student with the crew's scenarios measured both designs, up to `last` ('measured' or 'recommended'). */
async function measuredDesign(last = 'measured') {
  const { crewHistory, currentCriterion, runRecord } = await phasesModule;
  const { boardDesign } = await designModule;
  const history = crewHistory();
  const run = choices => history.events.push({ kind: 'run', record: runRecord(currentCriterion(history), boardDesign(choices)) });
  run(split);
  history.events.push({ kind: 'contrast-declined' }, { kind: 'condition-added' });
  run(split);
  history.events.push({ kind: 'readiness-revealed' });
  run({ ...split, readiness: 'active' });
  if (last === 'recommended') history.events.push({ kind: 'recommended', choice: 'active' });
  return { history, hint: 'where', debrief: last === 'recommended' ? 2 : null, sentence: 'A draft.', choices: { ...split, readiness: 'active' }, lastJudged: { limits: [] },
    blocks: [{ lines: [], act: { kind: 'edit', recommend: true } }] };
}

test('the crew’s scenarios are ones the captain would sign off and the ship as it was fails', async () => {
  const { CREW_CRITERION, selfCheck, captainsReading } = await phasesModule;
  assert.equal(selfCheck(CREW_CRITERION).verdict, 'catches');
  assert.equal(captainsReading(CREW_CRITERION).covers, true);
});

test('the record of a student who skipped Requirements says the scenarios are the crew’s', async () => {
  const { debrief } = await phasesModule;
  const { history } = await measuredDesign('recommended');
  const text = record => record.lines.find(line => /scenarios/i.test(line.text)).text;
  assert.match(text(debrief(history).record), /^The crew’s scenarios \(6, one per condition and fault\): On a calm ship and just after a jump/);
  delete history.from;
  assert.match(text(debrief(history).record), /^Scenarios \(6, one per condition and fault\): On a calm ship and just after a jump/);
});

test('changed scenarios clear what the runs measured and the recommendation, and keeps the design, the step and the sentence', async () => {
  const { phaseThree, currentCriterion, criterionChangeCost, criterionOwner } = await phasesModule;
  const { withCriterion } = await playModule;
  const before = await measuredDesign('recommended');
  assert.equal(criterionChangeCost(before.history, OWN), 'recommendation');
  const after = withCriterion(before, OWN);
  const state = phaseThree(after.history);
  assert.deepEqual(currentCriterion(after.history), { ...OWN, conditions: ['calm', 'after-jump'] });
  assert.equal(criterionOwner(after.history), 'student');
  assert.equal(state.step, 'how-ready');
  assert.equal(state.done, false);
  assert.equal(state.offers.recommend, false);
  assert.deepEqual([after.lastJudged, after.debrief, after.blocks], [null, null, null]);
  assert.deepEqual([after.choices, after.sentence], [before.choices, before.sentence]);
});

test('after the change the recommendation needs both designs measured again, against the new scenarios', async () => {
  const { phaseThree, currentCriterion, runRecord, linesAfter, debrief } = await phasesModule;
  const { withCriterion } = await playModule;
  const { boardDesign } = await designModule;
  const { history } = withCriterion(await measuredDesign('recommended'), OWN);
  assert.deepEqual(linesAfter(history).map(block => block.act.kind), ['edit']);
  for (const readiness of ['passive', 'active']) {
    history.events.push({ kind: 'run', record: runRecord(currentCriterion(history), boardDesign({ ...split, readiness })) });
    assert.equal(phaseThree(history).offers.recommend, readiness === 'active', readiness);
  }
  history.events.push({ kind: 'recommended', choice: 'passive' });
  assert.match(debrief(history).record.lines.find(line => /^Evidence/.test(line.text)).text, /over 8 scenarios/);
});

test('scenarios that test the same thing cost nothing: the runs stand, and they become the student’s own', async () => {
  const { CREW_CRITERION, criterionChangeCost, criterionOwner, phaseThree } = await phasesModule;
  const { withCriterion } = await playModule;
  const before = await measuredDesign();
  const same = { ...CREW_CRITERION, failures: [...CREW_CRITERION.failures].reverse() };
  assert.equal(criterionChangeCost(before.history, same), null);
  const after = withCriterion(before, same);
  assert.equal(criterionOwner(after.history), 'student');
  assert.equal(phaseThree(after.history).offers.recommend, true);
  assert.deepEqual(after.lastJudged, before.lastJudged);
});

test('before any run new scenarios simply take the crew’s place', async () => {
  const { crewHistory, criterionChangeCost, currentCriterion } = await phasesModule;
  const { withCriterion } = await playModule;
  const design = { history: crewHistory(), blocks: null, choices: null };
  assert.equal(criterionChangeCost(design.history, OWN), null);
  assert.deepEqual(currentCriterion(withCriterion(design, OWN).history), OWN);
});

test('the story still to come stays queued through a change; words about the cleared runs do not', async () => {
  const { withCriterion } = await playModule;
  const before = await measuredDesign();
  const block = kind => ({ lines: [], act: { kind } });
  const malik = [block('next'), block('add-condition')];
  assert.deepEqual(withCriterion({ ...before, blocks: malik }, OWN).blocks, malik);
  for (const blocks of [[block('next'), block('edit')], [block('next'), block('recommend')], [block('finish')]]) {
    assert.equal(withCriterion({ ...before, blocks }, OWN).blocks, null, blocks.map(item => item.act.kind).join());
  }
});

test('a plain note says what stands in for a phase passed over, and that changed scenarios have not run yet', async () => {
  const nav = await load();
  const { phaseNote } = await notesModule;
  const { withCriterion } = await playModule;
  const note = state => phaseNote(nav.board, state);
  const fresh = nav.emptyBoardState();
  assert.equal(note(fresh), null);
  assert.equal(note(inDesign(nav)), null);
  assert.match(note(nav.goToPhase(nav.board, fresh, 'criteria')), /^You skipped Understand\./);
  assert.match(note(nav.goToPhase(nav.board, fresh, 'design')), /^You skipped Understand and Requirements\. I’m using the crew’s scenarios, each one fault on a calm ship and what the ship shall still do, in a form a run can fail: rail A, rail B and the primary’s program, at most 16 ticks each\./);
  const criteriaSkipped = { ...fresh, done: keysOf(nav, 'understand') };
  assert.match(note(nav.goToPhase(nav.board, criteriaSkipped, 'design')), /^You skipped Requirements\. /);
  const changed = { ...inDesign(nav), design: withCriterion(await measuredDesign(), OWN) };
  assert.match(note(changed), /^Your scenarios changed\./);
});

test('exercise 2: Back from the search goes into the walk only until the first pipe is looked into', async () => {
  const nav = await import('../../js/voidbound/board-navigation.mjs');
  const model = await import('../../js/voidbound/board-model.mjs');
  const { newInstrumentBoard: board } = await import('../../js/voidbound/exercises/new-instrument-board.mjs');
  const walked = nav.stopsOf(board, 'understand').map(item => item.key).filter(key => key !== 'chain/twelve');
  const opened = [{ kind: 'line', line: 5 }, { kind: 'close' }, { kind: 'handover' }];
  const atSearch = ni => ({ ...model.emptyBoardState(), done: walked, ni: { understand: ni } });
  assert.equal(nav.shownPosition(board, atSearch(opened)).stop, 'twelve');
  assert.equal(nav.canStepBack(board, atSearch(opened)), true, 'before the search, the walk can be read again');
  const looked = atSearch([...opened, { kind: 'pipe', pipe: 4 }]);
  assert.equal(nav.canStepBack(board, looked), false);
  assert.equal(nav.shownPosition(board, nav.stepBack(board, looked)).stop, 'twelve', 'Back keeps the student at the search');
});
