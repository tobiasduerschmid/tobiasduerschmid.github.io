const test = require('node:test');
const assert = require('node:assert/strict');

const studio = file => import('../../js/architecture-studio/' + file + '.mjs');

async function setup(id = 'network') {
  const { studioExamples } = await studio('examples');
  const { analyzeArchitecture, singlePointsOfFailure } = await studio('analysis');
  const { createAssistantWorkspace } = await studio('assistant-tools');
  const design = structuredClone(studioExamples.find(example => example.id === id).model);
  const simulations = [];
  const experiments = new Map();
  const workspace = overrides => createAssistantWorkspace({ design, experiments, singleFailures: singlePointsOfFailure,
    simulate(model) { simulations.push(model); return analyzeArchitecture(model); }, ...overrides });
  return { workspace, simulations, experiments, design };
}

const bandwidth = speed => ({ edits: [{ find: 'Bandwidth 1 Mbps;', replace: 'Bandwidth ' + speed + ' Mbps;' }] });
const batch = (w, ...alternatives) => w.executeTool('evaluate_alternatives', { alternatives });

test('a batch returns the measured frontier and a selectable draft without changing the editor', async () => {
  const { design, workspace, simulations } = await setup();
  const before = structuredClone(design);
  const w = workspace();
  const result = await batch(w, bandwidth(2), bandwidth(4), bandwidth(2));
  const [two, four, duplicate] = result.alternatives;
  assert.equal(two.designId, duplicate.designId);
  assert.equal(simulations.length, 3);
  assert.deepEqual([result.baseline, two, four].map(r => r.workloads[0].meanMs), [20.5, 14.5, 12.5]);
  assert.deepEqual(result.nonDominated, [four.designId]);
  assert.deepEqual(two.changes, [['performance:frames', 'mean-latency', '20.5 ms', '14.5 ms', 'better']]);
  assert.equal(w.getProposal(), null);
  await w.executeTool('propose_design', { designId: two.designId, reason: 'Lowest tested under 15 ms.' });
  const proposal = w.getProposal();
  assert.equal(proposal.design.networkLinks[0].bandwidthMbps, 2);
  assert.equal(proposal.candidate.outcomes[0].latency.typicalMs, 14.5);
  assert.deepEqual(design, before);
});

test('invalid drafts are isolated and changed experiment or workload cannot earn spurious improvements', async () => {
  const { workspace, simulations } = await setup();
  const w = workspace();
  const result = await batch(w, { edits: [] }, { edits: [{ find: 'Seed 17;', replace: 'Seed 18;' }] },
    { edits: [{ find: 'Interval 1 ms;', replace: 'Interval 2 ms;' }] }, bandwidth(2));
  const [invalid, settings, changed, valid] = result.alternatives;
  assert.match(invalid.error, /DSL replacements/);
  assert.match(settings.error, /seed/);
  assert.equal(changed.workloadDifferences.length, 1);
  assert.ok(changed.changes.some(row => row.at(-1) === 'not comparable'));
  assert.deepEqual(result.nonDominated, [valid.designId]);
  assert.equal(simulations.length, 3);
  await assert.rejects(batch(w, ...Array(9).fill(bandwidth(3))), /eight/);
});

test('relaxing a scenario rechecks the same readings and cannot earn a better ranking', async () => {
  const { workspace, design, simulations } = await setup();
  design.review = { scenarios: [{ id: 'Latency', quality: 'Performance', source: 'Edge', stimulus: 'Frame arrives',
    environment: 'Normal', artifact: 'Uplink', response: 'Deliver frame', measure: 'Mean latency',
    workload: 'frames', metric: 'mean-latency', threshold: 15 }] };
  const relaxed = { find: 'Threshold 15;', replace: 'Threshold 30;' };
  const result = await batch(workspace(), { edits: [relaxed] }, { edits: [...bandwidth(4).edits, relaxed] });
  assert.equal(result.baseline.checks[0].status, 'Missed');
  for (const trial of result.alternatives) {
    assert.equal(trial.checks[0].status, 'Met');
    assert.match(trial.workloadDifferences.join(' '), /targets changed/);
  }
  assert.deepEqual(result.nonDominated, ['baseline']);
  assert.equal(simulations.length, 2);
});

test('activity chats can read exact evidence and traces, with isolation across designs, seeds, clears and providers', async () => {
  const { workspace, simulations, design, experiments } = await setup();
  const w = workspace();
  const { alternatives: [candidate] } = await batch(w, bandwidth(2));
  const original = await w.executeTool('read_studio', { designId: candidate.designId, source: 'result', path: ['trace', '0'] });
  const other = workspace();
  const [saved] = other.context().previousExperiments;
  assert.equal(saved.energyJ, 0.8);
  assert.equal(other.context().run.energyJ, 0.8);
  assert.deepEqual(await other.executeTool('read_studio', { designId: saved.designId, source: 'result', path: ['trace', '0'] }), original);
  assert.equal((await batch(other, bandwidth(2))).alternatives[0].designId, saved.designId);
  assert.equal(simulations.length, 2);
  const changed = structuredClone(design);
  changed.networkLinks[0].latencyMs++;
  for (const fresh of [workspace({ experiments: new Map() }), workspace({ design: changed }),
    workspace({ design: { ...design, experiment: { ...design.experiment, seed: 18 } } })]) {
    assert.equal(fresh.context().run.available, false);
    assert.equal(fresh.context().previousExperiments, undefined);
    await assert.rejects(fresh.executeTool('read_studio', { source: 'result', designId: saved.designId }), /existing candidate/);
  }
  experiments.clear();
  assert.equal(workspace().context().run.available, false);
});

test('sensitivity preserves the original workload and reports the engine’s measured counts and uncertainty', async () => {
  const { workspace, design } = await setup('relay');
  const w = workspace();
  const { baseline, alternatives: [stress] } = await w.executeTool('evaluate_alternatives', { loadFactors: [1.2] });
  const [a, b] = [baseline.workloads[0], stress.workloads[0]];
  assert.deepEqual([a.eligible, a.onTime, a.meanMs, b.eligible, b.onTime, b.meanMs], [640, 640, 841, 776, 776, 841]);
  assert.ok(b.onTimeInterval.low < 1);
  assert.ok(stress.workloadDifferences.length);
  assert.equal(design.workloads[0].intervalMs, 250);
  assert.equal(w.getProposal(), null);
});

test('single outages use the actual readiness graph and diagnosis identifies the saturated resource', async () => {
  const relay = await setup('relay');
  const w = relay.workspace();
  await w.prepareEvidence('Which single host outages break structural readiness?');
  const [contact] = w.context().structuralSingleFailures;
  assert.deepEqual(contact.hosts, ['Antenna', 'Compute', 'Operations']);
  assert.deepEqual(contact.components, ['receiver', 'forwarder', 'archive']);
  assert.equal(relay.simulations.length, 0);
  const network = await setup();
  const result = await network.workspace().executeTool('read_studio', { source: 'diagnosis', path: ['findings'] });
  assert.ok(JSON.parse(result.text).some(f => f.id.startsWith('least-headroom:link:uplink') && f.why));
});

test('cancelling an experiment never retains a partial worker result', async () => {
  const { workspace } = await setup();
  const controller = new AbortController();
  const w = workspace({ simulate() { controller.abort(); return {}; } });
  await assert.rejects(w.executeTool('evaluate_alternatives', { alternatives: [bandwidth(2)] },
    { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(workspace().context().run.available, false);
});
