// A criterion as data (design section 25, phase 2): which conditions and failures its drills combine, what is
// measured, and the limit; hard limits pinned by their owner. The generic part knows no ship: a fake drill runner
// stands in for the simulator, so these tests pin the judging rules, not Dead Air's numbers.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const criteria = import('../../js/voidbound/board-criteria.mjs');

const criterion = (fields = {}) => ({ conditions: ['calm'], failures: ['program-stop', 'rail-a'], measure: 'longest-silence', limitTicks: 10, ...fields });
// A drill runner whose wait depends only on the drill's key, as a simulator's would on a fixed design.
const runner = waits => drill => ({ longestSilenceTicks: waits[drill.key], wrongSuspicions: drill.key === 'after-jump/rail-b' ? 1 : 0, takeovers: 0, missedTakeovers: 0 });

test('a criterion\'s drills are every condition combined with every failure, in the order given', async () => {
  const { criterionDrills } = await criteria;
  const keys = criterionDrills(criterion({ conditions: ['calm', 'after-jump'], failures: ['rail-a', 'rail-b'] })).map(drill => drill.key);
  assert.deepEqual(keys, ['calm/rail-a', 'calm/rail-b', 'after-jump/rail-a', 'after-jump/rail-b']);
});

test('a criterion with no failure, no limit or no condition names each missing part', async () => {
  const { criterionGaps } = await criteria;
  assert.deepEqual(criterionGaps(criterion()), []);
  assert.deepEqual(criterionGaps(criterion({ failures: [] })), ['failures']);
  assert.deepEqual(criterionGaps(criterion({ limitTicks: null })), ['limit']);
  assert.deepEqual(criterionGaps(criterion({ conditions: [], failures: [], limitTicks: 0 })), ['conditions', 'failures', 'limit']);
});

test('a drill is within the limit at the limit itself and not one tick above it', async () => {
  const { judgeCriterion } = await criteria;
  const judged = judgeCriterion(criterion({ failures: ['program-stop', 'rail-a'] }), runner({ 'calm/program-stop': 10, 'calm/rail-a': 11 }));
  assert.deepEqual(judged.drills.map(drill => [drill.key, drill.ticks, drill.within]), [['calm/program-stop', 10, true], ['calm/rail-a', 11, false]]);
  assert.equal(judged.passes, false);
  assert.deepEqual(judged.worst, { key: 'calm/rail-a', ticks: 11 });
});

test('a judged drill keeps what the run counted besides the wait', async () => {
  const { judgeCriterion } = await criteria;
  const judged = judgeCriterion(criterion({ conditions: ['after-jump'], failures: ['rail-b'] }), runner({ 'after-jump/rail-b': 2 }));
  assert.equal(judged.passes, true);
  assert.equal(judged.drills[0].wrongSuspicions, 1);
});

test('adding a condition keeps the criterion\'s other parts and does not add it twice', async () => {
  const { withCondition } = await criteria;
  const before = criterion();
  const after = withCondition(before, 'after-jump');
  assert.deepEqual(after.conditions, ['calm', 'after-jump']);
  assert.deepEqual(withCondition(after, 'after-jump').conditions, ['calm', 'after-jump']);
  assert.deepEqual(before.conditions, ['calm']);
  assert.deepEqual([after.failures, after.limitTicks], [before.failures, before.limitTicks]);
});

test('a hard limit on a quantity holds up to its value, and one on a host holds while only the allowed parts run there', async () => {
  const { judgeHardLimits } = await criteria;
  const limits = [
    { id: 'power', owner: 'mara', kind: 'at-most', quantity: 'powerW', limit: 5 },
    { id: 'reserve', owner: 'mara', kind: 'only-these-on', host: 'Reserve', allowed: ['sensor', 'fans'] },
  ];
  const judge = facts => judgeHardLimits(limits, facts).map(item => [item.id, item.holds]);
  assert.deepEqual(judge({ powerW: 5, onHost: { Reserve: ['sensor', 'fans'] } }), [['power', true], ['reserve', true]]);
  assert.deepEqual(judge({ powerW: 6, onHost: { Reserve: ['sensor', 'fans', 'watchdog'] } }), [['power', false], ['reserve', false]]);
  assert.deepEqual(judgeHardLimits(limits, { powerW: 6, onHost: { Reserve: ['watchdog'] } })[1].extra, ['watchdog']);
});
