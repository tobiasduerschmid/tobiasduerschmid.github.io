const assert = require('node:assert/strict');
const test = require('node:test');

const kinds = import('../../js/architecture-studio/component-kinds.mjs');
const diagram = import('../../js/architecture-studio/diagram-model.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');
const models = import('../../js/architecture-studio/model.mjs');

const topology = { kind: 'topology' };
const workload = { kind: 'workload' };
const handle = (node, port) => ({ node, port });

async function api() {
  return { ...await kinds, ...await diagram, ...await analysis, ...await models };
}

test('the component kinds are the starting points the palette offers, each named and described', async () => {
  const { componentKinds } = await api();
  assert.deepEqual(componentKinds.map(kind => kind.id),
    ['processor', 'sink', 'splitter', 'router', 'service', 'balancer', 'ping-echo-watchdog', 'heartbeat-watchdog']);
  for (const kind of componentKinds) {
    assert.ok(kind.label.length > 0, `${kind.id} has a label`);
    assert.match(kind.describe, /\.$/, `${kind.id} is described in a sentence`);
  }
});

test('creating a kind appends a type with the kind’s id, made unique', async () => {
  const { blankModel, createComponentKind } = await api();
  const model = blankModel();
  const created = ['processor', 'sink', 'splitter', 'router', 'service', 'balancer', 'sink']
    .map(kind => createComponentKind(model, kind).id);
  assert.deepEqual(created, ['Component1', 'Sink1', 'Splitter1', 'Router1', 'Service1', 'Balancer1', 'Sink2']);
  assert.deepEqual(model.types.map(type => type.id), created);
});

test('each kind has the behavior its name promises', async () => {
  const { blankModel, createComponentKind } = await api();
  const model = blankModel();
  const [processor, sink, splitter, router, service, balancer] = ['processor', 'sink', 'splitter', 'router', 'service', 'balancer']
    .map(kind => createComponentKind(model, kind));
  const outcomes = type => type.handlers.map(handler => handler.outcomes.map(({ probability, durationMs, emit }) => ({ probability, durationMs, emit })));
  assert.deepEqual(outcomes(processor), [[{ probability: 1, durationMs: 10, emit: ['send'] }]]);
  assert.deepEqual(sink.outputs, []);
  assert.deepEqual(outcomes(sink), [[{ probability: 1, durationMs: 10, emit: [] }]]);
  assert.deepEqual(outcomes(splitter), [[{ probability: 1, durationMs: 10, emit: ['first', 'second'] }]]);
  assert.deepEqual(outcomes(router), [[{ probability: 0.5, durationMs: 10, emit: ['first'] }, { probability: 0.5, durationMs: 10, emit: ['second'] }]]);
  assert.deepEqual(service.inputs, [{ id: 'request', event: 'Request' }]);
  assert.deepEqual(service.outputs, [{ id: 'reply', event: 'Reply' }]);
  assert.deepEqual(balancer.routes.map(route => route.policy), ['round-robin']);
});

// Workloads arrive at the starter component, which sends to the kind; the service accepts requests directly.
for (const kind of ['sink', 'splitter', 'router', 'service', 'balancer']) {
  test(`a ${kind} placed from the palette validates and, wired into a design, runs`, async () => {
    const { blankModel, diagramAdd, diagramConnect, diagramSnapshot, diagramUpdate, analyzeArchitecture, validateArchitecture } = await api();
    const starter = diagramAdd(blankModel(), topology, 'component');
    const placed = diagramAdd(starter.model, topology, `component-kind:${kind}`);
    const member = diagramSnapshot(placed.model, topology).nodes.find(item => item.id === placed.select.id);
    const entry = member.ports.find(port => port.direction === 'input');
    const wired = kind === 'service' ? placed
      : diagramConnect(placed.model, topology, handle(starter.select.id, 'send'), handle(member.id, entry.id));
    const added = diagramAdd(wired.model, workload, 'workload');
    const id = member.record.id;
    const direct = kind === 'service' ? { target: `${id}.request`, completion: `${id}.reply` } : {};
    const steady = diagramUpdate(added.model, workload, added.select, { schedule: 'periodic', intervalMs: 100, ...direct }).model;
    assert.deepEqual(validateArchitecture(steady, { forRun: true }), []);
    const report = analyzeArchitecture(steady, { replications: 1 });
    const admitted = report.simulated.instances.find(item => item.id === id).admitted;
    assert.ok(admitted > 0, `the ${kind} admits the work it is sent`);
  });
}
