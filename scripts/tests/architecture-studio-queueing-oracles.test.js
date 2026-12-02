// The engine against queueing theory: oracle models with analytical values, and the soundness rules of time,
// hand-offs, observation windows, estimates, random streams, and request conservation.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');
const dsl = import('../../js/architecture-studio/studio-dsl.mjs');
const oracleLines = readFileSync(path.join(__dirname, 'fixtures/architecture-studio-queueing-oracles.jsonl'), 'utf8')
  .trim().split('\n').map(line => JSON.parse(line)).filter(line => line.model);
const oracle = id => structuredClone(oracleLines.find(line => line.id === id).model);

const workload = (result, index = 0) => result.simulated.workloads[index];
const host = (result, id) => result.simulated.hosts.find(entry => entry.id === id);
const instance = (result, id) => result.simulated.instances.find(entry => entry.id === id);
const connector = (result, id) => result.simulated.connectors.find(entry => entry.id === id);
const traceTimes = (result, event) => result.trace.filter(entry => entry.event === event).map(entry => entry.timeMs);
const round = value => Number(value.toFixed(9));

/** Waits from the first replication's trace: service start minus admission of the same invocation at the same input. */
function traceWaits(result, subject) {
  const admitted = new Map();
  const waits = [];
  for (const entry of result.trace) {
    const key = `${entry.invocation}|${entry.subject}`;
    if (entry.event === 'Admitted') admitted.set(key, entry.timeMs);
    if (entry.event === 'Service starts' && admitted.has(key) && (!subject || entry.subject === subject)) {
      waits.push(round(entry.timeMs - admitted.get(key)));
    }
  }
  return waits;
}

const rejectedFraction = result => workload(result).rejected / workload(result).arrivals;
const utilization = (result, id = 'cpu') => host(result, id).utilization.mean;

/** How each fixture measure is read from an analysis result, by model and measure name. */
const measures = {
  D1: {
    'utilization': utilization, 'latency mean': r => workload(r).latency.meanMs, 'latency max': r => workload(r).latency.maxMs,
    'throughput/s': r => workload(r).throughputPerSecond.mean, 'energy J = (10 + 30*0.5) W * 1 s': r => r.simulated.energyJ.mean,
  },
  D2: { 'rejected': r => r.simulated.instances[0].rejected, 'utilization': utilization, 'on time': r => workload(r).onTime },
  D3: {
    'completed': r => workload(r).observed, 'mean latency of completed': r => workload(r).latency.meanMs,
    'max latency': r => workload(r).latency.maxMs, 'eligible': r => workload(r).eligible, 'on time': r => workload(r).onTime,
    'first six waits': r => traceWaits(r).slice(0, 6),
  },
  D4: {
    'rejected': r => r.simulated.instances[0].rejected, 'completed': r => workload(r).observed, 'mean latency': r => workload(r).latency.meanMs,
    'eligible': r => workload(r).eligible, 'on time': r => workload(r).onTime, 'first eight waits': r => traceWaits(r).slice(0, 8),
  },
  D5: { 'waits': r => traceWaits(r), 'mean latency = 10 + 3.5': r => workload(r).latency.meanMs, 'on time': r => workload(r).onTime },
  D6: {
    'completed = 7200/9': r => workload(r).observed, 'front utilization = 2/9': r => utilization(r, 'front'),
    'back utilization = 7/9': r => utilization(r, 'back'), 'mean latency of completed': r => workload(r).latency.meanMs,
    'first five caller waits': r => traceWaits(r, 'caller.start').slice(0, 5),
  },
  D7: {
    'front utilization = 2/8': r => utilization(r, 'front'), 'first five sender waits': r => traceWaits(r, 'caller.start').slice(0, 5),
    'longest sender wait': r => instance(r, 'caller').waiting.maxMs, 'latency mean = 2 + 7 + 1': r => workload(r).latency.meanMs,
    'latency max': r => workload(r).latency.maxMs, 'late eligible requests': r => workload(r).eligible - workload(r).onTime,
  },
  D8b: {
    'connector delivered': r => connector(r, 'path').delivered, 'connector dropped': r => connector(r, 'path').dropped,
    'transit mean': r => connector(r, 'path').transit.meanMs, 'transit min': r => connector(r, 'path').transit.minMs,
    'transit max': r => connector(r, 'path').transit.maxMs, 'drop times': r => traceTimes(r, 'Connector rejected'),
  },
  D9: {
    'rejected': r => r.simulated.instances[0].rejected,
    'causes': r => r.trace.filter(entry => entry.event === 'Rejected').map(entry => `${entry.timeMs}:${entry.detail}`),
  },
  D10: { 'rejected': r => r.simulated.instances[0].rejected, 'rejection times': r => traceTimes(r, 'Rejected') },
  X1: { 'rejected': r => r.simulated.instances[0].rejected, 'on time': r => workload(r).onTime },
  X2: { 'on time': r => workload(r).onTime },
  X3: {
    'instance rejected (theory: equals workload rejected)': r => instance(r, 'job').rejected,
    'instance services (theory: equals workload observed)': r => instance(r, 'job').execution.n,
  },
  X5: { 'eligible requests': r => workload(r).eligible, 'on-time probability': r => workload(r).deadlineProbability.mean },
  S1: {
    'mean wait = latency - 10': r => workload(r).latency.meanMs - 10, 'P(latency <= 20)': r => workload(r).deadlineProbability.mean,
    'utilization': utilization, 'throughput/s': r => workload(r).throughputPerSecond.mean,
    'window power W': r => r.simulated.observedWindowEnergyJ.mean / 100,
  },
  S2: { 'mean wait = latency - 10': r => workload(r).latency.meanMs - 10 },
  S3: { 'mean wait = latency - 10': r => workload(r).latency.meanMs - 10, 'P(latency <= 5)': r => workload(r).deadlineProbability.mean },
  S4: { 'rejected fraction': rejectedFraction, 'mean latency of admitted': r => workload(r).latency.meanMs },
  S5: { 'rejected fraction': rejectedFraction },
  S6: { 'mean wait = latency - 10': r => workload(r).latency.meanMs - 10 },
  S7: { 'mean latency': r => workload(r).latency.meanMs, 'front utilization': r => utilization(r, 'front'), 'back utilization': r => utilization(r, 'back') },
  S8: { 'mean latency': r => workload(r).latency.meanMs },
  S9: {
    'wait of short = latency - 4': r => workload(r, 0).latency.meanMs - 4, 'wait of long = latency - 12': r => workload(r, 1).latency.meanMs - 12,
    'utilization': utilization,
  },
  S10: { 'drop fraction': rejectedFraction, 'connector transit mean': r => connector(r, 'path').transit.meanMs },
  S11: { 'mean latency': r => workload(r).latency.meanMs, 'link busy fraction': r => r.simulated.network.links[0].utilization.mean },
  S12: {
    'availability (interval)': r => host(r, 'cpu').availability.mean, 'mission reliability': r => workload(r).missionReliability.mean,
    'restricted mean time to first failure': r => workload(r).mttfMs.mean, 'energy J': r => r.simulated.energyJ.mean,
    'exact steady-state availability': r => r.exact.hosts[0].availability,
  },
  S13: { 'completed fraction': r => workload(r).observed / workload(r).arrivals },
  S14: { 'rejected fraction': rejectedFraction },
};

async function analyze(model) {
  const { analyzeArchitecture } = await engine;
  return analyzeArchitecture(model);
}

test('every oracle model matches its analytical value', async t => {
  for (const line of oracleLines) {
    await t.test(`${line.id}: ${line.check}`, async () => {
      const result = await analyze(line.model);
      for (const [measure, , analytical, tolerance] of line.expect) {
        const read = measures[line.id]?.[measure];
        assert.ok(read, `${line.id} has an extractor for "${measure}"`);
        const value = read(result);
        if (typeof analytical === 'number') {
          assert.ok(Math.abs(value - analytical) <= tolerance + 1e-12,
            `${line.id} ${measure}: engine ${value}, analytical ${analytical} within ${tolerance}`);
        } else {
          assert.deepEqual(value, analytical, `${line.id} ${measure}`);
        }
      }
    });
  }
});

test('every oracle model conserves requests: arrivals end completed, lost, or pending', async t => {
  for (const line of oracleLines) {
    await t.test(line.id, async () => {
      for (const summary of (await analyze(line.model)).simulated.workloads) {
        assert.equal(summary.arrivals, summary.observed + summary.lost + summary.pending,
          `${line.id} ${summary.id}: ${summary.arrivals} arrivals, ${summary.observed} completed, ${summary.lost} lost, ${summary.pending} pending`);
      }
    });
  }
});

test('X1: equal period and service time of 0.1 ms rejects nothing', async t => {
  for (const periodMs of [0.1, 0.3, 0.7, 1.1, 3.3]) {
    await t.test(`${periodMs} ms`, async () => {
      const model = oracle('X1');
      model.types[0].handlers[0].outcomes[0].durationMs = periodMs;
      Object.assign(model.workloads[0], { intervalMs: periodMs, deadlineMs: periodMs });
      model.experiment.horizonMs = 20 * periodMs;
      const result = await analyze(model);
      assert.equal(instance(result, 'job').rejected, 0);
      assert.equal(workload(result).onTime, 20);
    });
  }
});

test('X2: five 0.1 ms stages meet a 0.5 ms deadline every time', async () => {
  const flow = workload(await analyze(oracle('X2')));
  assert.equal(flow.eligible, 100);
  assert.equal(flow.onTime, 100);
});

test('X3: component counters reconcile with the workload inside the window', async () => {
  const result = await analyze(oracle('X3'));
  const [flow, job] = [workload(result), instance(result, 'job')];
  assert.deepEqual([flow.rejected, flow.observed], [67, 33]);
  assert.deepEqual([job.rejected, job.rejectedBy.queueFull, job.execution.n, job.waiting.n, job.occupied.n, job.admitted],
    [67, 67, 33, 33, 33, 33]);
});

test('X5: a share every run agrees on has a one-sided bound', async () => {
  // At a 150 ms deadline the miss probability of this M/D/1 queue is below 1e-9, so all ten runs agree on 1.
  const model = oracle('X5');
  model.workloads[0].deadlineMs = 150;
  const result = await analyze(model);
  assert.equal(result.stochastic, true);
  assert.deepEqual(workload(result).deadlineProbability, { n: 10, mean: 1, low: 0.05 ** (1 / 10), high: 1 });
});

test('X5: a share every run agrees is 0 has a one-sided upper bound', async () => {
  const model = oracle('X5');
  model.workloads[0].deadlineMs = 5;
  const result = await analyze(model);
  assert.deepEqual(workload(result).deadlineProbability, { n: 10, mean: 0, low: 0, high: 1 - 0.05 ** (1 / 10) });
});

test('S6: a router sharing two lanes with its replicas rejects nothing', async () => {
  const flow = workload(await analyze(oracle('S6')));
  assert.equal(flow.rejected, 0);
  assert.ok(Math.abs(flow.latency.meanMs - 10 - 1.76741) <= 0.13, `mean wait ${flow.latency.meanMs - 10}, M/D/2 1.767`);
});

test('D7 stays fixed: a connection delay does not hold its sender', async () => {
  const result = await analyze(oracle('D7'));
  const caller = instance(result, 'caller');
  assert.equal(caller.waiting.maxMs, 0);
  assert.equal(caller.occupied.maxMs, 2);
  assert.equal(utilization(result, 'front'), 0.25);
  assert.deepEqual([workload(result).latency.minMs, workload(result).latency.maxMs], [10, 10]);
});

test('two streams of one analysis never run through the same numbers', async () => {
  const { randomStream } = await engine;
  const draws = (seed, replication, identity, count) => Array.from({ length: count }, randomStream(seed, replication, identity));
  // The audit's pair: on the former generator, the first stream from its draw 118 repeated the second from its draw 1.
  const first = draws(2026, 57, 'instance:job', 400);
  const second = draws(2026, 174, 'host:cpu', 400);
  const positions = new Map(first.map((value, index) => [value, index]));
  assert.deepEqual(second.filter(value => positions.has(value)), [], 'no draw of one stream appears in the other');
  for (const value of [...first, ...second]) assert.ok(value > 0 && value < 1, `draw ${value} lies in (0, 1)`);
});

test('the same seed, replication, and identity give the same stream', async () => {
  const { randomStream } = await engine;
  const take = stream => Array.from({ length: 8 }, stream);
  assert.deepEqual(take(randomStream(7, 2, 'workload:flow')), take(randomStream(7, 2, 'workload:flow')));
  assert.notDeepEqual(take(randomStream(7, 2, 'workload:flow')), take(randomStream(7, 3, 'workload:flow')));
});

test('a blocking chain reports the callee as what blocks the caller', async () => {
  const result = await analyze(oracle('S7'));
  const caller = instance(result, 'caller');
  assert.equal(caller.blocked.meanMs, 7);
  assert.equal(caller.blockedBy[0].id, 'callee');
  assert.equal(caller.blockedBy[0].meanMs, 7);
  assert.equal(caller.blockedBy[0].n, caller.blocked.n);
  assert.equal(instance(result, 'callee').blocked.meanMs, 0);
});

test('a write blocked by a full connector names the connector', async () => {
  const model = oracle('D8b');
  model.connectorTypes[0].settings.overflow = 'block';
  const source = instance(await analyze(model), 'source');
  assert.equal(source.blockedBy[0].id, 'path');
  assert.ok(source.blocked.maxMs > 0);
});

test('an overloaded queue reports its length at the end and its pending requests', async () => {
  // D3: arrivals every 4 ms, 5 ms of service, horizon 2000 ms. The window [0, 2000) holds the 500 arrivals at 0 .. 1996;
  // 400 finish, the 401st starts at 2000, and the arrivals from 1604 to 2000 (100, one outside the window) wait.
  const result = await analyze(oracle('D3'));
  const flow = workload(result);
  assert.deepEqual([flow.arrivals, flow.observed, flow.lost, flow.pending], [500, 400, 0, 100]);
  assert.deepEqual(instance(result, 'job').waitingAtEnd, { n: 1, mean: 100, low: 100, high: 100 });
});

test('a request still in a delayed connection at the end is pending, not lost', async () => {
  const model = oracle('D7');
  model.experiment.horizonMs = 13;
  const flow = workload(await analyze(model));
  // Arrivals at 0 and 8 ms: the first completes at 10 ms, the second is in transit at 13 ms.
  assert.deepEqual([flow.arrivals, flow.observed, flow.lost, flow.pending], [2, 1, 0, 1]);
});

test('a deterministic analysis is labeled so and has exact bounds', async () => {
  const result = await analyze(oracle('D1'));
  assert.equal(result.stochastic, false);
  const { utilization: busy } = host(result, 'cpu');
  assert.deepEqual([busy.low, busy.high], [0.5, 0.5]);
  const { deadlineProbability } = workload(result);
  assert.equal(deadlineProbability.low, deadlineProbability.mean);
  assert.equal(deadlineProbability.high, deadlineProbability.mean);
});

test('a horizon above 8e9 ms is refused', async () => {
  const { validateArchitecture } = await engine;
  const model = oracle('D1');
  model.experiment.horizonMs = 8e9 + 1;
  assert.ok(validateArchitecture(model).some(issue => issue.path === 'experiment.horizonMs'));
  model.experiment.horizonMs = 8e9;
  assert.deepEqual(validateArchitecture(model).filter(issue => issue.path === 'experiment.horizonMs'), []);
});

test('OnTime round-trips through the DSL and rejects 0 and 101', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await dsl;
  const { validateArchitecture } = await engine;
  const view = { kind: 'workload' };
  const model = oracle('D1');
  const printed = printArchitectureDsl(model, view);
  assert.doesNotMatch(printed, /OnTime/, 'a target of 100% is not printed');
  const source = printed.replace(/(Deadline 5 ms;)/, '$1\n    OnTime 95 %;');
  const changed = applyArchitectureDsl(model, view, source);
  assert.equal(changed.workloads[0].onTimeTarget, 0.95);
  assert.match(printArchitectureDsl(changed, view), /OnTime 95 %;/);
  assert.equal(applyArchitectureDsl(changed, view, printArchitectureDsl(changed, view)), changed);
  for (const share of [0, 1.01]) {
    const refused = structuredClone(model);
    refused.workloads[0].onTimeTarget = share;
    assert.deepEqual(validateArchitecture(refused).filter(issue => issue.path === 'workloads[0].onTimeTarget')
      .map(issue => issue.message), ['Enter a share above 0% and at most 100%.']);
  }
  for (const share of [0.5, 1]) {
    const accepted = structuredClone(model);
    accepted.workloads[0].onTimeTarget = share;
    assert.deepEqual(validateArchitecture(accepted), []);
  }
});
