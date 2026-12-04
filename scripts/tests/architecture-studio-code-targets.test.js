// What a Code view opens for a diagram item, and where Show in diagram goes back to: every item that has a code
// target leads back to that same item in the same view, so the two mappings stay each other's inverse.
const assert = require('node:assert/strict');
const test = require('node:test');

const targets = import('../../js/architecture-studio/code-targets.mjs');
const projection = import('../../js/architecture-studio/diagram-projection.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');

const { watchedByHeartbeat } = require('./architecture-studio-code-runners/designs.js');

const designOf = async id => structuredClone((await examples).studioExamples.find(entry => entry.id === id).model);

/** Every diagram view of a design that a student can select items in: Availability too, which shows its monitoring. */
function viewsOf(model) {
  const assemblies = (model.assemblyLibrary ?? []).map(item => item.id);
  return [
    { kind: 'topology' }, { kind: 'topology', concern: 'availability' }, { kind: 'deployment' }, { kind: 'workload' },
    { kind: 'library' },
    ...assemblies.flatMap(assembly => [{ kind: 'topology', assembly }, { kind: 'topology', assembly, concern: 'availability' },
      { kind: 'deployment', assembly }]),
    ...model.types.map(type => ({ kind: 'behavior', typeId: type.id })),
    ...(model.connectorTypes ?? []).map(type => ({ kind: 'connector', typeId: type.id })),
  ];
}

const sameView = (left, right) => left.kind === right.kind && left.assembly === right.assembly && left.typeId === right.typeId
  && left.concern === right.concern;

test('every item with a code target is where Show in diagram returns to, in every view of every example', async () => {
  const { codeTargetOf, diagramLocationOf } = await targets;
  const { diagramSnapshot } = await projection;
  const { studioExamples } = await examples;
  const covered = new Set();
  const designs = [...studioExamples.map(({ id, model }) => ({ id, model: structuredClone(model) })),
    { id: 'watched workers with a heartbeat watchdog too', model: await watchedByHeartbeat() }];
  for (const { id, model } of designs) {
    for (const view of viewsOf(model)) {
      const graph = diagramSnapshot(model, view);
      for (const [kind, items] of [['node', graph.nodes], ['edge', graph.edges]]) {
        for (const item of items) {
          const target = codeTargetOf(item, view);
          if (!target) continue;
          covered.add(item.kind);
          const location = diagramLocationOf(target, model);
          assert.ok(location, `${id}: ${item.id} in ${JSON.stringify(view)} has no location`);
          assert.deepEqual([location.kind, location.id], [kind, item.id], `${id}: ${item.id}`);
          // An occurrence drawn in Deployment or Workloads returns to its one home view, where it is the same item.
          const home = sameView(location.view, view) ? graph : diagramSnapshot(model, location.view);
          const found = home[kind === 'node' ? 'nodes' : 'edges'].find(other => other.id === item.id);
          assert.equal(found?.kind, item.kind, `${id}: ${item.id} is not in ${JSON.stringify(location.view)}`);
        }
      }
    }
  }
  for (const kind of ['instance', 'type', 'assembly', 'connection', 'connector-instance', 'connector-type', 'connector-element',
    'connector-role', 'connector-attachment', 'host', 'network-link', 'workload', 'experiment', 'route', 'input', 'output',
    'handler', 'outcome', 'state', 'timer', 'host-role', 'watch', 'heartbeat']) {
    assert.ok(covered.has(kind), `no example item of kind ${kind} has a code target`);
  }
});

test('an occurrence is its own target, scoped to the assembly it is declared in', async () => {
  const { codeTargetOf } = await targets;
  const model = await designOf('relay');
  const decoder = model.instances.find(item => item.id === 'decoder1');
  assert.deepEqual(codeTargetOf({ kind: 'instance', id: 'instance:decoder1', record: decoder }, { kind: 'topology' }),
    { kind: 'instance', id: 'decoder1' });
  assert.deepEqual(codeTargetOf({ kind: 'instance', id: 'instance:decoder1', record: decoder }, { kind: 'topology', assembly: 'Pair' }),
    { kind: 'instance', id: 'decoder1', scope: 'Pair' });
});

test('a target whose id lacks its separator has no place in a diagram', async () => {
  const { diagramLocationOf } = await targets;
  for (const target of [
    { kind: 'route', id: 'Forwarder' }, { kind: 'attachment', id: 'notifications' }, { kind: 'attachment', id: 'notifications#x' },
    { kind: 'connector-element', id: 'NoticeChannel' }, { kind: 'role', id: 'NoticeChannel' },
    { kind: 'input', id: 'Decoder' }, { kind: 'handler', id: 'Decoder#0/1' },
  ]) {
    assert.equal(diagramLocationOf(target, {}), null, JSON.stringify(target));
  }
  assert.equal(diagramLocationOf({ kind: 'attachment', id: 'notifications#2' }, {}).id, 'connector-attachment:notifications:2');
  assert.equal(diagramLocationOf({ kind: 'role', id: 'NoticeChannel.deliver' }, {}).view.typeId, 'NoticeChannel');
});

test('a transition of the state machine is the outcome it draws', async () => {
  const { codeTargetOf } = await targets;
  const { diagramSnapshot } = await projection;
  const model = await designOf('door-register');
  const type = model.types.find(item => item.states?.length);
  const view = { kind: 'behavior', typeId: type.id, notation: 'state' };
  const transition = diagramSnapshot(model, view).edges.find(edge => edge.kind === 'outcome');
  const [, handler, outcome] = transition.id.split(':');
  assert.deepEqual(codeTargetOf(transition, view), { kind: 'outcome', id: `${type.id}#${handler}/${outcome}` });
});

test('items that are only drawing have no code target', async () => {
  const { codeTargetOf } = await targets;
  const { diagramSnapshot } = await projection;
  const model = await designOf('relay');
  const view = { kind: 'behavior', typeId: 'Decoder' };
  const drawingOnly = diagramSnapshot(model, view).edges.filter(edge => ['trigger', 'alternative', 'emission'].includes(edge.kind));
  assert.ok(drawingOnly.length);
  for (const edge of drawingOnly) assert.equal(codeTargetOf(edge, view), null, edge.id);
});

test('labels name the wiring elements in the Studio’s words', async () => {
  const { codeTargetLabel } = await targets;
  assert.equal(codeTargetLabel({ kind: 'instance', id: 'decoder1' }, {}), 'component decoder1');
  assert.equal(codeTargetLabel({ kind: 'connector', id: 'notifications' }, {}), 'connector notifications');
  assert.equal(codeTargetLabel({ kind: 'connector-type', id: 'Feed' }, {}), 'connector type Feed');
  assert.equal(codeTargetLabel({ kind: 'host', id: 'Antenna' }, {}), 'host Antenna');
  assert.equal(codeTargetLabel({ kind: 'route', id: 'Forwarder.save' }, {}), 'routing attachment Forwarder.save');
  assert.equal(codeTargetLabel({ kind: 'public-input', id: 'entry', scope: 'Link' }, {}), 'public input entry');
  assert.equal(codeTargetLabel({ kind: 'host-role', id: 'processor', scope: 'Link' }, {}), 'host role processor');
});
