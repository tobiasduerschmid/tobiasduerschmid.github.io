// The Code view of a design whose recorded tactic replicates a watched component: the tactic also gives each replica
// the watchdog's attachments, an edit of a named connector, which the code of the replicas must not trip over.
const assert = require('node:assert/strict');
const test = require('node:test');
const { gatedDesign } = require('./helpers/architecture-studio-watch-models.js');

const codeModel = import('../../js/architecture-studio/code-model.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');

test('the code of a design that replicates a watched component, as a warm spare or not, can be built', async () => {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  for (const standby of [false, true]) {
    const design = { ...gatedDesign({ method: 'heartbeat' }), tacticApplications: [{ id: 'copy', request: {
      id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff', requireDistinctHosts: false,
      replicas: [{ id: 'spare', host: 'Machine', ...(standby && { standby: true }) }],
    } }] };
    const code = buildCodeModel(design, inspectArchitecture(design));
    assert.equal(code.tactics.length, 1, `standby ${standby}: one tactic in the code`);
  }
});
