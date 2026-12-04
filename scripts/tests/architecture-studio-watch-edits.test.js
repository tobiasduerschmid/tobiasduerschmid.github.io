// Connecting a watchdog to the components it watches (spec sections 2 and 3): the edit that creates the monitoring
// connector, the ports and the attachments; its inverses; the refusals; and what the catalog leaves out.
const assert = require('node:assert/strict');
const test = require('node:test');

const edits = import('../../js/architecture-studio/watch-edits.mjs');
const diagram = import('../../js/architecture-studio/diagram-model.mjs');
const catalog = import('../../js/architecture-studio/connector-catalog.mjs');
const conversion = import('../../js/architecture-studio/connector-conversion.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');
const models = import('../../js/architecture-studio/model.mjs');

const topology = { kind: 'topology' };
// Monitoring is shown, and edited, in the Availability view of a scope (spec section 6).
const availability = { kind: 'topology', concern: 'availability' };
const node = id => ({ kind: 'node', id });

async function api() {
  return { ...await edits, ...await diagram, ...await catalog, ...await conversion, ...await analysis, ...await models };
}

/** Place palette tools on a blank design, in order; returns the design and the placed members' ids. */
async function design(...tools) {
  const { blankModel, diagramAdd } = await api();
  let model = blankModel();
  const ids = [];
  for (const tool of tools) {
    const placed = diagramAdd(model, topology, tool);
    model = placed.model;
    ids.push(placed.select.id.split(':')[1]);
  }
  return { model, ids };
}

const typeOf = (model, instanceId) => model.types.find(type => type.id === model.instances.find(item => item.id === instanceId).type);
const portIds = ports => ports.map(port => `${port.id}:${port.event}`);
const attachedPorts = (connector, member) => connector.attachments.filter(arm => arm.endpoint.startsWith(`${member}.`))
  .map(arm => arm.endpoint.split('.')[1]);

test('the two watchdog kinds come with their ports and their Watch', async () => {
  const { blankModel } = await api();
  const kinds = await import('../../js/architecture-studio/component-kinds.mjs');
  assert.deepEqual(kinds.componentKinds.filter(kind => kind.id.endsWith('watchdog')).map(({ id, label, describe }) => [id, label, describe]), [
    ['ping-echo-watchdog', 'Ping/echo watchdog', 'Pings the components it watches every interval and restarts one that does not answer in time.'],
    ['heartbeat-watchdog', 'Heartbeat watchdog', 'Expects a heartbeat from every component it watches and restarts one that stays silent too long.'],
  ]);
  const model = blankModel();
  const pingEcho = kinds.createComponentKind(model, 'ping-echo-watchdog');
  const heartbeat = kinds.createComponentKind(model, 'heartbeat-watchdog');
  assert.deepEqual([pingEcho.id, portIds(pingEcho.outputs), portIds(pingEcho.inputs), pingEcho.watch],
    ['PingEchoWatchdog1', ['ping:Ping'], ['echo:Echo'],
      { method: 'ping-echo', intervalMs: 1000, timeoutMs: 200, onFailure: 'restart', output: 'ping', input: 'echo' }]);
  assert.deepEqual([heartbeat.id, portIds(heartbeat.outputs), portIds(heartbeat.inputs), heartbeat.watch],
    ['HeartbeatWatchdog1', [], ['heartbeat:Heartbeat'],
      { method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, onFailure: 'restart', input: 'heartbeat' }]);
});

test('watching creates the connector, the ports and the attachments', async () => {
  const { monitoringConnector, validateArchitecture, watchComponent, watchdogMethod, watchedComponents } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  assert.equal(watchdogMethod(model, model.instances.find(item => item.id === watchdog)), 'ping-echo');
  assert.equal(watchdogMethod(model, model.instances.find(item => item.id === component)), null);

  const result = watchComponent(model, model, watchdog, component);

  assert.equal(result.notice, `${watchdog} now watches ${component}.`);
  assert.deepEqual(validateArchitecture(model, { forRun: true }), []);
  const type = typeOf(model, component);
  assert.ok(portIds(type.inputs).includes('ping:Ping'));
  assert.ok(portIds(type.outputs).includes('echo:Echo'));
  assert.deepEqual(type.handlers.find(handler => handler.input === 'ping').outcomes, [{ probability: 1, durationMs: 0, emit: ['echo'] }]);
  assert.deepEqual(watchedComponents(model, model, watchdog), [component]);
  const connector = monitoringConnector(model, model, watchdog);
  assert.equal(model.connectorTypes.find(item => item.id === connector.type).kind, 'ping-echo');
  assert.deepEqual(attachedPorts(connector, watchdog).sort(), ['echo', 'ping']);
  assert.deepEqual(attachedPorts(connector, component).sort(), ['echo', 'ping']);
  assert.deepEqual(model.eventSizes, { Ping: 128, Echo: 128 });
});

test('watching with a heartbeat watchdog gives the component a heartbeat output with its routine', async () => {
  const { monitoringConnector, validateArchitecture, watchComponent, watchedComponents } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:heartbeat-watchdog');
  watchComponent(model, model, watchdog, component);
  assert.deepEqual(validateArchitecture(model, { forRun: true }), []);
  const type = typeOf(model, component);
  assert.ok(portIds(type.outputs).includes('heartbeat:Heartbeat'));
  assert.deepEqual(type.heartbeats, [{ output: 'heartbeat' }]);
  assert.deepEqual(watchedComponents(model, model, watchdog), [component]);
  assert.deepEqual(attachedPorts(monitoringConnector(model, model, watchdog), component), ['heartbeat']);
  assert.deepEqual(model.eventSizes, { Heartbeat: 128 });
});

test('a second component joins the same connector', async () => {
  const { validateArchitecture, watchComponent, watchedComponents } = await api();
  const { model, ids: [first, watchdog, second] } = await design('component', 'component-kind:ping-echo-watchdog', 'component');
  watchComponent(model, model, watchdog, first);
  watchComponent(model, model, watchdog, second);
  assert.equal(model.connectorInstances.length, 1);
  assert.deepEqual(watchedComponents(model, model, watchdog), [first, second]);
  assert.deepEqual(validateArchitecture(model, { forRun: true }), []);
});

test('a shared type gains its ports once', async () => {
  const { diagramAdd, monitoringConnector, validateArchitecture, watchComponent } = await api();
  const { model, ids: [first, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  const placed = diagramAdd(model, topology, `type:${typeOf(model, first).id}`);
  const second = placed.select.id.split(':')[1];
  watchComponent(placed.model, placed.model, watchdog, first);
  watchComponent(placed.model, placed.model, watchdog, second);
  const type = typeOf(placed.model, first);
  assert.deepEqual(portIds(type.inputs), ['receive:Event', 'ping:Ping']);
  assert.deepEqual(portIds(type.outputs), ['send:Event', 'echo:Echo']);
  assert.equal(type.handlers.filter(handler => handler.input === 'ping').length, 1);
  const connector = monitoringConnector(placed.model, placed.model, watchdog);
  assert.deepEqual(attachedPorts(connector, second).sort(), ['echo', 'ping']);
  assert.deepEqual(validateArchitecture(placed.model, { forRun: true }), []);
});

test('a taken port name gets the next free one', async () => {
  const { validateArchitecture, watchComponent } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  const type = typeOf(model, component);
  type.inputs[0].id = 'ping';
  type.handlers[0].input = 'ping';
  watchComponent(model, model, watchdog, component);
  assert.deepEqual(portIds(type.inputs), ['ping:Event', 'ping2:Ping']);
  assert.deepEqual(type.handlers.find(handler => handler.input === 'ping2').outcomes[0].emit, ['echo']);
  assert.deepEqual(validateArchitecture(model, { forRun: true }), []);
});

test('a second watchdog on the same component gets ports of its own', async () => {
  const { monitoringConnector, validateArchitecture, watchComponent, watchdogsOf } = await api();
  const { model, ids: [component, first, second] } = await design('component',
    'component-kind:heartbeat-watchdog', 'component-kind:heartbeat-watchdog');
  watchComponent(model, model, first, component);
  watchComponent(model, model, second, component);
  assert.deepEqual(typeOf(model, component).heartbeats, [{ output: 'heartbeat' }, { output: 'heartbeat2' }]);
  assert.deepEqual(attachedPorts(monitoringConnector(model, model, first), component), ['heartbeat']);
  assert.deepEqual(attachedPorts(monitoringConnector(model, model, second), component), ['heartbeat2']);
  assert.deepEqual(watchdogsOf(model, model, component), [first, second]);
  assert.deepEqual(validateArchitecture(model, { forRun: true }), []);
});

test('a watchdog can watch another watchdog', async () => {
  const { validateArchitecture, watchComponent, watchedComponents } = await api();
  const { model, ids: [watcher, watched] } = await design('component-kind:ping-echo-watchdog', 'component-kind:ping-echo-watchdog');
  watchComponent(model, model, watcher, watched);
  assert.deepEqual(watchedComponents(model, model, watcher), [watched]);
  assert.deepEqual(validateArchitecture(model, { forRun: true }), []);
});

test('unwatching removes the attachments and keeps the ports', async () => {
  const { monitoringConnector, unwatchComponent, validateArchitecture, watchComponent, watchedComponents } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  watchComponent(model, model, watchdog, component);
  const result = unwatchComponent(model, model, watchdog, component);
  assert.equal(result.notice, `${watchdog} no longer watches ${component}.`);
  assert.deepEqual(watchedComponents(model, model, watchdog), []);
  assert.deepEqual(attachedPorts(monitoringConnector(model, model, watchdog), component), []);
  const type = typeOf(model, component);
  assert.ok(portIds(type.inputs).includes('ping:Ping') && portIds(type.outputs).includes('echo:Echo'));
  assert.ok(type.handlers.some(handler => handler.input === 'ping'));
  assert.deepEqual(validateArchitecture(model), []);
});

test('removing the watchdog removes its connector', async () => {
  const { diagramRemove, validateArchitecture, watchComponent } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  watchComponent(model, model, watchdog, component);
  const { model: after } = diagramRemove(model, availability, node(`instance:${watchdog}`));
  assert.deepEqual(after.connectorInstances ?? [], []);
  assert.deepEqual((after.connectorTypes ?? []).map(type => type.kind), []);
  assert.deepEqual(validateArchitecture(after), []);
});

test('removing a watched component leaves a valid design', async () => {
  const { diagramRemove, monitoringConnector, validateArchitecture, watchComponent, watchedComponents } = await api();
  const { model, ids: [component, watchdog, other] } = await design('component', 'component-kind:ping-echo-watchdog', 'component');
  watchComponent(model, model, watchdog, component);
  watchComponent(model, model, watchdog, other);
  const { model: after } = diagramRemove(model, availability, node(`instance:${component}`));
  assert.deepEqual(watchedComponents(after, after, watchdog), [other]);
  assert.ok(monitoringConnector(after, after, watchdog).attachments.every(arm => !arm.endpoint.startsWith(`${component}.`)));
  assert.deepEqual(validateArchitecture(after), []);
});

test('removing one attachment of a watched component stops watching it, leaving no half pair', async () => {
  const { diagramRemove, diagramSnapshot, validateArchitecture, watchComponent, watchedComponents } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  watchComponent(model, model, watchdog, component);
  const edge = diagramSnapshot(model, availability).edges
    .find(item => item.kind === 'connector-attachment' && item.record.endpoint === `${component}.ping`);
  const { model: after } = diagramRemove(model, availability, { kind: 'edge', id: edge.id });
  assert.deepEqual(watchedComponents(after, after, watchdog), []);
  assert.deepEqual(validateArchitecture(after), []);
});

test('the Watched components patch watches and stops watching, each in one edit', async () => {
  const { diagramUpdate, watchedComponents } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:heartbeat-watchdog');
  const watched = diagramUpdate(model, availability, node(`instance:${watchdog}`), { watched: { add: component } });
  assert.equal(watched.notice, `${watchdog} now watches ${component}.`);
  assert.deepEqual(watchedComponents(watched.model, watched.model, watchdog), [component]);
  assert.deepEqual(watchedComponents(model, model, watchdog), [], 'the input design is untouched');
  const stopped = diagramUpdate(watched.model, availability, node(`instance:${watchdog}`), { watched: { remove: component } });
  assert.deepEqual(watchedComponents(stopped.model, stopped.model, watchdog), []);
});

test('a line drawn from a watchdog’s Watch port to any port of a component watches the component', async () => {
  const { diagramConnect, watchedComponents } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  const drawn = diagramConnect(model, availability, { node: `instance:${watchdog}`, port: 'ping' }, { node: `instance:${component}`, port: 'receive' },
    { connector: 'kind:broadcast' });
  assert.equal(drawn.notice, `${watchdog} now watches ${component}.`);
  assert.deepEqual(watchedComponents(drawn.model, drawn.model, watchdog), [component]);
  assert.deepEqual(drawn.model.connections, []);
  assert.deepEqual(drawn.model.connectorInstances.map(item => item.type), ['PingEcho'], 'the New connectors choice is not used');
});

test('each refusal has its sentence', async () => {
  const { diagramAdd, watchComponent, watchIssue } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  const library = diagramAdd(model, { kind: 'library' }, 'assembly');
  const placed = diagramAdd(library.model, topology, `assembly:${library.select.id.split(':')[1]}`);
  const assembly = placed.model.assemblies[0];
  const scope = placed.model;
  const instance = id => ({ kind: 'instance', record: scope.instances.find(item => item.id === id) });

  assert.equal(watchIssue(scope, scope, watchdog, instance(component)), null);
  assert.equal(watchIssue(scope, scope, watchdog, { kind: 'assembly', record: assembly }),
    'Open the assembly and watch its parts. A watchdog watches components, not assemblies.');
  assert.throws(() => watchComponent(scope, scope, watchdog, assembly.id),
    { message: 'Open the assembly and watch its parts. A watchdog watches components, not assemblies.' });
  assert.equal(watchIssue(scope, scope, watchdog, instance(watchdog)), 'A watchdog cannot watch itself.');
  watchComponent(scope, scope, watchdog, component);
  assert.equal(watchIssue(scope, scope, watchdog, instance(component)), `${watchdog} already watches ${component}.`);
  assert.throws(() => watchComponent(scope, scope, watchdog, component), { message: `${watchdog} already watches ${component}.` });
});

test('the Connector type field converts neither to nor from a monitoring connector', async () => {
  const { convertConnector, diagramSnapshot, watchComponent } = await api();
  const { diagramConnect } = await api();
  const { model, ids: [component, watchdog, sender, receiver] } = await design('component', 'component-kind:ping-echo-watchdog',
    'component', 'component');
  watchComponent(model, model, watchdog, component);
  const wired = diagramConnect(model, topology, { node: `instance:${sender}`, port: 'send' }, { node: `instance:${receiver}`, port: 'receive' }).model;
  const refusal = 'A monitoring connector belongs to its watchdog. Connect or disconnect the watchdog instead.';
  const nodes = diagramSnapshot(wired, availability);
  const monitoring = nodes.nodes.find(item => item.kind === 'connector-instance');
  assert.throws(() => convertConnector(wired, availability, monitoring, 'direct:queue'), { message: refusal });
  assert.throws(() => convertConnector(wired, availability, monitoring, 'kind:broadcast'), { message: refusal });
  const line = nodes.edges.find(item => item.kind === 'connection');
  assert.throws(() => convertConnector(wired, availability, line, monitoring.record.type), { message: refusal });
});

test('the catalog offers no monitoring connector to draw or convert to', async () => {
  const { connectorChoices, diagramConnect, diagramSnapshot, drawChoices, monitoringConnectorKinds, watchComponent } = await api();
  const { model, ids: [component, watchdog, sender, receiver] } = await design('component', 'component-kind:heartbeat-watchdog',
    'component', 'component');
  watchComponent(model, model, watchdog, component);
  const wired = diagramConnect(model, topology, { node: `instance:${sender}`, port: 'send' }, { node: `instance:${receiver}`, port: 'receive' }).model;
  const monitoringType = wired.connectorTypes.find(type => type.kind === 'heartbeat').id;

  assert.ok(drawChoices().every(choice => !['kind:ping-echo', 'kind:heartbeat'].includes(choice.value)));
  const line = diagramSnapshot(wired, topology).edges.find(item => item.kind === 'connection');
  assert.ok(connectorChoices(wired, topology, line).every(choice => choice.value !== monitoringType));

  const { palette } = diagramSnapshot(wired, topology);
  assert.deepEqual(monitoringConnectorKinds.map(({ id, label }) => [id, label]), [['ping-echo', 'Ping/echo'], ['heartbeat', 'Heartbeat']]);
  for (const entry of monitoringConnectorKinds) {
    const tool = palette.find(item => item.id === `connector-kind:${entry.id}`);
    assert.equal(tool.disabled, true, `${entry.label} cannot be placed`);
    assert.equal(tool.note, 'Created by connecting a watchdog.');
  }
  assert.equal(palette.some(item => item.id === `connector-type:${monitoringType}`), false, 'its Library type is not placed from the palette');
});

/** A worker on host Server and a second host Spare, placed by hand so the watchdog's host can be told apart. */
async function twoHosts() {
  const { model, ids: [worker] } = await design('component');
  model.hosts = [{ ...model.hosts[0], id: 'Server' }, { ...model.hosts[0], id: 'Spare' }];
  model.instances[0].host = 'Server';
  return { model, worker };
}

test('Watch with a watchdog offers the watchdogs that can watch the component, then a new one of each kind', async () => {
  const { watchComponent, watchdogChoices } = await api();
  const { model, ids: [worker, first, second] } = await design('component', 'component-kind:ping-echo-watchdog', 'component-kind:heartbeat-watchdog');
  watchComponent(model, model, second, worker);
  assert.deepEqual(watchdogChoices(model, model, worker).map(choice => choice.label),
    [first, 'New ping/echo watchdog', 'New heartbeat watchdog'], `${second} already watches ${worker}`);
  assert.deepEqual(watchdogChoices(model, model, first).map(choice => choice.label), [second, 'New ping/echo watchdog', 'New heartbeat watchdog'],
    'a watchdog is offered the other watchdogs, not itself');
});

test('a new watchdog of the chosen kind runs on the component’s host and watches it, in one edit', async () => {
  const { diagramWatchWith, validateArchitecture, watchedComponents, watchdogChoices, watchdogMethod } = await api();
  const { model, worker } = await twoHosts();
  const [, newHeartbeat] = watchdogChoices(model, model, worker);
  const result = diagramWatchWith(model, availability, { componentId: worker, choice: newHeartbeat.value });
  const watchdog = result.model.instances.find(item => item.id !== worker);
  assert.equal(watchdogMethod(result.model, watchdog), 'heartbeat');
  assert.equal(watchdog.host, 'Server');
  assert.deepEqual(watchedComponents(result.model, result.model, watchdog.id), [worker]);
  assert.deepEqual(result.select, node(`instance:${watchdog.id}`));
  assert.equal(result.notice, `${watchdog.id} now watches ${worker}.`);
  assert.deepEqual(validateArchitecture(result.model), []);
  assert.equal(model.instances.length, 1, 'the edit works on a copy');
});

test('an existing watchdog chosen for a component watches it', async () => {
  const { diagramWatchWith, watchedComponents, watchdogChoices } = await api();
  const { model, ids: [worker, monitor] } = await design('component', 'component-kind:ping-echo-watchdog');
  const [existing] = watchdogChoices(model, model, worker);
  const result = diagramWatchWith(model, availability, { componentId: worker, choice: existing.value });
  assert.equal(result.model.instances.length, 2, 'no watchdog is added');
  assert.deepEqual(watchedComponents(result.model, result.model, monitor), [worker]);
});

test('without a component, a new watchdog runs on the first host and watches nothing yet', async () => {
  const { diagramWatchWith, monitoringConnector, watchdogMethod } = await api();
  const { model } = await twoHosts();
  const result = diagramWatchWith(model, availability, { choice: 'new:ping-echo' });
  const watchdog = result.model.instances.at(-1);
  assert.equal(watchdogMethod(result.model, watchdog), 'ping-echo');
  assert.equal(watchdog.host, 'Server');
  assert.equal(monitoringConnector(result.model, result.model, watchdog.id), undefined);
  assert.equal(result.notice, `${watchdog.id} added. Choose the components it watches under Watched components.`);
});
