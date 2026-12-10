const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');
const catalog = import('../../js/architecture-studio/examples.mjs');

const port = (id, event) => ({ id, event });
const rule = (input, emit = [], rest = {}) => ({ input, ...rest, outcomes: [{ probability: 1, durationMs: 1, emit }] });
const host = { id: 'device', slots: 4, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 };
const instance = (id, type) => ({ id, type, host: 'device', queue: 8 });
const link = (id, from, to) => ({ id, from, to, mode: 'queue', delayMs: 0 });
const declare = (id, ...parents) => ({ id, parents });

/** The spec's failure and upload hierarchy, with LargeFailure as a diamond under Large and Failed. */
const hierarchy = () => [
  declare('Stored', 'Reply'), declare('Failed', 'Reply'), declare('TimedOut', 'Failed'),
  declare('SmallUpload', 'Upload'), declare('LargeUpload', 'Upload'),
  declare('Large'), declare('LargeFailure', 'Large', 'Failed'),
];

/** A gateway sends uploads to a store and receives its replies; runnable as it stands. */
function design({ eventTypes = hierarchy(), replyEvent = 'Reply', resultEvent = 'Reply' } = {}) {
  return {
    version: 1, title: 'Event types',
    ...(eventTypes && { eventTypes }),
    types: [
      { id: 'Gate', inputs: [port('upload', 'Upload'), port('result', resultEvent)],
        outputs: [port('save', 'Upload'), port('done', 'Reply'), port('trace', 'Frame')],
        handlers: [rule('upload', ['save']), rule('result', ['done'])] },
      { id: 'Store', inputs: [port('save', 'Upload')], outputs: [port('reply', replyEvent)], handlers: [rule('save', ['reply'])] },
    ],
    instances: [instance('gate', 'Gate'), instance('store', 'Store')],
    hosts: [host],
    connections: [link('request', 'gate.save', 'store.save'), link('response', 'store.reply', 'gate.result')],
    workloads: [{ id: 'upload', target: 'gate.upload', completion: 'gate.done', schedule: 'once', startMs: 0,
      intervalMs: null, untilMs: null, deadlineMs: 100 }],
    experiment: { horizonMs: 200, replications: 1, seed: 7 },
  };
}

async function issuesOf(model, options) {
  const { validateArchitecture } = await engine;
  return validateArchitecture(model, options).map(({ path, message }) => ({ path, message }));
}

async function pathsOf(model, options) {
  return (await issuesOf(model, options)).map(issue => issue.path);
}

const subtypeRule = 'The output\'s event type must be the input\'s type or one of its subtypes.';

test('order: a type is its own ancestor and inherits through several parents', async () => {
  const order = (await engine).eventTypeOrder(design());
  assert.equal(order.declared, true);
  assert.equal(order.isA('TimedOut', 'TimedOut'), true);
  assert.equal(order.isA('TimedOut', 'Failed'), true);
  assert.equal(order.isA('Failed', 'Reply'), true);
  assert.equal(order.isA('TimedOut', 'Reply'), true);
  assert.equal(order.isA('Reply', 'Failed'), false);
  assert.equal(order.isA('LargeFailure', 'Large'), true);
  assert.equal(order.isA('LargeFailure', 'Failed'), true);
  assert.equal(order.isA('LargeFailure', 'Reply'), true);
  assert.deepEqual(order.parents('LargeFailure'), ['Large', 'Failed']);
  assert.deepEqual(order.parents('Reply'), []);
  assert.equal(order.conforms('TimedOut', 'Failed'), true);
  assert.equal(order.conforms('Reply', 'Failed'), false);
});

test('order: unrelated roots are not related', async () => {
  const order = (await engine).eventTypeOrder(design());
  assert.equal(order.has('Frame'), true, 'a type a port carries is known');
  assert.equal(order.isA('Frame', 'Reply'), false);
  assert.equal(order.isA('Reply', 'Frame'), false);
  assert.equal(order.canOccurTogether('Frame', 'Reply'), false);
});

test('order: can occur together needs a shared subtype', async () => {
  const { eventTypeOrder } = await engine;
  const without = design({ eventTypes: hierarchy().filter(type => type.id !== 'LargeFailure') });
  assert.equal(eventTypeOrder(without).canOccurTogether('Large', 'Reply'), false);
  assert.equal(eventTypeOrder(design()).canOccurTogether('Large', 'Reply'), true);
  assert.equal(eventTypeOrder(design()).canOccurTogether('Failed', 'Reply'), true, 'a type and its supertype');
  assert.equal(eventTypeOrder(design()).canOccurTogether('Stored', 'Failed'), false, 'two siblings without a common subtype');
});

test('order: join is the unique most specific common ancestor', async () => {
  const { eventTypeOrder } = await engine;
  const order = eventTypeOrder(design());
  assert.equal(order.join(['Stored', 'TimedOut']), 'Reply');
  assert.equal(order.join(['TimedOut', 'TimedOut']), 'TimedOut');
  assert.equal(order.join(['TimedOut', 'LargeFailure']), 'Failed');
  assert.equal(order.join(['Stored', 'Frame']), null, 'no common ancestor');
  const diamonds = eventTypeOrder(design({ eventTypes: [
    declare('A'), declare('B'), declare('X', 'A', 'B'), declare('Y', 'A', 'B'),
    declare('C'), declare('D'), declare('P', 'C', 'D'), declare('Q', 'C', 'D'), declare('R', 'P'), declare('S', 'Q'),
  ] }));
  assert.equal(diamonds.join(['X', 'Y']), null, 'A and B are both minimal common ancestors');
  assert.equal(diamonds.join(['R', 'S']), null, 'C and D are both minimal common ancestors');
  assert.equal(diamonds.join(['R', 'P']), 'P');
});

test('order: subtypes are the proper descendants in declaration order', async () => {
  const order = (await engine).eventTypeOrder(design());
  assert.deepEqual(order.subtypes('Reply'), ['Stored', 'Failed', 'TimedOut', 'LargeFailure']);
  assert.deepEqual(order.subtypes('Failed'), ['TimedOut', 'LargeFailure']);
  assert.deepEqual(order.subtypes('Frame'), []);
});

test('declarations: invalid id, duplicate, nine parents, 129 declarations, a cycle, and Ping in the hierarchy are each reported', async () => {
  const cases = [
    [[declare('9lives')], 'eventTypes[0].id', /identifier/],
    [[declare('Stored', 'Reply'), declare('Stored', 'Reply')], 'eventTypes[1].id', /Stored is already declared/],
    [[...'ABCDEFGHI'].map(id => declare(id)).concat(declare('Many', ...'ABCDEFGHI')), 'eventTypes[9].parents', /at most 8 parents/],
    [Array.from({ length: 129 }, (_, index) => declare(`T${index}`)), 'eventTypes', /at most 128/],
    [[declare('Failed', 'TimedOut'), declare('TimedOut', 'Failed')], 'eventTypes[0].parents',
      /^Failed is a TimedOut is a Failed, so Failed would be its own ancestor\./],
    [[declare('Ping')], 'eventTypes[0].id', /^Ping carries monitoring messages/],
    [[declare('Beat', 'Heartbeat')], 'eventTypes[0].parents[0]', /^Heartbeat carries monitoring messages/],
    [[declare('Odd', 'Nowhere')], 'eventTypes[0].parents[0]', /known event type/],
  ];
  for (const [eventTypes, path, message] of cases) {
    const issues = await issuesOf(design({ eventTypes }));
    const issue = issues.find(item => item.path === path);
    assert.ok(issue, `${path} is reported among ${JSON.stringify(issues)}`);
    assert.match(issue.message, message);
  }
});

test('rule guard: an unknown or impossible type is refused; guards are unique by input, state, type and class', async () => {
  const model = design();
  const handlers = model.types[0].handlers;
  handlers.splice(1, 1, rule('result', ['done'], { event: 'Failed' }), rule('result', ['done']), rule('result', ['done'], { event: 'Large' }));
  assert.deepEqual(await issuesOf(model), [], 'a general rule, a Failed rule and a Large rule (via LargeFailure) are distinct guards');

  handlers[1].event = 'Nowhere';
  assert.deepEqual(await pathsOf(model), ['types[0].handlers[1].event']);
  handlers[1].event = 'Frame';
  const [impossible] = await issuesOf(model);
  assert.equal(impossible.path, 'types[0].handlers[1].event');
  assert.match(impossible.message, /Frame/);
  assert.match(impossible.message, /Reply/);

  handlers[1].event = 'Large';
  assert.deepEqual(await issuesOf(model), [{ path: 'types[0].handlers[3].input',
    message: 'Use one handler for each input and guard. Put its alternatives in that handler.' }]);
});

test('rule guard: a duplicate guard is reported beside another structural problem, as before event types', async () => {
  const { studioExamples } = await catalog;
  const model = structuredClone(studioExamples[0].model);
  assert.equal(model.eventTypes, undefined, 'the design declares no event types');
  const index = model.types.findIndex(type => type.handlers.length);
  model.types[index].handlers.push(structuredClone(model.types[index].handlers[0]));
  model.workloads[0].deadlineMs = -5;
  const handler = model.types[index].handlers.length - 1;
  assert.deepEqual(await issuesOf(model), [
    { path: `types[${index}].handlers[${handler}].input`, message: 'Use one handler for each input and guard. Put its alternatives in that handler.' },
    { path: 'workloads[0].deadlineMs', message: 'Enter a finite number greater than zero and at most 1000000000000.' },
  ]);
});

test('send type: emitAs names an emitted output and a subtype of its type', async () => {
  const model = design();
  const outcome = model.types[1].handlers[0].outcomes[0];
  outcome.emitAs = { reply: 'TimedOut' };
  assert.deepEqual(await issuesOf(model), []);
  outcome.emitAs = { reply: 'Reply' };
  assert.deepEqual(await issuesOf(model), [], 'the output\'s own type');
  outcome.emitAs = { reply: 'Upload' };
  assert.deepEqual(await pathsOf(model), ['types[1].handlers[0].outcomes[0].emitAs.reply']);
  outcome.emitAs = { reply: 'Stored', save: 'Stored' };
  assert.deepEqual(await pathsOf(model), ['types[1].handlers[0].outcomes[0].emitAs.save']);
  outcome.emitAs = ['Stored'];
  assert.deepEqual(await pathsOf(model), ['types[1].handlers[0].outcomes[0].emitAs']);
});

test('mix: types are subtypes of the target\'s type, distinct, positive, sum to 1, at most 16', async () => {
  const model = design();
  const [workload] = model.workloads;
  workload.mix = [{ event: 'SmallUpload', share: 0.8 }, { event: 'LargeUpload', share: 0.2 }];
  assert.deepEqual(await issuesOf(model), []);
  workload.mix = [{ event: 'Upload', share: 1 }];
  assert.deepEqual(await issuesOf(model), [], 'a one-entry mix of the target\'s own type');

  workload.mix = [{ event: 'SmallUpload', share: 0.8 }, { event: 'Stored', share: 0.2 }];
  assert.deepEqual(await pathsOf(model), ['workloads[0].mix[1].event']);
  workload.mix = [{ event: 'SmallUpload', share: 0.5 }, { event: 'SmallUpload', share: 0.5 }];
  assert.deepEqual(await pathsOf(model), ['workloads[0].mix[1].event']);
  workload.mix = [{ event: 'SmallUpload', share: 1 }, { event: 'LargeUpload', share: 0 }];
  assert.deepEqual(await pathsOf(model), ['workloads[0].mix[1].share']);
  workload.mix = [{ event: 'SmallUpload', share: 0.7 }, { event: 'LargeUpload', share: 0.2 }];
  assert.deepEqual(await pathsOf(model), ['workloads[0].mix']);
  workload.mix = Array.from({ length: 17 }, () => ({ event: 'SmallUpload', share: 1 / 17 }));
  const [tooMany] = await issuesOf(model);
  assert.equal(tooMany.path, 'workloads[0].mix');
  assert.match(tooMany.message, /16/);
});

test('filters: completionEvent and an observation\'s event must be able to occur at the output', async () => {
  const model = design();
  const [workload] = model.workloads;
  workload.completionEvent = 'Stored';
  workload.observations = [{ id: 'failed', output: 'gate.done', event: 'Failed' }];
  assert.deepEqual(await issuesOf(model), []);
  workload.completionEvent = 'Upload';
  workload.observations[0].event = 'Frame';
  assert.deepEqual(await pathsOf(model), ['workloads[0].completionEvent', 'workloads[0].observations[0].event']);
  workload.completionEvent = 'Nowhere';
  workload.observations[0].event = 'Large';
  assert.deepEqual(await pathsOf(model), ['workloads[0].completionEvent'], 'Large can occur at a Reply output as a LargeFailure');
});

test('compatibility: a TimedOut output connects to a Failed input; a Reply output cannot connect to a Failed input', async () => {
  assert.deepEqual(await issuesOf(design({ replyEvent: 'TimedOut', resultEvent: 'Failed' })), []);
  assert.deepEqual(await issuesOf(design({ replyEvent: 'Reply', resultEvent: 'Failed' })),
    [{ path: 'connections[1]', message: subtypeRule }]);

  // Named connector attachments: member output ≤ an input-direction role; an output-direction role ≤ member input.
  const attached = (producerPort, consumerPort, roles = ['Failed', 'Failed']) => {
    const model = design({ replyEvent: producerPort, resultEvent: consumerPort });
    model.connections = [model.connections[0]];
    model.connectorTypes = [{ id: 'Outbox', kind: 'message-queue', roles: [
      { id: 'producer', direction: 'input', event: roles[0] }, { id: 'consumer', direction: 'output', event: roles[1] }] }];
    model.connectorInstances = [{ id: 'outbox', type: 'Outbox', attachments: [
      { role: 'producer', endpoint: 'store.reply' }, { role: 'consumer', endpoint: 'gate.result' }] }];
    return model;
  };
  assert.deepEqual(await issuesOf(attached('TimedOut', 'Reply')), []);
  assert.deepEqual(await pathsOf(attached('Reply', 'Reply')), ['connectorInstances[0].attachments[0].endpoint']);
  assert.deepEqual(await pathsOf(attached('TimedOut', 'TimedOut')), ['connectorInstances[0].attachments[1].endpoint']);

  // Connector type phases: the input role ≤ the output role.
  assert.deepEqual(await issuesOf(attached('TimedOut', 'Reply', ['TimedOut', 'Failed'])), []);
  assert.deepEqual(await pathsOf(attached('TimedOut', 'Reply', ['Failed', 'TimedOut'])), ['connectorTypes[0].roles']);

  // Assembly boundaries and inner connections: public input ≤ inner input, inner output ≤ public output, output ≤ input.
  const assembled = ({ publicInput, innerOutput, publicOutput }) => {
    const model = design({ replyEvent: 'TimedOut', resultEvent: 'Failed' });
    model.types.push({ id: 'Relay', inputs: [port('take', 'Failed')], outputs: [port('give', 'TimedOut')], handlers: [rule('take', ['give'])] });
    model.types.push({ id: 'Source', inputs: [port('take', 'Failed')], outputs: [port('give', innerOutput)], handlers: [rule('take', ['give'])] });
    model.assemblyLibrary = [{
      id: 'Retry', kind: 'component', hostRoles: ['primary'],
      inputs: [{ id: 'in', event: publicInput, to: 'first.take' }],
      outputs: [{ id: 'out', event: publicOutput, from: 'second.give' }],
      instances: [{ ...instance('first', 'Source'), host: 'primary' }, { ...instance('second', 'Relay'), host: 'primary' }],
      connections: [link('inner', 'first.give', 'second.take')],
    }];
    model.assemblies = [{ id: 'retry', definition: 'Retry', hosts: { primary: 'device' } }];
    return model;
  };
  assert.deepEqual(await issuesOf(assembled({ publicInput: 'TimedOut', innerOutput: 'TimedOut', publicOutput: 'Failed' })), []);
  assert.deepEqual(await pathsOf(assembled({ publicInput: 'Reply', innerOutput: 'TimedOut', publicOutput: 'Failed' })),
    ['assemblyLibrary[0].inputs[0].event']);
  assert.deepEqual(await pathsOf(assembled({ publicInput: 'TimedOut', innerOutput: 'TimedOut', publicOutput: 'TimedOut' })), [],
    'the inner output is exactly the public output');
  assert.deepEqual(await pathsOf(assembled({ publicInput: 'TimedOut', innerOutput: 'TimedOut', publicOutput: 'Stored' })),
    ['assemblyLibrary[0].outputs[0].event']);
  assert.deepEqual(await pathsOf(assembled({ publicInput: 'TimedOut', innerOutput: 'Reply', publicOutput: 'Failed' })),
    ['assemblyLibrary[0].connections[0]']);
});

test('messages: without declarations the refusal still reads "Both ports must have the same event type."', async () => {
  const model = design({ eventTypes: null, replyEvent: 'TimedOut', resultEvent: 'Failed' });
  assert.equal('eventTypes' in model, false);
  assert.deepEqual(await issuesOf(model), [{ path: 'connections[1]', message: 'Both ports must have the same event type.' }]);
});

test('sizes: a subtype inherits its parent\'s size; parents with different sizes are a conflict', async () => {
  const { eventTypeOrder, messageTransit, resolvedEventSizes } = await engine;
  const model = { ...design(), eventSizes: { Upload: 2000, Large: 5000, Reply: 100 } };
  const resolved = resolvedEventSizes(model, eventTypeOrder(model));
  assert.equal(resolved.sizes.LargeUpload, 2000);
  assert.equal(resolved.sizes.TimedOut, 100, 'through Failed to Reply');
  assert.equal(resolved.sizes.Frame, undefined, 'no size of its own or inherited: the network default');
  assert.equal('LargeFailure' in resolved.sizes, false);
  assert.deepEqual(resolved.conflicts, [{ type: 'LargeFailure', inherited: [{ from: 'Large', bytes: 5000 }, { from: 'Failed', bytes: 100 }] }]);

  const sizedOnce = { ...design(), eventSizes: { Large: 5000 } };
  const single = resolvedEventSizes(sizedOnce, eventTypeOrder(sizedOnce));
  assert.equal(single.sizes.LargeFailure, 5000, 'a parent without a size has no opinion');
  assert.deepEqual(single.conflicts, []);

  const own = { ...design(), eventSizes: { ...model.eventSizes, LargeFailure: 7 } };
  assert.deepEqual(resolvedEventSizes(own, eventTypeOrder(own)).conflicts, []);
  assert.equal(messageTransit(model, 'device', 'device', 'LargeUpload').bytes, 2000, 'the network reads the resolved size');
});

test('sizes: a conflict blocks a run but not an edit', async () => {
  const { validateArchitecture } = await engine;
  const model = { ...design(), eventSizes: { Large: 5000, Reply: 100 } };
  assert.deepEqual(validateArchitecture(model), []);
  assert.deepEqual(validateArchitecture(model, { forRun: true }).map(({ path, message }) => ({ path, message })), [{
    path: 'eventSizes.LargeFailure',
    message: 'LargeFailure inherits 5,000 B from Large and 100 B from Failed. Give LargeFailure its own payload size.',
  }]);
});

test('backward compatibility: every example validates with no issues, and only one that declares types has a hierarchy', async () => {
  const { eventTypeOrder, validateArchitecture } = await engine;
  for (const { id, model } of (await catalog).studioExamples) {
    assert.deepEqual(validateArchitecture(model), [], id);
    assert.deepEqual(validateArchitecture(model, { forRun: true }), [], id);
    if (model.eventTypes) continue;
    const order = eventTypeOrder(model);
    assert.equal(order.declared, false, id);
    for (const type of model.types) {
      for (const { event } of [...type.inputs, ...type.outputs]) assert.deepEqual(order.subtypes(event), [], `${id} ${event}`);
    }
  }
});
