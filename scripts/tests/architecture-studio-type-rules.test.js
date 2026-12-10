// The rules of a component type (type-first flow, spec sections 2 and 3): one rule per handler, read as a line on the
// type's card, with the Watch line and Heartbeat routines of monitoring, and how many components use the type.
const assert = require('node:assert/strict');
const test = require('node:test');

const rules = import('../../js/architecture-studio/type-rules.mjs');
const projection = import('../../js/architecture-studio/diagram-projection.mjs');
const examples = import('../../js/architecture-studio/availability-examples.mjs');

const outcome = (durationMs, emit, probability = 1) => ({ probability, durationMs, emit });
const port = (id, event = 'Order') => ({ id, event });

/** A design with one component type and no components: only the type's ports and handlers matter here. */
function designWith(type, extra = {}) {
  return { version: 1, types: [type], instances: [], connections: [], ...extra };
}

function typeWith(handlers, { inputs, outputs, ...rest } = {}) {
  const inputIds = inputs ?? [...new Set(handlers.map(handler => handler.input))];
  const outputIds = outputs ?? [...new Set(handlers.flatMap(handler => handler.outcomes.flatMap(item => item.emit)))];
  return { id: 'Shop', inputs: inputIds.map(id => port(id)), outputs: outputIds.map(id => port(id)), handlers, ...rest };
}

const watchedWorker = async () => structuredClone((await examples).availabilityExamples.find(item => item.id === 'watched-worker').model);

test('a rule with one outcome reads input, time and outputs', async () => {
  const { ruleLine, typeRules } = await rules;
  const type = typeWith([
    { input: 'charge', outcomes: [outcome(250, ['charged'])] },
    { input: 'place', outcomes: [outcome(50, ['charge', 'mail', 'confirmed'])] },
    { input: 'log', outcomes: [outcome(5, [])] },
    { input: 'tick', outcomes: [outcome(0.5, ['tock'])] },
    { input: 'batch', outcomes: [outcome(1200, ['done'])] },
  ]);
  assert.deepEqual(typeRules(designWith(type), type).map(ruleLine), [
    'charge → 250 ms → charged',
    'place → 50 ms → charge, mail, confirmed',
    'log → 5 ms → nothing',
    'tick → 0.5 ms → tock',
    'batch → 1200 ms → done', // as the sentence form's field and the Watch tags write it: no digit grouping
  ]);
});

test('several outcomes read as a count and a mean', async () => {
  const { ruleLine, typeRules } = await rules;
  const type = typeWith([{ input: 'notify', outcomes: [outcome(100, ['sent'], 0.7), outcome(300, [], 0.3)] }]);
  assert.equal(ruleLine(typeRules(designWith(type), type)[0]), 'notify → 2 outcomes, mean 160 ms');
});

test('a guard leads the line', async () => {
  const { ruleLine, typeRules } = await rules;
  const type = typeWith([
    { input: 'place', state: 'Open', outcomes: [outcome(50, ['charge'])] },
    { input: 'offer', requestClass: 'stage', outcomes: [outcome(0, ['show'])] },
    { input: 'place', state: 'Open', requestClass: 'stage', outcomes: [outcome(50, ['charge'])] },
  ], { states: ['Open'], initialState: 'Open' });
  assert.deepEqual(typeRules(designWith(type), type).map(ruleLine), [
    '[state = Open] place → 50 ms → charge',
    '[request class = stage] offer → 0 ms → show',
    '[state = Open, request class = stage] place → 50 ms → charge',
  ]);
});

test('typeRules reports what the sentence form shows but does not edit', async () => {
  const { typeRules } = await rules;
  const type = typeWith([
    { input: 'charge', state: 'Open', outcomes: [{ ...outcome(250, ['charged', 'route']), nextState: 'Closed', timers: [{ input: 'retry', delayMs: 500 }] }] },
    { input: 'retry', outcomes: [outcome(10, [])] },
  ], { states: ['Open', 'Closed'], initialState: 'Open', routes: [{ output: 'route', policy: 'least-outstanding' }] });
  const [rule, plain] = typeRules(designWith(type), type);
  // Without declared event types a rule is for any message, and a send has no type to choose.
  const send = output => ({ output, event: 'Order', as: null, sentAs: 'as received', asChoices: [] });
  assert.deepEqual(rule, {
    handler: 0, input: 'charge', inputEvent: 'Order', event: null, eventChoices: [], guard: 'state = Open', monitoring: false,
    outcomes: [{
      index: 0, share: 1, durationMs: 250, sends: [send('charged'), send('route')], nextState: 'Closed', timers: [{ input: 'retry', delayMs: 500 }],
    }],
    routed: [{ output: 'route', policy: 'least-outstanding' }],
  });
  assert.deepEqual(plain, {
    handler: 1, input: 'retry', inputEvent: 'Order', event: null, eventChoices: [], guard: '', monitoring: false,
    outcomes: [{ index: 0, share: 1, durationMs: 10, sends: [], nextState: null, timers: [] }],
    routed: [],
  });
});

test('monitoring rules are marked', async () => {
  const { ruleLines, typeRules } = await rules;
  const model = await watchedWorker();
  const worker = model.types.find(type => type.id === 'Worker');
  const byInput = Object.fromEntries(typeRules(model, worker).map(rule => [rule.input, rule.monitoring]));
  assert.deepEqual(byInput, { receive: false, ping: true });
  assert.deepEqual(ruleLines(model, worker), ['receive → 20 ms → done', 'ping → 0 ms → echo (monitoring)']);
});

test('a monitoring port is one a watchdog attached or owns, whatever else uses it', async () => {
  const { isMonitoringPort } = await rules;
  const model = await watchedWorker();
  // Work that also uses a monitoring port does not make it an ordinary port.
  model.connections.push({ id: 'echo-log', from: 'worker.echo', to: 'worker.receive', mode: 'queue', delayMs: 0 });
  const worker = model.types.find(type => type.id === 'Worker');
  const watchdog = model.types.find(type => type.id === 'PingEchoWatchdog');
  const ports = type => [...type.inputs, ...type.outputs].map(port => [port.id, isMonitoringPort(model, type, port.id)]);
  assert.deepEqual(ports(worker), [['receive', false], ['ping', true], ['done', false], ['echo', true]]);
  assert.deepEqual(ports(watchdog), [['echo', true], ['ping', true]]);
  watchdog.inputs.push({ id: 'note', event: 'Job' });
  assert.equal(isMonitoringPort(model, watchdog, 'note'), false);
  const routine = typeWith([{ input: 'receive', outcomes: [outcome(20, ['done'])] }],
    { outputs: ['done', 'heartbeat'], heartbeats: [{ output: 'heartbeat' }] });
  assert.equal(isMonitoringPort(designWith(routine), routine, 'heartbeat'), true);
  assert.equal(isMonitoringPort(designWith(routine), routine, 'done'), false);
});

test('a watchdog type shows its Watch line', async () => {
  const { ruleLines } = await rules;
  const { diagramSnapshot } = await projection;
  const model = await watchedWorker();
  const watchdog = model.types.find(type => type.id === 'PingEchoWatchdog');
  const shown = diagramSnapshot(model, { kind: 'behavior', typeId: watchdog.id }).nodes.find(item => item.id === 'watch').detail;
  assert.deepEqual(ruleLines(model, watchdog), ['Watch · Ping/echo · interval = 1000 ms, timeout = 200 ms']);
  assert.equal(ruleLines(model, watchdog)[0], `Watch · ${shown}`);
});

test('the Watch line and the Watch element of the type’s diagram both read watchDetail', async () => {
  const { ruleLines } = await rules;
  const { diagramSnapshot } = await projection;
  const { watchDetail } = await import('../../js/architecture-studio/watch-summary.mjs');
  const model = await watchedWorker();
  const watchdog = model.types.find(type => type.id === 'PingEchoWatchdog');
  assert.equal(watchDetail(watchdog.watch), 'Ping/echo · interval = 1000 ms, timeout = 200 ms');
  assert.equal(watchDetail({ method: 'heartbeat', intervalMs: 500, timeoutMs: 1500 }), 'Heartbeat · interval = 500 ms, timeout = 1500 ms');
  assert.equal(ruleLines(model, watchdog)[0], `Watch · ${watchDetail(watchdog.watch)}`);
  const watch = diagramSnapshot(model, { kind: 'behavior', typeId: watchdog.id }).nodes.find(item => item.id === 'watch');
  assert.equal(watch.detail, watchDetail(watchdog.watch));
});

test('the rules of a type do not depend on the diagram projection, directly or through another module', async () => {
  const { readFileSync } = require('node:fs');
  const folder = require('node:path').join(__dirname, '../../js/architecture-studio');
  const reached = new Set();
  const visit = file => {
    for (const [, next] of readFileSync(`${folder}/${file}`, 'utf8').matchAll(/from '\.\/([^']+)'/g)) {
      if (reached.has(next)) continue;
      reached.add(next);
      visit(next);
    }
  };
  visit('type-rules.mjs');
  assert.equal(reached.has('diagram-projection.mjs'), false);
});

test('a type card’s description lists the ports of each side, then the rule lines and the use', async () => {
  const { typeCardDescription } = await rules;
  const relay = structuredClone((await import('../../js/architecture-studio/examples.mjs')).studioExamples
    .find(item => item.id === 'relay').model);
  const forwarder = relay.types.find(type => type.id === 'Forwarder');
  assert.match(typeCardDescription(relay, forwarder), / Receives forward \(Frame\)\. Sends save \(Frame\), alert \(Alert\)\. /);
  const decoder = relay.types.find(type => type.id === 'Decoder');
  const { purpose, responsibilities, ...plain } = decoder;
  assert.equal(typeCardDescription(relay, plain),
    'Receives decode (Frame). Sends decoded (Frame). decode → 820 ms → decoded. Used by 4 components.');
  const source = typeWith([], { inputs: [], outputs: ['tick'] });
  assert.equal(typeCardDescription(designWith(source), source), 'Sends tick (Order). Not placed yet.');
  const sink = typeWith([{ input: 'log', outcomes: [outcome(5, [])] }]);
  assert.equal(typeCardDescription(designWith(sink), sink), 'Receives log (Order). log → 5 ms → nothing. Not placed yet.');
});

test('a Heartbeat routine is a line', async () => {
  const { ruleLines } = await rules;
  const type = typeWith([{ input: 'receive', outcomes: [outcome(20, ['done'])] }],
    { outputs: ['done', 'heartbeat'], heartbeats: [{ output: 'heartbeat' }] });
  assert.deepEqual(ruleLines(designWith(type), type), ['receive → 20 ms → done', 'Heartbeat on heartbeat (monitoring)']);
});

test('a card shows at most four lines', async () => {
  const { ruleLines } = await rules;
  const inputs = ['a', 'b', 'c', 'd', 'e', 'f'];
  const type = typeWith(inputs.map(input => ({ input, outcomes: [outcome(1, [])] })));
  assert.deepEqual(ruleLines(designWith(type), type), [
    'a → 1 ms → nothing', 'b → 1 ms → nothing', 'c → 1 ms → nothing', 'd → 1 ms → nothing', '+ 2 more',
  ]);
  assert.equal(ruleLines(designWith(type), type, 6).length, 6);
  assert.deepEqual(ruleLines(designWith(type), type, 0), ['+ 6 more']);
  const four = typeWith(inputs.slice(0, 4).map(input => ({ input, outcomes: [outcome(1, [])] })));
  assert.deepEqual(ruleLines(designWith(four), four).at(-1), 'd → 1 ms → nothing');
});

test('use is counted in every scope', async () => {
  const { typeUseCount, typeUseText } = await rules;
  const type = typeWith([{ input: 'charge', outcomes: [outcome(250, ['charged'])] }]);
  const component = { id: 'payment', type: 'Shop', host: 'Server' };
  const unplaced = designWith(type);
  assert.equal(typeUseCount(unplaced, 'Shop'), 0);
  assert.equal(typeUseText(unplaced, 'Shop'), 'Not placed yet');
  const placed = designWith(type, { instances: [component] });
  assert.equal(typeUseText(placed, 'Shop'), 'Used by 1 component');
  const nested = designWith(type, {
    instances: [component],
    assemblyLibrary: [{ id: 'Checkout', kind: 'component', hostRoles: ['processor'], inputs: [], outputs: [], connections: [],
      instances: [{ id: 'inner', type: 'Shop', host: 'processor' }] }],
  });
  assert.equal(typeUseCount(nested, 'Shop'), 2);
  assert.equal(typeUseText(nested, 'Shop'), 'Used by 2 components');
});

const relayModel = async () => structuredClone((await import('../../js/architecture-studio/examples.mjs')).studioExamples
  .find(item => item.id === 'relay').model);

test('a type card’s description leads with the purpose, every responsibility and the collaborators', async () => {
  const { typeCardDescription } = await rules;
  const relay = await relayModel();
  const decoder = relay.types.find(type => type.id === 'Decoder');
  decoder.responsibilities.push(...['a', 'b', 'c'].map(text => ({ kind: 'decides', text })));
  assert.equal(typeCardDescription(relay, decoder),
    'Turns a raw frame from deep space into readable telemetry. Knows the coding scheme of the spacecraft. ' +
    'Does recovers the telemetry each frame carries. Decides a. Decides b. Decides c. Works with Forwarder, Receiver. ' +
    'Receives decode (Frame). Sends decoded (Frame). decode → 820 ms → decoded. Used by 4 components.');
});

test('a card shows the purpose, at most four responsibilities with their kind, then + N more, and the collaborators', async () => {
  const { typeCardResponsibilities } = await rules;
  const relay = await relayModel();
  const forwarder = relay.types.find(type => type.id === 'Forwarder');
  assert.deepEqual(typeCardResponsibilities(relay, forwarder), {
    purpose: 'Sends each decoded frame where it is needed.',
    lines: [{ kind: 'Does', text: 'has every decoded frame archived' },
      { kind: 'Decides', text: 'whether a frame needs the attention of operations' }],
    more: 0,
    collaborators: ['AlertReceiver', 'Archive', 'Decoder'],
  });
  forwarder.responsibilities = ['knows', 'does', 'decides', 'knows', 'does', 'decides']
    .map((kind, index) => ({ kind, text: `duty ${index + 1}` }));
  const capped = typeCardResponsibilities(relay, forwarder);
  assert.deepEqual(capped.lines.map(line => `${line.kind} ${line.text}`), ['Knows duty 1', 'Does duty 2', 'Decides duty 3', 'Knows duty 4']);
  assert.equal(capped.more, 2);
});

test('a card without purpose and responsibilities shows none of them, not even its collaborators', async () => {
  const { typeCardResponsibilities } = await rules;
  const relay = await relayModel();
  const archive = relay.types.find(type => type.id === 'Archive');
  delete archive.purpose;
  delete archive.responsibilities;
  assert.equal(typeCardResponsibilities(relay, archive), null);
  archive.purpose = 'Keeps frames';
  assert.deepEqual(typeCardResponsibilities(relay, archive), { purpose: 'Keeps frames', lines: [], more: 0, collaborators: ['Forwarder'] });
});

// Rules by event type: a rule is for a type and its subtypes, and a send can state the type it sends as.
const { replyTypesDesign } = require('./helpers/architecture-studio-reply-types.js');
const typeIn = (model, id) => model.types.find(type => type.id === id);

test('a rule\'s event type reads "is" between its state and its request class', async () => {
  const { guardText } = await rules;
  assert.equal(guardText({ input: 'result', event: 'Failed' }), 'is Failed');
  assert.equal(guardText({ input: 'result', state: 'Open', event: 'Failed', requestClass: 'stage' }),
    'state = Open, is Failed, request class = stage');
  const { ruleLine, typeRules } = await rules;
  const model = replyTypesDesign();
  typeIn(model, 'Gateway').handlers[0].event = 'Failed';
  assert.equal(ruleLine(typeRules(model, typeIn(model, 'Gateway'))[0]), '[is Failed] result → 10 ms → done');
});

test('a rule offers the types a message at its input can also be, and names the one it is for', async () => {
  const { typeRules } = await rules;
  const model = replyTypesDesign();
  typeIn(model, 'Gateway').handlers.push({ input: 'result', event: 'Failed', outcomes: [{ probability: 1, durationMs: 5, emit: [] }] });
  const [general, failed] = typeRules(model, typeIn(model, 'Gateway'));
  assert.deepEqual([general.inputEvent, general.event, general.eventChoices], ['Reply', null, ['Stored', 'Failed', 'TimedOut']]);
  assert.equal(failed.event, 'Failed');
  // Every message at a Failed input is a Reply, so a rule there offers TimedOut but not Reply.
  assert.deepEqual(typeRules(model, typeIn(model, 'Alarm'))[0].eventChoices, ['TimedOut']);
  // Upload has no subtype and no type shares one with it: the store's rule has nothing to choose.
  assert.deepEqual(typeRules(model, typeIn(model, 'Store'))[0].eventChoices, []);
});

test('a send without a stated type is "as received" when every handled type passes, else the output\'s type', async () => {
  const { typeRules } = await rules;
  const model = replyTypesDesign();
  const alarm = typeIn(model, 'Alarm');
  alarm.handlers[0].outcomes[0].emit = ['timeout'];
  alarm.handlers.push({ input: 'failed', event: 'TimedOut', outcomes: [{ probability: 1, durationMs: 5, emit: ['timeout'] }] });
  const [store] = typeRules(model, typeIn(model, 'Store'));
  const [gateway] = typeRules(model, typeIn(model, 'Gateway'));
  const [anyFailure, , timedOut] = typeRules(model, alarm);
  const sendOf = rule => rule.outcomes[0].sends[0];
  // An Upload is no Reply, so the store sends a new Reply unless an outcome states its type.
  assert.deepEqual(sendOf(store), { output: 'reply', event: 'Reply', as: 'Stored', sentAs: 'as Reply', asChoices: ['Stored', 'Failed', 'TimedOut'] });
  assert.equal(sendOf(gateway).sentAs, 'as received', 'every Reply the gateway takes is a Reply it may pass on');
  assert.equal(sendOf(anyFailure).sentAs, 'as TimedOut', 'a Failed that is not a TimedOut cannot pass on as received');
  assert.equal(sendOf(timedOut).sentAs, 'as received', 'a rule for TimedOut only handles TimedOut');
  assert.deepEqual(sendOf(timedOut).asChoices, [], 'TimedOut has no subtype to state');
});
