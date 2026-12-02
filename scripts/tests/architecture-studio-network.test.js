const assert = require('node:assert/strict');
const test = require('node:test');

const analysis = import('../../js/architecture-studio/analysis.mjs');

function architecture() {
  const node = (id, input, output, time) => ({
    id, inputs: [{ id: input, event: 'Frame' }], outputs: [{ id: output, event: 'Frame' }],
    handlers: [{ input, outcomes: [{ probability: 1, durationMs: time, emit: [output] }] }],
  });
  const host = id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
  return {
    version: 1, title: 'Two-device network',
    types: [node('Producer', 'start', 'send', 0), node('Consumer', 'receive', 'done', 4)],
    hosts: [host('Send'), host('Receive'), host('Router')],
    instances: [{ id: 'sender', type: 'Producer', host: 'Send', queue: 2 }, { id: 'receiver', type: 'Consumer', host: 'Receive', queue: 2 }],
    connections: [{ id: 'logical', from: 'sender.send', to: 'receiver.receive', mode: 'queue', delayMs: 0 }],
    workloads: [{ id: 'frames', target: 'sender.start', completion: 'receiver.done', deadlineMs: 35,
      schedule: 'periodic', startMs: 0, intervalMs: 1, untilMs: 2 }],
    experiment: { horizonMs: 40, observationStartMs: 0, observationEndMs: 32, replications: 2, seed: 22 },
    eventSizes: { Frame: 1000 },
  };
}

const link = (id, from, to, latencyMs, bandwidthMbps = 1) => ({ id, from, to, latencyMs, bandwidthMbps });

test('deployed traffic pays serialization, propagation and contention on one FIFO direction', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = architecture();
  model.networkLinks = [link('wire', 'Send', 'Receive', 5)];
  const report = analyzeArchitecture(model);
  const workload = report.simulated.workloads[0];
  assert.equal(workload.latency.minMs, 17);
  assert.equal(workload.latency.maxMs, 24);
  const [wire] = report.simulated.network.links;
  assert.equal(wire.deliveredFrames, 4);
  assert.equal(wire.throughputMbps.mean, 0.5); // 2000 B per replication over 32 ms.
  assert.equal(wire.utilization.mean, 0.5); // 16 ms serializing per replication.
  assert.equal(wire.latencyMs.mean, 16.5); // Hop times 13 and 20 ms.
});

// An omitted networkLinks key selects the site-based network (architecture-studio-network-sites.test.js).
for (const supplied of ['empty', 'partial']) {
  test(`cross-device drafts stay editable but cannot run when the explicit network is ${supplied}`, async () => {
    const { analyzeArchitecture, validateArchitecture, parseArchitecture } = await analysis;
    const model = architecture();
    if (supplied === 'empty') model.networkLinks = [];
    if (supplied === 'partial') model.networkLinks = [link('firstHop', 'Send', 'Router', 1)];
    assert.deepEqual(parseArchitecture(JSON.stringify(model)), model);
    const [issue] = validateArchitecture(model, { forRun: true });
    assert.deepEqual(issue?.networkRoute, { fromHost: 'Send', toHost: 'Receive' });
    assert.equal(issue.path, 'connections[0]');
    assert.throws(() => analyzeArchitecture(model), /Send.*Receive/);
  });
}

test('a local handoff needs no wire, even when the design includes unused isolated devices', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = architecture();
  model.instances[1].host = 'Send';
  for (const topology of [{}, { networkLinks: [] }]) {
    const result = analyzeArchitecture({ ...model, ...topology });
    assert.equal(result.simulated.workloads[0].observed, 4);
    assert.equal(result.simulated.workloads[0].latency.meanMs, 5.5);
    assert.ok(!result.trace.some(event => event.event === 'Network hop'));
  }
});

test('terminal feedback and sampled reports from remote dispatch workers travel on a reverse channel', async () => {
  const { analyzeArchitecture, validateArchitecture } = await analysis;
  const model = oneRequest();
  model.connections[0].mode = 'dispatch';
  const route = { output: 'send', policy: 'least-outstanding', telemetry: { kind: 'blind', terminalDelayMs: 2 } };
  model.types[0].routes = [route];
  model.networkLinks = [link('outbound', 'Send', 'Receive', 5)];
  const reverse = link('back', 'Receive', 'Send', 3);
  assert.deepEqual(validateArchitecture(model, { forRun: true })[0]?.networkRoute, { fromHost: 'Receive', toHost: 'Send' });
  model.networkLinks.push(reverse);
  const terminal = analyzeArchitecture(model);
  // 8 + 5 outbound, 4 service, 2 administrative delay, 3 physical return.
  assert.equal(terminal.trace.find(item => item.event === 'Routing feedback')?.timeMs, 22);
  route.policy = 'round-robin';
  route.telemetry = { kind: 'sampled', periodMs: 40, delayMs: 1 };
  model.networkLinks.pop();
  assert.deepEqual(validateArchitecture(model, { forRun: true })[0]?.networkRoute, { fromHost: 'Receive', toHost: 'Send' });
  model.networkLinks.push(reverse);
  const runAt = time => {
    model.workloads[0].startMs = time;
    return analyzeArchitecture(model).trace.find(item => item.event === 'Routing decision')?.routing;
  };
  assert.equal(runAt(2).selected, null);
  assert.equal(runAt(5).selectedCandidate.observation.measuredAtMs, 0);
});

test('a failed transit device prevents forwarding on its selected route and affects structural service availability', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = oneRequest();
  model.networkLinks = [link('first', 'Send', 'Router', 2), link('second', 'Router', 'Receive', 3)];
  const transit = model.hosts.find(host => host.id === 'Router');
  Object.assign(transit, { mttfMs: 0.01, mttrMs: 1000000 });
  const report = analyzeArchitecture(model);
  const [failure] = report.trace.filter(event => event.event === 'Host failed' && event.subject === 'Router');
  assert.ok(failure.timeMs < 10 && !report.trace.some(event => event.event === 'Host repaired' && event.subject === 'Router'));
  assert.equal(report.simulated.workloads[0].observed, 0);
  assert.equal(report.simulated.network.links.find(row => row.id === 'second').deliveredFrames, 0);
  assert.ok(Math.abs(report.exact.services[0].availability - 0.01 / (0.01 + 1000000)) < 1e-12);
});

function oneRequest() {
  const model = architecture();
  Object.assign(model.workloads[0], { schedule: 'once', intervalMs: null, untilMs: null });
  model.experiment.replications = 1;
  return model;
}

test('a blocking edge resumes its caller only after a terminal frame can return from the callee', async () => {
  const { analyzeArchitecture, validateArchitecture, inspectArchitecture } = await analysis;
  const model = oneRequest();
  const source = model.types[0];
  source.outputs.push({ id: 'confirmed', event: 'Frame' });
  source.handlers[0].outcomes[0].emit.push('confirmed');
  model.workloads[0].completion = 'sender.confirmed';
  model.connections[0].mode = 'call';
  model.networkLinks = [link('outbound', 'Send', 'Receive', 5)];
  const [issue] = validateArchitecture(model, { forRun: true });
  assert.deepEqual(issue?.networkRoute, { fromHost: 'Receive', toHost: 'Send' });
  assert.match(issue.message, /return|terminal|acknowledg/i);
  model.networkLinks.push(link('returning', 'Receive', 'Send', 3));
  const result = analyzeArchitecture(model);
  // 1,000 B at 1 Mbps + 5 ms out, 4 ms service, zero-payload terminal + 3 ms back.
  assert.equal(result.simulated.workloads[0].latency.meanMs, 20);
  const returned = result.simulated.network.links.find(row => row.id === 'returning');
  assert.equal(returned.deliveredFrames, 1);
  assert.equal(returned.deliveredBytes, 0);
  const inspected = inspectArchitecture(model).nodes.find(entry => entry.id === 'connection:logical');
  assert.ok(inspected.children.includes('network-link:returning'));
});

const attachment = (role, endpoint) => ({ role, endpoint });
const role = (id, direction, phase, event = 'Frame') => ({ id, direction, event, ...(phase && { phase }) });

function remoteCall() {
  const model = oneRequest();
  model.connections = [];
  model.types[0].inputs.push({ id: 'reply', event: 'Ack' });
  model.types[0].outputs.push({ id: 'confirmed', event: 'Ack' });
  model.types[0].handlers.push({ input: 'reply', outcomes: [{ probability: 1, durationMs: 0, emit: ['confirmed'] }] });
  model.types[1].outputs[0].event = 'Ack';
  model.workloads[0].completion = 'sender.confirmed';
  model.eventSizes.Ack = 250;
  model.connectorTypes = [{ id: 'Rpc', kind: 'call-return', roles: [
    role('caller', 'input', 'request'), role('callee', 'output', 'request'),
    role('response', 'input', 'reply', 'Ack'), role('returned', 'output', 'reply', 'Ack'),
  ] }];
  model.connectorInstances = [{ id: 'remote', type: 'Rpc', attachments: [
    attachment('caller', 'sender.send'), attachment('callee', 'receiver.receive'),
    attachment('response', 'receiver.done'), attachment('returned', 'sender.reply'),
  ] }];
  model.networkLinks = [link('outbound', 'Send', 'Receive', 5)];
  return model;
}

test('a named call validates and charges its typed reply on the independently directed return channel', async () => {
  const { analyzeArchitecture, validateArchitecture } = await analysis;
  const model = remoteCall();
  const [issue] = validateArchitecture(model, { forRun: true });
  assert.deepEqual(issue?.networkRoute, { fromHost: 'Receive', toHost: 'Send' });
  assert.equal(issue.path, 'connectorInstances[0].attachments[3].endpoint');
  model.networkLinks.push(link('returned', 'Receive', 'Send', 3));
  const result = analyzeArchitecture(model);
  // 8 + 5 outbound, 4 at the callee, 2 + 3 returning.
  assert.equal(result.simulated.workloads[0].latency.meanMs, 22);
  assert.equal(result.simulated.network.links.find(row => row.id === 'returned').deliveredBytes, 250);
});

test('a remote rejection fails a blocked named caller only after a control frame arrives back', async () => {
  const { analyzeArchitecture } = await analysis;
  const model = remoteCall();
  model.networkLinks.push(link('returned', 'Receive', 'Send', 3));
  model.types[0].outputs.push({ id: 'continued', event: 'Frame' });
  model.types[0].handlers[0].outcomes[0].emit.push('continued');
  model.types[1].inputs.push({ id: 'occupy', event: 'Frame' });
  model.types[1].handlers.push({ input: 'occupy', outcomes: [{ probability: 1, durationMs: 25, emit: [] }] });
  model.instances[1].queue = 0;
  model.workloads[0].completion = 'sender.continued';
  model.workloads.push({ ...model.workloads[0], id: 'hold', target: 'receiver.occupy', completion: 'receiver.done' });
  const result = analyzeArchitecture(model);
  // Request reaches a busy callee at 13 ms, terminal notification reaches the caller at 16 ms and stops it there.
  assert.deepEqual(result.trace.filter(event => event.event === 'Call failed').map(event => event.timeMs), [16]);
  assert.equal(result.simulated.workloads.find(row => row.id === 'frames').observed, 0);
  assert.ok(!result.trace.some(event => event.event === 'Connector return'));
  const reverse = result.simulated.network.links.find(row => row.id === 'returned');
  assert.deepEqual([reverse.deliveredFrames, reverse.deliveredBytes], [1, 0]);
});

test('every subscriber binding needs a route to its own device, including one inside a reusable assembly', async () => {
  const { analyzeArchitecture, validateArchitecture } = await analysis;
  const model = oneRequest();
  const instance = model.instances[1];
  model.assemblyLibrary = [{
    id: 'Audience', kind: 'component', hostRoles: ['stage', 'log'],
    inputs: [{ id: 'start', event: 'Frame', to: 'desk.start' }],
    outputs: [{ id: 'complete', event: 'Frame', from: 'logger.done' }],
    instances: [{ ...model.instances[0], id: 'desk', host: 'stage' }, { ...instance, id: 'screen', host: 'stage' },
      { ...instance, id: 'logger', host: 'log' }],
    connections: [], connectorInstances: [{ id: 'bus', type: 'Pub', attachments: [
      attachment('publish', 'desk.send'), attachment('subscribe', 'screen.receive'), attachment('subscribe', 'logger.receive'),
    ] }],
  }];
  model.assemblies = [{ id: 'concert', definition: 'Audience', hosts: { stage: 'Send', log: 'Receive' } }];
  model.instances = [];
  model.connections = [];
  model.connectorTypes = [{ id: 'Pub', kind: 'publish-subscribe', roles: [role('publish', 'input'), role('subscribe', 'output')] }];
  Object.assign(model.workloads[0], { target: 'concert.start', completion: 'concert.complete' });
  model.networkLinks = [];
  const [issue] = validateArchitecture(model, { forRun: true });
  assert.equal(issue?.path, 'assemblyLibrary[0].connectorInstances[0].attachments[2].endpoint');
  assert.deepEqual(issue.networkRoute, { fromHost: 'Send', toHost: 'Receive' });
  model.networkLinks = [link('busWire', 'Send', 'Receive', 5)];
  assert.equal(analyzeArchitecture(model).simulated.workloads[0].latency.meanMs, 17);
});

test('scaling a local worker onto an isolated host diagnoses only that experiment cell and the applied tactic', async () => {
  const { analyzeArchitecture, analyzeSweep, planTactic } = await analysis;
  const model = oneRequest();
  model.instances[1].host = 'Send';
  model.networkLinks = [];
  const grid = { workloadId: 'frames', replicaCounts: [1, 2], offeredRates: [100], schedule: 'periodic',
    scale: { instanceId: 'receiver', ingressConnectionId: 'logical', hosts: ['Router'] } };
  const [local, remote] = analyzeSweep(model, grid).rows;
  assert.ok(local.throughputPerSecond > 0);
  assert.equal(remote.throughputPerSecond, null);
  assert.match(remote.error, /Send.*Router/);
  const { after } = planTactic(model, { id: 'replicate-and-distribute', instanceId: 'receiver', ingressConnectionId: 'logical',
    replicas: [{ id: 'worker2', host: 'Router' }] });
  assert.throws(() => analyzeArchitecture(after), /Send.*Router/);
});

test('links route through separate FIFO lanes and disabled directions fail with a source diagnostic', async () => {
  const { analyzeArchitecture, validateArchitecture } = await analysis;
  const model = architecture();
  model.networkLinks = [link('out', 'Send', 'Router', 1), link('in', 'Router', 'Receive', 2),
    link('slow', 'Send', 'Receive', 25)];
  const report = analyzeArchitecture(model);
  assert.equal(report.simulated.workloads[0].latency.minMs, 23);
  assert.equal(report.simulated.network.links.find(row => row.id === 'slow').deliveredFrames, 0);
  model.networkLinks = [link('wrongWay', 'Receive', 'Send', 1)];
  assert.deepEqual(validateArchitecture(model), []);
  assert.match(validateArchitecture(model, { forRun: true })[0].message, /Send.*Receive/);
  assert.throws(() => analyzeArchitecture(model), /Send.*Receive/);
});

test('a second direction cannot compete for the same physical egress lane by accident', async () => {
  const { validateArchitecture } = await analysis;
  const model = architecture();
  model.networkLinks = [{ ...link('wire', 'Send', 'Receive', 5), bidirectional: true }, link('duplicate', 'Receive', 'Send', 5)];
  assert.match(validateArchitecture(model)[0].message, /direction.*Receive.*Send/i);
});
