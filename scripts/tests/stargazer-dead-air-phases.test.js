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
const criterion = (fields = {}) => ({ conditions: ['calm'], failures: FULL, measure: 'longest-silence', limitTicks: 10, ...fields });
const afterJump = fields => criterion({ conditions: ['calm', 'after-jump'], ...fields });
const ship = async (primary, spare, detector, timeoutTicks = 4, readiness = 'passive') =>
  (await design).boardDesign({ primary: `Rail${primary}`, spare: `Rail${spare}`, detector: detector === 'R' ? 'Reserve' : `Rail${detector}`, timeoutTicks, readiness });
const ticksOf = judged => Object.fromEntries(judged.drills.map(drill => [drill.key, drill.ticks]));

// ---------------------------------------------------------------- Judging a criterion on a design

test('last night\'s ship passes a stopped program and a lost rail B, and leaves the fans 24 ticks without a command when rail A fails', async () => {
  const { judgeOnShip } = await phases;
  const { asFound } = await design;
  const judged = judgeOnShip(criterion(), asFound());
  assert.deepEqual(ticksOf(judged), { 'calm/program-stop': 8, 'calm/rail-a': 24, 'calm/rail-b': 2 });
  assert.equal(judged.passes, false);
  assert.equal(judged.powerW, 4);
});

test('just after a jump, whichever rail holds the controller on duty and its watchdog takes 24 ticks when the timeout is four', async () => {
  const { judgeOnShip } = await phases;
  const onB = judgeOnShip(afterJump(), await ship('A', 'B', 'B', 4));
  assert.equal(ticksOf(onB)['after-jump/rail-b'], 24);
  assert.equal(onB.drills.find(drill => drill.key === 'after-jump/rail-b').wrongSuspicions, 1);
  // The same design mirrored: the primary on rail B, so rail A is the one that hurts.
  const onA = judgeOnShip(afterJump(), await ship('B', 'A', 'A', 4));
  assert.deepEqual([ticksOf(onA)['after-jump/rail-a'], ticksOf(onA)['after-jump/rail-b']], [24, 6]);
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

// ---------------------------------------------------------------- Trying the criterion on last night's ship

test('a criterion last night\'s ship fails is ready, and Kite says which drill caught it with its number', async () => {
  const { selfCheck } = await phases;
  const check = selfCheck(criterion());
  assert.equal(check.verdict, 'catches');
  assert.equal(check.ready, true);
  assert.match(check.lines.map(line => line.text).join(' '), /rail A down.*24 ticks/);
});

test('yesterday\'s drill alone lets last night\'s ship pass, and Kite gives the run\'s number instead of saying wrong', async () => {
  const { selfCheck } = await phases;
  const check = selfCheck(criterion({ failures: ['program-stop'], limitTicks: 30 }));
  assert.equal(check.verdict, 'misses-last-night');
  assert.equal(check.ready, false);
  const words = check.lines.map(line => line.text).join(' ');
  assert.match(words, /8 ticks/);
  assert.doesNotMatch(words, /\bwrong\b|\bincorrect\b/i);
});

test('the limit decides the rest: above 24 last night passes, above the coast it catches too late, below the coast it asks more than the air needs', async () => {
  const { selfCheck } = await phases;
  const verdict = limitTicks => selfCheck(criterion({ limitTicks })).verdict;
  assert.deepEqual([30, 24, 23, 11, 10, 9].map(verdict), ['limit-lets-it-pass', 'limit-lets-it-pass', 'too-long', 'too-long', 'catches', 'too-strict']);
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
  const { runRecord, currentCriterion } = await phases;
  const events = [];
  const h = { criterion: criterion(), events };
  for (const move of moves) {
    if (typeof move === 'string') events.push({ kind: move });
    else if (move.recommend) events.push({ kind: 'recommended', choice: move.recommend });
    else events.push({ kind: 'run', record: runRecord(currentCriterion(h), await move.model, move.purpose ?? 'criterion') });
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

test('moving only the spare meets last night\'s 24 ticks and the step stays open; moving the watchdog too opens the jump', async () => {
  const { phaseThree } = await phases;
  const spareOnly = phaseThree(await history(run(ship('A', 'B', 'A'))));
  assert.equal(spareOnly.last.kind, 'spare-only');
  assert.equal(spareOnly.step, 'either-rail');
  const fixed = phaseThree(await history(run(ship('A', 'B', 'A')), run(ship('A', 'B', 'B'))));
  assert.equal(fixed.step, 'after-jump');
  assert.equal(fixed.offers.contrast, false);
});

test('a student who moves the watchdog with the spare at once is offered the run they avoided, and it shows 24 ticks', async () => {
  const { phaseThree, contrastModel, recogniseDesign } = await phases;
  const at = phaseThree(await history(run(ship('A', 'B', 'B'))));
  assert.equal(at.offers.contrast, true);
  const contrast = contrastModel(await ship('A', 'B', 'B'));
  assert.equal(recogniseDesign(contrast).choices.watchdog, 'RailA');
  const after = phaseThree(await history(run(ship('A', 'B', 'B')), run(contrast, 'contrast')));
  assert.equal(after.offers.contrast, false);
  assert.equal(after.last.kind, 'contrast');
  assert.equal(after.last.record.judged.worst.ticks, 24);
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

test('both deciding meets every wait and breaks Mara\'s 5 W; back on the warm spare, the exercise is done', async () => {
  const { phaseThree } = await phases;
  const base = [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5))];
  const active = phaseThree(await history(...base, run(ship('A', 'B', 'B', 5, 'active'))));
  assert.equal(active.last.kind, 'active-over-power');
  assert.equal(active.last.record.powerW, 6);
  assert.equal(active.done, false);
  const done = phaseThree(await history(...base, run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'B', 6))));
  assert.equal(done.done, true);
  assert.equal(done.offers.stretch, true);
  assert.equal(phaseThree(await history(...base, 'kept-warm-spare')).done, true);
});

test('only the controllers on different rails, the watchdog on the spare\'s rail, a warm spare and a timeout of 5 or 6 meet everything', async () => {
  const { meetsEverything } = await phases;
  const { boardDesign } = await design;
  const { designChoices } = await import('../../js/voidbound/exercises/dead-air-board-measure.mjs');
  const meeting = designChoices().filter(choices => meetsEverything(afterJump(), boardDesign(choices)))
    .map(({ primary, spare, detector, readiness, timeoutTicks }) => [primary, spare, detector, readiness, timeoutTicks].join(' '));
  assert.deepEqual(meeting.sort(), ['RailA RailB RailB passive 5', 'RailA RailB RailB passive 6', 'RailB RailA RailA passive 5', 'RailB RailA RailA passive 6']);
});

test('the stretch: a warm spare cannot reach the captain\'s four ticks, and both deciding reaches it at 6 W', async () => {
  const { phaseThree } = await phases;
  const base = [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'kept-warm-spare', 'stretch-opened'];
  const warm = phaseThree(await history(...base, run(ship('A', 'B', 'B', 5), 'stretch')));
  assert.equal(warm.last.kind, 'stretch-warm');
  const quick = phaseThree(await history(...base, run(ship('A', 'B', 'B', 2), 'stretch')));
  assert.equal(quick.last.kind, 'stretch-breaks-criterion');
  const both = phaseThree(await history(...base, run(ship('A', 'B', 'B', 5, 'active'), 'stretch')));
  assert.equal(both.last.kind, 'stretch-active');
  assert.equal(both.offers.recommend, false);
  const ready = phaseThree(await history(...base, run(ship('A', 'B', 'B', 5), 'stretch'), run(ship('A', 'B', 'B', 5, 'active'), 'stretch')));
  assert.equal(ready.offers.recommend, true);
});

// ---------------------------------------------------------------- A reply fits what the run showed, in every step

// The pass that opens how-ready, then its reveal of the readiness switch, which the board records as it shows it.
const HOW_READY = [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed'];
const DONE = [...HOW_READY, run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'B', 5))];
const STRETCH = [...DONE, 'stretch-opened'];
const stretch = (...design) => run(ship(...design), 'stretch');
const replyOf = async moves => {
  const { linesAfter } = await phases;
  const blocks = linesAfter(await history(...moves));
  return { ids: blocks.flatMap(block => block.lines.map(line => line.id)), acts: blocks.map(block => block.act.kind) };
};

// Each row: the history, then the ids of every line said after its last event, then the acts that end the blocks.
const REPLIES = [
  ['how-ready, a longer timeout: the lesson for too long', [...HOW_READY, run(ship('A', 'B', 'B', 7))], ['f2-too-long-1', 'f2-too-long-2'], ['edit']],
  ['how-ready, a shorter timeout: the lesson for too short', [...HOW_READY, run(ship('A', 'B', 'B', 3))], ['f2-too-short-1', 'f2-too-short-2'], ['edit']],
  ['how-ready, everything back on one rail', [...HOW_READY, run(ship('A', 'A', 'A', 5))], ['f1-one-rail'], ['edit']],
  ['how-ready, the watchdog moved back to the primary’s rail', [...HOW_READY, run(ship('A', 'B', 'A', 5))], ['f1-spare-only-1', 'f1-spare-only-2'], ['edit']],
  ['how-ready, the spare moved back to the primary', [...HOW_READY, run(ship('A', 'A', 'B', 5))], ['f1-watchdog-only-1', 'f1-watchdog-only-2'], ['edit']],
  ['how-ready, both deciding with both controllers on one rail computer', [...HOW_READY, run(ship('A', 'A', 'B', 5, 'active'))], ['f1-other'], ['edit']],
  ['after-jump, a failing run before the condition: its lesson, not the condition', [run(ship('A', 'B', 'B')), run(ship('A', 'A', 'A'))], ['f1-one-rail'], ['edit']],
  ['after-jump, the first pass after both sides', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', 'f2-passes-between', 's3-reveal', 's3-ask'], ['next', 'readiness']],
  ['after-jump, a pass after a longer timeout only: no invitation to try a longer one', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', 's3-reveal', 's3-ask'], ['next', 'readiness']],
  ['after-jump, a pass before any longer timeout: the invitation', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', 'f2-passes-try', 's3-reveal', 's3-ask'], ['next', 'readiness']],
  ['how-ready, the first pass after both sides', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 5)), 'readiness-revealed', run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-between', 'f3-passive-untried'], ['readiness']],
  ['how-ready, a later pass: between is said once', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 5)), 'readiness-revealed', run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5)), run(ship('A', 'B', 'B', 6))],
    ['f3-passive-untried'], ['readiness']],
  ['done, the pass after both sides: between in a block of its own', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 5)), 'readiness-revealed', run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-between', 'f3-passive-back', 'f3-done'], ['next', 'finish']],
  ['how-ready, the switch not yet shown: a pass after exploring the timeout brings its reveal', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', 's3-reveal', 's3-ask'], ['next', 'readiness']],
  ['how-ready, the switch not yet shown, both sides seen: the window, then the reveal', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 5)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))],
    ['f2-passes-1', 'f2-passes-between', 's3-reveal', 's3-ask'], ['next', 'readiness']],
  ['how-ready, the reveal shown (a reload comes back to it)', [run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5)), 'readiness-revealed'],
    ['s3-reveal', 's3-ask'], ['readiness']],
  ['how-ready, Mara reacts to the first run of her idea that only breaks her watts', [...HOW_READY, run(ship('A', 'A', 'B', 5, 'active')), run(ship('A', 'B', 'B', 5, 'active'))],
    ['f3-active-1', 'f3-active-2', 'mara-own-idea'], ['edit']],
  ['stretch, both deciding within four ticks', [...STRETCH, stretch('A', 'B', 'B', 5, 'active')], ['st-active'], ['edit']],
  ['stretch, both deciding with both controllers on one rail computer', [...STRETCH, stretch('A', 'A', 'B', 5, 'active')], ['f1-other'], ['edit']],
  ['stretch, a part outside the exercise', [...STRETCH, stretch('A', 'B', 'R', 5)], ['out-reserve', 'out-reserve-fix'], ['edit']],
  ['stretch, a warm spare whose short timeout raises a false alarm', [...STRETCH, stretch('A', 'B', 'B', 2)], ['st-warm-fails'], ['edit']],
  ['stretch, a warm spare that waits too long', [...STRETCH, stretch('A', 'B', 'B', 7)], ['f2-too-long-1', 'f2-too-long-2'], ['edit']],
  ['stretch, a warm spare whose watchdog dies with the primary', [...STRETCH, stretch('A', 'B', 'A', 5)], ['f1-spare-only-1', 'f1-spare-only-2'], ['edit']],
  ['stretch, both numbers but the warm spare broke the criterion: no recommendation yet', [...STRETCH, stretch('A', 'B', 'B', 5, 'active'), stretch('A', 'B', 'B', 2)], ['st-warm-fails'], ['edit']],
  ['stretch, both numbers: the recommendation', [...STRETCH, stretch('A', 'B', 'B', 5, 'active'), stretch('A', 'B', 'B', 5)], ['st-warm', 'st-bring'], ['recommend']],
  ['stretch, both deciding passes but waits over four ticks just after a jump', [...STRETCH, stretch('A', 'B', 'A', 2, 'active')], ['st-active-over-wish'], ['edit']],
];

for (const [name, moves, ids, acts] of REPLIES) {
  test(`the reply fits the run: ${name}`, async () => {
    assert.deepEqual(await replyOf(moves), { ids, acts });
  });
}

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
  // The pass that opens how-ready: "Go on" (no hint), then the reveal with its choice (hints).
  assert.deepEqual(await acts([run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 5))]), [['next', false], ['readiness', true]]);
  // The first pass: the contrast's "Run it | No, go on" (no hint).
  assert.deepEqual(await acts([run(ship('A', 'B', 'B'))]), [['contrast', false]]);
  // Malik's news: "Show me the log" (no hint), then adding the condition (hints).
  assert.deepEqual(await acts([run(ship('A', 'B', 'B')), 'contrast-declined']), [['next', false], ['add-condition', true]]);
  assert.deepEqual(await acts([...HOW_READY, run(ship('A', 'B', 'B', 7))]), [['edit', true]]);
});

test('in the stretch, both deciding that passes but waits over four ticks is never told it meets his four ticks', async () => {
  const { ids } = await replyOf([...STRETCH, stretch('A', 'B', 'A', 2, 'active')]);
  assert.ok(!ids.includes('st-active'), ids.join(', '));
  assert.ok(!ids.includes('st-warm'), ids.join(', '));
});

const HINTS = [
  ['a longer timeout in how-ready', [...HOW_READY, run(ship('A', 'B', 'B', 7))], 'too-long'],
  ['a shorter timeout in how-ready', [...HOW_READY, run(ship('A', 'B', 'B', 3))], 'too-short'],
  ['the spare off the watchdog in how-ready', [...HOW_READY, run(ship('A', 'B', 'A', 5))], 'spare-only'],
  ['both deciding on one rail computer', [...HOW_READY, run(ship('A', 'A', 'B', 5, 'active'))], 'other'],
  ['both deciding over Mara’s watts', [...HOW_READY, run(ship('A', 'B', 'B', 5, 'active'))], 'active-over-power'],
  ['a pass in how-ready', HOW_READY, 'untried'],
  ['a pass after a failing run in how-ready', [...HOW_READY, run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5))], 'untried'],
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

test('keeping the warm spare or finishing stands for the design last run, and asks for a run when it changed', async () => {
  const { runFirst } = await phases;
  assert.equal(runFirst(await history(...HOW_READY), await ship('A', 'B', 'B', 5)), null);
  assert.equal(runFirst(await history(...DONE), await ship('A', 'B', 'B', 5)), null);
  for (const [moves, now] of [[HOW_READY, ship('A', 'B', 'B', 7)], [DONE, ship('A', 'B', 'B', 5, 'active')], [DONE, ship('A', 'A', 'B', 5)]]) {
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

test('the debrief names only the concepts the student used, with their own numbers, and leaves one sentence of the record', async () => {
  const { debrief } = await phases;
  const careful = debrief(await history(run(ship('A', 'B', 'B')), run(ship('A', 'B', 'A'), 'contrast'), 'condition-added',
    run(ship('A', 'B', 'B', 4)), run(ship('A', 'B', 'B', 7)), run(ship('A', 'B', 'B', 5)), run(ship('A', 'B', 'B', 5, 'active')), run(ship('A', 'B', 'B', 5))));
  assert.deepEqual(careful.concepts, ['single-point-of-failure', 'independence', 'independence-watchdog', 'passive-active', 'sensitivity-short', 'sensitivity-long', 'trade-off', 'scenario', 'views', 'measured']);
  const words = careful.lines.map(line => line.text).join(' ');
  assert.match(words, /10 ticks at 4 watts, against 2 ticks at 6 watts/);
  assert.equal(careful.record.blank.prompt.length > 0, true);
  assert.match(careful.record.lines.map(item => item.text).join(' '), /timeout of 5 ticks/);
  const narrow = debrief(await history(run(ship('A', 'B', 'B')), 'condition-added', run(ship('A', 'B', 'B', 2)), run(ship('A', 'B', 'B', 5)), 'kept-warm-spare'));
  assert.ok(narrow.concepts.includes('passive-argued'));
  assert.ok(narrow.concepts.includes('sensitivity-long-argued'));
  assert.ok(!narrow.concepts.includes('independence-watchdog'));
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
  const pinned = script.phase2.talks.mara.opening.filter(line => numbers.test(line.text)).map(line => line.id);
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

test('the paths together walk every line of the script', async () => {
  const { PATHS, ledgerFor } = await ledgerModule;
  const { scriptLines, script } = await phases;
  const walked = new Set();
  for (const id of Object.keys(PATHS)) for (const moment of (await ledgerFor(id)).moments) walked.add(moment.lineId);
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
  assert.match(fans.lines[0].text, /can’t break the fan drive/);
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
  assert.match(pointedAt(start, selectionKey({ kind: 'network-link', id: 'railLink' })).lines[0].text, /can’t break the data cable between the rail computers/);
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
