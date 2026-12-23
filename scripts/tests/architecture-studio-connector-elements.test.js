// A connector type is a pipeline of elements (Join, Buffer, Distribute, Transfer, Deliver, Reply). The catalog kinds are
// compositions of them; these tests pin the compositions, the composition rules, and behavior the catalog does not have.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');

const port = (id, event = 'Item') => ({ id, event });
const handler = (input, emit, durationMs = 0) => ({ input, outcomes: [{ emit, durationMs, probability: 1 }] });
const component = (id, durationMs = 0) => ({ id, inputs: [port('take')], outputs: [port('send')], handlers: [handler('take', ['send'], durationMs)] });
const host = (id = 'device', slots = 8, rest = {}) => ({ id, slots, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...rest });
const instance = (id, type, queue = 8, hostId = 'device') => ({ id, type, host: hostId, queue });
const workload = (id, target, completion, rest = {}) => ({
  id, target, completion, schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 1000, ...rest,
});
const roles = (event = 'Item') => [{ ...port('send', event), direction: 'input' }, { ...port('receive', event), direction: 'output' }];
const callRoles = [
  { ...port('invoke', 'Query'), direction: 'input', phase: 'request' }, { ...port('service', 'Query'), direction: 'output', phase: 'request' },
  { ...port('result', 'Answer'), direction: 'input', phase: 'reply' }, { ...port('return', 'Answer'), direction: 'output', phase: 'reply' },
];
const bind = (role, endpoint, match) => ({ role, endpoint, ...(match !== undefined && { match }) });
const link = (id, from, to, mode = 'queue', delayMs = 0) => ({ id, from, to, mode, delayMs });
const network = (id, from, to, latencyMs) => ({ id, from, to, latencyMs, bandwidthMbps: 100000, bidirectional: true });
const model = parts => ({
  version: 1, title: 'Connector elements', types: [], instances: [], hosts: [host()], connections: [], workloads: [],
  experiment: { horizonMs: 100, replications: 1, seed: 16 }, ...parts,
});
/** A component whose `occupy` input keeps it busy, so later arrivals find it full. */
const occupiable = (id, durationMs, occupyMs) => {
  const type = component(id, durationMs);
  type.inputs.push(port('occupy'));
  type.handlers.push(handler('occupy', [], occupyMs));
  return type;
};

const E = {
  join: timeoutMs => ({ element: 'join', timeoutMs }),
  shared: (capacity, whenFull) => ({ element: 'buffer', scope: 'shared', capacity, whenFull }),
  receiver: (capacity, whenFull) => ({ element: 'buffer', scope: 'receiver', capacity, whenFull }),
  distribute: to => ({ element: 'distribute', to }),
  transfer: delayMs => ({ element: 'transfer', delayMs }),
  deliver: (whenBusy, retryMs) => ({ element: 'deliver', whenBusy, ...(retryMs !== undefined && { retryMs }) }),
  reply: (timeoutMs, replyDelayMs, callerWaits) => ({ element: 'reply', timeoutMs, replyDelayMs, callerWaits }),
};

async function run(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the model is valid');
  return analyzeArchitecture(document);
}
const deliveries = (result, address) => result.trace.filter(entry => entry.event === 'Connector delivery' && entry.subject === address)
  .map(entry => entry.request);
const outputTimes = (result, address) => result.trace.filter(entry => entry.event === 'Output' && entry.subject === address)
  .map(entry => [entry.request, entry.timeMs]);

test('the catalog kinds are the documented compositions of elements', async () => {
  const { presetElements, connectorElements } = await engine;
  assert.deepEqual(presetElements('broadcast'), [E.distribute('all'), E.transfer(0), E.deliver('reject')]);
  assert.deepEqual(presetElements('publish-subscribe'), [E.distribute('matching'), E.transfer(0), E.deliver('reject')]);
  assert.deepEqual(presetElements('pipe'), [E.shared(8, 'block'), E.distribute('one-ready'), E.transfer(0), E.deliver('wait')]);
  const queue = [E.shared(8, 'drop-newest'), E.distribute('one-ready'), E.transfer(0), E.deliver('poll', 1)];
  assert.deepEqual(presetElements('message-queue'), queue);
  assert.deepEqual(presetElements('competing-queue'), queue);
  assert.deepEqual(presetElements('correlated-join'), [E.join(1000), E.distribute('all'), E.transfer(0), E.deliver('reject')]);
  assert.deepEqual(presetElements('call-return'), [E.distribute('all'), E.transfer(0), E.deliver('reject'), E.reply(1000, 0, true)]);
  assert.deepEqual(connectorElements({ id: 'Async', kind: 'call-return', roles: callRoles, settings: { blocking: false } }),
    [E.distribute('all'), E.transfer(0), E.deliver('reject'), E.reply(1000, 0, false)], 'the asynchronous call–return entry');
});

test('type settings and then instance overrides map onto the elements', async () => {
  const { connectorElements } = await engine;
  const type = { id: 'Mailbox', kind: 'message-queue', roles: roles(), settings: { delayMs: 3, capacity: 2, overflow: 'drop' } };
  assert.deepEqual(connectorElements(type, { overflow: 'block', retryMs: 4 }),
    [E.shared(2, 'block'), E.distribute('one-ready'), E.transfer(3), E.deliver('poll', 4)]);
  const custom = { id: 'Durable', kind: 'publish-subscribe', roles: roles(), settings: { delayMs: 2 },
    elements: [E.distribute('matching'), E.receiver(4, 'block'), E.transfer(0), E.deliver('wait')] };
  assert.deepEqual(connectorElements(custom), [E.distribute('matching'), E.receiver(4, 'block'), E.transfer(2), E.deliver('wait')],
    'a receiver buffer takes no shared-buffer setting');
  assert.deepEqual(connectorElements({ id: 'Join', kind: 'correlated-join', roles: roles() }, { timeoutMs: 40 })[0], E.join(40));
});

// ---- Every preset equals its composition. ----

const presetModels = {
  broadcast: kind => model({
    types: [component('Source'), component('Subscriber', 3)],
    hosts: [host(), host('remote', 1)], networkLinks: [network('net', 'device', 'remote', 1)],
    instances: [instance('p', 'Source'), instance('a', 'Subscriber', 0), instance('b', 'Subscriber', 1, 'remote')],
    connectorTypes: [{ id: 'Fan', kind, roles: roles(), settings: { delayMs: 2 } }],
    connectorInstances: [{ id: 'k', type: 'Fan', attachments: [bind('send', 'p.send'), bind('receive', 'a.take', kind === 'broadcast' ? undefined : 'blue'), bind('receive', 'b.take')] }],
    workloads: [workload('w', 'p.take', 'b.send', { schedule: 'periodic', intervalMs: 1, untilMs: 8, requestClass: 'blue' }),
      workload('v', 'p.take', 'b.send', { schedule: 'periodic', intervalMs: 3, untilMs: 8, requestClass: 'red' })],
  }),
  pipe: kind => model({
    types: [component('Source'), component('Sink', 4)],
    hosts: [host(), host('remote', 1, { mttfMs: 30, mttrMs: 5 })], networkLinks: [network('net', 'device', 'remote', 1.5)],
    instances: [instance('p', 'Source', 40), instance('q', 'Source', 40), instance('c0', 'Sink', 0, 'remote'), instance('c1', 'Sink', 1)],
    connectorTypes: [{ id: 'Box', kind, roles: roles(), settings: { delayMs: 1, capacity: 2,
      ...(kind === 'pipe' ? {} : { overflow: 'drop', retryMs: 0.5 }) } }],
    connectorInstances: [{ id: 'k', type: 'Box', attachments: [bind('send', 'p.send'),
      ...(kind === 'pipe' ? [] : [bind('send', 'q.send')]), bind('receive', 'c0.take'),
      ...(kind === 'competing-queue' ? [bind('receive', 'c1.take')] : [])] }],
    workloads: [workload('w', 'p.take', 'c0.send', { schedule: 'poisson', intervalMs: 2, untilMs: 60 }),
      workload('v', 'q.take', 'c0.send', { schedule: 'periodic', intervalMs: 3, untilMs: 60 })],
    experiment: { horizonMs: 150, replications: 2, seed: 5 },
  }),
  'correlated-join': kind => {
    const split = { id: 'Split', inputs: [port('take')], outputs: [port('left'), port('right')], handlers: [handler('take', ['left', 'right'])] };
    return model({
      types: [split, component('Left', 2), occupiable('Right', 5, 30), component('Sink', 1)],
      hosts: [host(), host('joining', 2)], networkLinks: [network('net', 'device', 'joining', 1)],
      instances: [instance('split', 'Split'), instance('l', 'Left'), instance('r', 'Right', 1), instance('sink', 'Sink', 1, 'joining')],
      connections: [link('toL', 'split.left', 'l.take'), link('toR', 'split.right', 'r.take')],
      connectorTypes: [{ id: 'Join', kind, roles: roles(), settings: { delayMs: 1, timeoutMs: 20 } }],
      connectorInstances: [{ id: 'j', type: 'Join', attachments: [bind('send', 'l.send'), bind('send', 'r.send'), bind('receive', 'sink.take')] }],
      workloads: [workload('w', 'split.take', 'sink.send', { schedule: 'periodic', intervalMs: 4, untilMs: 40 }),
        workload('hold', 'r.occupy', 'r.send', { startMs: 9 })],
    });
  },
  'call-return': (kind, settings = {}) => {
    const caller = { id: 'Caller', inputs: [port('start'), port('accept', 'Answer')], outputs: [port('call', 'Query'), port('after'), port('done')],
      handlers: [handler('start', ['call', 'after'], 1), handler('accept', ['done'], 1)] };
    const server = { id: 'Server', inputs: [port('query', 'Query')], outputs: [port('answer', 'Answer')], handlers: [handler('query', ['answer'], 5)] };
    return model({
      types: [caller, server], hosts: [host('a', 1), host('b', 1)], networkLinks: [network('net', 'a', 'b', 0.5)],
      instances: [instance('c0', 'Caller', 1, 'a'), instance('c1', 'Caller', 4, 'a'), instance('srv', 'Server', 1, 'b')],
      connectorTypes: [{ id: 'Remote', kind, roles: callRoles, settings: { delayMs: 1, replyDelayMs: 1, timeoutMs: 9, ...settings } }],
      connectorInstances: [{ id: 'rpc', type: 'Remote', attachments: [bind('invoke', 'c0.call'), bind('return', 'c0.accept'),
        bind('invoke', 'c1.call'), bind('return', 'c1.accept'), bind('service', 'srv.query'), bind('result', 'srv.answer')] }],
      workloads: [workload('w', 'c0.start', 'c0.done', { schedule: 'periodic', intervalMs: 2, untilMs: 30 }),
        workload('v', 'c1.start', 'c1.done', { schedule: 'periodic', intervalMs: 3, untilMs: 30 })],
    });
  },
};
const presetCases = [
  ['broadcast', presetModels.broadcast('broadcast')],
  ['publish-subscribe', presetModels.broadcast('publish-subscribe')],
  ['pipe', presetModels.pipe('pipe')],
  ['message-queue', presetModels.pipe('message-queue')],
  ['competing-queue', presetModels.pipe('competing-queue')],
  ['correlated-join', presetModels['correlated-join']('correlated-join')],
  ['synchronous call–return', presetModels['call-return']('call-return')],
  ['asynchronous call–return', presetModels['call-return']('call-return', { blocking: false })],
];

test('every preset equals its composition: the same model with explicit elements produces the same trace', async () => {
  const { analyzeArchitecture, connectorElements } = await engine;
  for (const [label, preset] of presetCases) {
    const composed = structuredClone(preset);
    const [type] = composed.connectorTypes;
    type.elements = connectorElements(type);
    delete type.settings;
    const expected = await run(preset);
    const actual = await run(composed);
    assert.ok(expected.trace.some(entry => entry.event === 'Connector delivery' || entry.event === 'Connector return'), `${label}: the model exercises its connector`);
    assert.deepEqual(actual.trace, expected.trace, `${label}: trace`);
    assert.deepEqual(actual.simulated, expected.simulated, `${label}: measurements`);
    assert.deepEqual(analyzeArchitecture(composed).executions, analyzeArchitecture(preset).executions, `${label}: execution sequences`);
  }
});

// ---- Behavior the catalog does not have. ----

function subscriptionModel(elements) {
  return model({
    types: [component('Source'), component('Subscriber', 10)],
    instances: [instance('pub', 'Source'), instance('sub', 'Subscriber', 0)],
    connectorTypes: [{ id: 'Events', kind: 'publish-subscribe', roles: roles(), ...(elements && { elements }) }],
    connectorInstances: [{ id: 'bus', type: 'Events', attachments: [bind('send', 'pub.send'), bind('receive', 'sub.take')] }],
    workloads: [workload('w', 'pub.take', 'sub.send', { schedule: 'periodic', intervalMs: 1, untilMs: 3 })],
  });
}

test('a durable subscription keeps an event for a subscriber whose queue is full', async () => {
  const durable = await run(subscriptionModel([E.distribute('matching'), E.receiver(4, 'block'), E.transfer(0), E.deliver('wait')]));
  assert.deepEqual(outputTimes(durable, 'sub.send'), [['w:1', 10], ['w:2', 20], ['w:3', 30]], 'each event waits its turn, in order');
  const bus = durable.simulated.connectors.find(entry => entry.id === 'bus');
  assert.deepEqual([bus.delivered, bus.dropped], [3, 0]);

  const plain = await run(subscriptionModel());
  assert.deepEqual(outputTimes(plain, 'sub.send'), [['w:1', 10]]);
  assert.deepEqual([plain.simulated.connectors[0].delivered, plain.simulated.connectors[0].dropped], [1, 2], 'without the receiver buffer two are rejected');
});

function latestValueModel(whenFull) {
  return model({
    types: [component('Source'), occupiable('Sink', 0, 10)],
    instances: [instance('source', 'Source'), instance('sink', 'Sink', 0)],
    connectorTypes: [{ id: 'Latest', kind: 'message-queue', roles: roles(),
      elements: [E.shared(2, whenFull), E.distribute('one-ready'), E.transfer(0), E.deliver('poll', 1)] }],
    connectorInstances: [{ id: 'k', type: 'Latest', attachments: [bind('send', 'source.send'), bind('receive', 'sink.take')] }],
    workloads: [workload('hold', 'sink.occupy', 'sink.send'),
      workload('w', 'source.take', 'sink.send', { schedule: 'periodic', startMs: 1, intervalMs: 1, untilMs: 6 })],
  });
}

test('drop-oldest keeps the newest items', async () => {
  const latest = await run(latestValueModel('drop-oldest'));
  assert.deepEqual(deliveries(latest, 'sink.take'), ['w:4', 'w:5']);
  const counted = latest.simulated.connectors.find(entry => entry.id === 'k');
  assert.deepEqual([counted.delivered, counted.dropped], [2, 3], 'the three displaced items are dropped by the connector');
  assert.deepEqual(latest.trace.filter(entry => entry.event === 'Connector rejected').map(entry => entry.request), ['w:1', 'w:2', 'w:3']);

  const oldest = await run(latestValueModel('drop-newest'));
  assert.deepEqual(deliveries(oldest, 'sink.take'), ['w:1', 'w:2'], 'drop-newest keeps the oldest items instead');
});

test('a callback connector lets the caller continue and still delivers the correlated reply', async () => {
  const caller = { id: 'Caller', inputs: [port('start'), port('accept', 'Answer')], outputs: [port('call', 'Query'), port('after'), port('done')],
    handlers: [handler('start', ['call', 'after'], 1), handler('accept', ['done'], 1)] };
  const server = { id: 'Server', inputs: [port('query', 'Query')], outputs: [port('answer', 'Answer')], handlers: [handler('query', ['answer'], 5)] };
  const result = await run(model({
    types: [caller, server], instances: [instance('client', 'Caller'), instance('server', 'Server')],
    connectorTypes: [{ id: 'Callback', kind: 'call-return', roles: callRoles,
      elements: [E.distribute('all'), E.transfer(0), E.deliver('reject'), E.reply(50, 0, false)] }],
    connectorInstances: [{ id: 'rpc', type: 'Callback', attachments: [bind('invoke', 'client.call'), bind('return', 'client.accept'),
      bind('service', 'server.query'), bind('result', 'server.answer')] }],
    workloads: [workload('w', 'client.start', 'client.done')],
  }));
  assert.deepEqual(outputTimes(result, 'client.after'), [['w:1', 1]], 'the caller continues as soon as it calls');
  assert.deepEqual(outputTimes(result, 'client.done'), [['w:1', 7]], 'the reply arrives at the continuation input after the 5 ms call');
  const client = result.simulated.instances.find(entry => entry.id === 'client');
  assert.deepEqual(client.blockedBy, [], 'the caller is never held by the call');
});

test('a receiver buffer has its own bound and its own policy when full', async () => {
  const result = await run(model({
    types: [component('Source'), component('Fast'), component('Slow', 10)],
    instances: [instance('pub', 'Source'), instance('fast', 'Fast', 0), instance('slow', 'Slow', 0)],
    connectorTypes: [{ id: 'Fan', kind: 'broadcast', roles: roles(),
      elements: [E.distribute('all'), E.receiver(1, 'drop-newest'), E.transfer(0), E.deliver('wait')] }],
    connectorInstances: [{ id: 'k', type: 'Fan', attachments: [bind('send', 'pub.send'), bind('receive', 'fast.take'), bind('receive', 'slow.take')] }],
    workloads: [workload('w', 'pub.take', 'fast.send', { schedule: 'periodic', intervalMs: 1, untilMs: 4 })],
  }));
  assert.deepEqual(deliveries(result, 'fast.take'), ['w:1', 'w:2', 'w:3', 'w:4'], 'the idle receiver gets every event');
  assert.deepEqual(deliveries(result, 'slow.take'), ['w:1', 'w:2'], 'the busy receiver holds one event and drops the rest');
});

// ---- Composition rules. ----

function typedModel(kind, elements, typeRoles = roles()) {
  return model({
    types: [component('Actor')], instances: [instance('a', 'Actor'), instance('b', 'Actor')],
    connectorTypes: [{ id: 'Custom', kind, roles: typeRoles, elements }],
  });
}
const issuesOf = async document => (await engine).validateArchitecture(document).map(issue => [issue.path, issue.message]);

test('wait without a buffer, and shared-buffer wait with Distribute all, are rejected with the rule text', async () => {
  assert.deepEqual(await issuesOf(typedModel('broadcast', [E.distribute('all'), E.transfer(0), E.deliver('wait')])),
    [['connectorTypes[0].elements', 'Wait and poll need a buffer to hold the item.']]);
  assert.deepEqual(await issuesOf(typedModel('broadcast', [E.distribute('matching'), E.transfer(0), E.deliver('poll', 1)])),
    [['connectorTypes[0].elements', 'Wait and poll need a buffer to hold the item.']]);
  assert.deepEqual(await issuesOf(typedModel('competing-queue', [E.shared(4, 'block'), E.distribute('all'), E.transfer(0), E.deliver('wait')])),
    [['connectorTypes[0].elements', 'With only a shared buffer, waiting needs Distribute to one ready receiver.']]);
  assert.deepEqual(await issuesOf(typedModel('competing-queue',
    [E.shared(4, 'block'), E.distribute('all'), E.receiver(2, 'block'), E.transfer(0), E.deliver('wait')])), [], 'a receiver buffer can wait');
});

test('an element out of order is rejected and named', async () => {
  assert.deepEqual(await issuesOf(typedModel('broadcast', [E.transfer(0), E.distribute('all'), E.deliver('reject')])),
    [['connectorTypes[0].elements[1]', 'Distribute is out of order: place it before Transfer. The order is Join, shared Buffer, Distribute, receiver Buffer, Transfer, Deliver, Reply.']]);
  assert.deepEqual(await issuesOf(typedModel('broadcast', [E.distribute('all'), E.transfer(0), E.receiver(2, 'block'), E.deliver('wait')])),
    [['connectorTypes[0].elements[2]', 'receiver Buffer is out of order: place it before Transfer. The order is Join, shared Buffer, Distribute, receiver Buffer, Transfer, Deliver, Reply.']]);
  assert.deepEqual(await issuesOf(typedModel('broadcast', [E.distribute('all'), E.deliver('reject')])),
    [['connectorTypes[0].elements', 'Add Transfer: every connector has one Distribute, one Transfer and one Deliver.']]);
  assert.deepEqual(await issuesOf(typedModel('broadcast', [E.distribute('all'), E.distribute('all'), E.transfer(0), E.deliver('reject')])),
    [['connectorTypes[0].elements[1]', 'Use one Distribute.']]);
});

test('Reply needs the call roles, and Join and Reply carry items straight to their receiver', async () => {
  assert.deepEqual(await issuesOf(typedModel('broadcast', [E.distribute('all'), E.transfer(0), E.deliver('reject'), E.reply(100, 0, true)])),
    [['connectorTypes[0].elements', 'Reply needs the request and reply roles of a call–return connector type.']]);
  assert.deepEqual(await issuesOf(typedModel('call-return', [E.distribute('all'), E.transfer(0), E.deliver('reject')], callRoles)),
    [['connectorTypes[0].elements', 'A connector type with request and reply roles needs Reply.']]);
  assert.deepEqual(await issuesOf(typedModel('correlated-join', [E.join(10), E.shared(2, 'block'), E.distribute('one-ready'), E.transfer(0), E.deliver('wait')])),
    [['connectorTypes[0].elements', 'Join and Reply carry each item straight to its receiver, so they combine with no buffer.']]);
});

test('element parameters are checked where they are written', async () => {
  assert.deepEqual(await issuesOf(typedModel('message-queue', [E.shared(0, 'drop-oldest'), E.distribute('one-ready'), E.transfer(-1), E.deliver('poll')])), [
    ['connectorTypes[0].elements[0].capacity', 'Enter a capacity from 1 to 10000 items.'],
    ['connectorTypes[0].elements[2].delayMs', 'Enter a finite time in milliseconds within the supported range.'],
    ['connectorTypes[0].elements[3].retryMs', 'Enter a retry interval for poll.'],
  ]);
  assert.deepEqual(await issuesOf(typedModel('broadcast', [E.distribute('nobody'), E.transfer(0), E.deliver('reject')])),
    [['connectorTypes[0].elements[0].to', 'Choose all, matching or one-ready.']]);
});

test('classification follows the elements, so a buffered publish-subscribe still satisfies the publish-subscribe style', async () => {
  const { classifyElements, presetElements, evaluateStyleClaim } = await engine;
  for (const kind of ['broadcast', 'publish-subscribe', 'pipe', 'message-queue', 'competing-queue', 'correlated-join', 'call-return']) {
    assert.equal(classifyElements(presetElements(kind), kind), kind, `${kind} classifies as itself`);
  }
  const durable = [E.distribute('matching'), E.receiver(4, 'block'), E.transfer(0), E.deliver('wait')];
  assert.equal(classifyElements(durable), 'publish-subscribe');
  const document = subscriptionModel(durable);
  const claim = { id: 'notification', profile: 'publish-subscribe', roles: { publisher: ['pub'], channel: ['bus'], subscriber: ['sub'] } };
  assert.deepEqual(evaluateStyleClaim(document, claim), []);
  document.connectorTypes[0].elements[0] = E.distribute('all');
  assert.ok(evaluateStyleClaim(document, claim).some(issue => issue.ruleId === 'channel-bindings'), 'Distribute all is a broadcast, not a subscription');
});

test('describeElements states the meaning composed from the elements', async () => {
  const { describeElements } = await import('../../js/architecture-studio/connector-contracts.mjs');
  assert.equal(describeElements([E.distribute('matching'), E.receiver(4, 'block'), E.transfer(0), E.deliver('wait')]),
    'Each matching subscriber gets its own copy. Each receiver has its own buffer of 4 items, which blocks the sender when full. '
    + 'The item arrives without delay. A busy receiver is waited for until it can admit the item. The sender continues once the item is accepted.');
  assert.equal(describeElements([E.distribute('all'), E.transfer(3), E.deliver('reject'), E.reply(1000, 0, false)]),
    'Each request goes to the callee. The request arrives after 3 ms. A callee that cannot admit the request fails the call. '
    + 'Each request must be answered within 1,000 ms; the matched reply returns only to its caller. '
    + 'The caller continues at once, and the reply arrives later at its continuation input.');
});

test('describeElements writes durations and counts with a thousands separator, as the rest of the Studio does', async () => {
  const { describeElements } = await import('../../js/architecture-studio/connector-contracts.mjs');
  assert.equal(describeElements([E.join(2500), E.shared(12000, 'drop-oldest'), E.distribute('all'), E.transfer(1500), E.deliver('poll', 1250)]),
    'Each request is released once, when every branch has arrived; an incomplete set is dropped after 2,500 ms. '
    + 'A shared buffer holds up to 12,000 items, first in, first out, and drops its oldest item when full. '
    + 'Once every branch has arrived, the receiver gets one item for the request. Each branch arrives after 1,500 ms. '
    + 'A busy receiver is asked again every 1,250 ms until it admits the item. The sender continues at once.');
});

test('a join hands its receiver one item per request, as the engine releases one continuation per request', async () => {
  const { describeElements } = await import('../../js/architecture-studio/connector-contracts.mjs');
  assert.match(describeElements([E.join(1000), E.distribute('matching'), E.transfer(0), E.deliver('reject')]),
    / Once every branch has arrived, the receiver gets one item for the request when its subscription matches\. /);
});

test('the per-kind contract rows and the element table are derived from the elements, and the documentation prints both', async () => {
  const { readFile } = require('node:fs/promises');
  const { connectorContracts, connectorElementContracts, describeElements, connectorElementsTable, connectorSemanticsTable } =
    await import('../../js/architecture-studio/connector-contracts.mjs');
  const { presetElements } = await engine;
  assert.deepEqual(Object.keys(connectorElementContracts), ['join', 'buffer', 'distribute', 'transfer', 'deliver', 'reply']);
  for (const [name, row] of Object.entries(connectorElementContracts)) {
    assert.deepEqual(Object.keys(row).sort(), ['counterpart', 'does', 'label', 'parameters', 'source'], `${name} states its contract`);
  }
  for (const kind of ['broadcast', 'publish-subscribe', 'pipe', 'message-queue', 'competing-queue', 'correlated-join', 'call-return']) {
    assert.equal(connectorContracts[kind].meaning, describeElements(presetElements(kind)), `${kind}: the meaning is the elements’ sentence`);
  }
  const documentation = await readFile(require.resolve('../../docs/architecture-studio.md'), 'utf8');
  assert.ok(documentation.includes(connectorElementsTable()), 'docs/architecture-studio.md contains the element table');
  assert.ok(documentation.includes(connectorSemanticsTable()), 'docs/architecture-studio.md contains the per-kind table');
});

test('connector type elements round-trip through the DSL, and a type without elements prints none', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await import('../../js/architecture-studio/studio-dsl.mjs');
  const full = { kind: 'topology', notation: 'document' };
  const document = typedModel('publish-subscribe', [E.join(1000), E.distribute('matching'), E.transfer(3), E.deliver('reject')]);
  document.connectorTypes.push({ id: 'Durable', kind: 'competing-queue', roles: roles(),
    elements: [E.shared(8, 'block'), E.distribute('one-ready'), E.receiver(2, 'drop-oldest'), E.transfer(0), E.deliver('poll', 1)] },
  { id: 'Callback', kind: 'call-return', roles: callRoles, elements: [E.distribute('all'), E.transfer(0), E.deliver('reject'), E.reply(1000, 0, false)] },
  { id: 'Plain', kind: 'pipe', roles: roles() });
  const source = printArchitectureDsl(document, full);
  assert.match(source, /Element buffer shared \{\s*Capacity 8;\s*WhenFull block;\s*\}/);
  assert.match(source, /Element distribute \{\s*To matching;\s*\}/);
  assert.match(source, /Element transfer \{\s*Delay 3 ms;\s*\}/);
  assert.match(source, /Element deliver \{\s*WhenBusy poll;\s*Retry 1 ms;\s*\}/);
  assert.match(source, /Element reply \{\s*Timeout 1000 ms;\s*ReplyDelay 0 ms;\s*CallerWaits false;\s*\}/);
  assert.match(source, /Element join \{\s*Timeout 1000 ms;\s*\}/);
  const plain = source.slice(source.indexOf('ConnectorType Plain'));
  assert.doesNotMatch(plain.slice(0, plain.indexOf('}\n')), /Element/);
  const read = applyArchitectureDsl(document, full, source);
  assert.deepEqual(read.connectorTypes, document.connectorTypes);
});

// ---- Seeded random compositions. ----

function seeded(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let word = Math.imul(state ^ (state >>> 15), state | 1);
    word ^= word + Math.imul(word ^ (word >>> 7), word | 61);
    return ((word ^ (word >>> 14)) >>> 0) / 4294967296;
  };
  return { next, pick: values => values[Math.floor(next() * values.length)] };
}

/** A random valid composition without Join or Reply, which combine with no buffer. */
function randomComposition(random) {
  const whenFull = () => random.pick(['block', 'drop-newest', 'drop-oldest']);
  const shared = random.next() < 0.5 ? E.shared(random.pick([1, 2, 4]), whenFull()) : undefined;
  const receiver = random.next() < 0.5 ? E.receiver(random.pick([1, 2, 3]), whenFull()) : undefined;
  let to = random.pick(['all', 'matching', 'one-ready']);
  let whenBusy = random.pick(['reject', 'wait', 'poll']);
  if (!shared && !receiver) whenBusy = 'reject';
  if (shared && !receiver && whenBusy !== 'reject') to = 'one-ready';
  const deliver = whenBusy === 'poll' ? E.deliver('poll', random.pick([0.5, 1, 2])) : E.deliver(whenBusy);
  return [shared, E.distribute(to), receiver, E.transfer(random.pick([0, 1, 3])), deliver].filter(Boolean);
}

function compositionModel(seed) {
  const random = seeded(seed);
  const elements = randomComposition(random);
  const several = random.next() < 0.75;
  const receivers = several ? random.pick([1, 2, 3]) : 1;
  const kind = several ? random.pick(['broadcast', 'publish-subscribe', 'competing-queue']) : 'message-queue';
  const topics = ['blue', 'red'];
  return {
    elements,
    document: model({
      types: [component('Source', random.pick([0, 1])), component('Receiver', random.pick([0, 2, 5]))],
      hosts: [host('device', random.pick([1, 8])), host('remote', random.pick([1, 2]),
        random.pick([{}, {}, { mttfMs: 40, mttrMs: 15 }]))],
      networkLinks: [network('net', 'device', 'remote', random.pick([0, 1]))],
      instances: [instance('p', 'Source', 40),
        ...Array.from({ length: receivers }, (_, index) => instance(`r${index}`, 'Receiver', random.pick([0, 1, 3]), random.pick(['device', 'remote'])))],
      connectorTypes: [{ id: 'Custom', kind, roles: roles(), elements }],
      connectorInstances: [{ id: 'k', type: 'Custom', attachments: [bind('send', 'p.send'),
        ...Array.from({ length: receivers }, (_, index) => bind('receive', `r${index}.take`,
          elements.some(element => element.to === 'matching') ? random.pick([...topics, undefined]) : undefined))] }],
      workloads: topics.map((topic, index) => workload(`w${index}`, 'p.take', 'r0.send',
        { schedule: random.pick(['periodic', 'poisson']), intervalMs: random.pick([1, 2, 4]), untilMs: 12, startMs: index * 0.25, requestClass: topic })),
      experiment: { horizonMs: 200, replications: 1, seed },
    }),
  };
}

/** Items each buffer holds after every trace entry; a receiver buffer names its receiver in the detail. */
function mostHeld(trace) {
  const buffers = new Map();
  const holder = new Map();
  let most = new Map();
  for (const entry of trace) {
    if (entry.subject === 'k' && entry.event === 'Connector buffered') {
      const key = / for (\S+)$/.exec(entry.detail)?.[1] ?? 'shared';
      const held = buffers.get(key) ?? new Set();
      held.add(entry.invocation);
      buffers.set(key, held);
      holder.set(entry.invocation, key);
      most.set(key, Math.max(most.get(key) ?? 0, held.size));
    }
    const leaving = entry.event === 'Connector delivery' || entry.event === 'Connector forwards'
      || (entry.subject === 'k' && entry.event === 'Connector rejected');
    if (leaving && holder.has(entry.invocation)) buffers.get(holder.get(entry.invocation)).delete(entry.invocation);
  }
  return most;
}

test('seeded random compositions keep conservation, order per receiver, and the capacity bound', async () => {
  for (let seed = 1; seed <= 300; seed += 1) {
    const { elements, document } = compositionModel(seed);
    const label = `seed ${seed} (${elements.map(element => [element.element, element.scope, element.to, element.whenFull, element.whenBusy].filter(Boolean).join(' ')).join(', ')})`;
    const result = await run(document);
    for (const entry of result.simulated.workloads) {
      assert.equal(entry.arrivals, entry.observed + entry.lost + entry.pending, `${label}: ${entry.id} conserves its requests`);
    }
    const delivered = result.trace.filter(entry => entry.event === 'Connector delivery');
    assert.equal(new Set(delivered.map(entry => entry.invocation)).size, delivered.length, `${label}: each item is delivered at most once`);
    for (const receiver of new Set(delivered.map(entry => entry.subject))) {
      for (const stream of ['w0', 'w1']) {
        const order = delivered.filter(entry => entry.subject === receiver && entry.request.startsWith(`${stream}:`))
          .map(entry => Number(entry.request.split(':')[1]));
        assert.deepEqual(order, [...order].sort((a, b) => a - b), `${label}: ${receiver} receives ${stream} in order`);
      }
    }
    const capacities = new Map(elements.filter(element => element.element === 'buffer').map(element => [element.scope, element.capacity]));
    for (const [buffer, most] of mostHeld(result.trace)) {
      const capacity = capacities.get(buffer === 'shared' ? 'shared' : 'receiver');
      assert.ok(most <= capacity, `${label}: ${buffer} holds at most ${capacity} (held ${most})`);
    }
  }
});

test('a problem in a connector type’s element list marks the card of the element it concerns in the connector view', async () => {
  const { diagramProblems, marksForView } = await import('../../js/architecture-studio/diagram-issues.mjs');
  const { validateArchitecture } = await engine;
  const view = { kind: 'connector', typeId: 'Custom' };
  const marked = document => [...marksForView(diagramProblems(document, validateArchitecture(document)), view).keys()];
  assert.deepEqual(marked(typedModel('broadcast', [E.distribute('all'), E.transfer(0), E.deliver('wait')])), ['element:deliver'],
    'waiting without a buffer concerns Deliver');
  assert.deepEqual(marked(typedModel('broadcast', [E.transfer(0), E.distribute('all'), E.deliver('reject')])), ['element:distribute'],
    'an element out of order is the one named by its index');
  assert.deepEqual(marked(typedModel('broadcast', [E.distribute('all'), E.transfer(0), E.deliver('reject'), E.reply(1000, 0, true)])),
    ['element:reply'], 'Reply without call roles concerns Reply');
  const missing = typedModel('broadcast', [E.distribute('all'), E.deliver('reject')]);
  const [problem] = diagramProblems(missing, validateArchitecture(missing));
  assert.deepEqual(marked(missing), [], 'a missing element has no card to mark');
  assert.deepEqual(problem.actions, [{ label: 'Open connector', target: { view } }], 'its problem opens the connector view');
});

test('a one-slot drop-oldest buffer gives a slow consumer only the newest item and counts the replaced ones as dropped', async () => {
  // A reading every 50 ms (20 a second) from 0 ms until 1000 ms; the consumer needs 200 ms for each one.
  const result = await run(model({
    types: [component('Source'), component('Consumer', 200)],
    instances: [instance('source', 'Source'), instance('consumer', 'Consumer', 0)],
    connectorTypes: [{ id: 'Latest', kind: 'message-queue', roles: roles(),
      elements: [E.shared(1, 'drop-oldest'), E.distribute('one-ready'), E.transfer(0), E.deliver('poll', 1)] }],
    connectorInstances: [{ id: 'latest', type: 'Latest', attachments: [bind('send', 'source.send'), bind('receive', 'consumer.take')] }],
    workloads: [workload('readings', 'source.take', 'consumer.send', { schedule: 'periodic', startMs: 0, intervalMs: 50, untilMs: 1000 })],
    experiment: { horizonMs: 1100, replications: 1, seed: 16 },
  }));
  const delivered = result.trace.filter(entry => entry.event === 'Connector delivery' && entry.subject === 'consumer.take');
  assert.ok(delivered.length >= 5, `${delivered.length} deliveries`);
  for (const { request, timeMs } of delivered) {
    const newest = Math.min(Math.floor(timeMs / 50) + 1, 20);
    assert.equal(request, `readings:${newest}`, `at ${timeMs} ms the consumer takes the newest reading`);
  }
  const counted = result.simulated.connectors.find(entry => entry.id === 'latest');
  assert.equal(counted.delivered, delivered.length);
  assert.equal(counted.delivered + counted.dropped, 20, 'every reading is delivered or counted as dropped');
});
