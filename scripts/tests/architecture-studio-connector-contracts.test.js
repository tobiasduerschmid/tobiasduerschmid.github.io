// Each connector kind against its contract in the literature (docs/architecture-studio.md, "Connector semantics").
// One test per audited deviation (D1–D8), then seeded invariants over random models of every connector family.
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
  version: 1, title: 'Connector contract', types: [], instances: [], hosts: [host()], connections: [], workloads: [],
  experiment: { horizonMs: 100, replications: 1, seed: 16 }, ...parts,
});
/** A component whose `occupy` input keeps it busy, so a later arrival finds it full. */
const occupiable = (id, durationMs, occupyMs) => {
  const type = component(id, durationMs);
  type.inputs.push(port('occupy'));
  type.handlers.push(handler('occupy', [], occupyMs));
  return type;
};

/** `prefixClosed`: the checked invariant holds on every prefix of a trace, so a truncated trace is still evidence. */
async function run(document, { prefixClosed = false } = {}) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the contract model is valid');
  const result = analyzeArchitecture(document);
  if (!prefixClosed) assert.equal(result.traceTruncated, false, 'the contract model keeps its whole trace');
  return result;
}

const outputTimes = (result, address) => result.trace.filter(entry => entry.event === 'Output' && entry.subject === address)
  .map(entry => [entry.request, entry.timeMs]);
const workloadSummary = (result, id) => result.simulated.workloads.find(entry => entry.id === id);

function callReturnModel({ server, serverQueue = 8, settings = {}, callerEmit = ['call', 'after'], extra = {} }) {
  const caller = {
    id: 'Caller', inputs: [port('start'), port('accept', 'Answer')], outputs: [port('call', 'Query'), port('after'), port('done')],
    handlers: [handler('start', callerEmit, 1), handler('accept', ['done'], 1)],
  };
  return model({
    types: [caller, server], instances: [instance('client', 'Caller'), instance('server', 'Server', serverQueue)],
    connectorTypes: [{ id: 'Remote', kind: 'call-return', roles: callRoles,
      settings: { delayMs: 0, replyDelayMs: 0, timeoutMs: 50, blocking: true, ...settings } }],
    connectorInstances: [{ id: 'rpc', type: 'Remote', attachments: [bind('invoke', 'client.call'), bind('return', 'client.accept'),
      bind('service', 'server.query'), bind('result', 'server.answer')] }],
    workloads: [workload('w', 'client.start', 'client.after')],
    ...extra,
  });
}
const server = (durationMs, emit = ['answer']) => ({ id: 'Server', inputs: [port('query', 'Query')], outputs: [port('answer', 'Answer')],
  handlers: [handler('query', emit, durationMs)] });

test('D1: a matched reply resumes its blocked caller even when the caller has no waiting place and its lane was taken', async () => {
  // The client (waiting capacity 0) blocks in a call while a neighbour takes the host's only lane for 40 ms.
  const caller = {
    id: 'Caller', inputs: [port('start', 'Go'), port('accept', 'Answer')], outputs: [port('call', 'Query'), port('done', 'Done')],
    handlers: [handler('start', ['call'], 1), handler('accept', ['done'], 1)],
  };
  const neighbour = { id: 'Neighbour', inputs: [port('go', 'Go')], outputs: [port('out', 'Done')], handlers: [handler('go', ['out'], 40)] };
  const result = await run(model({
    types: [caller, server(5), neighbour], hosts: [host('device', 1)],
    instances: [instance('client', 'Caller', 0), instance('server', 'Server'), instance('neighbour', 'Neighbour')],
    connectorTypes: [{ id: 'Remote', kind: 'call-return', roles: callRoles, settings: { delayMs: 0, replyDelayMs: 0, timeoutMs: 50, blocking: true } }],
    connectorInstances: [{ id: 'rpc', type: 'Remote', attachments: [bind('invoke', 'client.call'), bind('return', 'client.accept'),
      bind('service', 'server.query'), bind('result', 'server.answer')] }],
    workloads: [
      workload('w', 'client.start', 'client.done', { deadlineMs: 60 }),
      workload('n', 'neighbour.go', 'neighbour.out', { startMs: 3, deadlineMs: 60 }),
    ],
  }));
  const reply = workloadSummary(result, 'w');
  assert.deepEqual({ arrivals: reply.arrivals, observed: reply.observed, rejected: reply.rejected }, { arrivals: 1, observed: 1, rejected: 0 });
});

test('D1: a returned reply runs before arrivals already queued at its caller', async () => {
  // The client is blocked in a 5 ms call from 1 ms; a second start arrives at 2 ms and queues behind the blocked job.
  const result = await run(callReturnModel({
    server: server(5), callerEmit: ['call'],
    extra: { workloads: [workload('w', 'client.start', 'client.done', { schedule: 'periodic', intervalMs: 2, untilMs: 3 })] },
  }));
  const starts = result.trace.filter(entry => entry.event === 'Service starts' && entry.subject.startsWith('client.')).map(entry => entry.subject);
  assert.deepEqual(starts, ['client.start', 'client.accept', 'client.start', 'client.accept']);
});

test('D2: a competing-queue item refused by its chosen consumer goes to the next ready consumer', async () => {
  // Consumer a is idle when chosen but becomes full (occupied, no waiting place) while the item crosses the network.
  const latencyMs = 4;
  const retryMs = 1;
  const result = await run(model({
    types: [component('Source'), occupiable('Worker', 0, 30)],
    hosts: [host('producer'), host('left', 1), host('right', 1)],
    networkLinks: [network('toLeft', 'producer', 'left', latencyMs), network('toRight', 'producer', 'right', latencyMs)],
    instances: [instance('source', 'Source', 8, 'producer'), instance('a', 'Worker', 0, 'left'), instance('b', 'Worker', 0, 'right')],
    connectorTypes: [{ id: 'Ready', kind: 'competing-queue', roles: roles(), settings: { retryMs } }],
    connectorInstances: [{ id: 'jobs', type: 'Ready', attachments: [bind('send', 'source.send'), bind('receive', 'a.take'), bind('receive', 'b.take')] }],
    workloads: [workload('w', 'source.take', 'b.send'), workload('hold', 'a.occupy', 'a.send', { startMs: latencyMs / 2 })],
  }));
  const deliveries = result.trace.filter(entry => entry.event === 'Connector delivery').map(entry => entry.subject);
  assert.deepEqual(deliveries, ['b.take'], 'the item is bound only to the consumer that admits it');
  const [[, receivedAt]] = outputTimes(result, 'b.send');
  assert.ok(receivedAt <= 2 * latencyMs + retryMs + 0.01, `b receives the item at ${receivedAt} ms, within retry plus transfer of the refusal`);
});

test('D3: a direct blocking call whose callee rejects the request stops the caller', async () => {
  const caller = { id: 'Caller', inputs: [port('take')], outputs: [port('send'), port('after')], handlers: [handler('take', ['send', 'after'], 1)] };
  const result = await run(model({
    types: [caller, occupiable('Callee', 5, 30)],
    instances: [instance('caller', 'Caller'), instance('callee', 'Callee', 0)],
    connections: [link('rpc', 'caller.send', 'callee.take', 'call', 2)],
    workloads: [workload('hold', 'callee.occupy', 'callee.send'), workload('w', 'caller.take', 'caller.after')],
  }));
  assert.deepEqual(outputTimes(result, 'caller.after'), [], 'the caller emits nothing after the failed call');
  assert.equal(workloadSummary(result, 'w').observed, 0);
  const failed = result.trace.find(entry => entry.event === 'Call failed');
  assert.deepEqual({ subject: failed.subject, status: failed.status, request: failed.request },
    { subject: 'caller.take', status: 'failed', request: 'w:1' });
});

test('D3: a blocking call–return that times out stops the caller', async () => {
  const result = await run(callReturnModel({ server: server(80), settings: { timeoutMs: 20 } }));
  assert.deepEqual(outputTimes(result, 'client.after'), []);
  const failed = result.trace.find(entry => entry.event === 'Call failed');
  assert.deepEqual({ subject: failed.subject, status: failed.status, timeMs: failed.timeMs }, { subject: 'client.start', status: 'failed', timeMs: 21 });
});

test('D3: a nonblocking call–return that fails delivers no continuation', async () => {
  const result = await run(callReturnModel({ server: server(5), serverQueue: 0, settings: { blocking: false },
    extra: { workloads: [workload('hold', 'server.query', 'server.answer'), workload('w', 'client.start', 'client.done', { startMs: 1 })] } }));
  assert.deepEqual(result.trace.filter(entry => entry.event === 'Service starts' && entry.subject === 'client.accept'), []);
  assert.deepEqual(outputTimes(result, 'client.after').map(([request]) => request), ['w:1'], 'the nonblocking caller itself continued');
});

for (const mode of ['queue', 'dispatch']) {
  test(`D4: a ${mode} link's delay is transfer latency and never holds its sender`, async () => {
    const delayMs = 10;
    const receivers = mode === 'queue' ? [link('wire', 'source.send', 'sink.take', mode, delayMs)]
      : [link('left', 'source.send', 'sink.take', mode, delayMs), link('right', 'source.send', 'other.take', mode, delayMs)];
    const result = await run(model({
      types: [component('Stage')],
      instances: [instance('source', 'Stage', 0), instance('sink', 'Stage', 8), instance('other', 'Stage', 8)],
      connections: receivers,
      workloads: [workload('w', 'source.take', 'sink.send', { schedule: 'periodic', intervalMs: 1, untilMs: 4 })],
    }));
    assert.equal(result.simulated.instances.find(entry => entry.id === 'source').rejected, 0, 'no arrival finds the sender held');
    const delivered = [...outputTimes(result, 'sink.send'), ...outputTimes(result, 'other.send')].map(([, time]) => time).sort((a, b) => a - b);
    assert.deepEqual(delivered, [0, 1, 2, 3].map(sent => sent + delayMs));
  });
}

test('D4: a buffered connector releases its writer on acceptance and overlaps transfers in FIFO order', async () => {
  const delayMs = 4;
  const result = await run(model({
    types: [component('Stage')], instances: [instance('source', 'Stage', 0), instance('sink', 'Stage', 8)],
    connectorTypes: [{ id: 'Mailbox', kind: 'message-queue', roles: roles(), settings: { delayMs, capacity: 8 } }],
    connectorInstances: [{ id: 'box', type: 'Mailbox', attachments: [bind('send', 'source.send'), bind('receive', 'sink.take')] }],
    workloads: [workload('w', 'source.take', 'sink.send', { schedule: 'periodic', intervalMs: 1, untilMs: 4 })],
  }));
  assert.deepEqual(outputTimes(result, 'sink.send'), [['w:1', 4], ['w:2', 5], ['w:3', 6], ['w:4', 7]]);
});

/** Items a buffered connector holds after each trace entry: accepted and not yet delivered or dropped. */
function heldOverTime(trace, connector) {
  const held = new Set();
  let most = 0;
  for (const entry of trace) {
    if (entry.subject === connector && entry.event === 'Connector buffered') held.add(entry.invocation);
    if (entry.event === 'Connector delivery') held.delete(entry.invocation);
    most = Math.max(most, held.size);
  }
  return most;
}

test('D5: a pipe of capacity 2 never holds a third item, counting the one in transfer', async () => {
  const result = await run(model({
    types: [component('Source'), component('Sink', 10)], instances: [instance('source', 'Source', 50), instance('sink', 'Sink', 0)],
    connectorTypes: [{ id: 'Pipe', kind: 'pipe', roles: roles(), settings: { delayMs: 3, capacity: 2 } }],
    connectorInstances: [{ id: 'pipe', type: 'Pipe', attachments: [bind('send', 'source.send'), bind('receive', 'sink.take')] }],
    workloads: [workload('w', 'source.take', 'sink.send', { schedule: 'periodic', intervalMs: 1, untilMs: 6 })],
    experiment: { horizonMs: 200, replications: 1, seed: 3 },
  }));
  assert.equal(heldOverTime(result.trace, 'pipe'), 2);
  assert.deepEqual(outputTimes(result, 'sink.send').map(([request]) => request), ['w:1', 'w:2', 'w:3', 'w:4', 'w:5', 'w:6'], 'blocking loses no write');
});

test('D5: a buffered connector must hold at least one item', async () => {
  const { validateArchitecture } = await engine;
  const issues = validateArchitecture(model({
    types: [component('Stage')], instances: [instance('source', 'Stage'), instance('sink', 'Stage')],
    connectorTypes: [{ id: 'Mailbox', kind: 'message-queue', roles: roles(), settings: { capacity: 0 } }],
    connectorInstances: [{ id: 'box', type: 'Mailbox', attachments: [bind('send', 'source.send'), bind('receive', 'sink.take')] }],
  }));
  assert.deepEqual(issues.map(issue => [issue.path, issue.message]),
    [['connectorTypes[0].settings.capacity', 'A buffered connector holds at least one item.']]);
});

test('D6: a pipe cannot be set to drop writes', async () => {
  const { validateArchitecture } = await engine;
  const issues = validateArchitecture(model({
    types: [component('Stage')], instances: [instance('source', 'Stage'), instance('sink', 'Stage')],
    connectorTypes: [{ id: 'Pipe', kind: 'pipe', roles: roles(), settings: { overflow: 'drop' } }],
    connectorInstances: [{ id: 'pipe', type: 'Pipe', attachments: [bind('send', 'source.send'), bind('receive', 'sink.take')] }],
  }));
  assert.deepEqual(issues.map(issue => [issue.path, issue.message]),
    [['connectorTypes[0].settings.overflow', 'A pipe blocks its writer when full. Use a message queue to drop.']]);
});

function joinModel({ rightQueue = 50, sinkQueue = 50, workloads, settings = {} } = {}) {
  const split = { id: 'Split', inputs: [port('take')], outputs: [port('left'), port('right')], handlers: [handler('take', ['left', 'right'])] };
  return model({
    types: [split, component('Left', 2), occupiable('Right', 5, 30), occupiable('Sink', 1, 30)],
    instances: [instance('split', 'Split'), instance('l', 'Left'), instance('r', 'Right', rightQueue), instance('sink', 'Sink', sinkQueue)],
    connections: [link('toL', 'split.left', 'l.take'), link('toR', 'split.right', 'r.take')],
    connectorTypes: [{ id: 'Join', kind: 'correlated-join', roles: roles(), settings }],
    connectorInstances: [{ id: 'join', type: 'Join', attachments: [bind('send', 'l.send'), bind('send', 'r.send'), bind('receive', 'sink.take')] }],
    workloads: workloads ?? [workload('w', 'split.take', 'sink.send')],
    experiment: { horizonMs: 2000, replications: 1, seed: 1 },
  });
}

test('D7: a join whose branch is lost times out after its timeout, names the missing branch and counts a drop', async () => {
  const result = await run(joinModel({ rightQueue: 0, workloads: [workload('hold', 'r.occupy', 'r.send'), workload('w', 'split.take', 'sink.send')] }));
  const timedOut = result.trace.find(entry => entry.event === 'Join timed out');
  assert.deepEqual({ subject: timedOut.subject, request: timedOut.request, timeMs: timedOut.timeMs, detail: timedOut.detail },
    { subject: 'join', request: 'w:1', timeMs: 2 + 1000, detail: 'Missing branches: r.send' });
  assert.deepEqual(result.simulated.connectors.find(entry => entry.id === 'join'), { id: 'join', delivered: 0, dropped: 1 });
});

test('D7: a released join that its receiver cannot admit is counted as dropped', async () => {
  const result = await run(joinModel({ sinkQueue: 0, workloads: [workload('w', 'split.take', 'sink.send'), workload('hold', 'sink.occupy', 'sink.send', { startMs: 1 })] }));
  assert.deepEqual(result.simulated.connectors.find(entry => entry.id === 'join'), { id: 'join', delivered: 0, dropped: 1 });
});

test('D8: a direct blocking call settles back over the same delay as its request', async () => {
  const delayMs = 5;
  const caller = { id: 'Caller', inputs: [port('take')], outputs: [port('send'), port('after')], handlers: [handler('take', ['send', 'after'])] };
  const result = await run(model({
    types: [caller, component('Callee')], instances: [instance('caller', 'Caller'), instance('callee', 'Callee')],
    connections: [link('rpc', 'caller.send', 'callee.take', 'call', delayMs)],
    workloads: [workload('w', 'caller.take', 'caller.after')],
  }));
  assert.deepEqual(outputTimes(result, 'caller.after'), [['w:1', 2 * delayMs]]);
});

test('the connector contract table names every kind with its sources', async () => {
  const { namedConnectorProtocols } = await engine;
  const { connectorContracts } = await import('../../js/architecture-studio/connector-contracts.mjs');
  const fields = ['synchronization', 'buffer', 'recipients', 'order', 'loss', 'failure', 'meaning', 'sources'];
  assert.deepEqual(Object.keys(connectorContracts).sort(), [...Object.keys(namedConnectorProtocols), 'queue', 'call', 'dispatch'].sort());
  for (const [kind, contract] of Object.entries(connectorContracts)) {
    assert.deepEqual(Object.keys(contract).sort(), [...fields, 'label'].sort(), `${kind} states every part of its contract`);
    assert.ok(contract.sources.length > 0, `${kind} cites a source`);
  }
});

// ---- Seeded invariants over random models (no new dependency: a plain mulberry32 generator). ----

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
const MODELS_PER_FAMILY = 200;
const maybeFailing = random => random.pick([null, null, { mttfMs: 40, mttrMs: 15 }, { mttfMs: 120, mttrMs: 15 }]);

function bufferedModel(seed) {
  const random = seeded(seed);
  const kind = random.pick(['pipe', 'message-queue', 'competing-queue']);
  const overflow = kind === 'pipe' ? undefined : random.pick(['block', 'drop']);
  const capacity = random.pick([1, 2, 4]);
  const producers = kind === 'pipe' ? 1 : random.pick([1, 2]);
  const consumers = kind === 'competing-queue' ? random.pick([1, 2, 3]) : 1;
  const settings = { delayMs: random.pick([0, 1, 3]), capacity, ...(overflow && { overflow, retryMs: random.pick([0.5, 1, 2]) }) };
  const consumerHost = random.next() < 0.5 ? 'device' : 'remote';
  return {
    kind, capacity, overflow, failing: false,
    document: model({
      types: [component('Source', random.pick([0, 1])), component('Consumer', random.pick([0, 2, 5]))],
      hosts: [host('device', random.pick([1, 8])), host('remote', random.pick([1, 2]), maybeFailing(random) ?? {})],
      networkLinks: [network('net', 'device', 'remote', random.pick([0, 1]))],
      instances: [
        ...Array.from({ length: producers }, (_, index) => instance(`p${index}`, 'Source', 40)),
        ...Array.from({ length: consumers }, (_, index) => instance(`c${index}`, 'Consumer', random.pick([0, 1, 3]), consumerHost)),
      ],
      connectorTypes: [{ id: 'Buffer', kind, roles: roles(), settings }],
      connectorInstances: [{ id: 'k', type: 'Buffer', attachments: [
        ...Array.from({ length: producers }, (_, index) => bind('send', `p${index}.send`)),
        ...Array.from({ length: consumers }, (_, index) => bind('receive', `c${index}.take`)),
      ] }],
      workloads: Array.from({ length: producers }, (_, index) => workload(`w${index}`, `p${index}.take`, 'c0.send',
        { schedule: random.pick(['periodic', 'poisson']), intervalMs: random.pick([2, 4]), untilMs: 10, startMs: index * 0.3 })),
      experiment: { horizonMs: 300, replications: 1, seed },
    }),
  };
}

test('buffered connectors conserve items, keep FIFO order, respect capacity and never lose a pipe write', async () => {
  for (let seed = 1; seed <= MODELS_PER_FAMILY; seed += 1) {
    const { kind, capacity, overflow, document } = bufferedModel(seed);
    const result = await run(document);
    const offered = result.trace.filter(entry => entry.event === 'Output' && /^p\d+\.send$/.test(entry.subject)).length;
    const inConnector = event => result.trace.filter(entry => entry.subject === 'k' && entry.event === event).map(entry => entry.invocation);
    const accepted = inConnector('Connector buffered');
    const dropped = inConnector('Connector rejected').length;
    const stillBlocked = inConnector('Connector blocked').filter(item => !accepted.includes(item)).length;
    const delivered = result.trace.filter(entry => entry.event === 'Connector delivery').map(entry => entry.invocation);
    const label = `seed ${seed} (${kind}, capacity ${capacity}${overflow ? `, ${overflow}` : ''})`;
    assert.equal(offered, accepted.length + dropped + stillBlocked, `${label}: every offer is accepted, dropped or still blocked`);
    const inFlight = accepted.length - delivered.length;
    assert.ok(inFlight >= 0 && inFlight <= capacity, `${label}: offered = delivered + dropped + in flight (${inFlight} in flight)`);
    const measured = result.simulated.connectors[0];
    assert.deepEqual([measured.delivered, measured.dropped], [delivered.length, dropped], `${label}: measured deliveries and drops`);
    assert.equal(new Set(delivered).size, delivered.length, `${label}: each item reaches exactly one consumer`);
    if (kind !== 'competing-queue') assert.deepEqual(delivered, accepted.slice(0, delivered.length), `${label}: FIFO order`);
    assert.ok(heldOverTime(result.trace, 'k') <= capacity, `${label}: holds at most its capacity`);
    if (kind === 'pipe') assert.equal(dropped, 0, `${label}: a pipe never loses a write`);
  }
});

test('broadcast and publish–subscribe deliver to exactly their audience', async () => {
  const topics = ['blue', 'red', undefined];
  for (let seed = 1; seed <= MODELS_PER_FAMILY; seed += 1) {
    const random = seeded(seed);
    const kind = random.pick(['broadcast', 'publish-subscribe']);
    const subscribers = Array.from({ length: random.pick([1, 2, 3]) }, (_, index) => ({
      id: `s${index}`, match: kind === 'publish-subscribe' ? random.pick(topics) : undefined,
    }));
    const result = await run(model({
      types: [component('Source'), component('Subscriber', random.pick([0, 1]))],
      instances: [instance('p0', 'Source', 60), instance('p1', 'Source', 60), ...subscribers.map(entry => instance(entry.id, 'Subscriber', 200))],
      connectorTypes: [{ id: 'Fan', kind, roles: roles(), settings: { delayMs: random.pick([0, 2]) } }],
      connectorInstances: [{ id: 'k', type: 'Fan', attachments: [bind('send', 'p0.send'), bind('send', 'p1.send'),
        ...subscribers.map(entry => bind('receive', `${entry.id}.take`, entry.match))] }],
      workloads: topics.map((topic, index) => workload(`w${index}`, `p${index % 2}.take`, 's0.send',
        { schedule: 'poisson', intervalMs: 8, untilMs: 10, ...(topic && { requestClass: topic }) })),
      experiment: { horizonMs: 100, replications: 1, seed },
    }));
    for (const publication of result.trace.filter(entry => entry.event === 'Output' && /^p\d\.send$/.test(entry.subject))) {
      const topic = topics[Number(publication.request.split(':')[0].slice(1))];
      const audience = subscribers.filter(entry => entry.match === undefined || entry.match === topic).map(entry => `${entry.id}.take`).sort();
      const reached = result.trace.filter(entry => entry.event === 'Connector delivery' && entry.parentInvocation === publication.invocation)
        .map(entry => entry.subject).sort();
      assert.deepEqual(reached, audience, `seed ${seed} (${kind}): ${publication.request} reaches its audience`);
    }
  }
});

function callModel(seed) {
  const random = seeded(seed);
  const named = random.next() < 0.6;
  const caller = { id: 'Caller', inputs: [port('start'), port('accept', 'Answer')], outputs: [port('call', 'Query'), port('after'), port('done')],
    handlers: [handler('start', random.pick([['call', 'after'], ['call', 'call', 'after']]), random.pick([0, 1])), handler('accept', ['done'], 1)] };
  const replies = random.pick([true, true, false]);
  const callee = { id: 'Server', inputs: [port('query', 'Query')], outputs: [port('answer', 'Answer')], handlers: [{ input: 'query', outcomes: replies
    ? [{ probability: 1, durationMs: random.pick([1, 4, 12]), emit: ['answer'] }]
    : [{ probability: 0.7, durationMs: 3, emit: ['answer'] }, { probability: 0.3, durationMs: 3, emit: [] }] }] };
  const document = model({
    types: [caller, callee], hosts: [host('a', random.pick([1, 4])), host('b', 2, maybeFailing(random) ?? {})],
    networkLinks: [network('net', 'a', 'b', 0.5)],
    instances: [instance('c0', 'Caller', random.pick([0, 1, 4]), 'a'), instance('c1', 'Caller', 30, 'a'), instance('srv', 'Server', random.pick([0, 2, 30]), 'b')],
    workloads: [0, 1].map(index => workload(`w${index}`, `c${index}.start`, `c${index}.done`, { schedule: 'poisson', intervalMs: random.pick([5, 8]), untilMs: 10 })),
    experiment: { horizonMs: 300, replications: 1, seed },
  });
  if (named) {
    document.connectorTypes = [{ id: 'Remote', kind: 'call-return', roles: callRoles, settings: {
      delayMs: random.pick([0, 1]), replyDelayMs: random.pick([0, 1]), timeoutMs: random.pick([6, 15, 60]), blocking: true } }];
    document.connectorInstances = [{ id: 'rpc', type: 'Remote', attachments: [0, 1].flatMap(index => [bind('invoke', `c${index}.call`), bind('return', `c${index}.accept`)])
      .concat([bind('service', 'srv.query'), bind('result', 'srv.answer')]) }];
  } else {
    document.connections = [link('k0', 'c0.call', 'srv.query', 'call', 1), link('k1', 'c1.call', 'srv.query', 'call', 1)];
  }
  return { named, document };
}

test('blocking calls settle exactly once and their callers start nothing while blocked', async () => {
  for (let seed = 1; seed <= MODELS_PER_FAMILY; seed += 1) {
    const { named, document } = callModel(seed);
    const { trace } = await run(document, { prefixClosed: true });
    const parents = new Map(trace.filter(entry => entry.invocation).map(entry => [entry.invocation, entry.parentInvocation]));
    const requestOf = invocation => {
      let current = invocation;
      while (current && !calls.has(current)) current = parents.get(current);
      return current;
    };
    const calls = new Map();
    for (const [position, entry] of trace.entries()) {
      if (entry.event === (named ? 'Connector request' : 'Offer')) {
        calls.set(entry.invocation, { position, caller: parents.get(entry.invocation), settlements: [] });
        continue;
      }
      const settles = named ? ['Connector return', 'Connector reply lost', 'Connector timeout', 'Connector call failed'].includes(entry.event)
        : entry.subject === 'srv.query' && ['Completed', 'Rejected', 'Aborted', 'Call failed'].includes(entry.event);
      const request = settles && requestOf(entry.invocation);
      if (request) calls.get(request).settlements.push({ position, event: entry.event });
    }
    for (const [request, call] of calls) {
      assert.ok(call.settlements.length <= 1, `seed ${seed}: ${request} settled ${call.settlements.map(item => item.event).join(' and ')}`);
      const end = call.settlements[0]?.position ?? trace.length;
      const callerJob = trace.find(entry => entry.invocation === call.caller && entry.event === 'Service starts');
      const callerInstance = callerJob.subject.split('.')[0];
      const startedWhileBlocked = trace.slice(call.position + 1, end)
        .filter(entry => entry.event === 'Service starts' && entry.subject.split('.')[0] === callerInstance);
      assert.deepEqual(startedWhileBlocked.map(entry => entry.request), [], `seed ${seed}: ${callerInstance} starts nothing while blocked in ${request}`);
    }
  }
});

test('a correlated join releases each original request at most once and only when complete', async () => {
  for (let seed = 1; seed <= MODELS_PER_FAMILY; seed += 1) {
    const random = seeded(seed);
    const branches = random.pick([2, 3]);
    const branchIds = Array.from({ length: branches }, (_, index) => index);
    const split = { id: 'Split', inputs: [port('take')], outputs: branchIds.map(index => port(`o${index}`)),
      handlers: [handler('take', branchIds.map(index => `o${index}`).concat(random.next() < 0.3 ? ['o0'] : []))] };
    const { trace } = await run(model({
      types: [split, ...branchIds.map(index => component(`B${index}`, random.pick([0, 2, 6]))), component('Sink', 1)],
      hosts: [host('device', 8), host('joining', 2, maybeFailing(random) ?? {})],
      networkLinks: [network('net', 'device', 'joining', 0)],
      instances: [instance('split', 'Split', 60), ...branchIds.map(index => instance(`b${index}`, `B${index}`, random.pick([0, 2, 60]))),
        instance('sink', 'Sink', 60, 'joining')],
      connections: branchIds.map(index => link(`l${index}`, `split.o${index}`, `b${index}.take`)),
      connectorTypes: [{ id: 'Join', kind: 'correlated-join', roles: roles(), settings: { delayMs: random.pick([0, 1]), timeoutMs: random.pick([5, 1000]) } }],
      connectorInstances: [{ id: 'j', type: 'Join', attachments: [...branchIds.map(index => bind('send', `b${index}.send`)), bind('receive', 'sink.take')] }],
      workloads: [workload('w', 'split.take', 'sink.send', { schedule: 'poisson', intervalMs: 4, untilMs: 14 })],
      experiment: { horizonMs: 300, replications: 1, seed },
    }), { prefixClosed: true });
    let epoch = 0;
    const rounds = new Map();
    for (const entry of trace) {
      if (entry.event === 'Host failed' && entry.subject === 'joining') epoch += 1;
      if (entry.subject !== 'j') continue;
      const key = `${entry.request}@${epoch}`;
      const round = rounds.get(key) ?? { waiting: new Set(), released: 0, timedOut: 0 };
      rounds.set(key, round);
      if (entry.event === 'Join waiting') round.waiting.add(entry.detail);
      if (entry.event === 'Join timed out') round.timedOut += 1;
      if (entry.event === 'Join released') {
        round.released += 1;
        assert.equal(round.waiting.size, branches - 1, `seed ${seed}: ${key} released with every branch`);
      }
    }
    for (const [key, round] of rounds) {
      assert.ok(round.released + round.timedOut <= 1, `seed ${seed}: ${key} ends once (released ${round.released}, timed out ${round.timedOut})`);
    }
  }
});

test('the documentation prints the connector contract table unchanged', async () => {
  const { readFile } = require('node:fs/promises');
  const { connectorSemanticsTable } = await import('../../js/architecture-studio/connector-contracts.mjs');
  const documentation = await readFile(require.resolve('../../docs/architecture-studio.md'), 'utf8');
  assert.ok(documentation.includes(connectorSemanticsTable()), 'docs/architecture-studio.md contains the table from connector-contracts.mjs');
});
