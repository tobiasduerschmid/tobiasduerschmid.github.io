// Changing a connector's type (Task 8): every interaction is one connector with a type, and the editor converts
// between a line (a connection record) and a typed connector (a connector instance) in one undoable edit.
const assert = require('node:assert/strict');
const test = require('node:test');

const diagram = import('../../js/architecture-studio/diagram-model.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const conversion = import('../../js/architecture-studio/connector-conversion.mjs');

const topology = { kind: 'topology' };
const wire = id => ({ kind: 'edge', id: `connection:${id}` });
const box = id => ({ kind: 'node', id: `connector-instance:${id}` });

async function api() {
  return { ...await diagram, ...await analysis, ...await conversion };
}

async function example(id) {
  return structuredClone((await examples).studioExamples.find(item => item.id === id).model);
}

const instance = (model, id) => model.connectorInstances?.find(item => item.id === id);
const typeOf = (model, id) => model.connectorTypes.find(type => type.id === instance(model, id).type);

/** Expect `patch` to be refused with `message`, leaving the document as it was (rule 9). */
async function assertRefused(model, selection, value, message) {
  const { diagramUpdate } = await api();
  const before = structuredClone(model);
  assert.throws(() => diagramUpdate(model, topology, selection, { connectorType: value }), error => {
    assert.equal(error.message, message);
    return true;
  });
  assert.deepEqual(model, before);
}

test('rule 1: a line becomes one connector instance with its ends attached, its delay kept and its id taken', async () => {
  const { diagramUpdate, validateArchitecture } = await api();
  const changed = diagramUpdate(await example('relay'), topology, wire('live-alert'), { connectorType: 'kind:publish-subscribe' });
  assert.equal(changed.model.connections.some(link => link.id === 'live-alert'), false);
  assert.deepEqual(instance(changed.model, 'live-alert'), {
    id: 'live-alert', type: 'AlertPublishSubscribe', settings: { delayMs: 10 },
    attachments: [{ role: 'publisher', endpoint: 'forwarder.alert' }, { role: 'subscriber', endpoint: 'alerts.notify' }],
  });
  assert.deepEqual(changed.select, box('live-alert'));
  assert.deepEqual(validateArchitecture(changed.model, { forRun: true }), []);
});

test('rule 1: every line of one output converts together into one connector, which takes the selected line’s id', async () => {
  const { diagramUpdate } = await api();
  const model = await example('relay');
  model.types.find(type => type.id === 'Receiver').routes = [];
  const changed = diagramUpdate(model, topology, wire('dispatch2'), { connectorType: 'kind:broadcast' });
  assert.deepEqual(changed.model.connections.map(link => link.id).filter(id => id.startsWith('dispatch')), []);
  const bus = instance(changed.model, 'dispatch2');
  assert.deepEqual(bus.attachments.map(arm => [arm.role, arm.endpoint]), [
    ['sender', 'receiver.dispatch'], ['receiver', 'decoder1.decode'], ['receiver', 'decoder2.decode'],
    ['receiver', 'decoder3.decode'], ['receiver', 'decoder4.decode'],
  ]);
  assert.equal(bus.settings, undefined);
});

test('rule 2: a call–return or a join is created with the attachments that fit, and the run check names what is missing', async () => {
  const { diagramUpdate, validateArchitecture } = await api();
  const call = diagramUpdate(await example('relay'), topology, wire('live-alert'), { connectorType: 'kind:call-return' });
  assert.deepEqual(instance(call.model, 'live-alert').attachments,
    [{ role: 'caller', endpoint: 'forwarder.alert' }, { role: 'callee', endpoint: 'alerts.notify' }]);
  assert.deepEqual(validateArchitecture(call.model), []);
  const missing = validateArchitecture(call.model, { forRun: true }).map(issue => issue.message).join(' ');
  assert.match(missing, /response|return|reply/i);
  const join = diagramUpdate(await example('relay'), topology, wire('live-alert'), { connectorType: 'kind:correlated-join' });
  assert.equal(typeOf(join.model, 'live-alert').kind, 'correlated-join');
  assert.notDeepEqual(validateArchitecture(join.model, { forRun: true }), []);
});

test('rule 3: more attachments than the type holds is refused with its limit and what to choose instead', async () => {
  await assertRefused(await example('relay'), wire('dispatch1'), 'kind:pipe',
    'A Pipe connects one writer to one reader. This output has 4 receivers. Choose Broadcast or Publish–subscribe, or remove receivers first.');
  await assertRefused(await example('relay'), wire('dispatch1'), 'direct:call',
    'A Blocking call connects one caller to one callee. This output has 4 receivers. Choose Queued or Dispatch, or remove receivers first.');
  await assertRefused(await example('museum-workflow'), box('both-clearances'), 'kind:pipe',
    'A Pipe connects one writer to one reader. This connector has 2 senders. Choose Message queue or Competing consumers, or remove senders first.');
});

test('rule 4: a typed connector becomes one line per sender and receiver, keeping its delay', async () => {
  const { diagramUpdate } = await api();
  const queued = diagramUpdate(await example('museum-workflow'), topology, box('fork'), { connectorType: 'direct:queue' });
  assert.equal(instance(queued.model, 'fork'), undefined);
  assert.deepEqual(queued.model.connections.map(({ id, from, to, mode, delayMs }) => [id, from, to, mode, delayMs]), [
    ['fork', 'intake.start', 'photo.check', 'queue', 0], ['connection1', 'intake.start', 'rights.check', 'queue', 0],
  ]);
  assert.deepEqual(queued.select, wire('fork'));
  const piped = diagramUpdate(await example('batch'), topology, box('pipe'), { connectorType: 'direct:call' });
  assert.deepEqual(piped.model.connections.find(link => link.id === 'pipe'),
    { id: 'pipe', from: 'sender.send', to: 'streamArchive.receive', mode: 'call', delayMs: 2 });
  await assertRefused(await example('museum-workflow'), box('fork'), 'direct:call',
    'A Blocking call connects one caller to one callee. This connector has 2 receivers. Choose Queued or Dispatch, or remove receivers first.');
});

test('rule 5: subscription filters and dispatch weights refuse a conversion that would lose them', async () => {
  await assertRefused(await example('notifications'), box('notifications'), 'kind:broadcast',
    'Remove the 2 subscription filters first. They decide which subscriber receives an event.');
  await assertRefused(await example('notifications'), box('notifications'), 'direct:queue',
    'Remove the 2 subscription filters first. They decide which subscriber receives an event.');
  const weighted = await example('relay');
  weighted.connections.find(link => link.id === 'dispatch1').weight = 3;
  weighted.connections.find(link => link.id === 'dispatch2').weight = 1;
  await assertRefused(weighted, wire('dispatch3'), 'direct:queue',
    'Remove the 2 dispatch weights first. They decide which receiver gets each item.');
  await assertRefused(weighted, wire('dispatch3'), 'kind:broadcast',
    'Remove the 2 dispatch weights first. They decide which receiver gets each item.');
});

test('rule 6: typed to typed switches the type and maps the roles by direction and phase', async () => {
  const { diagramUpdate } = await api();
  const changed = diagramUpdate(await example('museum-workflow'), topology, box('fork'), { connectorType: 'kind:publish-subscribe' });
  assert.equal(typeOf(changed.model, 'fork').id, 'ExhibitPublishSubscribe');
  assert.deepEqual(instance(changed.model, 'fork').attachments.map(arm => [arm.role, arm.endpoint]),
    [['publisher', 'intake.start'], ['subscriber', 'photo.check'], ['subscriber', 'rights.check']]);
  assert.ok(changed.model.connectorTypes.some(type => type.id === 'ParallelReviews'), 'an authored Library type stays');
  const called = diagramUpdate(await example('batch'), topology, box('pipe'), { connectorType: 'kind:call-return' });
  assert.deepEqual(instance(called.model, 'pipe').attachments,
    [{ role: 'caller', endpoint: 'sender.send' }, { role: 'callee', endpoint: 'streamArchive.receive' }]);
  assert.deepEqual(instance(called.model, 'pipe').settings, { delayMs: 2 }, 'the pipe’s 2 ms delay is kept, its capacity dropped');
  assert.equal(typeOf(called.model, 'pipe').id, 'RecordCallReturn');
  await assertRefused(await example('museum-workflow'), box('fork'), 'kind:call-return',
    'A Synchronous call–return connects any number of callers to one callee. This connector has 2 receivers. Choose Broadcast or Publish–subscribe, or remove receivers first.');
});

test('rule 6: a call–return with reply attachments is not turned into a one-phase connector or a line', async () => {
  const message = 'Remove the reply attachments display.displayed and desk.displayReply first. A Broadcast has no reply roles.';
  await assertRefused(await example('show-cue-call'), box('display-call'), 'kind:broadcast', message);
  await assertRefused(await example('show-cue-call'), box('display-call'), 'direct:call',
    'Remove the reply attachments display.displayed and desk.displayReply first. A Blocking call has no reply roles.');
});

test('rule 7: a line an applied tactic refers to is not converted, and the refusal names the tactic', async () => {
  const model = await example('checkout');
  model.tacticApplications = [{ id: 'tactic-1', request: { id: 'decouple-blocking', connectionId: 'read-stock', delayMs: 0,
    capacity: 8, workloadId: model.workloads[0].id, branchCompletion: 'inventoryRead.store', branchDeadlineMs: 100 } }];
  await assertRefused(model, wire('read-stock'), 'kind:call-return',
    'Tactic tactic-1 refers to connector read-stock. Remove or revise that tactic application first.');
  await assertRefused(model, wire('read-stock'), 'direct:queue',
    'Tactic tactic-1 refers to connector read-stock. Remove or revise that tactic application first.');
});

test('rule 8: drawing from an output that already feeds a connector attaches the new receiver to that connector', async () => {
  const { diagramConnect, diagramUpdate } = await api();
  const model = (await diagramUpdate(await example('relay'), topology, wire('live-alert'), { connectorType: 'kind:publish-subscribe' })).model;
  model.instances.push({ id: 'pager', type: 'AlertReceiver', host: model.instances.find(item => item.id === 'alerts').host, queue: 8 });
  const drawn = diagramConnect(model, topology, { node: 'instance:forwarder', port: 'alert' }, { node: 'instance:pager', port: 'notify' });
  assert.deepEqual(instance(drawn.model, 'live-alert').attachments.at(-1), { role: 'subscriber', endpoint: 'pager.notify' });
  assert.equal(drawn.model.connections.length, model.connections.length);
});

test('rule 10: between synchronous and asynchronous call–return only the caller setting changes', async () => {
  const { connectorElements, diagramUpdate } = await api();
  const model = await example('show-cue-call');
  const changed = diagramUpdate(model, topology, box('display-call'), { connectorType: 'kind:call-return-async' });
  assert.deepEqual(instance(changed.model, 'display-call').attachments, instance(model, 'display-call').attachments);
  const type = typeOf(changed.model, 'display-call');
  assert.equal(connectorElements(type).find(element => element.element === 'reply').callerWaits, false);
  assert.deepEqual(changed.model.connectorTypes.map(item => item.id), model.connectorTypes.map(item => item.id));
  const back = diagramUpdate(changed.model, topology, box('display-call'), { connectorType: 'kind:call-return' });
  assert.equal(connectorElements(typeOf(back.model, 'display-call')).find(element => element.element === 'reply').callerWaits, true);
  assert.deepEqual(instance(back.model, 'display-call').attachments, instance(model, 'display-call').attachments);
});

test('a line converts between its own modes, and a typed connector back to a line leaves no unused catalog type', async () => {
  const { diagramUpdate } = await api();
  const model = await example('relay');
  const called = diagramUpdate(model, topology, wire('live-alert'), { connectorType: 'direct:call' });
  assert.equal(called.model.connections.find(link => link.id === 'live-alert').mode, 'call');
  const typed = diagramUpdate(model, topology, wire('live-alert'), { connectorType: 'kind:pipe' });
  const back = diagramUpdate(typed.model, topology, box('live-alert'), { connectorType: 'direct:queue' });
  assert.deepEqual(back.model.connections.find(link => link.id === 'live-alert'),
    model.connections.find(link => link.id === 'live-alert'));
  assert.deepEqual(back.model.connectorTypes ?? [], []);
  assert.deepEqual(back.select, wire('live-alert'));
});

test('New connectors: a drag draws the chosen type, and a second receiver joins the same connector', async () => {
  const { diagramConnect } = await api();
  const model = await example('relay');
  model.connections = model.connections.filter(link => link.id !== 'live-alert');
  model.instances.push({ id: 'pager', type: 'AlertReceiver', host: model.instances.find(item => item.id === 'alerts').host, queue: 8 });
  const first = diagramConnect(model, topology, { node: 'instance:forwarder', port: 'alert' }, { node: 'instance:alerts', port: 'notify' },
    { connector: 'kind:publish-subscribe' });
  assert.deepEqual(first.select, box('alertPublishSubscribe1'));
  assert.deepEqual(instance(first.model, 'alertPublishSubscribe1').attachments,
    [{ role: 'publisher', endpoint: 'forwarder.alert' }, { role: 'subscriber', endpoint: 'alerts.notify' }]);
  const second = diagramConnect(first.model, topology, { node: 'instance:forwarder', port: 'alert' }, { node: 'instance:pager', port: 'notify' },
    { connector: 'kind:publish-subscribe' });
  assert.equal(second.model.connectorInstances.length, 1);
  assert.equal(instance(second.model, 'alertPublishSubscribe1').attachments.length, 3);
  const queued = diagramConnect(model, topology, { node: 'instance:forwarder', port: 'alert' }, { node: 'instance:alerts', port: 'notify' });
  assert.equal(queued.model.connections.at(-1).mode, 'queue');
});
