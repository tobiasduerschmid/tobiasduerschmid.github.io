const assert = require('node:assert/strict');
const test = require('node:test');

async function relayWithUnhandledInput() {
  const { studioExamples } = await import('../../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.model.title === 'Interplanetary Relay').model);
  model.types.find(type => type.id === 'Decoder').inputs.push({ id: 'input1', event: 'Frame' });
  return model;
}

test('a wire and an offered workload both identify the input, event and shared behavior needed to run', async () => {
  const { validateArchitecture } = await import('../../js/architecture-studio/analysis.mjs');
  const model = await relayWithUnhandledInput();
  model.connections.push({ id: 'spare', from: 'receiver.dispatch', to: 'decoder4.input1', mode: 'dispatch', delayMs: 0 });
  model.workloads[0].target = 'decoder4.input1';
  assert.deepEqual(validateArchitecture(model), []);
  const problems = validateArchitecture(model, { forRun: true }).filter(issue => issue.missingHandler);
  assert.deepEqual(problems.map(issue => issue.path).sort(), ['connections[10].to', 'workloads[0].target']);
  for (const issue of problems) {
    assert.deepEqual(issue.missingHandler, { endpoint: 'decoder4.input1', typeId: 'Decoder', portId: 'input1', event: 'Frame' });
    assert.match(issue.message, /Frame/);
    assert.match(issue.message, /Decoder behavior/i);
  }
});

test('a missing subscriber handler inside an assembly points to its authored arm and actual shared type', async () => {
  const { validateArchitecture, namedConnectorProtocols } = await import('../../js/architecture-studio/analysis.mjs');
  const model = await relayWithUnhandledInput();
  model.connectorTypes = [{ id: 'Bus', kind: 'publish-subscribe',
    roles: namedConnectorProtocols['publish-subscribe'].roles.map(role => ({ ...role, event: 'Frame' })) }];
  const [publisher, subscriber] = model.connectorTypes[0].roles;
  model.assemblyLibrary = [{ id: 'Stage', kind: 'component', hostRoles: ['cpu'], inputs: [], outputs: [],
    instances: [{ id: 'leaf', type: 'Decoder', host: 'cpu', queue: 1 }], connections: [],
    connectorInstances: [{ id: 'bus', type: 'Bus', attachments: [
      { role: publisher.id, endpoint: 'leaf.decoded' }, { role: subscriber.id, endpoint: 'leaf.input1' },
    ] }] }];
  model.assemblies = [{ id: 'spareStage', definition: 'Stage', hosts: { cpu: 'Compute' } }];
  const [issue] = validateArchitecture(model, { forRun: true }).filter(issue => issue.missingHandler);
  assert.ok(issue, 'the named subscriber needs executable behavior');
  assert.equal(issue.path, 'assemblyLibrary[0].connectorInstances[0].attachments[1].endpoint');
  assert.equal(issue.missingHandler.endpoint, 'spareStage/leaf.input1');

  model.assemblyLibrary[0].connectorInstances = [];
  model.assemblyLibrary[0].connections = [{ id: 'feedback', from: 'leaf.decoded', to: 'leaf.input1', mode: 'queue', delayMs: 0 }];
  const [wire] = validateArchitecture(model, { forRun: true }).filter(issue => issue.missingHandler);
  assert.equal(wire.path, 'assemblyLibrary[0].connections[0].to');
  assert.equal(wire.missingHandler.endpoint, 'spareStage/leaf.input1');
});
