const assert = require('node:assert/strict');
const test = require('node:test');

async function networkStudio({ includeRun = true } = {}) {
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const { createAssistantWorkspace } = await import('../../js/architecture-studio/assistant-tools.mjs');
  const design = structuredClone(studioExamples.find(example => example.id === 'network').model);
  const result = includeRun ? analyzeArchitecture(design) : null;
  const controller = new AbortController();
  const workspace = createAssistantWorkspace({ design, result, simulate: candidate => analyzeArchitecture(candidate) });
  const executeTool = (name, args) => workspace.executeTool(name, args, { signal: controller.signal });
  return { ...workspace, executeTool, design, result, controller };
}

const changeBandwidth = { find: 'Bandwidth 1 Mbps', replace: 'Bandwidth 2 Mbps' };
const edit = (workspace, edits) => workspace.executeTool('edit_design', { designId: 'baseline', edits });

test('a candidate runs on its own DSL and is proposed without touching the open design or its run', async () => {
  const studio = await networkStudio();
  const original = structuredClone(studio.design);
  const { designId } = await edit(studio, [changeBandwidth]);
  const run = await studio.executeTool('simulate_design', { designId });
  const evidence = await studio.executeTool('read_studio', { source: 'comparison', designId });
  const table = JSON.parse(evidence.text);
  const latency = table.groups.find(group => group.id === 'performance:frames').rows.find(row => row.id === 'mean-latency');
  assert.equal(run.outcomes[0].latency.typicalMs, 14.5);
  assert.match(latency.cells[0].display, /20\.5/);
  assert.match(latency.cells[1].display, /14\.5/);
  assert.equal(studio.getProposal(), null);
  await studio.executeTool('propose_design', { designId, reason: 'Reduce transfer time on the uplink.' });
  const proposal = studio.getProposal();
  assert.equal(proposal.design.networkLinks[0].bandwidthMbps, 2);
  assert.match(proposal.dsl, /Bandwidth 2 Mbps/);
  assert.equal(proposal.reason, 'Reduce transfer time on the uplink.');
  assert.deepEqual(proposal.comparison, table, 'chat and the assistant compare the same measurements');
  assert.deepEqual(studio.design, original);
  assert.equal(studio.result.simulated.workloads[0].latency.meanMs, 20.5);
});

test('a follow-up can inspect review decisions and measure a pending proposal without applying it', async () => {
  const { createAssistantWorkspace } = await import('../../js/architecture-studio/assistant-tools.mjs');
  const { analyzeArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const studio = await networkStudio();
  const edited = await edit(studio, [changeBandwidth]);
  await studio.executeTool('propose_design', { ...edited, reason: 'Faster transfer.' });
  const next = createAssistantWorkspace({
    design: studio.design, result: studio.result, simulate: model => analyzeArchitecture(model),
    pendingProposal: { ...studio.getProposal(), decisions: ['Rejected'] },
  });
  const { designId, reviewed } = next.context().pendingProposal;
  assert.equal(reviewed.length, 1);
  assert.match(reviewed[0].label, /bandwidth/i);
  assert.equal(reviewed[0].decision, 'Rejected');
  const source = await next.executeTool('read_studio', { source: 'dsl', designId });
  assert.match(source.text, /Bandwidth 2 Mbps/);
  assert.equal(next.getProposal(), null);
  await next.executeTool('simulate_design', { designId });
  const proposal = next.getProposal();
  assert.equal(proposal.reason, 'Faster transfer.');
  assert.equal(proposal.candidate.outcomes[0].latency.typicalMs, 14.5);
  assert.equal(proposal.baseline.outcomes[0].latency.typicalMs, 20.5);
  assert.equal(studio.design.networkLinks[0].bandwidthMbps, 1);
});

test('large reviews keep all the student’s decisions available in pages outside the opening prompt', async () => {
  const { createAssistantWorkspace } = await import('../../js/architecture-studio/assistant-tools.mjs');
  const { printDesignDsl } = await import('../../js/architecture-studio/studio-dsl.mjs');
  const { design } = await networkStudio({ includeRun: false });
  const requirements = Array.from({ length: 150 }, (_, i) => ({ id: 'story' + i, title: 'Story ' + i }));
  const draft = { ...design, review: { requirements } };
  const decisions = requirements.map((_, i) => i % 2 ? 'Accepted' : 'Rejected');
  const next = createAssistantWorkspace({ design,
    pendingProposal: { design: draft, dsl: printDesignDsl(draft), reason: 'Organize the backlog.', decisions },
  });
  const { reviewed } = next.context().pendingProposal;
  assert.equal(reviewed.count, decisions.length);
  let text = '', offset = 0;
  do {
    const page = await next.executeTool(reviewed.readWith, { source: reviewed.source, designId: reviewed.designId, offset });
    text += page.text;
    offset = page.nextOffset;
  } while (offset !== null);
  const records = JSON.parse(text);
  assert.deepEqual(records.map(record => record.decision), decisions);
  assert.match(records.at(-1).label, /story149/);
});

test('chat can fill a missing run locally and compare both designs under the baseline settings', async () => {
  const studio = await networkStudio({ includeRun: false });
  const { designId } = await edit(studio, [changeBandwidth, { find: 'Seed 17;', replace: 'Seed 42;' }]);
  await studio.executeTool('simulate_design', { designId });
  await studio.executeTool('propose_design', { designId, reason: 'Faster transfer.' });
  const proposal = studio.getProposal();
  assert.equal(proposal.baseline.available, false);
  assert.equal(proposal.candidate.experiment.seed, 42);
  assert.ok(!proposal.comparison);
  const matched = await proposal.compare(studio.controller.signal);
  assert.equal(matched.baseline.experiment.seed, 17);
  assert.equal(matched.candidate.experiment.seed, 17);
  const latency = matched.comparison.groups.flatMap(group => group.rows).find(row => row.id === 'mean-latency');
  assert.equal(latency.cells[1].judgement, 'better');
  assert.equal(latency.cells[1].change, '6 ms less');
  assert.equal(proposal.design.experiment.seed, 42);
  assert.equal(studio.getProposal().candidate.experiment.seed, 42);
  assert.equal(studio.getProposal().baseline.available, false);
});

test('the assistant can retrieve the entire existing run, one field, and an applicable executable definition', async () => {
  const studio = await networkStudio();
  let text = '';
  let offset = 0;
  do {
    const page = await studio.executeTool('read_studio', { source: 'result', offset });
    text += page.text;
    offset = page.nextOffset;
  } while (offset !== null);
  assert.deepEqual(JSON.parse(text), JSON.parse(JSON.stringify(studio.result)));
  const trace = await studio.executeTool('read_studio', { source: 'result', path: ['trace', '0'] });
  assert.deepEqual(JSON.parse(trace.text), JSON.parse(JSON.stringify(studio.result.trace[0])));
  const definition = await studio.executeTool('read_studio', { source: 'definitions', path: ['nodes', 'axiom:admission', 'data', 'definition'] });
  assert.match(definition.text, /waiting place/);
  await assert.rejects(studio.executeTool('read_studio', { source: 'result', path: ['constructor'] }), /No output/);
});

test('invalid DSL edits, missing results, and aborted requests leave the baseline intact', async () => {
  const studio = await networkStudio({ includeRun: false });
  const before = studio.context().dsl;
  await assert.rejects(edit(studio, [changeBandwidth, { find: 'Lanes 1;', replace: 'Lanes 2;' }]), /exactly once/);
  await assert.rejects(edit(studio, [{ find: 'Bandwidth 1 Mbps', replace: 'Bandwidth -1 Mbps' }]), /line/i);
  assert.deepEqual(studio.context().dsl, before);
  assert.equal(studio.getProposal(), null);
  await assert.rejects(studio.executeTool('read_studio', { source: 'result' }), /No completed result/);
  const summary = await studio.executeTool('simulate_design', { designId: 'baseline' });
  assert.equal(summary.outcomes[0].latency.typicalMs, 20.5);
  studio.controller.abort();
  await assert.rejects(edit(studio, [changeBandwidth]), { name: 'AbortError' });
});

test('availability advice receives failure assumptions and distinguishes measured readiness from a missing run', async () => {
  const unrun = await networkStudio({ includeRun: false });
  assert.ok(!unrun.context().run.available);
  const noEvidence = unrun.localSummary('The provider returned no final text.');
  assert.match(noEvidence, /Architecture Studio results for Two-device uplink/);
  assert.match(noEvidence, /no completed simulation/);
  assert.match(noEvidence, /no host or component failures/);
  assert.doesNotMatch(noEvidence, /100%/);

  const studio = await networkStudio();
  const context = studio.context();
  assert.equal(context.failureAssumptions.hostCount, 2);
  assert.deepEqual(context.failureAssumptions.hostsWithFailureLaws, []);
  const [service] = context.run.availability;
  assert.equal(service.id, 'frames');
  assert.equal(service.simulatedReadiness.mean, 1);
  assert.equal(service.runsWithServiceLoss, 0);
  assert.equal(service.exactService.availability, 1);
  const summary = studio.localSummary('The provider returned no final text.');
  assert.match(summary, /frames was ready for 100% of the simulated time/);
});
