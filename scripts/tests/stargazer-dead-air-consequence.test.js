// The transfer to Last Light uses the design and the timeout the crew accepted on the Dead Air board.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const exercise = import('../../js/voidbound/exercises/dead-air-entry.mjs');
const walks = import('../../js/voidbound/exercises/dead-air-board-phases-ledger.mjs');
const control = { primary: 'RailA', spare: 'RailB', detector: 'RailB', readiness: 'passive', timeoutTicks: 5 };
const saved = design => ({ board: { design: { finished: true, ...design } } });

test('the active recommendation overrides stale controls in the log, the rail B replay and the quality sheet', async () => {
  const { entry } = await exercise;
  const { history } = (await walks).play('narrow');
  const sentence = 'I accept slower charging to keep the delay to two ticks.';
  const products = saved({ history, choices: control, sentence });
  const before = structuredClone(products);
  const result = entry.board.consequence(products);
  assert.match(result.sentence, /one active controller.*rail A kept sending.*2 ticks.*6 W/);
  assert.doesNotMatch(result.readout.sentence, /spare|no controller/i);
  assert.match(result.readout.sentence, /Lost power: .*second controller/);
  assert.equal(result.entry.optionId, 'active-redundancy');
  assert.equal(result.entry.value, '2 ticks');
  assert.equal(result.measurement.airStopsAt, null);
  const { design, trace, sheetEntries } = await entry.logEntry(products);
  assert.deepEqual(sheetEntries.map(row => [row.quality, row.value]), [['Availability', '2 ticks'], ['Power use', '6 W']]);
  assert.ok(sheetEntries.every(row => row.decision === result.entry.decision && row.evidence === 'measured'));
  const { decisions: [decision], scenarios: [scenario] } = design.review;
  assert.match(decision.choice, /both controllers deciding/);
  assert.ok(decision.consequences.includes(sentence));
  assert.match(decision.alternatives, /warm spare’s 4 W/);
  assert.match(scenario.measure, /16 ticks/);
  assert.match(scenario.environment, /just after a jump/);
  assert.match(scenario.stimulus, /rail B fails/);
  assert.match(trace.join(' '), /longest wait was 2 ticks/);
  assert.deepEqual(design.instances, result.design.instances);
  assert.deepEqual(products, before);
});

test('a passive design distinguishes losing a spare from losing the primary and uses the saved timeout', async () => {
  const { entry } = await exercise;
  const primaryA = entry.board.consequence(saved({ choices: control }));
  assert.match(primaryA.sentence, /warm spare down.*primary on rail A.*2 ticks.*4 W/);
  const mirrored = { ...control, primary: 'RailB', spare: 'RailA', detector: 'RailA' };
  const primaryB = entry.board.consequence(saved({ choices: mirrored }));
  assert.match(primaryB.sentence, /primary down.*watchdog on rail A woke the warm spare.*10 ticks/);
  assert.equal(primaryB.entry.value, '10 ticks');
  assert.equal(primaryB.entry.optionId, 'passive-redundancy');
  assert.match(primaryB.readout.sentence, /spare 17–59/);
  const delayed = entry.board.consequence(saved({ choices: { ...mirrored, timeoutTicks: 6 } }));
  assert.equal(delayed.measurement.takeover.tick - primaryB.measurement.takeover.tick, 1);
  assert.match(delayed.readout.sentence, /spare 18–59/);
});

test('the board never substitutes the broken original ship for a missing or incomplete deployment', async () => {
  const { entry } = await exercise;
  for (const products of [{}, saved({}), saved({ choices: { readiness: 'active' } }), saved({ finished: false, choices: control })]) {
    assert.equal(entry.board.consequence(products), null);
  }
  for (const products of [{}, saved({})]) {
    const { design, trace } = await entry.logEntry(products);
    assert.match(design.review.decisions[0].choice, /Reference design.*Passive redundancy/);
    assert.deepEqual(entry.design.simpleValues(design), { primary: 'RailA', spare: 'RailB' });
    assert.match(trace.join(' '), /does not contain the original runs/);
  }
});
