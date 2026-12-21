// A component's life cycle: crashes drawn from its mean time to failure, startup after a host repair, rejections while
// a component is down, and the measurements of uptime and time to repair. No watchdog restarts anything here.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');
const oracleModels = readFileSync(path.join(__dirname, 'fixtures/architecture-studio-queueing-oracles.jsonl'), 'utf8')
  .trim().split('\n').map(line => JSON.parse(line)).filter(line => line.model);

const port = (id, event = 'Item') => ({ id, event });
/** A type with input `take` and output `done`, `durationMs` of work, emitting `emit` in order. */
const type = (id, durationMs, emit = ['done'], outputs = ['done']) => ({
  id, inputs: [port('take')], outputs: outputs.map(output => port(output)),
  handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs, emit }] }],
});
const host = (rest = {}) => ({ id: 'device', slots: 4, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...rest });
const periodic = (target, completion, rest = {}) => ({
  id: 'jobs', target, completion, schedule: 'periodic', startMs: 0, intervalMs: 100, untilMs: null, deadlineMs: 1000, ...rest,
});
/** One component `worker` on `device`, fed by a periodic workload every 100 ms. */
const single = ({ worker = {}, device = {}, horizonMs = 60000, replications = 1, workload = {} } = {}) => ({
  version: 1, title: 'Life cycle', types: [type('Work', 10)], hosts: [host(device)], connections: [],
  instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 8, ...worker }],
  workloads: [periodic('worker.take', 'worker.done', workload)],
  experiment: { horizonMs, replications, seed: 7 },
});

async function analyzed(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the model is valid for a run');
  return analyzeArchitecture(document);
}
const instance = (result, id) => result.simulated.instances.find(entry => entry.id === id);
const conserves = ({ arrivals, observed, lost, pending }) => assert.equal(arrivals, observed + lost + pending, 'every arrival ends once');

test('absent and default values give the same result', async () => {
  const { analyzeArchitecture } = await engine;
  for (const { id, model } of oracleModels) {
    const defaults = structuredClone(model);
    for (const occurrence of defaults.instances) Object.assign(occurrence, { mttfMs: null, startupMs: 0 });
    assert.deepEqual(analyzeArchitecture(defaults), analyzeArchitecture(model), `oracle ${id}`);
  }
});

test('a crashed component that nobody watches never serves again', async () => {
  const result = await analyzed(single({ worker: { mttfMs: 1000 }, replications: 4 }));
  const { availability, rejectedBy } = instance(result, 'worker');
  assert.equal(availability.failures, 4);
  assert.equal(availability.openOutages, 4);
  assert.equal(availability.repair.n, 0);
  assert.ok(availability.uptime.mean < 1);
  assert.ok(rejectedBy.componentDown > 0);
  conserves(result.simulated.workloads[0]);
});

test('a repaired host\'s components need their startup time', async () => {
  const result = await analyzed(single({ worker: { startupMs: 300 }, device: { mttfMs: 5000, mttrMs: 500 }, horizonMs: 600000 }));
  const { repair, hostWait, startup, detect } = instance(result, 'worker').availability;
  assert.ok(repair.n > 0);
  assert.equal(startup.minMs, 300);
  assert.equal(detect.maxMs, 0);
  assert.ok(Math.abs(repair.meanMs - (hostWait.meanMs + startup.meanMs)) < 1e-6);
});

test('a live dispatch does not send to a crashed target', async () => {
  const balancer = { ...type('Balancer', 0), routes: [{ output: 'done', policy: 'round-robin', telemetry: { kind: 'live' } }] };
  const result = await analyzed({
    version: 1, title: 'Live dispatch', types: [balancer, type('Work', 10), type('Sink', 0)], hosts: [host()],
    instances: [{ id: 'balancer', type: 'Balancer', host: 'device', queue: 8 },
      { id: 'fragile', type: 'Work', host: 'device', queue: 8, mttfMs: 2000 },
      { id: 'sturdy', type: 'Work', host: 'device', queue: 8 }, { id: 'sink', type: 'Sink', host: 'device', queue: 8 }],
    connections: [{ id: 'toFragile', from: 'balancer.done', to: 'fragile.take', mode: 'dispatch', delayMs: 0 },
      { id: 'toSturdy', from: 'balancer.done', to: 'sturdy.take', mode: 'dispatch', delayMs: 0 },
      { id: 'fromFragile', from: 'fragile.done', to: 'sink.take', mode: 'queue', delayMs: 0 },
      { id: 'fromSturdy', from: 'sturdy.done', to: 'sink.take', mode: 'queue', delayMs: 0 }],
    workloads: [periodic('balancer.take', 'sink.done')],
    experiment: { horizonMs: 60000, replications: 1, seed: 7 },
  });
  const crashedAt = result.availabilityTimeline.rows.find(row => row.id === 'fragile').intervals[0].toMs;
  assert.ok(crashedAt < 50000, 'the fragile worker crashes inside the run');
  assert.equal(instance(result, 'fragile').rejectedBy.componentDown, 0);
  // At most the request the fragile worker held when it crashed is lost; every later one goes to the sturdy worker.
  const jobs = result.simulated.workloads[0];
  assert.ok(jobs.lost <= 1);
  assert.ok(instance(result, 'sturdy').execution.n >= Math.floor((60000 - crashedAt) / 100) - 1);
  conserves(jobs);
});

test('a blocking call to a crashed callee fails the caller', async () => {
  // A request at time a completes at a + 10 when the callee serves throughout; later ones fail with the call.
  const horizonMs = 20000;
  const result = await analyzed({
    version: 1, title: 'Blocking call', types: [type('Caller', 0, ['call', 'done'], ['call', 'done']), type('Work', 10)], hosts: [host()],
    instances: [{ id: 'caller', type: 'Caller', host: 'device', queue: 8 }, { id: 'callee', type: 'Work', host: 'device', queue: 8, mttfMs: 1000 }],
    connections: [{ id: 'rpc', from: 'caller.call', to: 'callee.take', mode: 'call', delayMs: 0 }],
    workloads: [periodic('caller.take', 'caller.done')],
    experiment: { horizonMs, replications: 1, seed: 7 },
  });
  const crashedAt = result.availabilityTimeline.rows.find(row => row.id === 'callee').intervals[0].toMs;
  const jobs = result.simulated.workloads[0];
  assert.equal(jobs.observed, Math.floor((crashedAt - 10) / 100) + 1);
  assert.equal(jobs.lost, jobs.arrivals - jobs.observed);
  assert.ok(result.trace.some(entry => entry.event === 'Call failed' && entry.timeMs >= crashedAt)
    || result.traceTruncated, 'the trace shows the failed call when it reaches the crash');
  conserves(jobs);
});

test('readiness needs serving components', async () => {
  const result = await analyzed(single({ worker: { mttfMs: 1000 }, horizonMs: 20000 }));
  const [jobs] = result.simulated.workloads;
  assert.ok(jobs.availability.mean < 1);
  assert.ok(jobs.firstFailures > 0);
});

test('exact laws cover host failures only', async () => {
  const onPath = await analyzed(single({ worker: { mttfMs: 1000 }, device: { mttfMs: 50000, mttrMs: 500 }, horizonMs: 2000 }));
  assert.equal(onPath.exact.services[0].status, 'covers-host-failures-only');
  assert.equal(onPath.exact.services[0].availability, null);

  const bystander = single({ device: { mttfMs: 50000, mttrMs: 500 }, horizonMs: 2000 });
  bystander.instances.push({ id: 'bystander', type: 'Work', host: 'device', queue: 8, mttfMs: 1000 });
  const offPath = await analyzed(bystander);
  assert.equal(offPath.exact.services[0].status, 'calculated');
  assert.ok(Math.abs(offPath.exact.services[0].availability - 50000 / 50500) < 1e-12);
});

test('the timeline covers the run', async () => {
  const result = await analyzed(single({ worker: { mttfMs: 1000 }, replications: 4 }));
  const { horizonMs, rows } = result.availabilityTimeline;
  assert.equal(horizonMs, 60000);
  const { intervals } = rows.find(row => row.id === 'worker');
  assert.equal(intervals[0].fromMs, 0);
  for (let index = 1; index < intervals.length; index += 1) assert.equal(intervals[index].fromMs, intervals[index - 1].toMs);
  assert.equal(intervals.at(-1).toMs, 60000);
  assert.equal(intervals.at(-1).state, 'failed');
});

test('only a crash time makes a run stochastic', async () => {
  assert.equal((await analyzed(single({ worker: { mttfMs: 1000 }, horizonMs: 2000 }))).stochastic, true);
  assert.equal((await analyzed(single({ horizonMs: 2000 }))).stochastic, false);
});

// ---- A warm spare's life cycle: standing by, taking over, and standing by again on return ----

const { build } = require('esbuild');

async function lifecycleModule() {
  const result = await build({
    entryPoints: [path.join(__dirname, '../../js/architecture-studio/component-lifecycle.ts')],
    bundle: true, format: 'esm', logLevel: 'silent', write: false,
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}

const ms = value => value * 1e6;
/** A window over the whole run of 100 ms. */
const fullWindow = { start: 0, end: ms(100), contains: time => time >= 0 && time < ms(100),
  overlap: (from, to) => Math.max(0, Math.min(ms(100), to) - Math.max(0, from)) };

async function spareLifecycle(options) {
  const { AvailabilityMeasurements, ComponentLifecycle } = await lifecycleModule();
  const measured = new AvailabilityMeasurements();
  return { measured, lifecycle: new ComponentLifecycle(measured, fullWindow, { timeline: true, ...options }) };
}

test('a member standing by is neither up nor down', async () => {
  const { measured, lifecycle } = await spareLifecycle({ standby: true });
  lifecycle.finish(ms(100));
  assert.deepEqual(lifecycle.timeline().intervals, [{ state: 'standby', fromMs: 0, toMs: 100 }]);
  assert.equal(measured.uptime.durations().meanMs, 0);
  assert.equal(measured.failures, 0);
});

test('a member that takes over serves after its startup time', async () => {
  const { lifecycle } = await spareLifecycle({ standby: true });
  lifecycle.takeOver(ms(40), ms(10));
  lifecycle.started(ms(50));
  lifecycle.finish(ms(100));
  assert.deepEqual(lifecycle.timeline().intervals, [
    { state: 'standby', fromMs: 0, toMs: 40 }, { state: 'starting', fromMs: 40, toMs: 50 }, { state: 'serving', fromMs: 50, toMs: 100 },
  ]);
});

test('a member off duty stands by when its host comes back, and a restart leaves it standing by', async () => {
  const { lifecycle } = await spareLifecycle({});
  lifecycle.hostFailed(ms(20));
  lifecycle.standBy(ms(30));
  lifecycle.hostRepaired(ms(50), 0);
  assert.equal(lifecycle.phase, 'standby');
  assert.equal(lifecycle.restart(ms(60), 0), 'ignored');
  lifecycle.finish(ms(100));
  assert.deepEqual(lifecycle.timeline().intervals, [
    { state: 'serving', fromMs: 0, toMs: 20 }, { state: 'host-down', fromMs: 20, toMs: 50 }, { state: 'standby', fromMs: 50, toMs: 100 },
  ]);
});
