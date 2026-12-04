// The Java printer. It writes a component type as a class whose input ports are `Input` fields bound to handler
// methods and whose output ports are injected `Output` fields; the wiring is a static method, an assembly a class
// whose constructor takes its host roles. The Java framework is checked with every language's in
// architecture-studio-code-framework.test.js, and the printed code of every example compiles and builds in
// architecture-studio-code-execution.test.js.
const assert = require('node:assert/strict');
const test = require('node:test');

const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const naming = import('../../js/architecture-studio/code-printers/naming.mjs');
const codeModel = import('../../js/architecture-studio/code-model.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const models = import('../../js/architecture-studio/model.mjs');
const tactics = import('../../js/architecture-studio/tactic-catalog.mjs');

async function design(model, inspect = true) {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  return buildCodeModel(model, inspect ? inspectArchitecture(model) : null);
}

async function exampleModel(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

const exampleDesign = async id => design(await exampleModel(id));

async function draftDesign(types) {
  const { blankModel } = await models;
  return design({ ...blankModel(), types }, false);
}

const unitNamed = (built, name) => built.units.find(unit => unit.name === name);
const wiringOf = built => built.units.find(unit => unit.kind === 'wiring');

async function printed(built, unit) {
  const { codeNames, printUnit } = await printers;
  return printUnit('java', unit, { naming: codeNames('java', built) });
}

const textLines = ({ text }) => text.split('\n');
const linesOf = (result, id) => textLines(result).filter((_, index) => result.lines[index].member === id
  || result.lines[index].part === id);

// The language.

test('Java is offered after Python and TypeScript, before C++', async () => {
  const { codeLanguages } = await printers;
  const ids = codeLanguages.map(language => language.id);
  assert.deepEqual(codeLanguages.find(language => language.id === 'java'), { id: 'java', label: 'Java' });
  const order = ['python', 'typescript', 'java', 'cpp'].filter(id => ids.includes(id));
  assert.deepEqual(ids.filter(id => order.includes(id)), order);
});

// Component types.

test('the Decoder class reads as Java', async () => {
  const relay = await exampleDesign('relay');
  assert.equal((await printed(relay, unitNamed(relay, 'Decoder'))).text, [
    'class Decoder extends Component {',
    '    final Output<Frame> decoded = new Output<>(this);',
    '    final Input<Frame> decode = new Input<>(this, this::onDecode);',
    '',
    '    void onDecode(Frame frame) {',
    '        // works 820 ms, then emits decoded',
    '        decoded.send(frame);',
    '    }',
    '}',
  ].join('\n'));
});

test('states are an enum, a handler is guarded by its state and request class, and a timer is scheduled', async () => {
  const pulse = id => ({ id, event: 'Pulse' });
  const built = await draftDesign([{
    id: 'Echo', inputs: [pulse('in'), pulse('wake')], outputs: [pulse('out'), { id: 'alarm', event: 'Alarm' }],
    states: ['Ready', 'Asleep'], initialState: 'Ready',
    handlers: [
      { input: 'in', state: 'Ready', requestClass: 'Priority',
        outcomes: [{ probability: 1, durationMs: 1, emit: ['out', 'alarm'], nextState: 'Asleep',
          timers: [{ input: 'wake', delayMs: 5 }] }] },
      { input: 'in', outcomes: [{ probability: 1, durationMs: 2, emit: ['out'] }] },
      { input: 'wake', outcomes: [{ probability: 1, durationMs: 0, emit: [], nextState: 'Ready' }] },
    ],
  }]);
  assert.equal((await printed(built, built.units[0])).text, [
    'enum EchoState {',
    '    READY,',
    '    ASLEEP,',
    '}',
    '',
    'class Echo extends Component {',
    '    final Output<Pulse> out = new Output<>(this);',
    '    final Output<Alarm> alarm = new Output<>(this);',
    '    final Input<Pulse> in = new Input<>(this, this::onIn);',
    '    final Input<Pulse> wake = new Input<>(this, this::onWake);',
    '    EchoState state = EchoState.READY;',
    '',
    '    void onIn(Pulse pulse) {',
    '        // the first handler whose guard holds takes the item',
    '        if (state == EchoState.READY && "Priority".equals(pulse.requestClass())) {',
    '            // works 1 ms, then emits out and alarm, then moves to Asleep, and sets a timer for wake after 5 ms',
    '            out.send(pulse);',
    '            alarm.send(new Alarm(/* ... */));',
    '            state = EchoState.ASLEEP;',
    '            after(5, wake);',
    '        } else {',
    '            // works 2 ms, then emits out',
    '            out.send(pulse);',
    '        }',
    '    }',
    '',
    '    void onWake(Pulse pulse) {',
    '        // works 0 ms and ends the path, then moves to Ready',
    '        state = EchoState.READY;',
    '    }',
    '}',
  ].join('\n'));
});

test('a handler with no outcome and an unhandled input still print', async () => {
  const built = await draftDesign([{
    id: 'Idle', inputs: [{ id: 'poke', event: 'Poke' }, { id: 'hear', event: 'Sound' }], outputs: [],
    handlers: [{ input: 'poke', outcomes: [] }],
  }]);
  assert.equal((await printed(built, built.units[0])).text, [
    'class Idle extends Component {',
    '    final Input<Poke> poke = new Input<>(this, this::onPoke);',
    '',
    '    void onPoke(Poke poke) {',
    '        // has no outcome yet',
    '    }',
    '',
    '    // receives Sound on hear and has no handler',
    '}',
  ].join('\n'));
});

test('keywords and names that collide after conversion print as distinct legal Java names', async () => {
  const { names } = await naming;
  const java = names('java');
  const built = await draftDesign([{
    id: 'Gate', inputs: [{ id: 'class', event: 'Item' }],
    outputs: ['class', 'in', 'done', 'Done', 'state'].map(id => ({ id, event: 'Item' })), states: ['Open'], initialState: 'Open',
    handlers: [{ input: 'class', outcomes: [{ probability: 1, durationMs: 0, emit: ['done', 'Done'] }] }],
  }]);
  const [unit] = built.units;
  const result = await printed(built, unit);
  const declared = unit.members.filter(member => member.kind === 'output')
    .map(member => /Output<\w+> (\w+) =/.exec(linesOf(result, member.id)[0])[1]);
  // `in` is no Java keyword; `state` is the field that holds the current state.
  assert.deepEqual(declared, ['class_', 'in', 'done', 'done2', 'state2']);
  // The event type `Item` keeps its name, though a framework type has it; the parameter keeps clear of the class's fields.
  assert.match(result.text, /void onClass\(Item item\) \{/);
  assert.match(result.text, /done\.send\(item\);\n {8}done2\.send\(item\);/);
  assert.equal(java.memberName('null'), 'null_');
  assert.equal(java.typeName('none'), 'None');
  assert.equal(java.typeName('var'), 'Var');
  assert.equal(java.memberName('var'), 'var_');
  assert.equal(java.memberName('sheet_fact'), 'sheetFact');
  assert.equal(java.handlerName('valueA'), 'onValueA');
  assert.equal(java.typeName('alert_receiver'), 'AlertReceiver');
  assert.equal(java.constantName('readyNow'), 'READY_NOW');
});

test('a handler parameter never hides a field of its class', async () => {
  const built = await draftDesign([{
    id: 'Echo', inputs: [{ id: 'take', event: 'Pulse' }], outputs: [{ id: 'pulse', event: 'Pulse' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 0, emit: ['pulse'] }] }],
  }]);
  const result = await printed(built, built.units[0]);
  assert.ok(textLines(result).includes('    void onTake(Pulse pulse2) {'), result.text);
  assert.ok(textLines(result).includes('        pulse.send(pulse2);'), result.text);
});

test('a type named like a framework class keeps its name; one named like a JDK class it uses gets a name of its own', async () => {
  const handling = id => ({ id, inputs: [{ id: 'go', event: 'Go' }], outputs: [],
    handlers: [{ input: 'go', outcomes: [{ probability: 1, durationMs: 0, emit: [] }] }] });
  const built = await draftDesign(['Sink', 'Thread', 'Tasks', 'List'].map(handling));
  const headers = await Promise.all(built.units.filter(unit => unit.kind === 'component-class')
    .map(async unit => textLines(await printed(built, unit))[0]));
  // The design's package only imports the framework's, so Sink and Tasks stay the student's; java.lang and
  // java.util names would hide types the code uses.
  assert.deepEqual(headers, ['class Sink extends Component {', 'class Thread2 extends Component {',
    'class Tasks extends Component {', 'class List2 extends Component {']);
});

test('a line that exists because of a tactic ends with its origin mark', async () => {
  const relay = structuredClone(await exampleDesign('relay'));
  const decoder = unitNamed(relay, 'Decoder');
  const handler = decoder.members.find(member => member.kind === 'handler');
  handler.origin = { kind: 'tactic', id: 'tactic-1', change: 'added' };
  const result = await printed(relay, decoder);
  // The only handler of a port is its method and its `Input` field, so both carry the handler's mark.
  const lines = [...linesOf(result, 'input:Decoder.decode'), ...linesOf(result, handler.id)];
  assert.deepEqual(lines.filter(line => line.endsWith('// added by tactic-1')), [
    '    final Input<Frame> decode = new Input<>(this, this::onDecode);  // added by tactic-1',
    '    void onDecode(Frame frame) {  // added by tactic-1',
  ]);
});

// Wiring.

test('the relay system is a static method that runs each component on its host and connects its outputs', async () => {
  const relay = await exampleDesign('relay');
  const result = await printed(relay, wiringOf(relay));
  const lines = textLines(result);
  assert.equal(lines[0], 'static void buildSystem(Platform platform) {');
  assert.equal(lines[1], '    // experiment: 23,000 ms simulated, 8 runs, seed 17');
  assert.equal(lines.at(-1), '}');
  assert.deepEqual(linesOf(result, 'instance:decoder1'), ['    var decoder1 = platform.host("Compute").run(new Decoder(), /* queue */ 16);']);
  assert.deepEqual(linesOf(result, 'connection:dispatch1'),
    ['    receiver.dispatch.connect(Dispatch.class, decoder1.decode);  // crosses Antenna to Compute']);
  assert.deepEqual(linesOf(result, 'connection:live-alert'), ['    forwarder.alert.connect(Queued.class, alerts.notify, /* delayMs */ 10);']);
  const dispatch = lines.indexOf('    receiver.dispatch.connect(Dispatch.class, decoder1.decode);  // crosses Antenna to Compute');
  assert.equal(lines[dispatch - 1], '    // over network link ground-ingest: 2 ms, 100 Mbps');
});

test('an assembly definition is a class whose constructor takes its host roles and binds its members', async () => {
  const nested = await exampleDesign('nested');
  const link = nested.units.find(unit => unit.kind === 'assembly-class' && unit.name === 'Link');
  assert.equal((await printed(nested, link)).text, [
    'class Link extends Component {',
    '    final Stamp marker;',
    '    final Leaf inner;',
    '    final Input<Parcel> entry;',
    '    final Output<Parcel> exit;',
    '',
    '    Link(Host processor) {',
    '        this.marker = processor.run(new Stamp(), /* queue */ 16);  // role sink in Pipes and filters',
    '        this.inner = new Leaf(processor);  // role filter in Pipes and filters',
    '',
    '        this.inner.finish.connect(Queued.class, this.marker.take);',
    '',
    '        this.entry = this.inner.start;',
    '        this.exit = this.marker.done;',
    '    }',
    '}',
  ].join('\n'));
  const wiring = textLines(await printed(nested, wiringOf(nested)));
  assert.ok(wiring.includes('    var left = new Link(platform.host("physical"));'), wiring.join('\n'));
  assert.ok(wiring.includes('    left.exit.connect(Queued.class, right.entry);'), wiring.join('\n'));
});

test('a connector instance takes its settings and role names, and each attachment binds one role by name', async () => {
  const notifications = await exampleDesign('notifications');
  const result = await printed(notifications, wiringOf(notifications));
  assert.deepEqual(linesOf(result, 'connector:notifications'), ['    var notifications = new PublishSubscribe()'
    + '.with("delayMs", 3).renamed("publisher", "publish").renamed("subscriber", "deliver");']);
  assert.deepEqual(linesOf(result, 'attachment:notifications#0'), ['    notifications.role("publish").attach(publisher.sent);']);
  const line = '    notifications.role("deliver").attach(alerts.receive, /* match */ "urgent");';
  assert.deepEqual(linesOf(result, 'attachment:notifications#2'), [line]);
  assert.deepEqual(result.lines[textLines(result).indexOf(line)].links.map(link => link.target ?? link.concept), [
    { kind: 'connector', id: 'notifications' }, { kind: 'role', id: 'NoticeChannel.deliver' },
    { kind: 'instance', id: 'alerts' }, { kind: 'input', id: 'Subscriber.receive' },
  ]);
});

test('a design with nothing to wire still prints a legal method', async () => {
  const built = await draftDesign([]);
  assert.equal((await printed(built, wiringOf(built))).text, ['static void buildSystem(Platform platform) {',
    '    // experiment: 10,000 ms simulated, 8 runs, seed 17', '}'].join('\n'));
});

test('a customized connector type is a class that composes its elements with the design\'s values', async () => {
  const model = await exampleModel('notifications');
  model.connectorTypes[0].elements = [{ element: 'distribute', to: 'matching' },
    { element: 'buffer', scope: 'receiver', capacity: 4, whenFull: 'block' }, { element: 'transfer', delayMs: 0 },
    { element: 'deliver', whenBusy: 'wait' }];
  const built = await design(model);
  const result = await printed(built, built.units.find(unit => unit.kind === 'connector-class'));
  assert.equal(result.text, [
    'class NoticeChannel extends Connector {',
    '    NoticeChannel() {',
    '        super(',
    '            new Distribute("matching"),',
    '            new Buffer("receiver", 4, "block"),',
    '            new Transfer(3),',
    '            new Deliver("wait"));',
    '        new Role(this, "publish", "input");',
    '        new Role(this, "deliver", "output");',
    '    }',
    '}',
  ].join('\n'));
  const buffer = result.lines[textLines(result).indexOf('            new Buffer("receiver", 4, "block"),')];
  assert.equal(buffer.member, 'connector-element:NoticeChannel.receiver');
  assert.deepEqual(buffer.links.map(link => link.concept), ['element:buffer']);
  assert.deepEqual(linesOf(await printed(built, wiringOf(built)), 'connector:notifications'),
    ['    var notifications = new NoticeChannel();']);
});

test('a customized call–return type composes a Reply and states the phase of its reply roles', async () => {
  const { blankModel } = await models;
  const role = (id, direction, phase) => ({ id, direction, event: 'Ask', phase });
  const built = await design({ ...blankModel(), connectorTypes: [{ id: 'Lookup', kind: 'call-return', roles: [
    role('ask', 'input', 'request'), role('serve', 'output', 'request'), role('answer', 'input', 'reply'),
    role('return', 'output', 'reply')], elements: [{ element: 'distribute', to: 'all' }, { element: 'transfer', delayMs: 2 },
    { element: 'deliver', whenBusy: 'reject' }, { element: 'reply', timeoutMs: 300, replyDelayMs: 0, callerWaits: false }] }] }, false);
  const lines = textLines(await printed(built, built.units.find(unit => unit.kind === 'connector-class')));
  assert.ok(lines.includes('            new Reply(300, 0, false));'), lines.join('\n'));
  assert.deepEqual(lines.slice(-6, -2), [
    '        new Role(this, "ask", "input");',
    '        new Role(this, "serve", "output");',
    '        new Role(this, "answer", "input", "reply");',
    '        new Role(this, "return_", "output", "reply");',
  ]);
});

test('a design value prints as a Java literal', async () => {
  const { codeLiteral } = await printers;
  assert.deepEqual([false, true, 4, 'drop-newest', null].map(value => codeLiteral('java', value)),
    ['false', 'true', '4', '"drop-newest"', 'null']);
});

test('a time prints as a literal a double parameter takes, fractional or beyond the range of an int', async () => {
  const model = await exampleModel('relay');
  model.connections.find(connection => connection.id === 'live-alert').delayMs = 2.5;
  model.connections.find(connection => connection.id === 'archive-frame').delayMs = 3e9;
  const relay = await design(model);
  const wiring = await printed(relay, wiringOf(relay));
  assert.deepEqual(linesOf(wiring, 'connection:live-alert'), ['    forwarder.alert.connect(Queued.class, alerts.notify, /* delayMs */ 2.5);']);
  assert.match(linesOf(wiring, 'connection:archive-frame')[0], /connect\(Queued\.class, \w+\.\w+, \/\* delayMs \*\/ 3000000000L\);/);
  const { codeLiteral } = await printers;
  assert.deepEqual([0.5, 3e9, -3e9, 2 ** 31 - 1].map(value => codeLiteral('java', value)),
    ['0.5', '3000000000L', '-3000000000L', '2147483647']);
});

test('a catalog call–return type that names its return role otherwise renames the framework\'s member', async () => {
  const model = await exampleModel('show-cue-call');
  for (const type of model.connectorTypes) type.roles.find(role => role.id === 'return').id = 'back';
  for (const attachment of model.connectorInstances.flatMap(instance => instance.attachments)) {
    if (attachment.role === 'return') attachment.role = 'back';
  }
  const built = await design(model);
  const creations = textLines(await printed(built, wiringOf(built))).filter(line => line.includes('new CallReturn()'));
  assert.equal(creations.length, 2);
  for (const creation of creations) assert.match(creation, /\.renamed\("return_", "back"\)/);
});

// Routing, styles and tactics.

test('an output with a built-in routing policy passes the framework\'s policy, after what the policy sees', async () => {
  const relay = await exampleDesign('relay');
  const result = await printed(relay, unitNamed(relay, 'Receiver'));
  assert.deepEqual(linesOf(result, 'output:Receiver.dispatch'), [
    '    // routing sees receiver state as it is',
    '    final Output<Frame> dispatch = new Output<>(this, new RoundRobin());',
  ]);
});

test('an inline routing policy is a class of the design, a stub of the framework\'s policy', async () => {
  const model = await exampleModel('relay');
  model.types[0].routes = [{ output: 'dispatch', weights: { 'decoder1.decode': 2, 'decoder2.decode': 1 },
    policy: { version: 1, steps: [{ op: 'filter', field: 'eligible' }, { op: 'random', weight: 'weight' }] } }];
  const relay = await design(model, false);
  const receiver = await printed(relay, unitNamed(relay, 'Receiver'));
  assert.deepEqual(linesOf(receiver, 'output:Receiver.dispatch'),
    ['    final Output<Frame> dispatch = new Output<>(this, new ReceiverDispatchPolicy());']);
  const wiring = textLines(await printed(relay, wiringOf(relay)));
  assert.ok(wiring.some(line => line.endsWith('receiver.dispatch.connect(Dispatch.class, decoder1.decode, /* delayMs */ 0, /* weight */ 2);'
    + '  // crosses Antenna to Compute')), wiring.join('\n'));
  assert.equal((await printed(relay, relay.units.find(unit => unit.kind === 'policy-class'))).text, [
    'class ReceiverDispatchPolicy extends RoutingPolicy {',
    '    @Override',
    '    public Input<?> choose(List<Input<?>> receivers, Object item) {',
    '        // keep the eligible receivers',
    '        // take one at random, as likely as its weight',
    '        return null;',
    '    }',
    '}',
  ].join('\n'));
});

test('a class whose role has a base class extends it, and a style claim is a block of comments', async () => {
  const model = { ...await exampleModel('pipeline'),
    styleClaims: [{ id: 'pipeline', profile: 'pipes-and-filters', roles: { filter: ['inspect', 'pack'] } }] };
  const pipeline = await design(model);
  const stage = await printed(pipeline, unitNamed(pipeline, 'Stage'));
  assert.equal(textLines(stage)[0], 'class Stage extends Filter {  // role filter in Pipes and filters');
  const claim = textLines(await printed(pipeline, pipeline.units.find(unit => unit.kind === 'comment-block')));
  assert.equal(claim[0], '// style claim pipeline: Pipes and filters');
  assert.ok(claim.every(line => line === '' || line.startsWith('//')), claim.join('\n'));
  assert.ok(claim.includes('//   Filter binds its outputs only over Queued or Pipe — holds in the code'), claim.join('\n'));
});

test('the lines a tactic adds carry its mark', async () => {
  const { tacticRequestFor } = await tactics;
  const { inspectArchitecture, planTactic } = await engine;
  let model = { ...await exampleModel('relay'), tacticApplications: [] };
  const item = { kind: 'instance', record: model.instances.find(instance => instance.id === 'alerts') };
  model = planTactic(model, tacticRequestFor('replicate-and-distribute', item, inspectArchitecture(model)).request).after;
  const relay = await design(model);
  const lines = textLines(await printed(relay, wiringOf(relay)));
  assert.ok(lines.includes('    var alertsReplica = platform.host("Antenna").run(new AlertReceiver(), /* queue */ 16);  // added by tactic-1'),
    lines.join('\n'));
});
