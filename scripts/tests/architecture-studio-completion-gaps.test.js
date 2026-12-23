// The longest gap between completions: for a workload and for each of its milestones, the longest time between two
// successive completions inside the observation window, the worst over the runs, and where it began.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');

/** A request every 10 ms from 0 ms to a worker that takes 1 ms, on a host with the given outages. */
function steady(outages = [], replications = 1) {
  return {
    version: 1, title: 'Steady updates',
    types: [{ id: 'Worker', inputs: [{ id: 'take', event: 'Update' }], outputs: [{ id: 'done', event: 'Update' }],
      handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['done'] }] }] }],
    instances: [{ id: 'worker', type: 'Worker', host: 'cpu', queue: 4 }],
    hosts: [{ id: 'cpu', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...(outages.length && { outages }) }],
    connections: [],
    workloads: [{ id: 'updates', target: 'worker.take', completion: 'worker.done', schedule: 'periodic', startMs: 0, intervalMs: 10,
      untilMs: null, deadlineMs: 50, observations: [{ id: 'shown', output: 'worker.done', deadlineMs: 50 }] }],
    experiment: { horizonMs: 200, replications, seed: 3 },
  };
}

async function gapOf(design) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(design, { forRun: true }), []);
  const [workload] = analyzeArchitecture(design).simulated.workloads;
  return { workload: workload.longestGap, milestone: workload.observations[0].longestGap };
}

test('steady completions have the arrival interval as their longest gap', async () => {
  assert.deepEqual(await gapOf(steady()), { workload: { ms: 10, fromMs: 1 }, milestone: { ms: 10, fromMs: 1 } });
});

test('an outage that turns requests away opens a gap from the last completion before it to the first after it', async () => {
  // Completions at 1, 11, …, 41 ms; the host is down from 50 to 80 ms; the request at 80 ms completes at 81 ms.
  assert.deepEqual(await gapOf(steady([{ atMs: 50, forMs: 30 }])), { workload: { ms: 40, fromMs: 41 }, milestone: { ms: 40, fromMs: 41 } });
});

test('with fewer than two completions there is no gap to report', async () => {
  const design = steady();
  design.workloads[0].schedule = 'once';
  design.workloads[0].intervalMs = null;
  assert.deepEqual(await gapOf(design), { workload: null, milestone: null });
});
