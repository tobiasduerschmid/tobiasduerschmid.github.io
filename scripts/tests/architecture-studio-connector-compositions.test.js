const assert = require('node:assert/strict');
const test = require('node:test');

async function experiment(id) {
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const { analyzeArchitecture, inspectArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const model = studioExamples.find(item => item.id === id)?.model;
  assert.ok(model, `The ${id} example is available to learners.`);
  return { ...analyzeArchitecture(model), inspect: inspectArchitecture(model) };
}

test('incremental handoff delivers each record but the reusable batch emits only after two records', async () => {
  const result = await experiment('batch');
  const outputs = subject => result.trace.filter(event => event.event === 'Output' && event.subject === subject)
    .map(event => event.timeMs);
  // The pipe's 2 ms delay is transfer latency: records written at 0, 1 and 2 ms arrive 2 ms later each.
  assert.deepEqual(outputs('streamArchive.saved'), [2, 3, 4]);
  assert.deepEqual(outputs('batchArchive.saved'), [3]);
  assert.equal(result.simulated.workloads.find(row => row.id === 'batch-records').observed, 1);
  assert.ok(result.inspect.nodes.some(node => node.id === 'assembly-definition:TwoRecordBatch'));
});

test('repository reads see the last completed write from a different request', async () => {
  const result = await experiment('repository');
  const readings = result.trace.filter(event => event.event === 'Output' &&
    ['repository--store.absent', 'repository--store.valueA', 'repository--store.valueB'].includes(event.subject));
  assert.deepEqual(readings.map(event => [event.subject, event.timeMs]), [
    ['repository--store.absent', 0], ['repository--store.valueA', 2], ['repository--store.valueB', 4],
  ]);
  assert.equal(result.simulated.workloads.filter(row => row.onTime === 1).length, 5);
});

test('a point-ingress replication identifies named attachments that it cannot reproduce', async () => {
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const { planTactic, validateArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'notifications').model);
  model.instances.push({ id: 'front', type: 'Publisher', host: 'MessageHost', queue: 8 });
  model.hosts.push({ ...model.hosts[0], id: 'Spare' });
  model.connections.push({ id: 'handoff', from: 'front.sent', to: 'publisher.post', mode: 'queue', delayMs: 0 });
  const request = { id: 'replicate-and-distribute', instanceId: 'publisher', ingressConnectionId: 'handoff',
    replicas: [{ id: 'publisher2', host: 'Spare' }] };
  assert.deepEqual(validateArchitecture(model), []);
  assert.throws(() => planTactic(model, request), /named connector/i);
  model.tacticApplications = [{ id: 'badReplica', request }];
  assert.match(validateArchitecture(model)[0].message, /named connector/i);
});
