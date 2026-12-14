const assert = require('node:assert/strict');
const test = require('node:test');

const language = import('../../js/architecture-studio/tour-expect.mjs');

const context = { design: { hosts: [{ id: 'WebVM', slots: 4 }], title: 'Grading' }, run: { workloads: [{ id: 'rush', lost: 3 }] } };

test('at_least holds at its bound and above it, and not below', async () => {
  const { evaluateExpectation } = await language;
  const holds = bound => evaluateExpectation({ value: 'design.hosts.WebVM.slots', at_least: bound }, context).ok;

  assert.deepEqual([3, 4, 5].map(holds), [true, true, false]);
});

test('at_most holds at its bound and below it, and not above', async () => {
  const { evaluateExpectation } = await language;
  const holds = bound => evaluateExpectation({ value: 'run.workloads.rush.lost', at_most: bound }, context).ok;

  assert.deepEqual([2, 3, 4].map(holds), [false, true, true]);
});

test('a bound says what was read when it does not hold', async () => {
  const { evaluateExpectation } = await language;

  assert.equal(evaluateExpectation({ value: 'run.workloads.rush.lost', at_most: 0 }, context).message,
    'run.workloads.rush.lost is 3, not at most 0.');
  assert.equal(evaluateExpectation({ value: 'design.hosts.WebVM.slots', at_least: 8 }, context).message,
    'design.hosts.WebVM.slots is 4, not at least 8.');
});

test('an entry with both bounds holds only from the one to the other', async () => {
  const { evaluateExpectation } = await language;
  const between = (least, most) => evaluateExpectation({ value: 'design.hosts.WebVM.slots', at_least: least, at_most: most }, context);

  assert.deepEqual([[2, 5], [4, 4], [5, 9], [1, 3]].map(([least, most]) => between(least, most).ok), [true, true, false, false]);
  assert.equal(between(5, 9).message, 'design.hosts.WebVM.slots is 4, not at least 5.');
  assert.equal(between(1, 3).message, 'design.hosts.WebVM.slots is 4, not at most 3.');
});

test('a bound does not hold for text or for a value that is missing', async () => {
  const { evaluateExpectation } = await language;

  assert.equal(evaluateExpectation({ value: 'design.title', at_least: 1 }, context).ok, false);
  assert.equal(evaluateExpectation({ value: 'run.workloads.calm.lost', at_most: 5 }, context).ok, false);
});

test('an entry with a bound is well formed only with a number', async () => {
  const { expectFault } = await language;

  assert.equal(expectFault({ value: 'run.workloads.rush.lost', at_most: 0 }), undefined);
  assert.equal(expectFault({ value: 'design.hosts.length', at_least: 2 }), undefined);
  assert.equal(typeof expectFault({ value: 'run.workloads.rush.lost', at_most: 'none' }), 'string');
});
