const assert = require('node:assert/strict');
const test = require('node:test');
const { zeroTransitNetwork } = require('./fixtures/architecture-studio-physical-links');

const analysis = import('../../js/architecture-studio/analysis.mjs');

const hour = 3_600_000;

function forward(id, durationMs = 0) {
  return {
    id, inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'done', event: 'Item' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs, emit: ['done'] }] }],
  };
}

function host(id, canFail = false) {
  return { id, slots: 1, idleW: 0, activeW: 0, downW: 0,
    mttfMs: canFail ? 90 * hour : null, mttrMs: canFail ? 10 * hour : null };
}

function component(id, type, placement) {
  return { id, type, host: placement, queue: 4 };
}

function link(id, from, to, mode = 'queue') {
  return { id, from, to, mode, delayMs: 0 };
}

function load(target, completion) {
  return { id: 'request', target, completion, deadlineMs: 100,
    schedule: 'once', startMs: 0, intervalMs: null, untilMs: null };
}

function design(records = {}) {
  return { version: 1, title: 'Architecture analysis oracle', types: [], hosts: [], instances: [],
    connections: [], workloads: [], experiment: { horizonMs: 1000, replications: 1, seed: 2026 }, ...records };
}

function readiness(shared) {
  const workerHosts = shared ? ['first'] : ['first', 'second'];
  return design({
    types: [forward('Stage', 1)],
    hosts: [host('boundary'), ...workerHosts.map(id => host(id, true))],
    ...zeroTransitNetwork('Item', ...workerHosts.map(id => ['boundary', id])),
    instances: [component('entry', 'Stage', 'boundary'), component('a', 'Stage', 'first'),
      component('b', 'Stage', shared ? 'first' : 'second'), component('observer', 'Stage', 'boundary')],
    connections: [link('ea', 'entry.done', 'a.take', 'dispatch'), link('eb', 'entry.done', 'b.take', 'dispatch'),
      link('ao', 'a.done', 'observer.take'), link('bo', 'b.done', 'observer.take')],
    workloads: [load('entry.take', 'observer.done')],
  });
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) <= Math.max(1e-10, Math.abs(expected) * 1e-10),
    `Expected ${actual} to be near ${expected}`);
}

test('a load balancer library component exposes typed ports, local demand and its executed routing program', async () => {
  const { createLoadBalancerType, analyzeArchitecture, inspectArchitecture } = await analysis;
  assert.equal(typeof createLoadBalancerType, 'function');
  const balancer = createLoadBalancerType({
    id: 'Balancer', event: 'Item', policy: 'round-robin', durationMs: 3,
  });
  const model = design({
    types: [balancer, forward('Worker', 7)],
    hosts: [host('front'), host('server')],
    ...zeroTransitNetwork('Item', ['front', 'server']),
    instances: [component('balancer', 'Balancer', 'front'), component('a', 'Worker', 'server'),
      component('b', 'Worker', 'server')],
    connections: [link('to-a', 'balancer.offer', 'a.take', 'dispatch'), link('to-b', 'balancer.offer', 'b.take', 'dispatch')],
    workloads: [load('balancer.receive', 'a.done')],
  });
  const run = analyzeArchitecture(model);
  assert.deepEqual(run.trace.filter(entry => entry.event === 'Dispatched').map(entry => [entry.subject, entry.timeMs]), [['a.take', 3]]);
  assert.equal(run.simulated.workloads[0].latency.meanMs, 10);

  const byId = new Map(inspectArchitecture(model).nodes.map(node => [node.id, node]));
  const type = byId.get('component:Balancer');
  const controller = type.children.map(id => byId.get(id)).find(node => node.kind === 'routing');
  assert.equal(controller.data.output, 'balancer.offer');
  assert.ok(controller.children.includes('axiom:routing:rotate'));
});

test('exact service laws count a shared physical failure once and distinguish an independent replica', async () => {
  const { analyzeExactArchitecture } = await analysis;
  const [shared] = analyzeExactArchitecture(readiness(true)).services ?? [];
  const [separate] = analyzeExactArchitecture(readiness(false)).services ?? [];
  assert.ok(shared && separate, 'finite independent host laws must yield exact service estimates');
  close(shared.availability, 0.90);
  close(shared.mttfMs, 90 * hour);
  close(shared.mttrMs, 10 * hour);
  close(separate.availability, 0.99);
  close(separate.mttfMs, 540 * hour);
  close(separate.mttrMs, 5 * hour);
});

test('readiness cannot use a handler on a different input of the same instance', async () => {
  const { analyzeExactArchitecture } = await analysis;
  const model = readiness(false);
  model.types[0].inputs.push({ id: 'probe', event: 'Item' });
  model.workloads[0].target = 'entry.probe';
  const [blocked] = analyzeExactArchitecture(model).services ?? [];
  assert.ok(blocked);
  assert.equal(blocked.availability, 0);
  assert.equal(blocked.mttfMs, null);
  assert.equal(blocked.mttrMs, null);
});

test('invalid behavior state references are rejected at the public API', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = readiness(false);
  model.types[0].states = ['idle', 'warm'];
  model.types[0].initialState = 'idle';
  model.types[0].handlers[0].outcomes[0].nextState = 'absent';
  assert.throws(() => analyzeArchitecture(model), /nextState.*state/i);
});

test('an observation window must be ordered and lie within the experiment', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = readiness(false);
  assert.throws(() => analyzeArchitecture(model, { observationStartMs: 600, observationEndMs: 400 }), /observation/i);
  assert.throws(() => analyzeArchitecture(model, { observationEndMs: 1001 }), /observation/i);
});

test('a capacity calculation accounts for visits and moves the limiting bound downstream', async () => {
  const { capacityBounds } = await analysis;
  assert.equal(typeof capacityBounds, 'function');
  const stage = parallelism => ({ id: 'checkout', parallelism, visits: 1, demandMs: 70 });
  const database = { id: 'database', parallelism: 1, visits: 2, demandMs: 10 };

  const small = capacityBounds([stage(2), database]);
  const large = capacityBounds([stage(4), database]);

  close(small.upperPerSecond, 200 / 7);
  assert.deepEqual(small.limiting, ['checkout']);
  close(large.upperPerSecond, 50);
  assert.deepEqual(large.limiting, ['database']);
});

test('a fixed replica and periodic load sweep exposes a shared database ceiling', async () => {
  const { analyzeSweep } = await analysis;
  assert.equal(typeof analyzeSweep, 'function');
  const worker = forward('Checkout', 20);
  worker.outputs.push({ id: 'reserve', event: 'Item' });
  worker.handlers[0].outcomes[0].emit = ['reserve', 'done'];
  const model = design({
    types: [forward('Gateway'), worker, forward('Store', 20)],
    hosts: ['gateway', 'workA', 'workB', 'database', 'observer'].map(name => host(name)),
    ...zeroTransitNetwork('Item', ...['workA', 'workB'].flatMap(id =>
      [['gateway', id], [id, 'database'], [id, 'observer']])),
    instances: [component('gateway', 'Gateway', 'gateway'), component('checkout', 'Checkout', 'workA'),
      component('database', 'Store', 'database'), component('observer', 'Gateway', 'observer')],
    connections: [link('route', 'gateway.done', 'checkout.take', 'dispatch'),
      link('reserve', 'checkout.reserve', 'database.take', 'call'), link('observe', 'checkout.done', 'observer.take')],
    workloads: [load('gateway.take', 'observer.done')],
    experiment: { horizonMs: 1000, observationStartMs: 100, observationEndMs: 900, replications: 1, seed: 2026 },
  });
  const original = structuredClone(model);

  const result = analyzeSweep(model, {
    workloadId: 'request', replicaCounts: [1, 2], offeredRates: [10, 100], schedule: 'periodic',
    scale: { instanceId: 'checkout', ingressConnectionId: 'route', hosts: ['workB'] },
    targets: { minimumOnTimeFraction: 1, maximumP95Ms: 100, minimumCompletionRateFraction: 0.9 },
  });

  const low = result.rows.find(row => row.replicas === 2 && row.requestsPerSecond === 10);
  const high = result.rows.find(row => row.replicas === 2 && row.requestsPerSecond === 100);
  assert.ok(low && high);
  assert.equal(low.p95Ms, 40);
  assert.equal(low.status, 'meets-targets');
  assert.ok(high.throughputPerSecond <= 50);
  assert.equal(high.status, 'misses-targets');
  assert.ok(high.resources.find(resource => resource.id === 'database').utilization > 0.85);
  assert.deepEqual(model, original);
});

test('a connector binding leads through its executed routing operations to named kernel primitives', async () => {
  const { inspectArchitecture } = await analysis;
  assert.equal(typeof inspectArchitecture, 'function');
  const model = readiness(false);
  const dispatcher = forward('Dispatcher');
  dispatcher.routes = [{ output: 'done', policy: 'round-robin' }];
  model.types.push(dispatcher);
  model.instances[0].type = 'Dispatcher';

  const inspection = inspectArchitecture(model);
  const nodes = new Map(inspection.nodes.map(node => [node.id, node]));
  const link = nodes.get('connection:ea');
  const controller = link.children.map(id => nodes.get(id)).find(node => node.kind === 'routing');
  assert.equal(controller.data.output, 'entry.done');
  assert.ok(controller.data.definition.steps.some(step => step.op === 'rotate'));
  const rotate = controller.children.map(id => nodes.get(id)).find(node => node.title === 'Rotate candidates');
  assert.equal(rotate.kind, 'axiom');
  assert.equal(inspection.model.instances.find(instance => instance.id === 'a').host, 'first');
});
