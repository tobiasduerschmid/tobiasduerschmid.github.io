const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');
const port = (id, event = 'Frame') => ({ id, event });
const handler = (input, emit, durationMs) => ({ input, outcomes: [{ probability: 1, durationMs, emit }] });
const device = id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
const member = (id, type, host) => ({ id, type, host, queue: 8 });
const stage = (id, duration) => ({
  id, inputs: [port('receive')], outputs: [port('send')], handlers: [handler('receive', ['send'], duration)],
});
const attach = (role, endpoint) => ({ role, endpoint });
const flow = (id, from, to) => ({ id, type: 'Pipe', attachments: [attach('writer', from), attach('reader', to)] });

function pipeModel() {
  return {
    title: 'Inspect a two-device pipeline', version: 1,
    types: [stage('Reader', 2), stage('Normalize', 4), stage('Collector', 3)],
    hosts: [device('Edge'), device('Core')],
    instances: [member('reader', 'Reader', 'Edge'), member('filter', 'Normalize', 'Core'), member('sink', 'Collector', 'Core')],
    networkLinks: [{ id: 'uplink', from: 'Edge', to: 'Core', latencyMs: 4, bandwidthMbps: 1 }],
    eventSizes: { Frame: 250 }, connections: [],
    connectorTypes: [{ id: 'Pipe', kind: 'pipe', roles: [
      { ...port('writer'), direction: 'input' }, { ...port('reader'), direction: 'output' },
    ], settings: { delayMs: 1 } }],
    connectorInstances: [flow('intake', 'reader.send', 'filter.receive'), flow('finish', 'filter.send', 'sink.receive')],
    workloads: [{ id: 'job', target: 'reader.receive', completion: 'sink.send', schedule: 'once', startMs: 0,
      intervalMs: null, untilMs: null, deadlineMs: 20 }],
    experiment: { horizonMs: 60, replications: 1, seed: 5 },
  };
}

const coordinates = ({ kind, from, to, sentAtMs, timeMs, event }) => [kind, from, to, sentAtMs, timeMs, event];

test('a pipeline sample starts with the workload, follows timed handoffs, and ends at an actual emission', async () => {
  const { analyzeArchitecture } = await engine;
  const result = analyzeArchitecture(pipeModel());
  const { samples, participants, truncated } = result.executionSequences;
  assert.equal(truncated, false);
  assert.deepEqual(participants.filter, { reference: 'filter', type: 'Normalize', host: 'Core' });
  assert.deepEqual(participants.reader, { reference: 'reader', type: 'Reader', host: 'Edge' });
  assert.equal(samples.length, 1);
  const [sample] = samples;
  assert.equal(sample.request, 'job:1');
  assert.equal(sample.replication, 1);
  assert.equal(sample.truncated, false);
  assert.deepEqual(sample.messages.map(coordinates), [
    ['arrival', null, 'reader.receive', undefined, 0, 'Frame'],
    ['async', 'reader.send', 'filter.receive', 2, 9, 'Frame'],
    ['async', 'filter.send', 'sink.receive', 13, 14, 'Frame'],
    ['output', 'sink.send', null, undefined, 17, 'Frame'],
  ]);
  assert.equal(sample.messages[1].connection, 'connector-instance:intake');
  assert.equal(sample.messages[1].parentInvocation, sample.messages[0].invocation);
  assert.equal(sample.messages[2].parentInvocation, sample.messages[1].invocation);
  assert.equal(result.simulated.workloads[0].latency.meanMs, 17);
});

function callModel() {
  const model = pipeModel();
  model.types = [
    { id: 'Caller', inputs: [port('start', 'Query'), port('accept', 'Reply')],
      outputs: [port('request', 'Query'), port('done', 'Reply')],
      handlers: [handler('start', ['request'], 1), handler('accept', ['done'], 2)] },
    { id: 'Service', inputs: [port('receive', 'Query')], outputs: [port('answer', 'Reply')],
      handlers: [handler('receive', ['answer'], 5)] },
  ];
  model.instances = [member('client', 'Caller', 'Edge'), member('server', 'Service', 'Core'),
    member('standby', 'Service', 'Core')];
  model.networkLinks[0] = { ...model.networkLinks[0], bidirectional: true, latencyMs: 3 };
  model.eventSizes = { Query: 250, Reply: 250 };
  model.connectorTypes = [{ id: 'Remote', kind: 'call-return', roles: [
    { ...port('caller', 'Query'), direction: 'input', phase: 'request' },
    { ...port('callee', 'Query'), direction: 'output', phase: 'request' },
    { ...port('response', 'Reply'), direction: 'input', phase: 'reply' },
    { ...port('return', 'Reply'), direction: 'output', phase: 'reply' },
  ], settings: { delayMs: 1, replyDelayMs: 2, timeoutMs: 45 } }];
  model.connectorInstances = [{ id: 'rpc', type: 'Remote', attachments: [
    attach('caller', 'client.request'), attach('callee', 'server.receive'),
    attach('response', 'server.answer'), attach('return', 'client.accept'),
  ] }];
  model.workloads = [{ id: 'inquiry', target: 'client.start', completion: 'client.done', schedule: 'once', startMs: 0,
    intervalMs: null, untilMs: null, deadlineMs: 25 }];
  return model;
}

test('call and matched return arrows carry their distinct directions and timings, even across devices', async () => {
  const { analyzeArchitecture } = await engine;
  const model = callModel();
  const [sample] = analyzeArchitecture(model).executionSequences.samples;
  assert.deepEqual(sample.messages.map(coordinates), [
    ['arrival', null, 'client.start', undefined, 0, 'Query'],
    ['call', 'client.request', 'server.receive', 1, 7, 'Query'],
    ['return', 'server.answer', 'client.accept', 12, 19, 'Reply'],
    ['output', 'client.done', null, undefined, 21, 'Reply'],
  ]);
  assert.equal(sample.messages[2].parentInvocation, sample.messages[1].invocation);
  assert.equal(sample.messages[2].connection, 'connector-instance:rpc');
  assert.equal(sample.messages[1].blocking, true);

  model.connectorInstances[0].settings = { blocking: false };
  const [nonblocking] = analyzeArchitecture(model).executionSequences.samples;
  assert.equal(nonblocking.messages[1].blocking, false);
  assert.deepEqual(nonblocking.messages.map(coordinates), sample.messages.map(coordinates));

  delete model.connectorInstances[0].settings;
  model.types[1].handlers[0].outcomes[0].emit = [];
  const unanswered = analyzeArchitecture(model);
  assert.ok(unanswered.trace.some(step => step.event === 'Connector timeout'));
  assert.deepEqual(unanswered.executionSequences.samples[0].messages.map(message => message.kind), ['arrival', 'call']);
});

test('a type-compatible response from a different callee points to that exact attachment', async () => {
  const { validateArchitecture } = await engine;
  const model = callModel();
  model.connectorInstances[0].attachments[2].endpoint = 'standby.answer';
  assert.deepEqual(validateArchitecture(model), [], 'a temporary incomplete or unpaired draft stays editable');
  const errors = validateArchitecture(model, { forRun: true });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].path, 'connectorInstances[0].attachments[2].endpoint');
  assert.match(errors[0].message, /rpc\.response.*standby\.answer.*server\.receive.*server/i);
});

test('a type-compatible return attached to the wrong caller points to that exact attachment', async () => {
  const { validateArchitecture } = await engine;
  const model = callModel();
  model.types[1].inputs.push(port('spare', 'Reply'));
  model.types[1].handlers.push(handler('spare', [], 0));
  model.connectorInstances[0].attachments[3].endpoint = 'standby.spare';
  assert.deepEqual(validateArchitecture(model), []);
  const errors = validateArchitecture(model, { forRun: true });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].path, 'connectorInstances[0].attachments[3].endpoint');
  assert.match(errors[0].message, /rpc\.return.*standby\.spare.*client\.request.*client/i);
});

test('sampled alternatives keep the actual messages of their request and replication, independently of the debug trace', async () => {
  const { analyzeArchitecture } = await engine;
  const model = pipeModel();
  model.types[1].outputs.push(port('discarded'));
  model.types[1].handlers[0].outcomes = [
    { probability: 0.5, durationMs: 4, emit: ['send'] },
    { probability: 0.5, durationMs: 1, emit: ['discarded'] },
  ];
  model.experiment.replications = 8;
  const result = analyzeArchitecture(model);
  const { samples, truncated } = result.executionSequences;
  assert.equal(result.simulated.sampling, 'stochastic');
  assert.equal(truncated, false);
  assert.deepEqual(samples.map(sample => sample.replication), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const { workloadId, request, messages } of samples) {
    assert.equal(workloadId, 'job');
    assert.equal(request, 'job:1');
    assert.equal(messages[0].to, 'reader.receive');
    const last = messages.at(-1);
    assert.ok(last.from === 'filter.discarded' ? last.timeMs === 10 : last.from === 'sink.send' && last.timeMs === 17);
  }
  assert.deepEqual(new Set(samples.map(sample => sample.messages.at(-1).from)), new Set(['filter.discarded', 'sink.send']));
  assert.deepEqual(result.executionSequences, analyzeArchitecture(model).executionSequences);
});

test('sample limits say that offers were omitted and leave all experiment counts intact', async () => {
  const { analyzeArchitecture } = await engine;
  const model = pipeModel();
  Object.assign(model.experiment, { horizonMs: 250, replications: 12 });
  Object.assign(model.workloads[0], { schedule: 'periodic', intervalMs: 20, untilMs: 200 });
  const result = analyzeArchitecture(model);
  assert.equal(result.simulated.workloads[0].observed, 120);
  assert.equal(result.executionSequences.truncated, true);
  assert.ok(result.executionSequences.samples.length > 8);
  assert.ok(result.executionSequences.samples.length < 120);
  assert.ok(result.executionSequences.samples.every(({ truncated, messages }) => !truncated && messages.at(-1).timeMs - messages[0].timeMs === 17));
});

test('a request that has only reached a network queue does not show a message delivery past the horizon', async () => {
  const { analyzeArchitecture } = await engine;
  const model = pipeModel();
  model.experiment.horizonMs = 8;
  const result = analyzeArchitecture(model);
  assert.equal(result.simulated.workloads[0].observed, 0);
  assert.equal(result.executionSequences.truncated, false);
  assert.deepEqual(result.executionSequences.samples[0].messages.map(coordinates), [
    ['arrival', null, 'reader.receive', undefined, 0, 'Frame'],
  ]);
});

test('a long feedback loop preserves metrics while showing it has more handoffs than were retained', async () => {
  const { analyzeArchitecture } = await engine;
  const model = pipeModel();
  model.types = [stage('Loop', 1)];
  model.instances = [member('loop', 'Loop', 'Edge')];
  model.connectorInstances = [];
  model.connections = [{ id: 'feedback', from: 'loop.send', to: 'loop.receive', delayMs: 0, mode: 'queue' }];
  Object.assign(model.workloads[0], { target: 'loop.receive', completion: 'loop.send' });
  model.experiment.horizonMs = 90;
  const result = analyzeArchitecture(model);
  assert.equal(result.simulated.workloads[0].duplicates, 89);
  assert.equal(result.executionSequences.truncated, false);
  const [sample] = result.executionSequences.samples;
  assert.equal(sample.truncated, true);
  assert.ok(sample.messages.length > 2 && sample.messages.length < 90);
  assert.equal(sample.messages.at(-1).connection, 'feedback');
});

test('an assembly lifeline identifies both its authored occurrence and its actual device', async () => {
  const { analyzeArchitecture } = await engine;
  const model = pipeModel();
  const filter = model.instances.findIndex(item => item.id === 'filter');
  model.instances.splice(filter, 1);
  model.assemblyLibrary = [{
    id: 'Transform', kind: 'component', hostRoles: ['worker'],
    inputs: [{ ...port('receive'), to: 'filter.receive' }], outputs: [{ ...port('send'), from: 'filter.send' }],
    instances: [member('filter', 'Normalize', 'worker')], connections: [],
  }];
  model.assemblies = [{ id: 'wrapper', definition: 'Transform', hosts: { worker: 'Core' } }];
  model.connectorInstances[0].attachments[1].endpoint = 'wrapper.receive';
  model.connectorInstances[1].attachments[0].endpoint = 'wrapper.send';
  const { samples: [sample], participants } = analyzeArchitecture(model).executionSequences;
  const privateInstance = sample.messages[1].to.split('.')[0];
  assert.deepEqual(participants[privateInstance], { reference: 'wrapper/filter', type: 'Normalize', host: 'Core' });
  assert.equal(sample.messages.at(-1).timeMs, 17);
});
