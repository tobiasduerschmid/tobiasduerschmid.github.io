// The Availability view (spec section 6): the Architecture diagram shows no monitoring, the Availability diagram of the
// same scope shows it, and a diagram location tells which of the two holds it. Designs come from `watchedDesign`, with
// a gate in front of the worker so that the Architecture has a line and a workload that have nothing to do with
// monitoring.
const assert = require('node:assert/strict');
const test = require('node:test');
const { watchedDesign } = require('./helpers/architecture-studio-watch-models.js');

const modules = Promise.all([
  import('../../js/architecture-studio/monitoring-filter.mjs'),
  import('../../js/architecture-studio/diagram-model.mjs'),
  import('../../js/architecture-studio/analysis.mjs'),
]);

async function api() {
  return Object.assign({}, ...await modules);
}

const architecture = { kind: 'topology' };
const availability = { kind: 'topology', concern: 'availability' };
const monitoringPorts = ['ping', 'echo', 'heartbeat'];

/** A watched worker behind a gate, joined by the line `handoff`; `replica` adds a second, unwatched worker. */
function gatedDesign({ replica = false, ...options } = {}) {
  const design = watchedDesign({ workload: true, ...options });
  design.types.push({ id: 'Gate', inputs: [{ id: 'receive', event: 'Job' }], outputs: [{ id: 'send', event: 'Job' }],
    handlers: [{ input: 'receive', outcomes: [{ probability: 1, durationMs: 1, emit: ['send'] }] }] });
  design.instances.push({ id: 'gate', type: 'Gate', host: 'Machine', queue: 8 });
  if (replica) design.instances.push({ id: 'worker2', type: 'Worker', host: 'Machine', queue: 8 });
  design.connections.push({ id: 'handoff', from: 'gate.send', to: 'worker.receive', mode: 'queue', delayMs: 0 });
  design.workloads[0].target = 'gate.receive';
  return design;
}

/** The design without its watchdog, its monitoring connector and the ports it gave the worker's type. */
function unwatchedDesign(design) {
  const next = structuredClone(design);
  next.types = next.types.filter(type => !type.watch).map(type => ({
    ...type,
    inputs: type.inputs.filter(port => !monitoringPorts.includes(port.id)),
    outputs: type.outputs.filter(port => !monitoringPorts.includes(port.id)),
    handlers: type.handlers.filter(handler => !monitoringPorts.includes(handler.input)),
  })).map(({ heartbeats, ...type }) => type);
  next.instances = next.instances.filter(instance => instance.id !== 'monitor');
  next.connectorTypes = [];
  next.connectorInstances = [];
  delete next.eventSizes;
  return next;
}

const portIds = (graph, id) => graph.nodes.find(item => item.id === id).ports.map(item => item.id);
const nodeIds = graph => graph.nodes.map(item => item.id);

test('the filter removes watchdogs, monitoring connectors, their lines and the monitoring ports', async () => {
  const { diagramSnapshot, withoutMonitoring } = await api();
  for (const method of ['ping-echo', 'heartbeat']) {
    const model = gatedDesign({ method });
    const shown = withoutMonitoring(diagramSnapshot(model, availability), model);
    assert.deepEqual(nodeIds(shown).sort(), ['instance:gate', 'instance:worker'], method);
    assert.deepEqual(shown.edges.map(item => item.id), ['connection:handoff'], method);
    assert.deepEqual(portIds(shown, 'instance:worker'), ['receive', 'send'], method);
  }
});

test('everything else is untouched', async () => {
  const { diagramSnapshot, withoutMonitoring } = await api();
  const model = gatedDesign();
  const graph = diagramSnapshot(model, availability);
  const expected = {
    ...graph,
    nodes: graph.nodes.filter(item => !['instance:monitor', 'connector-instance:watch'].includes(item.id))
      .map(item => (item.id === 'instance:worker' ? { ...item, ports: item.ports.filter(entry => !monitoringPorts.includes(entry.id)) } : item)),
    edges: graph.edges.filter(item => item.connectorId !== 'watch'),
  };
  assert.deepEqual(withoutMonitoring(graph, model), expected);
});

test('a diagram without monitoring is returned as it is', async () => {
  const { diagramSnapshot, withoutMonitoring } = await api();
  const model = unwatchedDesign(gatedDesign());
  const graph = diagramSnapshot(model, availability);
  assert.deepEqual(withoutMonitoring(graph, model), graph);
});

test('a replica of a watched component loses its monitoring ports too', async () => {
  const { diagramSnapshot, withoutMonitoring } = await api();
  const model = gatedDesign({ replica: true });
  assert.deepEqual(portIds(diagramSnapshot(model, availability), 'instance:worker2'), ['receive', 'ping', 'send', 'echo'],
    'the replica shares the type that gained the ports');
  assert.deepEqual(portIds(withoutMonitoring(diagramSnapshot(model, availability), model), 'instance:worker2'), ['receive', 'send']);
});

test('a monitoring element is recognized by its location', async () => {
  const { isMonitoringElement } = await api();
  const model = gatedDesign();
  const at = (kind, id, port) => isMonitoringElement(model, model, { view: architecture, kind, id, ...(port && { port }) });
  assert.equal(at('node', 'instance:monitor'), true, 'the watchdog');
  assert.equal(at('node', 'connector-instance:watch'), true, 'its connector');
  assert.equal(at('edge', 'connector-attachment:watch:1'), true, 'a line of its connector');
  assert.equal(at('node', 'instance:worker', 'ping'), true, 'a monitoring port');
  assert.equal(at('node', 'instance:worker'), false, 'the watched component');
  assert.equal(at('node', 'instance:worker', 'receive'), false, 'a port of the work');
  assert.equal(at('edge', 'connection:handoff'), false, 'a line of the work');
});

test('the views and the scope say whether monitoring is shown and present', async () => {
  const { availabilityViewOf, hasMonitoring, isAvailabilityView } = await api();
  const nested = { kind: 'topology', assembly: 'Pair' };
  assert.deepEqual(availabilityViewOf(nested), { ...nested, concern: 'availability' });
  assert.equal(isAvailabilityView(availabilityViewOf(architecture)), true);
  assert.equal(isAvailabilityView(architecture), false);
  assert.equal(isAvailabilityView({ kind: 'deployment', concern: 'availability' }), false);
  assert.equal(hasMonitoring(gatedDesign(), gatedDesign()), true);
  const plain = unwatchedDesign(gatedDesign());
  assert.equal(hasMonitoring(plain, plain), false);
});

test('Architecture looks as the design does without monitoring, and offers no watchdog kind', async () => {
  const { diagramSnapshot } = await api();
  const model = gatedDesign({ mttfMs: 20000, startupMs: 1000 });
  const watched = diagramSnapshot(model, architecture);
  assert.deepEqual(watched, diagramSnapshot(unwatchedDesign(model), architecture));
  assert.equal(watched.palette.some(tool => tool.id.endsWith('-watchdog')), false);
  assert.equal(watched.nodes.find(item => item.id === 'instance:worker').tags, undefined, 'no life-cycle tags');
});

test('Availability shows the monitoring with its tags and offers only the two watchdog kinds', async () => {
  const { diagramSnapshot } = await api();
  const model = gatedDesign({ startupMs: 1000 });
  const shown = diagramSnapshot(model, availability);
  assert.equal(shown.key, 'topology', 'the Architecture’s saved positions');
  assert.deepEqual(shown.nodes.find(item => item.id === 'instance:monitor').stereotypes, ['watchdog']);
  assert.deepEqual(shown.nodes.find(item => item.id === 'instance:worker').tags, ['startup = 1000 ms']);
  assert.deepEqual(shown.palette.map(tool => [tool.group, tool.label]),
    [['Watchdogs', 'Ping/echo watchdog'], ['Watchdogs', 'Heartbeat watchdog']]);
});

test('an assembly opened from Availability opens its own Availability diagram', async () => {
  const { diagramSnapshot } = await api();
  const model = gatedDesign();
  model.assemblyLibrary = [{ id: 'Pair', kind: 'component', hostRoles: ['processor'], inputs: [], outputs: [], instances: [], connections: [] }];
  model.assemblies = [{ id: 'pair', definition: 'Pair', hosts: { processor: 'Machine' } }];
  const open = view => diagramSnapshot(model, view).nodes.find(item => item.id === 'assembly:pair').open;
  assert.deepEqual(open(availability), { kind: 'topology', assembly: 'Pair', concern: 'availability' });
  assert.deepEqual(open(architecture), { kind: 'topology', assembly: 'Pair' });
});

test('removing a watched component names the monitoring it removes', async () => {
  const { diagramRemove, validateArchitecture } = await api();
  const model = { ...gatedDesign(), workloads: [] };
  const removed = diagramRemove(model, architecture, { kind: 'node', id: 'instance:worker' });
  assert.equal(removed.notice, 'Removed worker and its monitoring by monitor.');
  assert.deepEqual(validateArchitecture(removed.model), []);
  const unwatched = diagramRemove(model, architecture, { kind: 'node', id: 'instance:gate' });
  assert.equal(unwatched.notice, undefined, 'a component nothing watches keeps the usual notice');
});

test('a location only Availability shows is opened there, any other where it is', async () => {
  const { shownLocation } = await api();
  const model = gatedDesign();
  const at = (view, id, port) => ({ view, kind: 'node', id, ...(port && { port }) });
  assert.deepEqual(shownLocation(model, at(architecture, 'instance:monitor')), at(availability, 'instance:monitor'));
  assert.deepEqual(shownLocation(model, at(architecture, 'instance:worker', 'echo')), at(availability, 'instance:worker', 'echo'));
  assert.deepEqual(shownLocation(model, at(architecture, 'instance:worker')), at(architecture, 'instance:worker'));
  const deployment = at({ kind: 'deployment' }, 'instance:monitor');
  assert.deepEqual(shownLocation(model, deployment), deployment, 'Deployment shows every watchdog');
  const gone = at({ kind: 'topology', assembly: 'Removed' }, 'instance:monitor');
  assert.deepEqual(shownLocation(model, gone), gone, 'a scope that no longer exists is left to the diagram to report');
});

test('a port that only carries an event named Ping stays in the Architecture', async () => {
  const { diagramSnapshot } = await api();
  const model = unwatchedDesign(gatedDesign());
  model.types.push({ id: 'Echo', inputs: [{ id: 'receive', event: 'Ping' }], outputs: [{ id: 'send', event: 'Ping' }],
    handlers: [{ input: 'receive', outcomes: [{ probability: 1, durationMs: 2, emit: ['send'] }] }] });
  model.instances.push({ id: 'echo', type: 'Echo', host: 'Machine', queue: 8 });
  assert.deepEqual(portIds(diagramSnapshot(model, architecture), 'instance:echo'), ['receive', 'send']);
});
