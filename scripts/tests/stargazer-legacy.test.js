const assert = require('node:assert/strict');
const { test } = require('node:test');

const bridge = import('../../js/voidbound/legacy-bridge.mjs');
const designs = import('../../js/voidbound/exercises/dead-air-design.mjs');
const content = import('../../js/voidbound/exercises/dead-air.mjs');
const records = import('../../js/voidbound/decision-record.mjs');
const tables = import('../../js/voidbound/quality-table.mjs');
const saves = import('../../js/voidbound/voyage-save.mjs');
const simulation = import('../../js/voidbound/simulation.mjs');
const models = import('../../js/voidbound/studio-model.mjs');

const quotes = ['Mara Voss — Both instances stopped when rail A tripped. Rail B stayed live.'];

// The products of a student who finished Dead Air with `optionId`, built from the option's own design.
async function finished(optionId, { primaryOnB = false } = {}) {
  const { options, startingDesign } = await designs;
  const { deadAir } = await content;
  const { draftRecord } = await records;
  const { qualityTable } = await tables;
  const { emptyProducts } = await saves;
  const option = options.find(item => item.id === optionId);
  const model = option.build(startingDesign());
  if (primaryOnB) {
    for (const instance of model.instances) {
      if (instance.id === 'primary') instance.host = 'RailB';
      if (instance.id === 'spare') instance.host = 'RailA';
    }
  }
  const products = emptyProducts();
  Object.assign(products.design, { model, readiness: option.readiness, readinessChosen: true, optionId, meetsCard: true });
  products.decide.record = { ...draftRecord(deadAir, qualityTable(deadAir, optionId), optionId), revisitIf: ['both-rails'], sentence: 'Our reason.' };
  products.guard.checks = [{ checkId: 'drill', passed: true }, { checkId: 'each-rail', passed: false }, { checkId: 'each-rail', passed: true }];
  return products;
}

for (const optionId of ['passive-redundancy', 'active-redundancy']) {
  test(`Dead Air hands mission 4 an air plan it accepts (${optionId})`, async () => {
    const { legacyDeployment } = await bridge;
    const { evaluateMission } = await simulation;
    const { missionDesign } = await models;
    const entry = legacyDeployment({ products: await finished(optionId), quotes, notes: '' });
    const rescue = missionDesign(3, { scheduling: 'deadline', voice: 'short', charts: 'full' }, entry.plan);
    const trial = evaluateMission(3, rescue, undefined, entry.airDesign);
    assert.equal(trial.passed, true, trial.feedback);
  });
}

test('legacy plan from primary on B', async () => {
  const { legacyDeployment } = await bridge;
  const entry = legacyDeployment({ products: await finished('passive-redundancy', { primaryOnB: true }), quotes, notes: '' });
  assert.deepEqual(entry.plan, { replication: 'replicated', placement: 'isolated' });
  const active = legacyDeployment({ products: await finished('active-redundancy'), quotes, notes: '' });
  assert.deepEqual(active.plan, { replication: 'active', placement: 'isolated' });
});

test('the log fields exist', async () => {
  const { legacyDeployment } = await bridge;
  const entry = legacyDeployment({ products: await finished('passive-redundancy'), quotes, notes: 'Test each rail.' });
  const [requirement] = entry.design.review.requirements;
  const [decision] = entry.design.review.decisions;
  assert.match(requirement.markdown, /Both instances stopped/);
  assert.match(requirement.markdown, /Test each rail\./);
  assert.equal(decision.id, 'dead-air-decision');
  for (const field of ['choice', 'alternatives', 'consequences']) assert.match(decision[field], /\S/, field);
  assert.match(decision.evidence, /Both instances stopped/);
  assert.deepEqual(entry.verification, [
    'Stop the primary controller’s program, as yesterday’s drill did: passed on Kite’s patch',
    'Cut each rail in turn: failed on Kite’s patch',
    'Cut each rail in turn: passed after Kite’s repair',
  ]);
  assert.equal(entry.trace.length, 2);
  assert.match(entry.trace[0], /^Rail A fails at tick 10\. The spare on rail B takes over at tick 16/);
  assert.match(entry.trace[1], /^Rail B fails at tick 10/);
});
