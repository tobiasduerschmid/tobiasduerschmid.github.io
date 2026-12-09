const { test } = require('node:test');
const assert = require('node:assert/strict');

const scenario = {
  id: 'QS-1', quality: 'Performance', source: 'Spacecraft', stimulus: 'A frame arrives', environment: 'During contact',
  artifact: 'Relay', response: 'archive the frame', measure: 'At least 95% within one second',
  workload: 'contact', metric: 'on-time', threshold: 95, deadlineMs: 1000,
};

async function studio() {
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  const analysis = await import('../../js/architecture-studio/analysis.mjs');
  const { checkScenario, scenarioChecks } = await import('../../js/architecture-studio/scenario-checks.mjs');
  return { ...analysis, model, checkScenario, scenarioChecks };
}

test('independent deadlines measure the same requests without changing the workload, trace or milestones', async () => {
  const { model, analyzeArchitecture, scenarioChecks } = await studio();
  const before = analyzeArchitecture(model);
  model.review = { scenarios: [scenario, { ...scenario, id: 'Fast', deadlineMs: 1 }, { ...scenario, id: 'Long', deadlineMs: 50000 }] };
  const original = structuredClone(model);
  const result = analyzeArchitecture(model);
  const checks = scenarioChecks(model, result);
  assert.equal(checks[0].actual, 100);
  assert.match(checks[0].detail, /640 of 640/);
  assert.equal(checks[1].actual, 0);
  assert.deepEqual(checks.map(row => row.status), ['Met', 'Missed', 'Insufficient evidence']);
  assert.deepEqual(model, original);
  assert.deepEqual(result.trace, before.trace);
  assert.equal(result.simulated.workloads[0].observations, undefined);
  assert.deepEqual(result.simulated.workloads[0].deadlineProbability, before.simulated.workloads[0].deadlineProbability);
});

test('targets use the named response, measurement units and inclusive boundaries, including zero', async () => {
  const { model, analyzeArchitecture, checkScenario } = await studio();
  const load = model.workloads[0];
  load.observations = [{ id: 'saved', output: load.completion, deadlineMs: 5 }];
  const target = { ...scenario, milestone: 'saved' };
  model.review = { scenarios: [target] };
  const run = analyzeArchitecture(model);
  assert.equal(run.simulated.workloads[0].observations[0].onTime, 0);
  assert.equal(checkScenario(model, target, run).status, 'Met');
  const measured = run.simulated.workloads[0];
  for (const [metric, threshold, worse] of [
    ['energy', run.simulated.observedWindowEnergyJ.mean, -1], ['throughput', measured.throughputPerSecond.mean, 1],
    ['p95-latency', measured.latency.p95Ms, -1], ['mean-latency', measured.latency.meanMs, -1],
  ]) {
    assert.equal(checkScenario(model, { ...scenario, metric, threshold }, run).status, 'Met', metric);
    assert.equal(checkScenario(model, { ...scenario, metric, threshold: threshold + worse }, run).status, 'Missed', metric);
  }
  for (const metric of ['readiness', 'recovery']) {
    assert.equal(checkScenario(model, { ...scenario, metric }, run).status, 'Insufficient evidence');
  }
  for (const host of model.hosts) Object.assign(host, { mttfMs: 200, mttrMs: 200 });
  const faults = analyzeArchitecture(model);
  assert.equal(checkScenario(model, { ...scenario, metric: 'readiness', threshold: 0 }, faults).status, 'Met');
  assert.equal(checkScenario(model, { ...scenario, metric: 'recovery', threshold: 0 }, faults).status, 'Missed');
});

test('conceptual and broken mappings remain editable without blocking a run or borrowing its evidence', async () => {
  const { model, analyzeArchitecture, checkScenario, parseDesignDsl, printDesignDsl } = await studio();
  model.review = { scenarios: [{ ...scenario, workload: undefined }, { ...scenario, id: 'Gone', milestone: 'removed' },
    { ...scenario, id: 'Manual', metric: 'manual', workload: undefined }] };
  const restored = parseDesignDsl(printDesignDsl(model));
  const run = analyzeArchitecture(restored);
  const checks = restored.review.scenarios.map(item => checkScenario(restored, item, run));
  assert.deepEqual(checks.map(check => check.status), ['Needs mapping', 'Needs mapping', 'Manual verification']);
  assert.equal(restored.review.scenarios[1].artifact, 'Relay');
  for (const threshold of [-1, 101]) {
    const invalid = printDesignDsl(model).replace('Threshold 95;', 'Threshold ' + threshold + ';');
    assert.throws(() => parseDesignDsl(invalid));
  }
});

test('run reuse depends on measured windows, not narrative or threshold changes', async () => {
  const { model } = await studio();
  const { createRunCache } = await import('../../js/architecture-studio/comparison-runs.mjs');
  const runs = createRunCache();
  model.review = { scenarios: [{ ...scenario }] };
  runs.put(model, model.experiment, { simulated: { workloads: [] } });
  Object.assign(model.review.scenarios[0], { response: 'persist each frame', threshold: 99 });
  assert.ok(runs.get(model, model.experiment));
  model.review.scenarios[0].deadlineMs = 450;
  assert.equal(runs.get(model, model.experiment), null);
});

test('agents can draft, inspect, revise and separately propose requirements on an empty design', async () => {
  const { blankModel } = await import('../../js/architecture-studio/model.mjs');
  const { createAssistantWorkspace } = await import('../../js/architecture-studio/assistant-tools.mjs');
  const { proposalChanges } = await import('../../js/architecture-studio/proposal-changes.mjs');
  const { parseDesignDsl } = await studio();
  const design = blankModel();
  const workspace = createAssistantWorkspace({ design });
  const requirement = { id: 'FR-1', title: 'Archive frames', markdown: '## Ground station\n\n- **Keep** each frame.' };
  const concept = { ...scenario, requirement: requirement.id, rationale: 'Allow time for the next processing stage.' };
  delete concept.workload;
  const added = await workspace.executeTool('edit_requirements', { designId: 'baseline', requirements: [requirement], scenarios: [concept] });
  const edited = await workspace.executeTool('edit_requirements', { ...added, scenarios: [{ id: 'QS-1', threshold: 97 }] });
  const read = await workspace.executeTool('read_studio', { source: 'requirements', ...edited });
  const { requirements, scenarios, checks } = JSON.parse(read.text);
  assert.deepEqual(requirements, [requirement]);
  assert.deepEqual(scenarios, [{ ...concept, threshold: 97 }]);
  assert.equal(checks[0].status, 'Needs mapping');
  assert.equal(workspace.getProposal(), null);
  await workspace.executeTool('propose_design', { ...edited, reason: 'Review these proposed thresholds.' });
  const proposed = parseDesignDsl(workspace.getProposal().dsl);
  assert.deepEqual(proposed.review.requirements, [requirement]);
  assert.equal(design.review, undefined);
  const plan = proposalChanges(design, proposed);
  assert.equal(plan.changes.length, 2);
  const functional = plan.merge(index => plan.changes[index].label.includes('FR-1'));
  assert.deepEqual(functional.review.requirements, [requirement]);
  assert.equal(functional.review.scenarios, undefined);
  await assert.rejects(workspace.executeTool('edit_requirements', { ...edited, scenarios: [{ id: 'QS-1', threshold: 110 }] }));
  assert.deepEqual(workspace.getProposal().design, proposed);
});

test('mixed acceptance criteria survive DSL round trips and reject incomplete or contradictory stories', async () => {
  const { model, printDesignDsl, parseDesignDsl, validateArchitecture } = await studio();
  const requirement = {
    id: 'FR-1', title: 'Retrieve a frame',
    story: { asA: 'mission operator', iWant: 'to retrieve a frame', soThat: 'I can investigate signal loss' },
    criteria: [
      { id: 'Found', given: 'a frame', when: 'I search', then: 'show its timestamp' },
      { id: 'Missing', markdown: 'When missing, **explain** why.' },
    ],
  };
  model.review = { requirements: [requirement] };
  assert.deepEqual(parseDesignDsl(printDesignDsl(model)).review, model.review);
  for (const change of [
    { story: { ...requirement.story, iWant: '   ' } },
    { criteria: [{ id: 'Partial', given: 'a frame', when: 'I search' }] },
    { criteria: [{ ...requirement.criteria[0], markdown: 'another format' }] },
    { criteria: [requirement.criteria[0], requirement.criteria[0]] },
  ]) {
    const invalid = { ...model, review: { requirements: [{ ...requirement, ...change }] } };
    assert.ok(validateArchitecture(invalid).length);
  }
});

test('renaming mapped workloads and milestones keeps scenario links, deleting a milestone requires a repair', async () => {
  const { model, checkScenario } = await studio();
  const { diagramUpdate } = await import('../../js/architecture-studio/diagram-edits.mjs');
  model.workloads[0].observations = [{ id: 'saved', output: model.workloads[0].completion }];
  model.review = { scenarios: [{ ...scenario, milestone: 'saved' }] };
  const view = { kind: 'workload' };
  const update = (design, id, patch) => diagramUpdate(design, view, { kind: 'node', id: 'workload:' + id }, patch).model;
  const renamed = update(model, 'contact', {
    id: 'stream', observations: [{ id: 'archived', output: model.workloads[0].completion }], milestoneRenames: [['saved', 'archived']],
  });
  assert.deepEqual(renamed.review.scenarios[0], { ...scenario, workload: 'stream', milestone: 'archived' });
  assert.equal(checkScenario(renamed, renamed.review.scenarios[0]).status, 'Ready to run');
  const removed = update(renamed, 'stream', { observations: undefined });
  assert.equal(checkScenario(removed, removed.review.scenarios[0]).status, 'Needs mapping');
  assert.equal(removed.review.scenarios[0].response, scenario.response);
});

test('version comparison shows each threshold and its own verdict even when the two designs share a run', async () => {
  const { model, analyzeArchitecture, inspectArchitecture } = await studio();
  const { comparisonTable } = await import('../../js/architecture-studio/version-comparison.mjs');
  const result = analyzeArchitecture(model);
  const entries = [10, 1500].map(threshold => {
    const design = { ...model, review: { scenarios: [{ ...scenario, metric: 'p95-latency', threshold }] } };
    return { design, result, inspection: inspectArchitecture(design) };
  });
  const group = comparisonTable(entries).groups.find(row => row.label === 'Quality attribute scenarios');
  assert.match(group.rows[0].cells[0].display, /10 ms · Missed/);
  assert.match(group.rows[0].cells[1].display, /1500 ms · Met/);
});
