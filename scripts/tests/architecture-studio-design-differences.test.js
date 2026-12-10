// What differs between two designs: elements added, removed and changed by id, with the changed properties.
const assert = require('node:assert/strict');
const test = require('node:test');

const differencesModule = import('../../js/architecture-studio/design-differences.mjs');

const decoder = (durationMs = 800) => ({
  id: 'Decoder', inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'done', event: 'Item' }],
  handlers: [{ input: 'take', outcomes: [{ emit: ['done'], durationMs, probability: 1 }] }],
});
const host = (id, rest = {}) => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...rest });
function design(parts = {}) {
  return {
    version: 1, title: 'Checkout', types: [decoder()], hosts: [host('device'), host('spare')], connections: [],
    instances: [{ id: 'worker', type: 'Decoder', host: 'device', queue: 4 }],
    workloads: [{ id: 'checkout', target: 'worker.take', completion: 'worker.done', schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 100 }],
    experiment: { horizonMs: 1000, replications: 8, seed: 1 }, ...parts,
  };
}
const summary = differences => differences.map(({ kind, id, change }) => [kind, id, change]);

test('elements are listed by kind and change', async () => {
  const { designDifferences, differenceText } = await differencesModule;
  const reference = design();
  const other = design({
    hosts: [host('device')],
    instances: [...reference.instances, { id: 'worker-2', type: 'Decoder', host: 'device', queue: 4 }],
    connections: [{ id: 'hand-off', from: 'worker.done', to: 'worker-2.take', mode: 'queue', delayMs: 0 }],
  });
  const differences = designDifferences(reference, other);
  assert.deepEqual(summary(differences), [['instances', 'worker-2', 'added'], ['connections', 'hand-off', 'added'], ['hosts', 'spare', 'removed']]);
  assert.deepEqual(differences.map(differenceText), ['Component worker-2 added.', 'Connection hand-off added.', 'Host spare removed.']);
  assert.deepEqual(designDifferences(reference, structuredClone(reference)), [], 'a copy has no difference');
});

test('a changed property gives its path and both values', async () => {
  const { designDifferences, differenceText } = await differencesModule;
  const reference = design();
  const other = design({ types: [decoder(400)], instances: [{ id: 'worker', type: 'Decoder', host: 'spare', queue: 8 }] });
  const differences = designDifferences(reference, other);
  assert.deepEqual(differences[0], { kind: 'types', id: 'Decoder', change: 'changed',
    properties: [{ path: 'handlers.0.outcomes.0.durationMs', before: 800, after: 400 }] });
  assert.deepEqual(differences.map(differenceText), [
    'Component type Decoder changed: handlers.0.outcomes.0.durationMs from 800 to 400.',
    'Component worker changed: host from device to spare; queue from 4 to 8.',
  ]);
});

test('a property set or cleared reads as unset on the other side', async () => {
  const { designDifferences, differenceText } = await differencesModule;
  const reference = design();
  const other = design({ workloads: [{ ...reference.workloads[0], onTimeTarget: 0.95, observations: [] }] });
  assert.deepEqual(designDifferences(reference, other).map(differenceText),
    ['Workload checkout changed: onTimeTarget from unset to 0.95; observations from unset to [].']);
  assert.deepEqual(designDifferences(other, reference).map(differenceText),
    ['Workload checkout changed: onTimeTarget from 0.95 to unset; observations from [] to unset.']);
});

test('diagram positions are not differences', async () => {
  const { designDifferences } = await differencesModule;
  const moved = design({ diagramLayout: { topology: { worker: { x: 40, y: 80 } } } });
  assert.deepEqual(designDifferences(design(), moved), []);
});

test('an applied tactic and a style claim are listed', async () => {
  const { designDifferences, differenceText } = await differencesModule;
  const other = design({
    tacticApplications: [{ id: 'tactic-1', request: { tactic: 'replicate-and-distribute', instanceId: 'worker', replicas: 2 } }],
    styleClaims: [{ id: 'claim-1', profile: 'pipe-and-filter', roles: { filter: ['worker'] } }],
  });
  assert.deepEqual(designDifferences(design(), other).map(differenceText), ['Tactic tactic-1 added.', 'Style claim claim-1 added.']);
});

test('run settings are one entry', async () => {
  const { designDifferences, differenceText } = await differencesModule;
  const other = design({ title: 'Checkout, replicated', experiment: { horizonMs: 1000, replications: 2, seed: 7 }, review: { notes: 'Check the queue.' } });
  const differences = designDifferences(design(), other);
  assert.deepEqual(summary(differences), [['experiment', null, 'changed'], ['title', null, 'changed'], ['review', null, 'added']]);
  assert.deepEqual(differences.map(differenceText), [
    'Run settings changed: replications from 8 to 2; seed from 1 to 7.',
    'Design name changed: from Checkout to Checkout, replicated.',
    'Architecture review added.',
  ]);
});

test('the designs are left as they were', async () => {
  const { designDifferences } = await differencesModule;
  const reference = design();
  const other = design({ types: [decoder(400)] });
  const before = structuredClone([reference, other]);
  designDifferences(reference, other);
  assert.deepEqual([reference, other], before);
});

test('a changed purpose or responsibility is a change of its component type', async () => {
  const { designDifferences, differenceText } = await differencesModule;
  const reference = design({ types: [{ ...decoder(), purpose: 'Decodes items', responsibilities: [{ kind: 'does', text: 'decodes each item' }] }] });
  const other = structuredClone(reference);
  other.types[0].responsibilities[0].kind = 'decides';
  other.types[0].purpose = 'Turns items into readings';
  assert.deepEqual(designDifferences(reference, other).map(differenceText), [
    'Component type Decoder changed: purpose from Decodes items to Turns items into readings; Responsibility 1: kind from does to decides.',
  ]);
});

test('event types are elements: added, removed and given other parents', async () => {
  const { designDifferences, differenceText } = await differencesModule;
  const reference = design({ eventTypes: [{ id: 'Failed', parents: ['Item'] }, { id: 'Stale', parents: ['Item'] }] });
  const other = design({ eventTypes: [{ id: 'Failed', parents: ['Item', 'Alert'] }, { id: 'TimedOut', parents: ['Failed'] }, { id: 'Alert', parents: [] }] });
  assert.deepEqual(designDifferences(reference, other).map(differenceText), [
    'Event type Failed changed: Is a from Item to Item and Alert.',
    'Event type Stale removed.',
    'Event type TimedOut added.',
    'Event type Alert added.',
  ]);
  const root = design({ eventTypes: [{ id: 'Failed', parents: [] }] });
  assert.deepEqual(designDifferences(root, design({ eventTypes: [{ id: 'Failed', parents: ['Item'] }] })).map(differenceText),
    ['Event type Failed changed: Is a from none to Item.']);
});

test('a rule’s type and a send’s type read as words', async () => {
  const { designDifferences, differenceText } = await differencesModule;
  const reference = design();
  const guarded = structuredClone(reference);
  guarded.types[0].handlers[0].event = 'Failed';
  assert.deepEqual(designDifferences(reference, guarded).map(differenceText),
    ['Component type Decoder changed: Rule 1: type from any to Failed.']);
  const sending = structuredClone(reference);
  sending.types[0].handlers[0].outcomes[0].emitAs = { done: 'TimedOut' };
  assert.deepEqual(designDifferences(reference, sending).map(differenceText),
    ['Component type Decoder changed: Rule 1, outcome 1: type sent on done from the default to TimedOut.']);
});

test('a workload’s arrival mix, completion type and milestone type read as words', async () => {
  const { designDifferences, differenceText } = await differencesModule;
  const reference = design({ workloads: [{ ...design().workloads[0], observations: [{ id: 'failed', output: 'worker.done' }] }] });
  const other = structuredClone(reference);
  const [workload] = other.workloads;
  workload.mix = [{ event: 'SmallItem', share: 0.8 }, { event: 'LargeItem', share: 0.2 }];
  workload.completionEvent = 'Stored';
  workload.observations[0].event = 'Failed';
  assert.deepEqual(designDifferences(reference, other).map(differenceText), [
    'Workload checkout changed: Milestone 1: type from any to Failed; Arrival mix from the target’s type to 80% SmallItem and 20% LargeItem; '
      + 'Completion type from any to Stored.',
  ]);
  const shifted = structuredClone(other);
  shifted.workloads[0].mix[1].share = 0.25;
  shifted.workloads[0].mix[0].share = 0.75;
  assert.deepEqual(designDifferences(other, shifted).map(differenceText), [
    'Workload checkout changed: Arrival mix from 80% SmallItem and 20% LargeItem to 75% SmallItem and 25% LargeItem.',
  ]);
});
