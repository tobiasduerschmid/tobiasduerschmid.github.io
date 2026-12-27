// Exercise 2 on one board: what a design costs Kite to make, the kinds of result the board reacts to, and the four
// families of designs that hold (tmp/stargazer-exercise-2/design.md, sections 6 and 7).
const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = () => Promise.all([
  import('../../js/voidbound/exercises/new-instrument-board-recordings.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-design.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-replay.mjs'),
  import('../../js/voidbound/exercises/new-instrument-board-measure.mjs'),
]).then(([recordings, design, replay, measure]) => ({ ...recordings, ...design, ...replay, ...measure }));

const PATHS = {
  copy: { heat: { optical: 'legacy', heat: 'copy', join: 'match', window: 1000 }, laser: { laser: 'copy', laserWindow: 0 } },
  refactor: { heat: { optical: 'general', heat: 'general', join: 'match', window: 1000 }, laser: { laser: 'general', laserWindow: 0 } },
  store: { heat: { optical: 'general', heat: 'general', join: 'store' }, laser: { laser: 'general' } },
};

// The laser column is two minutes under design section 6's table, whose figures carried a counting slip of the
// prototype (it charged moving a branch to the spare processor when nothing moved).
test('Kite\'s minutes: the cost table', async () => {
  const { asFound, boardDesign, minutesFor, minutesForNewCamera } = await load();
  const rows = Object.entries(PATHS).map(([path, { heat, laser }]) => {
    const withHeat = boardDesign(heat), withLaser = boardDesign({ ...heat, ...laser });
    const h = minutesFor(asFound(), withHeat).minutes, l = minutesFor(withHeat, withLaser).minutes;
    return [path, h, l, h + l, minutesForNewCamera(withLaser).minutes];
  });
  assert.deepEqual(rows, [['copy', 41, 34, 75, 31], ['refactor', 48, 14, 62, 11], ['store', 47, 13, 60, 11]]);
});

test('copying touches nothing that works; refactoring changes the three legacy filters, which then face last night\'s recording', async () => {
  const { asFound, boardDesign, minutesFor } = await load();
  const copy = minutesFor(asFound(), boardDesign(PATHS.copy.heat));
  const refactor = minutesFor(asFound(), boardDesign(PATHS.refactor.heat));
  assert.deepEqual(copy.written.sort(), ['calibrateB', 'dropB', 'measureB']);
  assert.deepEqual(copy.changed, ['report']);
  assert.deepEqual(refactor.written.sort(), ['unpackA', 'unpackB']);
  assert.deepEqual(refactor.changed.sort(), ['calibrate', 'drop', 'measure', 'report']);
});

test('a student who copied can refactor late: 24 minutes past dawn', async () => {
  const { asFound, boardDesign, minutesFor, LIMITS } = await load();
  const copied = boardDesign(PATHS.copy.heat);
  const late = minutesFor(asFound(), copied).minutes + minutesFor(copied, boardDesign({ ...PATHS.refactor.heat, ...PATHS.refactor.laser })).minutes;
  assert.equal(late - LIMITS.minutesToDawn, 24);
});

test('the four families hold, and each is named by what it gives up', async () => {
  const { boardDesign, kindOfResult } = await load();
  const base = { optical: 'general', heat: 'general', laser: 'general', join: 'match', window: 1000, laserWindow: 0 };
  const verdict = choices => kindOfResult(boardDesign(choices), { minutes: 62 });
  assert.deepEqual(verdict({ ...base, laserProcessor: 2 }), { kind: 'holds', family: 'second-processor' });
  assert.deepEqual(verdict({ ...base, laser: 'general-nocal' }), { kind: 'holds', family: 'laser-uncalibrated' });
  assert.deepEqual(verdict({ ...base, join: 'match-after-count', window: 0, laserProcessor: 2 }), { kind: 'holds', family: 'match-after-count' });
  assert.deepEqual(verdict({ optical: 'general', heat: 'general', laser: 'general', join: 'store', laserProcessor: 2 }), { kind: 'holds', family: 'shared-store' });
});

test('Kite\'s all-copies design is the fastest to run and over the clock', async () => {
  const { boardDesign, kindOfResult, tonight, replay } = await load();
  const copies = boardDesign({ optical: 'legacy', heat: 'copy', laser: 'copy', join: 'match', window: 1000, laserWindow: 0 });
  const split = boardDesign({ optical: 'general', heat: 'general', laser: 'general', join: 'match', window: 1000, laserWindow: 0, laserProcessor: 2 });
  const busiest = d => Math.max(...Object.values(replay(d, tonight()).processors).map(p => p.busy));
  assert.ok(busiest(copies) < busiest(split));
  assert.deepEqual(kindOfResult(copies, { minutes: 75 }), { kind: 'over-the-clock' });
});

test('the kinds of result Kite reacts to', async () => {
  const { boardDesign, kindOfResult } = await load();
  const base = { optical: 'general', heat: 'general', laser: 'general', join: 'match', window: 1000, laserWindow: 0, laserProcessor: 2 };
  const kind = (design, minutes = 62) => kindOfResult(design, { minutes }).kind;
  assert.equal(kind(boardDesign({ optical: 'legacy', opticalFilters: ['calibrateA', 'measureA', 'dropA'] })), 'refused-pipe');
  const open = boardDesign(base);
  open.nodes.find(node => node.id === 'matchHeat').in.pop();
  assert.equal(kind(open), 'open-port');
  // The laser without Drop is not refused before a replay: the replay shows the damage (script review C1).
  assert.equal(kind(boardDesign({ ...base, laser: 'general-nodrop' })), 'tonight-wrong');
  assert.equal(kind(boardDesign({ ...base, heat: 'general', opticalFilters: ['unpackA', 'calibrate', 'measure'] })), 'filter-missing');
  // Heat without Drop holds: each line averages hundreds of frames (script review A2). Without Calibrate the plates
  // seem to warm, because the heat camera switched on tonight still drifts.
  assert.equal(kind(boardDesign({ ...base, heat: 'general-nodrop' })), 'holds');
  assert.equal(kind(boardDesign({ ...base, heat: 'general-nocal' })), 'tonight-wrong');
  assert.equal(kind(boardDesign({ ...base, opticalFilters: ['unpackA', 'drop', 'calibrate', 'calibrate', 'measure'] })), 'filter-twice');
  assert.equal(kind(boardDesign({ ...base, window: 0 })), 'no-heat-matched');
  assert.equal(kind(boardDesign({ ...base, window: 400 })), 'too-few-matched');
  assert.equal(kind(boardDesign({ ...base, opticalFilters: ['unpackA', 'drop', 'measure', 'calibrate'] })), 'last-night-broken');
  assert.equal(kind(boardDesign({ ...base, laserWindow: 1000 })), 'last-night-late');
  assert.equal(kind(boardDesign({ ...base, laserProcessor: 1 })), 'not-keeping-up');
  assert.equal(kind(boardDesign(base), 75), 'over-the-clock');
});
