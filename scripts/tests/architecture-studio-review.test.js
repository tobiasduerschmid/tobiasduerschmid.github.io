const { test } = require('node:test');
const assert = require('node:assert/strict');

async function example() {
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(entry => entry.id === 'relay').model);
  model.review = {
    modules: [
      { id: 'Console', layer: 3, uses: ['Control'], realizes: ['Receiver'], team: 'Operators', file: 'console/' },
      { id: 'Control', layer: 2, uses: ['ArchiveAdapter'] },
      { id: 'ArchiveAdapter', layer: 1, realizes: ['Archive'] },
    ],
    scenarios: [{ id: 'TimelyArchive', source: 'Ground station', stimulus: 'Frame arrival', environment: 'Contact window',
      artifact: 'Archive', response: 'Write the complete frame', measure: 'Within 1200 ms', workload: 'contact' }],
    decisions: [{ id: 'Capacity', driver: 'TimelyArchive', alternatives: 'Shared or independent CPU', choice: 'Shared lanes',
      evidence: 'Compare the contact workload', consequences: 'A single device failure can stop all decoding' }],
  };
  return model;
}

test('review checks allowed module uses separately from runtime connections and physical allocation', async () => {
  const { assessArchitectureReview } = await import('../../js/architecture-studio/analysis.mjs');
  const model = await example();
  assert.equal(typeof assessArchitectureReview, 'function', 'the architecture review can be checked through the public API');
  assert.deepEqual(assessArchitectureReview(model), []);
  model.review.modules[0].uses = ['ArchiveAdapter'];
  model.review.modules[2].parent = 'Control';
  model.review.modules[1].parent = 'ArchiveAdapter';
  const findings = assessArchitectureReview(model);
  assert.ok(findings.some(entry => entry.id === 'Console' && /3.*1/.test(entry.message)));
  assert.ok(findings.some(entry => /cycle/i.test(entry.message)));
  model.review.modules[0].uses = ['Control'];
  model.review.modules[2].parent = undefined;
  model.review.scenarios[0].milestone = 'missing';
  assert.deepEqual(assessArchitectureReview(model).map(entry => entry.id), ['TimelyArchive']);
});

test('an architecture review survives full System DSL export into a fresh model and can be edited as source', async () => {
  const { printArchitectureDsl, applyArchitectureDsl } = await import('../../js/architecture-studio/studio-dsl.mjs');
  const { blankModel } = await import('../../js/architecture-studio/model.mjs');
  const model = await example();
  const view = { kind: 'topology', notation: 'document' };
  const source = printArchitectureDsl(model, view);
  assert.match(source, /Module Console/);
  const restored = applyArchitectureDsl(blankModel(), view, source.replace('"Operators"', '"Venue team"'));
  assert.deepEqual(restored.review.scenarios, model.review.scenarios);
  assert.deepEqual(restored.review.decisions, model.review.decisions);
  assert.equal(restored.review.modules[0].team, 'Venue team');
});
