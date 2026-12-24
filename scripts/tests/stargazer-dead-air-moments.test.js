// Dead Air's robust drills (design section 40): a scenario (a condition with a fault) tries its fault at many moments
// and is judged by the longest wait. The moments are chosen and guarded against a fine grid by
// scripts/derive-dead-air-moments.mjs, which takes minutes; these tests are the fast half: the game's longest waits
// for the designs the exercise turns on, the moment a scenario reports and what its replay shows, and the game's
// values for every design against the table that script wrote into docs/stargazer-dead-air-design-space.md.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '../..');
const designModule = import(path.join(root, 'js/voidbound/exercises/dead-air-board-design.mjs'));
const measureModule = import(path.join(root, 'js/voidbound/exercises/dead-air-board-measure.mjs'));

const KEYS = ['calm/rail-a', 'calm/rail-b', 'calm/program-stop', 'calm/watchdog-stop',
  'after-jump/rail-a', 'after-jump/rail-b', 'after-jump/program-stop', 'after-jump/watchdog-stop'];
const split = (timeoutTicks, readiness = 'passive') => ({ primary: 'RailA', spare: 'RailB', detector: 'RailB', readiness, timeoutTicks });

/** Each scenario's longest wait for `choices`, as the cells of the table read: the wait, then W for a wrong suspicion at any moment. */
async function scenarios(choices) {
  const [{ boardDesign }, { measureScenario }] = await Promise.all([designModule, measureModule]);
  const design = boardDesign(choices);
  return Object.fromEntries(KEYS.map(key => {
    const measured = measureScenario(design, key);
    return [key, `${measured.longestSilenceTicks}${measured.wrongSuspicions ? ' W' : ''}`];
  }));
}
const longest = cells => Math.max(...Object.values(cells).map(cell => parseInt(cell, 10)));

test('the fans coast sixteen ticks', async () => {
  const { COAST_TICKS } = await measureModule;
  assert.equal(COAST_TICKS, 16);
});

test('the ship as it was and each half fix wait over the coast; spare and watchdog on the other rail hold the calm scenarios', async () => {
  const { asFound, boardDesign } = await designModule;
  const { measureScenario } = await measureModule;
  assert.equal(measureScenario(asFound(), 'calm/rail-a').longestSilenceTicks, 26);
  // The spare moved alone, then the watchdog alone, on a calm ship as the crew's scenarios run them.
  const calm = cells => Math.max(...KEYS.filter(key => key.startsWith('calm/')).map(key => parseInt(cells[key], 10)));
  assert.equal(calm(await scenarios({ primary: 'RailA', spare: 'RailB', detector: 'RailA', timeoutTicks: 4 })), 26);
  assert.equal(calm(await scenarios({ primary: 'RailA', spare: 'RailA', detector: 'RailB', timeoutTicks: 4 })), 28);
  assert.equal(calm(await scenarios(split(4))), 10);
  for (const timeoutTicks of [2, 3, 4, 5, 6, 7, 8]) assert.ok(calm(await scenarios(split(timeoutTicks))) <= 16, `timeout ${timeoutTicks}`);
  assert.equal(measureScenario(boardDesign(split(4)), 'calm/rail-a').moments, 1);
});

test('just after a jump the timeout decides: too short wakes the spare for nothing, too long notices the stopped program late', async () => {
  for (const timeoutTicks of [2, 3, 4]) {
    const cells = await scenarios(split(timeoutTicks));
    assert.equal(cells['after-jump/rail-b'], '30 W', `timeout ${timeoutTicks}`);
    assert.equal(longest(cells), 30);
  }
  for (const timeoutTicks of [5, 6]) {
    const cells = await scenarios(split(timeoutTicks));
    assert.deepEqual([cells['calm/rail-a'], cells['after-jump/program-stop'], longest(cells)], ['12', '16', 16], `timeout ${timeoutTicks}`);
    assert.ok(Object.values(cells).every(cell => !cell.includes('W')), `timeout ${timeoutTicks} has no wrong suspicion`);
  }
  for (const timeoutTicks of [7, 8]) {
    const cells = await scenarios(split(timeoutTicks));
    assert.deepEqual([cells['calm/rail-a'], cells['after-jump/program-stop'], longest(cells)], ['14', '18', 18], `timeout ${timeoutTicks}`);
  }
});

test('both deciding waits two ticks at every moment, four at a timeout of four or less', async () => {
  for (const timeoutTicks of [2, 3, 4]) assert.equal(longest(await scenarios(split(timeoutTicks, 'active'))), 4, `timeout ${timeoutTicks}`);
  for (const timeoutTicks of [5, 6, 7, 8]) assert.equal(longest(await scenarios(split(timeoutTicks, 'active'))), 2, `timeout ${timeoutTicks}`);
});

test('a scenario reports the moment of its longest wait, and its replay shows that wait with the fault in the tick it struck', async () => {
  const [{ boardDesign }, { CRITERION_DRILLS, measureDrill, measureScenario, tickAt }] = await Promise.all([designModule, measureModule]);
  const { boardRuns } = await import(path.join(root, 'js/voidbound/exercises/dead-air-board-runs.mjs'));
  const design = boardDesign(split(6));
  const scenario = measureScenario(design, 'after-jump/program-stop');
  assert.equal(scenario.longestSilenceTicks, 16);
  // At phase 1's moment, the stall and the program's stop at tick 10, the same scenario waits less.
  assert.ok(measureDrill(design, 'after-jump-program-stop').longestSilenceTicks < 16);
  assert.equal(measureDrill(design, 'after-jump-program-stop', scenario.moment).longestSilenceTicks, 16);
  const facts = await boardRuns.runInPage(design, CRITERION_DRILLS['after-jump/program-stop'], scenario.moment);
  assert.equal(facts.longestSilenceTicks, 16);
  assert.deepEqual(facts.faults.map(fault => [fault.kind, fault.fromTick]),
    [['stall', tickAt(scenario.moment.stallAt)], ['stop', tickAt(scenario.moment.faultAt)]].sort((left, right) => left[1] - right[1]));
  for (const fault of facts.faults) assert.ok(Number.isInteger(fault.fromTick) && Number.isInteger(fault.toTick), JSON.stringify(fault));
});

test('a run whose controllers never serve again counts the wait to its end, and the strip draws no command after the last', async () => {
  const [{ boardDesign }, { measureDrill }] = await Promise.all([designModule, measureModule]);
  const { boardRuns } = await import(path.join(root, 'js/voidbound/exercises/dead-air-board-runs.mjs'));
  // Both deciding on rail A, the watchdog on rail B at a timeout of 2: struck at tick 10.1, rail A comes back and the
  // watchdog keeps restarting both controllers before either serves; struck at tick 10, they serve again.
  const design = boardDesign({ primary: 'RailA', spare: 'RailA', detector: 'RailB', readiness: 'active', timeoutTicks: 2 });
  assert.equal(measureDrill(design, 'rail-a').longestSilenceTicks, 24);
  assert.equal(measureDrill(design, 'rail-a', { faultAt: 10.1 }).longestSilenceTicks, 51);
  const facts = await boardRuns.runInPage(design, 'rail-a', { faultAt: 10.1 });
  assert.deepEqual([facts.longestSilenceTicks, facts.lastCommandTick, facts.resumeTick, facts.airStopsAt], [51, 9, null, 26]);
  assert.deepEqual(facts.cells.filter(cell => cell.commanded).map(cell => cell.tick), [1, 3, 5, 7, 9]);
  // After a gap during the stall, the commands until the rail fails are drawn too.
  const late = await boardRuns.runInPage(design, 'after-jump-rail-a', { stallAt: 10, faultAt: 15.3 });
  assert.deepEqual([late.longestSilenceTicks, late.cells.filter(cell => cell.commanded).map(cell => cell.tick)], [45, [1, 3, 5, 7, 9, 15]]);
});

// ---------------------------------------------------------------- The table the derivation wrote

const HOSTS = { A: 'RailA', B: 'RailB', reserve: 'Reserve' };
/** The every-moment table of the design space document: each design's choices, watts and scenarios' cells. */
function storedTable() {
  const doc = fs.readFileSync(path.join(root, 'docs/stargazer-dead-air-design-space.md'), 'utf8');
  const section = doc.split('<!-- every-moment table: begin')[1].split('<!-- every-moment table: end -->')[0];
  return section.split('\n').filter(line => /^\| (A|B|reserve) \|/.test(line)).map(line => {
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim());
    const [primary, spare, detector, readiness, timeout, watts] = cells;
    return {
      choices: { primary: HOSTS[primary], spare: HOSTS[spare], detector: HOSTS[detector], readiness: readiness === 'both decide' ? 'active' : 'passive', timeoutTicks: Number(timeout) },
      powerW: Number(watts),
      cells: Object.fromEntries(KEYS.map((key, i) => [key, cells[6 + i]])),
    };
  });
}

test('for every design, the game’s longest wait, wrong suspicion and missed takeover in each scenario are the stored ones', { timeout: 600000 }, async () => {
  const [{ boardDesign }, { designChoices, measureScenario, steadyPowerW }] = await Promise.all([designModule, measureModule]);
  const stored = storedTable();
  assert.equal(stored.length, designChoices().length, 'every design has a row');
  const problems = [];
  for (const row of stored) {
    const design = boardDesign(row.choices);
    if (steadyPowerW(design) !== row.powerW) problems.push(`${JSON.stringify(row.choices)}: ${steadyPowerW(design)} W, stored ${row.powerW}`);
    for (const key of KEYS) {
      const measured = measureScenario(design, key);
      const cell = [measured.longestSilenceTicks, measured.wrongSuspicions > 0 && 'W', measured.missedTakeovers > 0 && 'M'].filter(Boolean).join(' ');
      if (cell !== row.cells[key]) problems.push(`${JSON.stringify(row.choices)} ${key}: the game ${cell}, stored ${row.cells[key]}`);
    }
  }
  assert.deepEqual(problems.slice(0, 20), []);
});
