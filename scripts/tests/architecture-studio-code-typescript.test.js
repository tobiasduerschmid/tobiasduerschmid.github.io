// TypeScript in the Code view: the printer writes a design in TypeScript's own idiom (a class with async handler
// methods, an output as a typed callback, options objects where Python passes keywords). The TypeScript framework is
// checked with every language's in architecture-studio-code-framework.test.js, and the printed code of every example
// type-checks and builds in architecture-studio-code-execution.test.js.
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

const unitNamed = (code, name) => code.units.find(unit => unit.name === name);
const wiringOf = code => code.units.find(unit => unit.kind === 'wiring');

async function printed(code, unit) {
  const { codeNames, printUnit } = await printers;
  return printUnit('typescript', unit, { naming: codeNames('typescript', code) });
}

const textLines = ({ text }) => text.split('\n');
const linesOf = (result, id) => textLines(result).filter((_, index) => result.lines[index].member === id
  || result.lines[index].part === id);

// The printer.

test('TypeScript is offered right after Python', async () => {
  const { codeLanguages } = await printers;
  const index = codeLanguages.findIndex(language => language.id === 'typescript');
  assert.equal(index, 1);
  assert.deepEqual(codeLanguages[index], { id: 'typescript', label: 'TypeScript' });
});

test('the Decoder class reads as TypeScript', async () => {
  const relay = await exampleDesign('relay');
  assert.equal((await printed(relay, unitNamed(relay, 'Decoder'))).text, [
    'class Decoder extends Component {',
    '  readonly decoded: Output<Frame> = Output(this);',
    '',
    '  async onDecode(frame: Frame): Promise<void> {',
    '    // works 820 ms, then emits decoded',
    '    await this.decoded(frame);',
    '  }',
    '}',
  ].join('\n'));
});

test('states are an enum, a handler is guarded by its state and request class, and a timer is scheduled', async () => {
  const pulse = id => ({ id, event: 'Pulse' });
  const code = await draftDesign([{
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
  assert.equal((await printed(code, code.units[0])).text, [
    'enum EchoState {',
    '  Ready = "Ready",',
    '  Asleep = "Asleep",',
    '}',
    '',
    'class Echo extends Component {',
    '  readonly out: Output<Pulse> = Output(this);',
    '  readonly alarm: Output<Alarm> = Output(this);',
    '  state = EchoState.Ready;',
    '',
    '  async onIn(pulse: Pulse): Promise<void> {',
    '    // the first handler whose guard holds takes the item',
    '    if (this.state === EchoState.Ready && pulse.requestClass === "Priority") {',
    '      // works 1 ms, then emits out and alarm, then moves to Asleep, and sets a timer for wake after 5 ms',
    '      await this.out(pulse);',
    '      await this.alarm(new Alarm());',
    '      this.state = EchoState.Asleep;',
    '      this.after(5, this.onWake);',
    '    } else {',
    '      // works 2 ms, then emits out',
    '      await this.out(pulse);',
    '    }',
    '  }',
    '',
    '  async onWake(pulse: Pulse): Promise<void> {',
    '    // works 0 ms and ends the path, then moves to Ready',
    '    this.state = EchoState.Ready;',
    '  }',
    '}',
  ].join('\n'));
});

test('weighted outcomes are alternative comments, and only what every alternative sends is code', async () => {
  const relay = await exampleDesign('relay');
  const result = await printed(relay, unitNamed(relay, 'Forwarder'));
  assert.deepEqual(linesOf(result, 'handler:Forwarder#0'), [
    '    // 80%: works 0 ms, then emits save',
    '    // 20%: works 0 ms, then emits alert and save',
    '    await this.save(frame);',
  ]);
  assert.deepEqual(linesOf(result, 'outcome:Forwarder#0/1'), ['    // 20%: works 0 ms, then emits alert and save']);
  const send = result.lines[textLines(result).indexOf('    await this.save(frame);')];
  assert.deepEqual(send.links.map(link => link.target), [{ kind: 'output', id: 'Forwarder.save' }]);
});

test('a handler with no outcome and an unhandled input still print as a legal class', async () => {
  const code = await draftDesign([{
    id: 'Idle', inputs: [{ id: 'poke', event: 'Poke' }, { id: 'hear', event: 'Sound' }], outputs: [],
    handlers: [{ input: 'poke', outcomes: [] }],
  }]);
  assert.equal((await printed(code, code.units[0])).text, [
    'class Idle extends Component {',
    '  async onPoke(poke: Poke): Promise<void> {',
    '    // has no outcome yet',
    '  }',
    '',
    '  // receives Sound on hear and has no handler',
    '}',
  ].join('\n'));
});

test('a timer for an input that no handler handles is a comment, not a call to an undeclared method', async () => {
  const code = await draftDesign([{
    id: 'Clock', inputs: [{ id: 'tick', event: 'Tick' }, { id: 'wake', event: 'Tick' }],
    outputs: [{ id: 'onWake', event: 'Tick' }],
    handlers: [{ input: 'tick', outcomes: [{ probability: 1, durationMs: 0, emit: [],
      timers: [{ input: 'wake', delayMs: 3 }] }] }],
  }]);
  const result = await printed(code, code.units[0]);
  assert.doesNotMatch(result.text, /this\.after/);
  assert.deepEqual(linesOf(result, 'timer:Clock#0/0/t0'), ['    // sets a timer for wake after 3 ms, which no handler handles']);
});

test('keywords and names that collide after conversion print as distinct legal TypeScript names', async () => {
  const { names } = await naming;
  const typescript = names('typescript');
  const code = await draftDesign([{
    id: 'Gate', inputs: [{ id: 'class', event: 'Item' }],
    outputs: ['class', 'in', 'done', 'Done', 'state', 'admit'].map(id => ({ id, event: 'Item' })), states: ['Open'],
    initialState: 'Open',
    handlers: [{ input: 'class', outcomes: [{ probability: 1, durationMs: 0, emit: ['done', 'Done'] }] }],
  }]);
  const [unit] = code.units;
  const result = await printed(code, unit);
  const declared = unit.members.filter(member => member.kind === 'output')
    .map(member => /readonly (\w+):/.exec(linesOf(result, member.id)[0])[1]);
  // `state` and `admit` are members of every component the framework gives a design class.
  assert.deepEqual(declared, ['class_', 'in_', 'done', 'done2', 'state2', 'admit2']);
  assert.match(result.text, /await this\.done\(item\);\n {4}await this\.done2\(item\);/);
  assert.equal(typescript.typeName('none'), 'None');
  assert.equal(typescript.memberName('sheet_fact'), 'sheetFact');
  assert.equal(typescript.memberName('URLPath'), 'urlPath');
  assert.equal(typescript.memberName('constructor'), 'constructor_');
  assert.equal(typescript.memberName('await'), 'await_');
  assert.equal(typescript.handlerName('valueA'), 'onValueA');
  assert.equal(typescript.typeName('alert_receiver'), 'AlertReceiver');
  assert.equal(typescript.constantName('in_flight'), 'InFlight');
});

test('a design type named Promise is renamed, since every handler returns a Promise', async () => {
  const code = await draftDesign([{ id: 'Promise', inputs: [], outputs: [], handlers: [] }]);
  assert.equal(textLines(await printed(code, code.units[0]))[0], 'class Promise2 extends Component {}');
});

test('the relay system is a function that creates each component on its host and connects its outputs', async () => {
  const relay = await exampleDesign('relay');
  const result = await printed(relay, wiringOf(relay));
  const lines = textLines(result);
  assert.equal(lines[0], 'function buildSystem(platform: Platform): void {');
  assert.equal(lines[1], '  // experiment: 23,000 ms simulated, 8 runs, seed 17');
  assert.equal(lines.at(-1), '}');
  assert.deepEqual(linesOf(result, 'instance:decoder1'),
    ['  const decoder1 = platform.host("Compute").run(new Decoder(), { queue: 16 });']);
  assert.deepEqual(linesOf(result, 'connection:dispatch1'),
    ['  receiver.dispatch.connect(Dispatch, decoder1.onDecode);  // crosses Antenna to Compute']);
  assert.deepEqual(linesOf(result, 'connection:live-alert'),
    ['  forwarder.alert.connect(Queued, alerts.onNotify, { delayMs: 10 });']);
  const dispatch = lines.indexOf('  receiver.dispatch.connect(Dispatch, decoder1.onDecode);  // crosses Antenna to Compute');
  assert.equal(lines[dispatch - 1], '  // over network link ground-ingest: 2 ms, 100 Mbps');
});

test('a design with nothing to wire still prints a legal system function', async () => {
  const code = await draftDesign([]);
  assert.equal((await printed(code, wiringOf(code))).text,
    ['function buildSystem(platform: Platform): void {', '  // experiment: 10,000 ms simulated, 8 runs, seed 17', '}'].join('\n'));
});

test('an assembly definition is a class whose constructor creates and binds its members on its host roles', async () => {
  const nested = await exampleDesign('nested');
  const link = nested.units.find(unit => unit.kind === 'assembly-class' && unit.name === 'Link');
  assert.equal((await printed(nested, link)).text, [
    'class Link extends Component {',
    '  readonly entry: Input<Parcel>;',
    '  readonly exit: Output<Parcel>;',
    '',
    '  constructor(hosts: { processor: Host }) {',
    '    super();',
    '    const marker = hosts.processor.run(new Stamp(), { queue: 16 });  // role sink in Pipes and filters',
    '    const inner = new Leaf({ processor: hosts.processor });  // role filter in Pipes and filters',
    '',
    '    inner.finish.connect(Queued, marker.onTake);',
    '',
    '    this.entry = inner.start;',
    '    this.exit = marker.done;',
    '  }',
    '}',
  ].join('\n'));
  const wiring = textLines(await printed(nested, wiringOf(nested)));
  assert.ok(wiring.includes('  const left = new Link({ processor: platform.host("physical") });'), wiring.join('\n'));
  assert.ok(wiring.includes('  left.exit.connect(Queued, right.entry);'), wiring.join('\n'));
});

test('a connector instance is created from its class with its settings, and each attachment binds one role', async () => {
  const notifications = await exampleDesign('notifications');
  const result = await printed(notifications, wiringOf(notifications));
  assert.deepEqual(linesOf(result, 'connector:notifications'), ['  const notifications = new PublishSubscribe({ delayMs: 3 })'
    + '.renamed({ publisher: "publish", subscriber: "deliver" });']);
  assert.deepEqual(linesOf(result, 'attachment:notifications#0'), ['  notifications.publish.attach(publisher.sent);']);
  const line = '  notifications.deliver.attach(alerts.onReceive, { match: "urgent" });';
  assert.deepEqual(linesOf(result, 'attachment:notifications#2'), [line]);
  assert.deepEqual(result.lines[textLines(result).indexOf(line)].links.map(link => link.target ?? link.concept), [
    { kind: 'connector', id: 'notifications' }, { kind: 'role', id: 'NoticeChannel.deliver' },
    { kind: 'instance', id: 'alerts' }, { kind: 'input', id: 'Subscriber.receive' },
  ]);
});

/** A design whose occurrence and connector names are keywords or collide after conversion. */
async function awkwardNames() {
  const { blankModel } = await models;
  const pass = { id: 'Pass', inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'give', event: 'Item' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['give'] }] }] };
  return design({ ...blankModel(), types: [pass],
    hosts: [{ id: 'Box', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 }],
    instances: ['class', 'Alerts', 'alerts'].map(id => ({ id, type: 'Pass', host: 'Box', queue: 1 })),
    connectorTypes: [{ id: 'Feed', kind: 'broadcast', roles: [
      { id: 'in', direction: 'input', event: 'Item' }, { id: 'out', direction: 'output', event: 'Item' }] }],
    connectorInstances: [{ id: 'platform', type: 'Feed', attachments: [{ role: 'in', endpoint: 'class.give' },
      { role: 'out', endpoint: 'alerts.take' }] }],
    connections: [{ id: 'lost', from: 'Alerts.give', to: 'ALERTS.take', mode: 'queue', delayMs: 0 }] }, false);
}

test('occurrence and connector names that are keywords or collide print as distinct legal names', async () => {
  const code = await awkwardNames();
  const result = await printed(code, wiringOf(code));
  assert.deepEqual(linesOf(result, 'instance:class'), ['  const class_ = platform.host("Box").run(new Pass(), { queue: 1 });']);
  assert.deepEqual(linesOf(result, 'instance:Alerts'), ['  const alerts = platform.host("Box").run(new Pass(), { queue: 1 });']);
  assert.deepEqual(linesOf(result, 'instance:alerts'), ['  const alerts2 = platform.host("Box").run(new Pass(), { queue: 1 });']);
  assert.deepEqual(linesOf(result, 'connector:platform'),
    ['  const platform2 = new Broadcast().renamed({ sender: "in_", receiver: "out" });']);
  assert.deepEqual(linesOf(result, 'attachment:platform#0'), ['  platform2.in_.attach(class_.give);']);
  assert.deepEqual(linesOf(result, 'attachment:platform#1'), ['  platform2.out.attach(alerts2.onTake);']);
  assert.deepEqual(linesOf(result, 'connection:lost'), ['  alerts.give.connect(Queued, alerts3.take);']);
});

/** Notification channel whose publish–subscribe type composes its own elements: a Buffer per subscriber, Deliver waits. */
async function customizedChannel() {
  const model = await exampleModel('notifications');
  model.connectorTypes[0].elements = [{ element: 'distribute', to: 'matching' },
    { element: 'buffer', scope: 'receiver', capacity: 4, whenFull: 'block' }, { element: 'transfer', delayMs: 0 },
    { element: 'deliver', whenBusy: 'wait' }];
  return design(model);
}

test('a customized connector type is a class that composes its elements with the design\'s values', async () => {
  const code = await customizedChannel();
  const result = await printed(code, code.units.find(unit => unit.kind === 'connector-class'));
  assert.equal(result.text, [
    'class NoticeChannel extends Connector {',
    '  readonly publish = new Role(this, "input");',
    '  readonly deliver = new Role(this, "output");',
    '',
    '  constructor(settings: ConnectorSettings = {}) {',
    '    super([',
    '      new Distribute({ to: "matching" }),',
    '      new Buffer({ scope: "receiver", capacity: 4, whenFull: "block" }),',
    '      new Transfer({ delayMs: 3 }),',
    '      new Deliver({ whenBusy: "wait" }),',
    '    ], settings);',
    '  }',
    '}',
  ].join('\n'));
  const buffer = '      new Buffer({ scope: "receiver", capacity: 4, whenFull: "block" }),';
  assert.deepEqual(linesOf(result, 'connector-element:NoticeChannel.receiver'), [buffer]);
  assert.deepEqual(result.lines[textLines(result).indexOf(buffer)].links.map(link => link.concept), ['element:buffer']);
  assert.deepEqual(linesOf(await printed(code, wiringOf(code)), 'connector:notifications'),
    ['  const notifications = new NoticeChannel();']);
});

test('reply roles of a customized call–return type say their phase, and a role never shadows a Connector member', async () => {
  const { blankModel } = await models;
  const role = (id, direction, phase) => ({ id, direction, event: 'Ask', phase });
  const code = await design({ ...blankModel(), connectorTypes: [{ id: 'Lookup', kind: 'call-return', roles: [
    role('ask', 'input', 'request'), role('serve', 'output', 'request'), role('answer', 'input', 'reply'),
    role('return', 'output', 'reply')], elements: [{ element: 'distribute', to: 'all' }, { element: 'transfer', delayMs: 2 },
    { element: 'deliver', whenBusy: 'reject' }, { element: 'reply', timeoutMs: 300, replyDelayMs: 0, callerWaits: false }] }] },
  false);
  const lines = textLines(await printed(code, code.units.find(unit => unit.kind === 'connector-class')));
  assert.deepEqual(lines.slice(1, 5), [
    '  readonly ask = new Role(this, "input");',
    '  readonly serve = new Role(this, "output");',
    '  readonly answer = new Role(this, "input", "reply");',
    '  readonly return_ = new Role(this, "output", "reply");',
  ]);
  assert.ok(lines.includes('      new Reply({ timeoutMs: 300, replyDelayMs: 0, callerWaits: false }),'), lines.join('\n'));
});

test('a role named like a public member of the framework Connector gets a name of its own', async () => {
  const { blankModel } = await models;
  const pass = { id: 'Pass', inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'give', event: 'Item' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['give'] }] }] };
  const roles = (input, output) => [{ id: input, direction: 'input', event: 'Item' }, { id: output, direction: 'output', event: 'Item' }];
  const code = await design({ ...blankModel(), types: [pass],
    hosts: [{ id: 'Box', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 }],
    instances: ['source', 'sink'].map(id => ({ id, type: 'Pass', host: 'Box', queue: 1 })),
    connectorTypes: [
      { id: 'Feed', kind: 'broadcast', roles: roles('offer', 'renamed') },
      { id: 'Own', kind: 'broadcast', roles: roles('add_sender', 'elements'), elements: [{ element: 'distribute', to: 'all' },
        { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'reject' }] }],
    connectorInstances: [
      { id: 'feed', type: 'Feed', attachments: [{ role: 'offer', endpoint: 'source.give' }, { role: 'renamed', endpoint: 'sink.take' }] },
      { id: 'own', type: 'Own', attachments: [{ role: 'add_sender', endpoint: 'source.give' }, { role: 'elements', endpoint: 'sink.take' }] }],
  }, false);
  const wiring = await printed(code, wiringOf(code));
  assert.deepEqual(linesOf(wiring, 'connector:feed'), ['  const feed = new Broadcast().renamed({ sender: "offer2", receiver: "renamed2" });']);
  assert.deepEqual(linesOf(wiring, 'attachment:feed#0'), ['  feed.offer2.attach(source.give);']);
  assert.deepEqual(linesOf(wiring, 'attachment:own#1'), ['  own.elements2.attach(sink.onTake);']);
  const own = textLines(await printed(code, code.units.find(unit => unit.kind === 'connector-class')));
  assert.deepEqual(own.slice(1, 3), ['  readonly addSender2 = new Role(this, "input");', '  readonly elements2 = new Role(this, "output");']);
});

test('a design value prints as a literal of the language', async () => {
  const { codeLiteral } = await printers;
  assert.deepEqual([false, true, 4, 'drop-newest', null].map(value => codeLiteral('typescript', value)),
    ['false', 'true', '4', '"drop-newest"', 'null']);
});

test('an output with a built-in routing policy passes the framework\'s policy class, after what the policy sees', async () => {
  const relay = await exampleDesign('relay');
  const result = await printed(relay, unitNamed(relay, 'Receiver'));
  const declaration = '  readonly dispatch: Output<Frame> = Output(this, { routing: new RoundRobin() });';
  assert.deepEqual(linesOf(result, 'output:Receiver.dispatch'), ['  // routing sees receiver state as it is', declaration]);
  assert.ok(result.lines[textLines(result).indexOf(declaration)].links.some(link => link.concept === 'policy:round-robin'));
});

test('an inline routing policy is a class of the design that fills the framework\'s policy interface', async () => {
  const model = await exampleModel('relay');
  model.types[0].routes = [{ output: 'dispatch', weights: { 'decoder1.decode': 2, 'decoder2.decode': 1 },
    policy: { version: 1, steps: [{ op: 'filter', field: 'eligible' }, { op: 'random', weight: 'weight' }] } }];
  const relay = await design(model, false);
  assert.deepEqual(linesOf(await printed(relay, unitNamed(relay, 'Receiver')), 'output:Receiver.dispatch'),
    ['  readonly dispatch: Output<Frame> = Output(this, { routing: new ReceiverDispatchPolicy() });']);
  const wiring = textLines(await printed(relay, wiringOf(relay)));
  assert.ok(wiring.includes('  receiver.dispatch.connect(Dispatch, decoder1.onDecode, { weight: 2 });  // crosses Antenna to Compute'),
    wiring.join('\n'));
  assert.equal((await printed(relay, relay.units.find(unit => unit.kind === 'policy-class'))).text, [
    'class ReceiverDispatchPolicy extends RoutingPolicy {',
    '  choose(receivers: Input[], item: unknown): Input | null {',
    '    // keep the eligible receivers',
    '    // take one at random, as likely as its weight',
    '    return null;',
    '  }',
    '}',
  ].join('\n'));
});

test('a class whose role has a base class extends it, and the class line names the role and its style', async () => {
  const pipeline = await design({ ...await exampleModel('pipeline'),
    styleClaims: [{ id: 'pipeline', profile: 'pipes-and-filters', roles: { filter: ['inspect', 'pack'] } }] });
  const result = await printed(pipeline, unitNamed(pipeline, 'Stage'));
  assert.equal(textLines(result)[0], 'class Stage extends Filter {  // role filter in Pipes and filters');
  assert.deepEqual(result.lines[0].links.map(link => link.concept), ['role:pipes-and-filters/filter']);

  const comments = textLines(await printed(pipeline, pipeline.units.find(unit => unit.kind === 'comment-block')));
  assert.equal(comments[0], '// style claim pipeline: Pipes and filters');
  assert.ok(comments.every(line => line === '' || line.startsWith('//')), comments.join('\n'));
  assert.ok(comments.includes('// role filter: base class Filter, extended by Stage'), comments.join('\n'));
  assert.ok(comments.includes('//   Filter binds its outputs only over Queued or Pipe — holds in the code'), comments.join('\n'));
});

test('the lines a tactic adds or changes carry its mark, with the effective values', async () => {
  const { tacticRequestFor } = await tactics;
  const { inspectArchitecture, planTactic } = await engine;
  let model = { ...await exampleModel('relay'), tacticApplications: [] };
  for (const [tactic, id] of [['replicate-and-distribute', 'alerts'], ['increase-waiting-capacity', 'archive']]) {
    const item = { kind: 'instance', record: model.instances.find(instance => instance.id === id) };
    model = planTactic(model, tacticRequestFor(tactic, item, inspectArchitecture(model)).request).after;
  }
  const relay = await design(model);
  const lines = textLines(await printed(relay, wiringOf(relay)));
  assert.ok(lines.includes('  const alertsReplica = platform.host("Antenna").run(new AlertReceiver(), { queue: 16 });  // added by tactic-1'),
    lines.join('\n'));
  assert.ok(lines.includes('  const archive = platform.host("Operations").run(new Archive(), { queue: 32 });  // changed by tactic-2'));
  assert.ok(lines.includes('  forwarder.alert.connect(Dispatch, alertsReplica.onNotify, { delayMs: 10 });'
    + '  // added by tactic-1, crosses Operations to Antenna'), lines.join('\n'));
});


test('an occurrence named console never shadows the global console the framework reports through', async () => {
  const notifications = await exampleDesign('notifications');
  const wiring = textLines(await printed(notifications, notifications.units.find(unit => unit.kind === 'wiring')));
  assert.ok(wiring.some(line => line.includes('const console2 = ')), wiring.join('\n'));
  assert.ok(!wiring.some(line => /\bconst console =/.test(line)), wiring.join('\n'));
});
