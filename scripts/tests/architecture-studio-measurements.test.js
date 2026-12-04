// Per-instance waiting, occupancy and rejection causes, and per-connector deliveries, drops and transit times.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');

const port = (id, event = 'Item') => ({ id, event });
const handler = (input, emit, durationMs, extra = {}) => ({ input, ...extra, outcomes: [{ emit, durationMs, probability: 1 }] });
/** A type `Work` with input `take`, output `done`, and one outcome of the given duration. */
const work = (durationMs, extra) => ({ id: 'Work', inputs: [port('take')], outputs: [port('done')], handlers: [handler('take', ['done'], durationMs, extra)] });
const host = (rest = {}) => ({ id: 'device', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...rest });
const workload = (id, target, completion, rest = {}) => ({
  id, target, completion, schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 100, ...rest,
});
const model = parts => ({
  version: 1, title: 'Measurements', types: [work(10)], hosts: [host()], connections: [],
  instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 4 }],
  workloads: [workload('first', 'worker.take', 'worker.done'), workload('second', 'worker.take', 'worker.done')],
  experiment: { horizonMs: 100, replications: 1, seed: 1 }, ...parts,
});

async function simulated(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the measured model is valid');
  return analyzeArchitecture(document).simulated;
}
const instance = (result, id) => result.instances.find(entry => entry.id === id);
const duration = ({ n, minMs, maxMs, meanMs }) => ({ n, minMs, maxMs, meanMs });

test('the second of two simultaneous requests waits for the first on one lane', async () => {
  const worker = instance(await simulated(model({})), 'worker');
  assert.equal(worker.admitted, 2);
  assert.deepEqual(duration(worker.waiting), { n: 2, minMs: 0, maxMs: 10, meanMs: 5 });
  assert.equal(worker.execution.meanMs, 10);
});

test('rejections are counted by cause and add up to the total', async () => {
  const full = instance(await simulated(model({ instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 0 }] })), 'worker');
  assert.deepEqual([full.rejectedBy, full.rejected], [{ queueFull: 1, hostDown: 0, noHandler: 0, componentDown: 0 }, 1]);

  const guarded = instance(await simulated(model({ types: [work(10, { requestClass: 'vip' })], workloads: [workload('plain', 'worker.take', 'worker.done')] })), 'worker');
  assert.deepEqual([guarded.rejectedBy, guarded.rejected], [{ queueFull: 0, hostDown: 0, noHandler: 1, componentDown: 0 }, 1]);

  const down = instance(await simulated(model({ hosts: [host({ mttfMs: 1e-6, mttrMs: 1e9 })],
    workloads: [workload('late', 'worker.take', 'worker.done', { startMs: 5 })] })), 'worker');
  assert.deepEqual([down.rejectedBy, down.rejected], [{ queueFull: 0, hostDown: 1, noHandler: 0, componentDown: 0 }, 1]);
});

test('an instance blocked in a call stays occupied after its own service ends', async () => {
  // Caller: 2 ms of its own service, then a blocking call to a 10 ms callee; one request every 20 ms over 100 ms.
  const caller = { id: 'Caller', inputs: [port('take')], outputs: [port('call')], handlers: [handler('take', ['call'], 2)] };
  const result = await simulated(model({
    types: [caller, work(10)], hosts: [host({ slots: 2 })],
    instances: [{ id: 'caller', type: 'Caller', host: 'device', queue: 4 }, { id: 'callee', type: 'Work', host: 'device', queue: 4 }],
    connections: [{ id: 'rpc', from: 'caller.call', to: 'callee.take', mode: 'call', delayMs: 0 }],
    workloads: [workload('calls', 'caller.take', 'callee.done', { schedule: 'periodic', intervalMs: 20 })],
  }));
  const measured = instance(result, 'caller');
  assert.equal(measured.occupied.meanMs, 2 + 10);
  assert.equal(measured.execution.meanMs, 2);
  assert.equal(measured.occupancy.mean, (2 + 10) / 20);
});

const relay = { id: 'Relay', inputs: [port('take')], outputs: [port('send')], handlers: [handler('take', ['send'], 0)] };
function connected(kind, settings, receivers = ['sink']) {
  return model({
    types: [relay], hosts: [host({ slots: 4 })],
    instances: [{ id: 'source', type: 'Relay', host: 'device', queue: 4 },
      ...receivers.map(id => ({ id, type: 'Relay', host: 'device', queue: 4 }))],
    connectorTypes: [{ id: 'Link', kind, settings,
      roles: [{ ...port('in'), direction: 'input' }, { ...port('out'), direction: 'output' }] }],
    connectorInstances: [{ id: 'link', type: 'Link',
      attachments: [{ role: 'in', endpoint: 'source.send' }, ...receivers.map(id => ({ role: 'out', endpoint: `${id}.take` }))] }],
    workloads: [workload('first', 'source.take', 'sink.send'), workload('second', 'source.take', 'sink.send', { startMs: 1 })],
  });
}

test('a message queue reports deliveries, time in the connector and drops', async () => {
  // Capacity counts the item in transfer. With room for both, each spends its 5 ms delay in the queue.
  const roomy = (await simulated(connected('message-queue', { delayMs: 5, capacity: 2 }))).connectors;
  assert.deepEqual(roomy.map(({ id, delivered, dropped, transit }) => ({ id, delivered, dropped, transit: duration(transit) })),
    [{ id: 'link', delivered: 2, dropped: 0, transit: { n: 2, minMs: 5, maxMs: 5, meanMs: 5 } }]);
  // With room for one, the second offer finds the first still in transfer and is dropped.
  const [tight] = (await simulated(connected('message-queue', { delayMs: 5, capacity: 1 }))).connectors;
  assert.deepEqual([tight.delivered, tight.dropped, tight.transit.n, tight.transit.meanMs], [1, 1, 1, 5]);
});

test('a broadcast connector counts deliveries and has no transit time', async () => {
  const document = connected('broadcast', { delayMs: 0 }, ['sink', 'other']);
  document.workloads.pop();
  assert.deepEqual((await simulated(document)).connectors, [{ id: 'link', delivered: 2, dropped: 0 }]);
});

// Mean latency per run: one sample per run with a completed request that arrived inside the window.
const queued = (schedule, replications, rest = {}, durationMs = 10) => model({
  types: [work(durationMs)],
  workloads: [workload('calls', 'worker.take', 'worker.done', { schedule, intervalMs: 20, untilMs: 1000, ...rest })],
  experiment: { horizonMs: 1000, replications, seed: 7 },
});

test('a deterministic design\'s mean latency per run is exact', async () => {
  const [calls] = (await simulated(queued('periodic', 3))).workloads;
  const { n, mean, low, high } = calls.meanLatency;
  assert.deepEqual([n, low, high], [3, mean, mean]);
  assert.ok(Math.abs(mean - calls.latency.meanMs) < 1e-9, `${mean} equals ${calls.latency.meanMs} up to rounding`);
});

test('a stochastic design\'s estimate spans its runs', async () => {
  const [calls] = (await simulated(queued('poisson', 8))).workloads;
  const { n, mean, low, high } = calls.meanLatency;
  assert.equal(n, 8);
  assert.ok(low < mean && mean < high, `${low} < ${mean} < ${high}`);
  assert.ok(Math.abs(mean - calls.latency.meanMs) <= 0.05 * calls.latency.meanMs, `${mean} is within 5% of ${calls.latency.meanMs}`);
});

test('no completion gives no estimate', async () => {
  // Each request takes longer than the horizon, so none completes.
  const [calls] = (await simulated(queued('periodic', 2, {}, 5000))).workloads;
  assert.ok(calls.arrivals > 0, 'requests arrive');
  assert.equal(calls.latency.n, 0);
  assert.equal('meanLatency' in calls, false);
});
