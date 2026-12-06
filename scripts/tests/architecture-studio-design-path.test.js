const assert = require('node:assert/strict');
const test = require('node:test');

const designPathModule = import('../../js/architecture-studio/design-path.mjs')
  .catch(error => ({ loadError: error.message }));
const diagram = import('../../js/architecture-studio/diagram-model.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const models = import('../../js/architecture-studio/model.mjs');

const topology = { kind: 'topology' };
const library = { kind: 'library' };
const workload = { kind: 'workload' };
const stepOrder = ['requirements', 'components', 'connectors', 'behavior', 'deployment', 'workload', 'simulate', 'improve'];

async function setup() {
  const api = await designPathModule;
  assert.equal(api.loadError, undefined, 'Load the design path');
  return { ...api, ...await diagram, ...await analysis, blankModel: (await models).blankModel, examples: (await examples).studioExamples };
}

function example(api, id) {
  return structuredClone(api.examples.find(item => item.id === id).model);
}

function pathFor(api, model, run = 'none') {
  return api.designPath(model, { issues: api.validateArchitecture(model, { forRun: true }), run });
}

function step(path, id) {
  return path.steps.find(item => item.id === id);
}

function states(path) {
  return Object.fromEntries(path.steps.map(item => [item.id, item.state]));
}

function starterDesign(api) {
  return api.diagramAdd(api.blankModel(), topology, 'component').model;
}

test('a blank design starts at Requirements and locks Improve', async () => {
  const api = await setup();
  const path = pathFor(api, api.blankModel());
  assert.deepEqual(path.steps.map(item => item.id), stepOrder);
  assert.equal(path.next, 'requirements');
  assert.equal(step(path, 'requirements').state, 'todo');
  assert.deepEqual(step(path, 'requirements').action, { label: 'Define requirements', kind: 'view', view: 'requirements' });
  assert.equal(step(path, 'components').state, 'todo');
  assert.deepEqual(step(path, 'components').action, { label: 'Add component', kind: 'add', view: 'topology', tool: 'component' });
  assert.equal(step(path, 'improve').state, 'locked');
});

test('a functional requirement or a conceptual scenario advances a blank design to Components', async () => {
  const api = await setup();
  const model = api.blankModel();
  for (const review of [
    { requirements: [{ id: 'FR-1', title: 'Archive frames' }] },
    { scenarios: [{ id: 'QS-1', source: 'Spacecraft', stimulus: 'A frame arrives', environment: 'During contact',
      artifact: 'Relay', response: 'Archive the frame', measure: 'Within one second' }] },
  ]) {
    const path = pathFor(api, { ...model, review });
    assert.equal(step(path, 'requirements').state, 'done');
    assert.equal(step(path, 'requirements').action.view, 'requirements');
    assert.equal(path.next, 'components');
  }
});

test('one starter component is runnable but marks Behavior and Deployment as defaults', async () => {
  const api = await setup();
  const path = pathFor(api, starterDesign(api));
  assert.deepEqual(states(path), {
    requirements: 'todo', components: 'done', connectors: 'done', behavior: 'defaults', deployment: 'defaults',
    workload: 'todo', simulate: 'todo', improve: 'locked',
  });
  assert.equal(path.next, 'workload');
  assert.equal(step(path, 'workload').advice, 'No workload yet. A workload says how the system is used and what response you need.');
  assert.deepEqual(step(path, 'workload').action, { label: 'Add workload', kind: 'add', view: 'workload-diagram', tool: 'workload' });
});

test('the defaults steps name the starter type and the automatic host', async () => {
  const api = await setup();
  const path = pathFor(api, starterDesign(api));
  const behavior = step(path, 'behavior');
  assert.equal(behavior.advice, 'Component1 still uses the starter behavior: 10 ms of processing, then one event out. Set the processing times your design assumes.');
  assert.equal(behavior.action.label, 'Open Component1 behavior');
  assert.equal(behavior.action.kind, 'locate');
  assert.deepEqual(behavior.action.target.view, { kind: 'behavior', typeId: 'Component1' });
  const deployment = step(path, 'deployment');
  assert.equal(deployment.advice, 'Every component runs on one automatic host with a single processing lane. Add hosts and lanes to model your hardware.');
  assert.deepEqual(deployment.action, { label: 'Open Deployment', kind: 'view', view: 'deployment-diagram' });
});

test('several starter types are named together in one sentence', async () => {
  const api = await setup();
  const second = api.diagramAdd(starterDesign(api), topology, 'component').model;
  assert.match(step(pathFor(api, second), 'behavior').advice, /^Component1 and Component2 still use the starter behavior: /);
});

test('a workload makes Simulate next, and a current run moves next to the first defaults step', async () => {
  const api = await setup();
  const { model } = api.diagramAdd(starterDesign(api), workload, 'workload');
  const beforeRun = pathFor(api, model);
  assert.equal(beforeRun.next, 'simulate');
  assert.equal(step(beforeRun, 'simulate').advice, 'Run the workloads against this design.');
  assert.deepEqual(step(beforeRun, 'simulate').action, { label: 'Run simulation', kind: 'run' });
  const afterRun = pathFor(api, model, 'current');
  assert.equal(step(afterRun, 'simulate').state, 'done');
  assert.equal(step(afterRun, 'improve').state, 'open');
  assert.equal(afterRun.next, 'behavior');
});

test('the relay example with current results points at Improve', async () => {
  const api = await setup();
  const path = pathFor(api, example(api, 'relay'), 'current');
  assert.equal(step(path, 'requirements').state, 'todo');
  for (const id of stepOrder.slice(1, -1)) assert.equal(step(path, id).state, 'done', `${id} is done`);
  assert.equal(path.next, 'improve');
  assert.equal(step(path, 'improve').advice, 'Save a version, change one thing, and compare the versions.');
  assert.deepEqual(step(path, 'improve').action, { label: 'Open styles and tactics', kind: 'view', view: 'design' });
  assert.equal(step(path, 'components').status, '8 components of 5 types');
  assert.equal(step(path, 'connectors').status, '10 connectors');
  assert.equal(step(path, 'workload').status, '1 workload');
  assert.equal(step(path, 'simulate').status, 'Results are current');
});

test('a connected input without a handler needs attention at Behavior and locates the port', async () => {
  const api = await setup();
  const relay = example(api, 'relay');
  relay.types.find(type => type.id === 'Archive').handlers = [];
  const path = pathFor(api, relay);
  assert.equal(step(path, 'behavior').state, 'attention');
  assert.equal(step(path, 'connectors').state, 'done', 'the wire itself is not the problem');
  assert.equal(path.next, 'behavior');
  const { action } = step(path, 'behavior');
  assert.equal(action.kind, 'locate');
  assert.equal(action.label, 'Open Archive behavior');
  assert.deepEqual(action.target.view, { kind: 'behavior', typeId: 'Archive' });
  assert.equal(action.target.id, 'input:write');
});

test('an unattached connector needs attention at Connectors although wires exist', async () => {
  const api = await setup();
  const typed = api.diagramAdd(example(api, 'relay'), library, 'connector-type');
  const connectorType = typed.model.connectorTypes[0].id;
  const placed = api.diagramAdd(typed.model, topology, `connector-type:${connectorType}`);
  const path = pathFor(api, placed.model);
  assert.equal(step(path, 'connectors').state, 'attention');
  assert.equal(path.next, 'connectors');
  assert.equal(step(path, 'connectors').action.kind, 'locate');
});

test('two unconnected components make Connectors next and point at an output port', async () => {
  const api = await setup();
  const second = api.diagramAdd(starterDesign(api), topology, 'component').model;
  const path = pathFor(api, second);
  assert.equal(step(path, 'connectors').state, 'todo');
  assert.equal(path.next, 'connectors');
  const { target } = step(path, 'connectors').action;
  assert.deepEqual([target.view, target.id, target.port], [topology, `instance:${second.instances[0].id}`, 'send']);
});

test('a stale run needs attention at Simulate', async () => {
  const api = await setup();
  const path = pathFor(api, example(api, 'relay'), 'stale');
  assert.equal(step(path, 'simulate').state, 'attention');
  assert.equal(step(path, 'simulate').advice, 'The design changed after the last run.');
  assert.deepEqual(step(path, 'simulate').action, { label: 'Run simulation', kind: 'run' });
  assert.equal(step(path, 'improve').state, 'open');
  assert.equal(path.next, 'simulate');
});

test('editing the starter processing time or the automatic host turns its step to done', async () => {
  const api = await setup();
  const model = starterDesign(api);
  const [type] = model.types;
  const [host] = model.hosts;
  assert.equal(api.isStarterBehavior(type), true);
  assert.equal(api.isStarterHost(host), true);
  type.handlers[0].outcomes[0].durationMs = 25;
  host.slots = 2;
  assert.equal(api.isStarterBehavior(type), false);
  assert.equal(api.isStarterHost(host), false);
  const path = pathFor(api, model);
  assert.equal(step(path, 'behavior').state, 'done');
  assert.equal(step(path, 'deployment').state, 'done');
});
