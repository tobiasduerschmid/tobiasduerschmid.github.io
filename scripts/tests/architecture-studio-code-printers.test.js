// The printers turn code-model units into text in each language's own idiom, with a line map that says for every
// line which member it belongs to, why it exists (its origin), and where the names of other elements are links.
// Names come from one naming table per design and language, so they stay distinct across the whole design.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const naming = import('../../js/architecture-studio/code-printers/naming.mjs');
const codeModel = import('../../js/architecture-studio/code-model.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const models = import('../../js/architecture-studio/model.mjs');

const framework = import('../../js/architecture-studio/code-framework.mjs');

/** The framework class of a concept, as every language's framework names it (a test pins the names to the files). */
let conceptName;
test.before(async () => {
  const { frameworkClassNames } = await framework;
  conceptName = concept => frameworkClassNames[concept];
});

async function exampleDesign(id) {
  const { studioExamples } = await examples;
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const model = structuredClone(studioExamples.find(entry => entry.id === id).model);
  return buildCodeModel(model, inspectArchitecture(model));
}

async function draftDesign(types) {
  const { blankModel } = await models;
  const { buildCodeModel } = await codeModel;
  return buildCodeModel({ ...blankModel(), types }, null);
}

const unitNamed = (design, name) => design.units.find(unit => unit.name === name);

/** Prints one unit of a design with the design's naming table. */
async function printed(language, design, unit) {
  const { codeNames, printUnit } = await printers;
  return printUnit(language, unit, { naming: codeNames(language, design) });
}

const textLines = ({ text }) => text.split('\n');
const linesOf = (result, id) => textLines(result).filter((_, index) => result.lines[index].member === id
  || result.lines[index].part === id);

test('Python is the first language', async () => {
  const { codeLanguages } = await printers;
  assert.deepEqual(codeLanguages[0], { id: 'python', label: 'Python' });
});

test('the Decoder class reads as Python', async () => {
  const design = await exampleDesign('relay');
  assert.equal((await printed('python', design, unitNamed(design, 'Decoder'))).text, [
    'class Decoder(Component):',
    '    def __init__(self) -> None:',
    '        super().__init__()',
    '        self.decoded: Output[Frame] = Output(self)',
    '',
    '    async def on_decode(self, frame: Frame) -> None:',
    '        # works 820 ms, then emits decoded',
    '        await self.decoded.send(frame)',
  ].join('\n'));
});

test('states are an Enum, a handler is guarded by its state and request class, and a timer is scheduled', async () => {
  const pulse = id => ({ id, event: 'Pulse' });
  const design = await draftDesign([{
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
  assert.equal((await printed('python', design, design.units[0])).text, [
    'class EchoState(Enum):',
    '    READY = "Ready"',
    '    ASLEEP = "Asleep"',
    '',
    '',
    'class Echo(Component):',
    '    def __init__(self) -> None:',
    '        super().__init__()',
    '        self.out: Output[Pulse] = Output(self)',
    '        self.alarm: Output[Alarm] = Output(self)',
    '        self.state = EchoState.READY',
    '',
    '    async def on_in(self, pulse: Pulse) -> None:',
    '        # the first handler whose guard holds takes the item',
    '        if self.state is EchoState.READY and pulse.request_class == "Priority":',
    '            # works 1 ms, then emits out and alarm, then moves to Asleep, and sets a timer for wake after 5 ms',
    '            await self.out.send(pulse)',
    '            await self.alarm.send(Alarm(...))',
    '            self.state = EchoState.ASLEEP',
    '            self.after(5, self.on_wake)',
    '        else:',
    '            # works 2 ms, then emits out',
    '            await self.out.send(pulse)',
    '',
    '    async def on_wake(self, pulse: Pulse) -> None:',
    '        # works 0 ms and ends the path, then moves to Ready',
    '        self.state = EchoState.READY',
  ].join('\n'));
});

test('weighted outcomes are alternative comments, and only what every alternative sends is code', async () => {
  const design = await exampleDesign('relay');
  const result = await printed('python', design, unitNamed(design, 'Forwarder'));
  assert.deepEqual(linesOf(result, 'handler:Forwarder#0'), [
    '        # 80%: works 0 ms, then emits save',
    '        # 20%: works 0 ms, then emits alert and save',
    '        await self.save.send(frame)',
  ]);
  assert.deepEqual(linesOf(result, 'input:Forwarder.forward'), ['    async def on_forward(self, frame: Frame) -> None:']);
  assert.deepEqual(linesOf(result, 'outcome:Forwarder#0/1'), ['        # 20%: works 0 ms, then emits alert and save']);
});

test('a handler with no outcome and an unhandled input still print as legal Python', async () => {
  const design = await draftDesign([{
    id: 'Idle', inputs: [{ id: 'poke', event: 'Poke' }, { id: 'hear', event: 'Sound' }], outputs: [],
    handlers: [{ input: 'poke', outcomes: [] }],
  }]);
  assert.equal((await printed('python', design, design.units[0])).text, [
    'class Idle(Component):',
    '    async def on_poke(self, poke: Poke) -> None:',
    '        # has no outcome yet',
    '        pass',
    '',
    '    # receives Sound on hear and has no handler',
  ].join('\n'));
});

test('a timer for an input that no handler handles is a comment, not a call to an undeclared method', async () => {
  const design = await draftDesign([{
    id: 'Clock', inputs: [{ id: 'tick', event: 'Tick' }, { id: 'wake', event: 'Tick' }],
    outputs: [{ id: 'on_wake', event: 'Tick' }],
    handlers: [{ input: 'tick', outcomes: [{ probability: 1, durationMs: 0, emit: [],
      timers: [{ input: 'wake', delayMs: 3 }] }] }],
  }]);
  const result = await printed('python', design, design.units[0]);
  assert.doesNotMatch(result.text, /self\.after/);
  assert.deepEqual(linesOf(result, 'timer:Clock#0/0/t0'), ['        # sets a timer for wake after 3 ms, which no handler handles']);
});

/** Whether Python accepts `source` as a module (syntax only); null when no python3 is installed. */
function pythonSyntaxError(source) {
  const run = spawnSync('python3', ['-c', 'import sys; compile(sys.stdin.read(), "unit.py", "exec")'], { input: source });
  if (run.error) return null;
  return run.status === 0 ? '' : run.stderr.toString();
}

test('a handler whose only effect is a timer for an unhandled input still has a legal body', async t => {
  const design = await draftDesign([{
    id: 'Clock', inputs: [{ id: 'tick', event: 'Tick' }, { id: 'wake', event: 'Tick' }], outputs: [],
    handlers: [{ input: 'tick', outcomes: [{ probability: 1, durationMs: 0, emit: [],
      timers: [{ input: 'wake', delayMs: 3 }] }] }],
  }]);
  const result = await printed('python', design, design.units[0]);
  assert.equal(linesOf(result, 'handler:Clock#0').at(-1), '        pass');
  const error = pythonSyntaxError(result.text);
  if (error === null) t.skip('python3 is not installed, so the printed class was not compiled');
  else assert.equal(error, '');
});

test('a handler for an input with no declared event names a placeholder type that no class takes', async () => {
  const design = await draftDesign([
    { id: 'Event', inputs: [], outputs: [], handlers: [] },
    { id: 'Lost', inputs: [], outputs: [],
      handlers: [{ input: 'ghost', outcomes: [{ probability: 1, durationMs: 0, emit: [] }] }] },
  ]);
  const text = (await printed('python', design, unitNamed(design, 'Lost'))).text;
  assert.match(text, /async def on_ghost\(self, event: Event2\) -> None:/);
});

test('every member of every unit of every example has lines, and the line map matches the text', async () => {
  const { studioExamples } = await examples;
  const { codeLanguages } = await printers;
  for (const { id } of studioExamples) {
    const design = await exampleDesign(id);
    for (const unit of design.units) {
      for (const { id: language } of codeLanguages) {
        const result = await printed(language, design, unit);
        assert.equal(textLines(result).length, result.lines.length, `${id} ${unit.id} ${language}`);
        for (const member of unit.members) {
          assert.ok(linesOf(result, member.id).length > 0, `${id} ${member.id} ${language}`);
        }
      }
    }
  }
});

test('every link lies inside its line and covers the name the naming table gives what it leads to', async () => {
  const { studioExamples } = await examples;
  const { codeLanguages, codeNames } = await printers;
  for (const { id: language } of codeLanguages) {
    let links = 0;
    for (const { id } of studioExamples) {
      const design = await exampleDesign(id);
      const names = codeNames(language, design);
      for (const unit of design.units) {
        const result = await printed(language, design, unit);
        textLines(result).forEach((line, index) => {
          for (const link of result.lines[index].links) {
            links += 1;
            assert.ok(link.start >= 0 && link.start < link.end && link.end <= line.length, `${id} ${line}`);
            const expected = link.concept ? conceptName(link.concept) : names.targetName(link.target);
            assert.equal(line.slice(link.start, link.end), expected, `${language} ${id} ${line}`);
          }
        });
      }
    }
    assert.ok(links > 0, language);
  }
});

test('a send links to its output and a method name to the input port it is bound to', async () => {
  const design = await exampleDesign('relay');
  const result = await printed('python', design, unitNamed(design, 'Forwarder'));
  const sendIndex = textLines(result).indexOf('        await self.save.send(frame)');
  const [link] = result.lines[sendIndex].links;
  assert.deepEqual(link.target, { kind: 'output', id: 'Forwarder.save' });
  assert.equal(textLines(result)[sendIndex].slice(link.start, link.end), 'save');
  const defIndex = textLines(result).indexOf('    async def on_forward(self, frame: Frame) -> None:');
  assert.deepEqual(result.lines[defIndex].links.map(item => item.target), [{ kind: 'input', id: 'Forwarder.forward' }]);
});

test('keywords and names that collide after conversion print as distinct legal names', async () => {
  const { names } = await naming;
  const python = names('python');
  const keywords = ['class', 'in', 'def', 'None', 'True', 'pass', 'return'];
  const design = await draftDesign([{
    id: 'Gate', inputs: [{ id: 'class', event: 'Item' }],
    outputs: ['class', 'in', 'done', 'Done', 'state'].map(id => ({ id, event: 'Item' })), states: ['Open'], initialState: 'Open',
    handlers: [{ input: 'class', outcomes: [{ probability: 1, durationMs: 0, emit: ['done', 'Done'] }] }],
  }]);
  const [unit] = design.units;
  const result = await printed('python', design, unit);
  const declared = unit.members.filter(member => member.kind === 'output')
    .map(member => /self\.(\w+):/.exec(linesOf(result, member.id)[0])[1]);
  assert.deepEqual(declared, ['class_', 'in_', 'done', 'done2', 'state2']);
  for (const name of declared) assert.ok(/^[A-Za-z_]\w*$/.test(name) && !keywords.includes(name), name);
  assert.match(result.text, /await self\.done\.send\(item\)\n {8}await self\.done2\.send\(item\)/);
  assert.equal(python.typeName('none'), 'None_');
  assert.equal(python.memberName('sheetFact'), 'sheet_fact');
  assert.equal(python.handlerName('valueA'), 'on_value_a');
  assert.equal(python.typeName('alert_receiver'), 'AlertReceiver');
  assert.deepEqual(python.unique(['done', 'done', 'done2', 'done']), ['done', 'done2', 'done22', 'done3']);
});

test('two types whose names convert alike print as two distinct classes', async () => {
  const relay = (id, event) => ({ id, inputs: [{ id: 'take', event }], outputs: [],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 0, emit: [] }] }] });
  const design = await draftDesign([relay('AlertReceiver', 'Alert'), relay('alert_receiver', 'Alert')]);
  const classes = design.units.filter(unit => unit.kind === 'component-class');
  const headers = await Promise.all(classes.map(async unit => textLines(await printed('python', design, unit))[0]));
  assert.deepEqual(headers, ['class AlertReceiver(Component):', 'class AlertReceiver2(Component):']);
});

test('an event type never takes the name of a class or a state enum, and keeps a framework class\'s name', async () => {
  const handling = (id, event, extra = {}) => ({ id, inputs: [{ id: 'go', event }], outputs: [],
    handlers: [{ input: 'go', outcomes: [{ probability: 1, durationMs: 0, emit: [] }] }], ...extra });
  const design = await draftDesign([
    handling('Go', 'GoState', { states: ['Idle'], initialState: 'Idle' }),
    handling('Frame', 'Frame'),
    handling('Wrapper', 'Component'),
  ]);
  const annotation = async name => /\(self, \w+: (\w+)\)/.exec((await printed('python', design, unitNamed(design, name))).text)[1];
  const go = (await printed('python', design, unitNamed(design, 'Go'))).text;
  assert.match(go, /^class GoState\(Enum\):/);
  assert.equal(await annotation('Go'), 'GoState2');
  assert.equal(await annotation('Frame'), 'Frame2');
  assert.equal(await annotation('Wrapper'), 'Component');
});

test('a line that exists because of a tactic ends with its origin mark', async () => {
  const design = structuredClone(await exampleDesign('relay'));
  const decoder = unitNamed(design, 'Decoder');
  const handler = decoder.members.find(member => member.kind === 'handler');
  handler.origin = { kind: 'tactic', id: 'tactic-1', change: 'added' };
  const result = await printed('python', design, decoder);
  // The only handler of a port is its method, so the method's line carries the handler's mark.
  const [declaration] = linesOf(result, 'input:Decoder.decode');
  const body = linesOf(result, handler.id);
  assert.match(declaration, /# added by tactic-1$/);
  for (const line of body) assert.doesNotMatch(line, /tactic-1/);
  const index = textLines(result).indexOf(declaration);
  assert.deepEqual(result.lines[index].origin, { kind: 'tactic', id: 'tactic-1', change: 'added' });
  assert.ok(result.lines.filter(line => line.member === handler.id)
    .every(line => line.origin.kind === 'tactic'));
});

// Wiring: the system is a function and an assembly is a class; creations are assignments that state their host,
// bindings are one call per binding on the output or the connector, and crossings and carriers are comments.

const wiringOf = design => design.units.find(unit => unit.kind === 'wiring');

test('the relay system is a function that creates each component on its host and connects its outputs', async t => {
  const design = await exampleDesign('relay');
  const result = await printed('python', design, wiringOf(design));
  const lines = textLines(result);
  assert.equal(lines[0], 'def build_system(platform: Platform) -> None:');
  assert.equal(lines[1], '    # experiment: 23,000 ms simulated, 8 runs, seed 17');
  assert.deepEqual(linesOf(result, 'instance:decoder1'), ['    decoder1 = platform.host("Compute").run(Decoder(), queue=16)']);
  assert.deepEqual(linesOf(result, 'connection:dispatch1'),
    ['    receiver.dispatch.connect(Dispatch, decoder1.on_decode)  # crosses Antenna to Compute']);
  assert.deepEqual(linesOf(result, 'connection:live-alert'), ['    forwarder.alert.connect(Queued, alerts.on_notify, delay_ms=10)']);
  const dispatch = lines.indexOf('    receiver.dispatch.connect(Dispatch, decoder1.on_decode)  # crosses Antenna to Compute');
  assert.equal(lines[dispatch - 1], '    # over network link ground-ingest: 2 ms, 100 Mbps');
  assert.equal(result.lines[dispatch - 1].member, 'network-link:ground-ingest');
  assert.deepEqual(result.lines[dispatch].origin, { kind: 'crossing', from: 'Antenna', to: 'Compute' });
  const error = pythonSyntaxError(result.text);
  if (error === null) t.skip('python3 is not installed, so the printed function was not compiled');
  else assert.equal(error, '');
});

test('an assembly definition is a class that creates, binds and exposes its members on its host roles', async t => {
  const design = await exampleDesign('nested');
  const link = design.units.find(unit => unit.kind === 'assembly-class' && unit.name === 'Link');
  const result = await printed('python', design, link);
  assert.equal(result.text, [
    'class Link(Component):',
    '    def __init__(self, processor: Host) -> None:',
    '        super().__init__()',
    // The example's claims scoped to its occurrences give these members their roles inside the class.
    '        self.marker = processor.run(Stamp(), queue=16)  # role sink in Pipes and filters',
    '        self.inner = Leaf(processor=processor)  # role filter in Pipes and filters',
    '',
    '        self.inner.finish.connect(Queued, self.marker.on_take)',
    '',
    '        self.entry = self.inner.start',
    '        self.exit = self.marker.done',
  ].join('\n'));
  const wiring = textLines(await printed('python', design, wiringOf(design)));
  assert.ok(wiring.includes('    left = Link(processor=platform.host("physical"))'), wiring.join('\n'));
  assert.ok(wiring.includes('    left.exit.connect(Queued, right.entry)'), wiring.join('\n'));
  const error = pythonSyntaxError(result.text);
  if (error === null) t.skip('python3 is not installed, so the printed class was not compiled');
  else assert.equal(error, '');
});

test('a connector instance is created from its class with its settings, and each attachment binds one role', async () => {
  const design = await exampleDesign('notifications');
  const result = await printed('python', design, wiringOf(design));
  assert.deepEqual(linesOf(result, 'connector:notifications'), [
    '    notifications = PublishSubscribe(delay_ms=3).renamed(publisher="publish", subscriber="deliver")']);
  assert.deepEqual(linesOf(result, 'attachment:notifications#0'), ['    notifications.publish.attach(publisher.sent)']);
  assert.deepEqual(linesOf(result, 'attachment:notifications#2'),
    ['    notifications.deliver.attach(alerts.on_receive, match="urgent")']);
  const index = textLines(result).indexOf('    notifications.deliver.attach(alerts.on_receive, match="urgent")');
  assert.deepEqual(result.lines[index].links.map(link => link.target ?? link.concept), [
    { kind: 'connector', id: 'notifications' }, { kind: 'role', id: 'NoticeChannel.deliver' },
    { kind: 'instance', id: 'alerts' }, { kind: 'input', id: 'Subscriber.receive' },
  ]);
});

test('a workload is a comment at the handler where it arrives and at the output that completes it', async () => {
  const design = await exampleDesign('relay');
  const receiver = textLines(await printed('python', design, unitNamed(design, 'Receiver')));
  const handler = receiver.indexOf('    async def on_receive(self, frame: Frame) -> None:');
  assert.equal(receiver[handler + 1], '        # contact arrives here every 250 ms, and completes at Archive.written');
  const archive = textLines(await printed('python', design, unitNamed(design, 'Archive')));
  const output = archive.indexOf('        self.written: Output[Frame] = Output(self)');
  assert.equal(archive[output + 1], '        # contact completes here within 1,200 ms');
});

test('a design with nothing to wire still prints a legal system function', async () => {
  const design = await draftDesign([]);
  assert.equal((await printed('python', design, wiringOf(design))).text,
    ['def build_system(platform: Platform) -> None:', '    # experiment: 10,000 ms simulated, 8 runs, seed 17', '    pass'].join('\n'));
});

/** A design whose occurrence and connector names are keywords or collide after conversion. */
async function awkwardNames() {
  const { blankModel } = await models;
  const { buildCodeModel } = await codeModel;
  const pass = { id: 'Pass', inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'give', event: 'Item' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['give'] }] }] };
  const model = { ...blankModel(), types: [pass],
    hosts: [{ id: 'Box', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 }],
    instances: ['class', 'Alerts', 'alerts'].map(id => ({ id, type: 'Pass', host: 'Box', queue: 1 })),
    connectorTypes: [{ id: 'Feed', kind: 'broadcast', roles: [
      { id: 'in', direction: 'input', event: 'Item' }, { id: 'out', direction: 'output', event: 'Item' }] }],
    connectorInstances: [{ id: 'platform', type: 'Feed', attachments: [{ role: 'in', endpoint: 'class.give' },
      { role: 'out', endpoint: 'alerts.take' }] }],
    connections: [{ id: 'lost', from: 'Alerts.give', to: 'ALERTS.take', mode: 'queue', delayMs: 0 }] };
  return buildCodeModel(model, null);
}

test('occurrence and connector names that are keywords or collide print as distinct legal names', async t => {
  const design = await awkwardNames();
  const result = await printed('python', design, wiringOf(design));
  assert.deepEqual(linesOf(result, 'instance:class'), ['    class_ = platform.host("Box").run(Pass(), queue=1)']);
  assert.deepEqual(linesOf(result, 'instance:Alerts'), ['    alerts = platform.host("Box").run(Pass(), queue=1)']);
  assert.deepEqual(linesOf(result, 'instance:alerts'), ['    alerts2 = platform.host("Box").run(Pass(), queue=1)']);
  assert.deepEqual(linesOf(result, 'connector:platform'), ['    platform2 = Broadcast().renamed(sender="in_", receiver="out")']);
  assert.deepEqual(linesOf(result, 'attachment:platform#0'), ['    platform2.in_.attach(class_.give)']);
  assert.deepEqual(linesOf(result, 'attachment:platform#1'), ['    platform2.out.attach(alerts2.on_take)']);
  // `ALERTS` is no occurrence of the design: it still gets a name of its own, not `alerts` of another occurrence.
  assert.deepEqual(linesOf(result, 'connection:lost'), ['    alerts.give.connect(Queued, alerts3.take)']);
  const error = pythonSyntaxError(result.text);
  if (error === null) t.skip('python3 is not installed, so the printed function was not compiled');
  else assert.equal(error, '');
});

test('a network element is stated once, before the first line it carries', async () => {
  const design = await exampleDesign('relay');
  const lines = textLines(await printed('python', design, wiringOf(design)));
  assert.equal(lines.filter(line => line.includes('network link ground-ingest')).length, 1);
  assert.equal(lines[lines.indexOf('    # over network link ground-ingest: 2 ms, 100 Mbps') + 1],
    '    receiver.dispatch.connect(Dispatch, decoder1.on_decode)  # crosses Antenna to Compute');
});

test('a workload\'s arrival comment names the output that completes it, as a link', async () => {
  const design = await exampleDesign('relay');
  const result = await printed('python', design, unitNamed(design, 'Receiver'));
  const index = textLines(result).indexOf('        # contact arrives here every 250 ms, and completes at Archive.written');
  assert.ok(index > 0, result.text);
  assert.deepEqual(result.lines[index].links.map(link => link.target), [{ kind: 'output', id: 'Archive.written' }]);
});

/** Notification channel whose publish–subscribe type composes its own elements: a Buffer per subscriber, Deliver waits. */
async function customizedChannel() {
  const { studioExamples } = await examples;
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const model = structuredClone(studioExamples.find(entry => entry.id === 'notifications').model);
  model.connectorTypes[0].elements = [{ element: 'distribute', to: 'matching' },
    { element: 'buffer', scope: 'receiver', capacity: 4, whenFull: 'block' }, { element: 'transfer', delayMs: 0 },
    { element: 'deliver', whenBusy: 'wait' }];
  return buildCodeModel(model, inspectArchitecture(model));
}

test('a customized connector type is a class that composes its elements with the design\'s values', async t => {
  const design = await customizedChannel();
  const unit = design.units.find(item => item.kind === 'connector-class');
  const result = await printed('python', design, unit);
  assert.equal(result.text, [
    'class NoticeChannel(Connector):',
    '    def __init__(self, **settings: object) -> None:',
    '        super().__init__(',
    '            Distribute(to="matching"),',
    '            Buffer(scope="receiver", capacity=4, when_full="block"),',
    '            Transfer(delay_ms=3),',
    '            Deliver(when_busy="wait"),',
    '            **settings,',
    '        )',
    '        self.publish = Role(self, "input")',
    '        self.deliver = Role(self, "output")',
  ].join('\n'));
  assert.deepEqual(linesOf(result, 'connector-element:NoticeChannel.receiver'),
    ['            Buffer(scope="receiver", capacity=4, when_full="block"),']);
  const buffer = result.lines[textLines(result).indexOf('            Buffer(scope="receiver", capacity=4, when_full="block"),')];
  assert.deepEqual(buffer.links.map(link => link.concept), ['element:buffer']);
  assert.deepEqual(linesOf(await printed('python', design, wiringOf(design)), 'connector:notifications'),
    ['    notifications = NoticeChannel()']);
  const error = pythonSyntaxError(result.text);
  if (error === null) t.skip('python3 is not installed, so the printed class was not compiled');
  else assert.equal(error, '');
});

test('reply roles of a customized call–return type say their phase', async () => {
  const { blankModel } = await models;
  const { buildCodeModel } = await codeModel;
  const role = (id, direction, phase) => ({ id, direction, event: 'Ask', phase });
  const model = { ...blankModel(), connectorTypes: [{ id: 'Lookup', kind: 'call-return', roles: [
    role('ask', 'input', 'request'), role('serve', 'output', 'request'), role('answer', 'input', 'reply'),
    role('return', 'output', 'reply')], elements: [{ element: 'distribute', to: 'all' }, { element: 'transfer', delayMs: 2 },
    { element: 'deliver', whenBusy: 'reject' }, { element: 'reply', timeoutMs: 300, replyDelayMs: 0, callerWaits: false }] }] };
  const design = buildCodeModel(model, null);
  const result = await printed('python', design, design.units.find(unit => unit.kind === 'connector-class'));
  assert.deepEqual(textLines(result).slice(-5), [
    '        )',
    '        self.ask = Role(self, "input")',
    '        self.serve = Role(self, "output")',
    // `answer` is the Ping/echo connector's own role, so no public member of the framework's Connector has its name.
    '        self.answer = Role(self, "input", "reply")',
    '        self.return_ = Role(self, "output", "reply")',
  ]);
  assert.ok(textLines(result).includes('            Reply(timeout_ms=300, reply_delay_ms=0, caller_waits=False),'));
});

test('a design value prints as a literal of the language', async () => {
  const { codeLiteral } = await printers;
  assert.deepEqual([false, true, 4, 'drop-newest'].map(value => codeLiteral('python', value)), ['False', 'True', '4', '"drop-newest"']);
});

test('a role named like a public member of the framework Connector gets a name of its own', async t => {
  const { blankModel } = await models;
  const { buildCodeModel } = await codeModel;
  const pass = { id: 'Pass', inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'give', event: 'Item' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: ['give'] }] }] };
  const roles = (input, output) => [{ id: input, direction: 'input', event: 'Item' }, { id: output, direction: 'output', event: 'Item' }];
  const model = { ...blankModel(), types: [pass],
    hosts: [{ id: 'Box', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 }],
    instances: ['source', 'sink'].map(id => ({ id, type: 'Pass', host: 'Box', queue: 1 })),
    connectorTypes: [
      { id: 'Feed', kind: 'broadcast', roles: roles('offer', 'renamed') },
      { id: 'Own', kind: 'broadcast', roles: roles('add_sender', 'settle'), elements: [{ element: 'distribute', to: 'all' },
        { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'reject' }] }],
    connectorInstances: [
      { id: 'feed', type: 'Feed', attachments: [{ role: 'offer', endpoint: 'source.give' }, { role: 'renamed', endpoint: 'sink.take' }] },
      { id: 'own', type: 'Own', attachments: [{ role: 'add_sender', endpoint: 'source.give' }, { role: 'settle', endpoint: 'sink.take' }] }],
  };
  const design = buildCodeModel(model, null);
  const wiring = await printed('python', design, wiringOf(design));
  assert.deepEqual(linesOf(wiring, 'connector:feed'), ['    feed = Broadcast().renamed(sender="offer2", receiver="renamed2")']);
  assert.deepEqual(linesOf(wiring, 'attachment:feed#0'), ['    feed.offer2.attach(source.give)']);
  assert.deepEqual(linesOf(wiring, 'attachment:own#1'), ['    own.settle2.attach(sink.on_take)']);
  const own = await printed('python', design, design.units.find(unit => unit.kind === 'connector-class'));
  assert.deepEqual(textLines(own).slice(-2), ['        self.add_sender2 = Role(self, "input")', '        self.settle2 = Role(self, "output")']);
  const error = pythonSyntaxError(`${own.text}\n${wiring.text}`);
  if (error === null) t.skip('python3 is not installed, so the printed code was not compiled');
  else assert.equal(error, '');
});

test('an assembly boundary port bound to a name its definition does not declare never takes a member\'s name', async () => {
  const { blankModel } = await models;
  const { buildCodeModel } = await codeModel;
  const pass = { id: 'Pass', inputs: [{ id: 'take', event: 'Item' }], outputs: [], handlers: [] };
  const model = { ...blankModel(), types: [pass], assemblyLibrary: [{
    id: 'Box', label: 'Box', kind: 'component', hostRoles: ['processor'],
    inputs: [{ id: 'entry', event: 'Item', to: 'ALERTS.take' }], outputs: [],
    instances: [{ id: 'alerts', type: 'Pass', host: 'processor', queue: 1 }], connections: [] }] };
  const design = buildCodeModel(model, null);
  const box = await printed('python', design, design.units.find(unit => unit.kind === 'assembly-class'));
  assert.ok(textLines(box).includes('        self.entry = self.alerts2.take'), box.text);
});

// Routing, styles and tactics in Python.

async function design(model, inspect = true) {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  return buildCodeModel(model, inspect ? inspectArchitecture(model) : null);
}

async function exampleModel(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

test('an output with a built-in routing policy passes the framework\'s policy class, after what the policy sees', async () => {
  const relay = await exampleDesign('relay');
  const result = await printed('python', relay, unitNamed(relay, 'Receiver'));
  assert.deepEqual(linesOf(result, 'output:Receiver.dispatch'), [
    '        # routing sees receiver state as it is',
    '        self.dispatch: Output[Frame] = Output(self, routing=RoundRobin())',
  ]);
  const line = result.lines[textLines(result).indexOf('        self.dispatch: Output[Frame] = Output(self, routing=RoundRobin())')];
  assert.ok(line.links.some(link => link.concept === 'policy:round-robin'));
});

test('an inline routing policy is a class of the design, a stub of the framework\'s policy interface', async t => {
  const model = await exampleModel('relay');
  model.types[0].routes = [{ output: 'dispatch', weights: { 'decoder1.decode': 2, 'decoder2.decode': 1 },
    policy: { version: 1, steps: [{ op: 'filter', field: 'eligible' }, { op: 'random', weight: 'weight' }] } }];
  const relay = await design(model, false);
  const receiver = await printed('python', relay, unitNamed(relay, 'Receiver'));
  assert.deepEqual(linesOf(receiver, 'output:Receiver.dispatch'), [
    '        self.dispatch: Output[Frame] = Output(self, routing=ReceiverDispatchPolicy())',
  ]);
  // A weight belongs to its connection: the binding passes it, and the framework's policy reads it from there.
  const wiring = textLines(await printed('python', relay, relay.units.find(unit => unit.kind === 'wiring')));
  assert.ok(wiring.some(line => line.endsWith('receiver.dispatch.connect(Dispatch, decoder1.on_decode, weight=2)  # crosses Antenna to Compute')), wiring.join('\n'));
  assert.ok(wiring.some(line => line.includes('receiver.dispatch.connect(Dispatch, decoder3.on_decode)  #')), wiring.join('\n'));
  const policy = relay.units.find(unit => unit.kind === 'policy-class');
  const result = await printed('python', relay, policy);
  assert.equal(result.text, [
    'class ReceiverDispatchPolicy(RoutingPolicy):',
    '    def choose(self, receivers: list[Input], item: object) -> Input | None:',
    '        # keep the eligible receivers',
    '        # take one at random, as likely as its weight',
    '        pass',
  ].join('\n'));
  const error = pythonSyntaxError(result.text);
  if (error === null) t.skip('python3 is not installed, so the printed class was not compiled');
  else assert.equal(error, '');
});

test('a class whose role has a base class extends it, and the class line names the role and its style', async () => {
  const model = { ...await exampleModel('pipeline'),
    styleClaims: [{ id: 'pipeline', profile: 'pipes-and-filters', roles: { filter: ['inspect', 'pack'] } }] };
  const pipeline = await design(model);
  const result = await printed('python', pipeline, unitNamed(pipeline, 'Stage'));
  assert.equal(textLines(result)[0], 'class Stage(Filter):  # role filter in Pipes and filters');
  assert.deepEqual(result.lines[0].links.map(link => link.concept), ['role:pipes-and-filters/filter']);
});

test('the connector that plays a style role states its role on its creation line', async () => {
  const model = await exampleModel('notifications');
  model.styleClaims = [{ id: 'pubsub', profile: 'publish-subscribe', roles: { publisher: ['publisher'],
    channel: ['notifications'], subscriber: ['console', 'alerts', 'digest'] } }];
  const notifications = await design(model);
  const wiring = await printed('python', notifications, notifications.units.find(unit => unit.kind === 'wiring'));
  assert.match(wiring.text, /notifications = PublishSubscribe\(.*\)\.renamed\(.*\) {2}# role channel in Publish–subscribe/);
});

test('a style claim prints as a comment block of its roles and its rules', async () => {
  const model = { ...await exampleModel('pipeline'),
    styleClaims: [{ id: 'pipeline', profile: 'pipes-and-filters', roles: { filter: ['inspect', 'pack'] } }] };
  const pipeline = await design(model);
  const claim = pipeline.units.find(unit => unit.kind === 'comment-block');
  const result = await printed('python', pipeline, claim);
  const lines = textLines(result);
  assert.equal(lines[0], '# style claim pipeline: Pipes and filters');
  assert.ok(lines.every(line => line === '' || line.startsWith('#')), result.text);
  assert.ok(lines.includes('# role filter: base class Filter, extended by Stage'), result.text);
  assert.ok(lines.includes('#   Filter binds its outputs only over Queued or Pipe — holds in the code'), result.text);
  assert.ok(lines.includes('#   which roles may receive, and what source and sink send — checked by the Studio'), result.text);
  assert.ok(lines.includes('#   checked by the Studio'), result.text);
});

test('a role whose class lists no connector reads "binds no output to a connector", never "sends nothing"', async () => {
  const { notificationsInStyle } = require('./architecture-studio-code-runners/designs.js');
  const notifications = await design(await notificationsInStyle());
  const claim = notifications.units.find(unit => unit.kind === 'comment-block');
  const { text } = await printed('python', notifications, claim);
  assert.ok(text.includes('#   studio.Subscriber binds no output to a connector — holds in the code'), text);
  assert.ok(text.includes('#   studio.Publisher binds its outputs only over Queued or PublishSubscribe — holds in the code'), text);
  assert.doesNotMatch(text, /sends nothing/);
});

test('the lines a tactic adds or changes carry its mark, with the effective values', async () => {
  const { tacticRequestFor } = await import('../../js/architecture-studio/tactic-catalog.mjs');
  const { inspectArchitecture, planTactic } = await engine;
  let model = { ...await exampleModel('relay'), tacticApplications: [] };
  for (const [tactic, id] of [['replicate-and-distribute', 'alerts'], ['increase-waiting-capacity', 'archive']]) {
    const item = { kind: 'instance', record: model.instances.find(instance => instance.id === id) };
    model = planTactic(model, tacticRequestFor(tactic, item, inspectArchitecture(model)).request).after;
  }
  const relay = await design(model);
  const lines = textLines(await printed('python', relay, relay.units.find(unit => unit.kind === 'wiring')));
  assert.ok(lines.includes('    alerts_replica = platform.host("Antenna").run(AlertReceiver(), queue=16)  # added by tactic-1'));
  assert.ok(lines.includes('    archive = platform.host("Operations").run(Archive(), queue=32)  # changed by tactic-2'));
  // A line the tactic adds keeps what else is true of it: the replica's binding crosses hosts.
  assert.ok(lines.includes('    forwarder.alert.connect(Dispatch, alerts_replica.on_notify, delay_ms=10)'
    + '  # added by tactic-1, crosses Operations to Antenna'), lines.join('\n'));
});

// Rules every language keeps alike.

const specialDesigns = require('./architecture-studio-code-runners/designs.js');

/** How each language writes a comment after a line, and the prefix it gives a framework class a design name takes. */
const trailing = { python: '  # ', typescript: '  // ', java: '  // ', cpp: '  // ' };
const qualifier = { python: 'studio.', typescript: 'studio.', java: 'studio.', cpp: 'studio::' };
const classHead = {
  python: (name, base) => `class ${name}(${base}):`,
  typescript: (name, base) => `class ${name} extends ${base} {`,
  java: (name, base) => `class ${name} extends ${base} {`,
  cpp: (name, base) => `class ${name} : public ${base} {`,
};

test('an assembly creation gives each host role its own host, in the order the definition takes them', async () => {
  const { codeLanguages } = await printers;
  const model = await specialDesigns.hostRolesInOtherOrder();
  const nested = await design(model);
  const left = wiringOf(nested).members.find(member => member.id === 'assembly:left');
  assert.deepEqual(left.data.hosts, [{ role: 'processor', host: 'physical' }, { role: 'stamper', host: 'Far' }]);
  const expected = {
    python: '    left = Link(processor=platform.host("physical"), stamper=platform.host("Far"))',
    typescript: '  const left = new Link({ processor: platform.host("physical"), stamper: platform.host("Far") });',
    java: '    var left = new Link(platform.host("physical"), platform.host("Far"));',
    // Nothing binds `left`, so C++ is told its name goes unused.
    cpp: '    [[maybe_unused]] auto& left = platform.make<Link>(/* processor */ platform.host("physical"), /* stamper */ platform.host("Far"));',
  };
  for (const { id: language } of codeLanguages) {
    const result = await printed(language, nested, wiringOf(nested));
    const [line] = linesOf(result, 'assembly:left');
    assert.equal(line.replace(/ {2}(#|\/\/) crosses .*$/, ''), expected[language], language);
  }
});

test('a design type named like a framework class keeps its name, and that framework class is qualified', async () => {
  const { codeLanguages } = await printers;
  const plain = await design(await exampleModel('notifications'));
  const styled = await design(await specialDesigns.notificationsInStyle());
  for (const { id: language } of codeLanguages) {
    const head = classHead[language];
    const publisherOf = async built => printed(language, built, built.units.find(unit => unit.target.id === 'Publisher'));
    assert.equal(textLines(await publisherOf(plain))[0], head('Publisher', 'Component'), language);
    const result = await publisherOf(styled);
    assert.equal(textLines(result)[0], `${head('Publisher', `${qualifier[language]}Publisher`)}${trailing[language]}`
      + 'role publisher in Publish–subscribe', language);
    // The link covers the class name, not the namespace before it.
    const [link] = result.lines[0].links;
    assert.equal(link.concept, 'role:publish-subscribe/publisher');
    assert.equal(textLines(result)[0].slice(link.start - qualifier[language].length, link.end), `${qualifier[language]}Publisher`);
    const subscriber = await printed(language, styled, styled.units.find(unit => unit.target.id === 'Subscriber'));
    assert.ok(textLines(subscriber)[0].startsWith(head('Subscriber', `${qualifier[language]}Subscriber`)), language);
  }
});

test('types named Component and Pipe keep their names; only those framework classes are qualified', async () => {
  const { codeLanguages } = await printers;
  const built = await design(await specialDesigns.frameworkNamedTypes(), false);
  for (const { id: language } of codeLanguages) {
    const q = qualifier[language];
    const component = await printed(language, built, unitNamed(built, 'Component'));
    const pipe = await printed(language, built, unitNamed(built, 'Pipe'));
    assert.equal(textLines(component)[0], classHead[language]('Component', `${q}Component`), language);
    assert.equal(textLines(pipe)[0], classHead[language]('Pipe', `${q}Component`), language);
    // Output is no design name, so it stays as it is.
    assert.ok(textLines(component).some(line => /\bOutput\b/.test(line) && !line.includes(`${q}Output`)), component.text);
    const [creation] = linesOf(await printed(language, built, wiringOf(built)), 'connector:feed');
    assert.ok(creation.includes(`${q}Pipe`), `${language}: ${creation}`);
  }
});

/** The lines of an input port's method: its own lines and those of each of its handlers, in printed order. */
function methodLines(result, unit, input) {
  const port = unit.members.find(member => member.kind === 'input' && member.data.input === input);
  const ids = new Set([port.id, ...port.data.handlers]);
  return textLines(result).filter((_, index) => ids.has(result.lines[index].member));
}

test('the handlers of one input are one method the wiring binds, trying each guard in the engine\'s order', async () => {
  const { codeLanguages } = await printers;
  const built = await design(await specialDesigns.handlersOfOneInput());
  const order = '{c} the first handler whose guard holds takes the item';
  const expected = {
    python: {
      echo: ['    async def on_in(self, pulse: Pulse) -> None:', `        ${order}`,
        '        if self.state is EchoState.READY and pulse.request_class == "Priority":',
        '            # works 1 ms, then emits out', '            await self.out.send(pulse)',
        '        else:', '            # works 2 ms, then emits out', '            await self.out.send(pulse)'],
      gate: ['    async def on_open(self, pulse: Pulse) -> None:', `        ${order}`,
        '        if self.state is GateState.CLOSED:',
        '            # 50%: works 1 ms, then emits out, then moves to Open, and sets a timer for tick after 5 ms',
        '            # 50%: works 2 ms, then emits out and alarm, then moves to Open',
        '            await self.out.send(pulse)', '            self.state = GateState.OPEN',
        '        elif pulse.request_class == "Urgent":', '            # works 1 ms, then emits alarm',
        '            await self.alarm.send(Alarm(...))', '        # no guard holds: the item is rejected'],
      wiring: '    gate.out.connect(Queued, echo.on_in)',
    },
    typescript: {
      echo: ['  async onIn(pulse: Pulse): Promise<void> {', `    ${order}`,
        '    if (this.state === EchoState.Ready && pulse.requestClass === "Priority") {',
        '      // works 1 ms, then emits out', '      await this.out(pulse);',
        '    } else {', '      // works 2 ms, then emits out', '      await this.out(pulse);', '    }', '  }'],
      gate: ['  async onOpen(pulse: Pulse): Promise<void> {', `    ${order}`, '    if (this.state === GateState.Closed) {',
        '      // 50%: works 1 ms, then emits out, then moves to Open, and sets a timer for tick after 5 ms',
        '      // 50%: works 2 ms, then emits out and alarm, then moves to Open',
        '      await this.out(pulse);', '      this.state = GateState.Open;',
        '    } else if (pulse.requestClass === "Urgent") {', '      // works 1 ms, then emits alarm',
        '      await this.alarm(new Alarm());', '    }', '    // no guard holds: the item is rejected', '  }'],
      wiring: '  gate.out.connect(Queued, echo.onIn);',
    },
    java: {
      echo: ['    final Input<Pulse> in = new Input<>(this, this::onIn);', '    void onIn(Pulse pulse) {', `        ${order}`,
        '        if (state == EchoState.READY && "Priority".equals(pulse.requestClass())) {',
        '            // works 1 ms, then emits out', '            out.send(pulse);',
        '        } else {', '            // works 2 ms, then emits out', '            out.send(pulse);', '        }', '    }'],
      gate: ['    final Input<Pulse> open = new Input<>(this, this::onOpen);', '    void onOpen(Pulse pulse) {', `        ${order}`,
        '        if (state == GateState.CLOSED) {',
        '            // 50%: works 1 ms, then emits out, then moves to Open, and sets a timer for tick after 5 ms',
        '            // 50%: works 2 ms, then emits out and alarm, then moves to Open',
        '            out.send(pulse);', '            state = GateState.OPEN;',
        '        } else if ("Urgent".equals(pulse.requestClass())) {', '            // works 1 ms, then emits alarm',
        '            alarm.send(new Alarm(/* ... */));', '        }', '        // no guard holds: the item is rejected', '    }'],
      wiring: '    gate.out.connect(Queued.class, echo.in);',
    },
    cpp: {
      echo: ['    void on_in(const Pulse& pulse) {', `        ${order}`,
        '        if (state == EchoState::Ready && pulse.request_class == "Priority") {',
        '            // works 1 ms, then emits out', '            out.send(pulse);',
        '        } else {', '            // works 2 ms, then emits out', '            out.send(pulse);', '        }', '    }'],
      gate: ['    void on_open(const Pulse& pulse) {', `        ${order}`, '        if (state == GateState::Closed) {',
        '            // 50%: works 1 ms, then emits out, then moves to Open, and sets a timer for tick after 5 ms',
        '            // 50%: works 2 ms, then emits out and alarm, then moves to Open',
        '            out.send(pulse);', '            state = GateState::Open;',
        '        } else if (pulse.request_class == "Urgent") {', '            // works 1 ms, then emits alarm',
        '            alarm.send(Alarm{});', '        }', '        // no guard holds: the item is rejected', '    }'],
      wiring: '    gate.out.connect<Queued>(port(echo, &Echo::on_in));',
    },
  };
  const comment = { python: '#', typescript: '//', java: '//', cpp: '//' };
  for (const { id: language } of codeLanguages) {
    const want = expected[language];
    const withComment = lines => lines.map(line => line.replace('{c}', comment[language]));
    const echo = unitNamed(built, 'Echo');
    const gate = unitNamed(built, 'Gate');
    const echoResult = await printed(language, built, echo);
    assert.deepEqual(methodLines(echoResult, echo, 'in'), withComment(want.echo), language);
    // Each handler is its own branch: the guard line opens it, and its lines are in its focus.
    assert.ok(linesOf(echoResult, 'handler:Echo#1')[0].trim().startsWith(language === 'python' ? 'else' : '} else'), language);
    assert.deepEqual(linesOf(echoResult, 'outcome:Echo#0/0'), withComment(want.echo).filter(line => line.includes('works 1 ms')), language);
    const gateResult = await printed(language, built, gate);
    assert.deepEqual(methodLines(gateResult, gate, 'open'), withComment(want.gate), language);
    // The timer of one alternative of two is stated in that alternative's comment only.
    const { codeFocus } = await codeModel;
    const timer = codeFocus(built, { kind: 'timer', id: 'Gate#1/0/t0' });
    assert.ok(textLines(gateResult).some((line, index) => timer.members.includes(gateResult.lines[index].part)
      && line.includes('sets a timer for tick after 5 ms')), language);
    // The wiring binds the port's one method.
    const wiring = textLines(await printed(language, built, wiringOf(built)));
    assert.ok(wiring.includes(want.wiring), `${language}:\n${wiring.join('\n')}`);
  }
});

// Watchdogs (spec section 7).

const { watchdogPortNamedWatch, watchedByHeartbeat } = require('./architecture-studio-code-runners/designs.js');

async function heartbeatDesign() {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const model = await watchedByHeartbeat();
  return buildCodeModel(model, inspectArchitecture(model));
}

test('a watchdog class extends the framework\'s watchdog, passing its Watch\'s values, and holds the Watch\'s input', async t => {
  const design = await exampleDesign('watched-worker');
  const watchdog = await printed('python', design, unitNamed(design, 'PingEchoWatchdog'));
  assert.deepEqual(textLines(watchdog), [
    'class PingEchoWatchdog(studio.PingEchoWatchdog):',
    '    def __init__(self) -> None:',
    '        super().__init__(ping=Ping, interval_ms=1000, timeout_ms=200, on_failure="restart")',
    '        self.ping: Output[Ping] = Output(self)',
    '        self.echo: Input[Echo] = self.take_in  # the Watch takes in echo itself',
  ]);
  assert.deepEqual(linesOf(watchdog, 'watch:PingEchoWatchdog'), [textLines(watchdog)[2], textLines(watchdog)[4]]);
  assert.deepEqual(linesOf(watchdog, 'input:PingEchoWatchdog.echo'), [textLines(watchdog)[4]]);
  const wiring = await printed('python', design, wiringOf(design));
  assert.deepEqual(linesOf(wiring, 'attachment:watch#1'), ['    watch.report.attach(monitor.echo)  # crosses Server to Supervisor']);
  assert.deepEqual(linesOf(wiring, 'attachment:watch#3'), ['    watch.answer.attach(worker.echo)  # crosses Server to Supervisor']);
  assert.deepEqual(linesOf(wiring, 'instance:worker'),
    ['    worker = platform.host("Server").run(Worker(), queue=8)  # mean time to failure 20,000 ms, startup time 1,000 ms']);
  assert.deepEqual(linesOf(wiring, 'connector:watch'), ['    watch = PingEcho()']);
  const error = pythonSyntaxError(`${watchdog.text}\n${wiring.text}`);
  if (error === null) t.skip('python3 is not installed, so the printed code was not compiled');
  else assert.equal(error, '');
});

test('a Heartbeat routine is a periodic task begun with the component, and the heartbeat watchdog passes no ping', async () => {
  const design = await heartbeatDesign();
  const worker = await printed('python', design, unitNamed(design, 'Worker'));
  assert.deepEqual(linesOf(worker, 'heartbeat:Worker.heartbeat'), [
    '    def began(self) -> None:',
    '        super().began()',
    '        # Heartbeat routine: sends on heartbeat when the component begins serving, then every interval of each watchdog it is attached to: pulse, 1,000 ms',
    '        self.send_heartbeats(self.heartbeat, Heartbeat)',
  ]);
  const watchdog = await printed('python', design, unitNamed(design, 'HeartbeatWatchdog1'));
  assert.deepEqual(textLines(watchdog), [
    'class HeartbeatWatchdog1(HeartbeatWatchdog):',
    '    def __init__(self) -> None:',
    '        super().__init__(interval_ms=1000, timeout_ms=2000, on_failure="restart")',
    '        self.heartbeat: Input[Heartbeat] = self.take_in  # the Watch takes in heartbeat itself',
  ]);
  const wiring = await printed('python', design, wiringOf(design));
  assert.deepEqual(linesOf(wiring, 'connector:heartbeat1'), ['    heartbeat1 = studio.Heartbeat()']);
});

test('a watchdog port named like a method of the framework\'s watchdogs takes another name, in every language that would hide it', async () => {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const model = await watchdogPortNamedWatch();
  const design = buildCodeModel(model, inspectArchitecture(model));
  const python = await printed('python', design, unitNamed(design, 'PingEchoWatchdog'));
  assert.ok(textLines(python).includes('        self.watch2: Output[Ping] = Output(self)'), python.text);
  const typescript = await printed('typescript', design, unitNamed(design, 'PingEchoWatchdog'));
  assert.ok(textLines(typescript).includes('  readonly watch2: Output<Ping> = Output(this);'), typescript.text);
});

/** The reply diamond's code model: Failed is a Reply and an Alert, a desk's rule for Failed and its other rule. */
async function replyDiamondDesign() {
  const { replyDiamond } = require('./architecture-studio-code-runners/designs.js');
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const model = replyDiamond();
  return buildCodeModel(model, inspectArchitecture(model));
}

/** The lines of a desk's method in each language: a guard by event type, sends as the item, cast, or either. */
const deskMethods = {
  python: [
    '    async def on_answer(self, reply: Reply) -> None:',
    '        # the first handler whose guard holds takes the item',
    '        if isinstance(reply, Failed):',
    '            # works 3 ms, then emits done and alarm',
    '            await self.done.send(reply)',
    '            await self.alarm.send(reply)',
    '        else:',
    '            # works 2 ms, then emits done and alarm',
    '            await self.done.send(reply)',
    '            await self.alarm.send(reply if isinstance(reply, Alert) else Alert(...))',
  ],
  typescript: [
    '  async onAnswer(reply: Reply): Promise<void> {',
    '    // the first handler whose guard holds takes the item',
    '    if (reply instanceof Failed) {',
    '      // works 3 ms, then emits done and alarm',
    '      await this.done(reply);',
    '      await this.alarm(reply as Alert);',
    '    } else {',
    '      // works 2 ms, then emits done and alarm',
    '      await this.done(reply);',
    '      await this.alarm(reply instanceof Alert ? reply : new Alert());',
    '    }',
    '  }',
  ],
  java: [
    '    void onAnswer(Reply reply) {',
    '        // the first handler whose guard holds takes the item',
    '        if (reply instanceof Failed) {',
    '            // works 3 ms, then emits done and alarm',
    '            done.send(reply);',
    '            alarm.send((Alert) reply);',
    '        } else {',
    '            // works 2 ms, then emits done and alarm',
    '            done.send(reply);',
    '            alarm.send(reply instanceof Alert ? (Alert) reply : new Alert() {});',
    '        }',
    '    }',
  ],
  cpp: [
    '    void on_answer(const Reply& reply) {',
    '        // the first handler whose guard holds takes the item',
    '        if (dynamic_cast<const Failed*>(&reply)) {',
    '            // works 3 ms, then emits done and alarm',
    '            done.send(reply);',
    '            alarm.send(dynamic_cast<const Alert&>(reply));',
    '        } else {',
    '            // works 2 ms, then emits done and alarm',
    '            done.send(reply);',
    '            if (auto* alert = dynamic_cast<const Alert*>(&reply)) alarm.send(*alert); else alarm.send(Alert{});',
    '        }',
    '    }',
  ],
};

test('a rule for an event type is a subtype test tried before the rule for any other, and a send passes the item on where it is one', async () => {
  const design = await replyDiamondDesign();
  for (const [language, lines] of Object.entries(deskMethods)) {
    const desk = await printed(language, design, unitNamed(design, 'Desk'));
    const start = textLines(desk).indexOf(lines[0]);
    assert.deepEqual(textLines(desk).slice(start, start + lines.length), lines, language);
  }
});

test('a send as an event type makes a new event of that type, and its comment names the type', async () => {
  const design = await replyDiamondDesign();
  const store = await printed('python', design, unitNamed(design, 'Store'));
  assert.deepEqual(linesOf(store, 'handler:Store#0'), [
    '        # 75%: works 4 ms, then emits reply as Stored',
    '        # 25%: works 9 ms, then emits reply as TimedOut',
    '        pass',
  ], 'the alternatives send different types, so neither send is code every alternative runs');
  const { buildCodeModel } = await codeModel;
  const { blankModel } = await models;
  const once = buildCodeModel({ ...blankModel(), eventTypes: [{ id: 'TimedOut', parents: ['Reply'] }], types: [{
    id: 'Store', inputs: [{ id: 'save', event: 'Upload' }], outputs: [{ id: 'reply', event: 'Reply' }],
    handlers: [{ input: 'save', outcomes: [{ probability: 1, durationMs: 9, emit: ['reply'], emitAs: { reply: 'TimedOut' } }] }],
  }] }, null);
  const sent = { python: '        await self.reply.send(TimedOut(...))', typescript: '    await this.reply(new TimedOut());',
    java: '        reply.send(new TimedOut() {});', cpp: '        reply.send(TimedOut{});' };
  for (const [language, line] of Object.entries(sent)) {
    const lines = linesOf(await printed(language, once, unitNamed(once, 'Store')), 'handler:Store#0');
    assert.deepEqual(lines.slice(-1), [line], language);
  }
});

test('an event type of the hierarchy is declared with every parent, in each language\'s own way', async () => {
  const design = await replyDiamondDesign();
  const declarations = {
    python: [['class Alert:', '    pass'], ['class Failed(Alert, Reply):', '    pass'], ['class TimedOut(Failed):', '    pass']],
    typescript: [['class Alert {', '  readonly requestClass?: string;', '}'], ['class Failed extends Reply {}', 'alsoIs(Failed, Alert);'],
      ['class TimedOut extends Failed {}']],
    java: [['interface Alert extends Item {}'], ['interface Failed extends Reply, Alert {}'], ['interface TimedOut extends Failed {}']],
    cpp: [['struct Alert : virtual Event {};', 'inline const bool AlertDeclared = declare_event<Alert>();'],
      ['struct Failed : virtual Reply, virtual Alert {};', 'inline const bool FailedDeclared = declare_event<Failed, Reply, Alert>();'],
      ['struct TimedOut : virtual Failed {};', 'inline const bool TimedOutDeclared = declare_event<TimedOut, Failed>();']],
  };
  const declared = design.units.filter(unit => unit.kind === 'event-type').map(unit => unit.name);
  assert.deepEqual(declared, ['Alert', 'Reply', 'Stored', 'Failed', 'TimedOut'], 'parents before their children');
  for (const [language, expected] of Object.entries(declarations)) {
    const shown = await Promise.all(['Alert', 'Failed', 'TimedOut'].map(async name => textLines(await printed(language, design,
      design.units.find(unit => unit.kind === 'event-type' && unit.name === name)))));
    assert.deepEqual(shown, expected, language);
  }
});

test('the Code view of an event type is its declaration, and a guard links to it', async () => {
  const { codeFocus } = await codeModel;
  const design = await replyDiamondDesign();
  const focus = codeFocus(design, { kind: 'event-type', id: 'Failed' });
  assert.equal(focus.unit.name, 'Failed');
  const desk = await printed('python', design, unitNamed(design, 'Desk'));
  const guard = desk.lines[textLines(desk).indexOf('        if isinstance(reply, Failed):')];
  assert.ok(guard.links.some(link => link.target?.kind === 'event-type' && link.target.id === 'Failed'), JSON.stringify(guard.links));
  assert.equal(codeFocus(design, { kind: 'event-type', id: 'Upload' }), null, 'a type only ports carry has no declaration');
});

test('a design without event types declares none, and its event names keep their names', async () => {
  const design = await exampleDesign('relay');
  assert.ok(design.units.every(unit => unit.kind !== 'event-type'));
});

test('in a design with event types, an event type named like a class the language already has takes another name', async () => {
  const { codeNames } = await printers;
  const { buildCodeModel } = await codeModel;
  const { blankModel } = await models;
  const guard = { id: 'Guard', inputs: [{ id: 'in', event: 'Error' }, { id: 'late', event: 'TimedOut' }],
    outputs: [{ id: 'out', event: 'Exception' }, { id: 'odd', event: 'TimeoutError' }], handlers: [] };
  const design = buildCodeModel({ ...blankModel(), eventTypes: [{ id: 'TimedOut', parents: ['Error'] }], types: [guard] }, null);
  const named = language => ['Error', 'Exception', 'TimeoutError'].map(codeNames(language, design).eventName);
  assert.deepEqual(named('python'), ['Error', 'Exception2', 'TimeoutError2'], 'Python: the built-in exceptions');
  assert.deepEqual(named('typescript'), ['Error2', 'Exception', 'TimeoutError'], 'TypeScript: the global Error');
  assert.deepEqual(named('java'), ['Error2', 'Exception2', 'TimeoutError'], 'Java: java.lang.Error and Exception');
});

test('in a design without event types, an event type named like a class the language already has keeps its name', async () => {
  const { codeNames } = await printers;
  const { studioExamples } = await examples;
  const model = structuredClone(studioExamples.find(entry => entry.id === 'batch').model);
  assert.equal(model.eventTypes, undefined, 'the design declares no event types');
  const carried = new Set(model.types.flatMap(type => [...type.inputs, ...type.outputs].map(port => port.event)));
  const renamed = new Map([...carried].slice(0, 3).map((event, index) => [event, ['Error', 'Exception', 'TimeoutError'][index]]));
  assert.equal(renamed.size, 3, 'the example carries three event types to rename');
  // Every port, role and boundary that carries one of them, wherever it is.
  const rename = value => {
    if (Array.isArray(value)) value.forEach(rename);
    else if (value && typeof value === 'object') {
      if (renamed.has(value.event)) value.event = renamed.get(value.event);
      Object.values(value).forEach(rename);
    }
  };
  rename(model);
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const design = buildCodeModel(model, inspectArchitecture(model));
  for (const language of ['python', 'typescript', 'java', 'cpp']) {
    assert.deepEqual(['Error', 'Exception', 'TimeoutError'].map(codeNames(language, design).eventName),
      ['Error', 'Exception', 'TimeoutError'], language);
  }
});

test('a receiver of a join names its role\'s event type in a design with event types, in every language', async () => {
  const { joinWithNoOneJoin } = require('./architecture-studio-code-runners/designs.js');
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const model = joinWithNoOneJoin();
  const design = buildCodeModel(model, inspectArchitecture(model));
  const attached = {
    python: '    both.complete.attach(catalog.on_publish, event=Large)',
    typescript: '  both.complete.attach(catalog.onPublish, { event: Large });',
    java: '    both.role("complete").attach(catalog.publish, Large.class);',
    cpp: '    both.role("complete").attach(port(catalog, &Catalogue::on_publish), typeid(Large));',
  };
  for (const [language, line] of Object.entries(attached)) {
    assert.ok(textLines(await printed(language, design, wiringOf(design))).includes(line), `${language}: ${line}`);
  }
  // A branch names no type, and neither does a design without event types (the museum workflow's join).
  const museum = await exampleDesign('museum-workflow');
  assert.ok(!(await printed('python', museum, wiringOf(museum))).text.includes('event='));
});

test('a C++ event type of the hierarchy states its parents to the framework, for a join to find the type every branch is', async () => {
  const design = await replyDiamondDesign();
  const failed = design.units.find(unit => unit.kind === 'event-type' && unit.name === 'Failed');
  assert.deepEqual(textLines(await printed('cpp', design, failed)), [
    'struct Failed : virtual Reply, virtual Alert {};',
    'inline const bool FailedDeclared = declare_event<Failed, Reply, Alert>();',
  ]);
});
