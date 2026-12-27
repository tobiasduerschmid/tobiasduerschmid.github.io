// Exercise 2 on one board: one replay read for everything the board shows (new-instrument-board-judge.mjs). Its kind
// of result is the engine's; its numbers are the replay's; Kite's clock and estimate follow the cost table that the
// script review settled (tmp/stargazer-exercise-2/script-review.md, A1 and A2).
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = () => Promise.all([
  import('../../js/voidbound/exercises/new-instrument-board-judge.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-design.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-measure.mjs'),
]).then(([judge, design, measure]) => ({ ...judge, ...design, ...measure }));

test('the kind of result is the engine’s, over the families and the faults a student can build', async () => {
  const { judge, boardDesign, kindOfResult } = await load();
  const heats = ['copy', 'copy-nodrop', 'copy-nocal', 'general', 'general-nodrop', 'general-nocal'];
  const designs = [];
  for (const heat of heats) for (const window of [0, 400, 600, 2000]) designs.push({ optical: heat.startsWith('copy') ? 'legacy' : 'general', heat, window });
  for (const laser of ['copy', 'copy-nocal', 'general', 'general-nocal', 'general-nodrop']) for (const laserProcessor of [1, 2]) {
    designs.push({ optical: 'general', heat: 'general', laser, window: 600, laserWindow: 0, laserProcessor });
  }
  designs.push({ optical: 'general', heat: 'general', join: 'store' }, { optical: 'general', heat: 'general', laser: 'general', join: 'match-after-count', laserProcessor: 2 },
    { optical: 'legacy', opticalFilters: ['calibrateA', 'dropA', 'measureA'], heat: 'copy', window: 600 });
  for (const choices of designs) {
    const design = boardDesign(choices);
    const sources = ['camera', 'heat', ...(choices.laser ? ['laser'] : [])];
    assert.equal(judge(design, { sources, minutes: 50 }).kind, kindOfResult(design, { minutes: 50 }).kind, JSON.stringify(choices));
  }
});

test('copies may make dawn: heat by two copies and the laser by two take 53 of Kite’s minutes; three and three take 75 (review A1)', async () => {
  const { boardDesign, minutesFor, minutesForNewCamera, judge } = await load();
  const fixed = boardDesign({ optical: 'legacy' });
  const cost = (heat, laser) => {
    const a = boardDesign(heat), b = boardDesign({ ...heat, ...laser });
    return [minutesFor(fixed, a).minutes, minutesFor(a, b).minutes, minutesForNewCamera(b).minutes];
  };
  assert.deepEqual(cost({ heat: 'copy-nodrop', window: 600 }, { laser: 'copy-nocal', laserWindow: 0 }), [30, 23, 31]);
  assert.deepEqual(cost({ heat: 'copy', window: 600 }, { laser: 'copy', laserWindow: 0 }), [41, 34, 31]);
  assert.deepEqual(cost({ optical: 'general', heat: 'general', window: 600 }, { laser: 'general', laserWindow: 0, laserProcessor: 2 }), [48, 16, 11]);
  const twoAndTwo = boardDesign({ heat: 'copy-nodrop', laser: 'copy-nocal', window: 600, laserWindow: 0 });
  assert.equal(judge(twoAndTwo, { sources: ['camera', 'heat', 'laser'], minutes: 53 }).kind, 'holds');
});

test('without Calibrate on heat the plates seem to warm from burst to burst; the reading names each line’s level (review A2)', async () => {
  const { judge, boardDesign } = await load();
  const drifting = judge(boardDesign({ optical: 'general', heat: 'general-nocal', window: 600 }), { sources: ['camera', 'heat'] });
  assert.deepEqual([drifting.kind, drifting.variant], ['tonight-wrong', 'heat']);
  const levels = drifting.values.heatLevels.split(/, | and /).map(Number);
  assert.ok(levels.every((level, i) => i === 0 || level > levels[i - 1]), drifting.values.heatLevels);
  assert.equal(drifting.goals.heat, false);
  const calibrated = judge(boardDesign({ optical: 'general', heat: 'general', window: 600 }), { sources: ['camera', 'heat'] });
  assert.equal(calibrated.values.heatChange, 'no change');
  assert.equal(calibrated.goals.heat, true);
});

test('every number on the deck comes from the replay: the report, the pipes, the bars against the time between items, the table', async () => {
  const { judge, boardDesign } = await load();
  const judged = judge(boardDesign({ optical: 'general', heat: 'general', laser: 'general', window: 600, laserWindow: 0, laserProcessor: 2 }), { sources: ['camera', 'heat', 'laser'] });
  assert.equal(judged.deck.report.night.length, 37);
  assert.ok(judged.deck.report.night.every(line => line.prime && line.count === line.expected));
  assert.ok(judged.deck.report.tail.every(line => line.heatLevel !== null && line.laserMm > 2 && line.laserMm < 4));
  const laserBars = judged.deck.bars.find(bar => bar.processor === 2).filters;
  assert.ok(laserBars.length && laserBars.every(bar => bar.betweenMs === 10 && bar.msPerItem < 10));
  assert.ok(judged.deck.table.share.holds && judged.deck.table.onTime.holds && judged.deck.table.primes.holds);
  assert.equal(judged.values.ms_optical, 12);
  assert.equal(judged.values.ms_laser, 7.75);
});

test('Kite’s estimate for one more instrument copies the way heat was added: copies, Unpack and wiring, or a pipe into the store', async () => {
  const { clockFor, boardDesign } = await load();
  const fixed = boardDesign({ optical: 'legacy' });
  const estimate = choices => clockFor(boardDesign(choices), { built: fixed }).nextEstimate;
  assert.equal(estimate({ heat: 'copy', window: 600 }), 34);
  assert.equal(estimate({ heat: 'copy-nodrop', window: 600 }), 23);
  assert.equal(estimate({ optical: 'general', heat: 'general', window: 600 }), 14);
  assert.equal(estimate({ optical: 'general', heat: 'general', join: 'store' }), 13);
});

test('once the laser is on the stage, “one more instrument” has no estimate: the laser was that instrument (play-through 4, item 13: 34, then 4, then 14)', async () => {
  const { clockFor, boardDesign } = await load();
  const heat = boardDesign({ optical: 'legacy', heat: 'copy', join: 'match', window: 1000 });
  assert.equal(clockFor(heat, { built: heat, spent: 41 }).nextEstimate, 34, 'built heat, the laser still to come');
  for (const laser of ['copy', 'general']) {
    const withLaser = boardDesign({ optical: 'legacy', heat: 'copy', join: 'match', window: 1000, laser, laserWindow: 0 });
    assert.equal(clockFor(withLaser, { built: heat, spent: 41 }).nextEstimate, undefined, `laser by ${laser}`);
  }
});

test('the Changing-it reading says what each figure is, and holds or not by the same total before and after heat is built', async () => {
  const { changingReading } = await load();
  // Before heat is built: heat's minutes and the estimate for the laser.
  assert.deepEqual(changingReading({ spentMinutes: 0, designMinutes: 41, nextEstimate: 34 }), { text: '41 for this design + about 34 for one more instrument', holds: false });
  // Heat built, nothing changed: the same 75, so the same answer (it read "41 spent + 0 for this design, holds").
  assert.deepEqual(changingReading({ spentMinutes: 41, designMinutes: 0, nextEstimate: 34 }), { text: '41 spent + about 34 for one more instrument', holds: false });
  assert.deepEqual(changingReading({ spentMinutes: 27, designMinutes: 0, nextEstimate: 14 }), { text: '27 spent + about 14 for one more instrument', holds: true });
  // The laser on the stage: its own minutes, for real; then built.
  assert.deepEqual(changingReading({ spentMinutes: 41, designMinutes: 34 }), { text: '41 spent + 34 for this design', holds: false });
  assert.deepEqual(changingReading({ spentMinutes: 27, designMinutes: 43 }), { text: '27 spent + 43 for this design', holds: true }, 'exactly seventy holds');
  assert.deepEqual(changingReading({ spentMinutes: 75, designMinutes: 0 }), { text: '75 spent', holds: false });
  assert.deepEqual(changingReading({ spentMinutes: 0, designMinutes: 0 }), { text: 'no estimate yet', holds: null });
});

test('the store replayed twice without emptying it doubles every count', async () => {
  const { storeTwice, boardDesign, PRIMES } = await load().then(async m => ({ ...m, ...(await import('../../js/voidbound/exercises/new-instrument-board-recordings.mjs')) }));
  const twice = storeTwice(boardDesign({ optical: 'general', heat: 'general', join: 'store' }));
  assert.deepEqual(twice.first, PRIMES);
  assert.deepEqual(twice.second, PRIMES.map(p => 2 * p));
});
