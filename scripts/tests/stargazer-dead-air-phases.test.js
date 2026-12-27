// Dead Air, phases 2 and 3 (design section 25): the student's criterion judged by Architecture Studio's simulator,
// the captain's reading, the design read back from a Studio model, the steps of phase 3, hints, the debrief, and the
// script those choose from. Every number below is a Studio run (docs/stargazer-dead-air-design-space.md).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const phases = import('../../js/voidbound/exercises/dead-air-board-phases.mjs');
const design = import('../../js/voidbound/exercises/dead-air-board-design.mjs');
const ledgerModule = import('../../js/voidbound/exercises/dead-air-board-phases-ledger.mjs');
const studentLedger = import('../../js/voidbound/student-ledger.mjs');

const FULL = ['program-stop', 'rail-a', 'rail-b'];
const criterion = (fields = {}) => ({ conditions: ['calm'], failures: FULL, measure: 'longest-silence', limitTicks: 16, ...fields });
const afterJump = fields => criterion({ conditions: ['calm', 'after-jump'], ...fields });
const ship = async (primary, spare, detector, timeoutTicks = 4, readiness = 'passive') =>
  (await design).boardDesign({ primary: `Rail${primary}`, spare: `Rail${spare}`, detector: detector === 'R' ? 'Reserve' : `Rail${detector}`, timeoutTicks, readiness });
const ticksOf = judged => Object.fromEntries(judged.drills.map(drill => [drill.key, drill.ticks]));

// ---------------------------------------------------------------- Judging a criterion on a design

test('the ship as it was passes a stopped program and a lost rail B, and leaves the fans up to 26 ticks without a command when rail A fails', async () => {
  const { judgeOnShip } = await phases;
  const { asFound } = await design;
  const judged = judgeOnShip(criterion(), asFound());
  // Each the longest wait over the moments its fault was tried at (design section 40).
  assert.deepEqual(ticksOf(judged), { 'calm/program-stop': 10, 'calm/rail-a': 26, 'calm/rail-b': 2 });
  assert.equal(judged.passes, false);
  assert.equal(judged.powerW, 4);
});

test('just after a jump, whichever rail holds the controller on duty and its watchdog takes up to 30 ticks when the timeout is four', async () => {
  const { judgeOnShip } = await phases;
  const onB = judgeOnShip(afterJump(), await ship('A', 'B', 'B', 4));
  assert.equal(ticksOf(onB)['after-jump/rail-b'], 30);
  assert.equal(onB.drills.find(drill => drill.key === 'after-jump/rail-b').wrongSuspicions, 1);
  // The same design mirrored: the primary on rail B, so rail A is the one that hurts.
  const onA = judgeOnShip(afterJump(), await ship('B', 'A', 'A', 4));
  assert.deepEqual([ticksOf(onA)['after-jump/rail-a'], ticksOf(onA)['after-jump/rail-b']], [30, 10]);
});

test('a design the measure cannot run is refused with a sentence, not judged', async () => {
  const { judgeOnShip } = await phases;
  const { asFound } = await design;
  const model = asFound();
  model.instances = model.instances.filter(item => item.id !== 'monitor');
  model.connectorInstances = [];
  const judged = judgeOnShip(criterion(), model);
  assert.equal(judged.drills, undefined);
  assert.match(judged.refused, /watchdog/i);
});

// ---------------------------------------------------------------- Trying the criterion on the ship as it was

test('a criterion the ship as it was fails is ready, and Kite says which drill caught it with its number', async () => {
  const { selfCheck } = await phases;
  const check = selfCheck(criterion());
  assert.equal(check.verdict, 'catches');
  assert.equal(check.ready, true);
  assert.match(check.lines.map(line => line.text).join(' '), /rail A down, the fans went up to 26 ticks/);
});

test('yesterday\'s drill alone lets the ship as it was pass, and Kite gives the run\'s number instead of saying wrong', async () => {
  const { selfCheck } = await phases;
  const check = selfCheck(criterion({ failures: ['program-stop'], limitTicks: 30 }));
  assert.equal(check.verdict, 'misses-last-night');
  assert.equal(check.ready, false);
  const words = check.lines.map(line => line.text).join(' ');
  assert.match(words, /within 10 ticks/);
  assert.doesNotMatch(words, /\bwrong\b|\bincorrect\b/i);
});

test('the limit decides the rest: from 26 the ship as it was passes, above the coast it catches too late, below the coast it asks more than the air needs', async () => {
  const { selfCheck } = await phases;
  const verdict = limitTicks => selfCheck(criterion({ limitTicks })).verdict;
  assert.deepEqual([30, 26, 25, 17, 16, 15].map(verdict), ['limit-lets-it-pass', 'limit-lets-it-pass', 'too-long', 'too-long', 'catches', 'too-strict']);
  assert.equal(selfCheck(criterion({ failures: [] })).verdict, 'no-failures');
  assert.equal(selfCheck(criterion({ limitTicks: null })).verdict, 'no-limit');
});

// ---------------------------------------------------------------- The captain's reading

test('the captain reads the criterion against any single failure on either rail, and asks for each part he misses', async () => {
  const { captainsReading } = await phases;
  assert.deepEqual(captainsReading(criterion()).missing, []);
  assert.equal(captainsReading(criterion()).covers, true);
  const railAOnly = captainsReading(criterion({ failures: ['program-stop', 'rail-a'] }));
  assert.deepEqual(railAOnly.missing, ['rail-b']);
  assert.match(railAOnly.lines[0].text, /other rail/);
  assert.equal(railAOnly.lines[0].speaker, 'Captain');
  assert.deepEqual(captainsReading(criterion({ failures: ['rail-a', 'rail-b'] })).missing, ['program-stop']);
});

// ---------------------------------------------------------------- Reading a design back from the Studio

test('the design is read from the Studio model: each controller\'s rail, the watchdog\'s, the readiness and the timeout', async () => {
  const { recogniseDesign } = await phases;
  const { asFound } = await design;
  const edited = asFound();
  // What the Studio writes when the student moves the spare (the tactic's replica host) and the watchdog.
  edited.tacticApplications[0].request.replicas[0].host = 'RailB';
  edited.instances.find(item => item.id === 'monitor').host = 'RailB';
  edited.types.find(type => type.id === 'HeartbeatWatchdog').watch.timeoutMs = 5;
  const read = recogniseDesign(edited);
  assert.deepEqual(read.choices, { primary: 'RailA', spare: 'RailB', watchdog: 'RailB', readiness: 'passive', timeoutTicks: 5 });
  assert.deepEqual(read.outside, []);
  assert.deepEqual(recogniseDesign(await ship('A', 'B', 'B', 6, 'active')).choices.readiness, 'active');
});

test('a part on the reserve computer, a moved sensor and a deleted part are each outside the exercise, in a plain sentence', async () => {
  const { recogniseDesign } = await phases;
  const { asFound } = await design;
  const reserve = recogniseDesign(await ship('A', 'B', 'R'));
  assert.deepEqual(reserve.outside.map(item => item.id), ['on-reserve:monitor']);
  assert.equal(reserve.outside[0].limit, 'reserve-only-loop');
  assert.match(reserve.outside[0].words, /reserve computer/);
  const moved = asFound();
  moved.instances.find(item => item.id === 'sensor').host = 'RailB';
  assert.match(recogniseDesign(moved).outside[0].words, /air sensor now runs on the rail B computer/);
  const deleted = asFound();
  deleted.instances = deleted.instances.filter(item => item.id !== 'fans');
  const gone = recogniseDesign(deleted).outside;
  assert.equal(gone[0].measurable, false);
  assert.match(gone[0].words, /fan drive is gone/);
});

// ---------------------------------------------------------------- Phase 3's steps

async function history(...moves) {
  const { runRecord, currentCriterion, limitsFor } = await phases;
  const events = [];
  const h = { criterion: criterion(), events };
  for (const move of moves) {
    if (typeof move === 'string') events.push({ kind: move });
    else if (move.recommend) events.push({ kind: 'recommended', choice: move.recommend });
    else events.push({ kind: 'run', record: runRecord(currentCriterion(h), await move.model, move.purpose ?? 'criterion', limitsFor(h)) });
  }
  return h;
}
const run = (model, purpose) => ({ model, purpose });

test('phase 3 opens on survive either rail, with every host movable and nothing locked to force a failure', async () => {
  const { phaseThree } = await phases;
  const state = phaseThree(await history());
  assert.equal(state.step, 'either-rail');
  assert.deepEqual(state.editable, ['primary-host', 'spare-host', 'watchdog-host']);
  assert.deepEqual(state.criterion.conditions, ['calm']);
  assert.equal(state.done, false);
});

test('moving only the spare meets the jump\'s 24 ticks and the step stays open; moving the watchdog too opens the jump', async () => {
  const { phaseThree } = await phases;
  const spareOnly = phaseThree(await history(run(ship('A', 'B', 'A'))));
  assert.equal(spareOnly.last.kind, 'spare-only');
  assert.equal(spareOnly.step, 'either-rail');
  const fixed = phaseThree(await history(run(ship('A', 'B', 'A')), run(ship('A', 'B', 'B'))));
  assert.equal(fixed.step, 'after-jump');
  assert.equal(fixed.offers.contrast, false);
});

test('a student who moves the watchdog with the spare at once is offered the run they avoided, and it shows up to 26 ticks', async () => {
  const { phaseThree, contrastModel, recogniseDesign } = await phases;
  const at = phaseThree(await history(run(ship('A', 'B', 'B'))));
  assert.equal(at.offers.contrast, true);
  const contrast = contrastModel(await ship('A', 'B', 'B'));
  assert.equal(recogniseDesign(contrast).choices.watchdog, 'RailA');
  const after = phaseThree(await history(run(ship('A', 'B', 'B')), run(contrast, 'contrast')));
  assert.equal(after.offers.contrast, false);
  assert.equal(after.last.kind, 'contrast');
  assert.equal(after.last.record.judged.worst.ticks, 26);
  assert.equal(phaseThree(await history(run(ship('A', 'B', 'B')), 'contrast-declined')).offers.contrast, false);
});

test('the jump adds a condition the student sets; until then the timeout stays hidden', async () => {
  const { phaseThree } = await phases;
  const before = phaseThree(await history(run(ship('A', 'B', 'B'))));
  assert.equal(before.offers.addCondition, true);
  assert.ok(!before.editable.includes('timeout'));
  const after = phaseThree(await history(run(ship('A', 'B', 'B')), 'condition-added'));
  assert.deepEqual(after.criterion.conditions, ['calm', 'after-jump']);
  assert.ok(after.editable.includes('timeout'));
});

test('just after a jump, the untouched timeout, a shorter one and a longer one each fail for their own reason, and 5 or 6 passes', async () => {
  const { phaseThree } = await phases;
  const kindAfter = async timeout => phaseThree(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', timeout)))).last.kind;
  assert.equal(await kindAfter(4), 'jump-untouched');
  assert.equal(await kindAfter(2), 'too-short');
  assert.equal(await kindAfter(7), 'too-long');
  const passed = phaseThree(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5))));
  assert.equal(passed.step, 'how-ready');
  // The switch comes with Kite's introduction of it, which the board shows after this pass.
  const revealed = phaseThree(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed'));
  assert.ok(revealed.editable.includes('readiness'));
  assert.equal(revealed.offers.readinessChip, true);
});

test('both deciding meets every wait and breaks Mara\'s 5 W; the exercise is done only once the student recommends a design', async () => {
  const { phaseThree } = await phases;
  const base = [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed'];
  const active = phaseThree(await history(...base, run(ship('A', 'B', 'B', 5, 'active'))));
  assert.equal(active.last.kind, 'active-over-power');
  assert.equal(active.last.record.powerW, 6);
  assert.equal(active.done, false);
  // A warm spare that passes after it is not the end: the recommendation is.
  const back = phaseThree(await history(...base, run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'B', 6))));
  assert.equal(back.done, false);
  assert.equal(back.offers.recommend, true);
  const done = phaseThree(await history(...base, run(ship('A', 'B', 'B', 5, 'active')), { recommend: 'passive' }));
  assert.equal(done.done, true);
  assert.equal(done.offers.recommend, false);
});

test('only the controllers on different rails, the watchdog on the spare\'s rail, a warm spare and a timeout of 5 or 6 meet everything', async () => {
  const { meetsEverything } = await phases;
  const { boardDesign } = await design;
  const { designChoices } = await import('../../js/voidbound/exercises/dead-air-board-measure.mjs');
  const meeting = designChoices().filter(choices => meetsEverything(afterJump(), boardDesign(choices)))
    .map(({ primary, spare, detector, readiness, timeoutTicks }) => [primary, spare, detector, readiness, timeoutTicks].join(' '));
  assert.deepEqual(meeting.sort(), ['RailA RailB RailB passive 5', 'RailA RailB RailB passive 6', 'RailB RailA RailA passive 5', 'RailB RailA RailA passive 6']);
});

test('against the captain’s four ticks a warm spare cannot reach them without breaking the criterion, and both deciding reaches them at 6 W', async () => {
  const { phaseThree, CAPTAIN_WISH_TICKS } = await phases;
  const { boardDesign } = await design;
  const { designChoices } = await import('../../js/voidbound/exercises/dead-air-board-measure.mjs');
  const { judgeOnShip } = await phases;
  for (const choices of designChoices()) {
    const judged = judgeOnShip(afterJump(), boardDesign(choices));
    if (judged.refused || !judged.passes || judged.worst.ticks > CAPTAIN_WISH_TICKS) continue;
    assert.equal(choices.readiness, 'active', JSON.stringify(choices));
    assert.equal(judged.powerW, 6, JSON.stringify(choices));
  }
  const base = [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed'];
  const state = phaseThree(await history(...base));
  assert.deepEqual(state.gauges, ['criterion', 'mara-pins', 'captain-wish']);
  assert.ok(state.editable.includes('readiness'));
});

// ---------------------------------------------------------------- A reply fits what the run showed, in every step

// The pass that opens the third step, then its reveal of the wish and the switch, which the board records as it shows it.
const HOW_READY = [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed'];
const ACTIVE = run(ship('A', 'B', 'B', 5, 'active'));
const BOTH = [...HOW_READY, ACTIVE];
const replyOf = async moves => {
  const { linesAfter } = await phases;
  const blocks = linesAfter(await history(...moves));
  return { ids: blocks.flatMap(block => block.lines.map(line => line.id)), acts: blocks.map(block => block.act.kind) };
};
// The opening of the third step after the pass with the jump's condition: the margin (its longest wait is the limit)
// and the captain, then behind "Go on" the second gauge and the switch.
const WISH = ['s3-margin', 'st-captain', 's3-wish', 's3-ask'];

// Each row: the history, then the ids of every line said after its last event, then the acts that end the blocks.
const REPLIES = [
  // The step opens.
  ['after-jump, the first pass after both sides', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', 'f2-passes-between', ...WISH], ['next', 'next', 'edit']],
  ['after-jump, a pass after a longer timeout only: no invitation to try a longer one', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', ...WISH], ['next', 'next', 'edit']],
  ['after-jump, a pass before any longer timeout: the invitation', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', 'f2-passes-try', ...WISH], ['next', 'next', 'edit']],
  ['how-ready, the wish not yet shown: a pass after exploring the timeout brings it', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', ...WISH], ['next', 'next', 'edit']],
  ['how-ready, the wish not yet shown, both sides seen: the window, then the wish', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 5)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', 'f2-passes-between', ...WISH], ['next', 'next', 'edit']],
  ['how-ready, the wish shown (a reload comes back to it)', HOW_READY, ['s3-wish', 's3-ask'], ['edit']],
  // A warm spare in the step.
  ['how-ready, the first warm spare that passes: why it cannot reach four ticks', [...HOW_READY, run(ship('A', 'B', 'B', 5))], ['st-warm'], ['edit']],
  ['how-ready, a later warm spare before both deciding was tried', [...HOW_READY, run(ship('A', 'B', 'B', 5)), run(ship('A', 'B', 'B', 6))], ['f3-passive-untried'], ['edit']],
  ['how-ready, the first warm spare after both deciding is still the first', [...BOTH, run(ship('A', 'B', 'B', 6))], ['st-warm'], ['edit']],
  ['how-ready, a later warm spare once both deciding was tried', [...HOW_READY, run(ship('A', 'B', 'B', 5)), ACTIVE, run(ship('A', 'B', 'B', 6))], ['f3-passive-back'], ['edit']],
  ['how-ready, the first pass after both sides', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 5)), 'readiness-revealed', run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-between', 'st-warm'], ['next', 'edit']],
  ['how-ready, a warm spare whose shorter timeout breaks the criterion just after a jump', [...HOW_READY, run(ship('A', 'B', 'B', 3))], ['st-warm-fails'], ['edit']],
  ['how-ready, a warm spare back at the untouched timeout', [...HOW_READY, run(ship('A', 'B', 'B', 4))], ['st-warm-fails'], ['edit']],
  ['how-ready, a longer timeout: the lesson for too long', [...HOW_READY, run(ship('A', 'B', 'B', 7))], ['f2-too-long-1', 'f2-too-long-2', 'f2-too-long-3'], ['edit']],
  ['how-ready, everything back on one rail', [...HOW_READY, run(ship('A', 'A', 'A', 5))], ['f1-one-rail'], ['edit']],
  ['how-ready, the watchdog moved back to the primary’s rail', [...HOW_READY, run(ship('A', 'B', 'A', 5))], ['f1-spare-only-1', 'f1-spare-only-2'], ['next', 'edit']],
  ['how-ready, the spare moved back to the primary', [...HOW_READY, run(ship('A', 'A', 'B', 5))], ['f1-watchdog-only-1', 'f1-watchdog-only-2'], ['edit']],
  ['how-ready, a part outside the exercise', [...HOW_READY, run(ship('A', 'B', 'R', 5))], ['out-reserve', 'out-reserve-fix'], ['edit']],
  // Both deciding.
  ['how-ready, both deciding within four ticks: its price, Mara, then the sixth watt and the recommendation', BOTH,
    ['f3-active-1', 'f3-active-2', 'mara-own-idea', 'mara-sixth-watt', 'st-bring'], ['next', 'recommend']],
  ['how-ready, Mara reacts to the first run of her idea that passes, after one that failed', [...HOW_READY, run(ship('A', 'A', 'B', 5, 'active')), ACTIVE],
    ['f3-active-1', 'f3-active-2', 'mara-own-idea', 'mara-sixth-watt', 'st-bring'], ['next', 'recommend']],
  ['how-ready, both deciding within four ticks again', [...BOTH, run(ship('A', 'B', 'B', 6, 'active'))], ['f3-active-1', 'f3-active-2'], ['edit']],
  ['how-ready, both deciding that passes but waits over four ticks just after a jump', [...HOW_READY, run(ship('A', 'B', 'A', 2, 'active'))], ['st-active-over-wish'], ['edit']],
  ['how-ready, both deciding with both controllers on one rail computer', [...HOW_READY, run(ship('A', 'A', 'B', 5, 'active'))], ['f1-other'], ['edit']],
  // The recommendation, and after it.
  ['the warm spare recommended', [...BOTH, { recommend: 'passive' }], ['rec-warm-captain', 'rec-warm-mara', 'f3-done'], ['next', 'finish']],
  ['both deciding recommended', [...BOTH, { recommend: 'active' }], ['rec-active-captain', 'rec-active-mara', 'f3-done'], ['next', 'finish']],
  ['after the warm spare was recommended, a run of it again', [...BOTH, { recommend: 'passive' }, run(ship('A', 'B', 'B', 5))], ['f3-done'], ['finish']],
  ['after both deciding was recommended, a run of it under the moved pin', [...BOTH, { recommend: 'active' }, run(ship('A', 'B', 'B', 5, 'active'))], ['f3-done'], ['finish']],
  ['after the warm spare was recommended, both deciding still breaks her pin', [...BOTH, { recommend: 'passive' }, run(ship('A', 'B', 'B', 6, 'active'))], ['f3-active-1', 'f3-active-2'], ['edit']],
  // Before it: lessons in other steps keep their acts.
  ['after-jump, a failing run before the condition: its lesson, not the condition', [run(ship('A', 'B', 'B')), run(ship('A', 'A', 'A'))], ['f1-one-rail'], ['edit']],
];

for (const [name, moves, ids, acts] of REPLIES) {
  test(`the reply fits the run: ${name}`, async () => {
    assert.deepEqual(await replyOf(moves), { ids, acts });
  });
}

test('the margin is said only when the longest wait is the limit itself', async () => {
  const { linesAfter, runRecord, currentCriterion } = await phases;
  const h = { criterion: criterion({ limitTicks: 18 }), events: [] };
  for (const [model, kind] of [[ship('A', 'B', 'B'), null], [null, 'condition-added'], [ship('A', 'B', 'B', 5), null]]) {
    h.events.push(kind ? { kind } : { kind: 'run', record: runRecord(currentCriterion(h), await model) });
  }
  const ids = linesAfter(h).flatMap(block => block.lines.map(line => line.id));
  assert.ok(!ids.includes('s3-margin'), ids.join(', '));
  assert.ok(ids.includes('st-captain'));
  assert.match(linesAfter(h).flatMap(block => block.lines).find(line => line.id === 'st-captain').text, /^18 ticks is cutting it close/);
});

test('once both numbers exist the recommendation stays offered after later runs, and once it is made Finish does', async () => {
  const { linesAfter } = await phases;
  const actOf = async moves => linesAfter(await history(...moves)).at(-1).act;
  assert.equal((await actOf([...HOW_READY, run(ship('A', 'B', 'B', 5))])).recommend, undefined);
  for (const later of [run(ship('A', 'B', 'B', 6)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 6, 'active'))]) {
    assert.equal((await actOf([...BOTH, later])).recommend, true);
  }
  assert.equal((await actOf([...BOTH, { recommend: 'passive' }, run(ship('A', 'B', 'B', 7))])).finish, true);
  // Both deciding over his four ticks is no number for the recommendation.
  assert.equal((await actOf([...HOW_READY, run(ship('A', 'B', 'A', 2, 'active'))])).recommend, undefined);
});

test('the crew answers with the numbers of the runs that qualified, never the first or the latest run', async () => {
  const { linesAfter } = await phases;
  // The latest both-deciding run waits up to 6 ticks (over his four), the latest warm spare broke the criterion.
  const moves = [...HOW_READY, run(ship('A', 'B', 'B', 6)), run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'A', 2, 'active')), run(ship('A', 'B', 'B', 3))];
  const said = async choice => linesAfter(await history(...moves, { recommend: choice })).flatMap(block => block.lines);
  const warm = await said('passive');
  assert.equal(warm.find(line => line.id === 'rec-warm-captain').text, '16 ticks, and Mara keeps her watts. I asked for four, but not at the price of her budget. Agreed.');
  assert.equal(warm.find(line => line.id === 'rec-warm-mara').text, 'Thank you. 4 watts, and the spare sleeps until it’s needed.');
  const active = await said('active');
  assert.match(active.find(line => line.id === 'rec-active-captain').text, /^2 ticks is what I wanted/);
});

test('Mara’s pin follows the choice: at most 6 W once both deciding is recommended, and the finished design is the one recommended', async () => {
  const { limitsFor, runRecord, currentCriterion, finishedChoices, debrief } = await phases;
  const warmFirst = [...HOW_READY, run(ship('A', 'B', 'B', 6)), ACTIVE];
  const passive = await history(...warmFirst, { recommend: 'passive' });
  const active = await history(...warmFirst, { recommend: 'active' });
  assert.equal(limitsFor(passive).find(limit => limit.id === 'power').limit, 5);
  const moved = limitsFor(active).find(limit => limit.id === 'power');
  assert.deepEqual([moved.limit, moved.movedFrom], [6, 5]);
  assert.match(moved.label, /at most 6 W, moved from 5 W/);
  const record = runRecord(currentCriterion(active), await ship('A', 'B', 'B', 5, 'active'), 'criterion', limitsFor(active));
  assert.equal(record.judged.meetsAll, true);
  assert.deepEqual(finishedChoices(passive), { primary: 'RailA', spare: 'RailB', watchdog: 'RailB', readiness: 'passive', timeoutTicks: 6 });
  assert.equal(finishedChoices(active).readiness, 'active');
  const lines = debrief(active).record.lines.map(line => line.text);
  assert.ok(lines.includes('Decision: both controllers deciding, one on each rail computer; the watchdog on the rail B computer.'), lines.join('\n'));
  assert.ok(lines.includes('Technical constraints (Mara’s pins): her pin on the rail computers moved from 5 W to 6 W for the air loop, measured 6 W; nothing more on the reserve computer.'), lines.join('\n'));
});

test('a game saved in the old stretch, or after keeping the warm spare, opens at the nearest point of the new step', async () => {
  const { migratedHistory, phaseThree, linesAfter, hintFor } = await phases;
  const stretchRun = (...design) => run(ship(...design), 'stretch');
  // In the old stretch, with both numbers measured there.
  const inStretch = migratedHistory(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed',
    ACTIVE, run(ship('A', 'B', 'B', 5)), 'stretch-opened', stretchRun('A', 'B', 'B', 5), stretchRun('A', 'B', 'B', 5, 'active')));
  assert.ok(inStretch.events.every(event => event.record?.purpose !== 'stretch' && !['stretch-opened', 'kept-warm-spare'].includes(event.kind)));
  assert.equal(inStretch.events.filter(event => event.kind === 'readiness-revealed').length, 1);
  const stretchState = phaseThree(inStretch);
  assert.equal(stretchState.step, 'how-ready');
  assert.equal(stretchState.offers.recommend, true);
  assert.ok(linesAfter(inStretch).length > 0);
  assert.equal(hintFor(inStretch, 'nudge').id, 'st-bring');
  // After keeping the warm spare, without trying Mara's idea.
  const kept = migratedHistory(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'kept-warm-spare'));
  const keptState = phaseThree(kept);
  assert.equal(keptState.step, 'how-ready');
  assert.ok(keptState.gauges.includes('captain-wish'));
  assert.ok(keptState.editable.includes('readiness'));
  assert.equal(keptState.offers.recommend, false);
  assert.deepEqual(linesAfter(kept).flatMap(block => block.lines.map(line => line.id)), ['s3-wish', 's3-ask']);
  // An old recommendation, which the crew answered differently, is asked again.
  const recommended = migratedHistory(await history(...HOW_READY, 'stretch-opened', stretchRun('A', 'B', 'B', 5), stretchRun('A', 'B', 'B', 5, 'active'), { recommend: 'active' }));
  assert.equal(phaseThree(recommended).done, false);
  // A history of the new flow comes back as it is.
  const fresh = await history(...BOTH);
  assert.equal(migratedHistory(fresh), fresh);
});

test('the readiness switch is on the board only from its reveal on, and stays', async () => {
  const { phaseThree } = await phases;
  const passed = [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5))];
  assert.ok(!phaseThree(await history(...passed)).editable.includes('readiness'));
  assert.equal(phaseThree(await history(...passed)).offers.readinessChip, false);
  assert.ok(!phaseThree(await history(...passed, run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5)))).editable.includes('readiness'));
  const shown = phaseThree(await history(...passed, 'readiness-revealed', run(ship('A', 'B', 'B', 7))));
  assert.ok(shown.editable.includes('readiness'));
  assert.equal(shown.offers.readinessChip, true);
});

test('no hint is offered while the block ends with a plain way forward Kite just named, and one is for every other act', async () => {
  const { linesAfter, offersHint } = await phases;
  const acts = async moves => linesAfter(await history(...moves)).map(block => [block.act.kind, offersHint(block.act)]);
  // The pass that opens the third step: "Go on" twice (no hint), then the wish (hints).
  assert.deepEqual(await acts([run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5))]), [['next', false], ['next', false], ['edit', true]]);
  // The first pass: the contrast's "Run it | No, go on" (no hint).
  assert.deepEqual(await acts([run(ship('A', 'B', 'B'))]), [['contrast', false]]);
  // Malik's news: "Show me the log" (no hint), then adding the condition (hints).
  assert.deepEqual(await acts([run(ship('A', 'B', 'B')), 'contrast-declined']), [['next', false], ['add-condition', true]]);
  assert.deepEqual(await acts([...HOW_READY, run(ship('A', 'B', 'B', 7))]), [['edit', true]]);
  // The recommendation (hints), then the crew's answer ending with Finish (no hint).
  assert.deepEqual(await acts(BOTH), [['next', false], ['recommend', true]]);
  assert.deepEqual(await acts([...BOTH, { recommend: 'passive' }]), [['next', false], ['finish', false]]);
});

test('both deciding that passes but waits over four ticks is never told it meets his four ticks', async () => {
  const { ids } = await replyOf([...HOW_READY, run(ship('A', 'B', 'A', 2, 'active'))]);
  assert.ok(!ids.includes('f3-active-1'), ids.join(', '));
  assert.ok(!ids.includes('st-warm'), ids.join(', '));
});

const HINTS = [
  ['a longer timeout in how-ready', [...HOW_READY, run(ship('A', 'B', 'B', 7))], 'too-long'],
  ['a shorter timeout in how-ready', [...HOW_READY, run(ship('A', 'B', 'B', 3))], 'too-short'],
  ['the spare off the watchdog in how-ready', [...HOW_READY, run(ship('A', 'B', 'A', 5))], 'spare-only'],
  ['both deciding on one rail computer', [...HOW_READY, run(ship('A', 'A', 'B', 5, 'active'))], 'other'],
  ['both deciding over his four ticks after a false alarm', [...HOW_READY, run(ship('A', 'B', 'A', 2, 'active'))], 'too-short'],
  ['a pass in how-ready, before Mara’s idea was measured', HOW_READY, 'untried'],
  ['a pass after a failing run in how-ready', [...HOW_READY, run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))], 'untried'],
  ['both numbers measured', BOTH, 'recommend'],
  ['both numbers measured, then a warm spare', [...BOTH, run(ship('A', 'B', 'B', 6))], 'recommend'],
];
test('after “just after a jump” is added and nothing has run since, every hint says to run it first', async () => {
  const { hintFor } = await phases;
  const added = await history(run(ship('A', 'B', 'B')), 'condition-added');
  for (const strength of ['nudge', 'where', 'show']) assert.equal(hintFor(added, strength, await ship('A', 'B', 'B')).id, 's2-run-again', strength);
  for (const strength of ['nudge', 'where', 'show']) assert.equal(hintFor(added, strength).id, 's2-run-again', strength);
});

for (const [name, moves, kind] of HINTS) {
  test(`the hint after ${name} is the hint for what the run showed`, async () => {
    const { hintFor } = await phases;
    const hints = ['nudge', 'where', 'show'].map(async strength => hintFor(await history(...moves), strength));
    for (const hint of await Promise.all(hints)) assert.equal(hint.kind, kind, hint.id);
  });
}

test('the design on the board stands for the last passing run, and after the recommendation for the design recommended', async () => {
  const { runFirst } = await phases;
  assert.equal(runFirst(await history(...HOW_READY), await ship('A', 'B', 'B', 5)), null);
  assert.equal(runFirst(await history(...BOTH, { recommend: 'passive' }), await ship('A', 'B', 'B', 5)), null);
  assert.equal(runFirst(await history(...BOTH, { recommend: 'active' }), await ship('A', 'B', 'B', 5, 'active')), null);
  for (const [moves, now] of [[HOW_READY, ship('A', 'B', 'B', 7)], [[...BOTH, { recommend: 'passive' }], ship('A', 'B', 'B', 5, 'active')], [BOTH, ship('A', 'A', 'B', 5)]]) {
    const blocks = runFirst(await history(...moves), await now);
    assert.deepEqual(blocks.flatMap(block => block.lines.map(line => line.id)), ['h-not-run-nudge', 'h-not-run-show']);
    assert.deepEqual(blocks.map(block => block.act.kind), ['edit']);
  }
});

test('the captain never says rail A is covered by a criterion without rail A', async () => {
  const { captainsReading } = await phases;
  const ids = failures => captainsReading(criterion({ failures })).lines.map(line => line.id);
  assert.deepEqual(ids(['program-stop']), ['cr-missing-rail-a', 'cr-fix']);
  assert.deepEqual(ids(['program-stop', 'rail-b']), ['cr-missing-rail-a', 'cr-fix']);
  assert.deepEqual(ids([]), ['cr-missing-rail-a', 'cr-fix']);
  assert.deepEqual(ids(['rail-a']), ['cr-missing-rail-b', 'cr-missing-program', 'cr-fix']);
  assert.deepEqual(ids(['rail-a', 'rail-b']), ['cr-missing-program', 'cr-fix']);
});

// ---------------------------------------------------------------- Whole numbers, and one in the singular

test('a count of one meets its unit in the singular, in every line filled from the script', async () => {
  const { fill, selfCheck } = await phases;
  const { counted } = await import('../../js/voidbound/board-units.mjs');
  assert.deepEqual([counted(1, 'tick'), counted(2, 'tick'), counted(0, 'tick'), counted(1, 'watt'), counted(6, 'watt')], ['1 tick', '2 ticks', '0 ticks', '1 watt', '6 watts']);
  assert.equal(fill('{limit} ticks, {watts} watts, {ticks} ticks.', { limit: 1, watts: 1, ticks: 24 }), '1 tick, 1 watt, 24 ticks.');
  // A limit of one tick is marked on the strip with the square after the last command but one.
  const words = selfCheck(criterion({ limitTicks: 1 })).lines.map(line => line.text).join(' ');
  assert.match(words, /\b1 tick\b/);
  assert.doesNotMatch(words, /\b1 ticks\b/);
});

// ---------------------------------------------------------------- Hints

test('each hint has three strengths, is about the student\'s own design, and never names what a step after the next opens', async () => {
  const { hintFor, script } = await phases;
  const spareOnly = await history(run(ship('A', 'B', 'A')));
  const strengths = ['nudge', 'where', 'show'].map(strength => hintFor(spareOnly, strength).text);
  assert.equal(new Set(strengths).size, 3);
  assert.match(strengths[2], /watchdog/);
  const notRun = hintFor(await history(run(ship('A', 'B', 'A'))), 'show', await ship('A', 'B', 'B'));
  assert.equal(notRun.kind, 'not-run');
  // Step 1 says nothing of the jump, the timeout or Mara's idea; step 2 nothing of the readiness switch.
  const hints = script.phase3.hints;
  for (const kind of Object.keys(hints['either-rail'])) for (const line of Object.values(hints['either-rail'][kind])) {
    assert.doesNotMatch(line.text, /timeout|jump|both deciding|readiness/i, `either-rail/${kind}`);
  }
  for (const kind of Object.keys(hints['after-jump'])) for (const line of Object.values(hints['after-jump'][kind])) {
    assert.doesNotMatch(line.text, /both deciding|readiness|switch/i, `after-jump/${kind}`);
  }
});

test('before the first run a hint says nothing has run yet, whether or not the design was changed, and never that it changed since a run', async () => {
  const { hintFor } = await phases;
  const { asFound } = await design;
  const { findings } = await ledgerModule;
  const none = await history();
  for (const now of [undefined, asFound(), await ship('A', 'B', 'B')]) {
    const strengths = ['nudge', 'where', 'show'].map(strength => hintFor(none, strength, now));
    assert.deepEqual(strengths.map(item => item.kind), ['no-run', 'no-run', 'no-run']);
    assert.equal(new Set(strengths.map(item => item.text)).size, 3);
    for (const item of strengths) {
      assert.doesNotMatch(item.text, /since the last run|changed the design/i, item.id);
      for (const finding of findings) assert.doesNotMatch(item.text, finding.pattern, `${item.id} gives away ${finding.id}`);
    }
  }
  // Once a run exists, the same design gets that run's hint, a changed one "run it".
  const ran = await history(run(ship('A', 'B', 'A')));
  assert.equal(hintFor(ran, 'nudge', await ship('A', 'B', 'A')).kind, 'spare-only');
  assert.equal(hintFor(ran, 'nudge', await ship('A', 'B', 'B')).kind, 'not-run');
});

// ---------------------------------------------------------------- The debrief

test('both measured designs support a reason before the crew’s reply, and the two cases can stand alone', async () => {
  const { debrief, recommendation } = await phases;
  const { play } = await ledgerModule;
  for (const [path, choose, gain, cost] of [
    ['careful', 'passive', /4 W instead of 6 W/, /16 ticks instead of 2/],
    ['narrow', 'active', /2 ticks instead of 16/, /slower charging/],
  ]) {
    const { history, moments } = play(path);
    const before = { ...history, events: history.events.slice(0, history.events.findIndex(event => event.kind === 'recommended')) };
    const panel = recommendation(before, choose);
    assert.match(panel.readings[0].text, /16 ticks.*4 W/);
    assert.match(panel.readings[1].text, /2 ticks.*6 W/);
    assert.match(panel.readings[2].text, /fans\D+16 ticks\b.*captain\D+4 ticks\b.*Mara\D+5 W\b/i);
    const supported = panel.steps.map(step => step.options.filter(option => option.correct));
    assert.deepEqual(supported.map(options => options.length), [1, 1]);
    assert.match(supported[0][0].text, gain);
    assert.match(supported[1][0].text, cost);
    const ids = moments.map(moment => moment.id);
    assert.ok(ids.indexOf('reason-cost') < ids.findIndex(id => /rec-(active|warm)-captain/.test(id)));
    const { segments, firstQuestion } = debrief(history);
    assert.deepEqual(segments.slice(firstQuestion).map(segment => segment.question.id), ['transfer-1', 'transfer-2']);
    assert.ok(ids.indexOf('transfer-2') < ids.indexOf('rec-chosen'));
    if (path === 'narrow') {
      assert.ok(!ids.includes('d-spof'));
      for (const id of ['transfer-1-retry', 'transfer-2-retry']) assert.ok(ids.includes(id));
    }
  }
});

test('the debrief names only the concepts the student used, with their own numbers, and leaves one sentence of the record', async () => {
  const { debrief } = await phases;
  const careful = debrief(await history(run(ship('A', 'B', 'B')), run(ship('A', 'B', 'A'), 'contrast'), 'condition-added',
    run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5)), 'readiness-revealed', run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'B', 5)),
    { recommend: 'passive' }));
  // The single point of failure, the scenario's stops (one concept), the tactic, independence, then the rest (section 12).
  assert.deepEqual(careful.concepts, ['single-point-of-failure', 'scenario', 'tactics', 'independence', 'independence-watchdog', 'independence-software', 'passive-active',
    'redundancy-numbers', 'sensitivity-short', 'sensitivity-long', 'trade-off', 'views', 'measured', 'transfer-1', 'transfer-2']);
  // Each of the scenario's four stops is a page of its own, at most two new terms each.
  const scenarioPages = careful.segments.filter(segment => segment.lines.some(line => /^d-scenario-/.test(line.id)));
  assert.deepEqual(scenarioPages.map(segment => segment.lines.map(line => line.id)), [['d-scenario-1'], ['d-scenario-2'], ['d-scenario-3'], ['d-scenario-4']]);
  const words = careful.lines.map(line => line.text).join(' ');
  assert.match(words, /16 ticks at 4 watts, against 2 ticks at 6 watts/);
  assert.equal(careful.record.blank.prompt.length > 0, true);
  assert.match(careful.record.lines.map(item => item.text).join(' '), /timeout of 5 ticks/);
  assert.match(words, /Your runs measured both sides, and you recommended the warm spare\./);
  const narrow = debrief(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 2)), run(ship('A', 'B', 'B', 5)), 'readiness-revealed',
    run(ship('A', 'B', 'B', 5, 'active')), { recommend: 'active' }));
  assert.ok(narrow.concepts.includes('active-passive'));
  assert.ok(!narrow.concepts.includes('passive-active'));
  assert.ok(narrow.concepts.includes('sensitivity-long-argued'));
  assert.ok(!narrow.concepts.includes('independence-watchdog'));
  const narrowWords = narrow.lines.map(line => line.text).join(' ');
  assert.match(narrowWords, /Both deciding, your choice, is active redundancy: both work on every reading/);
  assert.match(narrowWords, /and you recommended both deciding\./);
  assert.doesNotMatch(narrowWords, /Keeping a warm spare is passive redundancy/);
});

test('with both deciding finished, the debrief’s timeout lines speak of a warm spare and never call a timeout “yours”', async () => {
  const { debrief } = await phases;
  const ids = ending => ending.lines.map(line => line.id);
  const said = ending => ending.lines.map(line => line.text).join(' ');
  // A false alarm at 2 and a too-long wait at 7, then both deciding recommended: both sides were run.
  const ran = debrief(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 2)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5)),
    'readiness-revealed', run(ship('A', 'B', 'B', 5, 'active')), { recommend: 'active' }));
  assert.match(said(ran), /For a warm spare, the timeout is a sensitivity point: the wait depends on it directly\./);
  assert.ok(ids(ran).includes('d-sensitivity-short') && ids(ran).includes('d-sensitivity-long'), ids(ran).join(', '));
  assert.doesNotMatch(said(ran), /\bYours\b/);
  // Neither side run: both are argued, the longer one for a warm spare.
  const argued = debrief(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)),
    'readiness-revealed', run(ship('A', 'B', 'B', 5, 'active')), { recommend: 'active' }));
  assert.match(said(argued), /For a warm spare, the timeout is a sensitivity point/);
  assert.match(said(argued), /With a warm spare, a longer timeout would leave the fans waiting longer when a part stops; you didn’t run that, so it’s argued\./);
  assert.doesNotMatch(said(argued), /\bYours\b|^The timeout is a sensitivity point/);
  // The same runs with the warm spare recommended keep today's words, and name the student's own timeout.
  const warm = debrief(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)),
    'readiness-revealed', run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'B', 5)), { recommend: 'passive' }));
  assert.match(said(warm), /The timeout is a sensitivity point: the wait depends on it directly\./);
  assert.match(said(warm), /Longer would leave the fans waiting longer when a part stops; you didn’t run that, so it’s argued\. Yours is 5\./);
  assert.doesNotMatch(said(warm), /For a warm spare|With a warm spare/);
});

// ---------------------------------------------------------------- The script's rules

test('every spoken line is at most 25 words, and on every path at most 40 words come before each act', async () => {
  const { scriptLines } = await phases;
  const { PATHS, blocksOf } = await ledgerModule;
  const words = text => text.split(/\s+/).filter(Boolean).length;
  for (const line of scriptLines()) if (line.spoken) assert.ok(words(line.text.replace(/\{[^}]+\}/g, 'N')) <= 25, `${line.id}: ${words(line.text)} words`);
  for (const id of Object.keys(PATHS)) for (const block of await blocksOf(id)) {
    const total = block.lines.reduce((sum, line) => sum + words(line.text), 0);
    assert.ok(total <= 40, `${id}, before ${block.act}: ${total} words (${block.lines.map(line => line.id).join(', ')})`);
  }
});

test('no crew answer holds a number to copy, except a limit its owner pins', async () => {
  const { script } = await phases;
  const numbers = /\b\d+\b|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty)\b/i;
  for (const person of Object.values(script.phase2.talks)) for (const question of person.questions) for (const line of question.answer) {
    assert.doesNotMatch(line.text.replace(/\bone at a time\b/, ''), numbers, line.id);
  }
  // “Two things” counts her pins; it is no limit to copy.
  const pinned = script.phase2.talks.mara.opening.filter(line => numbers.test(line.text.replace(/\btwo things\b/i, ''))).map(line => line.id);
  assert.deepEqual(pinned, ['mara-pin-power']);
});

test('the readable script in docs is generated from the data and has not drifted', async () => {
  const { scriptMarkdown } = await phases;
  const file = readFileSync(path.join(__dirname, '../../docs/stargazer-exercise-1-script.md'), 'utf8');
  assert.equal(file, scriptMarkdown(), 'run node scripts/write-stargazer-exercise-1-script.mjs');
});

// ---------------------------------------------------------------- The ledger, walked on every path

test('every path through phases 2 and 3 keeps every line within what the student holds at that moment', async () => {
  const { PATHS, ledgerFor, carried } = await ledgerModule;
  const { walkProblems } = await studentLedger;
  for (const id of Object.keys(PATHS)) {
    const ledger = await ledgerFor(id);
    assert.ok(ledger.moments.length > 20, id);
    assert.deepEqual(walkProblems(ledger, {}, carried()), [], id);
  }
});

test('a student who goes straight to Design meets no line that needs a skipped phase, but for the recorded ones listed', async () => {
  const { SKIPPING_PATHS, SKIPPING_BREAKS, ledgerFor } = await ledgerModule;
  const { walkProblems } = await studentLedger;
  const found = new Set();
  // Nothing is carried: this student holds nothing of phase 1.
  for (const id of Object.keys(SKIPPING_PATHS)) for (const problem of walkProblems(await ledgerFor(id), {})) found.add(problem.moment);
  assert.deepEqual([...found].sort(), Object.keys(SKIPPING_BREAKS).sort());
});

test('the paths together walk every line of the script', async () => {
  const { PATHS, SKIPPING_PATHS, ledgerFor } = await ledgerModule;
  const { scriptLines, script } = await phases;
  const walked = new Set();
  for (const id of Object.keys({ ...PATHS, ...SKIPPING_PATHS })) for (const moment of (await ledgerFor(id)).moments) walked.add(moment.lineId);
  const { UNREACHABLE } = await ledgerModule;
  // Phase 1's line is walked with phase 1, by dead-air-board-ledger.mjs.
  const phaseOne = new Set(Object.values(script.phase1.compared).map(line => line.id));
  const unwalked = scriptLines().map(line => line.id).filter(id => !walked.has(id) && !phaseOne.has(id));
  assert.deepEqual(unwalked, Object.keys(UNREACHABLE));
});

test('a line that gives away a finding before its moment is caught by the walk', async () => {
  const { ledgerFor, carried } = await ledgerModule;
  const { walkProblems } = await studentLedger;
  const ledger = await ledgerFor('spare-only');
  const early = { id: 'planted', lineId: 'planted', where: 'test', text: () => ['The watchdog lost power with the primary.'] };
  const planted = { ...ledger, moments: [ledger.moments[0], early, ...ledger.moments.slice(1)] };
  assert.deepEqual(walkProblems(planted, {}, carried()).map(problem => problem.rule), ['gives away watchdog-dies-with-primary']);
});

// ---------------------------------------------------------------- Pointing at what fails, and the board's edits

test('pointing adds what the drill can break, takes it out again, and turns the reserve computer into an assumption with Mara\'s reason', async () => {
  const { pointedAt } = await phases;
  const start = { conditions: ['calm'], failures: [], measure: null, limitTicks: null, assumptions: [] };
  const railA = pointedAt(start, 'RailA');
  assert.deepEqual(railA.criterion.failures, ['rail-a']);
  assert.deepEqual(railA.lines, []);
  assert.deepEqual(pointedAt(railA.criterion, 'RailA').criterion.failures, []);
  assert.deepEqual(pointedAt(start, 'monitor').criterion.failures, ['watchdog-stop']);
  const reserve = pointedAt(start, 'Reserve');
  assert.deepEqual(reserve.criterion.failures, []);
  assert.deepEqual(reserve.criterion.assumptions, ['reserve-power']);
  assert.deepEqual(reserve.lines.map(line => line.speaker), ['Mara']);
  assert.deepEqual(pointedAt(reserve.criterion, 'Reserve').lines, []);
  const fans = pointedAt(start, 'fans');
  assert.equal(fans.criterion, start);
  assert.match(fans.lines[0].text, /^The fan drive could fail too, but this drill can only/);
});

// What the Studio's three views let a student select, as its select events name them (read from the board at 1360 by
// 860 with every view open, the warm spare and both deciding).
const SELECTABLE = [
  ...['Reserve', 'RailA', 'RailB'].map(id => ({ kind: 'node', id: `host:${id}` })),
  ...['sensor', 'cabin', 'fans', 'monitor', 'primary', 'spare'].map(id => ({ kind: 'node', id: `instance:${id}` })),
  ...['sensor', 'cabin', 'fans', 'monitor', 'primary', 'spare'].map(id => ({ kind: 'allocation', id: `instance:${id}:host` })),
  ...['reserveA', 'reserveB', 'railLink'].map(id => ({ kind: 'network-link', id })),
  ...['sample', 'level', 'primaryReading', 'spareReading', 'primaryCommand', 'spareCommand', 'airflow'].map(id => ({ kind: 'connection', id })),
  { kind: 'connector-instance', id: 'watch' }, { kind: 'connector-attachment', id: 'watch:0' }, { kind: 'connector-attachment', id: 'watch:1' },
];

test('every part a student can select in any view has a said name, and no raw id reaches a line', async () => {
  const { pointedAt } = await phases;
  const { selectionKey } = await import('../../js/voidbound/exercises/dead-air-board-parts.mjs');
  const start = { conditions: ['calm'], failures: [], measure: null, limitTicks: null, assumptions: [] };
  for (const target of SELECTABLE) {
    const { lines } = pointedAt(start, selectionKey(target));
    for (const line of lines) {
      assert.doesNotMatch(line.text, /\b[a-z]+[A-Z]\w*|\b(Rail[AB]|Reserve)\b|:|that part/, JSON.stringify(target));
    }
  }
  assert.match(pointedAt(start, selectionKey({ kind: 'network-link', id: 'railLink' })).lines[0].text, /^The data cable between the rail computers could fail too/);
  // An allocation line points at its part: the primary's adds the primary's program.
  assert.deepEqual(pointedAt(start, selectionKey({ kind: 'allocation', id: 'instance:primary:host' })).criterion.failures, ['program-stop']);
});

test('a criterion with the watchdog\'s program runs it in every condition, and it costs nothing calm or just after a jump', async () => {
  const { judgeOnShip } = await phases;
  const judged = judgeOnShip(afterJump({ failures: ['watchdog-stop', 'rail-a'] }), await ship('A', 'B', 'B', 5));
  assert.deepEqual(judged.drills.map(drill => drill.key), ['calm/watchdog-stop', 'calm/rail-a', 'after-jump/watchdog-stop', 'after-jump/rail-a']);
  assert.deepEqual(judged.drills.filter(drill => drill.failure === 'watchdog-stop').map(drill => drill.ticks), [2, 2]);
});

test('the board\'s edits move a part to a computer (the warm spare by its tactic), set the timeout and switch the readiness as one design', async () => {
  const { movePart, withTimeout, withReadiness } = await import('../../js/voidbound/exercises/dead-air-board-play.mjs');
  const { recogniseDesign } = await phases;
  const { asFound } = await design;
  const moved = movePart(movePart(asFound(), 'spare', 'RailB'), 'monitor', 'RailB');
  assert.deepEqual(recogniseDesign(moved).choices, { primary: 'RailA', spare: 'RailB', watchdog: 'RailB', readiness: 'passive', timeoutTicks: 4 });
  assert.equal(recogniseDesign(withTimeout(moved, 6)).choices.timeoutTicks, 6);
  const both = withReadiness(withTimeout(moved, 6), 'active');
  assert.deepEqual(recogniseDesign(both).choices, { primary: 'RailA', spare: 'RailB', watchdog: 'RailB', readiness: 'active', timeoutTicks: 6 });
  assert.equal(recogniseDesign(withReadiness(both, 'passive')).choices.readiness, 'passive');
});

test('the captain’s answer and Mara’s idea take the both-deciding run that met the criterion, and for him the one that met his wish', async () => {
  const { linesAfter, ideaRun } = await phases;
  // Both deciding with the watchdog on the primary's rail passes the criterion at 6 ticks; with it on the spare's, 2.
  const moves = [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed',
    run(ship('A', 'B', 'A', 4, 'active')), run(ship('A', 'B', 'B', 5)), run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'A', 4, 'active'))];
  const ran = await history(...moves);
  assert.equal(ideaRun(ran).judged.worst.ticks, 2, 'Mara’s chip keeps the quickest both-deciding run that passed');
  const answer = linesAfter(await history(...moves, { recommend: 'active' }))[0].lines.find(line => line.id === 'rec-active-captain');
  assert.match(answer.text, /^2 ticks is what I wanted/);
  assert.doesNotMatch(answer.text, /^6 ticks/);
});

test('the debrief shows a picture only where it matches Kite’s words: redundancy at passive and active, none at independence, views and measured, the student’s table at the scenario', async () => {
  const { debriefPicture, CRITERION_PICTURE } = await import('../../js/voidbound/exercises/dead-air-board-play.mjs');
  const { debrief } = await phases;
  assert.equal(debriefPicture('passive-active'), 'redundancy');
  assert.equal(debriefPicture('active-passive'), 'redundancy');
  for (const concept of ['independence', 'views', 'measured']) assert.equal(debriefPicture(concept), null, concept);
  assert.equal(debriefPicture('scenario'), CRITERION_PICTURE);
  // The redundancy picture appears at no stop other than the passive and active one, whichever design was recommended.
  const moves = [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed', run(ship('A', 'B', 'B', 5, 'active'))];
  for (const choice of ['passive', 'active']) for (const segment of debrief(await history(...moves, { recommend: choice })).segments) {
    if (debriefPicture(segment.concepts[0]) === 'redundancy') assert.match(segment.concepts[0], /^(passive|active)-/);
  }
});

// ---------------------------------------------------------------- The ship as it was fails elsewhere (wording of 23 December, section 3)

test('without rail A, a criterion with a drill over its limit says the ship as it was fails elsewhere, with that drill’s wait, never “passes”', async () => {
  const { selfCheck, FAILURES } = await phases;
  const check = selfCheck(criterion({ failures: ['program-stop', 'rail-b'], limitTicks: 5 }));
  assert.equal(check.verdict, 'fails-elsewhere');
  assert.equal(check.ready, false);
  assert.deepEqual(check.lines.map(line => line.id), ['sc-fails-elsewhere', 'sc-fails-elsewhere-2']);
  // The program stop waits up to 10 ticks on the ship as it was, rail B 2: the longest over the limit is named.
  assert.match(check.lines[0].text, /one of your drills went 10 ticks, over your limit of 5\.$/);
  // Over every set of faults without rail A and every limit, a reply never says "passes" beside a needle over the limit.
  const ids = Object.keys(FAILURES).filter(id => id !== 'rail-a');
  const subsets = ids.reduce((all, id) => [...all, ...all.map(set => [...set, id])], [[]]).filter(set => set.length);
  for (const failures of subsets) for (let limitTicks = 1; limitTicks <= 30; limitTicks++) {
    const tried = selfCheck(criterion({ failures, limitTicks }));
    const over = tried.judged.drills.some(drill => !drill.within);
    const words = tried.lines.map(line => line.text).join(' ');
    if (over) assert.doesNotMatch(words, /\bpasses\b/, `${failures.join(', ')} at ${limitTicks}`);
  }
});

test('a limit under the coast says how long the air kept moving, as a length of time', async () => {
  const { selfCheck } = await phases;
  const check = selfCheck(criterion({ limitTicks: 8 }));
  assert.equal(check.verdict, 'too-strict');
  assert.equal(check.lines[0].text, 'The ship as it was fails, good. But your limit is 8 ticks, and the air kept moving for 16 ticks.');
});

// ---------------------------------------------------------------- Robust drills (design section 40)

test('a timeout too long is the program stopping just after a jump, named with its longest wait, and a stall that never fools it', async () => {
  const { phaseThree, linesAfter } = await phases;
  const h = await history(...HOW_READY.slice(0, 2), run(ship('A', 'B', 'B', 7)));
  const last = phaseThree(h).last;
  assert.equal(last.kind, 'too-long');
  assert.deepEqual(last.record.judged.drills.filter(drill => !drill.within).map(drill => [drill.key, drill.ticks, drill.wrongSuspicions]), [['after-jump/program-stop', 18, 0]]);
  const lines = linesAfter(h).flatMap(block => block.lines);
  assert.deepEqual(lines.map(line => line.text), [
    'A longer timeout rides out the late heartbeats: no false alarm.',
    'But the watchdog counts from the last heartbeat it hears, and after a jump those arrive late.',
    'With the program stopped, the fans went up to 18 ticks.',
  ]);
});

test('when another scenario than the stopped program breaks with a timeout too long, the lesson names where it struck', async () => {
  const { linesAfter } = await phases;
  const h = await history(...HOW_READY.slice(0, 2), run(ship('A', 'B', 'B', 7)));
  // A record no design of today's space gives: the stopped program within the limit, rail A just after a jump over it.
  const { record } = h.events.at(-1);
  record.judged.drills = record.judged.drills.map(drill => (drill.key === 'after-jump/program-stop' ? { ...drill, ticks: 14, within: true }
    : drill.key === 'after-jump/rail-a' ? { ...drill, ticks: 18, within: false, wrongSuspicions: 0 } : drill));
  record.judged.worst = { key: 'after-jump/rail-a', ticks: 18 };
  const lines = linesAfter(h).flatMap(block => block.lines);
  assert.deepEqual(lines.map(line => line.id), ['f2-too-long-1', 'f2-too-long-2', 'f2-too-long-where']);
  assert.equal(lines.at(-1).text, 'Just after a jump, with rail A down, the fans went up to 18 ticks.');
});

test('each cell carries the moment of its longest wait, and the record names the scenarios, their moments and a warm spare’s missing margin', async () => {
  const { debrief } = await phases;
  const h = await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed',
    run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'B', 5)), { recommend: 'passive' });
  const final = h.events.findLast(event => event.kind === 'run').record;
  for (const drill of final.judged.drills) assert.ok(drill.moment && Number.isFinite(drill.moment.faultAt), drill.key);
  assert.equal(final.judged.worst.ticks, 16);
  const record = debrief(h).record.lines.map(line => line.text);
  assert.ok(record.includes('Evidence: across 6 scenarios and the timings tested, the longest wait was 16 ticks.'), record.join('\n'));
  assert.ok(record.some(text => text.includes('Every program on a computer loses power with it.')), record.join('\n'));
  assert.ok(record.includes('Risk: no margin. The longest wait, 16 ticks, equals the limit.'), record.join('\n'));
  // Both deciding keeps a margin, so its record names no such risk.
  const active = debrief(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed',
    run(ship('A', 'B', 'B', 5, 'active')), { recommend: 'active' })).record.lines.map(line => line.text);
  assert.ok(!active.some(text => text.startsWith('Risk: no margin')), active.join('\n'));
});
