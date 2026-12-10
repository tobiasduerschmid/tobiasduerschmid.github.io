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

test('progress counts distinct alternatives and waits for both parallel runs before reporting results', async () => {
  const { workspace } = await setup();
  const updates = [];
  await workspace().executeTool('evaluate_alternatives', {
    alternatives: [bandwidth(2), bandwidth(4), bandwidth(2)],
  }, { onStatus: text => updates.push(text) });
  const start = updates.findIndex(text => text.includes('0 of 2'));
  assert.ok(start >= 0);
  assert.match(updates[start + 1], /1 of 2/);
  assert.match(updates.at(-1), /Comparing 2 alternatives/);
  assert.ok(!updates.slice(0, -1).some(text => /Comparing/.test(text)));
});

test('progress distinguishes a partial comparison from a batch with no usable alternatives', async () => {
  const { workspace } = await setup();
  const w = workspace();
  const invalid = { edits: [] };
  const updates = [];
  const observe = { onStatus: text => updates.push(text) };
  await w.executeTool('evaluate_alternatives', { alternatives: [invalid, bandwidth(2)] }, observe);
  assert.match(updates.at(-1), /1 of 2 alternatives failed/);
  await w.executeTool('evaluate_alternatives', { alternatives: [invalid] }, observe);
  assert.match(updates.at(-1), /why the alternatives failed/);
});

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

test('changing a survey milestone does not hide a measured latency gain or earn a better ranking', async () => {
  const { workspace } = await setup('keyed-reduction');
  const w = workspace();
  const { alternatives: [trial], nonDominated } = await batch(w, { edits: [
    { find: 'Observe busy At job.busy', replace: 'Observe busy At job.completed' },
    { find: 'Duration 3 ms;', replace: 'Duration 2 ms;' },
  ] });
  assert.deepEqual(nonDominated, ['baseline']);
  assert.deepEqual(trial.changes.find(row => row[1] === 'mean-latency'),
    ['performance:survey', 'mean-latency', '3 ms', '2 ms', 'better']);
  await w.executeTool('propose_design', { designId: trial.designId, reason: 'Check the faster mapper.' });
  const { rows } = w.getProposal().comparison.groups.find(group => group.id === 'performance:survey');
  const judgement = id => rows.find(row => row.id === id).cells[1].judgement;
  assert.equal(judgement('on-time:busy'), 'unmatched', 'identical shares at different outputs are not comparable');
  assert.equal(judgement('on-time-share'), 'same');
  assert.equal(judgement('mean-latency'), 'better');
});

test('a different completion deadline affects the on-time share but not an explicitly timed milestone', async () => {
  const { workspace } = await setup('keyed-reduction');
  const w = workspace();
  const { alternatives: [trial] } = await batch(w, { edits: [{ find: 'Deadline 10 ms;', replace: 'Deadline 2 ms;' }] });
  await w.executeTool('propose_design', { designId: trial.designId, reason: 'Check the tighter deadline.' });
  const { rows } = w.getProposal().comparison.groups.find(group => group.id === 'performance:survey');
  const judgement = id => rows.find(row => row.id === id).cells[1].judgement;
  assert.equal(judgement('on-time-share'), 'unmatched');
  assert.equal(judgement('on-time:busy'), 'same');
  assert.equal(judgement('mean-latency'), 'same');
  assert.equal(judgement('within-95'), null, 'two missing percentiles do not establish equality');
});

test('changing the required output count only invalidates successful throughput', async () => {
  const { workspace } = await setup('keyed-reduction');
  const w = workspace();
  const { alternatives: [trial] } = await batch(w, { edits: [
    { find: 'Assert ferns.three {\n        Count 1;', replace: 'Assert ferns.three {\n        Count 2;' },
  ] });
  assert.deepEqual(trial.changes.map(row => [row[1], row.at(-1)]), [['completed-per-second', 'not comparable']]);
  await w.executeTool('propose_design', { designId: trial.designId, reason: 'Check two outputs.' });
  const { rows } = w.getProposal().comparison.groups.find(group => group.id === 'performance:survey');
  assert.equal(rows.find(row => row.id === 'on-time-share').cells[1].judgement, 'same');
  assert.equal(rows.find(row => row.id === 'completed-per-second').cells[1].judgement, 'unmatched');
});

/** Propose one edited draft of the uploads example and return its comparison with the baseline. */
async function uploadsComparison(edits) {
  const { workspace } = await setup('uploads');
  const w = workspace();
  const { alternatives: [trial] } = await batch(w, { edits });
  await w.executeTool('propose_design', { designId: trial.designId, reason: 'Check the event type change.' });
  const { comparison } = w.getProposal();
  const { rows } = comparison.groups.find(group => group.id === 'performance:uploads');
  return { loadChanged: comparison.loadChanged, judgement: id => rows.find(row => row.id === id).cells[1].judgement };
}

test('a milestone that observes another event type asks another question', async () => {
  const { loadChanged, judgement } = await uploadsComparison([
    { find: 'Observe failed At gateway.done Is Failed', replace: 'Observe failed At gateway.done Is TimedOut' }]);
  assert.equal(loadChanged, false);
  assert.equal(judgement('on-time:failed'), 'unmatched', 'Failed and TimedOut count different emissions in general');
  assert.notEqual(judgement('on-time-share'), 'unmatched', 'the completion measure is still comparable');
});

test('a completion type changes what completes a request, not the load offered', async () => {
  const { loadChanged, judgement } = await uploadsComparison([
    { find: 'Completion gateway.done Is Stored;', replace: 'Completion gateway.done;' }]);
  assert.equal(loadChanged, false);
  assert.equal(judgement('on-time-share'), 'unmatched');
  assert.notEqual(judgement('on-time:failed'), 'unmatched', 'the Failed milestone is still comparable');
});

test('an arrival mix offers the same load in any order, and another load with other shares', async () => {
  const reordered = await uploadsComparison([
    { find: 'Mix SmallUpload 80 %;\n      Mix LargeUpload 20 %;', replace: 'Mix LargeUpload 20 %;\n      Mix SmallUpload 80 %;' }]);
  assert.equal(reordered.loadChanged, false);
  const reshared = await uploadsComparison([
    { find: 'Mix SmallUpload 80 %;\n      Mix LargeUpload 20 %;', replace: 'Mix SmallUpload 70 %;\n      Mix LargeUpload 30 %;' }]);
  assert.equal(reshared.loadChanged, true);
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
