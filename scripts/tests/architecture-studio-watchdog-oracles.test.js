// Watchdog oracles: a watchdog's detection time, its mistakes and its cost, checked against the closed forms of the
// design's section 4 on designs small enough to reason about by hand. Every design comes from `watchedDesign`.
const assert = require('node:assert/strict');
const test = require('node:test');
const { watchedDesign } = require('./helpers/architecture-studio-watch-models.js');

const engine = import('../../js/architecture-studio/analysis.mjs');

async function analyzed(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the model is valid for a run');
  return analyzeArchitecture(document);
}

const instance = (result, id) => result.simulated.instances.find(entry => entry.id === id);
const theWatch = result => result.simulated.watchdogs[0].watches[0];
const timelineRow = (result, id) => result.availabilityTimeline.rows.find(row => row.id === id).intervals;
const conserves = ({ arrivals, observed, lost, pending }) => assert.equal(arrivals, observed + lost + pending, 'every arrival ends once');
const within = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${message}: ${actual} is not within ${tolerance} of ${expected}`);

/** A crashing worker under each method, long enough for hundreds of crashes; shared by the bound and repair tests. */
const crashingRuns = {};
function crashing(method) {
  crashingRuns[method] ??= analyzed(watchedDesign({ method, mttfMs: 5000, startupMs: 300, horizonMs: 600000, replications: 4 }));
  return crashingRuns[method];
}

test('ping/echo detects inside its bounds', async () => {
  const watch = theWatch(await crashing('ping-echo'));
  // T − t − a = 200 − 10 − 5 and P + T = 1000 + 200.
  assert.deepEqual(watch.expected, { minMs: 185, maxMs: 1200 });
  assert.ok(watch.detection.n >= 300, `${watch.detection.n} detections`);
  assert.equal(watch.detected, watch.detection.n);
  assert.ok(watch.detection.minMs > 185, `fastest detection ${watch.detection.minMs} ms`);
  assert.ok(watch.detection.maxMs <= 1200, `slowest detection ${watch.detection.maxMs} ms`);
  assert.equal(watch.unnecessaryRestarts, 0);
  assert.equal(watch.wrongSuspicions, 0);
});

test('heartbeat detects inside its bounds', async () => {
  const watch = theWatch(await crashing('heartbeat'));
  // T + t − P = 2000 + 10 − 1000 and T + t = 2000 + 10.
  assert.deepEqual(watch.expected, { minMs: 1010, maxMs: 2010 });
  assert.ok(watch.detection.n >= 300, `${watch.detection.n} detections`);
  assert.ok(watch.detection.minMs > 1010, `fastest detection ${watch.detection.minMs} ms`);
  assert.ok(watch.detection.maxMs <= 2010, `slowest detection ${watch.detection.maxMs} ms`);
  assert.equal(watch.unnecessaryRestarts, 0);
  assert.equal(watch.wrongSuspicions, 0);
});

test('time to repair is detection plus startup', async () => {
  for (const method of ['ping-echo', 'heartbeat']) {
    const result = await crashing(method);
    const { repair, detect, startup, hostWait, openOutages } = instance(result, 'worker').availability;
    within(repair.meanMs, detect.meanMs + startup.meanMs, 1e-6, `${method}: repair is detection plus startup`);
    assert.equal(startup.minMs, 300, method);
    assert.equal(startup.maxMs, 300, method);
    assert.equal(hostWait.maxMs, 0, method);
    assert.ok(openOutages <= 4, `${method}: at most one open outage per run`);
    // Each crash is detected once, or is still undetected when the run ends.
    const { detected, undetectedAtEnd } = theWatch(result);
    assert.equal(detected + undetectedAtEnd, instance(result, 'worker').availability.failures, method);
  }
});

test('uptime follows the renewal formula', async () => {
  for (const method of ['ping-echo', 'heartbeat']) {
    const { uptime, repair } = instance(await crashing(method), 'worker').availability;
    within(uptime.mean, 5000 / (5000 + repair.meanMs), 0.03, `${method}: MTTF / (MTTF + MTTR)`);
  }
});

test('a timeout shorter than the round trip misses every check', async () => {
  // 150 ms there, 5 ms to answer and 150 ms back is longer than the 200 ms timeout.
  const watch = theWatch(await analyzed(watchedDesign({ delayMs: 150, replyDelayMs: 150 })));
  assert.ok(watch.checksSent > 0);
  assert.equal(watch.checksAnswered, 0);
  assert.equal(watch.checksMissed, watch.checksSent);
  assert.ok(watch.unnecessaryRestarts > 0);
});

test('an echo that arrives exactly at the timeout is in time', async () => {
  // 100 ms there, 5 ms to answer and 95 ms back is exactly the 200 ms timeout.
  const onTime = theWatch(await analyzed(watchedDesign({ delayMs: 100, replyDelayMs: 95, echoMs: 5 })));
  assert.ok(onTime.checksSent > 0);
  assert.equal(onTime.checksMissed, 0);
  assert.equal(onTime.checksAnswered, onTime.checksSent);
  // One nanosecond later is late.
  const late = theWatch(await analyzed(watchedDesign({ delayMs: 100, replyDelayMs: 95.000001, echoMs: 5 })));
  assert.equal(late.checksAnswered, 0);
  assert.equal(late.checksMissed, late.checksSent);
});

test('heartbeats are counted', async () => {
  const result = await analyzed(watchedDesign({ method: 'heartbeat', horizonMs: 10500 }));
  const watch = theWatch(result);
  // One heartbeat when the worker begins serving at 0 ms and one every 1000 ms up to 10000 ms.
  assert.equal(watch.checksSent, 11);
  assert.equal(watch.checksAnswered, 11);
  within(result.simulated.watchdogs[0].messagesPerSecond.mean, 11 / 10.5, 1e-9, 'heartbeats per second');
});

test('report only never restarts', async () => {
  const result = await analyzed(watchedDesign({ onFailure: 'report', mttfMs: 5000, horizonMs: 60000 }));
  const watch = theWatch(result);
  const { failures, openOutages, repair } = instance(result, 'worker').availability;
  assert.ok(watch.detected >= 1);
  assert.equal(failures, 1);
  assert.equal(openOutages, 1);
  assert.equal(repair.n, 0);
  assert.equal(watch.unnecessaryRestarts, 0);
});

test('report only counts wrong suspicions', async () => {
  const result = await analyzed(watchedDesign({ onFailure: 'report', delayMs: 150, replyDelayMs: 150 }));
  const watch = theWatch(result);
  assert.ok(watch.wrongSuspicions > 0);
  assert.ok(watch.wrongSuspicionMs > 0);
  assert.equal(watch.unnecessaryRestarts, 0);
  assert.equal(instance(result, 'worker').availability.unnecessaryRestarts, 0);
});

test('no check during the grace period', async () => {
  // Without a grace period the ping of the round just before the worker serves again would be rejected, judged after it
  // serves, and restart it once more.
  const result = await analyzed(watchedDesign({ mttfMs: 5000, startupMs: 5000, horizonMs: 600000 }));
  const watch = theWatch(result);
  assert.ok(watch.detected > 10);
  assert.equal(watch.unnecessaryRestarts, 0);
  assert.equal(watch.wrongSuspicions, 0);
});

test('a watchdog that was down detects on its return', async () => {
  for (const method of ['ping-echo', 'heartbeat']) {
    const result = await analyzed(watchedDesign({ method, monitorHost: { mttfMs: 20000, mttrMs: 5000 }, mttfMs: 8000, startupMs: 300,
      horizonMs: 600000 }));
    const { failures, repair, openOutages } = instance(result, 'worker').availability;
    assert.equal(repair.n + openOutages, failures, `${method}: each outage is counted once`);
    // Ping/echo: P + T = 1200 ms; heartbeat: T + t = 2010 ms.
    const bound = theWatch(result).expected.maxMs;
    const worker = timelineRow(result, 'worker');
    const monitor = timelineRow(result, 'monitor');
    const restarts = result.availabilityTimeline.marks.filter(mark => mark.kind === 'restart' && mark.component === 'worker');
    assert.ok(restarts.length > 0, method);
    let afterReturn = 0;
    for (const mark of restarts) {
      const failed = worker.find(interval => interval.state === 'failed' && interval.toMs === mark.timeMs);
      assert.ok(failed, `${method}: the restart at ${mark.timeMs} ms ends a failed interval`);
      if (mark.timeMs - failed.fromMs <= bound) continue;
      const absent = monitor.filter(interval => interval.state !== 'serving' && interval.fromMs < mark.timeMs && interval.toMs > failed.fromMs);
      assert.ok(absent.length > 0, `${method}: the restart at ${mark.timeMs} ms came late although monitor served`);
      const back = Math.max(...absent.map(interval => interval.toMs));
      assert.ok(mark.timeMs - back <= bound, `${method}: the restart at ${mark.timeMs} ms came ${mark.timeMs - back} ms after monitor returned`);
      afterReturn += 1;
    }
    assert.ok(afterReturn > 0, `${method}: some crash happened while monitor was down`);
  }
});

test('a restart cannot revive a component on a down host', async () => {
  const design = watchedDesign({ monitorHost: { mttfMs: null, mttrMs: null }, horizonMs: 600000 });
  Object.assign(design.hosts.find(host => host.id === 'Machine'), { mttfMs: 20000, mttrMs: 3000 });
  const result = await analyzed(design);
  const { hostWait, repair, detect, startup } = instance(result, 'worker').availability;
  assert.ok(hostWait.maxMs > 0);
  // Every outage is the host's: it ends when the host is repaired, not when the watchdog decides.
  within(repair.meanMs, hostWait.meanMs, 1e-6, 'repair is the wait for the host');
  assert.equal(detect.maxMs, 0);
  assert.equal(startup.maxMs, 0);
  const hostDown = timelineRow(result, 'worker').filter(interval => interval.state === 'host-down');
  const duringOutage = result.availabilityTimeline.marks.filter(mark =>
    hostDown.some(interval => interval.fromMs < mark.timeMs && mark.timeMs < interval.toMs));
  assert.ok(duringOutage.length > 0, 'the watchdog suspected the worker while its host was down');
  assert.deepEqual(new Set(duringOutage.map(mark => mark.kind)), new Set(['suspect']), 'no restart and no unnecessary restart');
});

test('monitoring leaves workloads alone', async () => {
  const watched = watchedDesign({ workload: true });
  const alone = structuredClone(watched);
  alone.instances = alone.instances.filter(occurrence => occurrence.id !== 'monitor');
  alone.connectorInstances = [];
  const [withWatchdog, without] = await Promise.all([analyzed(watched), analyzed(alone)]);
  assert.ok(theWatch(withWatchdog).checksAnswered > 0, 'the watchdog ran');
  assert.deepEqual(withWatchdog.simulated.workloads, without.simulated.workloads);
  conserves(withWatchdog.simulated.workloads[0]);
});

test('pings are measured apart from requests', async () => {
  const result = await analyzed(watchedDesign({ workload: true }));
  const worker = instance(result, 'worker');
  const [jobs] = result.simulated.workloads;
  assert.ok(theWatch(result).checksAnswered > 0);
  assert.equal(worker.monitoring.pingsAnswered, theWatch(result).checksAnswered);
  assert.equal(worker.admitted, jobs.arrivals);
  assert.equal(worker.execution.n, jobs.observed);
  assert.equal(worker.rejected, 0);

  // Without a workload the worker only answers 11 pings of 5 ms each in 10.5 s, and that occupies it.
  const idle = instance(await analyzed(watchedDesign({ echoMs: 5 })), 'worker');
  assert.equal(idle.execution.n, 0);
  assert.equal(idle.monitoring.pingsAnswered, 11);
  within(idle.monitoring.share.mean, 55 / 10500, 1e-9, 'share of time answering pings');
  within(idle.occupancy.mean, 55 / 10500, 1e-9, 'occupancy includes the pings');
});

test('a hopeless timeout still finishes', async () => {
  const result = await analyzed(watchedDesign({ link: { latencyMs: 600 }, horizonMs: 600000 }));
  const watch = theWatch(result);
  assert.ok(watch.checksSent > 0);
  assert.equal(watch.checksAnswered, 0);
  assert.ok(result.availabilityTimeline.omitted > 0);
});

// ---- A warm spare standing by, seen by a heartbeat watchdog through a fake environment ----

const path = require('node:path');
const { build } = require('esbuild');

async function watchdogModule() {
  const result = await build({
    entryPoints: [path.join(__dirname, '../../js/architecture-studio/watchdog-runtime.ts')],
    bundle: true, format: 'esm', logLevel: 'silent', write: false,
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}

const ms = value => value * 1e6;

/**
 * A heartbeat watchdog `monitor` (every 1000 ms, timeout 2000 ms, restart) watching `spare`, whose state `condition`
 * sets, in an environment whose messages arrive at once. `runUntil(ms)` runs the events up to that time.
 */
async function spareUnderHeartbeat() {
  const { WatchdogRuntime, watchdogMeasurements } = await watchdogModule();
  const plan = { watchdog: 'monitor', delayMs: 0, replyDelayMs: 0,
    watch: { method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, onFailure: 'restart', input: 'heartbeat' },
    watched: [{ component: 'spare', heartbeat: { from: 'spare.heartbeat', to: 'monitor.heartbeat' } }] };
  const measurements = watchdogMeasurements([plan], []);
  const events = [];
  let now = 0;
  let sequence = 0;
  const world = { condition: { state: 'standing-by' }, suspected: [] };
  const env = {
    now: () => now,
    schedule: (delay, _kind, action) => events.push({ at: now + delay, order: sequence++, action }),
    inWindow: () => true,
    condition: () => world.condition,
    startupOf: () => ms(300),
    restart: () => 'ignored',
    carry: (_source, _target, _delay, arrive) => { arrive(); return 128; },
    offerPing: () => {},
    suspected: instance => world.suspected.push({ instance, at: now }),
  };
  const runtime = new WatchdogRuntime([plan], measurements, env, null);
  const runUntil = limit => {
    for (;;) {
      events.sort((first, second) => first.at - second.at || first.order - second.order);
      if (!events.length || events[0].at > ms(limit)) break;
      const event = events.shift();
      now = event.at;
      event.action();
    }
    now = ms(limit);
  };
  runtime.began('monitor');
  return { runtime, runUntil, world, watch: () => measurements.get('monitor').watches.get('spare') };
}

test('a watchdog neither checks nor suspects a spare standing by, and allows a spare that took over its startup', async () => {
  const { runtime, runUntil, world, watch } = await spareUnderHeartbeat();
  runUntil(10000);
  assert.equal(watch().checksMissed, 0);
  assert.equal(watch().wrongSuspicions, 0);
  assert.deepEqual(world.suspected, []);

  world.condition = { state: 'unavailable' };
  runtime.tookOver('spare');
  runUntil(12299);
  assert.deepEqual(world.suspected, [], 'no suspicion before startup plus the timeout');
  runUntil(12300);
  assert.deepEqual(world.suspected, [{ instance: 'spare', at: ms(12300) }]);
});
