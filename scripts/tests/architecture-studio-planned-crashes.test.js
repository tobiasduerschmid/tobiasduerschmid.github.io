// A component's crash at a set time: the component crashes at that instant in every run, loses its running and
// waiting jobs, and is restarted after the stated time (then serves after its startup). Its host stays up, so the other
// components on it keep serving, and no random number is drawn.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');

async function analyzed(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the model is valid for a run');
  return analyzeArchitecture(document);
}

/**
 * Host `cpu` (two lanes) runs `worker` and `other`, each with 8 waiting places and 10 ms of work, each sent a request
 * every 10 ms from 0 until 100 ms. `worker` has the given properties.
 */
function twoWorkers(worker, { horizonMs = 100, seed = 17 } = {}) {
  const type = { id: 'Worker', inputs: [{ id: 'start', event: 'Request' }], outputs: [{ id: 'done', event: 'Request' }],
    handlers: [{ input: 'start', outcomes: [{ probability: 1, durationMs: 10, emit: ['done'] }] }] };
  const workload = id => ({ id, target: `${id}.start`, completion: `${id}.done`, schedule: 'periodic', startMs: 0, intervalMs: 10,
    untilMs: 100, deadlineMs: 100 });
  return {
    version: 1, title: 'Two workers', types: [type],
    instances: [{ id: 'worker', type: 'Worker', host: 'cpu', queue: 8, ...worker }, { id: 'other', type: 'Worker', host: 'cpu', queue: 8 }],
    hosts: [{ id: 'cpu', slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    connections: [], workloads: [workload('worker'), workload('other')],
    experiment: { horizonMs, replications: 1, seed },
  };
}

const rowOf = (result, id) => result.availabilityTimeline.rows.find(row => row.id === id).intervals;
const workload = (result, id) => {
  const { arrivals, observed, lost } = result.simulated.workloads.find(entry => entry.id === id);
  return { arrivals, observed, lost };
};

test('a crash at a set time stops the component alone until its restart, in every run', async () => {
  const result = await analyzed(twoWorkers({ crashes: [{ atMs: 25, forMs: 30 }] }));
  assert.equal(result.stochastic, false, 'a crash at a set time draws no random number');
  assert.deepEqual(rowOf(result, 'worker'), [
    { state: 'serving', fromMs: 0, toMs: 25 }, { state: 'failed', fromMs: 25, toMs: 55 }, { state: 'serving', fromMs: 55, toMs: 100 },
  ]);
  assert.equal(result.availabilityTimeline.rows.some(row => row.id === 'other'), false,
    'the other component can neither crash nor lose its host, so it has no row: the host stays up');
  assert.deepEqual(result.availabilityTimeline.crashes, [{ component: 'worker', fromMs: 25, toMs: 55 }]);
  // Lost: the job running at 25 ms (started at 20) and the arrivals at 30, 40 and 50 ms.
  assert.deepEqual(workload(result, 'worker'), { arrivals: 10, observed: 6, lost: 4 });
  assert.deepEqual(workload(result, 'other'), { arrivals: 10, observed: 10, lost: 0 });
});

test('after the restart the component serves only once its startup is over', async () => {
  const result = await analyzed(twoWorkers({ startupMs: 10, crashes: [{ atMs: 25, forMs: 30 }] }));
  assert.deepEqual(rowOf(result, 'worker').map(({ state, fromMs, toMs }) => [state, fromMs, toMs]),
    [['serving', 0, 25], ['failed', 25, 55], ['starting', 55, 65], ['serving', 65, 100]]);
});

test('crashes of one component may not overlap, and each needs a start and a positive time to restart', async () => {
  const { validateArchitecture } = await engine;
  const messages = design => validateArchitecture(design).map(issue => `${issue.path}: ${issue.message}`);
  assert.deepEqual(messages(twoWorkers({ crashes: [{ atMs: 10, forMs: 30 }, { atMs: 30, forMs: 5 }] })),
    ['instances[0].crashes[1]: Crashes of one component must not overlap.']);
  assert.equal(messages(twoWorkers({ crashes: [{ atMs: 10, forMs: 0 }] })).length, 1);
});

test('the text form writes a crash at a set time in its component and reads it back', async () => {
  const { parseDesignDsl, printDesignDsl } = await engine;
  const design = twoWorkers({ crashes: [{ atMs: 25, forMs: 30 }] });
  const text = printDesignDsl(design);
  assert.match(text, /Component worker : Worker \{[^}]*Crash At 25 ms For 30 ms;/);
  assert.deepEqual(parseDesignDsl(text).instances[0].crashes, [{ atMs: 25, forMs: 30 }]);
});
