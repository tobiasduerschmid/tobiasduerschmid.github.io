const assert = require('node:assert/strict');
const test = require('node:test');
const { zeroTransitNetwork } = require('./fixtures/architecture-studio-physical-links');

const analysis = import('../../js/architecture-studio/analysis.mjs');

function host(id, properties = {}) {
  return { id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...properties };
}

function component(id, durationMs, emits = ['done']) {
  return {
    id,
    inputs: [{ id: 'start', event: 'Request' }],
    outputs: emits.map(port => ({ id: port, event: 'Request' })),
    handlers: [{ input: 'start', outcomes: [{ probability: 1, durationMs, emit: emits }] }],
  };
}

function instance(id, type, hostId, queue = 4) {
  return { id, type, host: hostId, queue };
}

function connection(id, from, to, mode = 'queue', delayMs = 0) {
  return { id, from, to, mode, delayMs };
}

function workload(id, target, completion, properties = {}) {
  return {
    id, target, completion, schedule: 'once', startMs: 0,
    intervalMs: null, untilMs: null, deadlineMs: 100, ...properties,
  };
}

function model(properties) {
  return {
    version: 1,
    title: 'Architecture experiment',
    types: [],
    hosts: [],
    instances: [],
    connections: [],
    workloads: [],
    experiment: { horizonMs: 100, replications: 1, seed: 2026 },
    ...properties,
  };
}

function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected} by more than ${tolerance}`);
}

test('exact handler statistics use the authored weights and ignore zero-probability durations', async () => {
  const { analyzeArchitecture } = await analysis;
  const decoder = component('Decoder', 10);
  decoder.handlers[0].outcomes = [
    { probability: 0.9, durationMs: 10, emit: ['done'] },
    { probability: 0.1, durationMs: 15, emit: ['done'] },
    { probability: 0, durationMs: 100, emit: [] },
  ];
  const design = model({
    types: [decoder], hosts: [host('cpu')], instances: [instance('decoder', 'Decoder', 'cpu')],
    workloads: [workload('frame', 'decoder.start', 'decoder.done')],
  });

  const [stats] = analyzeArchitecture(design).exact.handlers;

  assert.equal(stats.minMs, 10);
  assert.equal(stats.maxMs, 15);
  assert.equal(stats.rangeMs, 5);
  assert.equal(stats.meanMs, 10.5);
  near(stats.varianceMs2, 2.25, 1e-12);
  near(stats.jitterMs, 1.5, 1e-12);
});

test('two independent one-or-two millisecond handlers produce the serial latency distribution', async () => {
  const { analyzeArchitecture } = await analysis;
  const stage = component('Stage', 1);
  stage.handlers[0].outcomes = [1, 2].map(durationMs => ({ probability: 0.5, durationMs, emit: ['done'] }));
  const design = model({
    types: [stage], hosts: [host('firstCpu'), host('secondCpu')],
    ...zeroTransitNetwork('Request', ['firstCpu', 'secondCpu']),
    instances: [instance('first', 'Stage', 'firstCpu'), instance('last', 'Stage', 'secondCpu')],
    connections: [connection('next', 'first.done', 'last.start')],
    workloads: [workload('flow', 'first.start', 'last.done', { schedule: 'periodic', intervalMs: 10, untilMs: 10000 })],
    experiment: { horizonMs: 10100, replications: 1, seed: 2026 },
  });

  const { latency } = analyzeArchitecture(design).simulated.workloads[0];

  // Convolution gives masses 1/4, 1/2, 1/4 at 2, 3, and 4 ms.
  assert.equal(latency.n, 1000);
  assert.equal(latency.minMs, 2);
  assert.equal(latency.maxMs, 4);
  assert.equal(latency.rangeMs, 2);
  near(latency.meanMs, 3, 0.12);
  near(latency.jitterMs, Math.sqrt(0.5), 0.08);
});

test('a blocking alert delays archiving while a queued alert allows the archive deadline', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Decoder', 820, ['alert', 'archive']), component('Alert', 1200), component('Archive', 10)],
    hosts: [host('decodeCpu'), host('alertCpu'), host('archiveCpu')],
    ...zeroTransitNetwork('Request', ['decodeCpu', 'alertCpu'], ['decodeCpu', 'archiveCpu']),
    instances: [instance('decoder', 'Decoder', 'decodeCpu'), instance('alert', 'Alert', 'alertCpu'), instance('archive', 'Archive', 'archiveCpu')],
    connections: [connection('notify', 'decoder.alert', 'alert.start', 'call'), connection('write', 'decoder.archive', 'archive.start')],
    workloads: [workload('writeFrame', 'decoder.start', 'archive.done', { deadlineMs: 1200 })],
    experiment: { horizonMs: 2500, replications: 1, seed: 2026 },
  });
  const queued = structuredClone(design);
  queued.connections[0].mode = 'queue';
  queued.connections[0].delayMs = 10;

  const [blockingResult] = analyzeArchitecture(design).simulated.workloads;
  const [queuedResult] = analyzeArchitecture(queued).simulated.workloads;

  assert.equal(blockingResult.latency.meanMs, 820 + 1200 + 10);
  assert.equal(blockingResult.onTime, 0);
  // The queued alert's 10 ms delay is transfer latency; the decoder hands the frame to the archive at once.
  assert.equal(queuedResult.latency.meanMs, 820 + 10);
  assert.equal(queuedResult.onTime, 1);
});

test('a blocking caller releases its processing lane for a callee on the same host', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Caller', 4, ['call', 'done']), component('Callee', 7)], hosts: [host('cpu')],
    instances: [instance('caller', 'Caller', 'cpu'), instance('callee', 'Callee', 'cpu', 0)],
    connections: [connection('invoke', 'caller.call', 'callee.start', 'call')],
    workloads: [workload('boundary', 'caller.start', 'caller.done')],
  });

  const [result] = analyzeArchitecture(design).simulated.workloads;

  assert.equal(result.latency.meanMs, 4 + 7);
});

test('instances sharing one lane contend and a full queue rejects the next arrival', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Slow', 10), component('Fast', 5)], hosts: [host('cpu')],
    instances: [instance('slow', 'Slow', 'cpu'), instance('fast', 'Fast', 'cpu', 1)],
    workloads: [workload('background', 'slow.start', 'slow.done', { deadlineMs: 20 }),
      workload('foreground', 'fast.start', 'fast.done', { schedule: 'periodic', startMs: 1, intervalMs: 1, untilMs: 3, deadlineMs: 20 })],
    experiment: { horizonMs: 30, replications: 1, seed: 2026 },
  });

  const result = analyzeArchitecture(design).simulated;
  const foreground = result.workloads.find(flow => flow.id === 'foreground');

  assert.equal(foreground.arrivals, 2);
  assert.equal(foreground.observed, 1);
  assert.equal(foreground.latency.meanMs, 10 + 5 - 1);
  assert.equal(foreground.deadlineProbability.mean, 0.5);
  assert.equal(result.instances.find(worker => worker.id === 'fast').rejected, 1);
});

test('dispatch uses both idle replicas when a second request arrives during the first', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Router', 0), component('Replica', 20), component('Sink', 0)],
    hosts: [host('front'), host('cpuA'), host('cpuB')],
    ...zeroTransitNetwork('Request', ['front', 'cpuA'], ['front', 'cpuB']),
    instances: [instance('router', 'Router', 'front'), instance('replicaA', 'Replica', 'cpuA', 0),
      instance('replicaB', 'Replica', 'cpuB', 0), instance('sink', 'Sink', 'front')],
    connections: [connection('toA', 'router.done', 'replicaA.start', 'dispatch'),
      connection('toB', 'router.done', 'replicaB.start', 'dispatch'),
      connection('fromA', 'replicaA.done', 'sink.start'), connection('fromB', 'replicaB.done', 'sink.start')],
    workloads: [workload('request', 'router.start', 'sink.done', { schedule: 'periodic', intervalMs: 1, untilMs: 2 })],
  });

  const result = analyzeArchitecture(design).simulated;

  assert.equal(result.workloads[0].observed, 2);
  assert.equal(result.workloads[0].duplicates, 0);
  assert.equal(result.workloads[0].latency.maxMs, 20);
  assert.equal(result.instances.find(worker => worker.id === 'replicaA').execution.n, 1);
  assert.equal(result.instances.find(worker => worker.id === 'replicaB').execution.n, 1);
});

test('fan-out sends to both branches and counts a repeated observation once as a duplicate', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Router', 0), component('Fast', 5), component('Slow', 9), component('Sink', 1)],
    hosts: [host('front'), host('cpuA'), host('cpuB')],
    ...zeroTransitNetwork('Request', ['front', 'cpuA'], ['front', 'cpuB']),
    instances: [instance('router', 'Router', 'front'), instance('fast', 'Fast', 'cpuA'),
      instance('slow', 'Slow', 'cpuB'), instance('sink', 'Sink', 'front')],
    connections: [connection('toA', 'router.done', 'fast.start'), connection('toB', 'router.done', 'slow.start'),
      connection('fromA', 'fast.done', 'sink.start'), connection('fromB', 'slow.done', 'sink.start')],
    workloads: [workload('request', 'router.start', 'sink.done')],
  });

  const [result] = analyzeArchitecture(design).simulated.workloads;

  assert.equal(result.arrivals, 1);
  assert.equal(result.observed, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.latency.meanMs, 5 + 1);
});

test('two stages on a shared host have one fault process and one structural readiness measure', async () => {
  const { analyzeArchitecture } = await analysis;
  const hourMs = 3600000;
  const design = model({
    types: [component('Stage', 1)],
    hosts: [host('shared', { mttfMs: 90 * hourMs, mttrMs: 10 * hourMs })],
    instances: [instance('first', 'Stage', 'shared'), instance('last', 'Stage', 'shared')],
    connections: [connection('next', 'first.done', 'last.start')],
    workloads: [workload('pipeline', 'first.start', 'last.done')],
    experiment: { horizonMs: 90 * hourMs, replications: 48, seed: 2026 },
  });

  const result = analyzeArchitecture(design);
  const [physical] = result.exact.hosts;
  const [pipeline] = result.simulated.workloads;

  assert.equal(physical.availability, 0.9);
  near(physical.survival, Math.exp(-1), 1e-12);
  assert.equal(physical.mttfMs, 90 * hourMs);
  assert.equal(physical.mttrMs, 10 * hourMs);
  near(pipeline.availability.mean, result.simulated.hosts[0].availability.mean, 1e-12);
  near(pipeline.mttfMs.mean / hourMs, 90 * (1 - Math.exp(-1)), 18);
  assert.equal(pipeline.firstFailures + pipeline.censoredFirstFailures, design.experiment.replications);
});

test('host outages interrupt active work, reject new work, and contribute completed repair durations', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 15)], hosts: [host('cpu', { mttfMs: 55, mttrMs: 45 })],
    instances: [instance('job', 'Job', 'cpu')],
    workloads: [workload('request', 'job.start', 'job.done', { schedule: 'periodic', intervalMs: 22, deadlineMs: 16 })],
    experiment: { horizonMs: 2000, replications: 64, seed: 2026 },
  });

  const result = analyzeArchitecture(design).simulated;
  const [service] = result.workloads;
  const [job] = result.instances;

  assert.ok(job.aborted > 0, 'jobs active during a failure should be aborted');
  assert.ok(job.rejected > 0, 'arrivals during outages should be rejected');
  assert.ok(service.onTime > 0 && service.onTime < service.eligible, 'workload should show both service and loss');
  assert.ok(service.repairs > 0, 'recovered outages contribute repair samples');
  assert.ok(service.censoredRepairs > 0, 'outages open at the horizon contribute a censor count');
  near(service.mttrMs, 45, 8);
});

test('a host energy profile of 73 W over two seconds consumes 146 J', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 2000)], hosts: [host('cpu', { idleW: 73 })],
    instances: [instance('job', 'Job', 'cpu')], workloads: [workload('flow', 'job.start', 'job.done', { deadlineMs: 2000 })],
    experiment: { horizonMs: 2000, replications: 1, seed: 2026 },
  });

  const result = analyzeArchitecture(design).simulated;

  assert.equal(result.energyJ.mean, 73 * 2);
  assert.equal(result.hosts[0].energyJ.mean, result.energyJ.mean);
});

test('a shared host counts its idle baseline once and adds busy power for occupied seconds', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 4000)], hosts: [host('cpu', { idleW: 10, activeW: 20 })],
    instances: [instance('worker', 'Job', 'cpu'), instance('unused', 'Job', 'cpu')],
    workloads: [workload('flow', 'worker.start', 'worker.done', { startMs: 6000, deadlineMs: 4000 })],
    experiment: { horizonMs: 10000, replications: 1, seed: 2026 },
  });

  const result = analyzeArchitecture(design).simulated;

  assert.equal(result.energyJ.mean, 6 * 10 + 4 * 30);
});

test('an observation exactly at its deadline and the horizon is on time, while a later arrival is right-censored', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 2)], hosts: [host('cpu')], instances: [instance('job', 'Job', 'cpu')],
    workloads: [workload('atBoundary', 'job.start', 'job.done', { startMs: 8, deadlineMs: 2 }),
      workload('afterBoundary', 'job.start', 'job.done', { startMs: 9, deadlineMs: 2 })],
    experiment: { horizonMs: 10, replications: 1, seed: 2026 },
  });

  const [atBoundary, afterBoundary] = analyzeArchitecture(design).simulated.workloads;

  assert.equal(atBoundary.onTime, 1);
  assert.equal(atBoundary.latency.meanMs, 2);
  assert.equal(afterBoundary.unobserved, 1);
  assert.equal(afterBoundary.rightCensored, 1);
  assert.equal(afterBoundary.deadlineProbability.mean, null);
});

test('a Poisson workload is repeatable for the same seed and reports uncertainty across replications', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 1)], hosts: [host('cpu', { idleW: 5, activeW: 10 })],
    instances: [instance('job', 'Job', 'cpu', 0)],
    workloads: [workload('flow', 'job.start', 'job.done', { schedule: 'poisson', intervalMs: 2, deadlineMs: 1 })],
    experiment: { horizonMs: 2000, replications: 16, seed: 2026 },
  });

  const result = analyzeArchitecture(design);
  const repeated = analyzeArchitecture(design);
  const [flow] = result.simulated.workloads;
  const { energyJ } = result.simulated;

  assert.deepEqual(repeated.trace, result.trace);
  assert.deepEqual(repeated.simulated, result.simulated);
  near(flow.arrivals / 16, 2000 / 2, 80);
  assert.equal(energyJ.n, 16);
  assert.ok(energyJ.low < energyJ.mean && energyJ.mean < energyJ.high);
});

test('guard selection uses the instance state and request class at service time', async () => {
  const { analyzeArchitecture } = await analysis;
  const engine = component('Engine', 2);
  engine.states = ['empty', 'full'];
  engine.initialState = 'empty';
  engine.handlers.push(
    { input: 'start', requestClass: 'urgent', outcomes: [{ probability: 1, durationMs: 5, emit: ['done'], nextState: 'full' }] },
    { input: 'start', requestClass: 'rush', outcomes: [{ probability: 1, durationMs: 15, emit: ['done'] }] },
    { input: 'start', state: 'full', outcomes: [{ probability: 1, durationMs: 8, emit: ['done'] }] },
    { input: 'start', state: 'full', requestClass: 'urgent', outcomes: [{ probability: 1, durationMs: 12, emit: ['done'] }] },
  );
  const design = model({
    types: [engine], hosts: [host('cpu')], instances: [instance('engine', 'Engine', 'cpu')],
    workloads: [
      workload('initial', 'engine.start', 'engine.done', { requestClass: 'urgent' }),
      workload('ordinary', 'engine.start', 'engine.done', { startMs: 20 }),
      workload('urgent', 'engine.start', 'engine.done', { requestClass: 'urgent', startMs: 40 }),
      workload('rush', 'engine.start', 'engine.done', { requestClass: 'rush', startMs: 60 }),
    ],
  });

  const result = analyzeArchitecture(design);

  assert.deepEqual(result.simulated.workloads.map(flow => flow.latency.meanMs), [5, 8, 12, 8]);
});

test('a timer keeps the boundary request and uses a child invocation after completed service', async () => {
  const { analyzeArchitecture } = await analysis;
  const device = component('Device', 5);
  device.inputs.push({ id: 'tick', event: 'Request' });
  device.states = ['ready', 'armed'];
  device.initialState = 'ready';
  device.handlers = [
    { input: 'start', state: 'ready', outcomes: [{ probability: 1, durationMs: 5, emit: [], nextState: 'armed', timers: [{ input: 'tick', delayMs: 7 }] }] },
    { input: 'tick', state: 'armed', outcomes: [{ probability: 1, durationMs: 3, emit: ['done'] }] },
  ];
  const design = model({
    types: [device], hosts: [host('cpu')], instances: [instance('device', 'Device', 'cpu')],
    workloads: [workload('command', 'device.start', 'device.done')],
  });

  const result = analyzeArchitecture(design);
  const arrival = result.trace.find(point => point.event === 'Arrival');
  const output = result.trace.find(point => point.event === 'Output' && point.subject === 'device.done');

  assert.equal(result.simulated.workloads[0].latency.meanMs, 5 + 7 + 3);
  assert.equal(result.simulated.workloads[0].availability.mean, 1);
  assert.ok(arrival.invocation);
  assert.equal(output.request, arrival.request);
  assert.equal(output.parentInvocation, arrival.invocation);
  assert.notEqual(output.invocation, arrival.invocation);
});

test('readiness depends on the nominated input rather than all outputs of its component', async () => {
  const { analyzeArchitecture } = await analysis;
  const device = component('Device', 1);
  device.inputs.push({ id: 'stop', event: 'Request' });
  device.handlers.push({ input: 'stop', outcomes: [{ probability: 1, durationMs: 1, emit: [] }] });
  const design = model({
    types: [device], hosts: [host('cpu')], instances: [instance('device', 'Device', 'cpu')],
    workloads: [workload('open', 'device.start', 'device.done'), workload('closed', 'device.stop', 'device.done')],
  });

  const result = analyzeArchitecture(design);

  assert.deepEqual(result.simulated.workloads.map(flow => flow.availability.mean), [1, 0]);
  assert.equal(result.simulated.workloads[1].missionReliability.mean, null);
});

test('a zero-wait instance admits an arrival at the prior service completion timestamp', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 5)], hosts: [host('cpu')], instances: [instance('job', 'Job', 'cpu', 0)],
    workloads: [workload('flow', 'job.start', 'job.done', { deadlineMs: 5, schedule: 'periodic', intervalMs: 5, untilMs: 10 })],
    experiment: { horizonMs: 10, replications: 1, seed: 2026 },
  });

  const result = analyzeArchitecture(design);

  assert.equal(result.simulated.workloads[0].onTime, 2);
  assert.equal(result.simulated.instances[0].rejected, 0);
});

test('observation-window arrivals retain drain outcomes while throughput and lane use stay inside the window', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 2)], hosts: [host('cpu')], instances: [instance('job', 'Job', 'cpu')],
    workloads: [workload('flow', 'job.start', 'job.done', { deadlineMs: 2, schedule: 'periodic', intervalMs: 4 })],
    experiment: { horizonMs: 16, observationStartMs: 3.5, observationEndMs: 12.5, replications: 1, seed: 2026 },
  });

  const result = analyzeArchitecture(design);
  const [flow] = result.simulated.workloads;

  assert.equal(flow.arrivals, 3);
  assert.equal(flow.onTime, 3);
  assert.equal(flow.latency.p95Ms, 2);
  near(flow.throughputPerSecond.mean, 2 / 0.009, 1e-9);
  near(result.simulated.hosts[0].utilization.mean, (2 + 2 + 0.5) / 9, 1e-9);
});

test('a failed callee cannot satisfy an output-count assertion through a caller reply alone', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Caller', 0, ['call', 'done']), component('Callee', 100)],
    hosts: [host('front'), host('back')],
    ...zeroTransitNetwork('Request', ['front', 'back']),
    instances: [instance('caller', 'Caller', 'front'), instance('callee', 'Callee', 'back', 0)],
    connections: [connection('invoke', 'caller.call', 'callee.start', 'call')],
    workloads: [
      workload('busy', 'callee.start', 'callee.done'),
      workload('checkout', 'caller.start', 'caller.done', { startMs: 1, deadlineMs: 5, assertions: [{ output: 'callee.done', count: 1, withinMs: 5 }] }),
    ],
  });

  const result = analyzeArchitecture(design);
  const checkout = result.simulated.workloads.find(flow => flow.id === 'checkout');
  const rejected = result.trace.find(point => point.event === 'Rejected' && point.subject === 'callee.start');
  const settled = result.trace.find(point => point.event === 'Call failed');

  // The rejected call stops the caller before it emits done, so the checkout is never observed.
  assert.equal(checkout.observed, 0);
  assert.equal(checkout.assertions[0].failed, 1);
  assert.equal(checkout.throughputPerSecond.mean, 0);
  assert.equal(rejected.status, 'rejected');
  assert.deepEqual([settled.subject, settled.status, settled.invocation], ['caller.start', 'failed', rejected.parentInvocation]);
});

function routingDiscriminator(policy, telemetry) {
  const balancer = component('Balancer', 0);
  balancer.routes = [{ output: 'done', policy, telemetry }];
  const worker = component('Worker', 1000);
  worker.handlers.push({ input: 'start', requestClass: 'slow', outcomes: [{ probability: 1, durationMs: 5000, emit: ['done'] }] });
  return model({
    types: [balancer, worker, component('Collector', 0)],
    hosts: [host('front'), host('cpuA'), host('cpuB')],
    ...zeroTransitNetwork('Request', ['front', 'cpuA'], ['front', 'cpuB']),
    instances: [instance('balancer', 'Balancer', 'front'), instance('a', 'Worker', 'cpuA', 1),
      instance('b', 'Worker', 'cpuB', 1), instance('collector', 'Collector', 'front')],
    connections: [connection('chooseA', 'balancer.done', 'a.start', 'dispatch'), connection('chooseB', 'balancer.done', 'b.start', 'dispatch'),
      connection('fromA', 'a.done', 'collector.start'), connection('fromB', 'b.done', 'collector.start')],
    workloads: [
      workload('first', 'balancer.start', 'collector.done', { requestClass: 'slow', deadlineMs: 6000 }),
      workload('second', 'balancer.start', 'collector.done', { startMs: 100, deadlineMs: 6000 }),
      workload('third', 'balancer.start', 'collector.done', { startMs: 2000, deadlineMs: 6000 }),
    ],
    experiment: { horizonMs: 8500, replications: 1, seed: 2026 },
  });
}

test('least outstanding clears the completed worker offer while round robin revisits the busy worker', async () => {
  const { analyzeArchitecture } = await analysis;
  const roundRobin = analyzeArchitecture(routingDiscriminator('round-robin', { kind: 'blind' }));
  const leastOutstanding = analyzeArchitecture(routingDiscriminator('least-outstanding', { kind: 'blind' }));

  assert.deepEqual(roundRobin.simulated.workloads.map(flow => flow.latency.meanMs), [5000, 1000, 4000]);
  assert.deepEqual(leastOutstanding.simulated.workloads.map(flow => flow.latency.meanMs), [5000, 1000, 1000]);
});

test('least outstanding keeps remote work in its ledger until terminal telemetry arrives', async () => {
  const { analyzeArchitecture } = await analysis;
  const result = analyzeArchitecture(routingDiscriminator('least-outstanding', { kind: 'blind', terminalDelayMs: 1500 }));

  assert.equal(result.simulated.workloads.find(flow => flow.id === 'third').latency.meanMs, 4000);
  const decision = result.trace.find(entry => entry.timeMs === 2000 && entry.event === 'Routing decision');
  assert.equal(decision.routing.selected, 'a.start');
  assert.equal(decision.definition, 'route:balancer.done');
  assert.deepEqual(decision.routing.steps.find(step => step.op === 'minimize').scores, [
    { id: 'a.start', value: 1 }, { id: 'b.start', value: 1 },
  ]);
  assert.deepEqual(decision.routing.steps.find(step => step.op === 'first').order, { count: 2, endpoints: ['a.start', 'b.start'] });

  const live = analyzeArchitecture(routingDiscriminator('least-outstanding', { kind: 'blind' }));
  const instant = live.trace.find(entry => entry.timeMs === 2000 && entry.event === 'Routing decision');
  assert.equal(instant.routing.selected, 'b.start');
  assert.equal(instant.routing.steps.find(step => step.op === 'minimize').scores[1].value, 0);
});

test('a delayed sample must arrive and remain fresh before a telemetry-aware target is eligible', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = routingDiscriminator('round-robin', { kind: 'sampled', periodMs: 120, delayMs: 30, maxAgeMs: 60 });
  design.workloads = [
    workload('unsampled', 'balancer.start', 'collector.done', { startMs: 20 }),
    workload('fresh', 'balancer.start', 'collector.done', { startMs: 40 }),
    workload('expired', 'balancer.start', 'collector.done', { startMs: 70 }),
  ];

  const result = analyzeArchitecture(design);

  assert.deepEqual(result.simulated.workloads.map(flow => flow.observed), [0, 1, 0]);
});

test('a stale healthy report can select a failed host, whose admission independently rejects the attempt', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = routingDiscriminator('round-robin', { kind: 'sampled', periodMs: 2000, maxAgeMs: 1000 });
  Object.assign(design.hosts[1], { mttfMs: 5, mttrMs: 1e9 });
  design.workloads = [workload('request', 'balancer.start', 'collector.done', { startMs: 200 })];
  const live = structuredClone(design);
  live.types[0].routes[0].telemetry = { kind: 'live' };

  const sampled = analyzeArchitecture(design);
  const liveResult = analyzeArchitecture(live);
  const decision = sampled.trace.find(point => point.event === 'Routing decision');
  const rejection = sampled.trace.find(point => point.event === 'Rejected' && point.subject === 'a.start');

  assert.equal(sampled.simulated.workloads[0].observed, 0);
  assert.equal(liveResult.simulated.workloads[0].observed, 1);
  assert.equal(decision.subject, 'balancer.done');
  assert.equal(decision.invocation, rejection.invocation);
  assert.ok(decision.definition);
  assert.equal(rejection.definition, 'chooseA');
  assert.equal(rejection.status, 'rejected');
  assert.equal(decision.routing.selectedCandidate.eligible, true);
  assert.deepEqual(decision.routing.selectedCandidate.observation, { kind: 'sampled', measuredAtMs: 0, ageMs: 200 });
});

test('weighted routing explains the actual drawn interval and selected endpoint', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = routingDiscriminator('weighted-random', { kind: 'blind' });
  design.types[0].routes[0].weights = { 'a.start': 3, 'b.start': 1 };
  const run = analyzeArchitecture(design);
  const decisions = run.trace.filter(entry => entry.event === 'Routing decision');
  assert.equal(decisions.length, 3);
  for (const { routing } of decisions) {
    const step = routing.steps.at(-1);
    assert.equal(step.op, 'random');
    assert.equal(step.weighted, true);
    assert.ok(step.draw > 0 && step.draw < 1);
    assert.equal(routing.selected, step.draw < 0.75 ? 'a.start' : 'b.start');
  }
});

test('a deadline recorded before the horizon can leave a longer functional assertion right-censored', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 1)], hosts: [host('cpu')], instances: [instance('job', 'Job', 'cpu')],
    workloads: [workload('flow', 'job.start', 'job.done', { startMs: 8, deadlineMs: 1, assertions: [{ output: 'job.done', count: 1, withinMs: 5 }] })],
    experiment: { horizonMs: 10, replications: 1, seed: 2026 },
  });

  const [flow] = analyzeArchitecture(design).simulated.workloads;

  assert.equal(flow.onTime, 1);
  assert.equal(flow.assertions[0].censored, 1);
  assert.equal(flow.assertions[0].failed, 0);
  assert.equal(flow.successfulDeadlineProbability.mean, null);
});

test('an exact fractional deadline and horizon include the service completion', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 0.2)], hosts: [host('cpu')], instances: [instance('job', 'Job', 'cpu')],
    workloads: [workload('flow', 'job.start', 'job.done', { startMs: 0.1, deadlineMs: 0.2 })],
    experiment: { horizonMs: 0.3, replications: 1, seed: 2026 },
  });

  const [flow] = analyzeArchitecture(design).simulated.workloads;

  assert.equal(flow.eligible, 1);
  assert.equal(flow.onTime, 1);
  near(flow.latency.meanMs, 0.2, 1e-12);
});

function relayBurst(workerCount, separateHosts, spareHosts = []) {
  const decoderHosts = spareHosts.map(id => host(id));
  const instances = [instance('receiver', 'Receiver', 'antenna'), instance('archive', 'Archive', 'archiveCpu')];
  const connections = [];
  for (let worker = 1; worker <= workerCount; worker += 1) {
    const cpu = `decoderCpu${!separateHosts && worker === 4 ? 1 : worker}`;
    if (separateHosts || worker <= 3) decoderHosts.push(host(cpu, { idleW: 10, activeW: 20 }));
    const decoder = `decoder${worker}`;
    instances.push(instance(decoder, 'Decoder', cpu, 1));
    connections.push(connection(`dispatch${worker}`, 'receiver.done', `${decoder}.start`, 'dispatch'));
    connections.push(connection(`archive${worker}`, `${decoder}.done`, 'archive.start'));
  }
  return model({
    types: [component('Receiver', 0), component('Decoder', 820), component('Archive', 10)],
    hosts: [host('antenna'), host('archiveCpu'), ...decoderHosts], instances, connections,
    ...zeroTransitNetwork('Request', ...decoderHosts.flatMap(({ id }) => [['antenna', id], [id, 'archiveCpu']])),
    workloads: [workload('burst', 'receiver.start', 'archive.done', { schedule: 'periodic', intervalMs: 50, untilMs: 200, deadlineMs: 1200 })],
    experiment: { horizonMs: 2000, replications: 1, seed: 2026 },
  });
}

test('a dedicated fourth decoder meets the burst deadline but a fourth replica sharing three lanes cannot', async () => {
  const { analyzeArchitecture } = await analysis;
  const three = analyzeArchitecture(relayBurst(3, true)).simulated;
  const colocated = analyzeArchitecture(relayBurst(4, false)).simulated;
  const dedicated = analyzeArchitecture(relayBurst(4, true)).simulated;

  assert.equal(three.workloads[0].onTime, 3);
  assert.equal(three.workloads[0].latency.meanMs, (3 * 830 + 1500) / 4);
  assert.equal(colocated.workloads[0].latency.p95Ms, 1500);
  assert.equal(dedicated.workloads[0].onTime, 4);
  assert.equal(dedicated.workloads[0].latency.maxMs, 830);
  near(three.energyJ.mean, 3 * 10 * 2 + 20 * 4 * 0.82, 1e-12);
  near(dedicated.energyJ.mean, 4 * 10 * 2 + 20 * 4 * 0.82, 1e-12);
});

test('a sweep with an existing dispatch pool adds only the replicas needed for each total', async () => {
  const { analyzeSweep } = await analysis;
  const design = relayBurst(3, true, ['decoderCpu4']);

  const { rows } = analyzeSweep(design, {
    workloadId: 'burst', replicaCounts: [3, 4], offeredRates: [20], schedule: 'periodic',
    scale: { instanceId: 'decoder1', ingressConnectionId: 'dispatch1', hosts: ['decoderCpu4'] },
    experiment: { observationEndMs: 200 },
    targets: { minimumOnTimeFraction: 0.99 },
  });

  assert.deepEqual(rows.map(row => [row.replicas, row.p95Ms, row.onTimeFraction, row.status]), [
    [3, 1500, 0.75, 'misses-targets'], [4, 830, 1, 'meets-targets'],
  ]);
});

test('a sweep refuses to label a retained dispatch pool with a smaller replica count', async () => {
  const { analyzeSweep } = await analysis;

  assert.throws(() => analyzeSweep(relayBurst(3, true), {
    workloadId: 'burst', replicaCounts: [1], offeredRates: [20], schedule: 'periodic',
    scale: { instanceId: 'decoder1', ingressConnectionId: 'dispatch1', hosts: [] },
  }), /already has 3 replicas.*remov/i);
});

test('a sweep does not count fan-out recipients as interchangeable replicas', async () => {
  const { analyzeSweep } = await analysis;
  const design = relayBurst(2, true);
  for (const link of design.connections.filter(link => link.from === 'receiver.done')) link.mode = 'queue';

  assert.throws(() => analyzeSweep(design, {
    workloadId: 'burst', replicaCounts: [1], offeredRates: [20], schedule: 'periodic',
    scale: { instanceId: 'decoder1', ingressConnectionId: 'dispatch1', hosts: [] },
  }), /single-delivery ingress/i);
});

test('a timer created before a host failure cannot execute on the repaired instance', async () => {
  const { analyzeArchitecture } = await analysis;
  const timer = component('Timer', 0);
  timer.inputs.push({ id: 'tick', event: 'Request' });
  timer.handlers[0].outcomes[0].emit = [];
  timer.handlers[0].outcomes[0].timers = [{ input: 'tick', delayMs: 100 }];
  timer.handlers.push({ input: 'tick', outcomes: [{ probability: 1, durationMs: 0, emit: ['done'] }] });
  const design = model({
    types: [timer], hosts: [host('cpu', { mttfMs: 5, mttrMs: 2 })],
    instances: [instance('timer', 'Timer', 'cpu')],
    workloads: [workload('command', 'timer.start', 'timer.done', { deadlineMs: 110 })],
    experiment: { horizonMs: 120, replications: 1, seed: 2026 },
  });

  const result = analyzeArchitecture(design);
  const scheduled = result.trace.find(point => point.event === 'Timer scheduled');
  const aborted = result.trace.find(point => point.subject === 'timer.tick' && point.status === 'aborted');

  assert.equal(result.simulated.workloads[0].observed, 0);
  assert.equal(aborted.invocation, scheduled.invocation);
  assert.equal(aborted.timeMs, 100);
  assert.ok(result.trace.some(point => point.event === 'Host repaired' && point.timeMs < aborted.timeMs));
});

test('deadline probability weights every eligible request across unequal Poisson runs', async () => {
  const { analyzeArchitecture } = await analysis;
  const design = model({
    types: [component('Job', 10)], hosts: [host('cpu')], instances: [instance('job', 'Job', 'cpu', 0)],
    workloads: [workload('work', 'job.start', 'job.done', { schedule: 'poisson', intervalMs: 5, untilMs: 20, deadlineMs: 10 })],
    experiment: { horizonMs: 40, replications: 4, seed: 1 },
  });

  const [flow] = analyzeArchitecture(design).simulated.workloads;

  // Pooled over the four runs (a ratio of sums), not an average of per-run shares.
  assert.ok(flow.onTime > 0 && flow.onTime < flow.eligible, 'some requests are late and some on time');
  assert.equal(flow.successfulEligible, flow.eligible);
  assert.equal(flow.successfulOnTime, flow.onTime);
  assert.equal(flow.successfulDeadlineProbability.mean, flow.successfulOnTime / flow.successfulEligible);
  assert.equal(flow.deadlineProbability.mean, flow.onTime / flow.eligible);
  assert.equal(flow.deadlineProbability.n, 4);
  assert.ok(flow.deadlineProbability.low !== null && flow.deadlineProbability.low >= 0);
  assert.ok(flow.deadlineProbability.high !== null && flow.deadlineProbability.high <= 1);
});

test('whole-run and observation-window energy have independent integration windows', async () => {
  const { analyzeArchitecture, analyzeSweep } = await analysis;
  const design = model({
    types: [component('Job', 1)], hosts: [host('cpu', { idleW: 10 })],
    instances: [instance('job', 'Job', 'cpu')],
    workloads: [workload('flow', 'job.start', 'job.done', { startMs: 200, deadlineMs: 10 })],
    experiment: { horizonMs: 1000, observationStartMs: 200, observationEndMs: 400, replications: 1, seed: 1 },
  });

  const { simulated } = analyzeArchitecture(design);
  const [sweep] = analyzeSweep(design, { workloadId: 'flow', replicaCounts: [1], offeredRates: [10], schedule: 'periodic' }).rows;

  assert.equal(simulated.energyJ.mean, 10);
  assert.equal(simulated.observedWindowEnergyJ.mean, 2);
  assert.equal(simulated.hosts[0].observedWindowEnergyJ.mean, 2);
  assert.equal(sweep.energyJ, 10);
  assert.equal(sweep.observedWindowEnergyJ, 2);
});

test('a lucky stochastic sweep run leaves the target unresolved while a deterministic success supports feasibility', async () => {
  const { analyzeSweep } = await analysis;
  // Almost every draw takes 1 ms, so the single sampled run meets the 1 ms deadline under any random stream.
  const job = component('Job', 1);
  job.handlers[0].outcomes = [[1, 0.999], [2, 0.001]].map(([durationMs, probability]) => ({ probability, durationMs, emit: ['done'] }));
  const stochastic = model({
    types: [job], hosts: [host('cpu')], instances: [instance('job', 'Job', 'cpu', 0)],
    workloads: [workload('flow', 'job.start', 'job.done', { deadlineMs: 1 })],
    experiment: { horizonMs: 2, replications: 1, seed: 2 },
  });
  const deterministic = { ...stochastic, types: [component('Job', 1)] };
  const grid = { workloadId: 'flow', replicaCounts: [1], offeredRates: [10], schedule: 'periodic',
    targets: { minimumOnTimeFraction: 0.99, maximumP95Ms: 1 } };

  const expected = analyzeSweep(deterministic, grid);
  const sampled = analyzeSweep(stochastic, grid);

  assert.equal(sampled.rows[0].onTimeFraction, 1);
  assert.equal(sampled.rows[0].p95Ms, 1);
  assert.equal(sampled.rows[0].p95Evidence, 'observed-only');
  assert.equal(sampled.rows[0].status, 'unresolved');
  assert.equal(sampled.envelope[0].largestObservedRate, null);
  assert.equal(expected.rows[0].p95Evidence, 'deterministic');
  assert.equal(expected.rows[0].status, 'meets-targets');
  assert.equal(expected.envelope[0].largestObservedRate, 10);
});
