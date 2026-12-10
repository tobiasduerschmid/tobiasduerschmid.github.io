// C++ in the Code view: the printer writes each code-model unit in C++'s own idiom with a line map. The C++ framework
// is checked with every language's in architecture-studio-code-framework.test.js, and the printed code of every example
// compiles and builds in architecture-studio-code-execution.test.js; the tests here that compile designs no example
// has (`c++`, or $CXX) skip with a notice without a compiler.
const assert = require('node:assert/strict');
const test = require('node:test');

const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const naming = import('../../js/architecture-studio/code-printers/naming.mjs');
const codeModel = import('../../js/architecture-studio/code-model.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const models = import('../../js/architecture-studio/model.mjs');
const tactics = import('../../js/architecture-studio/tactic-catalog.mjs');
const runners = require('./architecture-studio-code-runners/index.js');

async function exampleModel(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

async function design(model, inspect = true) {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  return buildCodeModel(model, inspect ? inspectArchitecture(model) : null);
}

const exampleDesign = async id => design(await exampleModel(id));

async function draftDesign(types) {
  const { blankModel } = await models;
  return design({ ...blankModel(), types }, false);
}

const unitNamed = (codeDesign, name) => codeDesign.units.find(unit => unit.name === name);
const wiringOf = codeDesign => codeDesign.units.find(unit => unit.kind === 'wiring');

async function printed(codeDesign, unit) {
  const { codeNames, printUnit } = await printers;
  return printUnit('cpp', unit, { naming: codeNames('cpp', codeDesign) });
}

const textLines = ({ text }) => text.split('\n');
const linesOf = (result, id) => textLines(result).filter((_, index) => result.lines[index].member === id
  || result.lines[index].part === id);

// ------------------------------------------------------------------ the language and its printer

test('C++ is offered in the Code view, after the other languages', async () => {
  const { codeLanguages } = await printers;
  assert.deepEqual(codeLanguages.at(-1), { id: 'cpp', label: 'C++' });
  assert.equal(codeLanguages[0].id, 'python');
});

test('the Decoder class reads as C++', async () => {
  const relay = await exampleDesign('relay');
  assert.equal((await printed(relay, unitNamed(relay, 'Decoder'))).text, [
    'class Decoder : public Component {',
    'public:',
    '    Output<Frame> decoded{this};',
    '',
    '    void on_decode(const Frame& frame) {',
    '        // works 820 ms, then emits decoded',
    '        decoded.send(frame);',
    '    }',
    '};',
  ].join('\n'));
});

test('states are an enum class, a handler is guarded by its state and request class, and a timer is scheduled', async () => {
  const pulse = id => ({ id, event: 'Pulse' });
  const echo = await draftDesign([{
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
  assert.equal((await printed(echo, echo.units[0])).text, [
    'enum class EchoState {',
    '    Ready,',
    '    Asleep,',
    '};',
    '',
    'class Echo : public Component {',
    'public:',
    '    Output<Pulse> out{this};',
    '    Output<Alarm> alarm{this};',
    '    EchoState state = EchoState::Ready;',
    '',
    '    void on_in(const Pulse& pulse) {',
    '        // the first handler whose guard holds takes the item',
    '        if (state == EchoState::Ready && pulse.request_class == "Priority") {',
    '            // works 1 ms, then emits out and alarm, then moves to Asleep, and sets a timer for wake after 5 ms',
    '            out.send(pulse);',
    '            alarm.send(Alarm{});',
    '            state = EchoState::Asleep;',
    '            after(5, &Echo::on_wake);',
    '        } else {',
    '            // works 2 ms, then emits out',
    '            out.send(pulse);',
    '        }',
    '    }',
    '',
    '    void on_wake(const Pulse& /*pulse*/) {',
    '        // works 0 ms and ends the path, then moves to Ready',
    '        state = EchoState::Ready;',
    '    }',
    '};',
  ].join('\n'));
});

test('weighted outcomes are alternative comments, and only what every alternative sends is code', async () => {
  const relay = await exampleDesign('relay');
  const result = await printed(relay, unitNamed(relay, 'Forwarder'));
  assert.deepEqual(linesOf(result, 'handler:Forwarder#0'), [
    '        // 80%: works 0 ms, then emits save',
    '        // 20%: works 0 ms, then emits alert and save',
    '        save.send(frame);',
  ]);
});

test('a handler with no outcome and an unhandled input still print as a legal class', async () => {
  const idle = await draftDesign([{
    id: 'Idle', inputs: [{ id: 'poke', event: 'Poke' }, { id: 'hear', event: 'Sound' }], outputs: [],
    handlers: [{ input: 'poke', outcomes: [] }],
  }]);
  assert.equal((await printed(idle, idle.units[0])).text, [
    'class Idle : public Component {',
    'public:',
    // A stub that does not use its item keeps its name in a comment.
    '    void on_poke(const Poke& /*poke*/) {',
    '        // has no outcome yet',
    '    }',
    '',
    '    // receives Sound on hear and has no handler',
    '};',
  ].join('\n'));
});

test('keywords and names that collide after conversion print as distinct legal C++ names', async () => {
  const { names } = await naming;
  const cpp = names('cpp');
  const gate = await draftDesign([{
    id: 'Gate', inputs: [{ id: 'class', event: 'Item' }],
    outputs: ['class', 'delete', 'done', 'Done', 'state'].map(id => ({ id, event: 'Item' })), states: ['Open'], initialState: 'Open',
    handlers: [{ input: 'class', outcomes: [{ probability: 1, durationMs: 0, emit: ['done', 'Done'] }] }],
  }]);
  const [unit] = gate.units;
  const result = await printed(gate, unit);
  const declared = unit.members.filter(member => member.kind === 'output')
    .map(member => /Output<\w+> (\w+)\{/.exec(linesOf(result, member.id)[0])[1]);
  // `state` is the member that holds the current state, so the output takes a name of its own.
  assert.deepEqual(declared, ['class_', 'delete_', 'done', 'done2', 'state2']);
  // `Item` is also a type of the framework, but the design's namespace keeps its own name; the parameter keeps `item`.
  assert.match(result.text, /void on_class\(const Item& item\) \{\n {8}\/\/ works 0 ms, then emits done and Done\n {8}done\.send\(item\);\n {8}done2\.send\(item\);/);
  assert.equal(cpp.memberName('sheetFact'), 'sheet_fact');
  assert.equal(cpp.handlerName('valueA'), 'on_value_a');
  assert.equal(cpp.typeName('alert_receiver'), 'AlertReceiver');
  assert.equal(cpp.memberName('std'), 'std_', 'a member named std would hide the standard namespace');
  assert.equal(cpp.memberName('int'), 'int_');
  assert.equal(cpp.constantName('ready'), 'Ready');
});

test('a handler\'s parameter never hides a member of its class', async () => {
  const relay = await draftDesign([{
    id: 'Relay', inputs: [{ id: 'take', event: 'Frame' }], outputs: [{ id: 'frame', event: 'Frame' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 0, emit: ['frame'] }] }],
  }]);
  const result = await printed(relay, relay.units[0]);
  assert.deepEqual(linesOf(result, 'input:Relay.take').slice(0, 1), ['    void on_take(const Frame& frame2) {']);
  assert.ok(textLines(result).includes('        frame.send(frame2);'), result.text);
});

test('a line that exists because of a tactic ends with its origin mark', async () => {
  const relay = structuredClone(await exampleDesign('relay'));
  const decoder = unitNamed(relay, 'Decoder');
  const handler = decoder.members.find(member => member.kind === 'handler');
  handler.origin = { kind: 'tactic', id: 'tactic-1', change: 'added' };
  const result = await printed(relay, decoder);
  // The only handler of a port is its method, so the method's line carries the handler's mark.
  const [declaration] = linesOf(result, 'input:Decoder.decode').filter(line => !line.includes('Input<'));
  const body = linesOf(result, handler.id);
  assert.match(declaration, /\{ {2}\/\/ added by tactic-1$/);
  for (const line of body) assert.doesNotMatch(line, /tactic-1/);
});

// Wiring.

test('the relay system is a function that runs each component on its host and connects its outputs', async () => {
  const relay = await exampleDesign('relay');
  const result = await printed(relay, wiringOf(relay));
  const lines = textLines(result);
  assert.equal(lines[0], 'void build_system(Platform& platform) {');
  assert.equal(lines[1], '    // experiment: 23,000 ms simulated, 8 runs, seed 17');
  assert.deepEqual(linesOf(result, 'instance:decoder1'), ['    auto& decoder1 = platform.host("Compute").run<Decoder>(/* queue */ 16);']);
  assert.deepEqual(linesOf(result, 'connection:dispatch1'),
    ['    receiver.dispatch.connect<Dispatch>(port(decoder1, &Decoder::on_decode));  // crosses Antenna to Compute']);
  assert.deepEqual(linesOf(result, 'connection:live-alert'),
    ['    forwarder.alert.connect<Queued>(port(alerts, &AlertReceiver::on_notify), {.delay_ms = 10});']);
  const dispatch = lines.indexOf('    receiver.dispatch.connect<Dispatch>(port(decoder1, &Decoder::on_decode));  // crosses Antenna to Compute');
  assert.equal(lines[dispatch - 1], '    // over network link ground-ingest: 2 ms, 100 Mbps');
  assert.equal(lines.at(-1), '}');
  assert.deepEqual(result.lines[dispatch].links.map(link => link.target ?? link.concept), [
    { kind: 'instance', id: 'receiver' }, { kind: 'output', id: 'Receiver.dispatch' }, 'line:dispatch',
    { kind: 'instance', id: 'decoder1' }, { kind: 'input', id: 'Decoder.decode' },
  ]);
});

test('an assembly definition is a class that creates its members in its constructor and binds them', async () => {
  const nested = await exampleDesign('nested');
  const link = nested.units.find(unit => unit.kind === 'assembly-class' && unit.name === 'Link');
  assert.equal((await printed(nested, link)).text, [
    'class Link : public Component {',
    'public:',
    '    explicit Link(Host& processor)',
    '        : marker(processor.run<Stamp>(/* queue */ 16)),',
    '          inner(/* processor */ processor) {',
    '        inner.finish.connect<Queued>(port(marker, &Stamp::on_take));',
    '    }',
    '',
    // The example's claims scoped to its occurrences give these members their roles inside the class.
    '    Stamp& marker;  // role sink in Pipes and filters',
    '    Leaf inner;  // role filter in Pipes and filters',
    '',
    '    Input entry = inner.start;',
    '    Output<Parcel>& exit = marker.done;',
    '};',
  ].join('\n'));
  const wiring = textLines(await printed(nested, wiringOf(nested)));
  assert.ok(wiring.includes('    auto& left = platform.make<Link>(/* processor */ platform.host("physical"));'), wiring.join('\n'));
  assert.ok(wiring.includes('    left.exit.connect<Queued>(right.entry);'), wiring.join('\n'));
});

test('a connector instance is made from its class with its settings, and each attachment binds one role', async () => {
  const notifications = await exampleDesign('notifications');
  const result = await printed(notifications, wiringOf(notifications));
  assert.deepEqual(linesOf(result, 'connector:notifications'), ['    auto& notifications = platform.make<PublishSubscribe>('
    + 'Settings{.delay_ms = 3, .roles = {{"publisher", "publish"}, {"subscriber", "deliver"}}});']);
  assert.deepEqual(linesOf(result, 'attachment:notifications#0'), ['    notifications.role("publish").attach(publisher.sent);']);
  const urgent = '    notifications.role("deliver").attach(port(alerts, &Subscriber::on_receive), /* match */ "urgent");';
  assert.deepEqual(linesOf(result, 'attachment:notifications#2'), [urgent]);
  assert.deepEqual(result.lines[textLines(result).indexOf(urgent)].links.map(link => link.target ?? link.concept), [
    { kind: 'connector', id: 'notifications' }, { kind: 'role', id: 'NoticeChannel.deliver' },
    { kind: 'instance', id: 'alerts' }, { kind: 'input', id: 'Subscriber.receive' },
  ]);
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
  const channel = await customizedChannel();
  const unit = channel.units.find(item => item.kind === 'connector-class');
  const result = await printed(channel, unit);
  assert.equal(result.text, [
    'class NoticeChannel : public Connector {',
    'public:',
    '    explicit NoticeChannel(const Settings& settings = {})',
    '        : Connector({',
    '            .distribute = Distribute({.to = "matching"}),',
    '            .receiver = Buffer({.scope = "receiver", .capacity = 4, .when_full = "block"}),',
    '            .transfer = Transfer({.delay_ms = 3}),',
    '            .deliver = Deliver({.when_busy = "wait"}),',
    '        }, settings) {',
    '        offers("publish", Direction::input);',
    '        offers("deliver", Direction::output);',
    '    }',
    '};',
  ].join('\n'));
  assert.deepEqual(linesOf(result, 'connector-element:NoticeChannel.receiver'),
    ['            .receiver = Buffer({.scope = "receiver", .capacity = 4, .when_full = "block"}),']);
  assert.deepEqual(linesOf(await printed(channel, wiringOf(channel)), 'connector:notifications'),
    ['    auto& notifications = platform.make<NoticeChannel>();']);
});

test('reply roles of a customized call–return type say their phase, and a keyword role keeps its C++ spelling', async () => {
  const { blankModel } = await models;
  const role = (id, direction, phase) => ({ id, direction, event: 'Ask', phase });
  const lookup = await design({ ...blankModel(), connectorTypes: [{ id: 'Lookup', kind: 'call-return', roles: [
    role('ask', 'input', 'request'), role('serve', 'output', 'request'), role('answer', 'input', 'reply'),
    role('return', 'output', 'reply')], elements: [{ element: 'distribute', to: 'all' }, { element: 'transfer', delayMs: 2 },
    { element: 'deliver', whenBusy: 'reject' }, { element: 'reply', timeoutMs: 300, replyDelayMs: 0, callerWaits: false }] }] }, false);
  const result = await printed(lookup, lookup.units.find(unit => unit.kind === 'connector-class'));
  assert.deepEqual(textLines(result).slice(-6, -2), [
    '        offers("ask", Direction::input);',
    '        offers("serve", Direction::output);',
    // Roles are looked up by name, so a role named like a member of the framework's Connector keeps its name.
    '        offers("answer", Direction::input, Phase::reply);',
    '        offers("return_", Direction::output, Phase::reply);',
  ]);
  assert.ok(textLines(result).includes('            .reply = Reply({.timeout_ms = 300, .reply_delay_ms = 0, .caller_waits = false}),'));
});

test('a design value prints as a C++ literal', async () => {
  const { codeLiteral } = await printers;
  assert.deepEqual([false, true, 4, 'drop-newest', null].map(value => codeLiteral('cpp', value)),
    ['false', 'true', '4', '"drop-newest"', 'std::nullopt']);
});

// Routing, styles and tactics.

test('an output with a built-in routing policy passes the framework\'s policy class, after what the policy sees', async () => {
  const relay = await exampleDesign('relay');
  const result = await printed(relay, unitNamed(relay, 'Receiver'));
  assert.deepEqual(linesOf(result, 'output:Receiver.dispatch'), [
    '    // routing sees receiver state as it is',
    '    Output<Frame> dispatch{this, std::make_shared<RoundRobin>()};',
  ]);
});

test('an inline routing policy is a class of the design, and each weight is on its binding', async () => {
  const model = await exampleModel('relay');
  model.types[0].routes = [{ output: 'dispatch', weights: { 'decoder1.decode': 2, 'decoder2.decode': 1 },
    policy: { version: 1, steps: [{ op: 'filter', field: 'eligible' }, { op: 'random', weight: 'weight' }] } }];
  const relay = await design(model, false);
  assert.deepEqual(linesOf(await printed(relay, unitNamed(relay, 'Receiver')), 'output:Receiver.dispatch'),
    ['    Output<Frame> dispatch{this, std::make_shared<ReceiverDispatchPolicy>()};']);
  const wiring = textLines(await printed(relay, wiringOf(relay)));
  assert.ok(wiring.some(line => line.startsWith('    receiver.dispatch.connect<Dispatch>(port(decoder1, &Decoder::on_decode), {.weight = 2});')),
    wiring.join('\n'));
  assert.equal((await printed(relay, relay.units.find(unit => unit.kind === 'policy-class'))).text, [
    'class ReceiverDispatchPolicy : public RoutingPolicy {',
    'public:',
    '    const Input* choose(const std::vector<const Input*>& /*receivers*/, const Event& /*item*/) override {',
    '        // keep the eligible receivers',
    '        // take one at random, as likely as its weight',
    '        return nullptr;',
    '    }',
    '};',
  ].join('\n'));
});

test('a class whose role has a base class extends it', async () => {
  const pipeline = await design({ ...await exampleModel('pipeline'),
    styleClaims: [{ id: 'pipeline', profile: 'pipes-and-filters', roles: { filter: ['inspect', 'pack'] } }] });
  const stage = await printed(pipeline, unitNamed(pipeline, 'Stage'));
  assert.equal(textLines(stage)[0], 'class Stage : public Filter {  // role filter in Pipes and filters');
  assert.deepEqual(stage.lines[0].links.map(link => link.concept), ['role:pipes-and-filters/filter']);
});

test('a style claim prints as a block of comments', async () => {
  const pipeline = await design({ ...await exampleModel('pipeline'),
    styleClaims: [{ id: 'pipeline', profile: 'pipes-and-filters', roles: { filter: ['inspect', 'pack'] } }] });
  const lines = textLines(await printed(pipeline, pipeline.units.find(unit => unit.kind === 'comment-block')));
  assert.equal(lines[0], '// style claim pipeline: Pipes and filters');
  assert.ok(lines.every(line => line === '' || line.startsWith('//')), lines.join('\n'));
  assert.ok(lines.includes('// role filter: base class Filter, extended by Stage'), lines.join('\n'));
  assert.ok(lines.includes('//   Filter binds its outputs only over Queued or Pipe — holds in the code'), lines.join('\n'));
});

test('the lines a tactic adds or changes carry its mark', async () => {
  const { tacticRequestFor } = await tactics;
  const { inspectArchitecture, planTactic } = await engine;
  let model = { ...await exampleModel('relay'), tacticApplications: [] };
  for (const [tactic, id] of [['replicate-and-distribute', 'alerts'], ['increase-waiting-capacity', 'archive']]) {
    const item = { kind: 'instance', record: model.instances.find(instance => instance.id === id) };
    model = planTactic(model, tacticRequestFor(tactic, item, inspectArchitecture(model)).request).after;
  }
  const lines = textLines(await printed(await design(model), wiringOf(await design(model))));
  assert.ok(lines.includes('    auto& alerts_replica = platform.host("Antenna").run<AlertReceiver>(/* queue */ 16);  // added by tactic-1'), lines.join('\n'));
  assert.ok(lines.includes('    auto& archive = platform.host("Operations").run<Archive>(/* queue */ 32);  // changed by tactic-2'), lines.join('\n'));
  assert.ok(lines.includes('    forwarder.alert.connect<Dispatch>(port(alerts_replica, &AlertReceiver::on_notify), {.delay_ms = 10});'
    + '  // added by tactic-1, crosses Operations to Antenna'), lines.join('\n'));
});

// ------------------------------------------------------------------ the design's code compiles and builds

/** Builds each of `found` with the C++ runner; it fails when one does not compile or build. */
async function assertBuilds(found) {
  assert.deepEqual(await runners.cpp.build(found), {});
}

/** An assembly that holds a connector and two components it attaches to it, used once in the system. */
async function boxedFeed() {
  const { blankModel } = await models;
  const pass = { id: 'Pass', inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'give', event: 'Item' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['give'] }] }] };
  return { ...blankModel(), types: [pass],
    hosts: [{ id: 'Rack', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 }],
    connectorTypes: [{ id: 'Feed', kind: 'broadcast', roles: [{ id: 'in', direction: 'input', event: 'Item' },
      { id: 'out', direction: 'output', event: 'Item' }] }],
    assemblyLibrary: [{ id: 'Box', label: 'Box', kind: 'component', hostRoles: ['processor'],
      inputs: [{ id: 'entry', event: 'Item', to: 'source.take' }], outputs: [{ id: 'exit', event: 'Item', from: 'sink.give' }],
      instances: ['source', 'sink'].map(id => ({ id, type: 'Pass', host: 'processor', queue: 2 })),
      connectorInstances: [{ id: 'feed', type: 'Feed', settings: { delayMs: 4 },
        attachments: [{ role: 'in', endpoint: 'source.give' }, { role: 'out', endpoint: 'sink.take' }] }],
      connections: [] }],
    assemblies: [{ id: 'box', definition: 'Box', hosts: { processor: 'Rack' } }] };
}

test('an assembly that holds a connector makes it in its constructor, attaches its members, and compiles', async t => {
  const model = await boxedFeed();
  const codeDesign = await design(model);
  assert.equal((await printed(codeDesign, codeDesign.units.find(unit => unit.kind === 'assembly-class'))).text, [
    'class Box : public Component {',
    'public:',
    '    explicit Box(Host& processor)',
    '        : source(processor.run<Pass>(/* queue */ 2)),',
    '          sink(processor.run<Pass>(/* queue */ 2)),',
    '          feed(Settings{.delay_ms = 4, .roles = {{"sender", "in"}, {"receiver", "out"}}}) {',
    '        feed.role("in").attach(source.give);',
    '        feed.role("out").attach(port(sink, &Pass::on_take));',
    '    }',
    '',
    '    Pass& source;',
    '    Pass& sink;',
    '    Broadcast feed;',
    '',
    '    Input entry = port(source, &Pass::on_take);',
    '    Output<Item>& exit = sink.give;',
    '};',
  ].join('\n'));
  if (runners.cpp.missing()) {
    t.skip(`${runners.cpp.missing()}, so the design's code was not compiled`);
    return;
  }
  await assertBuilds([{ name: 'boxed feed', model }]);
});

test('names that are standard macros print as other names, and the design still compiles', async t => {
  const { blankModel } = await models;
  const model = { ...blankModel(),
    types: [{ id: 'INFINITY', inputs: [{ id: 'assert', event: 'NAN' }], outputs: [{ id: 'errno', event: 'NAN' }],
      states: ['BUFSIZ', 'ERANGE'], initialState: 'BUFSIZ',
      handlers: [{ input: 'assert', state: 'BUFSIZ', outcomes: [{ probability: 1, durationMs: 1, emit: ['errno'], nextState: 'ERANGE' }] }] }],
    hosts: [{ id: 'EOF', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 }],
    instances: [{ id: 'NULL', type: 'INFINITY', host: 'EOF', queue: 1 }, { id: 'va_arg', type: 'INFINITY', host: 'EOF', queue: 1 }],
    connections: [{ id: 'stdin', from: 'NULL.errno', to: 'va_arg.assert', mode: 'queue', delayMs: 0 }] };
  const codeDesign = await design(model, false);
  const lines = textLines(await printed(codeDesign, codeDesign.units[0]));
  assert.deepEqual(lines.slice(0, 4), ['enum class InfinityState {', '    Bufsiz,', '    Erange,', '};']);
  assert.ok(lines.includes('class Infinity : public Component {'), lines.join('\n'));
  assert.ok(lines.includes('    Output<Nan> errno_{this};'), lines.join('\n'));
  assert.ok(lines.includes('    void on_assert(const Nan& nan) {'), lines.join('\n'));
  const wiring = textLines(await printed(codeDesign, wiringOf(codeDesign)));
  assert.ok(wiring.includes('    null.errno_.connect<Queued>(port(va_arg_, &Infinity::on_assert));'), wiring.join('\n'));
  if (runners.cpp.missing()) {
    t.skip(`${runners.cpp.missing()}, so the design's code was not compiled`);
    return;
  }
  await assertBuilds([{ name: 'macro names', model }]);
});

test('a catalog role the design\'s code writes otherwise is registered under that name, so its attachment finds it', async t => {
  const { blankModel } = await models;
  const ask = { id: 'Ask', inputs: [{ id: 'reply', event: 'Note' }], outputs: [{ id: 'ask', event: 'Note' }],
    handlers: [{ input: 'reply', outcomes: [{ probability: 1, durationMs: 0, emit: [] }] }] };
  const answer = { id: 'Answer', inputs: [{ id: 'take', event: 'Note' }], outputs: [{ id: 'give', event: 'Note' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['give'] }] }] };
  const role = (id, direction, phase) => ({ id, direction, event: 'Note', phase });
  const model = { ...blankModel(), types: [ask, answer],
    hosts: [{ id: 'Box', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 }],
    instances: [{ id: 'asker', type: 'Ask', host: 'Box', queue: 1 }, { id: 'answerer', type: 'Answer', host: 'Box', queue: 1 }],
    connectorTypes: [{ id: 'Lookup', kind: 'call-return', roles: [role('caller', 'input', 'request'),
      role('callee', 'output', 'request'), role('response', 'input', 'reply'), role('return', 'output', 'reply')] }],
    connectorInstances: [{ id: 'lookup', type: 'Lookup', attachments: [{ role: 'caller', endpoint: 'asker.ask' },
      { role: 'callee', endpoint: 'answerer.take' }, { role: 'response', endpoint: 'answerer.give' },
      { role: 'return', endpoint: 'asker.reply' }] }] };
  const codeDesign = await design(model, false);
  const result = await printed(codeDesign, wiringOf(codeDesign));
  assert.deepEqual(linesOf(result, 'connector:lookup'),
    ['    auto& lookup = platform.make<CallReturn>(Settings{.roles = {{"return", "return_"}}});']);
  assert.deepEqual(linesOf(result, 'attachment:lookup#3'), ['    lookup.role("return_").attach(port(asker, &Ask::on_reply));']);
  if (runners.cpp.missing()) {
    t.skip(`${runners.cpp.missing()}, so the design's code was not compiled`);
    return;
  }
  await assertBuilds([{ name: 'keyword role', model }]);
});

test('a line is only one of the three line modes: connect refuses any other class when the code compiles', async t => {
  const { spawnSync } = require('node:child_process');
  const path = require('node:path');
  if (runners.cpp.missing()) {
    t.skip(`${runners.cpp.missing()}, so the framework was not compiled`);
    return;
  }
  const source = ['#include "studio_framework.hpp"', 'using namespace studio;',
    'struct Reader : Component { void on_take(const Event&) {} };',
    'int main() { Reader reader; Output<Event> output; output.connect<Pipe>(port(reader, &Reader::on_take)); }'].join('\n');
  const compiled = spawnSync(process.env.CXX || 'c++', ['-std=c++20', '-fsyntax-only', '-x', 'c++', '-I',
    path.resolve(__dirname, '../../js/architecture-studio/code-frameworks/cpp'), '-'], { input: source, encoding: 'utf8' });
  assert.notEqual(compiled.status, 0);
  assert.match(compiled.stderr, /connect takes a line: Queued, BlockingCall or Dispatch/);
});

test('a send that passes its item on when it is the output\'s type sends a subtype as it is, and a new event otherwise', async t => {
  const { replyTypesDesign } = require('./helpers/architecture-studio-reply-types.js');
  const model = replyTypesDesign();
  // The gateway takes any Reply and sends on an output that carries Failed: a TimedOut is a Failed, a Stored is not.
  model.types.find(type => type.id === 'Gateway').outputs = [{ id: 'done', event: 'Failed' }];
  if (runners.cpp.missing()) {
    t.skip(`${runners.cpp.missing()}, so the design's code was not compiled`);
    return;
  }
  const output = await runners.cpp.run(model, `
/** Records the event type of each item it takes. */
class Probe : public studio::Component {
public:
    void on_take(const design0::Failed& item) {
        std::scoped_lock lock(mutex_);
        taken_.push_back(dynamic_cast<const design0::TimedOut*>(&item) ? "TimedOut" : typeid(item) == typeid(design0::Failed) ? "Failed" : "other");
    }
    std::vector<std::string> taken() const {
        std::scoped_lock lock(mutex_);
        return taken_;
    }

private:
    mutable std::mutex mutex_;
    std::vector<std::string> taken_;
};

int main() {
    design0::Gateway gateway;
    Probe probe;
    probe.waiting_places = 2;  // room for both items, so the line rejects neither
    gateway.done.connect<studio::Queued>(studio::port(probe, &Probe::on_take));
    gateway.admit(studio::port(gateway, &design0::Gateway::on_result), std::make_shared<design0::TimedOut>()).get();
    gateway.admit(studio::port(gateway, &design0::Gateway::on_result), std::make_shared<design0::Stored>()).get();
    for (int tries = 0; probe.taken().size() < 2 && tries < 500; ++tries) std::this_thread::sleep_for(std::chrono::milliseconds(10));
    for (const auto& type : probe.taken()) std::printf("%s\\n", type.c_str());
    gateway.stop();
    probe.stop();
}
`);
  assert.deepEqual(output.split('\n').filter(Boolean).sort(), ['Failed', 'TimedOut']);
});

test('a design name that the declaration of an event type would take, such as FailedDeclared beside Failed, still compiles', async t => {
  const { replyTypesDesign } = require('./helpers/architecture-studio-reply-types.js');
  const model = replyTypesDesign();
  // A component type and an event type named as the declarations of Failed and TimedOut would be.
  model.types.find(type => type.id === 'Gateway').id = 'FailedDeclared';
  model.instances.find(instance => instance.type === 'Gateway').type = 'FailedDeclared';
  model.eventTypes.push({ id: 'TimedOutDeclared', parents: ['Reply'] });
  const codeDesign = await design(model);
  const declarations = codeDesign.units.filter(unit => unit.kind === 'event-type');
  const lines = (await Promise.all(declarations.map(unit => printed(codeDesign, unit)))).flatMap(textLines);
  assert.ok(lines.includes('struct TimedOutDeclared : virtual Reply {};'), lines.join('\n'));
  if (runners.cpp.missing()) {
    t.skip(`${runners.cpp.missing()}, so the design's code was not compiled`);
    return;
  }
  await assertBuilds([{ name: 'declaration names', model }]);
});
