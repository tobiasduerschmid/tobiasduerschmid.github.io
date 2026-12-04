// The language-neutral code model of a design: one class per component type with a handler per input, a typed
// output per output port and its states; the derived comments of outcomes; and which members a Code view opened
// for a type, port, handler, outcome, state or timer puts in focus.
const assert = require('node:assert/strict');
const test = require('node:test');

const codeModel = import('../../js/architecture-studio/code-model.mjs');
const targets = import('../../js/architecture-studio/code-targets.mjs');
const comments = import('../../js/architecture-studio/code-comments.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const models = import('../../js/architecture-studio/model.mjs');

async function example(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

async function built(model) {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  return buildCodeModel(model, inspectArchitecture(model));
}

/** A draft the engine rejects (it cannot be inspected) still has code: the model is built without an inspection. */
async function builtDraft(model) {
  const { buildCodeModel } = await codeModel;
  return buildCodeModel(model, null);
}

/** The stateful Echo of docs/architecture-studio.md, "Behavior inside a component". */
async function echoDesign() {
  const { blankModel } = await models;
  const pulse = id => ({ id, event: 'Pulse' });
  return {
    ...blankModel(),
    types: [{
      id: 'Echo', inputs: [pulse('in')], outputs: [pulse('out')], states: ['Ready'], initialState: 'Ready',
      handlers: [
        { input: 'in', state: 'Ready', requestClass: 'Priority',
          outcomes: [{ probability: 1, durationMs: 1, emit: ['out'] }] },
        { input: 'in', outcomes: [{ probability: 1, durationMs: 2, emit: ['out'] }] },
      ],
    }],
    hosts: [{ id: 'Machine', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 30, downW: 0 }],
    instances: [{ id: 'first', type: 'Echo', host: 'Machine', queue: 0 }],
  };
}

const classNamed = (units, name) => units.find(unit => unit.kind === 'component-class' && unit.name === name);
const membersOf = (unit, kind) => unit.members.filter(member => member.kind === kind);

test('a component type becomes one class with a handler per input and an output per output port', async () => {
  const { units } = await built(await example('relay'));
  const forwarder = classNamed(units, 'Forwarder');
  assert.deepEqual(membersOf(forwarder, 'handler').map(member => member.data.input), ['forward']);
  assert.deepEqual(membersOf(forwarder, 'output').map(member => member.data.port), ['save', 'alert']);
  assert.equal(forwarder.base.concept, 'component');
  assert.deepEqual(forwarder.target, { kind: 'type', id: 'Forwarder' });
  assert.deepEqual(forwarder.origin, { kind: 'authored' });
  assert.deepEqual(units.filter(unit => unit.kind === 'component-class').map(unit => unit.name),
    ['Receiver', 'Decoder', 'Forwarder', 'Archive', 'AlertReceiver']);
});

test('members are named by their target and refer to the ports they handle and send on', async () => {
  const { codeTargetKey } = await targets;
  const { units } = await built(await example('relay'));
  const [handler] = membersOf(classNamed(units, 'Forwarder'), 'handler');
  assert.equal(handler.id, codeTargetKey(handler.target));
  assert.deepEqual(handler.target, { kind: 'handler', id: 'Forwarder#0' });
  assert.deepEqual(handler.refs.map(codeTargetKey), ['input:Forwarder.forward', 'output:Forwarder.save', 'output:Forwarder.alert']);
});

test('weighted outcomes are alternatives in one comment, never a branch', async () => {
  const { units } = await built(await example('relay'));
  const [handler] = membersOf(classNamed(units, 'Forwarder'), 'handler');
  assert.deepEqual(handler.data.alternatives.map(alternative => alternative.comment),
    ['80%: works 0 ms, then emits save', '20%: works 0 ms, then emits alert and save']);
  assert.deepEqual(handler.data.sends, ['save', 'alert']);
  // Only what every alternative does is code; alert is sent by one alternative, so it stays in that comment.
  assert.deepEqual(handler.data.always, { sends: ['save'], timers: [] });
});

test('what alternatives share is code, and a state move or timer of only some alternatives stays in their comments', async () => {
  const { blankModel } = await models;
  const { units } = await builtDraft({ ...blankModel(), types: [{
    id: 'Bed', inputs: [{ id: 'water', event: 'Drop' }, { id: 'dry', event: 'Drop' }], outputs: [{ id: 'wet', event: 'Drop' }],
    states: ['Dry', 'Wet'], initialState: 'Dry',
    handlers: [{ input: 'water', outcomes: [
      { probability: 0.5, durationMs: 1, emit: ['wet'], nextState: 'Wet', timers: [{ input: 'dry', delayMs: 5 }] },
      { probability: 0.5, durationMs: 2, emit: ['wet'], nextState: 'Wet' },
    ] }, { input: 'dry', outcomes: [{ probability: 1, durationMs: 0, emit: [], nextState: 'Dry', timers: [{ input: 'dry', delayMs: 9 }] }] }],
  }] });
  const [shared, single] = membersOf(classNamed(units, 'Bed'), 'handler');
  assert.deepEqual(shared.data.always, { sends: ['wet'], nextState: { state: 'Wet' }, timers: [] });
  // A single outcome is all of it: its lines carry the outcome and the timer, so they are in their focus.
  assert.deepEqual(single.data.always, { sends: [], nextState: { state: 'Dry', part: 'outcome:Bed#1/0' },
    timers: [{ input: 'dry', delayMs: 9, part: 'timer:Bed#1/0/t0' }] });
});

test('the handlers of one input are one method that tries them in the engine\'s order, the most specific guard first', async () => {
  const { blankModel } = await models;
  const { codeFocus } = await codeModel;
  const pulse = id => ({ id, event: 'Pulse' });
  const outcome = durationMs => [{ probability: 1, durationMs, emit: ['out'] }];
  const design = await builtDraft({ ...blankModel(), types: [{
    id: 'Echo', inputs: [pulse('in')], outputs: [pulse('out')], states: ['Ready'], initialState: 'Ready',
    handlers: [
      { input: 'in', outcomes: outcome(0) },
      { input: 'in', requestClass: 'Priority', outcomes: outcome(1) },
      { input: 'in', state: 'Ready', outcomes: outcome(2) },
      { input: 'in', state: 'Ready', requestClass: 'Priority', outcomes: outcome(3) },
      { input: 'in', outcomes: outcome(4) },
    ],
  }] });
  const echo = classNamed(design.units, 'Echo');
  // simulator.ts sorts an input's guards by specificity (a state counts two, a request class one), keeping the
  // authored order among equals, and takes the first that holds.
  const [method] = membersOf(echo, 'input');
  assert.deepEqual(method.target, { kind: 'input', id: 'Echo.in' });
  assert.deepEqual(method.data.handlers, ['handler:Echo#3', 'handler:Echo#2', 'handler:Echo#1', 'handler:Echo#0', 'handler:Echo#4']);
  // A handler with the same guard as one tried before it is never chosen; nothing of it runs.
  const handlers = membersOf(echo, 'handler');
  assert.deepEqual(handlers.map(item => item.data.shadowedBy ?? null), [null, null, null, null, 'handler:Echo#0']);
  assert.deepEqual(handlers[4].data.always, { sends: [], timers: [] });
  // The port is its method and every handler in it; one handler of several is its own branch.
  assert.deepEqual(codeFocus(design, { kind: 'input', id: 'Echo.in' }).members, ['input:Echo.in', ...method.data.handlers]);
  assert.deepEqual(codeFocus(design, { kind: 'handler', id: 'Echo#2' }).members, ['handler:Echo#2']);
});

test('a single outcome is stated without a share', async () => {
  const { units } = await built(await example('relay'));
  const [handler] = membersOf(classNamed(units, 'Decoder'), 'handler');
  assert.deepEqual(handler.data.alternatives.map(alternative => alternative.comment), ['works 820 ms, then emits decoded']);
});

test('an outcome comment states its work, its sends, its next state and its timers', async () => {
  const { outcomeComment } = await comments;
  assert.equal(outcomeComment({ probability: 1, durationMs: 820, emit: ['decoded'] }), 'works 820 ms, then emits decoded');
  assert.equal(outcomeComment({ probability: 1, durationMs: 0, emit: ['alert', 'save'] }),
    'works 0 ms, then emits alert and save');
  assert.equal(outcomeComment({ probability: 1, durationMs: 10, emit: [] }), 'works 10 ms and ends the path');
  assert.equal(outcomeComment({ probability: 1, durationMs: 0, emit: ['watered'], nextState: 'Wet',
    timers: [{ input: 'evaporate', delayMs: 12 }] }),
  'works 0 ms, then emits watered, then moves to Wet, and sets a timer for evaporate after 12 ms');
  assert.equal(outcomeComment({ probability: 1, durationMs: 3, emit: [], nextState: 'Dry' }),
    'works 3 ms and ends the path, then moves to Dry');
});

test('a port focuses its handler inside its class', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('relay'));
  const focus = codeFocus(design, { kind: 'input', id: 'Decoder.decode' });
  assert.equal(focus.unit.name, 'Decoder');
  assert.deepEqual(focus.members, ['input:Decoder.decode', 'handler:Decoder#0']);
  assert.equal(focus.context, 'unit');
});

test('an output port focuses its typed output member', async () => {
  const { codeFocus } = await codeModel;
  const focus = codeFocus(await built(await example('relay')), { kind: 'output', id: 'Forwarder.alert' });
  assert.equal(focus.unit.name, 'Forwarder');
  assert.deepEqual(focus.members, ['output:Forwarder.alert']);
});

test('an outcome focuses its own lines and the only handler of a port focuses its method', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('relay'));
  assert.deepEqual(codeFocus(design, { kind: 'handler', id: 'Forwarder#0' }).members, ['handler:Forwarder#0', 'input:Forwarder.forward']);
  assert.deepEqual(codeFocus(design, { kind: 'outcome', id: 'Forwarder#0/1' }).members, ['outcome:Forwarder#0/1']);
});

test('a timer focuses the line that schedules it and the method of the input it triggers', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('greenhouse-control'));
  const focus = codeFocus(design, { kind: 'timer', id: 'GrowingBed#2/0/t0' });
  assert.equal(focus.unit.name, 'GrowingBed');
  assert.deepEqual(focus.members, ['timer:GrowingBed#2/0/t0', 'input:GrowingBed.evaporate']);
});

test('a state focuses its declaration and every handler guarded by it or moving to it', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('greenhouse-control'));
  assert.deepEqual(codeFocus(design, { kind: 'state', id: 'GrowingBed:Wet' }).members,
    ['state:GrowingBed:Wet', 'handler:GrowingBed#1', 'handler:GrowingBed#2']);
});

test('a type nobody uses and a handler with no outcome still have a focus', async () => {
  const { blankModel } = await models;
  const { codeFocus } = await codeModel;
  const design = await builtDraft({ ...blankModel(), types: [{
    id: 'Idle', inputs: [{ id: 'poke', event: 'Poke' }], outputs: [], handlers: [{ input: 'poke', outcomes: [] }],
  }] });
  const typeFocus = codeFocus(design, { kind: 'type', id: 'Idle' });
  assert.equal(typeFocus.unit.name, 'Idle');
  assert.deepEqual(typeFocus.members, ['type:Idle', 'input:Idle.poke', 'handler:Idle#0']);
  const handlerFocus = codeFocus(design, { kind: 'handler', id: 'Idle#0' });
  assert.equal(handlerFocus.unit.name, 'Idle');
  assert.deepEqual(handlerFocus.members, ['handler:Idle#0', 'input:Idle.poke']);
  assert.deepEqual(handlerFocus.unit.members[1].data.alternatives, []);
});

test('an input port that no handler handles keeps a place in its class', async () => {
  const { blankModel } = await models;
  const { codeFocus } = await codeModel;
  const design = await builtDraft({ ...blankModel(), types: [{
    id: 'Deaf', inputs: [{ id: 'hear', event: 'Sound' }], outputs: [], handlers: [],
  }] });
  assert.deepEqual(codeFocus(design, { kind: 'input', id: 'Deaf.hear' }).members, ['input:Deaf.hear']);
  assert.deepEqual(design.units[0].members.map(item => [item.kind, item.data]),
    [['comment', { input: 'hear', event: 'Sound', unhandled: true }]]);
});

// Component types are global in a design, so a scope (the assembly a Code view was opened from) never changes
// where a type-level element's code is.
const scopedTargets = [
  ['relay', 'type', 'Forwarder'],
  ['relay', 'input', 'Forwarder.forward'],
  ['relay', 'output', 'Forwarder.alert'],
  ['relay', 'handler', 'Forwarder#0'],
  ['relay', 'outcome', 'Forwarder#0/1'],
  ['greenhouse-control', 'state', 'GrowingBed:Wet'],
  ['greenhouse-control', 'timer', 'GrowingBed#2/0/t0'],
];
for (const [exampleId, kind, id] of scopedTargets) {
  test(`a scoped ${kind} target focuses the same lines as the unscoped one`, async () => {
    const { codeFocus } = await codeModel;
    const design = await built(await example(exampleId));
    const focus = codeFocus(design, { kind, id });
    assert.notEqual(focus, null);
    assert.deepEqual(codeFocus(design, { kind, id, scope: 'left' }), focus);
  });
}

test('a scoped input target with no handler focuses its comment', async () => {
  const { blankModel } = await models;
  const { codeFocus } = await codeModel;
  const design = await builtDraft({ ...blankModel(), types: [{
    id: 'Deaf', inputs: [{ id: 'hear', event: 'Sound' }], outputs: [], handlers: [],
  }] });
  assert.deepEqual(codeFocus(design, { kind: 'input', id: 'Deaf.hear', scope: 'left' }).members, ['input:Deaf.hear']);
});

test('the label of a part of a type that is not in the design names the type from the id', async () => {
  const { codeTargetLabel } = await targets;
  const relay = await example('relay');
  assert.equal(codeTargetLabel({ kind: 'handler', id: 'Gone#0' }, relay), 'handler 1 of Gone');
  assert.equal(codeTargetLabel({ kind: 'outcome', id: 'Gone#0/1' }, relay), 'outcome 2 of the handler 1 of Gone');
});

test('a target that no longer exists has no focus', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('relay'));
  assert.equal(codeFocus(design, { kind: 'type', id: 'Gone' }), null);
  assert.equal(codeFocus(design, { kind: 'input', id: 'Decoder.gone' }), null);
  assert.equal(codeFocus(design, { kind: 'handler', id: 'Decoder#4' }), null);
  assert.equal(codeFocus(design, { kind: 'outcome', id: 'Decoder#0/3' }), null);
  assert.equal(codeFocus(design, { kind: 'state', id: 'Decoder:Ready' }), null);
});

test('a guarded handler carries its state and request class', async () => {
  const { units } = await built(await echoDesign());
  const echo = classNamed(units, 'Echo');
  const [guarded, general] = membersOf(echo, 'handler');
  assert.equal(guarded.data.state, 'Ready');
  assert.equal(guarded.data.requestClass, 'Priority');
  assert.equal(general.data.state, undefined);
  assert.equal(general.data.requestClass, undefined);
  assert.deepEqual(membersOf(echo, 'state').map(member => member.data), [{ state: 'Ready', initial: true }]);
});

test('every member of every example has a target of its own kind and a key that is its id', async () => {
  const { studioExamples } = await examples;
  const { codeTargetKey } = await targets;
  const { codeFocus } = await codeModel;
  for (const { id, model } of studioExamples) {
    const design = await built(structuredClone(model));
    for (const unit of design.units) {
      assert.equal(unit.id, codeTargetKey(unit.target), `${id} ${unit.id}`);
      for (const member of unit.members) {
        assert.equal(member.id, codeTargetKey(member.target), `${id} ${member.id}`);
        assert.notEqual(codeFocus(design, member.target), null, `${id} ${member.id}`);
      }
    }
  }
});

test('a target has a stable key and a label in the Studio\'s words', async () => {
  const { codeTargetKey, codeTargetLabel } = await targets;
  const relay = await example('relay');
  const greenhouse = await example('greenhouse-control');
  assert.equal(codeTargetKey({ kind: 'input', id: 'Decoder.decode' }), 'input:Decoder.decode');
  assert.notEqual(codeTargetKey({ kind: 'type', id: 'Decoder', scope: 'left' }), codeTargetKey({ kind: 'type', id: 'Decoder' }));
  assert.equal(codeTargetLabel({ kind: 'type', id: 'Decoder' }, relay), 'component type Decoder');
  assert.equal(codeTargetLabel({ kind: 'input', id: 'Decoder.decode' }, relay), 'port Decoder.decode');
  assert.equal(codeTargetLabel({ kind: 'output', id: 'Decoder.decoded' }, relay), 'port Decoder.decoded');
  assert.equal(codeTargetLabel({ kind: 'handler', id: 'Decoder#0' }, relay), 'handler for Decoder.decode');
  assert.equal(codeTargetLabel({ kind: 'outcome', id: 'Forwarder#0/1' }, relay), 'outcome 2 of the handler for Forwarder.forward');
  assert.equal(codeTargetLabel({ kind: 'state', id: 'GrowingBed:Wet' }, greenhouse), 'state Wet of GrowingBed');
  assert.equal(codeTargetLabel({ kind: 'timer', id: 'GrowingBed#2/0/t0' }, greenhouse), 'timer for GrowingBed.evaporate');
});

// Wiring: the top-level system and each assembly definition is one wiring scope. Creations and bindings live only in
// the scope that declares them; a binding between two hosts is marked as crossing; hosts, sites, links, workloads and
// the experiment focus the lines they place, carry or describe.

const unitOf = (design, kind, id) => design.units.find(unit => unit.kind === kind && unit.target.id === id);
const wiringOf = design => design.units.find(unit => unit.kind === 'wiring');
const sorted = ids => [...ids].sort();

/** Two hosts in two sites joined by one site link, one connection between them, and an unused site. */
async function sitesDesign() {
  const { blankModel } = await models;
  const pass = (id, input, output) => ({ id, inputs: [{ id: input, event: 'Frame' }], outputs: [{ id: output, event: 'Frame' }],
    handlers: [{ input, outcomes: [{ probability: 1, durationMs: 1, emit: [output] }] }] });
  const host = (id, site) => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0, site });
  return {
    ...blankModel(),
    types: [pass('Sender', 'offer', 'send'), pass('Store', 'receive', 'stored')],
    hosts: [host('Edge', 'Field'), host('Core', 'Office')],
    sites: [{ id: 'Field', latencyMs: 5, bandwidthMbps: 1 }, { id: 'Office', latencyMs: 0.2, bandwidthMbps: 1000 },
      { id: 'Spare', latencyMs: 2, bandwidthMbps: 100 }],
    siteLinks: [{ id: 'uplink', from: 'Field', to: 'Office', latencyMs: 40, bandwidthMbps: 50 }],
    instances: [{ id: 'sender', type: 'Sender', host: 'Edge', queue: 4 }, { id: 'store', type: 'Store', host: 'Core', queue: 4 }],
    connections: [{ id: 'forward', from: 'sender.send', to: 'store.receive', mode: 'queue', delayMs: 0 }],
  };
}

test('the relay is wired in one top-level unit: a creation per occurrence and a binding per connection', async () => {
  const design = await built(await example('relay'));
  const wiring = wiringOf(design);
  assert.equal(wiring.id, 'wiring:');
  assert.equal(membersOf(wiring, 'creation').length, 8);
  assert.equal(membersOf(wiring, 'binding').length, 10);
  const decoder = wiring.members.find(member => member.id === 'instance:decoder1');
  assert.equal(decoder.kind, 'creation');
  assert.deepEqual(decoder.data, { of: 'component', instance: 'decoder1', type: 'Decoder', host: 'Compute', queue: 16 });
});

test('a binding whose ends run on different hosts crosses from one to the other', async () => {
  const { codeTargetKey } = await targets;
  const wiring = wiringOf(await built(await example('relay')));
  const binding = id => wiring.members.find(member => member.id === `connection:${id}`);
  assert.deepEqual(binding('dispatch1').origin, { kind: 'crossing', from: 'Antenna', to: 'Compute' });
  assert.deepEqual(binding('decoded1').origin, { kind: 'crossing', from: 'Compute', to: 'Operations' });
  assert.deepEqual(binding('archive-frame').origin, { kind: 'authored' });
  assert.deepEqual(binding('dispatch1').refs.map(codeTargetKey),
    ['instance:receiver', 'output:Receiver.dispatch', 'instance:decoder1', 'input:Decoder.decode']);
});

test('an occurrence focuses its creation and the bindings of its ports', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('relay'));
  const focus = codeFocus(design, { kind: 'instance', id: 'decoder1' });
  assert.equal(focus.unit, wiringOf(design));
  assert.deepEqual(focus.members, ['instance:decoder1', 'connection:dispatch1', 'connection:decoded1']);
  assert.deepEqual(codeFocus(design, { kind: 'connection', id: 'live-alert' }).members, ['connection:live-alert']);
  assert.equal(codeFocus(design, { kind: 'instance', id: 'gone' }), null);
});

test('a host focuses the top-level wiring filtered to its creations and the bindings with an end on it', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('relay'));
  const focus = codeFocus(design, { kind: 'host', id: 'Compute' });
  assert.equal(focus.unit, wiringOf(design));
  assert.deepEqual(focus.filter, { host: 'Compute' });
  const decoders = [1, 2, 3, 4];
  assert.deepEqual(sorted(focus.members), sorted([
    ...decoders.map(index => `instance:decoder${index}`),
    ...decoders.flatMap(index => [`connection:dispatch${index}`, `connection:decoded${index}`]),
  ]));
  assert.equal(codeFocus(design, { kind: 'host', id: 'Nowhere' }), null);
});

test('an assembly definition is a class that wires its own members, and the system wires only its own', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('nested'));
  const link = unitOf(design, 'assembly-class', 'Link');
  assert.equal(link.name, 'Link');
  assert.deepEqual(membersOf(link, 'creation').map(member => [member.id, member.data.of]),
    [['instance:marker in Link', 'component'], ['assembly:inner in Link', 'assembly']]);
  assert.deepEqual(membersOf(link, 'binding').map(member => member.id), ['connection:mark-verified in Link']);
  assert.deepEqual(link.data, { hostRoles: ['processor'],
    inputs: [{ id: 'public-input:entry in Link', port: 'entry', event: 'Parcel',
      to: { member: 'inner', port: 'start', kind: 'assembly', definition: 'Leaf' } }],
    outputs: [{ id: 'public-output:exit in Link', port: 'exit', event: 'Parcel',
      from: { member: 'marker', port: 'done', kind: 'instance', type: 'Stamp' } }] });
  const wiring = wiringOf(design);
  assert.deepEqual(wiring.members.filter(member => member.kind !== 'comment').map(member => member.id),
    ['assembly:left', 'assembly:right', 'connection:between-links']);
  const linkIds = new Set(link.members.map(member => member.id));
  assert.ok(wiring.members.every(member => !linkIds.has(member.id)));

  const marker = codeFocus(design, { kind: 'instance', id: 'marker', scope: 'Link' });
  assert.equal(marker.unit, link);
  assert.deepEqual(marker.members, ['instance:marker in Link', 'connection:mark-verified in Link']);
  assert.deepEqual(codeFocus(design, { kind: 'assembly', id: 'left' }).members, ['assembly:left', 'connection:between-links']);
  const definition = codeFocus(design, { kind: 'assembly-definition', id: 'Link' });
  assert.equal(definition.unit, link);
  assert.deepEqual(definition.members, [link.id, ...link.members.map(member => member.id)]);
  assert.equal(codeFocus(design, { kind: 'host', id: 'physical' }).members.length, 3);
});

test('a public port of an assembly focuses its own line in the assembly\'s class', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('nested'));
  const link = unitOf(design, 'assembly-class', 'Link');
  assert.deepEqual(codeFocus(design, { kind: 'public-input', id: 'entry', scope: 'Link' }),
    { unit: link, members: ['public-input:entry in Link'], context: 'unit' });
  assert.deepEqual(codeFocus(design, { kind: 'public-output', id: 'exit', scope: 'Link' }).members, ['public-output:exit in Link']);
  assert.equal(codeFocus(design, { kind: 'public-input', id: 'exit', scope: 'Link' }), null);
  assert.equal(codeFocus(design, { kind: 'public-input', id: 'entry' }), null);
});

test('a host role of an assembly focuses the creations its class places on that role', async () => {
  const { codeFocus } = await codeModel;
  const model = await example('nested');
  const link = model.assemblyLibrary.find(item => item.id === 'Link');
  link.hostRoles = ['processor', 'stamper'];
  link.instances.find(item => item.id === 'marker').host = 'stamper';
  for (const occurrence of model.assemblies.filter(item => item.definition === 'Link')) occurrence.hosts.stamper = 'physical';
  const design = await built(model);
  const unit = unitOf(design, 'assembly-class', 'Link');
  assert.deepEqual(codeFocus(design, { kind: 'host-role', id: 'stamper', scope: 'Link' }),
    { unit, members: ['instance:marker in Link'], context: 'unit' });
  // A nested occurrence is placed on every role its host roles are bound to.
  assert.deepEqual(codeFocus(design, { kind: 'host-role', id: 'processor', scope: 'Link' }).members, ['assembly:inner in Link']);
  assert.equal(codeFocus(design, { kind: 'host-role', id: 'elsewhere', scope: 'Link' }), null);
});

test('every binding member id is unique across all units of every example', async () => {
  const { studioExamples } = await examples;
  for (const { id, model } of studioExamples) {
    const design = await built(structuredClone(model));
    const ids = design.units.flatMap(unit => membersOf(unit, 'binding').map(member => member.id));
    assert.equal(new Set(ids).size, ids.length, id);
  }
});

test('a connector instance focuses its creation and its attachments, and an attachment its one binding', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('notifications'));
  const creation = wiringOf(design).members.find(member => member.id === 'connector:notifications');
  assert.deepEqual(creation.data, { of: 'connector', connector: 'notifications', type: 'NoticeChannel',
    concept: 'connector:publish-subscribe', settings: { delayMs: 3 }, roles: { publisher: 'publish', subscriber: 'deliver' } });
  assert.deepEqual(codeFocus(design, { kind: 'connector', id: 'notifications' }).members,
    ['connector:notifications', ...[0, 1, 2, 3].map(index => `attachment:notifications#${index}`)]);
  const urgent = codeFocus(design, { kind: 'attachment', id: 'notifications#2' });
  assert.deepEqual(urgent.members, ['attachment:notifications#2']);
  assert.deepEqual(urgent.unit.members.find(member => member.id === 'attachment:notifications#2').data,
    { via: 'attachment', connector: 'notifications', index: 2, role: 'deliver', direction: 'output',
      endpoint: { member: 'alerts', port: 'receive', kind: 'instance', type: 'Subscriber' }, match: 'urgent',
      hosts: ['MessageHost'] });
});

test('a connector instance with no attachments still focuses its creation line', async () => {
  const { codeFocus } = await codeModel;
  const model = await example('notifications');
  model.connectorInstances.push({ id: 'quiet', type: 'NoticeChannel', attachments: [] });
  const design = await builtDraft(model);
  const focus = codeFocus(design, { kind: 'connector', id: 'quiet' });
  assert.equal(focus.unit, wiringOf(design));
  assert.deepEqual(focus.members, ['connector:quiet']);
});

test('a customized connector type is created by its own name instead of a catalog concept', async () => {
  const model = await example('notifications');
  model.connectorTypes[0].elements = [{ kind: 'distribute', to: 'matching' }];
  const creation = wiringOf(await builtDraft(model)).members.find(member => member.id === 'connector:notifications');
  assert.equal(creation.data.concept, null);
});

test('a workload is a comment where it arrives and where it completes, in the classes of those ports', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('relay'));
  const arrival = unitOf(design, 'component-class', 'Receiver').members.find(member => member.id === 'workload:contact');
  assert.deepEqual(arrival.data, { workload: 'contact', arrives: { input: 'receive', text: 'contact arrives here every 250 ms',
    completesAt: { type: 'Archive', output: 'written' } } });
  assert.ok(arrival.refs.some(ref => ref.kind === 'output' && ref.id === 'Archive.written'));
  const completion = unitOf(design, 'component-class', 'Archive').members.find(member => member.id === 'workload:contact');
  assert.deepEqual(completion.data, { workload: 'contact', completes: { output: 'written', text: 'contact completes here within 1,200 ms' } });
  const focus = codeFocus(design, { kind: 'workload', id: 'contact' });
  assert.equal(focus.unit.name, 'Receiver');
  assert.deepEqual(focus.members, ['workload:contact']);
});

test('a workload at an assembly boundary is told in the class of the component behind it', async () => {
  const design = await built(await example('nested'));
  const verify = unitOf(design, 'component-class', 'Verify').members.find(member => member.id === 'workload:parcels');
  assert.equal(verify.data.arrives.input, 'take');
  const stamp = unitOf(design, 'component-class', 'Stamp').members.find(member => member.id === 'workload:parcels');
  assert.equal(stamp.data.completes.output, 'done');
});

test('workload comments state the arrivals and the response measure', async () => {
  const { workloadComment } = await comments;
  assert.deepEqual(workloadComment({ id: 'contact', schedule: 'periodic', startMs: 0, intervalMs: 250, deadlineMs: 1200 }),
    { arrives: 'contact arrives here every 250 ms', completes: 'contact completes here within 1,200 ms' });
  assert.deepEqual(workloadComment({ id: 'items', schedule: 'poisson', startMs: 0, intervalMs: 100, deadlineMs: 100, onTimeTarget: 0.95 }),
    { arrives: 'items arrives here at random, every 100 ms on average',
      completes: 'items completes here within 100 ms for at least 95% of requests' });
  assert.deepEqual(workloadComment({ id: 'urgent', schedule: 'once', startMs: 0, intervalMs: null, deadlineMs: 6, requestClass: 'urgent' }),
    { arrives: 'urgent arrives here once, at 0 ms, as request class urgent', completes: 'urgent completes here within 6 ms' });
});

test('a network link is a comment on the bindings it carries', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('relay'));
  const focus = codeFocus(design, { kind: 'network-link', id: 'ground-ingest' });
  assert.equal(focus.unit, wiringOf(design));
  assert.deepEqual(focus.members, ['network-link:ground-ingest', ...[1, 2, 3, 4].map(index => `connection:dispatch${index}`)]);
  const comment = focus.unit.members.find(member => member.id === 'network-link:ground-ingest');
  assert.equal(comment.data.text, 'over network link ground-ingest: 2 ms, 100 Mbps');
});

test('sites and site links are comments on the bindings they carry, and a site that carries none says so', async () => {
  const { codeFocus } = await codeModel;
  const design = await builtDraft(await sitesDesign());
  assert.equal(codeFocus(design, { kind: 'host', id: 'Edge' }).members.length, 2);
  assert.deepEqual(codeFocus(design, { kind: 'site-link', id: 'uplink' }).members, ['site-link:uplink', 'connection:forward']);
  assert.deepEqual(codeFocus(design, { kind: 'site', id: 'Field' }).members, ['site:Field', 'connection:forward']);
  assert.equal(codeFocus(design, { kind: 'site', id: 'Spare' }).unit.data.heading, 'Site Spare carries no traffic between hosts.');
  assert.equal(codeFocus(design, { kind: 'site', id: 'Gone' }), null);
  const forward = wiringOf(design).members.find(member => member.id === 'connection:forward');
  assert.deepEqual(forward.origin, { kind: 'crossing', from: 'Edge', to: 'Core' });
});

test('the experiment is a comment in the top-level wiring', async () => {
  const { codeFocus } = await codeModel;
  const focus = codeFocus(await built(await example('relay')), { kind: 'experiment', id: 'experiment' });
  assert.deepEqual(focus.members, ['experiment:experiment']);
  assert.equal(focus.unit.members.find(member => member.id === 'experiment:experiment').data.text,
    'experiment: 23,000 ms simulated, 8 runs, seed 17');
});

/** The notifications design with two subscribers moved to their own hosts, each joined to MessageHost by a link. */
async function spreadNotifications() {
  const model = await example('notifications');
  const host = id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 });
  model.hosts.push(host('Far'), host('Other'));
  model.instances.find(item => item.id === 'alerts').host = 'Far';
  model.instances.find(item => item.id === 'digest').host = 'Other';
  model.networkLinks = [
    { id: 'l1', from: 'MessageHost', to: 'Far', latencyMs: 1, bandwidthMbps: 10, bidirectional: true },
    { id: 'l2', from: 'MessageHost', to: 'Other', latencyMs: 1, bandwidthMbps: 10, bidirectional: true },
  ];
  return model;
}

/** The nested example with one occurrence of Link whose two host roles are bound to two hosts joined by `wan`. */
async function splitAssembly() {
  const model = await example('nested');
  const link = model.assemblyLibrary.find(item => item.id === 'Link');
  link.hostRoles = ['processor', 'stamper'];
  link.instances.find(item => item.id === 'marker').host = 'stamper';
  model.hosts.push({ id: 'Far', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 });
  model.networkLinks = [{ id: 'wan', from: 'physical', to: 'Far', latencyMs: 9, bandwidthMbps: 1, bidirectional: true }];
  model.assemblies = [{ id: 'left', definition: 'Link', hosts: { processor: 'physical', stamper: 'Far' } }];
  model.connections = [];
  model.workloads[0].completion = 'left.exit';
  model.styleClaims = model.styleClaims.filter(claim => claim.inAssembly === 'left');
  return model;
}

test('an attachment of a connector that reaches several hosts names every crossing, and each link carries it', async () => {
  const { codeFocus } = await codeModel;
  const design = await builtDraft(await spreadNotifications());
  const publish = wiringOf(design).members.find(member => member.id === 'attachment:notifications#0');
  assert.deepEqual(publish.origin, { kind: 'crossing', from: 'MessageHost', to: 'Far',
    also: [{ from: 'MessageHost', to: 'Other' }] });
  const digest = wiringOf(design).members.find(member => member.id === 'attachment:notifications#3');
  assert.deepEqual(digest.origin, { kind: 'crossing', from: 'MessageHost', to: 'Other' });
  assert.deepEqual(codeFocus(design, { kind: 'network-link', id: 'l2' }).members,
    ['network-link:l2', 'attachment:notifications#0', 'attachment:notifications#3']);
});

test('a crossing names every pair of hosts in its origin mark', async () => {
  const { originMark } = await comments;
  assert.equal(originMark({ kind: 'crossing', from: 'A', to: 'B', also: [{ from: 'A', to: 'C' }] }),
    'crosses A to B, crosses A to C');
});

test('a host reading includes the connector instances whose attachments it keeps', async () => {
  const { codeFocus } = await codeModel;
  const focus = codeFocus(await builtDraft(await spreadNotifications()), { kind: 'host', id: 'Far' });
  assert.deepEqual(focus.members, ['instance:alerts', 'connector:notifications', 'attachment:notifications#2']);
  const whole = codeFocus(await built(await example('notifications')), { kind: 'host', id: 'MessageHost' });
  assert.ok(whole.members.includes('connector:notifications'));
});

test('a host with nothing placed on it has a Code view that says so', async () => {
  const { codeFocus } = await codeModel;
  const model = await example('relay');
  model.hosts.push({ id: 'Idle', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 });
  const focus = codeFocus(await builtDraft(model), { kind: 'host', id: 'Idle' });
  assert.deepEqual([focus.unit.kind, focus.unit.data.heading, focus.filter], ['comment-block', 'Nothing is placed on host Idle.', undefined]);
});

test('traffic that crosses hosts inside an assembly occurrence crosses on its creation line, which the link carries', async () => {
  const { codeFocus } = await codeModel;
  const design = await builtDraft(await splitAssembly());
  const left = wiringOf(design).members.find(member => member.id === 'assembly:left');
  assert.deepEqual(left.origin, { kind: 'crossing', from: 'physical', to: 'Far' });
  assert.deepEqual(codeFocus(design, { kind: 'network-link', id: 'wan' }).members, ['network-link:wan', 'assembly:left']);
  const link = unitOf(design, 'assembly-class', 'Link');
  // Inside the class its ends are host roles, so no line of it crosses (its lines state their style roles).
  assert.ok(link.members.every(member => member.origin.kind !== 'crossing'));
});

test('a draft with missing numbers or a missing type still has code', async () => {
  const { blankModel } = await models;
  const design = await builtDraft({ ...blankModel(), experiment: {}, types: [],
    hosts: [{ id: 'A' }, { id: 'B' }], networkLinks: [{ id: 'ab', from: 'A', to: 'B' }],
    instances: [{ id: 'x', host: 'A' }, { id: 'y', type: 'Gone', host: 'B' }],
    connections: [{ id: 'c', from: 'x.out', to: 'y.in', mode: 'queue' }],
    workloads: [{ id: 'w', target: 'x.in', schedule: 'periodic' }] });
  assert.ok(wiringOf(design));
});

// Routing attachments: a built-in policy is passed to its output; an inline policy is a class of the design.

test('a routing attachment focuses its output, declared with the framework class of its built-in policy', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('relay'));
  const focus = codeFocus(design, { kind: 'route', id: 'Receiver.dispatch' });
  assert.equal(focus.unit.name, 'Receiver');
  assert.deepEqual(focus.members, ['output:Receiver.dispatch']);
  assert.deepEqual(focus.framework, [{ concept: 'policy:round-robin' }]);
  const output = classNamed(design.units, 'Receiver').members.find(member => member.id === 'output:Receiver.dispatch');
  assert.deepEqual(output.data.routing, { policy: 'round-robin', telemetry: 'sees receiver state as it is' });
  assert.equal(codeFocus(design, { kind: 'route', id: 'Decoder.decoded' }), null);
});

/** Relay whose Receiver routes by an inline program, with telemetry and per-receiver weights. */
async function inlineRouting() {
  const model = await example('relay');
  model.types[0].routes = [{ output: 'dispatch', telemetry: { kind: 'sampled', periodMs: 50, delayMs: 5 },
    weights: { 'decoder1.decode': 2, 'decoder2.decode': 1 },
    policy: { version: 1, steps: [{ op: 'filter', field: 'eligible' }, { op: 'minimize', by: { field: 'outstanding', ledger: 'offers' } },
      { op: 'first' }], onChoose: [{ op: 'reserve', ledger: 'offers' }], onSettle: [{ op: 'release', ledger: 'offers' }] } }];
  return model;
}

test('an inline routing policy is a policy class of the design that fills the framework interface as a stub', async () => {
  const { codeFocus } = await codeModel;
  const design = await builtDraft(await inlineRouting());
  const policy = design.units.find(unit => unit.kind === 'policy-class');
  assert.deepEqual(policy.target, { kind: 'route', id: 'Receiver.dispatch' });
  assert.equal(policy.base.concept, 'policy-interface');
  assert.deepEqual(policy.data, {
    telemetry: 'sees receiver state sampled every 50 ms, 5 ms late',
    choose: ['keep the eligible receivers', 'keep those with the fewest items outstanding in ledger offers',
      'take the first', 'then count the chosen receiver\'s item in ledger offers'],
    settled: ['remove the receiver\'s item from ledger offers'],
  });
  const output = classNamed(design.units, 'Receiver').members.find(member => member.id === 'output:Receiver.dispatch');
  assert.equal(output.data.routing.policy, null);
  assert.equal(output.data.routing.policyUnit, policy.id);
  assert.deepEqual(output.data.routing.policyTarget, policy.target);
  // A weight is a fact of the connection it weighs, so its binding carries it.
  const bindings = membersOf(wiringOf(design), 'binding');
  assert.equal(bindings.find(member => member.id === 'connection:dispatch1').data.weight, 2);
  assert.equal(bindings.find(member => member.id === 'connection:dispatch2').data.weight, 1);
  assert.ok(!('weight' in bindings.find(member => member.id === 'connection:dispatch3').data));
  const focus = codeFocus(design, { kind: 'route', id: 'Receiver.dispatch' });
  assert.deepEqual(focus.members, ['output:Receiver.dispatch']);
  assert.deepEqual(focus.also.map(item => [item.unit, item.members]), [[policy, [policy.id]]]);
  assert.deepEqual(focus.framework, [{ concept: 'policy-interface' }]);
});

// Style claims: a role's framework base class, roles on creation lines, and the claim's own reading.

const withClaims = (model, ...claims) => ({ ...model, styleClaims: claims });
const pipesAndFilters = (id, roles) => ({ id, profile: 'pipes-and-filters', roles });

test('a type whose every occurrence plays one enforcing role extends that role\'s base class', async () => {
  const { suggestStyleRoles } = await import('../../js/architecture-studio/style-guidance.mjs');
  const pipeline = await example('pipeline');
  const design = await built(withClaims(pipeline, pipesAndFilters('pipeline', suggestStyleRoles(pipeline, 'pipes-and-filters'))));
  const stage = classNamed(design.units, 'Stage');
  assert.deepEqual(stage.base, { concept: 'role:pipes-and-filters/filter',
    origin: { kind: 'style', claim: 'pipeline', role: 'filter', label: 'Pipes and filters' } });
  const creations = membersOf(wiringOf(design), 'creation');
  assert.deepEqual(creations.map(member => member.origin.kind), ['authored', 'authored']);
});

test('a type whose occurrences play different roles extends Component, and each creation states its role', async () => {
  const design = await built(withClaims(await example('pipeline'),
    pipesAndFilters('pipeline', { source: ['inspect'], filter: [], sink: ['pack'] })));
  assert.deepEqual(classNamed(design.units, 'Stage').base, { concept: 'component' });
  const style = role => ({ kind: 'style', claim: 'pipeline', role, label: 'Pipes and filters' });
  assert.deepEqual(membersOf(wiringOf(design), 'creation').map(member => member.origin), [style('source'), style('sink')]);
});

test('a type with roles from two claims extends the first claim\'s base class and names the others', async () => {
  const design = await built(withClaims(await example('pipeline'),
    pipesAndFilters('first', { filter: ['inspect', 'pack'] }),
    { id: 'second', profile: 'workflow', roles: { source: [], step: ['inspect', 'pack'], sink: [] } }));
  const stage = classNamed(design.units, 'Stage');
  assert.equal(stage.base.concept, 'role:pipes-and-filters/filter');
  const others = stage.members.filter(member => member.target.kind === 'style-claim');
  assert.deepEqual(others.map(member => [member.id, member.origin]), [['style-claim:second',
    { kind: 'style', claim: 'second', role: 'step', label: 'Workflow' }]]);
});

test('a role whose rules leave every connector open has no base class, so its type extends Component', async () => {
  const design = await built(await example('checkout'));
  assert.deepEqual(classNamed(design.units, 'Gateway').base, { concept: 'component' });
  const gateway = membersOf(wiringOf(design), 'creation').find(member => member.id === 'instance:gateway');
  assert.deepEqual(gateway.origin, { kind: 'style', claim: 'checkout-services', role: 'gateway', label: 'Microservices' });
});

test('a base class exists only for a role an allow-routes rule names, and only where it restricts the connectors', async () => {
  const { enforcingRoles } = await codeModel;
  const { styleProfiles } = await engine;
  const roles = enforcingRoles();
  for (const { profile, role } of roles) {
    const routes = styleProfiles[profile].rules.filter(rule => rule.kind === 'allow-routes').flatMap(rule => rule.routes);
    assert.ok(routes.some(route => route.from === role || route.to === role), `${profile}/${role}`);
  }
  const of = (profile, role) => roles.find(item => item.profile === profile && item.role === role);
  const filter = of('pipes-and-filters', 'filter');
  assert.deepEqual([filter.concept, filter.className, filter.bindsOver, filter.waits],
    ['role:pipes-and-filters/filter', 'Filter', ['queue', 'pipe'], null]);
  // A route that fixes waiting is part of what the class permits: a main program's calls wait for their reply.
  assert.deepEqual([of('main-subroutine', 'main').bindsOver, of('main-subroutine', 'main').waits], [['call', 'call-return'], true]);
  assert.deepEqual([of('client-server', 'client').bindsOver, of('client-server', 'client').waits], [['call', 'call-return'], null]);
  // A role whose routes name no connector binds no output; one name that permits the same is one class.
  assert.equal(of('workflow', 'sink').concept, 'role:pipes-and-filters/sink');
  assert.deepEqual(of('workflow', 'sink').bindsOver, []);
  // The same name restricting differently is one class per profile, prefixed with the profile.
  assert.equal(of('pipes-and-filters', 'source').className, 'PipesAndFiltersSource');
  assert.equal(of('workflow', 'source').className, 'WorkflowSource');
  // No class for a role that may send over every connector, nor for one a connector plays.
  assert.equal(of('microservice', 'gateway'), undefined);
  assert.equal(of('publish-subscribe', 'channel'), undefined);
});

test('a style claim reads as its roles with their base classes, then its rules, each held in the code or not', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(withClaims(await example('pipeline'), pipesAndFilters('pipeline', { filter: ['inspect', 'pack'] })));
  const focus = codeFocus(design, { kind: 'style-claim', id: 'pipeline' });
  assert.equal(focus.unit.kind, 'comment-block');
  assert.deepEqual(focus.members, [focus.unit.id, ...focus.unit.members.map(member => member.id)]);
  const rules = focus.unit.members.filter(member => member.target.kind === 'style-rule');
  assert.deepEqual(rules.map(member => member.target.id), ['pipeline/typed-pipe', 'pipeline/no-feedback']);
  const text = line => line.map(piece => (typeof piece === 'string' ? piece : piece.concept)).join('');
  // A rule as a whole holds only where a class enforces all of it; the part a class enforces is named.
  assert.deepEqual(rules[0].data.lines.slice(-2).map(text), [
    'role:pipes-and-filters/filter binds its outputs only over line:queue or connector:pipe — holds in the code',
    'which roles may receive, and what source and sink send — checked by the Studio',
  ]);
  assert.deepEqual(rules[1].data.lines.slice(1).map(text), ['checked by the Studio']);
  assert.deepEqual(focus.also.map(item => [item.unit.name, item.members]), [['Stage', ['type:Stage']]]);
  assert.deepEqual(focus.framework, [{ concept: 'role:pipes-and-filters/filter' }]);
  assert.equal(codeFocus(design, { kind: 'style-claim', id: 'gone' }), null);
});

test('a routing rule is checked by the Studio when a type with that role does not extend its base class', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(withClaims(await example('pipeline'),
    pipesAndFilters('pipeline', { source: ['inspect'], filter: [], sink: ['pack'] })));
  const focus = codeFocus(design, { kind: 'style-claim', id: 'pipeline' });
  const [routes] = focus.unit.members.filter(member => member.target.kind === 'style-rule');
  assert.deepEqual(routes.data.lines.at(-1), ['checked by the Studio']);
  // The claim says why the type extends Component.
  const [note] = focus.unit.members.filter(member => member.target.kind === 'style-note');
  assert.deepEqual(note.data.lines[0].map(piece => (typeof piece === 'string' ? piece : piece.target.id)).join(''),
    'Stage extends Component: its occurrences play different roles (inspect source, pack sink)');
  assert.deepEqual(focus.also.map(item => [item.unit.name, item.members]), [['System', ['instance:inspect', 'instance:pack']]]);
});

// Applied tactics: their lines in the wiring of their scope, and their own before and after.

async function relayWithTactics(...tactics) {
  const { tacticRequestFor } = await import('../../js/architecture-studio/tactic-catalog.mjs');
  const { inspectArchitecture, planTactic } = await engine;
  let model = { ...await example('relay'), tacticApplications: [] };
  for (const [tactic, instanceId] of tactics) {
    const item = { kind: 'instance', record: model.instances.find(instance => instance.id === instanceId) };
    model = planTactic(model, tacticRequestFor(tactic, item, inspectArchitecture(model)).request).after;
  }
  return model;
}

const added = { kind: 'tactic', id: 'tactic-1', change: 'added' };

test('replicate and distribute adds a creation and its bindings, marked with the tactic, until it is removed', async () => {
  const model = await relayWithTactics(['replicate-and-distribute', 'alerts']);
  const wiring = wiringOf(await built(model));
  const byTactic = wiring.members.filter(member => member.origin.kind === 'tactic');
  assert.deepEqual(byTactic.map(member => [member.id, member.origin.change]), [
    ['instance:alerts-replica', 'added'], ['connection:live-alert', 'changed'], ['connection:live-alert-alerts-replica', 'added'],
  ]);
  const replica = byTactic[0];
  assert.deepEqual(replica.data, { of: 'component', instance: 'alerts-replica', type: 'AlertReceiver', host: 'Antenna', queue: 16 });
  assert.deepEqual(byTactic[2].data.to, { member: 'alerts-replica', port: 'notify', kind: 'instance', type: 'AlertReceiver' });
  assert.equal(byTactic[2].data.mode, 'dispatch');
  assert.equal(byTactic[1].data.concept, 'line:dispatch');
  // The replica follows the component it copies.
  const creations = membersOf(wiring, 'creation').map(member => member.id);
  assert.equal(creations.indexOf('instance:alerts-replica'), creations.indexOf('instance:alerts') + 1);
  const removed = wiringOf(await built({ ...model, tacticApplications: [] }));
  assert.ok(removed.members.every(member => member.origin.kind !== 'tactic'));
  assert.ok(!removed.members.some(member => member.id === 'instance:alerts-replica'));
});

test('increase waiting capacity changes the creation of its component', async () => {
  const wiring = wiringOf(await built(await relayWithTactics(['increase-waiting-capacity', 'archive'])));
  const archive = wiring.members.find(member => member.id === 'instance:archive');
  assert.deepEqual(archive.origin, { kind: 'tactic', id: 'tactic-1', change: 'changed' });
  assert.equal(archive.data.queue, 32);
});

test('without an inspection the design\'s code has no tactic lines and no error', async () => {
  const wiring = wiringOf(await builtDraft(await relayWithTactics(['replicate-and-distribute', 'alerts'])));
  assert.ok(wiring.members.every(member => member.origin.kind !== 'tactic'));
});

test('an applied tactic shows the wiring before and after it, with its own lines in focus', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await relayWithTactics(['increase-waiting-capacity', 'archive'],
    ['replicate-and-distribute', 'alerts']));
  const focus = codeFocus(design, { kind: 'tactic', id: 'tactic-2' });
  assert.equal(focus.title, 'Before tactic-2');
  assert.deepEqual(focus.members, ['instance:alerts', 'connection:live-alert']);
  assert.ok(!focus.unit.members.some(member => member.id === 'instance:alerts-replica'));
  // The earlier tactic is already part of the design the later one starts from.
  assert.equal(focus.unit.members.find(member => member.id === 'instance:archive').data.queue, 32);
  assert.deepEqual(focus.also.map(item => [item.title, item.members]), [['After tactic-2',
    ['instance:alerts-replica', 'connection:live-alert', 'connection:live-alert-alerts-replica']]]);
  assert.deepEqual(focus.also[0].unit.members.find(member => member.id === 'instance:alerts-replica').origin,
    { ...added, id: 'tactic-2' });
  assert.deepEqual(focus.framework, [{ concept: 'line:dispatch' }]);
  assert.equal(codeFocus(design, { kind: 'tactic', id: 'tactic-9' }), null);
});

test('a tactic inside an assembly occurrence marks the occurrence and shows the changed class in its own view', async () => {
  const { codeFocus } = await codeModel;
  const { planTactic } = await engine;
  const model = planTactic(await example('nested'), { id: 'increase-waiting-capacity', instanceId: 'left/marker', capacity: 40 }).after;
  const design = await built(model);
  const left = wiringOf(design).members.find(member => member.id === 'assembly:left');
  assert.deepEqual(left.origin, { kind: 'tactic', id: 'tactic-1', change: 'inside' });
  // The assembly's class stays as authored.
  const marker = unitOf(design, 'assembly-class', 'Link').members.find(member => member.id === 'instance:marker in Link');
  assert.equal(marker.data.queue, 16);
  const focus = codeFocus(design, { kind: 'tactic', id: 'tactic-1' });
  assert.deepEqual(focus.also.map(item => [item.title, item.members]), [['After tactic-1', ['assembly:left']],
    ['Before tactic-1: Link', ['instance:marker in Link']], ['After tactic-1: Link', ['instance:marker in Link']]]);
  const changed = focus.also[2].unit.members.find(member => member.id === 'instance:marker in Link');
  assert.equal(changed.data.queue, 40);
  assert.deepEqual(changed.origin, { kind: 'tactic', id: 'tactic-1', change: 'changed' });
});

test('two claims on occurrences of one assembly each state their roles in its class and each show that code', async () => {
  const { codeFocus } = await codeModel;
  const { originMark } = await comments;
  const design = await built(await example('nested'));
  const link = unitOf(design, 'assembly-class', 'Link');
  // An assembly class holds its members, so it never extends a role class; Stamp's marker leaves the claim.
  assert.equal(link.base.concept, 'component');
  assert.equal(unitOf(design, 'component-class', 'Stamp').base.concept, 'component');
  const marker = link.members.find(member => member.id === 'instance:marker in Link');
  const claims = [marker.origin, ...marker.origin.alongside].map(origin => origin.claim);
  assert.deepEqual(claims.sort(), ['pipeline-left', 'pipeline-right']);
  assert.equal(originMark(marker.origin), 'role sink in Pipes and filters');
  for (const claim of ['pipeline-left', 'pipeline-right']) {
    const focus = codeFocus(design, { kind: 'style-claim', id: claim });
    assert.deepEqual(focus.also.map(item => [item.unit.name, item.members]),
      [['Link', ['instance:marker in Link', 'assembly:inner in Link']]], claim);
  }
});

// Rule 1 of the style layer: a class extends a role class only when that is true for everything the class does.

/** The inspection pipeline with `pack` of a type of its own, so that Stage has one occurrence, `inspect`. */
async function pipelineOfTwoTypes(claimed) {
  const model = await example('pipeline');
  model.types.push({ ...structuredClone(model.types[0]), id: 'Packer' });
  model.instances.find(instance => instance.id === 'pack').type = 'Packer';
  return withClaims(model, pipesAndFilters('pipeline', { filter: [claimed] }));
}

const noteText = member => member.data.lines[0].map(piece => (typeof piece === 'string' ? piece : piece.target?.id ?? piece.concept)).join('');
const notesOf = (design, claim) => design.units.find(unit => unit.id === `style-claim:${claim}`).members
  .filter(member => member.target.kind === 'style-note').map(noteText);

test('a class whose occurrence sends over a line to a component outside the claim extends Component', async () => {
  const design = await built(await pipelineOfTwoTypes('inspect'));
  assert.deepEqual(classNamed(design.units, 'Stage').base, { concept: 'component' });
  assert.deepEqual(notesOf(design, 'pipeline'), ['Stage extends Component: inspect has a binding that leaves the claim']);
});

test('a class whose occurrence receives over a line from a component outside the claim extends Component', async () => {
  const design = await built(await pipelineOfTwoTypes('pack'));
  assert.deepEqual(classNamed(design.units, 'Packer').base, { concept: 'component' });
  assert.deepEqual(notesOf(design, 'pipeline'), ['Packer extends Component: pack has a binding that leaves the claim']);
});

test('a class with an occurrence the claim does not name extends Component, even when that occurrence is unbound', async () => {
  const model = withClaims(await example('pipeline'), pipesAndFilters('pipeline', { filter: ['inspect', 'pack'] }));
  model.instances.push({ ...model.instances[0], id: 'spare' });
  const design = await builtDraft(model);
  assert.deepEqual(classNamed(design.units, 'Stage').base, { concept: 'component' });
  assert.deepEqual(notesOf(design, 'pipeline'), ['Stage extends Component: spare lies outside the claim']);
});

test('a main program that calls without waiting for the reply extends Component, and the claim says why', async () => {
  const { blankModel } = await models;
  const request = id => ({ id, event: 'Request' });
  const host = { id: 'Machine', slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 30, downW: 0 };
  const done = { probability: 1, durationMs: 1, emit: [] };
  const design = await builtDraft({
    ...blankModel(), hosts: [host],
    types: [{ id: 'Program', inputs: [request('start')], outputs: [request('call')], handlers: [{ input: 'start', outcomes: [done] }] },
      { id: 'Routine', inputs: [request('take')], outputs: [], handlers: [{ input: 'take', outcomes: [done] }] }],
    instances: [{ id: 'page', type: 'Program', host: 'Machine', queue: 0 }, { id: 'app', type: 'Routine', host: 'Machine', queue: 0 }],
    connectorTypes: [{ id: 'Later', kind: 'call-return', settings: { blocking: false }, roles: [
      { id: 'caller', direction: 'input', event: 'Request' }, { id: 'callee', direction: 'output', event: 'Request' }] }],
    connectorInstances: [{ id: 'lookup', type: 'Later', attachments: [
      { role: 'caller', endpoint: 'page.call' }, { role: 'callee', endpoint: 'app.take' }] }],
    styleClaims: [{ id: 'program', profile: 'main-subroutine', roles: { main: ['page'], subroutine: ['app'] } }],
  });
  assert.deepEqual(classNamed(design.units, 'Program').base, { concept: 'component' });
  assert.equal(classNamed(design.units, 'Routine').base.concept, 'role:main-subroutine/subroutine');
  assert.deepEqual(notesOf(design, 'program'), ['Program extends Component: page sends over connector:call-return-async, '
    + 'a call whose caller does not wait, which the main role does not allow']);
});

test('every claim that names a type says why its class extends Component or where its role is stated', async () => {
  const design = await built(withClaims(await example('pipeline'),
    pipesAndFilters('first', { source: ['inspect'], sink: ['pack'] }),
    { id: 'second', profile: 'workflow', roles: { source: [], step: ['inspect', 'pack'], sink: [] } }));
  assert.deepEqual(notesOf(design, 'second'), ['Stage extends Component: only the first claim that names it, first, decides its base class']);

  const based = await built(withClaims(await example('pipeline'), pipesAndFilters('first', { filter: ['inspect', 'pack'] }),
    pipesAndFilters('second', { source: [], filter: [], sink: ['inspect', 'pack'] })));
  const sink = based.units.find(unit => unit.id === 'style-claim:second').members.find(member => member.id === 'style-role:second/sink');
  assert.equal(sink.data.lines.map(line => line.map(piece => (typeof piece === 'string' ? piece : piece.target?.id ?? piece.concept)).join('')).join('\n'),
    'role sink: base class role:pipes-and-filters/sink, extended by no class of this design; named in a comment of Stage');
});

test('an element with nothing placed on it or carried by it has a short Code view that says so', async () => {
  const { codeFocus } = await codeModel;
  const { codeNames, printUnit } = await import('../../js/architecture-studio/code-printers/index.mjs');
  const shown = async (exampleId, target) => {
    const design = await built(await example(exampleId));
    const focus = codeFocus(design, target);
    assert.equal(focus?.unit.kind, 'comment-block', JSON.stringify(target));
    assert.deepEqual(focus.members, [focus.unit.id]);
    return printUnit('python', focus.unit, { naming: codeNames('python', design) }).text;
  };
  assert.equal(await shown('checkout', { kind: 'host', id: 'CheckoutHost2' }), '# Nothing is placed on host CheckoutHost2.');
  assert.equal(await shown('checkout', { kind: 'network-link', id: 'lan-CheckoutHost2' }),
    '# Network link lan-CheckoutHost2 carries no binding of this design.');
  assert.equal(await shown('notifications', { kind: 'site', id: 'Local' }), '# Site Local carries no traffic between hosts.');
  // A host, site or link the design does not have has no Code view.
  const relay = await built(await example('relay'));
  assert.equal(codeFocus(relay, { kind: 'host', id: 'Gone' }), null);
  assert.equal(codeFocus(relay, { kind: 'site', id: 'Gone' }), null);
  assert.equal(codeFocus(relay, { kind: 'site-link', id: 'Gone' }), null);
});

// Watchdogs (spec section 7): a watchdog type extends the framework's watchdog class and passes its Watch's values, a
// Heartbeat routine is a periodic task of the watched component's class, and life-cycle times are comments only.

const { watchedByHeartbeat } = require('./architecture-studio-code-runners/designs.js');
const classUnit = (design, typeId) => unitOf(design, 'component-class', typeId);

test('a watchdog type extends its method\'s framework watchdog, and its Watch is one member with the design\'s values', async () => {
  const design = await built(await example('watched-worker'));
  const watchdog = classUnit(design, 'PingEchoWatchdog');
  assert.deepEqual(watchdog.base, { concept: 'watchdog:ping-echo' });
  const watch = watchdog.members.filter(member => member.kind === 'watch');
  assert.deepEqual(watch.map(member => [member.id, member.data]), [['watch:PingEchoWatchdog', {
    method: 'ping-echo', intervalMs: 1000, timeoutMs: 200, onFailure: 'restart', output: 'ping', input: 'echo', event: 'Echo',
    inputPart: 'input:PingEchoWatchdog.echo' }]]);
  // The Watch takes in echoes itself: its input is no unhandled port.
  assert.deepEqual(watchdog.members.filter(member => member.kind === 'comment').map(member => member.id), []);
  assert.deepEqual(classUnit(design, 'Worker').base, { concept: 'component' });
});

test('the Watch, and the input it takes in, focus the Watch\'s line; the Watch shows its framework class with its values', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('watched-worker'));
  const watchdog = classUnit(design, 'PingEchoWatchdog');
  assert.deepEqual(codeFocus(design, { kind: 'watch', id: 'PingEchoWatchdog' }), {
    unit: watchdog, members: ['watch:PingEchoWatchdog'], context: 'unit',
    framework: [{ concept: 'watchdog:ping-echo', parameters: { intervalMs: 1000, timeoutMs: 200, onFailure: 'restart' } }],
  });
  assert.deepEqual(codeFocus(design, { kind: 'input', id: 'PingEchoWatchdog.echo' }),
    { unit: watchdog, members: ['input:PingEchoWatchdog.echo'], context: 'unit' });
  assert.equal(codeFocus(design, { kind: 'watch', id: 'Worker' }), null);
});

test('a Heartbeat routine is a periodic member of the watched component\'s class, naming the watchdogs it sends to', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await watchedByHeartbeat());
  const worker = classUnit(design, 'Worker');
  const routines = worker.members.filter(member => member.kind === 'periodic');
  assert.deepEqual(routines.map(member => [member.id, member.data]), [['heartbeat:Worker.heartbeat', {
    output: 'heartbeat', event: 'Heartbeat', watchdogs: [{ id: 'pulse', intervalMs: 1000 }] }]]);
  assert.deepEqual(routines[0].refs, [{ kind: 'output', id: 'Worker.heartbeat' }]);
  assert.deepEqual(codeFocus(design, { kind: 'heartbeat', id: 'Worker.heartbeat' }),
    { unit: worker, members: ['heartbeat:Worker.heartbeat'], context: 'unit' });
  assert.deepEqual(classUnit(design, 'HeartbeatWatchdog1').base, { concept: 'watchdog:heartbeat' });
});

test('a heartbeat output no watchdog is attached to has a routine that names none', async () => {
  const model = await watchedByHeartbeat();
  model.connectorInstances = model.connectorInstances.filter(item => item.type !== 'Heartbeat');
  const routine = classUnit(await builtDraft(model), 'Worker').members.find(member => member.kind === 'periodic');
  assert.deepEqual(routine.data.watchdogs, []);
});

test('a component\'s mean time to failure and startup time are facts of its creation, for a comment', async () => {
  const design = await built(await watchedByHeartbeat());
  const wiring = design.units.find(unit => unit.kind === 'wiring');
  const creation = id => wiring.members.find(member => member.id === `instance:${id}`).data;
  assert.deepEqual([creation('worker').mttfMs, creation('worker').startupMs], [20000, 1000]);
  assert.deepEqual([creation('worker2').mttfMs, creation('worker2').startupMs], [undefined, 500]);
  assert.deepEqual([creation('monitor').mttfMs, creation('monitor').startupMs], [undefined, undefined]);
});

test('the life-cycle comment states the times a component has, and nothing for the defaults', async () => {
  const { lifecycleComment } = await comments;
  assert.equal(lifecycleComment({ mttfMs: 20000, startupMs: 1000 }), 'mean time to failure 20,000 ms, startup time 1,000 ms');
  assert.equal(lifecycleComment({ startupMs: 500 }), 'startup time 500 ms');
  assert.equal(lifecycleComment({ mttfMs: null, startupMs: 0 }), null);
});

test('a monitoring connector type shows its framework connector class', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await watchedByHeartbeat());
  assert.deepEqual(codeFocus(design, { kind: 'connector-type', id: 'PingEcho' }),
    { unit: null, members: [], context: 'unit', framework: [{ concept: 'connector:ping-echo' }] });
  assert.deepEqual(codeFocus(design, { kind: 'connector-type', id: 'Heartbeat' }),
    { unit: null, members: [], context: 'unit', framework: [{ concept: 'connector:heartbeat' }] });
  assert.deepEqual(codeFocus(design, { kind: 'role', id: 'PingEcho.answer' }).framework,
    [{ concept: 'connector:ping-echo', focus: ['connector-role:answer'] }]);
});

test('Show in diagram leads a watchdog, its connector and their lines to Availability, the Watch to Behavior', async () => {
  const { diagramLocationOf } = await targets;
  const model = await watchedByHeartbeat();
  const availability = { kind: 'topology', concern: 'availability' };
  assert.deepEqual(diagramLocationOf({ kind: 'instance', id: 'monitor' }, model), { view: availability, kind: 'node', id: 'instance:monitor' });
  assert.deepEqual(diagramLocationOf({ kind: 'connector', id: 'watch' }, model).view, availability);
  assert.deepEqual(diagramLocationOf({ kind: 'attachment', id: 'watch#2' }, model).view, availability);
  assert.deepEqual(diagramLocationOf({ kind: 'instance', id: 'worker' }, model).view, { kind: 'topology' });
  assert.deepEqual(diagramLocationOf({ kind: 'watch', id: 'PingEchoWatchdog' }, model),
    { view: { kind: 'behavior', typeId: 'PingEchoWatchdog' }, kind: 'node', id: 'watch' });
  assert.deepEqual(diagramLocationOf({ kind: 'heartbeat', id: 'Worker.heartbeat' }, model),
    { view: { kind: 'behavior', typeId: 'Worker' }, kind: 'node', id: 'heartbeat:heartbeat' });
});

test('the Watch and a Heartbeat routine read as the Studio names them', async () => {
  const { codeTargetLabel } = await targets;
  assert.equal(codeTargetLabel({ kind: 'watch', id: 'PingEchoWatchdog' }), 'Watch of PingEchoWatchdog');
  assert.equal(codeTargetLabel({ kind: 'heartbeat', id: 'Worker.heartbeat' }), 'Heartbeat routine on Worker.heartbeat');
});
