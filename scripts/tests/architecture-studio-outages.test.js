// A host's outage at a set time: the host is down for exactly the outage, in every run, and its random failures and
// repairs draw exactly as they would without the outage.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');

async function analyzed(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the model is valid for a run');
  return analyzeArchitecture(document);
}

/**
 * One host `cpu` (one lane) with `host` properties, one component `worker` (8 waiting places, 10 ms of work), and a
 * periodic workload of one request every 10 ms from 0 until 100 ms.
 */
function oneWorker(host, { horizonMs = 100, seed = 17 } = {}) {
  return {
    version: 1,
    title: 'One worker',
    types: [{
      id: 'Worker', inputs: [{ id: 'start', event: 'Request' }], outputs: [{ id: 'done', event: 'Request' }],
      handlers: [{ input: 'start', outcomes: [{ probability: 1, durationMs: 10, emit: ['done'] }] }],
    }],
    instances: [{ id: 'worker', type: 'Worker', host: 'cpu', queue: 8 }],
    hosts: [{ id: 'cpu', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...host }],
    connections: [],
    workloads: [{ id: 'jobs', target: 'worker.start', completion: 'worker.done', schedule: 'periodic', startMs: 0, intervalMs: 10,
      untilMs: 100, deadlineMs: 100 }],
    experiment: { horizonMs, replications: 1, seed },
  };
}

const instance = (result, id) => result.simulated.instances.find(entry => entry.id === id);
const workerRow = result => result.availabilityTimeline.rows.find(row => row.id === 'worker').intervals;

test('an outage at a set time takes the host down for exactly its duration', async () => {
  const result = await analyzed(oneWorker({ outages: [{ atMs: 20, forMs: 30 }] }));
  assert.equal(result.simulated.hosts[0].availability.mean, 0.7);
  assert.equal(result.stochastic, false, 'an outage at a set time draws no random number');
  const { failures, repair } = instance(result, 'worker').availability;
  assert.equal(failures, 1);
  assert.equal(repair.meanMs, 30);
  assert.deepEqual(workerRow(result), [
    { state: 'serving', fromMs: 0, toMs: 20 }, { state: 'host-down', fromMs: 20, toMs: 50 }, { state: 'serving', fromMs: 50, toMs: 100 },
  ]);
  assert.deepEqual(result.availabilityTimeline.outages, [{ host: 'cpu', fromMs: 20, toMs: 50 }]);
  // Lost: the job running at 20 ms (aborted) and the arrivals at 20, 30 and 40 ms (rejected).
  const { arrivals, observed, lost } = result.simulated.workloads[0];
  assert.deepEqual({ arrivals, observed, lost }, { arrivals: 10, observed: 6, lost: 4 });
});

const failingHost = { mttfMs: 50, mttrMs: 50 };
const stateAt = (intervals, timeMs) => intervals.find(interval => interval.fromMs <= timeMs && timeMs < interval.toMs)?.state;

test('an outage leaves the random draws alone', async () => {
  const without = await analyzed(oneWorker(failingHost, { horizonMs: 1000 }));
  const beyond = await analyzed(oneWorker({ ...failingHost, outages: [{ atMs: 2000, forMs: 10 }] }, { horizonMs: 1000 }));
  assert.deepEqual(beyond, without, 'an outage after the horizon changes nothing');

  for (let seed = 1; seed <= 20; seed += 1) {
    const plain = workerRow(await analyzed(oneWorker(failingHost, { horizonMs: 1000, seed })));
    const outage = workerRow(await analyzed(oneWorker({ ...failingHost, outages: [{ atMs: 100, forMs: 100 }] }, { horizonMs: 1000, seed })));
    const during = outage.filter(interval => interval.fromMs < 200 && interval.toMs > 100);
    assert.deepEqual([...new Set(during.map(interval => interval.state))], ['host-down'], `seed ${seed}: down throughout the outage`);
    assert.equal(stateAt(outage, 200) === 'serving', stateAt(plain, 200) === 'serving', `seed ${seed}: serves at 200 ms as without the outage`);
  }
});
