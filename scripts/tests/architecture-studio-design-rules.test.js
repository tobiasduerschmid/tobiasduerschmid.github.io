const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { build } = require('esbuild');
const { zeroTransitNetwork } = require('./fixtures/architecture-studio-physical-links');

const rules = build({
  stdin: {
    contents: 'export * from "./design-rules.ts"; export { analyzeArchitecture } from "./analysis.ts";',
    resolveDir: path.resolve(__dirname, '../../js/architecture-studio'),
  },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent',
}).then(({ outputFiles }) => import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`));
const validation = import('../../js/architecture-studio/model.mjs');

function component(id, durationMs, emit = ['done']) {
  return {
    id,
    inputs: [{ id: 'in', event: 'Work' }],
    outputs: emit.map(port => ({ id: port, event: 'Work' })),
    handlers: [{ input: 'in', outcomes: [{ probability: 1, durationMs, emit }] }],
  };
}

function host(id) {
  return { id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 };
}

function instance(id, type, hostId, queue = 0) {
  return { id, type, host: hostId, queue };
}

function link(id, from, to, mode = 'queue') {
  return { id, from, to, mode, delayMs: 0 };
}

function workload(target, completion, { intervalMs = null, untilMs = null, deadlineMs = 30 } = {}) {
  return { id: 'requests', target, completion, schedule: intervalMs ? 'periodic' : 'once', startMs: 0, intervalMs, untilMs, deadlineMs };
}

function architecture(fields) {
  return {
    version: 1, title: 'Rule fixture', types: [], instances: [], hosts: [], connections: [],
    workloads: [], experiment: { horizonMs: 40, replications: 1, seed: 4 }, ...fields,
  };
}

function brokeredWorker() {
  return architecture({
    types: [component('Publisher', 0), component('Broker', 0), component('Worker', 10), component('Observer', 0)],
    instances: [instance('submitter', 'Publisher', 'a'), instance('broker', 'Broker', 'b'), instance('worker', 'Worker', 'c'), instance('observer', 'Observer', 'd')],
    hosts: ['a', 'b', 'c', 'd', 'e'].map(host),
    ...zeroTransitNetwork('Work', ['a', 'b'], ['b', 'c'], ['c', 'd'], ['b', 'e'], ['e', 'd']),
    connections: [link('submission', 'submitter.done', 'broker.in'), link('delivery', 'broker.done', 'worker.in'), link('reply', 'worker.done', 'observer.in')],
    workloads: [workload('submitter.in', 'observer.done', { intervalMs: 5, untilMs: 10 })],
  });
}

function brokerClaim(scope) {
  return { id: 'checkout', profile: 'brokered-worker', roles: { producer: ['submitter'], broker: ['broker'], worker: ['worker'] }, scope };
}

test('a type-compatible producer shortcut is diagnosed at the connector that bypasses the broker', async () => {
  const { evaluateStyleClaim } = await rules;
  const { validateModel } = await validation;
  const design = brokeredWorker();
  assert.deepEqual(evaluateStyleClaim(design, brokerClaim()), []);
  design.connections.push(link('shortcut', 'submitter.done', 'worker.in'));
  assert.deepEqual(validateModel(design, { forRun: true }), []);

  const issues = evaluateStyleClaim(design, brokerClaim());

  assert.ok(issues.some(issue => issue.connectorId === 'shortcut' && issue.fromRole === 'producer' && issue.toRole === 'worker'));
  assert.ok(!issues.some(issue => issue.connectorId === 'submission' || issue.connectorId === 'delivery'));
});

test('an open scope ignores crossing links and a closed scope identifies them', async () => {
  const { evaluateStyleClaim } = await rules;
  const design = brokeredWorker();
  const instances = ['submitter', 'broker', 'worker'];

  assert.deepEqual(evaluateStyleClaim(design, brokerClaim({ instances, boundary: 'open' })), []);
  const crossing = evaluateStyleClaim(design, brokerClaim({ instances, boundary: 'closed' }));
  assert.deepEqual(crossing.map(issue => issue.connectorId), ['reply']);
  assert.equal(crossing[0].fromRole, 'worker');
});

test('a pipe feedback loop identifies its edges and retains the legal output to a sink', async () => {
  const { evaluateStyleClaim } = await rules;
  const design = brokeredWorker();
  design.connections.push(link('feedback', 'worker.done', 'broker.in'));
  const claim = { id: 'pipeline', profile: 'pipes-and-filters', roles: { source: ['submitter'], filter: ['broker', 'worker'], sink: ['observer'] } };

  const issues = evaluateStyleClaim(design, claim);

  assert.deepEqual(new Set(issues.map(issue => issue.connectorId)), new Set(['delivery', 'feedback']));
});

test('publish-subscribe independently checks subscriber bindings through its channel', async () => {
  const { evaluateStyleClaim } = await rules;
  const design = brokeredWorker();
  const claim = { id: 'publication', profile: 'publish-subscribe', roles: { publisher: ['submitter'], channel: ['broker'], subscriber: ['worker', 'observer'] } };

  const issues = evaluateStyleClaim(design, claim);

  assert.ok(issues.some(issue => issue.connectorId === 'reply' && issue.fromRole === 'subscriber' && issue.toRole === 'subscriber'));
  assert.ok(issues.some(issue => issue.instanceId === 'observer'));
});

test('distributed replication adds an actual compatible routing target without modifying the original', async () => {
  const { planTactic, evaluateTacticConsequences, analyzeArchitecture } = await rules;
  const design = brokeredWorker();
  const request = { id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'delivery', replicas: [{ id: 'workerB', host: 'e' }] };

  const plan = planTactic(design, request);

  assert.ok(Object.isFrozen(plan.before.instances[0]) && Object.isFrozen(plan.after.connections) && Object.isFrozen(plan.edits));
  assert.equal(design.connections[1].mode, 'queue');
  assert.deepEqual(plan.after.instances.filter(item => item.type === 'Worker').map(item => item.host), ['c', 'e']);
  assert.ok(plan.after.connections.some(connection => connection.mode === 'dispatch' && connection.from === 'broker.done' && connection.to === 'workerB.in'));
  const before = analyzeArchitecture(plan.before);
  const after = analyzeArchitecture(plan.after);
  assert.equal(before.simulated.workloads[0].observed, 1);
  assert.equal(after.simulated.workloads[0].observed, 2);
  assert.ok(evaluateTacticConsequences(plan, before, after).some(result => result.after === 1 && result.definition.metric === 'dispatch-attempts'));
});

test('requiring distinct physical hosts rejects a co-located replica', async () => {
  const { planTactic, TacticApplicationError } = await rules;
  const design = brokeredWorker();

  assert.throws(() => planTactic(design, { id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'delivery', replicas: [{ id: 'workerB', host: 'c' }] }), TacticApplicationError);
});

test('opting into co-location adds no physical lane for a concurrent request', async () => {
  const { planTactic, analyzeArchitecture } = await rules;
  const design = brokeredWorker();

  const plan = planTactic(design, {
    id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'delivery',
    replicas: [{ id: 'workerB', host: 'c' }], requireDistinctHosts: false,
  });

  assert.equal(analyzeArchitecture(plan.after).simulated.workloads[0].observed, 1);
});

test('extending a weighted dispatcher gives the new target its template weight', async () => {
  const { planTactic } = await rules;
  const design = brokeredWorker();
  design.connections[1].mode = 'dispatch';
  design.types.find(type => type.id === 'Broker').routes = [
    { output: 'done', policy: 'weighted-random', weights: { 'worker.in': 7 } },
  ];

  const plan = planTactic(design, {
    id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'delivery',
    replicas: [{ id: 'workerB', host: 'e' }],
  });

  const [route] = plan.after.types.find(type => type.id === 'Broker').routes;
  assert.equal(route.weights['workerB.in'], 7);
  assert.equal(route.weights['worker.in'], 7);
});

test('replicating a flattened template retains its stream and gives the new instance a separate one', async () => {
  const { planTactic, analyzeArchitecture } = await rules;
  const design = brokeredWorker();
  design.instances.find(instance => instance.id === 'worker').streamId = 'pool/worker';

  const plan = planTactic(design, {
    id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'delivery',
    replicas: [{ id: 'workerB', host: 'e' }],
  });
  const workers = plan.after.instances.filter(instance => instance.type === 'Worker');
  assert.equal(workers.find(instance => instance.id === 'worker').streamId, 'pool/worker');
  assert.equal(new Set(workers.map(instance => instance.streamId ?? instance.id)).size, 2);
  assert.equal(analyzeArchitecture(plan.after).simulated.workloads[0].observed, 2);
});

test('a tactic cannot produce a plan for a design whose routing definition fails validation', async () => {
  const { planTactic, TacticApplicationError } = await rules;
  const design = brokeredWorker();
  design.connections[1].mode = 'dispatch';
  design.types.find(type => type.id === 'Broker').routes = [
    { output: 'done', policy: 'nonexistent-policy' },
  ];

  assert.throws(() => planTactic(design, { id: 'increase-waiting-capacity', instanceId: 'worker', capacity: 1 }), TacticApplicationError);
});

test('increasing waiting capacity prevents rejection while the newly admitted request still misses its deadline', async () => {
  const { planTactic, evaluateTacticConsequences, analyzeArchitecture } = await rules;
  const design = brokeredWorker();
  design.workloads[0].deadlineMs = 12;

  const plan = planTactic(design, { id: 'increase-waiting-capacity', instanceId: 'worker', capacity: 1 });
  const before = analyzeArchitecture(plan.before);
  const after = analyzeArchitecture(plan.after);

  assert.equal(plan.before.instances.find(item => item.id === 'worker').queue, 0);
  assert.equal(plan.after.instances.find(item => item.id === 'worker').queue, 1);
  assert.equal(before.simulated.workloads[0].onTime, 1);
  assert.equal(after.simulated.workloads[0].onTime, 1);
  const rejection = evaluateTacticConsequences(plan, before, after).find(result => result.definition.metric === 'rejections');
  assert.equal(rejection.before, 1);
  assert.equal(rejection.after, 0);
});

function branchingDesign(requests, horizonMs = 40) {
  return architecture({
    types: [component('Forward', 0, ['notify', 'archive']), component('Alert', 20), component('Archive', 1)],
    instances: [instance('forwarder', 'Forward', 'gateway'), instance('alert', 'Alert', 'alertHost'), instance('archive', 'Archive', 'storage')],
    hosts: ['gateway', 'alertHost', 'storage'].map(host),
    ...zeroTransitNetwork('Work', ['gateway', 'alertHost'], ['gateway', 'storage']),
    connections: [link('warning', 'forwarder.notify', 'alert.in', 'call'), link('write', 'forwarder.archive', 'archive.in')],
    workloads: [requests],
    experiment: { horizonMs, replications: 1, seed: 4 },
  });
}

test('decoupling preserves the archive and checks the alert against the same request', async () => {
  const { planTactic, evaluateTacticConsequences, analyzeArchitecture } = await rules;
  const design = branchingDesign(workload('forwarder.in', 'archive.done', { deadlineMs: 5 }));

  const plan = planTactic(design, { id: 'decouple-blocking', connectionId: 'warning', delayMs: 2, capacity: 1, workloadId: 'requests', branchCompletion: 'alert.done', branchDeadlineMs: 25 });
  const before = analyzeArchitecture(plan.before);
  const after = analyzeArchitecture(plan.after);

  assert.equal(before.simulated.workloads[0].latency.meanMs, 21);
  // The queued alert's 2 ms delay is transfer latency, so the forwarder emits to the 1 ms archive at once: 0 + 1 = 1 ms.
  assert.equal(after.simulated.workloads[0].latency.meanMs, 1);
  assert.equal(after.simulated.workloads[0].onTime, 1);
  const consequence = evaluateTacticConsequences(plan, before, after).find(result => result.definition.metric === 'branch-completions');
  assert.equal(consequence.before, 1);
  assert.equal(consequence.after, 1);
});

test('an alert lost to queue overflow fails the branch obligation while all archive deadlines hold', async () => {
  const { planTactic, evaluateTacticConsequences, analyzeArchitecture } = await rules;
  const design = branchingDesign(workload('forwarder.in', 'archive.done', { intervalMs: 5, untilMs: 15, deadlineMs: 5 }), 60);

  const plan = planTactic(design, { id: 'decouple-blocking', connectionId: 'warning', delayMs: 2, capacity: 1, workloadId: 'requests', branchCompletion: 'alert.done', branchDeadlineMs: 40 });
  const before = analyzeArchitecture(plan.before);
  const after = analyzeArchitecture(plan.after);
  const alerts = evaluateTacticConsequences(plan, before, after).find(result => result.definition.metric === 'branch-completions');

  assert.equal(after.simulated.workloads[0].onTime, 3);
  assert.equal(alerts.eligibleAfter, 3);
  assert.equal(alerts.after, 2);
  assert.equal(alerts.status, 'unmet');
});
