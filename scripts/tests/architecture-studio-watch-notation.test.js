// How watchdogs and component life cycles appear in the editor's projections and edits (spec sections 2, 3 and 6):
// the canvas notation, the Behavior view's Watch and Heartbeat routine, the monitoring connector's view, and the edits
// behind the Watch and Failure and startup fields.
const assert = require('node:assert/strict');
const test = require('node:test');

const modules = Promise.all([
  import('../../js/architecture-studio/watch-edits.mjs'),
  import('../../js/architecture-studio/watch-summary.mjs'),
  import('../../js/architecture-studio/diagram-model.mjs'),
  import('../../js/architecture-studio/connector-catalog.mjs'),
  import('../../js/architecture-studio/connector-contracts.mjs'),
  import('../../js/architecture-studio/analysis.mjs'),
  import('../../js/architecture-studio/model.mjs'),
]);

async function api() {
  return Object.assign({}, ...await modules);
}

const topology = { kind: 'topology' };
// Monitoring is shown, and edited, in the Availability view of a scope (spec section 6).
const availability = { kind: 'topology', concern: 'availability' };
const node = id => ({ kind: 'node', id });
const typeOf = (model, instanceId) => model.types.find(type => type.id === model.instances.find(item => item.id === instanceId).type);

/** A blank design with the palette tools placed in order, and the placed members' ids. */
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

const card = (snapshot, id) => snapshot.nodes.find(item => item.id === `instance:${id}`);

test('the reply timeout line names the watchdog that sets it', async () => {
  const { replyTimeoutLine } = await api();
  assert.equal(replyTimeoutLine([{ id: 'monitor', timeoutMs: 200 }]), 'Timeout: 200 ms, set by watchdog monitor.');
  assert.equal(replyTimeoutLine([{ id: 'monitor', timeoutMs: 200 }, { id: 'backup', timeoutMs: 350 }]),
    'Timeout: set by each watchdog that uses this connector: monitor 200 ms, backup 350 ms.');
  assert.equal(replyTimeoutLine([]), 'Timeout: set by the watchdog that uses this connector.');
});

test('a watchdog card shows the watchdog stereotype and its interval and timeout; a component card its life cycle', async () => {
  const { diagramSnapshot, watchComponent } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  watchComponent(model, model, watchdog, component);
  let snapshot = diagramSnapshot(model, availability);
  assert.deepEqual(card(snapshot, watchdog).stereotypes, ['watchdog']);
  assert.deepEqual(card(snapshot, watchdog).tags, ['interval = 1000 ms', 'timeout = 200 ms']);
  assert.equal(card(snapshot, component).stereotypes, undefined);
  assert.equal(card(snapshot, component).tags, undefined, 'a component with the default life cycle has no tagged values');

  model.instances.find(item => item.id === component).startupMs = 1000;
  snapshot = diagramSnapshot(model, availability);
  assert.deepEqual(card(snapshot, component).tags, ['startup = 1000 ms']);
});

test('a watchdog card in the Deployment view shows the watchdog stereotype; a component card none', async () => {
  const { diagramSnapshot } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:heartbeat-watchdog');
  const snapshot = diagramSnapshot(model, { kind: 'deployment' });
  assert.deepEqual(card(snapshot, watchdog).stereotypes, ['watchdog']);
  assert.equal(card(snapshot, component).stereotypes, undefined);
});

test('the Behavior view shows a watchdog type’s Watch, which cannot be removed', async () => {
  const { diagramSnapshot, diagramRemove } = await api();
  const { model, ids: [watchdog] } = await design('component-kind:ping-echo-watchdog');
  const view = { kind: 'behavior', typeId: typeOf(model, watchdog).id };
  const watch = diagramSnapshot(model, view).nodes.find(item => item.kind === 'watch');
  assert.equal(watch.label, 'Watch');
  assert.equal(watch.removable, false);
  assert.throws(() => diagramRemove(model, view, node(watch.id)));
});

test('a Heartbeat routine is removable only while its output is attached to no watchdog', async () => {
  const { diagramSnapshot, diagramRemove, unwatchComponent, validateArchitecture, watchComponent } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:heartbeat-watchdog');
  watchComponent(model, model, watchdog, component);
  const view = { kind: 'behavior', typeId: typeOf(model, component).id };
  const routine = () => diagramSnapshot(model, view).nodes.find(item => item.kind === 'heartbeat');
  assert.equal(routine().label, 'Heartbeat routine');
  assert.equal(routine().removable, false);
  assert.throws(() => diagramRemove(model, view, node(routine().id)), { message: /attached to a watchdog/ });

  unwatchComponent(model, model, watchdog, component);
  assert.equal(routine().removable, true);
  const { model: after } = diagramRemove(model, view, node(routine().id));
  assert.equal(typeOf(after, component).heartbeats, undefined);
  assert.deepEqual(validateArchitecture(after), []);
});

test('the Watch fields edit the watchdog type’s Watch, and the Failure and startup fields the occurrence', async () => {
  const { diagramUpdate } = await api();
  const { model, ids: [watchdog] } = await design('component-kind:ping-echo-watchdog');
  const edited = diagramUpdate(model, availability, node(`instance:${watchdog}`),
    { watch: { intervalMs: 1000, timeoutMs: 350, onFailure: 'report' }, mttfMs: 60000, startupMs: 1000 }).model;
  assert.deepEqual(typeOf(edited, watchdog).watch,
    { method: 'ping-echo', intervalMs: 1000, timeoutMs: 350, onFailure: 'report', output: 'ping', input: 'echo' });
  const instance = edited.instances.find(item => item.id === watchdog);
  assert.deepEqual([instance.mttfMs, instance.startupMs, 'watch' in instance], [60000, 1000, false]);

  const cleared = diagramUpdate(edited, availability, node(`instance:${watchdog}`), { mttfMs: null, startupMs: 0 }).model;
  const back = cleared.instances.find(item => item.id === watchdog);
  assert.deepEqual(['mttfMs' in back, 'startupMs' in back], [false, false], 'never and 0 ms are stored as absent fields');
});

test('a monitoring connector means what its contract says, and its Reply carries the watchdog’s timeout', async () => {
  const { connectorMeaning, connectorContracts, diagramSnapshot, watchComponent } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  watchComponent(model, model, watchdog, component);
  typeOf(model, watchdog).watch.timeoutMs = 350;
  assert.equal(connectorMeaning('PingEcho', model), connectorContracts['ping-echo'].meaning);
  const view = diagramSnapshot(model, { kind: 'connector', typeId: 'PingEcho' });
  assert.equal(view.contract, connectorContracts['ping-echo'].meaning);
  const reply = view.nodes.find(item => item.kind === 'connector-element' && item.record.element === 'reply');
  assert.equal(reply.record.timeoutMs, 350);
  assert.equal(reply.timeoutSource, `Timeout: 350 ms, set by watchdog ${watchdog}.`);
});

test('a monitoring connector box carries no caller tag: its elements are fixed, so there is nothing to tell apart', async () => {
  const { diagramSnapshot, watchComponent } = await api();
  const { model, ids: [component, watchdog] } = await design('component', 'component-kind:ping-echo-watchdog');
  watchComponent(model, model, watchdog, component);
  const [connector] = model.connectorInstances;
  const box = diagramSnapshot(model, availability).nodes.find(item => item.id === `connector-instance:${connector.id}`);
  assert.ok(box, 'the monitoring connector is drawn as a box');
  assert.equal(box.tags, undefined);
});
