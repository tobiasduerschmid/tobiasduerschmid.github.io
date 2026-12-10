// Editing the event type hierarchy in Components (spec: Editing → Components view): renaming a type carries every
// reference along (Review focus 2), removing a used type is refused and names its users, Add parent offers no type that
// would make a cycle, and the hierarchy is drawn parents above children without a crossing.
const assert = require('node:assert/strict');
const test = require('node:test');
const { replyTypesDesign } = require('./helpers/architecture-studio-reply-types.js');

const edits = import('../../js/architecture-studio/event-type-edits.mjs');
const diagram = import('../../js/architecture-studio/diagram-model.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');
const layout = import('../../js/architecture-studio/diagram-surface-layout.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');

const library = { kind: 'library' };
const node = id => ({ kind: 'node', id });

/**
 * The reply types design with every kind of reference to Failed: ports, a public port of an assembly, a connector
 * role, a payload size, a parent, a rule guard, a send, an arrival mix, a completion filter and a milestone filter.
 */
function everyReference() {
  const model = replyTypesDesign();
  model.eventTypes.push({ id: 'Expired', parents: ['TimedOut', 'Failed'] });
  model.eventSizes = { Upload: 4000, Failed: 300 };
  model.types.find(type => type.id === 'Gateway').handlers[0].event = 'Failed';
  model.types.find(type => type.id === 'Gateway').handlers.push({ input: 'result', outcomes: [{ probability: 1, durationMs: 1, emit: [] }] });
  model.types.find(type => type.id === 'Alarm').handlers[0].outcomes[0] = { probability: 1, durationMs: 1, emit: ['raised'], emitAs: { raised: 'Failed' } };
  model.assemblyLibrary = [{
    id: 'Watch', kind: 'component', hostRoles: ['processor'], inputs: [{ id: 'in', event: 'Failed', to: 'alarm.failed' }], outputs: [],
    instances: [{ id: 'alarm', type: 'Alarm', host: 'processor', queue: 8 }], connections: [],
  }];
  model.connectorTypes = [{ id: 'FailureFeed', roles: [{ id: 'sender', direction: 'input', event: 'Failed', phase: 'request' }] }];
  model.workloads.push({
    id: 'alarms', target: 'alarm.failed', schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, completion: 'alarm.raised',
    deadlineMs: 100, mix: [{ event: 'Failed', share: 0.5 }, { event: 'TimedOut', share: 0.5 }], completionEvent: 'Failed',
    observations: [{ id: 'raised', output: 'alarm.raised', event: 'Failed' }],
  });
  return model;
}

test('renaming an event type carries every reference along', async () => {
  const { renameEventType } = await edits;
  const model = everyReference();
  renameEventType(model, 'Failed', 'Fault');
  const types = Object.fromEntries(model.types.map(type => [type.id, type]));
  assert.deepEqual(types.Alarm.inputs.map(port => port.event), ['Fault', 'TimedOut'], 'ports');
  assert.deepEqual(types.Alarm.outputs.map(port => port.event), ['Fault', 'TimedOut']);
  assert.equal(model.assemblyLibrary[0].inputs[0].event, 'Fault', 'public port of an assembly');
  assert.equal(model.connectorTypes[0].roles[0].event, 'Fault', 'connector role');
  assert.deepEqual(model.eventSizes, { Upload: 4000, Fault: 300 }, 'payload size, in its place');
  assert.deepEqual(model.eventTypes, [
    { id: 'Stored', parents: ['Reply'] }, { id: 'Fault', parents: ['Reply'] }, { id: 'TimedOut', parents: ['Fault'] },
    { id: 'Expired', parents: ['TimedOut', 'Fault'] },
  ], 'declaration and parents');
  assert.equal(types.Gateway.handlers[0].event, 'Fault', 'rule guard');
  assert.deepEqual(types.Alarm.handlers[0].outcomes[0].emitAs, { raised: 'Fault' }, 'send');
  assert.deepEqual(types.Store.handlers[0].outcomes.map(outcome => outcome.emitAs), [{ reply: 'Stored' }, { reply: 'TimedOut' }], 'other sends stay');
  const alarms = model.workloads.find(item => item.id === 'alarms');
  assert.deepEqual(alarms.mix, [{ event: 'Fault', share: 0.5 }, { event: 'TimedOut', share: 0.5 }], 'arrival mix');
  assert.equal(alarms.completionEvent, 'Fault', 'completion filter');
  assert.equal(alarms.observations[0].event, 'Fault', 'milestone filter');
  assert.equal(JSON.stringify(model).includes('"Failed"'), false, 'no reference to the old name is left');
});

test('renaming an event type to a name that is already a type is refused', async () => {
  const { renameEventType } = await edits;
  assert.throws(() => renameEventType(replyTypesDesign(), 'Failed', 'Upload'), /^Error: Upload is already an event type\. Choose another name\.$/);
});

test('renaming an event type in Properties renames it everywhere and keeps it selected', async () => {
  const { diagramUpdate } = await diagram;
  const { validateArchitecture } = await analysis;
  const model = replyTypesDesign();
  const gateway = model.types.find(type => type.id === 'Gateway');
  gateway.handlers.push({ ...structuredClone(gateway.handlers[0]), event: 'Failed' });
  const renamed = diagramUpdate(model, library, node('event-type:Failed'), { id: 'Fault' });
  assert.deepEqual(renamed.select, node('event-type:Fault'));
  assert.equal(renamed.model.types.find(type => type.id === 'Gateway').handlers[1].event, 'Fault', 'the rule guard follows');
  assert.deepEqual(validateArchitecture(renamed.model), []);
});

test('removing a used event type is refused and names every use', async () => {
  const { removeEventType } = await edits;
  const model = everyReference();
  assert.throws(() => removeEventType(model, 'Failed'), {
    message: 'Failed is still used by port Alarm.failed, port Alarm.raised, port Watch.in, role FailureFeed.sender, subtype TimedOut, '
      + 'subtype Expired, the rule of Gateway for result, a send of Alarm on raised, the arrival mix of alarms, the completion of alarms, '
      + 'and milestone raised of alarms. Change or remove these first.',
  });
  assert.deepEqual(model, everyReference(), 'a refused removal changes nothing');
});

test('removing an unused event type takes its declaration and its own size with it', async () => {
  const { removeEventType } = await edits;
  const model = replyTypesDesign();
  model.eventTypes.push({ id: 'Unread', parents: ['Stored'] });
  model.eventSizes = { Unread: 12 };
  removeEventType(model, 'Unread');
  assert.deepEqual(model.eventTypes.map(item => item.id), ['Stored', 'Failed', 'TimedOut']);
  assert.equal(model.eventSizes, undefined);
});

test('Add parent offers no type that would make the event type its own ancestor', async () => {
  const { eventTypeParentChoices } = await edits;
  const model = replyTypesDesign();
  // Failed is a Reply; TimedOut is a Failed. Failed may not take itself, its parent Reply again, or its subtype TimedOut.
  assert.deepEqual(eventTypeParentChoices(model, 'Failed'), ['Stored', 'Upload']);
  assert.deepEqual(eventTypeParentChoices(model, 'Reply'), ['Upload'], 'every other type is a Reply already');
  model.types[0].inputs.push({ id: 'ping', event: 'Ping' });
  assert.equal(eventTypeParentChoices(model, 'Stored').includes('Ping'), false, 'no monitoring type');
});

test('Event type adds the next free name, Event1, Event2, … that is not a type yet', async () => {
  const { diagramAdd } = await diagram;
  const model = replyTypesDesign();
  model.types[0].outputs.push({ id: 'note', event: 'Event1' });
  const added = diagramAdd(model, library, 'event-type');
  assert.deepEqual(added.select, node('event-type:Event2'));
  assert.deepEqual(added.model.eventTypes.at(-1), { id: 'Event2', parents: [] });
  assert.deepEqual(diagramAdd(added.model, library, 'event-type').select, node('event-type:Event3'));
});

test('a line from Is a to Subtypes gives a parent, refuses a cycle, and removing the generalization takes it back', async () => {
  const { diagramConnect, diagramConnectionIssue, diagramRemove } = await diagram;
  const model = replyTypesDesign();
  const isA = type => ({ node: `event-type:${type}`, port: 'generalization' });
  const subtypes = type => ({ node: `event-type:${type}`, port: 'specialization' });
  const drawn = diagramConnect(model, library, isA('Stored'), subtypes('Failed'));
  assert.deepEqual(drawn.select, { kind: 'edge', id: 'generalization:Stored:Failed' });
  assert.deepEqual(drawn.model.eventTypes[0], { id: 'Stored', parents: ['Reply', 'Failed'] });
  assert.equal(diagramConnectionIssue(model, library, isA('Failed'), subtypes('TimedOut')),
    'TimedOut is already a Failed, so Failed cannot also be a TimedOut.');
  const removed = diagramRemove(drawn.model, library, { kind: 'edge', id: 'generalization:Stored:Reply' });
  assert.deepEqual(removed.model.eventTypes[0], { id: 'Stored', parents: ['Failed'] });
});

test('an event type inherits its parent’s size until it gets its own, and a port’s save keeps it inherited', async () => {
  const { diagramUpdate, diagramSnapshot } = await diagram;
  const model = replyTypesDesign();
  model.eventSizes = { Reply: 2000 };
  const card = id => diagramSnapshot(model, library).nodes.find(item => item.id === `event-type:${id}`);
  assert.equal(card('TimedOut').detail, 'inherits 2,000 B from Failed');
  assert.equal(card('Reply').detail, '2,000 B');
  assert.equal(card('Stored').description,
    'Event type. Is a Reply. Payload inherits 2,000 B from Reply. Used by a send of Store on reply.');
  // Saving an Alarm port that carries TimedOut, at the size it inherits, gives TimedOut no size of its own.
  const port = diagramUpdate(model, { kind: 'behavior', typeId: 'Alarm' }, node('input:late'), { payloadBytes: 2000 });
  assert.deepEqual(port.model.eventSizes, { Reply: 2000 });
  const own = diagramUpdate(model, library, node('event-type:TimedOut'), { payloadBytes: 90 });
  assert.deepEqual(own.model.eventSizes, { Reply: 2000, TimedOut: 90 });
  assert.deepEqual(diagramUpdate(own.model, library, node('event-type:TimedOut'), { payloadBytes: null }).model.eventSizes, { Reply: 2000 });
});

test('Components shows a card for each declared type and each parent, and none for a design that declares none', async () => {
  const { diagramSnapshot } = await diagram;
  const { nodes, edges } = diagramSnapshot(replyTypesDesign(), library);
  assert.deepEqual(nodes.filter(item => item.kind === 'event-type').map(item => [item.id, item.stereotype]), [
    ['event-type:Stored', '«signal»'], ['event-type:Failed', '«signal»'], ['event-type:TimedOut', '«signal»'], ['event-type:Reply', '«signal»'],
  ], 'Upload, which only ports carry, has no card');
  assert.deepEqual(edges.map(item => [item.id, item.from.node, item.to.node]), [
    ['generalization:Stored:Reply', 'event-type:Stored', 'event-type:Reply'],
    ['generalization:Failed:Reply', 'event-type:Failed', 'event-type:Reply'],
    ['generalization:TimedOut:Failed', 'event-type:TimedOut', 'event-type:Failed'],
  ]);
  for (const { id, model } of (await examples).studioExamples.filter(example => !example.model.eventTypes)) {
    const shown = diagramSnapshot(model, library);
    assert.equal(shown.nodes.some(item => item.kind === 'event-type'), false, `${id} shows no event type`);
    assert.deepEqual(shown.edges, [], `${id} draws no line in Components`);
  }
});

/** Whether two segments cross at a point inside both, other than an end they share. */
function crosses(a, b) {
  const shared = [a.start, a.end].some(p => [b.start, b.end].some(q => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6));
  if (shared) return false;
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a.start, a.end, b.start) * side(a.start, a.end, b.end) < 0 && side(b.start, b.end, a.start) * side(b.start, b.end, a.end) < 0;
}

/** Whether a segment passes through the inside of a box. */
function through(segment, box) {
  for (let step = 1; step < 100; step += 1) {
    const t = step / 100;
    const x = segment.start.x + (segment.end.x - segment.start.x) * t;
    const y = segment.start.y + (segment.end.y - segment.start.y) * t;
    if (x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height) return true;
  }
  return false;
}

test('a four-layer hierarchy with a diamond is drawn parents above children, with straight lines and no crossing', async () => {
  const { diagramSnapshot } = await diagram;
  const { diagramBoxes, diagramUpwardRoute, upwardLineEnds } = await layout;
  const model = replyTypesDesign();
  // Declared in an order that crosses if kept: TimedOut (under Failed) before Stored (under Reply), Expired before Unread.
  model.eventTypes = [
    { id: 'Reply', parents: ['Message'] }, { id: 'Failed', parents: ['Message'] },
    { id: 'TimedOut', parents: ['Failed'] }, { id: 'Rejected', parents: ['Reply', 'Failed'] }, { id: 'Stored', parents: ['Reply'] },
    { id: 'Expired', parents: ['TimedOut'] }, { id: 'Unread', parents: ['Stored'] },
  ];
  model.types = model.types.map(type => ({ ...type, handlers: type.handlers.map(handler => ({
    ...handler, outcomes: handler.outcomes.map(({ emitAs, ...outcome }) => outcome) })) }));
  const { nodes, edges } = diagramSnapshot(model, library);
  const cards = nodes.map(item => ({ node: item, card: { offsetWidth: item.kind === 'event-type' ? 176 : 200, offsetHeight: 80 } }));
  const boxes = diagramBoxes(cards, {}, { grid: 10 });
  const box = type => boxes.get(`event-type:${type}`);
  const others = nodes.filter(item => item.kind !== 'event-type').map(item => boxes.get(item.id));
  assert.ok(Math.min(...['Message', 'Reply', 'Expired'].map(type => box(type).y)) > Math.max(...others.map(item => item.y + item.height)),
    'the hierarchy has a band of its own below the other cards');
  const ends = upwardLineEnds(edges.map(item => ({ id: item.id, from: item.from.node, to: item.to.node })), boxes);
  const routes = edges.map(item => {
    const [from, to] = [boxes.get(item.from.node), boxes.get(item.to.node)];
    assert.ok(to.y + to.height < from.y, `${item.id}: the parent is above the child`);
    const obstacles = [...boxes].filter(([id]) => id !== item.from.node && id !== item.to.node).map(([, other]) => other);
    return { id: item.id, route: diagramUpwardRoute(ends.get(item.id).from, ends.get(item.id).to, obstacles), obstacles };
  });
  for (const { id, route, obstacles } of routes) {
    assert.equal(route.segments.length, 1, `${id} is one straight line`);
    assert.equal(obstacles.some(other => route.segments.some(segment => through(segment, other))), false, `${id} passes through no other card`);
  }
  for (const [index, first] of routes.entries()) {
    for (const second of routes.slice(index + 1)) {
      assert.equal(first.route.segments.some(a => second.route.segments.some(b => crosses(a, b))), false, `${first.id} crosses ${second.id}`);
    }
  }
  for (const [child, parent] of [['Expired', 'TimedOut'], ['Unread', 'Stored']]) {
    const { from, to } = ends.get(`generalization:${child}:${parent}`);
    assert.equal(from.x, to.x, `${child}, an only child, sits straight below ${parent}`);
  }
  const [toStored, toRejected] = ['Stored', 'Rejected'].map(child => ends.get(`generalization:${child}:Reply`).to);
  assert.ok(toStored.x < toRejected.x, 'Reply’s children meet it at their own points, in their order');
});

test('a generalization that would pass through another card goes around it, beside that card', async () => {
  const { diagramUpwardRoute } = await layout;
  // A child two layers below its parent, with a card of the layer between in the way of the straight line.
  const card = { x: 40, y: 200, width: 176, height: 80 };
  const source = { x: 128, y: 400 };
  const target = { x: 128, y: 120 };
  const route = diagramUpwardRoute(source, target, [card]);
  assert.deepEqual([route.segments[0].start, route.segments.at(-1).end], [source, target], 'it still joins the two cards');
  assert.equal(route.segments.some(segment => through(segment, card)), false);
  assert.ok(route.segments.every(segment => segment.start.x === segment.end.x || segment.start.y === segment.end.y),
    'it turns only at right angles');
  assert.equal(diagramUpwardRoute(source, target, []).segments.length, 1, 'with nothing in the way it is one straight line');
});
