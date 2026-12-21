// A host's scheduling policy: which waiting job a free lane takes next. Every design is small enough to work out the
// order by hand; the expected latencies are that hand trace.
const assert = require('node:assert/strict');
const test = require('node:test');
const { watchedDesign } = require('./helpers/architecture-studio-watch-models.js');

const engine = import('../../js/architecture-studio/analysis.mjs');

async function analyzed(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the model is valid for a run');
  return analyzeArchitecture(document);
}

/**
 * One host `cpu` with one lane and one component `worker` (8 waiting places, 10 ms of work per request), and one
 * one-time workload per entry of `requests`: `{ id, startMs, deadlineMs, priority? }`, each to `worker.start`.
 */
function oneLane(scheduling, requests, horizonMs = 100) {
  return {
    version: 1,
    title: 'One lane',
    types: [{
      id: 'Worker', inputs: [{ id: 'start', event: 'Request' }], outputs: [{ id: 'done', event: 'Request' }],
      handlers: [{ input: 'start', outcomes: [{ probability: 1, durationMs: 10, emit: ['done'] }] }],
    }],
    instances: [{ id: 'worker', type: 'Worker', host: 'cpu', queue: 8 }],
    hosts: [{ id: 'cpu', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0,
      ...(scheduling !== 'arrival' && { scheduling }) }],
    connections: [],
    workloads: requests.map(({ id, startMs, deadlineMs, priority }) => ({
      id, target: 'worker.start', completion: 'worker.done', schedule: 'once', startMs, intervalMs: null, untilMs: null,
      deadlineMs, ...(priority !== undefined && { priority }),
    })),
    experiment: { horizonMs, replications: 1, seed: 17 },
  };
}

const meanLatencies = result => Object.fromEntries(result.simulated.workloads.map(({ id, latency }) => [id, latency.meanMs]));
const cpu = result => result.simulated.hosts.find(host => host.id === 'cpu');

// A arrives first and starts at once; B, C and D wait for the lane. C has the highest priority, D the earliest
// absolute deadline (3 + 20 = 23 ms, against B's 1 + 25 = 26 ms).
const fourRequests = [
  { id: 'A', startMs: 0, deadlineMs: 100 },
  { id: 'B', startMs: 1, deadlineMs: 25 },
  { id: 'C', startMs: 2, deadlineMs: 100, priority: 5 },
  { id: 'D', startMs: 3, deadlineMs: 20 },
];

test('each policy picks the next job by its own rule', async () => {
  const arrival = await analyzed(oneLane('arrival', fourRequests));
  assert.deepEqual(meanLatencies(arrival), { A: 10, B: 19, C: 28, D: 37 }, 'first come, first served');
  assert.equal('scheduling' in cpu(arrival), false);
  assert.equal('reordered' in cpu(arrival), false);

  const priority = await analyzed(oneLane('priority', fourRequests));
  assert.deepEqual(meanLatencies(priority), { A: 10, B: 29, C: 18, D: 37 }, 'fixed priority');
  assert.equal(cpu(priority).scheduling, 'priority');
  assert.equal(cpu(priority).reordered, 1, 'only C starts ahead of an earlier arrival');

  const deadline = await analyzed(oneLane('deadline', fourRequests));
  assert.deepEqual(meanLatencies(deadline), { A: 10, B: 29, C: 38, D: 17 }, 'earliest deadline first');
  assert.equal(cpu(deadline).scheduling, 'deadline');
  assert.equal(cpu(deadline).reordered, 1, 'only D starts ahead of an earlier arrival');
});

test('equal ranks keep arrival order', async () => {
  const result = await analyzed(oneLane('priority', [
    { id: 'first', startMs: 0, deadlineMs: 100 },
    { id: 'early', startMs: 1, deadlineMs: 100, priority: 3 },
    { id: 'late', startMs: 2, deadlineMs: 100, priority: 3 },
  ]));
  // Finish times: early at 20 ms, late at 30 ms.
  assert.deepEqual(meanLatencies(result), { first: 10, early: 19, late: 28 });
  assert.equal(cpu(result).reordered, 0);
});

/**
 * A worker whose backlog keeps a ping waiting longer than the watchdog's 200 ms timeout under first come, first served:
 * a job every 2 ms until 1000 ms, 10 ms of work each, up to 64 waiting.
 */
function backloggedWorker(scheduling) {
  const design = watchedDesign({ method: 'ping-echo', onFailure: 'report', workload: true, horizonMs: 3000 });
  design.instances.find(instance => instance.id === 'worker').queue = 64;
  Object.assign(design.workloads.find(workload => workload.id === 'jobs'), { schedule: 'periodic', startMs: 0, intervalMs: 2, untilMs: 1000 });
  if (scheduling !== 'arrival') design.hosts.find(host => host.id === 'Machine').scheduling = scheduling;
  return design;
}

const workerWatch = result => result.simulated.watchdogs[0].watches.find(watch => watch.component === 'worker');

test('monitoring work goes first under a policy', async () => {
  assert.ok(workerWatch(await analyzed(backloggedWorker('arrival'))).wrongSuspicions > 0, 'first come, first served suspects the busy worker');
  for (const scheduling of ['deadline', 'priority']) {
    assert.equal(workerWatch(await analyzed(backloggedWorker(scheduling))).wrongSuspicions, 0, scheduling);
  }
});

/**
 * Three requests released together at 0 ms to one idle lane: A (4 ms of work, deadline 10 ms), B (3 ms, 6 ms) and
 * C (2 ms, 3 ms). Each has its own input, so each takes its own time.
 */
function releasedTogether(scheduling) {
  const requests = [['A', 4, 10], ['B', 3, 6], ['C', 2, 3]];
  return {
    version: 1, title: 'Released together',
    types: [{
      id: 'Worker',
      inputs: requests.map(([id]) => ({ id: `take${id}`, event: 'Request' })),
      outputs: requests.map(([id]) => ({ id: `done${id}`, event: 'Request' })),
      handlers: requests.map(([id, durationMs]) => ({ input: `take${id}`, outcomes: [{ probability: 1, durationMs, emit: [`done${id}`] }] })),
    }],
    instances: [{ id: 'worker', type: 'Worker', host: 'cpu', queue: 8 }],
    hosts: [{ id: 'cpu', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...(scheduling !== 'arrival' && { scheduling }) }],
    connections: [],
    workloads: requests.map(([id, , deadlineMs]) => ({
      id, target: `worker.take${id}`, completion: `worker.done${id}`, schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, deadlineMs,
    })),
    experiment: { horizonMs: 20, replications: 1, seed: 17 },
  };
}

test('a free lane chooses among every job that arrived at the same instant', async () => {
  assert.deepEqual(meanLatencies(await analyzed(releasedTogether('arrival'))), { A: 4, B: 7, C: 9 }, 'first come, first served');
  assert.deepEqual(meanLatencies(await analyzed(releasedTogether('deadline'))), { A: 9, B: 5, C: 2 }, 'earliest deadline first');
});
