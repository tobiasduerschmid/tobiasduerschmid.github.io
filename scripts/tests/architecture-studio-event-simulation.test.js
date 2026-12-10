// How a message's event type travels through a run: arrival mixes, emissions, timers, moves, joins, rule choice,
// network sizes, completion and milestone filters, the per-type results, and the parity of designs without a hierarchy.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');
const catalog = import('../../js/architecture-studio/examples.mjs');

const port = (id, event) => ({ id, event });
const outcome = (emit, rest = {}) => ({ probability: 1, durationMs: 1, emit, ...rest });
const rule = (input, outcomes, guards = {}) => ({ input, ...guards, outcomes });
const device = (id = 'device') => ({ id, slots: 8, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
const instance = (id, type, host = 'device') => ({ id, type, host, queue: 64 });
const link = (id, from, to, mode = 'queue') => ({ id, from, to, mode, delayMs: 0 });
const workload = (id, target, completion, rest = {}) => ({
  id, target, completion, schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 1000, ...rest,
});
const only = event => [{ event, share: 1 }];
const declare = (id, ...parents) => ({ id, parents });

/** Replies are Stored or Failed, TimedOut is a Failed, and uploads are small or large. */
const hierarchy = () => [
  declare('Reply'), declare('Upload'), declare('Stored', 'Reply'), declare('Failed', 'Reply'), declare('TimedOut', 'Failed'),
  declare('SmallUpload', 'Upload'), declare('LargeUpload', 'Upload'),
];

function document({ eventTypes = hierarchy(), types, instances, connections = [], workloads, horizonMs = 1000, seed = 7, ...rest }) {
  return {
    version: 1, title: 'Event types in a run', eventTypes, types, instances, hosts: [device()], connections, workloads,
    experiment: { horizonMs, replications: 1, seed }, ...rest,
  };
}

/** A gateway hands an upload to a store; the store times out on a large upload and stores the rest; the gateway reports the reply. */
function uploads({ workloads, gatewayRules, gatewayInputs = [] } = {}) {
  const gateway = {
    id: 'Gateway', inputs: [port('upload', 'Upload'), port('result', 'Reply'), ...gatewayInputs],
    outputs: [port('save', 'Upload'), port('done', 'Reply'), port('trace', 'Frame')],
    handlers: [rule('upload', [outcome(['save', 'trace'])]), ...gatewayRules ?? [rule('result', [outcome(['done'])])]],
  };
  const store = {
    id: 'Store', inputs: [port('save', 'Upload')], outputs: [port('reply', 'Reply')],
    handlers: [
      rule('save', [outcome(['reply'], { emitAs: { reply: 'Stored' } })]),
      rule('save', [outcome(['reply'], { emitAs: { reply: 'TimedOut' } })], { event: 'LargeUpload' }),
    ],
  };
  return document({
    types: [gateway, store], instances: [instance('gateway', 'Gateway'), instance('store', 'Store')],
    connections: [link('request', 'gateway.save', 'store.save'), link('response', 'store.reply', 'gateway.result')],
    workloads: workloads ?? [workload('upload', 'gateway.upload', 'gateway.done', { mix: only('LargeUpload') })],
  });
}

/** One component passes each arriving upload straight on. */
function passThrough(workloadFields) {
  return document({
    types: [{ id: 'Relay', inputs: [port('upload', 'Upload')], outputs: [port('done', 'Upload')],
      handlers: [rule('upload', [outcome(['done'])])] }],
    instances: [instance('relay', 'Relay')],
    workloads: [workload('upload', 'relay.upload', 'relay.done', workloadFields)],
    horizonMs: 2000,
  });
}

const messagesOf = result => result.executionSequences.samples[0].messages
  .map(({ from, to, event, sentAs }) => [from, to, event, sentAs ?? null]);
const workloadOf = (result, id) => result.simulated.workloads.find(entry => entry.id === id);
/** The first output each request reached among the outputs whose address starts with `prefix`, by workload id. */
const reachedOutputs = (result, prefix, ignored = []) => Object.fromEntries(result.trace
  .filter(entry => entry.event === 'Output' && entry.subject.startsWith(prefix) && !ignored.includes(entry.subject))
  .map(entry => [entry.request.split(':')[0], entry.subject]).reverse());

test('arrival mix: about 20 % of 2,000 arrivals are LargeUpload under seed 7, and the same seed repeats the sequence', async () => {
  const { analyzeArchitecture } = await engine;
  const model = passThrough({ schedule: 'periodic', intervalMs: 1,
    mix: [{ event: 'SmallUpload', share: 0.8 }, { event: 'LargeUpload', share: 0.2 }] });
  const result = analyzeArchitecture(model);
  const rows = workloadOf(result, 'upload').byEvent;
  assert.deepEqual(rows.map(row => row.event), ['SmallUpload', 'LargeUpload']);
  const [small, large] = rows.map(row => row.arrivals);
  assert.equal(small + large, 2000);
  // Four standard deviations of a binomial(2000, 0.2) around its mean of 400.
  assert.ok(large >= 328 && large <= 472, `${large} LargeUpload arrivals`);
  assert.deepEqual(workloadOf(analyzeArchitecture(model), 'upload').byEvent, rows, 'the same seed draws the same types');
});

test('arrival mix: drawing the types moves no other draw', async () => {
  const { analyzeArchitecture } = await engine;
  const arrivalTimes = result => result.trace.filter(entry => entry.event === 'Arrival').map(entry => entry.timeMs);
  const plain = analyzeArchitecture(passThrough({ schedule: 'poisson', intervalMs: 5 }));
  const mixed = analyzeArchitecture(passThrough({ schedule: 'poisson', intervalMs: 5,
    mix: [{ event: 'SmallUpload', share: 0.5 }, { event: 'LargeUpload', share: 0.5 }] }));
  assert.ok(arrivalTimes(plain).length > 10);
  assert.deepEqual(arrivalTimes(mixed), arrivalTimes(plain));
});

test('arrival mix: a one-entry mix draws nothing and leaves stochastic false', async () => {
  const { analyzeArchitecture } = await engine;
  const result = analyzeArchitecture(passThrough({ mix: only('LargeUpload') }));
  assert.equal(result.stochastic, false);
  assert.equal(result.simulated.sampling, 'deterministic');
  assert.deepEqual(messagesOf(result)[0], [null, 'relay.upload', 'Upload', 'LargeUpload']);
  assert.equal(workloadOf(result, 'upload').byEvent, undefined, 'a single type needs no table by type');
});

test('emission: emitAs sets the sent type; a matching handled type passes through; otherwise the port\'s type', async () => {
  const { analyzeArchitecture } = await engine;
  const messages = messagesOf(analyzeArchitecture(uploads()));
  assert.deepEqual(messages.sort(), [
    ['gateway.done', null, 'Reply', 'TimedOut'],
    ['gateway.save', 'store.save', 'Upload', 'LargeUpload'],
    ['gateway.trace', null, 'Frame', null],
    ['store.reply', 'gateway.result', 'Reply', 'TimedOut'],
    [null, 'gateway.upload', 'Upload', 'LargeUpload'],
  ].sort());
});

test('timer: the handled type passes to a timer input that accepts it', async () => {
  const { analyzeArchitecture } = await engine;
  const model = document({
    types: [{ id: 'Waiter', inputs: [port('upload', 'Upload'), port('retry', 'Upload'), port('tick', 'Tick')],
      outputs: [port('done', 'Upload'), port('other', 'Upload')],
      handlers: [
        rule('upload', [outcome([], { timers: [{ input: 'retry', delayMs: 1 }, { input: 'tick', delayMs: 1 }] })]),
        rule('retry', [outcome(['done'])]),
        rule('tick', [outcome(['other'])]),
      ] }],
    instances: [instance('waiter', 'Waiter')],
    workloads: [workload('upload', 'waiter.upload', 'waiter.done', { mix: only('LargeUpload') })],
  });
  const outputs = messagesOf(analyzeArchitecture(model)).filter(([, to]) => to === null);
  assert.deepEqual(outputs.sort(), [['waiter.done', null, 'Upload', 'LargeUpload'], ['waiter.other', null, 'Upload', null]]);
});

/** A sender hands each upload to receivers whose rules tell a LargeUpload from any other upload. */
function moveFixture({ connections = [], connectorTypes, connectorInstances, receivers = ['receiver'], sendMode }) {
  const sender = { id: 'Sender', inputs: [port('upload', 'Upload')], outputs: [port('send', 'Upload')],
    handlers: [rule('upload', [outcome(['send'])])] };
  const receiver = { id: 'Receiver', inputs: [port('take', 'Upload')], outputs: [port('large', 'Upload'), port('other', 'Upload')],
    handlers: [rule('take', [outcome(['other'])]), rule('take', [outcome(['large'])], { event: 'LargeUpload' })] };
  return document({
    types: [sender, receiver], instances: [instance('sender', 'Sender'), ...receivers.map(id => instance(id, 'Receiver'))],
    connections: sendMode ? receivers.map(id => link(`to-${id}`, 'sender.send', `${id}.take`, sendMode)) : connections,
    ...(connectorTypes && { connectorTypes, connectorInstances }),
    workloads: [workload('upload', 'sender.upload', `${receivers[0]}.large`, { mix: only('LargeUpload') })],
  });
}

const uploadRoles = [{ id: 'in', direction: 'input', event: 'Upload' }, { id: 'out', direction: 'output', event: 'Upload' }];
const viaConnector = (kind, receivers = ['receiver']) => moveFixture({
  receivers,
  connectorTypes: [{ id: 'Channel', kind, roles: uploadRoles }],
  connectorInstances: [{ id: 'channel', type: 'Channel', attachments: [
    { role: 'in', endpoint: 'sender.send' }, ...receivers.map(id => ({ role: 'out', endpoint: `${id}.take` })),
  ] }],
});

test('moves keep the type: queue, dispatch, publish–subscribe, broadcast, pipe and a call–return reply set by the callee\'s outcome', async () => {
  const { analyzeArchitecture } = await engine;
  const fixtures = {
    queue: moveFixture({ sendMode: 'queue' }),
    dispatch: moveFixture({ sendMode: 'dispatch', receivers: ['receiver', 'spare'] }),
    'publish-subscribe': viaConnector('publish-subscribe'),
    broadcast: viaConnector('broadcast', ['receiver', 'spare']),
    pipe: viaConnector('pipe'),
    'message-queue': viaConnector('message-queue'),
    'competing-queue': viaConnector('competing-queue', ['receiver', 'spare']),
  };
  for (const [move, model] of Object.entries(fixtures)) {
    assert.equal(workloadOf(analyzeArchitecture(model), 'upload').observed, 1, `${move} delivers a LargeUpload`);
  }

  const caller = { id: 'Caller', inputs: [port('upload', 'Upload'), port('answer', 'Reply')],
    outputs: [port('ask', 'Upload'), port('timedOut', 'Reply'), port('other', 'Reply')],
    handlers: [rule('upload', [outcome(['ask'])]), rule('answer', [outcome(['other'])]),
      rule('answer', [outcome(['timedOut'])], { event: 'TimedOut' })] };
  const callee = { id: 'Callee', inputs: [port('serve', 'Upload')], outputs: [port('reply', 'Reply')],
    handlers: [rule('serve', [outcome(['reply'])]),
      rule('serve', [outcome(['reply'], { emitAs: { reply: 'TimedOut' } })], { event: 'LargeUpload' })] };
  const call = document({
    types: [caller, callee], instances: [instance('caller', 'Caller'), instance('callee', 'Callee')],
    connectorTypes: [{ id: 'Remote', kind: 'call-return', roles: [
      { id: 'invoke', direction: 'input', event: 'Upload', phase: 'request' },
      { id: 'service', direction: 'output', event: 'Upload', phase: 'request' },
      { id: 'result', direction: 'input', event: 'Reply', phase: 'reply' },
      { id: 'return', direction: 'output', event: 'Reply', phase: 'reply' },
    ] }],
    connectorInstances: [{ id: 'remote', type: 'Remote', attachments: [
      { role: 'invoke', endpoint: 'caller.ask' }, { role: 'return', endpoint: 'caller.answer' },
      { role: 'service', endpoint: 'callee.serve' }, { role: 'result', endpoint: 'callee.reply' },
    ] }],
    workloads: [workload('large', 'caller.upload', 'caller.timedOut', { mix: only('LargeUpload') }),
      workload('small', 'caller.upload', 'caller.other', { mix: only('SmallUpload') })],
  });
  const result = analyzeArchitecture(call);
  assert.equal(workloadOf(result, 'large').observed, 1, 'the reply carries the TimedOut the callee sent');
  assert.equal(workloadOf(result, 'small').observed, 1, 'a reply sent without a type carries the port\'s Reply');
});

test('canonical: a caller\'s rule for Failed handles a TimedOut reply from the callee, and a rule for Stored handles the rest', async () => {
  const { analyzeArchitecture } = await engine;
  const model = uploads({
    gatewayInputs: [], gatewayRules: [
      rule('result', [outcome(['trace'])], { event: 'Failed' }),
      rule('result', [outcome(['done'])], { event: 'Stored' }),
    ],
    workloads: [workload('large', 'gateway.upload', 'gateway.done', { mix: only('LargeUpload') }),
      workload('small', 'gateway.upload', 'gateway.done', { mix: only('SmallUpload') })],
  });
  model.types[0].handlers[0] = rule('upload', [outcome(['save'])]);
  const result = analyzeArchitecture(model);
  assert.deepEqual(reachedOutputs(result, 'gateway.', ['gateway.save']), { large: 'gateway.trace', small: 'gateway.done' });
  assert.equal(workloadOf(result, 'small').observed, 1);
  assert.equal(workloadOf(result, 'large').observed, 0);

  // The same store behind an assembly boundary, whose public ports carry the general types.
  model.assemblyLibrary = [{ id: 'Vault', kind: 'component', hostRoles: ['primary'],
    inputs: [{ id: 'save', event: 'Upload', to: 'store.save' }], outputs: [{ id: 'reply', event: 'Reply', from: 'store.reply' }],
    instances: [{ id: 'store', type: 'Store', host: 'primary', queue: 64 }], connections: [] }];
  model.assemblies = [{ id: 'vault', definition: 'Vault', hosts: { primary: 'device' } }];
  model.instances = [instance('gateway', 'Gateway')];
  model.connections = [link('request', 'gateway.save', 'vault.save'), link('response', 'vault.reply', 'gateway.result')];
  assert.deepEqual(reachedOutputs(analyzeArchitecture(model), 'gateway.', ['gateway.save']),
    { large: 'gateway.trace', small: 'gateway.done' });
});

/** Two branches meet at a join whose receiver tells a Stored, an A and a Failed from any other reply. */
function joinFixture(leftAs, rightAs) {
  // X and Y are both an A and a B: their common ancestors A and B have no single most specific one.
  const eventTypes = [...hierarchy(), declare('A', 'Reply'), declare('B', 'Reply'), declare('X', 'A', 'B'), declare('Y', 'A', 'B')];
  const branch = (id, as, durationMs) => ({ id, inputs: [port('take', 'Upload')], outputs: [port('send', 'Reply')],
    handlers: [rule('take', [outcome(['send'], { durationMs, emitAs: { send: as } })])] });
  return document({
    eventTypes,
    types: [
      { id: 'Split', inputs: [port('upload', 'Upload')], outputs: [port('left', 'Upload'), port('right', 'Upload')],
        handlers: [rule('upload', [outcome(['left', 'right'])])] },
      branch('Left', leftAs, 1), branch('Right', rightAs, 5),
      { id: 'Sink', inputs: [port('take', 'Reply')],
        outputs: [port('stored', 'Reply'), port('a', 'Reply'), port('failed', 'Reply'), port('general', 'Reply')],
        handlers: [rule('take', [outcome(['general'])]), rule('take', [outcome(['stored'])], { event: 'Stored' }),
          rule('take', [outcome(['a'])], { event: 'A' }), rule('take', [outcome(['failed'])], { event: 'Failed' })] },
    ],
    instances: [instance('split', 'Split'), instance('left', 'Left'), instance('right', 'Right'), instance('sink', 'Sink')],
    connections: [link('toLeft', 'split.left', 'left.take'), link('toRight', 'split.right', 'right.take')],
    connectorTypes: [{ id: 'Join', kind: 'correlated-join', roles: [
      { id: 'branch', direction: 'input', event: 'Reply' }, { id: 'complete', direction: 'output', event: 'Reply' }] }],
    connectorInstances: [{ id: 'join', type: 'Join', attachments: [
      { role: 'branch', endpoint: 'left.send' }, { role: 'branch', endpoint: 'right.send' }, { role: 'complete', endpoint: 'sink.take' }] }],
    workloads: [workload('upload', 'split.upload', 'sink.general')],
  });
}

test('join: Stored with Stored delivers Stored; Stored with TimedOut delivers Reply; a non-unique join delivers the role\'s type', async () => {
  const { analyzeArchitecture } = await engine;
  const sinkOutput = model => reachedOutputs(analyzeArchitecture(model), 'sink.').upload;
  assert.equal(sinkOutput(joinFixture('Stored', 'Stored')), 'sink.stored');
  // The TimedOut branch arrives last, so delivering the last branch's type would choose the rule for Failed.
  assert.equal(sinkOutput(joinFixture('Stored', 'TimedOut')), 'sink.general');
  assert.equal(sinkOutput(joinFixture('X', 'Y')), 'sink.general');
});

/** A desk sends a reply to the output of the rule that handled it. */
function desk(initialState = 'normal') {
  const outputs = ['general', 'failed', 'timedOut', 'goldFailed', 'degraded'];
  return document({
    types: [{ id: 'Desk', inputs: [port('in', 'Reply')], outputs: outputs.map(id => port(id, 'Reply')),
      states: ['normal', 'degraded'], initialState,
      handlers: [
        rule('in', [outcome(['general'])]),
        rule('in', [outcome(['failed'])], { event: 'Failed' }),
        rule('in', [outcome(['timedOut'])], { event: 'TimedOut' }),
        rule('in', [outcome(['goldFailed'])], { event: 'Failed', requestClass: 'gold' }),
        rule('in', [outcome(['degraded'])], { state: 'degraded' }),
      ] }],
    instances: [instance('desk', 'Desk')],
    workloads: [
      workload('goldTimedOut', 'desk.in', 'desk.general', { mix: only('TimedOut'), requestClass: 'gold' }),
      workload('goldFailed', 'desk.in', 'desk.general', { mix: only('Failed'), requestClass: 'gold' }),
      workload('failed', 'desk.in', 'desk.general', { mix: only('Failed') }),
      workload('stored', 'desk.in', 'desk.general', { mix: only('Stored') }),
    ],
  });
}

test('rule choice: state, then the most specific type, then request class', async () => {
  const { analyzeArchitecture } = await engine;
  assert.deepEqual(reachedOutputs(analyzeArchitecture(desk()), 'desk.'), {
    goldTimedOut: 'desk.timedOut', goldFailed: 'desk.goldFailed', failed: 'desk.failed', stored: 'desk.general',
  });
  const degraded = reachedOutputs(analyzeArchitecture(desk('degraded')), 'desk.');
  assert.deepEqual(new Set(Object.values(degraded)), new Set(['desk.degraded']));
});

test('correlation: a 50/50 mix where Large takes 100 ms at two stages and Small 10 ms gives latencies of exactly 20 or 200 ms, never 110', async () => {
  const { analyzeArchitecture } = await engine;
  const stage = { id: 'Stage', inputs: [port('in', 'Upload')], outputs: [port('out', 'Upload')],
    handlers: [rule('in', [outcome(['out'], { durationMs: 10 })]),
      rule('in', [outcome(['out'], { durationMs: 100 })], { event: 'LargeUpload' })] };
  const model = document({
    types: [stage], instances: [instance('resize', 'Stage'), instance('store', 'Stage')],
    connections: [link('next', 'resize.out', 'store.in')],
    workloads: [workload('upload', 'resize.in', 'store.out', { schedule: 'periodic', intervalMs: 1000,
      mix: [{ event: 'SmallUpload', share: 0.5 }, { event: 'LargeUpload', share: 0.5 }] })],
    horizonMs: 200_000,
  });
  const { latency, byEvent } = workloadOf(analyzeArchitecture(model), 'upload');
  assert.equal(latency.minMs, 20);
  assert.equal(latency.maxMs, 200);
  const extremes = Object.fromEntries(byEvent.map(row => [row.event, [row.latency.minMs, row.latency.maxMs, row.observed > 0]]));
  assert.deepEqual(extremes, { SmallUpload: [20, 20, true], LargeUpload: [200, 200, true] });
});

test('network: a LargeUpload transfer serializes its own size and a subtype without a size uses its parent\'s', async () => {
  const { analyzeArchitecture } = await engine;
  const hop = mix => {
    const model = uploads({ workloads: [workload('upload', 'gateway.upload', 'gateway.done', { mix })] });
    model.hosts = [device('edge'), device('cloud')];
    model.instances = [instance('gateway', 'Gateway', 'edge'), instance('store', 'Store', 'cloud')];
    // 8 Mbit/s serializes 1,000 bytes per millisecond.
    model.networkLinks = [{ id: 'wan', from: 'edge', to: 'cloud', latencyMs: 0, bandwidthMbps: 8, bidirectional: true }];
    model.eventSizes = { Upload: 2000, LargeUpload: 50_000 };
    const result = analyzeArchitecture(model);
    return result.trace.find(entry => entry.event === 'Network hop' && entry.detail.includes('from edge to cloud')).detail;
  };
  assert.equal(hop(only('LargeUpload')), 'LargeUpload, 50000 bytes from edge to cloud. Serializes at 1 ms and arrives at 51 ms.');
  assert.equal(hop(only('SmallUpload')), 'SmallUpload, 2000 bytes from edge to cloud. Serializes at 1 ms and arrives at 3 ms.');
});

test('completion filter: only Stored completes; TimedOut-only requests end lost and appear in excludedCompletions', async () => {
  const { analyzeArchitecture } = await engine;
  const stored = { completionEvent: 'Stored' };
  const result = analyzeArchitecture(uploads({ workloads: [
    workload('large', 'gateway.upload', 'gateway.done', { ...stored, mix: only('LargeUpload') }),
    workload('small', 'gateway.upload', 'gateway.done', { ...stored, mix: only('SmallUpload') }),
  ] }));
  const large = workloadOf(result, 'large');
  assert.deepEqual([large.arrivals, large.observed, large.lost], [1, 0, 1]);
  assert.deepEqual(large.excludedCompletions, [{ event: 'TimedOut', requests: 1 }]);
  const small = workloadOf(result, 'small');
  assert.deepEqual([small.arrivals, small.observed, small.lost], [1, 1, 0]);
  assert.equal(small.excludedCompletions, undefined);

  // A request that first reports TimedOut and then, after a retry, Stored completes and is not counted as excluded.
  const retried = analyzeArchitecture(uploads({
    gatewayInputs: [port('retry', 'Reply')],
    gatewayRules: [
      rule('result', [outcome(['done'], { timers: [{ input: 'retry', delayMs: 5 }] })], { event: 'Failed' }),
      rule('result', [outcome(['done'])]),
      rule('retry', [outcome(['done'], { emitAs: { done: 'Stored' } })]),
    ],
    workloads: [workload('large', 'gateway.upload', 'gateway.done', { ...stored, mix: only('LargeUpload') })],
  }));
  const recovered = workloadOf(retried, 'large');
  assert.deepEqual([recovered.observed, recovered.lost], [1, 0]);
  assert.equal(recovered.excludedCompletions, undefined);
});

test('milestone filter: an observation with event Failed counts only failures', async () => {
  const { analyzeArchitecture } = await engine;
  const observations = [{ id: 'failed', output: 'gateway.done', event: 'Failed' }];
  const result = analyzeArchitecture(uploads({ workloads: [
    workload('large', 'gateway.upload', 'gateway.done', { observations, mix: only('LargeUpload') }),
    workload('small', 'gateway.upload', 'gateway.done', { observations, mix: only('SmallUpload') }),
  ] }));
  const milestone = id => workloadOf(result, id).observations[0];
  assert.equal(milestone('large').observed, 1);
  assert.equal(milestone('small').observed, 0);
  assert.equal(milestone('large').event, 'Failed');
});

test('byEvent: rows in mix order with counts that add up to the workload\'s', async () => {
  const { analyzeArchitecture } = await engine;
  const result = analyzeArchitecture(uploads({ workloads: [
    workload('upload', 'gateway.upload', 'gateway.done', { schedule: 'periodic', intervalMs: 10, deadlineMs: 100, completionEvent: 'Stored',
      mix: [{ event: 'SmallUpload', share: 0.8 }, { event: 'LargeUpload', share: 0.2 }] }),
    workload('plain', 'gateway.upload', 'gateway.done'),
  ] }));
  const total = workloadOf(result, 'upload');
  assert.deepEqual(total.byEvent.map(row => row.event), ['SmallUpload', 'LargeUpload']);
  for (const key of ['arrivals', 'observed', 'lost', 'pending', 'eligible', 'onTime']) {
    assert.equal(total.byEvent.reduce((sum, row) => sum + row[key], 0), total[key], key);
  }
  const [small, large] = total.byEvent;
  assert.deepEqual([small.observed, small.deadlineProbability.mean], [small.arrivals, 1]);
  assert.deepEqual([large.observed, large.lost, large.deadlineProbability.mean], [0, large.arrivals, 0]);
  assert.equal(workloadOf(result, 'plain').byEvent, undefined);
});

test('exact handlers carry their event guard', async () => {
  const { analyzeExactArchitecture } = await engine;
  const handlers = analyzeExactArchitecture(uploads()).handlers.filter(handler => handler.type === 'Store');
  assert.deepEqual(handlers.map(handler => handler.event), [undefined, 'LargeUpload']);
  assert.equal(Object.hasOwn(handlers[0], 'event'), false);
});

test('trace: "Event emitted as TimedOut" appears only for a type that differs from the port\'s', async () => {
  const { analyzeArchitecture } = await engine;
  const outputs = Object.fromEntries(analyzeArchitecture(uploads()).trace.filter(entry => entry.event === 'Output')
    .map(entry => [entry.subject, entry.detail]));
  assert.deepEqual(outputs, {
    'gateway.save': 'Event emitted as LargeUpload', 'gateway.trace': 'Event emitted',
    'store.reply': 'Event emitted as TimedOut', 'gateway.done': 'Event emitted as TimedOut',
  });
});

test('trace: an arrival names the type it arrives as only when it differs from the target\'s', async () => {
  const { analyzeArchitecture } = await engine;
  const arrivals = model => analyzeArchitecture(model).trace.filter(entry => entry.event === 'Arrival').map(entry => entry.detail);
  assert.deepEqual(arrivals(uploads()), ['Workload upload, as LargeUpload']);
  assert.deepEqual(arrivals(uploads({ workloads: [workload('upload', 'gateway.upload', 'gateway.done')] })), ['Workload upload']);
});

test('trace: a rejection names the type only when the input has an event guard', async () => {
  const { analyzeArchitecture } = await engine;
  const waiting = guards => document({
    types: [{ id: 'Desk', inputs: [port('in', 'Reply')], outputs: [port('out', 'Reply')], states: ['idle', 'busy'], initialState: 'idle',
      handlers: [rule('in', [outcome(['out'])], { state: 'busy', ...guards })] }],
    instances: [instance('desk', 'Desk')],
    workloads: [workload('reply', 'desk.in', 'desk.out', { mix: only('TimedOut') })],
  });
  const rejection = model => analyzeArchitecture(model).trace.find(entry => entry.event === 'Rejected').detail;
  assert.equal(rejection(waiting({ event: 'Failed' })), 'No handler guard matches the current state, request class and event type TimedOut');
  assert.equal(rejection(waiting({})), 'No handler guard matches the current state and request class');
});

test('definitions: the event-order axiom exists and the state axiom names event types', async () => {
  const { inspectArchitecture } = await engine;
  const { nodes } = inspectArchitecture(uploads());
  const node = id => nodes.find(entry => entry.id === id);
  assert.equal(node('axiom:event-order').title, 'Event type order');
  assert.match(node('axiom:event-order').data.definition, /join/);
  assert.equal(node('axiom:state').data.definition,
    'Prefer a rule guarded by state, then the most specific event type, then request class, then the default. Commit the next state at service completion.');
  assert.ok(node('component:Store').children.includes('axiom:event-order'));
});

test('parity: declaring unused event types changes no result', async () => {
  const { analyzeArchitecture } = await engine;
  for (const { id, model } of (await catalog).studioExamples) {
    const declared = { ...structuredClone(model), eventTypes: [...model.eventTypes ?? [], declare('UnusedEventType')] };
    assert.deepEqual(analyzeArchitecture(declared), analyzeArchitecture(structuredClone(model)), id);
  }
});

test('rule choice: without event guards every existing example chooses as before', async () => {
  const { analyzeArchitecture, eventTypeOrder, monitoringEventTypes } = await engine;
  // The examples that declare event types are the hierarchy's own examples.
  for (const { id, model } of (await catalog).studioExamples.filter(example => !example.model.eventTypes)) {
    // Every type becomes a child of one common root: messages still never pass from one type to another.
    const types = eventTypeOrder(model).types.filter(type => !monitoringEventTypes.has(type));
    const rooted = { ...structuredClone(model), eventTypes: [declare('AnyMessage'), ...types.map(type => declare(type, 'AnyMessage'))] };
    assert.deepEqual(analyzeArchitecture(rooted), analyzeArchitecture(structuredClone(model)), id);
  }
});

test('scenario deadlines: a deadline measured at the completion output counts only the workload\'s completion type', async () => {
  const { analyzeArchitecture } = await engine;
  const model = uploads({ workloads: [workload('upload', 'gateway.upload', 'gateway.done', { schedule: 'periodic', intervalMs: 10,
    completionEvent: 'Stored', mix: [{ event: 'SmallUpload', share: 0.5 }, { event: 'LargeUpload', share: 0.5 }] })] });
  // A scenario deadline other than the workload's own is measured separately, at the completion output.
  model.review = { scenarios: [{ id: 'QS-1', quality: 'Performance', source: 'User', stimulus: 'An upload arrives', environment: 'Normal',
    artifact: 'Gateway', response: 'store the upload', measure: 'Within 500 ms', workload: 'upload', metric: 'on-time', threshold: 95,
    deadlineMs: 500 }] };
  const upload = workloadOf(analyzeArchitecture(model), 'upload');
  const [deadline] = upload.scenarioDeadlines;
  assert.ok(upload.observed > 0 && upload.lost > 0, 'some requests complete as Stored and some end as TimedOut');
  assert.equal(deadline.observed, upload.observed, 'a TimedOut at the completion output is no response');
});
