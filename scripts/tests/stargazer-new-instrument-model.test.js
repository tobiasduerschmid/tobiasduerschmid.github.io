// Exercise 2 on one board: the replay of the pipeline over last night's recording and tonight's tail
// (tmp/stargazer-exercise-2/design.md, section 6). One test per behaviour the design rests on.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = () => Promise.all([
  import('../../js/voidbound/exercises/new-instrument-board-recordings.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-design.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-replay.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-measure.mjs'),
]).then(([recordings, design, replay, measure]) => ({ ...recordings, ...design, ...replay, ...measure }));

const counts = report => report.map(line => line.count);
const pipeInto = (result, nodeId) => Object.values(result.pipes).find(pipe => pipe.to === nodeId);
const pipeOutOf = (result, nodeId) => Object.values(result.pipes).find(pipe => pipe.from === nodeId);
const general = { optical: 'general', heat: 'general', laser: 'general' };

test('the recordings: last night is the whole count from the telescope, tonight the probe\'s last four bursts with heat and laser', async () => {
  const { lastNight, tonight, PRIMES } = await load();
  const night = lastNight(), tail = tonight();
  assert.deepEqual(night.star.bursts.map(b => b.count), PRIMES);
  assert.equal(night.star.dims.length, 2584);
  assert.deepEqual([night.sources.heat.length, night.sources.laser.length], [0, 0]);
  assert.deepEqual(tail.star.bursts.map(b => b.count), [139, 149, 151, 157]);
  assert.equal(tail.star.dims.length, 596);
  assert.ok(tail.sources.heat.length > 0 && tail.sources.laser.length > 0);
});

test('as found, last night\'s report has a 12 and a 19, and the pipes show where the damage mark is lost', async () => {
  const { asFound, lastNight, replay, PRIMES } = await load();
  const design = asFound();
  const result = replay(design, lastNight());
  const wrong = counts(result.report).map((count, i) => [PRIMES[i], count]).filter(([truth, count]) => truth !== count);
  assert.deepEqual(wrong, [[11, 12], [17, 19]]);
  const calibrate = design.nodes.find(node => node.filter === 'calibrateA').id;
  const into = pipeInto(result, calibrate), out = pipeOutOf(result, calibrate);
  assert.deepEqual([into.marked, into.dark], [3, 3]);
  assert.deepEqual([out.marked, out.dark], [0, 3]);
});

test('Drop damaged moved before Calibrate: last night\'s report lists the primes in order', async () => {
  const { boardDesign, lastNight, replay, PRIMES } = await load();
  assert.deepEqual(counts(replay(boardDesign({ optical: 'legacy' }), lastNight()).report), PRIMES);
  assert.deepEqual(counts(replay(boardDesign({ optical: 'general' }), lastNight()).report), PRIMES);
});

test('in the general chain too, Drop damaged after Calibrate has nothing to drop: Calibrate writes a fresh reading', async () => {
  const { boardDesign, lastNight, replay, PRIMES } = await load();
  const design = boardDesign({ optical: 'general', opticalFilters: ['unpackA', 'calibrate', 'drop', 'measure'] });
  const result = replay(design, lastNight());
  assert.deepEqual(counts(result.report).filter((count, i) => count !== PRIMES[i]), [12, 19]);
  const drop = design.nodes.find(node => node.filter === 'drop').id;
  assert.deepEqual([pipeInto(result, drop).marked, pipeInto(result, drop).dark], [0, 3]);
});

test('Calibrate after Measure: the first third of last night is right and the last third is not', async () => {
  const { boardDesign, lastNight, replay } = await load();
  const night = lastNight();
  const report = replay(boardDesign({ optical: 'general', opticalFilters: ['unpackA', 'drop', 'measure', 'calibrate'] }), night).report;
  const third = i => night.star.bursts.filter(b => Math.floor(3 * b.end / night.star.endMs) === i);
  const reported = burst => report.find(line => line.start <= burst.end && line.end >= burst.start && line.count === burst.count);
  assert.ok(third(0).every(reported));
  assert.ok(!third(2).some(reported));
});

test('a pipe between ports that do not agree is refused, with the reason', async () => {
  const { boardDesign, checkPipes, lastNight } = await load();
  const verdict = checkPipes(boardDesign({ optical: 'legacy', opticalFilters: ['calibrateA', 'measureA', 'dropA'] }), lastNight());
  assert.equal(verdict.ok, false);
  assert.match(verdict.refusals[0].reason, /Drop damaged A takes a raw frame A.*carries a sample/);
});

// At 1.75 ms a pipe (section 6). The design's 5.5, 11 and 7 ms were the prototype's figures at 1.5 ms a pipe.
test('cost to run: an optical frame takes 5.75 ms through the legacy filters and 12 ms through general ones; a laser reading 7.75 of its 10 ms', async () => {
  const { boardDesign, tonight, replay } = await load();
  const branchMs = (result, branch) => result.filters.filter(f => f.branch === branch).reduce((sum, f) => sum + f.msPerItem, 0);
  const legacy = replay(boardDesign({ optical: 'legacy', heat: 'copy', laser: 'copy', join: 'match', window: 1000, laserWindow: 0 }), tonight());
  const gen = replay(boardDesign({ ...general, join: 'match', window: 1000, laserWindow: 0, laserProcessor: 2 }), tonight());
  assert.equal(branchMs(legacy, 'optical'), 5.75);
  assert.equal(branchMs(gen, 'optical'), 12);
  assert.equal(branchMs(gen, 'laser') + gen.filters.find(f => f.id === 'matchLaser').msPerItem, 7.75);
});

test('everything general on one processor is about 14 % over what it can do and falls behind; split over two it keeps up', async () => {
  const { boardDesign, tonight, replay, LIMITS } = await load();
  const one = replay(boardDesign({ ...general, join: 'match', window: 1000, laserWindow: 0 }), tonight());
  assert.ok(Math.abs(one.processors[1].busy - 1.14) < 0.01);
  assert.ok(one.processors[1].longestWaitMs > LIMITS.longestWaitMs);
  const two = replay(boardDesign({ ...general, join: 'match', window: 1000, laserWindow: 0, laserProcessor: 2 }), tonight());
  assert.ok(Math.max(two.processors[1].longestWaitMs, two.processors[2].longestWaitMs) <= LIMITS.longestWaitMs);
});

test('Match\'s wait: 300 ms, "just above the lateness", matches few dims; from 600 ms at least 94 %; longer adds little', async () => {
  const { boardDesign, tonight, replay, measureTonight } = await load();
  const heatDims = window => measureTonight(replay(boardDesign({ optical: 'general', heat: 'general', join: 'match', window }), tonight())).heatDims;
  const [w0, w300, w600, w3000] = [0, 300, 600, 3000].map(heatDims);
  assert.equal(w0, 0);
  assert.ok(w300 < 0.1 * 596);
  assert.ok(w600 >= 0.94 * 596);
  assert.ok(w3000 >= w600 && w3000 < 596);
});

test('a long wait shows in last night\'s recording, which has no heat: from 1.5 s the first line is late', async () => {
  const { boardDesign, lastNight, replay, measureLastNight } = await load();
  const late = window => measureLastNight(replay(boardDesign({ optical: 'general', heat: 'general', join: 'match', window }), lastNight())).lateLines;
  assert.equal(late(1000), 0);
  assert.equal(late(1500), 1);
});

test('the shared store matches all 596 dims, gives its lines earliest, and doubles every count when replayed without being emptied', async () => {
  const { boardDesign, tonight, lastNight, replay, measureTonight, emptyStore, PRIMES } = await load();
  const storeDesign = boardDesign({ optical: 'general', heat: 'general', join: 'store' });
  const matchDesign = boardDesign({ optical: 'general', heat: 'general', join: 'match', window: 1000 });
  const store = measureTonight(replay(storeDesign, tonight()));
  const match = measureTonight(replay(matchDesign, tonight()));
  assert.equal(store.heatDims, 596);
  assert.ok(store.lateMs.median < match.lateMs.median);
  const kept = emptyStore();
  replay(storeDesign, lastNight(), { store: kept });
  assert.deepEqual(counts(replay(storeDesign, lastNight(), { store: kept }).report), PRIMES.map(p => 2 * p));
});

test('the findings: the plates did not warm, and each plate moves about 3 mm toward the probe at a dim', async () => {
  const { boardDesign, tonight, replay, measureTonight } = await load();
  const m = measureTonight(replay(boardDesign({ ...general, join: 'match', window: 1000, laserWindow: 0, laserProcessor: 2 }), tonight()));
  assert.deepEqual(m.heatSays, { warmer: 0, cooler: 0, same: 4 });
  assert.ok(m.laserMm.every(mm => mm < -2 && mm > -4));
});

test('the laser without Drop damaged gives movements that look plausible and are wrong', async () => {
  const { boardDesign, tonight, replay, measureTonight } = await load();
  const m = measureTonight(replay(boardDesign({ ...general, laser: 'general-nodrop', join: 'match', window: 1000, laserWindow: 0, laserProcessor: 2 }), tonight()));
  assert.ok(m.laserMm.some(mm => mm > 0 || mm < -4));
});

test('Kite\'s patch passes both recordings and prints "unreadable" once the optical camera is replaced', async () => {
  const { boardDesign, tonight, lastNight, replay, PRIMES } = await load();
  const patched = camera => boardDesign({ ...general, camera, join: 'match', window: 1000, laserWindow: 0, laserProcessor: 2, kitesPatch: true });
  const night = replay(patched('A'), lastNight()).report, tail = replay(patched('A'), tonight()).report;
  assert.deepEqual(counts(night), PRIMES);
  assert.ok([...night, ...tail].every(line => line.exposure === '50 ms'));
  const replaced = replay(patched('A2'), tonight({ camera: 'A2' })).report;
  assert.deepEqual(counts(replaced), [139, 149, 151, 157]);
  assert.ok(replaced.every(line => line.exposure === 'unreadable'));
});

test('the heat camera switched on tonight drifts: without Calibrate the plates seem to warm from burst to burst, with it they stay level', async () => {
  const { boardDesign, tonight, replay, measureTonight } = await load();
  const levels = heat => measureTonight(replay(boardDesign({ optical: 'general', heat, join: 'match', window: 600 }), tonight()));
  const calibrated = levels('general'), raw = levels('general-nocal');
  assert.equal(calibrated.heatDrifts, false);
  assert.equal(raw.heatDrifts, true);
  assert.ok(raw.heatLevels.every((level, i) => i === 0 || level > raw.heatLevels[i - 1]), raw.heatLevels.join());
  // Drop on heat changes nothing visible tonight: the same level and no change at a dim.
  const noDrop = levels('general-nodrop');
  assert.deepEqual(noDrop.heatSays, calibrated.heatSays);
  assert.ok(Math.abs(noDrop.heatLevels[0] - calibrated.heatLevels[0]) < 2);
});
