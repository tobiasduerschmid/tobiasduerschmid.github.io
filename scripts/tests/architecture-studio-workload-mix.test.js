// A workload's arrival mix as the form edits it: shares always add to 1, and a change spreads over the other types in
// proportion, as a rule's outcome shares do.
const assert = require('node:assert/strict');
const test = require('node:test');

const mixModule = import('../../js/architecture-studio/workload-mix.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');

const total = mix => mix.reduce((sum, entry) => sum + entry.share, 0);
const shares = mix => mix.map(entry => [entry.event, entry.share]);

test('a changed share takes from the other types in proportion, and the shares still add to 1', async () => {
  const { withShare } = await mixModule;
  const mix = [{ event: 'Small', share: 0.5 }, { event: 'Medium', share: 0.3 }, { event: 'Large', share: 0.2 }];
  const changed = withShare(mix, 0, 0.75);
  assert.deepEqual(shares(changed), [['Small', 0.75], ['Medium', 0.15], ['Large', 0.1]]);
  assert.equal(total(changed), 1);
  assert.deepEqual(shares(mix), [['Small', 0.5], ['Medium', 0.3], ['Large', 0.2]], 'the mix passed in is unchanged');
});

test('an added type gets an equal share and a removed type gives its share back in proportion', async () => {
  const { withType, withoutType } = await mixModule;
  const added = withType([{ event: 'Large', share: 0.2 }, { event: 'Small', share: 0.8 }], 'Upload');
  assert.equal(added.at(-1).event, 'Upload');
  assert.ok(Math.abs(added.at(-1).share - 1 / 3) < 1e-9, 'one third for the third type');
  assert.ok(Math.abs(added[1].share / added[0].share - 4) < 1e-9, 'the others keep their proportion');
  assert.ok(Math.abs(total(added) - 1) <= 1e-9);
  assert.deepEqual(shares(withoutType(added, 2)), [['Large', 0.2], ['Small', 0.8]], 'removing it gives back the 20/80 mix');
});

test('the shown percentages add to 100', async () => {
  const { mixPercents } = await mixModule;
  assert.deepEqual(mixPercents([{ share: 1 / 3 }, { share: 1 / 3 }, { share: 1 / 3 }]), [33.33, 33.33, 33.34]);
  assert.deepEqual(mixPercents([{ share: 0.8 }, { share: 0.2 }]), [80, 20]);
});

test('arrivals can be the target’s type or a subtype; a filter names a type a message on the output can be, narrower than the output’s', async () => {
  const { arrivalTypes, filterTypes } = await mixModule;
  const { eventTypeOrder } = await engine;
  const order = eventTypeOrder({
    eventTypes: [{ id: 'Small', parents: ['Upload'] }, { id: 'Stored', parents: ['Reply'] }, { id: 'TimedOut', parents: ['Failed'] },
      { id: 'Failed', parents: ['Reply'] }],
    types: [], connectorTypes: [],
  });
  assert.deepEqual(arrivalTypes(order, 'Upload'), ['Upload', 'Small']);
  assert.deepEqual(filterTypes(order, 'Reply'), ['Stored', 'TimedOut', 'Failed']);
  assert.deepEqual(filterTypes(order, 'Failed'), ['TimedOut']);
  assert.deepEqual(filterTypes(order, 'TimedOut'), [], 'nothing is narrower than a type without subtypes');
});
