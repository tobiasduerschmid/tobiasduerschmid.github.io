// Queue depth over time: for each waiting place (a component's queue, a connector's buffer), the first run's deepest
// queue, the time of its first loss, and the depth in equal buckets over the observation window, to draw.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');

const host = { id: 'cpu', slots: 4, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 };

/** A worker with 4 waiting places and 10 ms of work, sent a request every 2 ms from 0 until 100 ms. */
function crowdedWorker() {
  return {
    version: 1, title: 'Crowded worker',
    types: [{ id: 'Worker', inputs: [{ id: 'take', event: 'Job' }], outputs: [{ id: 'done', event: 'Job' }],
      handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 10, emit: ['done'] }] }] }],
    instances: [{ id: 'worker', type: 'Worker', host: 'cpu', queue: 4 }],
    hosts: [host], connections: [],
    workloads: [{ id: 'jobs', target: 'worker.take', completion: 'worker.done', schedule: 'periodic', startMs: 0, intervalMs: 2,
      untilMs: 100, deadlineMs: 1000 }],
    experiment: { horizonMs: 200, replications: 1, seed: 1 },
  };
}

async function depthOf(design) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(design, { forRun: true }), []);
  return analyzeArchitecture(design, {}, { queueDepth: true }).queueDepth;
}

test('a component queue reports its deepest point, its first loss and its depth over time', async () => {
  const depth = await depthOf(crowdedWorker());
  assert.equal(depth.bucketMs, 4, 'fifty buckets over the 200 ms window');
  const worker = depth.places.find(place => place.id === 'worker');
  assert.deepEqual({ kind: worker.kind, capacity: worker.capacity, maxDepth: worker.maxDepth, maxAtMs: worker.maxAtMs, firstLossMs: worker.firstLossMs },
    { kind: 'component', capacity: 4, maxDepth: 4, maxAtMs: 8, firstLossMs: 12 },
    'the job at 0 ms runs; those at 2, 4, 6 and 8 ms fill the four places, and the one at 12 ms is refused (10 ms finished one)');
  assert.equal(worker.series.length, 50);
  // 0–4 ms: the job at 0 starts and the one at 2 waits; 4–8 ms: two more join it.
  assert.deepEqual(worker.series.slice(0, 2), [1, 3]);
  assert.equal(worker.series[20], 4, 'full while requests keep coming (80–84 ms)');
  assert.equal(worker.series[30], 2, 'draining after the last request at 100 ms: two still wait at 120–124 ms');
  assert.equal(worker.series.at(-1), 0, 'empty once the last request is served');
});

test('a connector buffer reports its depth and its first loss', async () => {
  const design = crowdedWorker();
  design.types.push({ id: 'Source', inputs: [{ id: 'take', event: 'Job' }], outputs: [{ id: 'send', event: 'Job' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 0, emit: ['send'] }] }] });
  design.instances = [{ id: 'source', type: 'Source', host: 'cpu', queue: 8 }, { id: 'worker', type: 'Worker', host: 'cpu', queue: 0 }];
  design.connectorTypes = [{ id: 'Queue', kind: 'message-queue', roles: [
    { id: 'send', event: 'Job', direction: 'input' }, { id: 'receive', event: 'Job', direction: 'output' }], settings: { capacity: 3 } }];
  design.connectorInstances = [{ id: 'jobs-queue', type: 'Queue', attachments: [
    { role: 'send', endpoint: 'source.send' }, { role: 'receive', endpoint: 'worker.take' }] }];
  design.workloads[0].target = 'source.take';
  const place = (await depthOf(design)).places.find(entry => entry.id === 'jobs-queue');
  assert.equal(place.kind, 'connector');
  assert.equal(place.capacity, 3);
  assert.equal(place.maxDepth, 3);
  assert.equal(typeof place.firstLossMs, 'number');
});

test('without the option a run reports no queue depth, so existing results stay as they were', async () => {
  const { analyzeArchitecture } = await engine;
  assert.equal('queueDepth' in analyzeArchitecture(crowdedWorker()), false);
});
