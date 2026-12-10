// Which event types can reach each input, and the run-blocking checks built on it: every type that reaches an input
// has a rule, and no type meets two equally specific rules.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');
const catalog = import('../../js/architecture-studio/examples.mjs');
const designPathModule = import('../../js/architecture-studio/design-path.mjs');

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

function document({ eventTypes = hierarchy(), types, instances, connections = [], workloads, ...rest }) {
  return {
    version: 1, title: 'Event types that reach inputs', eventTypes, types, instances, hosts: [device()], connections, workloads,
    experiment: { horizonMs: 1000, replications: 1, seed: 7 }, ...rest,
  };
}

/** The sorted types that can reach an authored `component.input`. */
const reaching = (map, endpoint) => [...map.get(endpoint) ?? []].sort();
const runIssues = (api, model) => api.validateArchitecture(model, { forRun: true });

test('reachable types: from a mix through a rule, a connection and a timer', async () => {
  const api = await engine;
  // The general rule passes uploads on and schedules a timer; a LargeUpload always takes its own rule, which raises an alarm.
  const model = document({
    types: [
      { id: 'Intake', inputs: [port('in', 'Upload'), port('later', 'Upload')],
        outputs: [port('out', 'Upload'), port('alarm', 'Reply')],
        handlers: [
          rule('in', [outcome(['out'], { timers: [{ input: 'later', delayMs: 1 }] })]),
          rule('in', [outcome(['alarm'], { emitAs: { alarm: 'TimedOut' } })], { event: 'LargeUpload' }),
          rule('later', [outcome([])]),
        ] },
      { id: 'Sink', inputs: [port('in', 'Upload')], outputs: [], handlers: [rule('in', [outcome([])])] },
      { id: 'Alarm', inputs: [port('in', 'Reply')], outputs: [], handlers: [rule('in', [outcome([])])] },
    ],
    instances: [instance('intake', 'Intake'), instance('sink', 'Sink'), instance('alarm', 'Alarm')],
    connections: [link('pass', 'intake.out', 'sink.in'), link('raise', 'intake.alarm', 'alarm.in')],
    workloads: [workload('upload', 'intake.in', 'intake.out',
      { mix: [{ event: 'SmallUpload', share: 0.5 }, { event: 'LargeUpload', share: 0.5 }] })],
  });
  const reached = api.reachableEventTypes(model);
  assert.deepEqual(reaching(reached, 'intake.in'), ['LargeUpload', 'SmallUpload']);
  assert.deepEqual(reaching(reached, 'sink.in'), ['SmallUpload'], 'a LargeUpload never takes the general rule');
  assert.deepEqual(reaching(reached, 'intake.later'), ['SmallUpload'], 'the timer carries the handled type');
  assert.deepEqual(reaching(reached, 'alarm.in'), ['TimedOut']);
});

/** A caller asks a callee over call–return; the callee replies Stored or TimedOut. */
function callReturn(callerRules = [rule('answer', [outcome([])])]) {
  const caller = { id: 'Caller', inputs: [port('upload', 'Upload'), port('answer', 'Reply')], outputs: [port('ask', 'Upload')],
    handlers: [rule('upload', [outcome(['ask'])]), ...callerRules] };
  const callee = { id: 'Callee', inputs: [port('serve', 'Upload')], outputs: [port('reply', 'Reply')],
    handlers: [rule('serve', [
      outcome(['reply'], { probability: 0.5, emitAs: { reply: 'Stored' } }),
      outcome(['reply'], { probability: 0.5, emitAs: { reply: 'TimedOut' } }),
    ])] };
  return document({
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
    workloads: [workload('large', 'caller.upload', 'caller.ask', { mix: only('LargeUpload') })],
  });
}

test('reachable types: a call–return reply reaches the caller\'s return input with the callee\'s sent types', async () => {
  const api = await engine;
  const reached = api.reachableEventTypes(callReturn());
  assert.deepEqual(reaching(reached, 'callee.serve'), ['LargeUpload']);
  assert.deepEqual(reaching(reached, 'caller.answer'), ['Stored', 'TimedOut'], 'a reply carries only its own type');
});

/** Branches answer each upload; a join hands the pair to a sink. `rightAs` lists the right branch's equally likely types. */
function joinDesign(leftAs, rightAs, eventTypes = hierarchy()) {
  const branch = (id, sends) => ({ id, inputs: [port('take', 'Upload')], outputs: [port('send', 'Reply')],
    handlers: [rule('take', sends.map(as => outcome(['send'], { probability: 1 / sends.length, emitAs: { send: as } })))] });
  return document({
    eventTypes,
    types: [
      { id: 'Split', inputs: [port('upload', 'Upload')], outputs: [port('left', 'Upload'), port('right', 'Upload')],
        handlers: [rule('upload', [outcome(['left', 'right'])])] },
      branch('Left', leftAs), branch('Right', rightAs),
      { id: 'Sink', inputs: [port('take', 'Reply')], outputs: [], handlers: [rule('take', [outcome([])])] },
    ],
    instances: [instance('split', 'Split'), instance('left', 'Left'), instance('right', 'Right'), instance('sink', 'Sink')],
    connections: [link('toLeft', 'split.left', 'left.take'), link('toRight', 'split.right', 'right.take')],
    connectorTypes: [{ id: 'Join', kind: 'correlated-join', roles: [
      { id: 'branch', direction: 'input', event: 'Reply' }, { id: 'complete', direction: 'output', event: 'Reply' }] }],
    connectorInstances: [{ id: 'join', type: 'Join', attachments: [
      { role: 'branch', endpoint: 'left.send' }, { role: 'branch', endpoint: 'right.send' }, { role: 'complete', endpoint: 'sink.take' }] }],
    workloads: [workload('upload', 'split.upload', 'split.left')],
  });
}

test('reachable types: a join reaches its receiver with the join of its branches', async () => {
  const api = await engine;
  // Stored with Stored joins to Stored; Stored with TimedOut joins to their common ancestor Reply.
  assert.deepEqual(reaching(api.reachableEventTypes(joinDesign(['Stored'], ['Stored', 'TimedOut'])), 'sink.take'), ['Reply', 'Stored']);
  // X and Y are both an A and a B, so their join is not unique and the delivering role's type arrives.
  const diamond = [...hierarchy(), declare('A', 'Reply'), declare('B', 'Reply'), declare('X', 'A', 'B'), declare('Y', 'A', 'B')];
  assert.deepEqual(reaching(api.reachableEventTypes(joinDesign(['X'], ['Y'], diamond)), 'sink.take'), ['Reply']);
});

test('reachable types: a join of more than 256 combinations keeps the role type and every common ancestor of its branches', async () => {
  const api = await engine;
  // Seventeen kinds of Stored on each branch make 289 combinations, whose joins are Stored or one of the kinds.
  const kinds = Array.from({ length: 17 }, (_, index) => `Kind${index}`);
  const eventTypes = [...hierarchy(), ...kinds.map(kind => declare(kind, 'Stored'))];
  const reached = reaching(api.reachableEventTypes(joinDesign(kinds, kinds, eventTypes)), 'sink.take');
  assert.ok(reached.includes('Stored'), 'the join of two different kinds');
  assert.ok(reached.includes('Reply'), 'the delivering role\'s type');
  for (const kind of kinds) assert.ok(reached.includes(kind), `the join of ${kind} with itself`);
  assert.ok(!reached.includes('Failed') && !reached.includes('TimedOut'), 'no type that no branch can send');
});

/** A gateway dispatches uploads to a store inside an assembly and to a spare store; both reply to the gateway. */
function dispatchedStores(gatewayRules = [rule('result', [outcome([])])]) {
  const store = { id: 'Store', inputs: [port('save', 'Upload')], outputs: [port('reply', 'Reply')],
    handlers: [rule('save', [outcome(['reply'], { emitAs: { reply: 'Stored' } })]),
      rule('save', [outcome(['reply'], { emitAs: { reply: 'TimedOut' } })], { event: 'LargeUpload' })] };
  const gateway = { id: 'Gateway', inputs: [port('upload', 'Upload'), port('result', 'Reply')], outputs: [port('save', 'Upload')],
    handlers: [rule('upload', [outcome(['save'])]), ...gatewayRules] };
  return document({
    types: [gateway, store],
    assemblyLibrary: [{ id: 'Vault', kind: 'component', hostRoles: ['primary'],
      inputs: [{ id: 'save', event: 'Upload', to: 'store.save' }], outputs: [{ id: 'reply', event: 'Reply', from: 'store.reply' }],
      instances: [{ id: 'store', type: 'Store', host: 'primary', queue: 64 }], connections: [] }],
    assemblies: [{ id: 'vault', definition: 'Vault', hosts: { primary: 'device' } }],
    instances: [instance('gateway', 'Gateway'), instance('spare', 'Store')],
    connections: [link('toVault', 'gateway.save', 'vault.save', 'dispatch'), link('toSpare', 'gateway.save', 'spare.save', 'dispatch'),
      link('fromVault', 'vault.reply', 'gateway.result'), link('fromSpare', 'spare.reply', 'gateway.result')],
    workloads: [workload('large', 'gateway.upload', 'gateway.save', { mix: only('LargeUpload') })],
  });
}

test('reachable types: through an assembly boundary and a dispatch', async () => {
  const api = await engine;
  const reached = api.reachableEventTypes(dispatchedStores());
  assert.deepEqual(reaching(reached, 'vault/store.save'), ['LargeUpload']);
  assert.deepEqual(reaching(reached, 'spare.save'), ['LargeUpload']);
  assert.deepEqual(reaching(reached, 'gateway.result'), ['TimedOut']);
});

/** A client uploads into a vault whose store replies TimedOut to a checker that has a rule only for Stored. */
function vaultWithChecker(checkerRules = [rule('result', [outcome([])], { event: 'Stored' })]) {
  return document({
    types: [
      { id: 'Client', inputs: [port('upload', 'Upload')], outputs: [port('ask', 'Upload')], handlers: [rule('upload', [outcome(['ask'])])] },
      { id: 'Store', inputs: [port('save', 'Upload')], outputs: [port('reply', 'Reply')],
        handlers: [rule('save', [outcome(['reply'], { emitAs: { reply: 'TimedOut' } })])] },
      { id: 'Checker', inputs: [port('result', 'Reply')], outputs: [], handlers: checkerRules },
    ],
    assemblyLibrary: [{ id: 'Vault', kind: 'component', hostRoles: ['primary'],
      inputs: [{ id: 'save', event: 'Upload', to: 'store.save' }], outputs: [],
      instances: [{ id: 'store', type: 'Store', host: 'primary', queue: 64 }, { id: 'checker', type: 'Checker', host: 'primary', queue: 64 }],
      connections: [{ id: 'check', from: 'store.reply', to: 'checker.result', mode: 'queue', delayMs: 0 }] }],
    assemblies: [{ id: 'vault', definition: 'Vault', hosts: { primary: 'device' } }],
    instances: [instance('client', 'Client')],
    connections: [link('upload', 'client.ask', 'vault.save')],
    workloads: [workload('upload', 'client.upload', 'client.ask')],
  });
}

test('coverage: a TimedOut reaching an input whose only rule is for Stored blocks a run, names the type, and points at the authored occurrence', async () => {
  const api = await engine;
  const model = vaultWithChecker();
  assert.deepEqual(api.validateArchitecture(model), [], 'an edit is not refused');
  const issues = runIssues(api, model);
  assert.deepEqual(issues, [{
    path: 'types[2].handlers',
    message: 'A TimedOut can reach vault/checker.result, but no rule of Checker for result handles a TimedOut. Add a rule for TimedOut or for one of its supertypes.',
    missingRule: { endpoint: 'vault/checker.result', typeId: 'Checker', portId: 'result', event: 'TimedOut' },
  }]);
  assert.throws(() => api.analyzeArchitecture(model), { name: 'ArchitectureModelError', message: `types[2].handlers: ${issues[0].message}` });
});

test('coverage: rules for Stored and Failed cover an input that only Stored and TimedOut reach', async () => {
  const api = await engine;
  const handled = event => rule('answer', [outcome([])], { event });
  assert.deepEqual(runIssues(api, callReturn([handled('Stored'), handled('Failed')])), []);
  // With a rule for Stored alone, only the TimedOut lacks one: a plain Reply never arrives there.
  assert.deepEqual(runIssues(api, callReturn([handled('Stored')])).map(issue => issue.missingRule?.event), ['TimedOut']);
});

/** A desk receives replies of one type; its rules are for any reply, for a Large one and for a Failed one. */
function desk(arriving, extraRules = []) {
  const eventTypes = [declare('Reply'), declare('Failed', 'Reply'), declare('Large', 'Reply'), declare('LargeFailure', 'Large', 'Failed')];
  return document({
    eventTypes,
    types: [{ id: 'Desk', inputs: [port('in', 'Reply')], outputs: [port('out', 'Reply')],
      handlers: [rule('in', [outcome([])]), rule('in', [outcome([])], { event: 'Large' }), rule('in', [outcome([])], { event: 'Failed' }),
        ...extraRules] }],
    instances: [instance('desk', 'Desk')],
    workloads: [workload('reply', 'desk.in', 'desk.out', { mix: only(arriving) })],
  });
}

test('ambiguity: a LargeFailure meeting rules for Large and for Failed is reported only when LargeFailure can reach the input, and a rule for LargeFailure resolves it', async () => {
  const api = await engine;
  assert.deepEqual(runIssues(api, desk('Failed')), [], 'no LargeFailure arrives');
  assert.deepEqual(runIssues(api, desk('LargeFailure')), [{
    path: 'types[0].handlers',
    message: 'A LargeFailure at desk.in matches the rules for Large and for Failed equally. Add a rule for LargeFailure, so it is clear which applies.',
    ambiguousRule: { endpoint: 'desk.in', typeId: 'Desk', portId: 'in', event: 'LargeFailure', handlers: [1, 2], guards: ['Large', 'Failed'] },
  }]);
  assert.deepEqual(runIssues(api, desk('LargeFailure', [rule('in', [outcome([])], { event: 'LargeFailure' })])), []);
});

test('ambiguity: a state guard decides before types, so a state-guarded rule and a type-guarded rule are not ambiguous', async () => {
  const api = await engine;
  // A LargeFailure moves the desk to busy; while busy, the state-guarded rule for Large takes every LargeFailure.
  const model = (largeGuards) => {
    const design = desk('LargeFailure');
    Object.assign(design.types[0], { states: ['idle', 'busy'], initialState: 'idle' });
    design.types[0].handlers = [
      rule('in', [outcome([], { nextState: 'busy' })], { event: 'Failed' }),
      rule('in', [outcome([])], { event: 'Large', ...largeGuards }),
    ];
    return design;
  };
  assert.deepEqual(runIssues(api, model({ state: 'busy' })), []);
  assert.deepEqual(runIssues(api, model({})).map(issue => issue.ambiguousRule?.handlers), [[0, 1]],
    'without the state guard, the two rules are equally specific');
});

test('design path: the new issues map to Component types', async () => {
  const api = await engine;
  const { designPath } = await designPathModule;
  for (const [model, typeId, portId] of [[vaultWithChecker(), 'Checker', 'result'], [desk('LargeFailure'), 'Desk', 'in']]) {
    const issues = runIssues(api, model);
    const types = designPath(model, { issues }).steps.find(step => step.id === 'types');
    assert.equal(types.state, 'attention', typeId);
    assert.equal(types.advice, issues[0].message);
    assert.equal(types.action.label, `Open ${typeId} behavior`);
    assert.deepEqual(types.action.target.view, { kind: 'behavior', typeId });
    assert.equal(types.action.target.id, `input:${portId}`);
  }
});

test('designs without a hierarchy: no example gets a new issue', async () => {
  const api = await engine;
  // The examples that declare event types are the hierarchy's own examples.
  for (const { id, model } of (await catalog).studioExamples.filter(example => !example.model.eventTypes)) {
    const plain = structuredClone(model);
    const before = runIssues(api, plain);
    // Every type becomes a child of one common root, so the reachable-types analysis runs on the example.
    const types = api.eventTypeOrder(plain).types.filter(type => !api.monitoringEventTypes.has(type));
    const rooted = { ...structuredClone(model), eventTypes: [declare('AnyMessage'), ...types.map(type => declare(type, 'AnyMessage'))] };
    assert.deepEqual(runIssues(api, rooted), before, id);
  }
});

test('messages: an event type that starts with a vowel reads "An"', async () => {
  const api = await engine;
  const renamed = (model, from, to) => JSON.parse(JSON.stringify(model).replaceAll(`"${from}"`, `"${to}"`));
  const handled = event => rule('answer', [outcome([])], { event });
  const expired = renamed(callReturn([handled('Stored')]), 'TimedOut', 'Expired');
  assert.match(runIssues(api, expired)[0].message, /^An Expired can reach caller\.answer, but no rule of Caller for answer handles an Expired\. /);
  const oversized = renamed(desk('LargeFailure'), 'LargeFailure', 'OversizedFailure');
  assert.match(runIssues(api, oversized)[0].message, /^An OversizedFailure at desk\.in matches the rules for Large and for Failed equally\. /);
  const misdirected = renamed(callReturn(), 'Upload', 'Order');
  misdirected.types[0].handlers[0].outcomes[0].emitAs = { ask: 'Stored' };
  assert.deepEqual(api.validateArchitecture(misdirected).map(issue => issue.message), ['Send an Order or one of its subtypes on ask.']);
  // A consonant keeps "A".
  assert.match(runIssues(api, callReturn([handled('Stored')]))[0].message, /^A TimedOut can reach /);
});
