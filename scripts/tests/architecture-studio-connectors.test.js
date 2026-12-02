const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');
const port = (id, event = 'Item') => ({ id, event });
const handler = (input, emit, durationMs = 0) => ({ input, outcomes: [{ emit, durationMs, probability: 1 }] });
const component = (id, duration = 0) => ({ id, inputs: [port('take')], outputs: [port('send')], handlers: [handler('take', ['send'], duration)] });
const host = { id: 'device', slots: 8, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 };
const instance = (id, type, queue = 8) => ({ id, type, host: 'device', queue });
const workload = (id, target, completion, rest = {}) => ({
  id, target, completion, schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 25, ...rest,
});
const roles = [{ ...port('send'), direction: 'input' }, { ...port('receive'), direction: 'output' }];
const bind = (role, endpoint, match) => ({ role, endpoint, ...(match !== undefined && { match }) });
const fixtures = (types, instances, workloads, connectorTypes, connectorInstances) => ({
  version: 1, title: 'Named connector trial', types, instances, hosts: [host], connections: [], workloads,
  connectorTypes, connectorInstances, experiment: { horizonMs: 30, replications: 1, seed: 16 },
});

function outputTimes(result, ...addresses) {
  return result.trace.filter(event => event.event === 'Output' && addresses.includes(event.subject))
    .map(event => [event.request, event.subject, event.timeMs]);
}

test('one broadcast visits every receiver; the same publish-subscribe bindings deliver only to matching subscriptions', async () => {
  const { analyzeArchitecture } = await engine;
  const attachments = [bind('send', 'source.send'), bind('receive', 'blue.take'), bind('receive', 'red.take'), bind('receive', 'all.take')];
  const model = fixtures([component('Actor')], ['source', 'blue', 'red', 'all'].map(id => instance(id, 'Actor')),
    [workload('offer', 'source.take', 'red.send', { requestClass: 'blue' })],
    [{ id: 'Channel', kind: 'broadcast', roles, settings: { delayMs: 2 } }],
    [{ id: 'news', type: 'Channel', attachments }]);
  assert.deepEqual(outputTimes(analyzeArchitecture(model), 'blue.send', 'red.send', 'all.send'), [
    ['offer:1', 'blue.send', 2], ['offer:1', 'red.send', 2], ['offer:1', 'all.send', 2],
  ]);
  model.connectorTypes[0].kind = 'publish-subscribe';
  attachments[1].match = 'blue';
  attachments[2].match = 'red';
  const filtered = analyzeArchitecture(model);
  assert.deepEqual(outputTimes(filtered, 'blue.send', 'red.send', 'all.send'), [['offer:1', 'blue.send', 2], ['offer:1', 'all.send', 2]]);
  assert.equal(filtered.exact.services[0].availability, 0, 'a mismatched topic cannot make its subscriber structurally reachable');
});

test('a full pipe blocks its writer while a full message queue drops, both counting the item in transfer', async () => {
  const { analyzeArchitecture } = await engine;
  const model = fixtures([component('Filter')], [instance('source', 'Filter'), instance('sink', 'Filter')],
    [workload('chunks', 'source.take', 'sink.send', { schedule: 'periodic', intervalMs: 1, untilMs: 3 })],
    [{ id: 'Mailbox', kind: 'message-queue', roles, settings: { delayMs: 4, capacity: 1, overflow: 'drop' } }],
    [{ id: 'path', type: 'Mailbox', attachments: [bind('send', 'source.send'), bind('receive', 'sink.take')] }]);
  // Capacity 1 is the item in transfer from 0 to 4 ms, so the writes at 1 and 2 ms find the queue full.
  const dropped = analyzeArchitecture(model);
  assert.deepEqual(outputTimes(dropped, 'sink.send'), [['chunks:1', 'sink.send', 4]]);
  assert.deepEqual(dropped.trace.filter(event => event.event === 'Connector rejected' && event.subject === 'path').map(event => event.request),
    ['chunks:2', 'chunks:3']);
  model.connectorTypes[0] = { id: 'Mailbox', kind: 'pipe', roles, settings: { delayMs: 4, capacity: 1 } };
  // Each blocked write enters when the previous item is delivered and arrives 4 ms later.
  const blocked = analyzeArchitecture(model);
  assert.deepEqual(outputTimes(blocked, 'sink.send'), [
    ['chunks:1', 'sink.send', 4], ['chunks:2', 'sink.send', 8], ['chunks:3', 'sink.send', 12],
  ]);
  // The blocked writer holds its instance, so its third write leaves only when the second is accepted at 4 ms.
  assert.deepEqual(blocked.trace.filter(event => event.event === 'Connector blocked').map(event => [event.request, event.timeMs]),
    [['chunks:2', 1], ['chunks:3', 4]]);
});

test('the message queue retains messages until a later poll while the pipe wakes on receiver readiness', async () => {
  const { analyzeArchitecture } = await engine;
  const sink = component('Sink');
  sink.inputs.push(port('occupy'));
  sink.handlers.push(handler('occupy', [], 7));
  const model = fixtures([component('Source'), sink], [instance('source', 'Source'), instance('sink', 'Sink', 0)],
    [workload('hold', 'sink.occupy', 'sink.send'), workload('message', 'source.take', 'sink.send')],
    [{ id: 'Mailbox', kind: 'message-queue', roles, settings: { delayMs: 2, retryMs: 3 } }],
    [{ id: 'delivery', type: 'Mailbox', attachments: [bind('send', 'source.send'), bind('receive', 'sink.take')] }]);
  assert.deepEqual(outputTimes(analyzeArchitecture(model), 'sink.send'), [['message:1', 'sink.send', 8]]);
  model.connectorTypes[0].kind = 'pipe';
  delete model.connectorTypes[0].settings.retryMs;
  assert.deepEqual(outputTimes(analyzeArchitecture(model), 'sink.send'), [['message:1', 'sink.send', 7]]);
});

function competingWorkers(slowMs, fastMs) {
  return fixtures([component('Source'), component('Slow', slowMs), component('Fast', fastMs)],
    [instance('source', 'Source'), instance('first', 'Slow', 0), instance('second', 'Fast', 0)],
    [workload('jobs', 'source.take', 'second.send', { schedule: 'periodic', intervalMs: 1, untilMs: 4 })],
    [{ id: 'ReadyWorkers', kind: 'competing-queue', roles, settings: { retryMs: 1 } }],
    [{ id: 'mailbox', type: 'ReadyWorkers', attachments: [bind('send', 'source.send'), bind('receive', 'first.take'), bind('receive', 'second.take')] }]);
}

test('competing receivers share one FIFO and each request goes to only one receiver that can admit it', async () => {
  const { analyzeArchitecture } = await engine;
  const result = analyzeArchitecture(competingWorkers(6, 2));
  const admissions = result.trace.filter(event => event.event === 'Admitted' && /^(first|second)\./.test(event.subject));
  assert.deepEqual(admissions.map(event => [event.request, event.subject, event.timeMs]), [
    ['jobs:1', 'first.take', 0], ['jobs:2', 'second.take', 1], ['jobs:3', 'second.take', 3], ['jobs:4', 'second.take', 5],
  ]);
  assert.deepEqual(outputTimes(result, 'first.send', 'second.send'), [
    ['jobs:2', 'second.send', 3], ['jobs:3', 'second.send', 5], ['jobs:1', 'first.send', 6], ['jobs:4', 'second.send', 7],
  ]);
});

test('when both consumers remain ready the same mailbox rotates by authored attachment order', async () => {
  const { analyzeArchitecture } = await engine;
  const model = competingWorkers(0, 0);
  const result = analyzeArchitecture(model);
  assert.deepEqual(outputTimes(result, 'first.send', 'second.send'), [
    ['jobs:1', 'first.send', 0], ['jobs:2', 'second.send', 1], ['jobs:3', 'first.send', 2], ['jobs:4', 'second.send', 3],
  ]);
});

const callRoles = [
  { ...port('invoke', 'Query'), direction: 'input', phase: 'request' },
  { ...port('service', 'Query'), direction: 'output', phase: 'request' },
  { ...port('result', 'Answer'), direction: 'input', phase: 'reply' },
  { ...port('return', 'Answer'), direction: 'output', phase: 'reply' },
];

function callFixture(blocking = true) {
  const caller = {
    id: 'Caller', inputs: [port('start'), port('accept', 'Answer')],
    outputs: [port('call', 'Query'), port('continued'), port('done')],
    handlers: [handler('start', ['call', 'continued'], 1), handler('accept', ['done'], 1)],
  };
  const server = { id: 'Server', inputs: [port('query', 'Query')], outputs: [port('answer', 'Answer')],
    handlers: [handler('query', ['answer'], 5)] };
  return fixtures([caller, server], [instance('first', 'Caller', 0), instance('second', 'Caller', 0), instance('server', 'Server')],
    [workload('alpha', 'first.start', 'first.done'), workload('beta', 'second.start', 'second.done')],
    [{ id: 'Remote', kind: 'call-return', roles: callRoles, settings: { delayMs: 2, replyDelayMs: 3, timeoutMs: 20, blocking } }],
    [{ id: 'serviceCalls', type: 'Remote', attachments: [
      bind('invoke', 'first.call'), bind('return', 'first.accept'), bind('invoke', 'second.call'), bind('return', 'second.accept'),
      bind('service', 'server.query'), bind('result', 'server.answer'),
    ] }]);
}

test('request/reply correlation returns to the initiating caller and the blocking choice delays its continuation', async () => {
  const { analyzeArchitecture, inspectArchitecture, traceDefinitionIds } = await engine;
  const model = callFixture();
  const result = analyzeArchitecture(model);
  const outputs = ['first.continued', 'first.done', 'second.continued', 'second.done'];
  assert.deepEqual(outputTimes(result, ...outputs), [
    ['alpha:1', 'first.continued', 11], ['alpha:1', 'first.done', 12],
    ['beta:1', 'second.continued', 16], ['beta:1', 'second.done', 17],
  ]);
  const first = result.trace.find(event => event.event === 'Connector return' && event.subject === 'first.accept');
  assert.equal(first.request, 'alpha:1');
  assert.ok(first.parentInvocation);
  const { nodes } = inspectArchitecture(model);
  assert.ok(traceDefinitionIds(first, nodes).includes('connector-instance:serviceCalls'));
  assert.deepEqual(outputTimes(analyzeArchitecture(callFixture(false)), ...outputs), [
    ['alpha:1', 'first.continued', 1], ['beta:1', 'second.continued', 1], ['alpha:1', 'first.done', 12], ['beta:1', 'second.done', 17],
  ]);
  model.workloads[0].completion = 'second.done';
  assert.equal(analyzeArchitecture(model).exact.services[0].availability, 0);
});

test('a missing reply settles once at the timeout, stops the blocked caller and never manufactures a response', async () => {
  const { analyzeArchitecture } = await engine;
  const model = callFixture();
  model.workloads.length = 1;
  model.types[1].handlers[0].outcomes[0].emit = [];
  model.connectorInstances[0].settings = { timeoutMs: 8 };
  const result = analyzeArchitecture(model);
  // The call leaves at 1 ms and times out at 1 + 8 = 9 ms; the timeout is an exception at the caller, so nothing follows.
  assert.deepEqual(outputTimes(result, 'first.continued', 'first.done'), []);
  assert.equal(result.trace.filter(event => event.event === 'Connector timeout' && event.subject === 'serviceCalls').length, 1);
  assert.deepEqual(result.trace.filter(event => event.event === 'Call failed').map(event => [event.subject, event.timeMs, event.status]),
    [['first.start', 9, 'failed']]);
});

test('a return that reaches the caller exactly at the timeout is delivered', async () => {
  const { analyzeArchitecture } = await engine;
  const model = callFixture();
  model.workloads.length = 1;
  model.connectorInstances[0].settings = { timeoutMs: 10 };
  const result = analyzeArchitecture(model);
  assert.deepEqual(outputTimes(result, 'first.continued', 'first.done'), [
    ['alpha:1', 'first.continued', 11], ['alpha:1', 'first.done', 12],
  ]);
  assert.ok(!result.trace.some(event => event.event === 'Connector timeout'));
});

test('callee admission rejection stops the blocked caller and counts the failed handoff once', async () => {
  const { analyzeArchitecture } = await engine;
  const model = callFixture();
  model.workloads.splice(1, 1, workload('occupy', 'server.query', 'server.answer'));
  model.instances[2].queue = 0;
  const result = analyzeArchitecture(model);
  // The request reaches the full server at 1 + 2 = 3 ms; the failure stops the caller there, before it continues.
  assert.deepEqual(outputTimes(result, 'first.continued', 'first.done'), []);
  assert.equal(result.trace.find(event => event.event === 'Call failed').timeMs, 3);
  assert.equal(result.simulated.workloads.find(item => item.id === 'alpha').rejected, 1);
  assert.ok(result.trace.some(event => event.event === 'Connector call failed' && event.request === 'alpha:1'));
});

test('incomplete connectors are editable, while the run and malformed attachments have authored diagnostics', async () => {
  const { validateArchitecture } = await engine;
  const model = callFixture();
  const bindings = model.connectorInstances[0].attachments;
  bindings.pop();
  assert.deepEqual(validateArchitecture(model), []);
  assert.ok(validateArchitecture(model, { forRun: true }).some(issue => issue.path === 'connectorInstances[0].attachments'));
  bindings.push(bind('result', 'server.query'));
  assert.ok(validateArchitecture(model).some(issue => issue.path === 'connectorInstances[0].attachments[5].endpoint'));
  model.connectorInstances = null;
  assert.ok(validateArchitecture(model).some(issue => issue.path === 'connectorInstances'));
});

test('an unplaced library definition still rejects two protocols owning the same output', async () => {
  const { validateArchitecture } = await engine;
  const model = fixtures([component('Actor')], [], [], [{ id: 'Fanout', kind: 'broadcast', roles }], []);
  model.assemblyLibrary = [{ id: 'Template', kind: 'component', hostRoles: ['device'], inputs: [], outputs: [],
    instances: [instance('source', 'Actor'), instance('sink', 'Actor')],
    connections: [{ id: 'original', from: 'source.send', to: 'sink.take', mode: 'queue', delayMs: 0 }],
    connectorInstances: [{ id: 'duplicate', type: 'Fanout', attachments: [bind('send', 'source.send')] }],
  }];
  assert.ok(validateArchitecture(model).some(issue => issue.path === 'assemblyLibrary[0].connectorInstances[0].attachments[0].endpoint'));
});

test('the same named pipe in two assembly occurrences keeps scoped provenance and distinct runtime state', async () => {
  const { analyzeArchitecture, inspectArchitecture } = await engine;
  const model = fixtures([component('Filter')], [], [workload('outer', 'left.in', 'right.out')],
    [{ id: 'Pipe', kind: 'pipe', roles, settings: { delayMs: 4 } }], []);
  model.assemblyLibrary = [{ id: 'Step', kind: 'component', hostRoles: ['compute'],
    inputs: [{ ...port('in'), to: 'source.take' }], outputs: [{ ...port('out'), from: 'sink.send' }],
    instances: ['source', 'sink'].map(id => ({ ...instance(id, 'Filter'), host: 'compute' })), connections: [],
    connectorInstances: [{ id: 'fifo', type: 'Pipe', attachments: [bind('send', 'source.send'), bind('receive', 'sink.take')] }],
  }];
  model.assemblies = ['left', 'right'].map(id => ({ id, definition: 'Step', hosts: { compute: 'device' } }));
  model.connections = [{ id: 'chain', from: 'left.out', to: 'right.in', mode: 'queue', delayMs: 1 }];
  const result = analyzeArchitecture(model);
  assert.equal(result.simulated.workloads[0].latency.meanMs, 9);
  const { nodes } = inspectArchitecture(model);
  const type = nodes.find(node => node.id === 'connector-type:Pipe');
  const template = nodes.find(node => node.id === 'assembly-definition:Step:connector-instance:fifo');
  const occurrence = nodes.find(node => node.id === 'connector-instance:right/fifo');
  assert.ok(type && template && occurrence);
  assert.ok(occurrence.children.includes(template.id) && template.children.includes(type.id));
});

test('a publish-subscribe style claim can assign the real selective connector as its channel', async () => {
  const { evaluateStyleClaim } = await engine;
  const model = fixtures([component('Actor')], ['source', 'receiver'].map(id => instance(id, 'Actor')), [],
    [{ id: 'Events', kind: 'publish-subscribe', roles }],
    [{ id: 'topics', type: 'Events', attachments: [bind('send', 'source.send'), bind('receive', 'receiver.take')] }]);
  const claim = { id: 'notification', profile: 'publish-subscribe', roles: {
    publisher: ['source'], channel: ['topics'], subscriber: ['receiver'],
  } };
  assert.deepEqual(evaluateStyleClaim(model, claim), []);
  model.connectorTypes[0].kind = 'broadcast';
  assert.ok(evaluateStyleClaim(model, claim).some(issue => issue.ruleId === 'channel-bindings'));
});

test('pipes-and-filters accepts actual pipes and rejects broadcast as an interchangeable stream link', async () => {
  const { evaluateStyleClaim } = await engine;
  const model = fixtures([component('Actor')], ['source', 'receiver'].map(id => instance(id, 'Actor')), [],
    [{ id: 'DataStream', kind: 'pipe', roles }],
    [{ id: 'flow', type: 'DataStream', attachments: [bind('send', 'source.send'), bind('receive', 'receiver.take')] }]);
  const claim = { id: 'pipeline', profile: 'pipes-and-filters', roles: { source: ['source'], filter: ['receiver'] } };
  assert.deepEqual(evaluateStyleClaim(model, claim), []);
  model.connectorTypes[0].kind = 'broadcast';
  assert.ok(evaluateStyleClaim(model, claim).some(issue => issue.ruleId === 'typed-pipe' && issue.connectorId === 'flow'));
});

test('a composite callee may produce its actual correlated reply on a different leaf', async () => {
  const { analyzeArchitecture } = await engine;
  const model = callFixture();
  model.workloads.length = 1;
  model.types.push({ id: 'Proxy', inputs: [port('take', 'Query')], outputs: [port('forward', 'Query')],
    handlers: [handler('take', ['forward'], 1)] });
  model.instances.pop();
  model.assemblyLibrary = [{ id: 'Service', kind: 'component', hostRoles: ['device'],
    inputs: [{ ...port('query', 'Query'), to: 'front.take' }], outputs: [{ ...port('answer', 'Answer'), from: 'worker.answer' }],
    instances: [instance('front', 'Proxy'), instance('worker', 'Server')],
    connections: [{ id: 'forward', from: 'front.forward', to: 'worker.query', mode: 'queue', delayMs: 4 }],
  }];
  model.assemblies = [{ id: 'server', definition: 'Service', hosts: { device: 'device' } }];
  const result = analyzeArchitecture(model);
  assert.deepEqual(outputTimes(result, 'first.continued', 'first.done'), [
    ['alpha:1', 'first.continued', 16], ['alpha:1', 'first.done', 17],
  ]);
  assert.equal(result.exact.services[0].availability, 1);
});

test('a workload sweep still executes the named connector and measures its transfer delay', async () => {
  const { analyzeSweep } = await engine;
  const model = fixtures([component('Filter')], [instance('source', 'Filter'), instance('sink', 'Filter')],
    [workload('chunks', 'source.take', 'sink.send')],
    [{ id: 'Pipe', kind: 'pipe', roles, settings: { delayMs: 4 } }],
    [{ id: 'path', type: 'Pipe', attachments: [bind('send', 'source.send'), bind('receive', 'sink.take')] }]);
  const row = analyzeSweep(model, { workloadId: 'chunks', replicaCounts: [1], offeredRates: [100], schedule: 'periodic' }).rows[0];
  assert.equal(row.p95Ms, 4);
  assert.ok(row.throughputPerSecond > 0);
});

test('a named call charges physical request and reply transport using their own payload types', async () => {
  const { analyzeArchitecture } = await engine;
  const model = callFixture();
  model.workloads.length = 1;
  model.workloads[0].deadlineMs = 60;
  model.experiment.horizonMs = 70;
  model.hosts.push({ ...host, id: 'remote' });
  model.instances[2].host = 'remote';
  model.connectorInstances[0].settings = { timeoutMs: 62 };
  model.networkLinks = [{ id: 'medium', from: 'device', to: 'remote', latencyMs: 3, bandwidthMbps: 1, bidirectional: true }];
  model.eventSizes = { Query: 1000, Answer: 2000 };
  const result = analyzeArchitecture(model);
  const admissions = result.trace.filter(event => event.event === 'Admitted' && ['server.query', 'first.accept'].includes(event.subject));
  // Request: 1 component + 2 connector + 8 serialization + 3 propagation = 14 ms.
  // Reply: 14 + 5 service + 3 connector + 16 serialization + 3 propagation = 41 ms.
  assert.deepEqual(admissions.map(entry => [entry.subject, entry.timeMs]), [['server.query', 14], ['first.accept', 41]]);
  assert.equal(result.simulated.workloads[0].latency.meanMs, 42);
});
