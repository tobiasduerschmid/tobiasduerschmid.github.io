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
const stepOrder = ['requirements', 'types', 'architecture', 'availability', 'deployment', 'workload', 'simulate', 'improve'];
const stepLabels = ['Requirements', 'Component types', 'Architecture', 'Availability', 'Deployment', 'Workload', 'Simulate', 'Improve'];
const defineTypeAction = { label: 'Define a component type', kind: 'add', view: 'library', tool: 'component' };
const starterAdvice = 'Component1 still uses the starter behavior: 10 ms of processing, then one event out. Set the processing times your design assumes.';
const requirement = { requirements: [{ id: 'FR-1', title: 'Archive frames' }] };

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

/** What a step says and offers: the four fields the guide shows. */
function guidance({ state, status, advice, action }) {
  return { state, status, advice, action };
}

/** A design with one type from the Components view's Component type tool, placed nowhere. */
function definedType(api, model = api.blankModel()) {
  return api.diagramAdd(model, library, 'component').model;
}

function starterDesign(api) {
  return api.diagramAdd(api.blankModel(), topology, 'component').model;
}

const editType = id => ({ label: `Edit ${id}`, kind: 'locate', target: { view: library, kind: 'node', id: `type:${id}` } });

/** The model with a purpose on each of its types without a Watch, as a student writes it in Components. */
function withPurposes(model) {
  for (const type of model.types.filter(item => !item.watch)) type.purpose = `Does the work of ${type.id}`;
  return model;
}

test('a blank design starts at Requirements, has eight steps and locks Improve', async () => {
  const api = await setup();
  const path = pathFor(api, api.blankModel());
  assert.deepEqual(path.steps.map(item => item.id), stepOrder);
  assert.deepEqual(path.steps.map(item => item.label), stepLabels);
  assert.equal(path.next, 'requirements');
  assert.equal(step(path, 'requirements').state, 'todo');
  assert.deepEqual(step(path, 'requirements').action, { label: 'Define requirements', kind: 'view', view: 'requirements' });
  assert.equal(step(path, 'improve').state, 'locked');
});

test('Component types is not started on a design without component types and offers to define one', async () => {
  const api = await setup();
  assert.deepEqual(guidance(step(pathFor(api, api.blankModel()), 'types')), {
    state: 'todo',
    status: 'no component types yet',
    advice: 'Say which kinds of parts the system has. A component type states what it receives, how long it works, and what it sends.',
    action: defineTypeAction,
  });
});

test('a functional requirement or a conceptual scenario advances a blank design to Component types', async () => {
  const api = await setup();
  const model = api.blankModel();
  for (const review of [
    requirement,
    { scenarios: [{ id: 'QS-1', source: 'Spacecraft', stimulus: 'A frame arrives', environment: 'During contact',
      artifact: 'Relay', response: 'Archive the frame', measure: 'Within one second' }] },
  ]) {
    const path = pathFor(api, { ...model, review });
    assert.equal(step(path, 'requirements').state, 'done');
    assert.equal(step(path, 'requirements').action.view, 'requirements');
    assert.equal(path.next, 'types');
  }
});

test('the Components view’s Component type tool gives a starter type, which Component types reads as defaults, placed or not', async () => {
  const api = await setup();
  const expected = { state: 'defaults', status: '1 type on the starter behavior', advice: starterAdvice, action: editType('Component1') };
  const unplaced = definedType(api);
  assert.equal(api.isStarterBehavior(unplaced.types[0]), true);
  assert.deepEqual(guidance(step(pathFor(api, unplaced), 'types')), expected);
  assert.deepEqual(guidance(step(pathFor(api, starterDesign(api)), 'types')), expected);
});

test('several starter types are named together in one sentence', async () => {
  const api = await setup();
  const second = api.diagramAdd(starterDesign(api), topology, 'component').model;
  const types = step(pathFor(api, second), 'types');
  assert.equal(types.status, '2 types on the starter behavior');
  assert.match(types.advice, /^Component1 and Component2 still use the starter behavior: /);
});

test('a type without a rule reads as defaults and comes before a starter type', async () => {
  const api = await setup();
  const model = definedType(api);
  model.types.push({ id: 'Empty', inputs: [], outputs: [], handlers: [] });
  assert.deepEqual(guidance(step(pathFor(api, model), 'types')), {
    state: 'defaults',
    status: '1 type without a rule',
    advice: 'Empty receives nothing yet. Say what it receives, how long it works, and what it sends.',
    action: editType('Empty'),
  });
});

test('a watchdog type, which has no rule and no responsibility of its own, never makes Component types read defaults', async () => {
  const api = await setup();
  const path = pathFor(api, withPurposes(example(api, 'watched-worker')));
  assert.equal(step(path, 'types').state, 'done');
  assert.equal(step(path, 'types').status, '1 component type');
  const watchdogOnly = api.diagramAdd(api.blankModel(), library, 'component-kind:ping-echo-watchdog').model;
  assert.equal(step(pathFor(api, watchdogOnly), 'types').state, 'todo', 'a watchdog type is not a component type of the work');
});

test('a connected input without a handler needs attention at Component types and locates the port', async () => {
  const api = await setup();
  const relay = example(api, 'relay');
  relay.types.find(type => type.id === 'Archive').handlers = [];
  const issues = api.validateArchitecture(relay, { forRun: true });
  const [problem] = issues.filter(issue => issue.missingHandler);
  const path = api.designPath(relay, { issues });
  const types = step(path, 'types');
  assert.equal(types.state, 'attention');
  assert.equal(types.advice, problem.message);
  assert.equal(step(path, 'architecture').state, 'done', 'the wire itself is not the problem');
  assert.equal(path.next, 'types');
  assert.equal(types.action.kind, 'locate');
  assert.equal(types.action.label, 'Open Archive behavior');
  assert.deepEqual(types.action.target.view, { kind: 'behavior', typeId: 'Archive' });
  assert.equal(types.action.target.id, 'input:write');
});

test('Component types is done once every type has its own behavior and says what it is responsible for', async () => {
  const api = await setup();
  assert.deepEqual(guidance(step(pathFor(api, withPurposes(example(api, 'show-cue-call'))), 'types')), {
    state: 'done',
    status: '3 component types',
    advice: 'Each component type sets how its components process what they receive.',
    action: { label: 'Open Components', kind: 'view', view: 'library' },
  });
});

test('Architecture without components offers to place one of the first type, or to define a type first', async () => {
  const api = await setup();
  const status = 'no components yet';
  const advice = 'Place a component of each type the system needs.';
  assert.deepEqual(guidance(step(pathFor(api, definedType(api)), 'architecture')), {
    state: 'todo', status, advice, action: { label: 'Place a component', kind: 'add', view: 'topology', tool: 'type:Component1' },
  });
  assert.deepEqual(guidance(step(pathFor(api, api.blankModel()), 'architecture')), { state: 'todo', status, advice, action: defineTypeAction });
});

test('two unconnected components make Architecture next and point at an output port', async () => {
  const api = await setup();
  const second = api.diagramAdd(starterDesign(api), topology, 'component').model;
  const path = pathFor(api, second);
  const architecture = step(path, 'architecture');
  assert.equal(architecture.state, 'todo');
  assert.equal(architecture.status, 'no connectors yet');
  assert.equal(architecture.advice, 'Connect an output port to an input port that accepts the same event type: select the + on the output, then the input.');
  assert.equal(path.next, 'architecture');
  assert.equal(architecture.action.label, `Show ${second.instances[0].id}.send`);
  const { target } = architecture.action;
  assert.deepEqual([target.view, target.id, target.port], [topology, `instance:${second.instances[0].id}`, 'send']);
});

test('an unattached connector needs attention at Architecture although wires exist', async () => {
  const api = await setup();
  const typed = api.diagramAdd(example(api, 'relay'), library, 'connector-type');
  const connectorType = typed.model.connectorTypes[0].id;
  const placed = api.diagramAdd(typed.model, topology, `connector-type:${connectorType}`);
  const path = pathFor(api, placed.model);
  assert.equal(step(path, 'architecture').state, 'attention');
  assert.equal(step(path, 'availability').state, 'defaults', 'a connector of the work is not an availability problem');
  assert.equal(path.next, 'architecture');
  assert.equal(step(path, 'architecture').action.kind, 'locate');
});

test('Architecture is done with its components connected', async () => {
  const api = await setup();
  assert.deepEqual(guidance(step(pathFor(api, example(api, 'show-cue-call')), 'architecture')), {
    state: 'done',
    status: '3 components, 2 connectors',
    advice: 'Components are instances of your types. Connectors carry events from an output port to the input ports that accept them.',
    action: { label: 'Open Architecture', kind: 'view', view: 'topology' },
  });
});

test('Availability uses defaults while nothing in the design can fail', async () => {
  const api = await setup();
  assert.deepEqual(guidance(step(pathFor(api, example(api, 'relay')), 'availability')), {
    state: 'defaults',
    status: 'nothing can fail',
    advice: 'No component or host fails in this design. Give one a mean time to failure to see how the design copes.',
    action: { label: 'Open Availability', kind: 'view', view: 'availability' },
  });
});

test('Availability counts the failure times of components and hosts and the watchdogs', async () => {
  const api = await setup();
  const model = example(api, 'watched-worker');
  model.hosts[0].mttfMs = 600000;
  assert.deepEqual(guidance(step(pathFor(api, model), 'availability')), {
    state: 'done',
    status: '2 failure times, 1 watchdog',
    advice: 'Failure times and watchdogs decide how long the system is up.',
    action: { label: 'Open Availability', kind: 'view', view: 'availability' },
  });
});

test('a failure time on a component inside an assembly definition counts for Availability', async () => {
  const api = await setup();
  const model = example(api, 'nested');
  model.assemblyLibrary[0].instances[0].mttfMs = 60000;
  const availability = step(pathFor(api, model), 'availability');
  assert.equal(availability.state, 'done');
  assert.equal(availability.status, '1 failure time, 0 watchdogs');
});

test('a watchdog problem needs attention at Availability, not at Component types or Architecture', async () => {
  const api = await setup();
  const model = withPurposes(example(api, 'watched-worker'));
  model.types.find(type => type.watch).watch.timeoutMs = 1000;
  const issues = api.validateArchitecture(model, { forRun: true });
  assert.ok(issues.some(issue => /^types\[\d+\]\.watch/.test(issue.path)), 'the timeout blocks a run');
  const path = api.designPath(model, { issues });
  assert.equal(step(path, 'availability').state, 'attention');
  assert.equal(step(path, 'availability').advice, 'For ping/echo, enter a timeout shorter than the interval.');
  const { view, id } = step(path, 'availability').action.target;
  assert.deepEqual([view, id], [library, 'type:PingEchoWatchdog'], 'the action shows the watchdog type');
  assert.equal(step(path, 'types').state, 'done');
  assert.equal(step(path, 'architecture').state, 'done');
  assert.equal(path.next, 'availability');
});

test('a problem on a monitoring connector needs attention at Availability, not at Architecture', async () => {
  const api = await setup();
  const model = example(api, 'watched-worker');
  model.connectorInstances.find(item => item.id === 'watch').attachments = [];
  const path = pathFor(api, model);
  assert.equal(step(path, 'availability').state, 'attention');
  assert.equal(step(path, 'availability').advice, 'A monitoring connector has one watchdog.');
  assert.notEqual(step(path, 'architecture').state, 'attention');
});

test('the next step leads from a blank design to a first result and then through the remaining defaults', async () => {
  const api = await setup();
  const blank = api.blankModel();
  assert.equal(pathFor(api, blank).next, 'requirements');
  const required = { ...blank, review: requirement };
  assert.equal(pathFor(api, required).next, 'types');
  const typed = definedType(api, required);
  assert.equal(pathFor(api, typed).next, 'architecture');
  const placed = api.diagramAdd(typed, topology, 'type:Component1').model;
  assert.equal(pathFor(api, placed).next, 'workload');
  const { model } = api.diagramAdd(placed, workload, 'workload');
  assert.equal(pathFor(api, model).next, 'simulate');
  assert.equal(pathFor(api, model, 'current').next, 'types', 'the starter behavior comes first');
  model.types[0].handlers[0].outcomes[0].durationMs = 25;
  assert.equal(pathFor(api, model, 'current').next, 'types', 'then a type without responsibilities');
  model.types[0].responsibilities = [{ kind: 'does', text: 'answers each request' }];
  assert.equal(pathFor(api, model, 'current').next, 'availability', 'then nothing that can fail');
  model.instances[0].mttfMs = 60000;
  assert.equal(pathFor(api, model, 'current').next, 'deployment', 'then the automatic host');
});

test('one starter component is runnable but marks Component types, Availability and Deployment as defaults', async () => {
  const api = await setup();
  const path = pathFor(api, starterDesign(api));
  assert.deepEqual(states(path), {
    requirements: 'todo', types: 'defaults', architecture: 'done', availability: 'defaults', deployment: 'defaults',
    workload: 'todo', simulate: 'todo', improve: 'locked',
  });
  assert.equal(path.next, 'workload');
  assert.equal(step(path, 'workload').advice, 'No workload yet. A workload says how the system is used and what response you need.');
  assert.deepEqual(step(path, 'workload').action, { label: 'Add workload', kind: 'add', view: 'workload-diagram', tool: 'workload' });
  const deployment = step(path, 'deployment');
  assert.equal(deployment.advice, 'Every component runs on one automatic host with a single processing lane. Add hosts and lanes to model your hardware.');
  assert.deepEqual(deployment.action, { label: 'Open Deployment', kind: 'view', view: 'deployment-diagram' });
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
  assert.equal(afterRun.next, 'types');
});

test('the relay example with a failure time and current results points at Improve', async () => {
  const api = await setup();
  const relay = example(api, 'relay');
  relay.instances[0].mttfMs = 60000;
  const path = pathFor(api, relay, 'current');
  assert.equal(step(path, 'requirements').state, 'todo');
  for (const id of stepOrder.slice(1, -1)) assert.equal(step(path, id).state, 'done', `${id} is done`);
  assert.equal(path.next, 'improve');
  assert.equal(step(path, 'improve').advice, 'Save a version, change one thing, and compare the versions.');
  assert.deepEqual(step(path, 'improve').action, { label: 'Open styles and tactics', kind: 'view', view: 'design' });
  assert.equal(step(path, 'types').status, '5 component types');
  assert.equal(step(path, 'architecture').status, '8 components, 10 connectors');
  assert.equal(step(path, 'workload').status, '1 workload');
  assert.equal(step(path, 'simulate').status, 'Results are current');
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
  const path = pathFor(api, withPurposes(model));
  assert.equal(step(path, 'types').state, 'done');
  assert.equal(step(path, 'deployment').state, 'done');
});

test('a type without purpose or responsibilities reads as defaults once every type has its own behavior', async () => {
  const api = await setup();
  const model = withPurposes(example(api, 'show-cue-call'));
  const [first, second] = model.types;
  delete first.purpose;
  delete second.purpose;
  assert.deepEqual(guidance(step(pathFor(api, model), 'types')), {
    state: 'defaults',
    status: '2 types without responsibilities',
    advice: `${first.id} has no responsibilities yet. Say what it must know, do or decide.`,
    action: editType(first.id),
  });
  first.responsibilities = [{ kind: 'knows', text: 'which cue comes next' }];
  assert.deepEqual(guidance(step(pathFor(api, model), 'types')), {
    state: 'defaults',
    status: '1 type without responsibilities',
    advice: `${second.id} has no responsibilities yet. Say what it must know, do or decide.`,
    action: editType(second.id),
  });
});

test('starter behavior and a type without a rule come before a type without responsibilities', async () => {
  const api = await setup();
  const starter = definedType(api);
  assert.equal(step(pathFor(api, starter), 'types').status, '1 type on the starter behavior');
  starter.types.push({ id: 'Empty', inputs: [], outputs: [], handlers: [] });
  assert.equal(step(pathFor(api, starter), 'types').status, '1 type without a rule');
});

test('a type without responsibilities never stands between a design and its run', async () => {
  const api = await setup();
  const { model } = api.diagramAdd(starterDesign(api), workload, 'workload');
  model.types[0].handlers[0].outcomes[0].durationMs = 25;
  const path = pathFor(api, model);
  assert.equal(step(path, 'types').status, '1 type without responsibilities');
  assert.equal(path.next, 'simulate');
  assert.deepEqual(api.validateArchitecture(model, { forRun: true }), []);
});

test('every example still has a path of eight steps and a next step', async () => {
  const api = await setup();
  for (const { id, model } of api.examples) {
    const path = pathFor(api, structuredClone(model));
    assert.deepEqual(path.steps.map(item => item.id), stepOrder, `${id} has the eight steps`);
    assert.ok(stepOrder.includes(path.next), `${id} names a next step`);
    for (const item of path.steps) assert.ok(item.status && item.advice && item.action?.label, `${id}: ${item.id} says what to do`);
  }
});

// The Architecture step counts what the Architecture view shows: no watchdog, no monitoring connector or line.
test('Architecture counts neither the watchdog nor its monitoring connector', async () => {
  const api = await setup();
  const architecture = step(pathFor(api, example(api, 'watched-worker')), 'architecture');
  assert.equal(architecture.state, 'done');
  assert.equal(architecture.status, '1 component, 0 connectors');
});

test('two unconnected workers stay Not started at Architecture although a watchdog is wired to one', async () => {
  const api = await setup();
  const model = example(api, 'watched-worker');
  model.instances.push({ ...model.instances.find(item => item.id === 'worker'), id: 'spare', mttfMs: null });
  const architecture = step(pathFor(api, model), 'architecture');
  assert.equal(architecture.state, 'todo');
  assert.equal(architecture.status, 'no connectors yet');
  const { target } = architecture.action;
  assert.equal(target.id, 'instance:worker', 'the action points at a component of the work');
  assert.equal(target.port, 'done', 'not at a monitoring port');
});

test('the first output port the Architecture step offers is never a watchdog’s', async () => {
  const api = await setup();
  const model = example(api, 'watched-worker');
  // The watchdog comes first, and a second, unconnected worker makes Architecture ask for a connector.
  model.instances = [model.instances[1], model.instances[0], { ...model.instances[0], id: 'spare', mttfMs: null }];
  const { target } = step(pathFor(api, model), 'architecture').action;
  assert.deepEqual([target.id, target.port], ['instance:worker', 'done']);
});

test('a design whose only component is a watchdog still suggests Requirements', async () => {
  const api = await setup();
  const watchdogOnly = api.diagramAdd(api.blankModel(), { kind: 'topology', concern: 'availability' }, 'component-kind:ping-echo-watchdog').model;
  assert.equal(watchdogOnly.instances.length, 1);
  const path = pathFor(api, watchdogOnly);
  assert.equal(step(path, 'architecture').state, 'todo');
  assert.equal(path.next, 'requirements');
});

test('the start card defines the first component type, then places one of it as the Architecture step does', async () => {
  const api = await setup();
  assert.deepEqual(api.startCardAction(api.blankModel()), defineTypeAction);
  const watchdogOnly = api.diagramAdd(api.blankModel(), { kind: 'topology', concern: 'availability' }, 'component-kind:ping-echo-watchdog').model;
  assert.deepEqual(api.startCardAction(watchdogOnly), defineTypeAction, 'a watchdog type is no component type to place');
  const twoTypes = api.diagramAdd(definedType(api, watchdogOnly), library, 'component-kind:sink').model;
  const place = { label: 'Place a component', kind: 'add', view: 'topology', tool: 'type:Component1' };
  assert.deepEqual(api.startCardAction(twoTypes), place);
  assert.deepEqual(step(pathFor(api, twoTypes), 'architecture').action, place, 'one name, one action');
  assert.equal(api.firstComponentType(twoTypes).id, 'Component1');
  assert.equal(api.firstComponentType(watchdogOnly), undefined);
});

test('the Architecture step never offers a monitoring output, even when the type lists it first', async () => {
  const api = await setup();
  const model = example(api, 'watched-worker');
  const worker = model.types.find(type => type.id === 'Worker');
  worker.outputs.reverse();
  assert.equal(worker.outputs[0].id, 'echo', 'the monitoring port comes first');
  model.instances.push({ ...model.instances.find(item => item.id === 'worker'), id: 'spare', mttfMs: null });
  const { target } = step(pathFor(api, model), 'architecture').action;
  assert.deepEqual([target.id, target.port], ['instance:worker', 'done']);
});

test('a problem without an action of its own opens its step’s view, not always Architecture', async () => {
  const api = await setup();
  const model = example(api, 'watched-worker');
  const problemAt = path => api.designPath(model, { issues: [{ path, message: 'Something is wrong.' }] });
  assert.deepEqual(step(problemAt('types[9].watch'), 'availability').action,
    { label: 'Open Availability', kind: 'view', view: 'availability' });
  assert.deepEqual(step(problemAt('hosts[9]'), 'deployment').action,
    { label: 'Open Deployment', kind: 'view', view: 'deployment-diagram' });
});
