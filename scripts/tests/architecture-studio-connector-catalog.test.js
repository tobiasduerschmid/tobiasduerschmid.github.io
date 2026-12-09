const assert = require('node:assert/strict');
const test = require('node:test');

const catalog = import('../../js/architecture-studio/connector-catalog.mjs');
const diagram = import('../../js/architecture-studio/diagram-model.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const models = import('../../js/architecture-studio/model.mjs');

const topology = { kind: 'topology' };
const handle = (node, port) => ({ node, port });
const forwarderSave = handle('instance:forwarder', 'save');
const forwarderAlert = handle('instance:forwarder', 'alert');

async function api() {
  return { ...await catalog, ...await diagram, ...await analysis, ...await models };
}

/** The relay with its two Forwarder outputs free, so a connector can take them. */
async function relayWithFreeOutputs() {
  const model = structuredClone((await examples).studioExamples.find(item => item.id === 'relay').model);
  model.connections = model.connections.filter(link => !['archive-frame', 'live-alert'].includes(link.id));
  return model;
}

const typeOf = (model, instanceId) => {
  const instance = model.connectorInstances.find(item => item.id === instanceId);
  return model.connectorTypes.find(type => type.id === instance.type);
};
const events = type => [...new Set(type.roles.map(role => role.event))];

test('the catalog offers eight connectors, each with its kind, base type name and one sentence for the participants', async () => {
  const { typedConnectorKinds } = await api();
  assert.deepEqual(typedConnectorKinds.map(({ id, kind, label, base }) => [id, kind, label, base]), [
    ['pipe', 'pipe', 'Pipe', 'Pipe'],
    ['message-queue', 'message-queue', 'Message queue', 'MessageQueue'],
    ['competing-queue', 'competing-queue', 'Competing consumers', 'CompetingQueue'],
    ['publish-subscribe', 'publish-subscribe', 'Publish–subscribe', 'PublishSubscribe'],
    ['broadcast', 'broadcast', 'Broadcast', 'Broadcast'],
    ['call-return', 'call-return', 'Synchronous call–return', 'CallReturn'],
    ['call-return-async', 'call-return', 'Asynchronous call–return', 'AsyncCallReturn'],
    ['correlated-join', 'correlated-join', 'Join', 'Join'],
  ]);
  for (const entry of typedConnectorKinds) {
    assert.match(entry.describe, /^[A-Z][^.]*\.$/, `${entry.label} is described in one sentence`);
  }
});

test('the Architecture palette lists the catalog in Connectors, each described, before the library connector types', async () => {
  const { diagramSnapshot, monitoringConnectorKinds, typedConnectorKinds } = await api();
  const model = await relayWithFreeOutputs();
  model.connectorTypes = [{ id: 'Bus', kind: 'broadcast', roles: [
    { id: 'send', direction: 'input', event: 'Alert' }, { id: 'take', direction: 'output', event: 'Alert' }] }];
  const connectors = diagramSnapshot(model, topology).palette.filter(tool => tool.group === 'Connectors' && !tool.choices);
  assert.deepEqual(connectors.map(tool => tool.id),
    [...[...typedConnectorKinds, ...monitoringConnectorKinds].map(entry => `connector-kind:${entry.id}`), 'connector-type:Bus']);
  for (const [index, entry] of typedConnectorKinds.entries()) {
    assert.equal(connectors[index].label, entry.label);
    assert.equal(connectors[index].note, entry.describe);
  }
});

test('placing Pipe on a design without connector types creates the type and an unattached instance', async () => {
  const { blankModel, diagramAdd, namedConnectorProtocols, validateArchitecture } = await api();
  const placed = diagramAdd(blankModel(), topology, 'connector-kind:pipe');
  assert.deepEqual(placed.model.connectorTypes, [{ id: 'Pipe', kind: 'pipe', roles: [...namedConnectorProtocols.pipe.roles] }]);
  assert.deepEqual(placed.model.connectorInstances, [{ id: 'pipe1', type: 'Pipe', attachments: [] }]);
  assert.deepEqual(placed.select, { kind: 'node', id: 'connector-instance:pipe1' });
  assert.deepEqual(validateArchitecture(placed.model), []);
});

test('the first attachment gives the connector the port type and leaves no placeholder type', async () => {
  const { diagramAdd, diagramConnect } = await api();
  const placed = diagramAdd(await relayWithFreeOutputs(), topology, 'connector-kind:pipe');
  const attached = diagramConnect(placed.model, topology, forwarderSave, handle('connector-instance:pipe1', 'writer'));
  const type = typeOf(attached.model, 'pipe1');
  assert.equal(type.id, 'FramePipe');
  assert.deepEqual(events(type), ['Frame']);
  assert.deepEqual(attached.model.connectorTypes.map(item => item.id), ['FramePipe']);
  assert.deepEqual(attached.model.connectorInstances[0].attachments, [{ role: 'writer', endpoint: 'forwarder.save' }]);
  assert.match(attached.notice, /FramePipe/);
});

test('a second pipe for another event gets its own type and the first keeps its attachments', async () => {
  const { diagramAdd, diagramConnect } = await api();
  const first = diagramAdd(await relayWithFreeOutputs(), topology, 'connector-kind:pipe');
  const framed = diagramConnect(first.model, topology, forwarderSave, handle('connector-instance:pipe1', 'writer'));
  const second = diagramAdd(framed.model, topology, 'connector-kind:pipe');
  const alerted = diagramConnect(second.model, topology, forwarderAlert, handle('connector-instance:pipe2', 'writer'));
  assert.equal(typeOf(alerted.model, 'pipe1').id, 'FramePipe');
  assert.equal(typeOf(alerted.model, 'pipe2').id, 'AlertPipe');
  assert.deepEqual(alerted.model.connectorTypes.map(type => type.id), ['FramePipe', 'AlertPipe']);
  assert.deepEqual(alerted.model.connectorInstances[0].attachments, [{ role: 'writer', endpoint: 'forwarder.save' }]);
});

test('a connector for an event that already has a library type of its kind reuses that type', async () => {
  const { diagramAdd, diagramConnect } = await api();
  const model = await relayWithFreeOutputs();
  model.connectorTypes = [{ id: 'Frames', kind: 'pipe', roles: [
    { id: 'in', direction: 'input', event: 'Frame' }, { id: 'out', direction: 'output', event: 'Frame' }] }];
  const placed = diagramAdd(model, topology, 'connector-kind:pipe');
  const attached = diagramConnect(placed.model, topology, forwarderSave, handle('connector-instance:pipe1', 'writer'));
  assert.equal(typeOf(attached.model, 'pipe1').id, 'Frames');
  assert.deepEqual(attached.model.connectorInstances[0].attachments, [{ role: 'in', endpoint: 'forwarder.save' }]);
  assert.deepEqual(attached.model.connectorTypes.map(type => type.id), ['Frames']);
});

test('a shared type is copied rather than retyped', async () => {
  const { diagramConnect } = await api();
  const model = await relayWithFreeOutputs();
  const bus = { id: 'Bus', kind: 'publish-subscribe', roles: [
    { id: 'post', direction: 'input', event: 'Event' }, { id: 'hear', direction: 'output', event: 'Event' }] };
  model.connectorTypes = [bus];
  model.connectorInstances = [{ id: 'busA', type: 'Bus', attachments: [] }, { id: 'busB', type: 'Bus', attachments: [] }];
  const attached = diagramConnect(model, topology, forwarderAlert, handle('connector-instance:busA', 'post'));
  assert.deepEqual(attached.model.connectorTypes.find(type => type.id === 'Bus'), bus);
  assert.equal(attached.model.connectorInstances[1].type, 'Bus');
  const copy = typeOf(attached.model, 'busA');
  assert.notEqual(copy.id, 'Bus');
  assert.deepEqual(events(copy), ['Alert']);
  assert.deepEqual(attached.model.connectorInstances[0].attachments.map(arm => arm.endpoint), ['forwarder.alert']);
});

test('a port that mismatches an already attached phase is still rejected with both event types', async () => {
  const { diagramAdd, diagramConnect } = await api();
  const placed = diagramAdd(await relayWithFreeOutputs(), topology, 'connector-kind:pipe');
  const framed = diagramConnect(placed.model, topology, forwarderSave, handle('connector-instance:pipe1', 'writer'));
  const before = structuredClone(framed.model);
  assert.throws(() => diagramConnect(framed.model, topology, handle('connector-instance:pipe1', 'reader'), handle('instance:alerts', 'notify')),
    error => /Frame/.test(error.message) && /Alert/.test(error.message));
  assert.deepEqual(framed.model, before);
});

test('placing both call–return entries on one design gives two library types that differ only in blocking', async () => {
  const { blankModel, diagramAdd } = await api();
  const synchronous = diagramAdd(blankModel(), topology, 'connector-kind:call-return');
  const both = diagramAdd(synchronous.model, topology, 'connector-kind:call-return-async');
  const [sync, async] = both.model.connectorTypes;
  assert.deepEqual([sync.id, async.id], ['CallReturn', 'AsyncCallReturn']);
  assert.deepEqual(async.settings, { blocking: false });
  const { id: syncId, settings: syncSettings, ...syncRest } = sync;
  const { id: asyncId, settings: asyncSettings, ...asyncRest } = async;
  assert.notEqual(syncSettings?.blocking, false);
  assert.deepEqual(syncRest, asyncRest);
  assert.deepEqual(both.model.connectorInstances.map(item => item.type), ['CallReturn', 'AsyncCallReturn']);
});

test('call–return takes its request and reply event types from the first port of each phase', async () => {
  const { blankModel, connectorTypeFor, diagramAdd, diagramConnect, validateArchitecture } = await api();
  const model = blankModel();
  model.types.push(
    { id: 'Shop', inputs: [{ id: 'stock', event: 'Stock' }], outputs: [{ id: 'ask', event: 'Order' }], handlers: [] },
    { id: 'Store', inputs: [{ id: 'take', event: 'Order' }], outputs: [{ id: 'give', event: 'Stock' }],
      handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['give'] }] }] },
  );
  model.hosts.push({ id: 'Box', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
  model.instances.push({ id: 'shop', type: 'Shop', host: 'Box', queue: 0 }, { id: 'store', type: 'Store', host: 'Box', queue: 0 });
  const call = handle('connector-instance:asyncCallReturn1', '');
  let next = diagramAdd(model, topology, 'connector-kind:call-return-async').model;
  for (const [from, to] of [
    [handle('instance:shop', 'ask'), { ...call, port: 'caller' }],
    [{ ...call, port: 'callee' }, handle('instance:store', 'take')],
    [handle('instance:store', 'give'), { ...call, port: 'response' }],
    [{ ...call, port: 'return' }, handle('instance:shop', 'stock')],
  ]) next = diagramConnect(next, topology, from, to).model;
  const type = typeOf(next, 'asyncCallReturn1');
  assert.equal(type.id, 'OrderAsyncCallReturn');
  assert.deepEqual(type.settings, { blocking: false });
  assert.deepEqual(type.roles.map(role => [role.phase, role.event]),
    [['request', 'Order'], ['request', 'Order'], ['reply', 'Stock'], ['reply', 'Stock']]);
  assert.deepEqual(next.connectorTypes.map(item => item.id), ['OrderAsyncCallReturn']);
  assert.equal(next.connectorInstances[0].attachments.length, 4);
  assert.deepEqual(validateArchitecture(next), []);
  assert.equal(connectorTypeFor(next, 'call-return-async', 'Order'), type);
  assert.notEqual(connectorTypeFor(next, 'call-return', 'Order').id, type.id);
});

test('the attach gesture offers the catalog connectors from a component port and creates the typed connector', async () => {
  const { diagramCreateAttached, diagramCreationChoices } = await api();
  const model = await relayWithFreeOutputs();
  const offer = diagramCreationChoices(model, topology, forwarderAlert);
  const publish = offer.choices.find(choice => choice.toolId === 'connector-kind:publish-subscribe');
  assert.equal(publish.portId, 'publisher');
  assert.equal(publish.issue, undefined);
  const created = diagramCreateAttached(model, topology, forwarderAlert, publish);
  assert.equal(typeOf(created.model, 'publishSubscribe1').id, 'AlertPublishSubscribe');
  assert.deepEqual(created.model.connectorTypes.map(type => type.id), ['AlertPublishSubscribe']);
  const fromConnector = diagramCreationChoices(created.model, topology, handle('connector-instance:publishSubscribe1', 'subscriber'));
  assert.ok(!fromConnector.choices.some(choice => choice.toolId.startsWith('connector-kind:')));
});

// Task 8: one name for one thing, the choices of the Connector type field, and the sentence under it.

const exampleModel = async id => structuredClone((await examples).studioExamples.find(item => item.id === id).model);
const contracts = import('../../js/architecture-studio/connector-contracts.mjs');

test('a connector kind has one name: the catalog label, which the engine and the inspector use too', async () => {
  const { connectorLabel, namedConnectorProtocols, typedConnectorKinds } = await api();
  assert.equal(namedConnectorProtocols['competing-queue'].label, 'Competing consumers');
  assert.equal(namedConnectorProtocols['correlated-join'].label, 'Join');
  for (const entry of typedConnectorKinds.filter(item => item.id === item.kind)) {
    if (entry.kind !== 'call-return') assert.equal(entry.label, namedConnectorProtocols[entry.kind].label);
  }
  const { presetElements } = await api();
  assert.equal(connectorLabel({ kind: 'call-return', elements: presetElements('call-return') }), 'Synchronous call–return');
  const continues = presetElements('call-return').map(element => element.element === 'reply' ? { ...element, callerWaits: false } : element);
  assert.equal(connectorLabel({ kind: 'call-return', elements: continues }), 'Asynchronous call–return');
  assert.equal(connectorLabel({ kind: 'competing-queue', elements: presetElements('competing-queue') }), 'Competing consumers');
});

test('a placed connector box names its catalog entry, and a call–return box says whether the caller waits', async () => {
  const { diagramSnapshot } = await api();
  const calls = await exampleModel('field-peers');
  const peer = diagramSnapshot(calls, topology).nodes.find(item => item.id === 'connector-instance:ask-south');
  assert.equal(peer.protocol, 'Asynchronous call–return');
  assert.deepEqual(peer.tags, ['caller = continues']);
  const desk = diagramSnapshot(await exampleModel('show-cue-call'), topology).nodes.find(item => item.id === 'connector-instance:display-call');
  assert.equal(desk.protocol, 'Synchronous call–return');
  assert.deepEqual(desk.tags, ['caller = waits']);
  const broker = diagramSnapshot(await exampleModel('print-broker'), topology).nodes.find(item => item.id === 'connector-instance:ready-printers');
  assert.equal(broker.protocol, 'Competing consumers');
  assert.equal(broker.tags, undefined);
});

test('a customized type that matches no catalog entry shows its base kind’s catalog label', async () => {
  const { connectorTypeLabel } = await api();
  const durable = { id: 'Durable', kind: 'publish-subscribe', roles: [], elements: [
    { element: 'distribute', to: 'matching' }, { element: 'buffer', scope: 'receiver', capacity: 4, whenFull: 'block' },
    { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'wait' }] };
  assert.equal(connectorTypeLabel(durable), 'Publish–subscribe');
  assert.equal(connectorTypeLabel({ id: 'Rpc', kind: 'call-return', roles: [], settings: { blocking: false } }), 'Asynchronous call–return');
});

test('a line’s caption is its connector type, with its non-default properties as tagged values', async () => {
  const { diagramSnapshot } = await api();
  const { edges } = diagramSnapshot(await exampleModel('relay'), topology);
  const alert = edges.find(item => item.id === 'connection:live-alert');
  assert.equal(alert.label, 'Queued');
  assert.deepEqual(alert.tags, ['delay = 10 ms']);
  assert.equal(edges.find(item => item.id === 'connection:archive-frame').tags, undefined);
});

test('a line offers the three line modes, the catalog and the types of this design, grouped, with the line’s mode chosen', async () => {
  const { connectorChoices, diagramSnapshot, typedConnectorKinds } = await api();
  const model = await exampleModel('relay');
  model.connectorTypes = [{ id: 'Bus', kind: 'broadcast', roles: [
    { id: 'send', direction: 'input', event: 'Alert' }, { id: 'take', direction: 'output', event: 'Alert' }] }];
  const wire = diagramSnapshot(model, topology).edges.find(item => item.id === 'connection:live-alert');
  const choices = connectorChoices(model, topology, wire);
  assert.deepEqual(choices.map(({ value, group }) => [value, group]), [
    ['direct:queue', 'Lines'], ['direct:call', 'Lines'], ['direct:dispatch', 'Lines'],
    ...typedConnectorKinds.map(entry => [`kind:${entry.id}`, 'Catalog connectors']),
    ['Bus', 'Types of this design'],
  ]);
  assert.deepEqual(choices.slice(0, 3).map(choice => choice.label), ['Queued', 'Blocking call', 'Dispatch']);
  assert.deepEqual(choices.slice(3, 11).map(choice => choice.label), typedConnectorKinds.map(entry => entry.label));
  assert.deepEqual(choices.filter(choice => choice.selected).map(choice => choice.value), ['direct:queue']);
});

test('a connector instance offers the same groups and has its Library type chosen', async () => {
  const { connectorChoices, diagramSnapshot } = await api();
  const model = await exampleModel('notifications');
  const bus = diagramSnapshot(model, topology).nodes.find(item => item.id === 'connector-instance:notifications');
  const choices = connectorChoices(model, topology, bus);
  assert.deepEqual([...new Set(choices.map(choice => choice.group))], ['Lines', 'Catalog connectors', 'Types of this design']);
  assert.deepEqual(choices.filter(choice => choice.selected).map(choice => choice.value), ['NoticeChannel']);
  assert.equal(choices.find(choice => choice.value === 'NoticeChannel').label, 'NoticeChannel (Publish–subscribe)');
});

test('each choice has one sentence of meaning: the line modes from their contracts, typed connectors from their elements', async () => {
  const { connectorElements, connectorMeaning } = await api();
  const { connectorContracts, describeElements } = await contracts;
  const model = await exampleModel('notifications');
  assert.equal(connectorMeaning('direct:queue', model), 'The sender continues without waiting. It does not learn whether the receiver finished.');
  for (const mode of ['queue', 'call', 'dispatch']) assert.equal(connectorMeaning(`direct:${mode}`, model), connectorContracts[mode].meaning);
  assert.equal(connectorMeaning('kind:call-return', model),
    describeElements(connectorElements({ kind: 'call-return' })));
  assert.match(connectorMeaning('kind:call-return-async', model), /caller continues at once/);
  assert.match(connectorMeaning('kind:call-return', model), /caller waits for the reply/);
  assert.equal(connectorMeaning('NoticeChannel', model),
    describeElements(connectorElements(model.connectorTypes[0])));
  assert.match(connectorMeaning('NoticeChannel', model), /after 3 ms/);
});

test('the Connectors palette group offers New connectors with every line mode and catalog entry, but no Library type', async () => {
  const { diagramSnapshot, drawChoices } = await api();
  const model = await exampleModel('notifications');
  const choice = diagramSnapshot(model, topology).palette.find(tool => tool.id === 'new-connectors');
  assert.equal(choice.group, 'Connectors');
  assert.equal(choice.label, 'New connectors');
  assert.deepEqual(choice.choices, drawChoices());
  assert.equal(choice.choices.length, 11);
  assert.deepEqual([...new Set(choice.choices.map(item => item.group))], ['Lines', 'Catalog connectors']);
  assert.equal(choice.choices[0].value, 'direct:queue');
  assert.equal(choice.menu, 'Connector catalog', 'it opens with the catalog, so the closed palette keeps its width');
});
