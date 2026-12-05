// The expected results of a design's Python run: the Studio simulator's results for the design's experiment, as the
// per-run means the Python run reports, each with the interval it is judged against, and the metrics the run cannot
// be compared on, with the reason.
const assert = require('node:assert/strict');
const test = require('node:test');

const runResults = import('../../js/architecture-studio/code-run-results.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');

async function example(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

async function expectedOf(model) {
  const { analyzeArchitecture } = await engine;
  const { expectedResults } = await runResults;
  const analysis = analyzeArchitecture(model);
  return { analysis, expected: expectedResults(model, analysis) };
}

// An estimate without an interval (every run agreed) collapses onto its mean, so the relative tolerance judges it.
const estimate = ({ mean, low, high }) => ({ mean, low: low ?? mean, high: high ?? mean });
const perRun = (count, runs) => ({ mean: count / runs, low: count / runs, high: count / runs });

test('every workload metric is the simulator\'s per-run mean with its interval', async () => {
  const { analysis, expected } = await expectedOf(await example('relay'));
  const runs = analysis.experiment.replications;
  assert.ok(runs > 1);
  assert.deepEqual(expected.tolerance, { relative: 0.1, interval: 0.95 });
  assert.deepEqual(Object.keys(expected.workloads), analysis.simulated.workloads.map(workload => workload.id));
  for (const workload of analysis.simulated.workloads) {
    assert.deepEqual(expected.workloads[workload.id], {
      completed: perRun(workload.observed, runs),
      throughputPerSecond: estimate(workload.throughputPerSecond),
      meanLatencyMs: estimate(workload.meanLatency),
      lost: perRun(workload.lost, runs),
      availability: estimate(workload.availability),
    });
  }
});

test('every instance\'s admitted items are the simulator\'s per-run mean', async () => {
  const { analysis, expected } = await expectedOf(await example('relay'));
  const runs = analysis.experiment.replications;
  assert.deepEqual(Object.keys(expected.instances), analysis.simulated.instances.map(instance => instance.id));
  for (const instance of analysis.simulated.instances) {
    assert.deepEqual(expected.instances[instance.id], { admitted: perRun(instance.admitted, runs) });
  }
  assert.deepEqual(expected.notCompared, []);
});

test('an instance that can fail adds its availability and crashes; its restarts are shown, not compared', async () => {
  const { analysis, expected } = await expectedOf(await example('watched-worker'));
  const runs = analysis.experiment.replications;
  const failing = analysis.simulated.instances.filter(instance => instance.availability);
  assert.ok(failing.length > 0);
  for (const instance of failing) {
    assert.deepEqual(expected.instances[instance.id], {
      admitted: perRun(instance.admitted, runs),
      availability: estimate(instance.availability.uptime),
      crashes: perRun(instance.availability.failures, runs),
    });
  }
  assert.deepEqual(expected.notCompared, failing.map(instance => ({
    metric: `instances.${instance.id}.restarts`, reason: 'The simulator does not count restarts separately.',
  })));
});

test('without completions in the window, mean latency is not compared, with the reason', async () => {
  const model = await example('relay');
  model.experiment.observationStartMs = model.experiment.horizonMs - 1;
  const { expected } = await expectedOf(model);
  const [workload] = model.workloads;
  assert.equal(expected.workloads[workload.id].meanLatencyMs, undefined);
  assert.deepEqual(expected.notCompared, [{
    metric: `workloads.${workload.id}.meanLatencyMs`,
    reason: 'The simulator completed no request in the observation window, so it has no mean latency.',
  }]);
});

test('a design with an inline routing policy compares no metric, each with the reason', async () => {
  const model = await example('relay');
  model.types[0].routes = [{ output: 'dispatch', telemetry: { kind: 'live' },
    policy: { version: 1, steps: [{ op: 'filter', field: 'eligible' }, { op: 'first' }] } }];
  const { analysis, expected } = await expectedOf(model);
  const reason = 'The design has an inline routing policy, which this run does not model.';
  assert.deepEqual(expected.workloads, {});
  assert.deepEqual(expected.instances, {});
  const metrics = [
    ...analysis.simulated.workloads.flatMap(workload => ['completed', 'throughputPerSecond', 'meanLatencyMs', 'lost', 'availability']
      .map(name => `workloads.${workload.id}.${name}`)),
    ...analysis.simulated.instances.map(instance => `instances.${instance.id}.admitted`),
  ];
  assert.deepEqual(expected.notCompared.map(entry => entry.metric), metrics);
  assert.ok(expected.notCompared.every(entry => entry.reason === reason));
});

test('a design that routes by sampled telemetry compares no metric, each with the reason', async () => {
  const model = await example('relay');
  model.types[0].routes = [{ output: 'dispatch', policy: 'least-reported-queue',
    telemetry: { kind: 'sampled', periodMs: 100, delayMs: 5 } }];
  const { expected } = await expectedOf(model);
  assert.deepEqual(expected.workloads, {});
  assert.deepEqual(expected.instances, {});
  assert.ok(expected.notCompared.length > 0);
  assert.ok(expected.notCompared.every(entry => entry.reason
    === 'The design routes by sampled telemetry, whose delayed reports this run does not model.'));
});

test('the comparison a run writes reads as table rows: metric, the run\'s value, the simulator\'s, verdict, reason', async () => {
  const { comparisonRows } = await runResults;
  const rows = comparisonRows({ rows: [
    { metric: 'workloads.contact.completed', expected: { mean: 80, low: 80, high: 80 }, actual: 79.5, verdict: 'matches',
      reason: 'Accepted from 72 to 88.' },
    { metric: 'workloads.contact.meanLatencyMs', expected: { mean: 841.04, low: 830, high: 850 }, actual: 1203.333333,
      verdict: 'differs', reason: 'Accepted from 756.9 to 925.1.' },
    { metric: 'instances.decoder1.restarts', expected: null, actual: 2, verdict: 'not compared',
      reason: 'The simulator does not count restarts separately.' },
    { metric: 'workloads.contact.lost', expected: { mean: 0, low: 0, high: 0 }, actual: null, verdict: 'differs',
      reason: 'The run did not report it.' },
  ] });
  assert.deepEqual(rows, [
    { metric: 'workloads.contact.completed', run: '79.5', simulator: '80', verdict: 'matches', reason: 'Accepted from 72 to 88.' },
    { metric: 'workloads.contact.meanLatencyMs', run: '1203', simulator: '841', verdict: 'differs',
      reason: 'Accepted from 756.9 to 925.1.' },
    { metric: 'instances.decoder1.restarts', run: '2', simulator: 'none', verdict: 'not compared',
      reason: 'The simulator does not count restarts separately.' },
    { metric: 'workloads.contact.lost', run: 'none', simulator: '0', verdict: 'differs', reason: 'The run did not report it.' },
  ]);
});
