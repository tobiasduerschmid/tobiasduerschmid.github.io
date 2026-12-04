// The watchdog document: new fields, the two monitoring connector kinds, their validation and text syntax, and the
// detection bounds computed from a design.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { watchedDesign } = require('./helpers/architecture-studio-watch-models.js');

const engine = import('../../js/architecture-studio/analysis.mjs');
const dsl = import('../../js/architecture-studio/studio-dsl.mjs');

const methods = ['ping-echo', 'heartbeat'];
const topology = { kind: 'topology' };
const library = { kind: 'library' };

function issuesOf(validateArchitecture, change, options) {
  const model = watchedDesign(options);
  change(model);
  return validateArchitecture(model);
}

test('a watched design validates for a run', async () => {
  const { validateArchitecture } = await engine;
  for (const method of methods) {
    assert.deepEqual(validateArchitecture(watchedDesign({ method }), { forRun: true }), [], method);
  }
});

test('a watched design runs, with and without a workload', async () => {
  const { analyzeArchitecture } = await engine;
  for (const method of methods) {
    for (const workload of [false, true]) {
      const result = analyzeArchitecture(watchedDesign({ method, workload }));
      assert.equal(result.simulated.workloads.length, workload ? 1 : 0, `${method} ${workload}`);
    }
  }
});

const watchdog = model => model.types[1];
const worker = model => model.types[0];
const watchConnector = model => model.connectorInstances[0];

/** One case per validation sentence: the design change, the path and the sentence. */
const mistakes = [
  { name: 'a mean time to failure of 0', change: model => { model.instances[1].mttfMs = 0; },
    path: 'instances[1].mttfMs', message: 'Enter a mean time to failure above 0 ms, or leave it empty for a component that never crashes.' },
  { name: 'a negative startup time', change: model => { model.instances[1].startupMs = -1; },
    path: 'instances[1].startupMs', message: 'Enter a startup time of 0 ms or more.' },
  { name: 'an interval of 0', change: model => { watchdog(model).watch.intervalMs = 0; },
    path: 'types[1].watch.intervalMs', message: 'Enter a time above 0 ms.' },
  { name: 'a timeout of 0', change: model => { watchdog(model).watch.timeoutMs = 0; },
    path: 'types[1].watch.timeoutMs', message: 'Enter a time above 0 ms.' },
  { name: 'a ping/echo timeout equal to the interval', options: { timeoutMs: 1000, intervalMs: 1000 }, change: () => {},
    path: 'types[1].watch.timeoutMs', message: 'For ping/echo, enter a timeout shorter than the interval.' },
  { name: 'a heartbeat timeout equal to the interval', options: { method: 'heartbeat', timeoutMs: 1000, intervalMs: 1000 }, change: () => {},
    path: 'types[1].watch.timeoutMs', message: 'For heartbeat, enter a timeout longer than the interval.' },
  { name: 'a ping output that does not exist', change: model => { watchdog(model).watch.output = 'probe'; },
    path: 'types[1].watch.output', message: 'Choose an output with event Ping.' },
  { name: 'an echo input with another event', change: model => { watchdog(model).inputs[0].event = 'Reply'; },
    path: 'types[1].watch.input', message: 'Choose an input with event Echo.' },
  { name: 'a heartbeat input that does not exist', options: { method: 'heartbeat' }, change: model => { watchdog(model).watch.input = 'probe'; },
    path: 'types[1].watch.input', message: 'Choose an input with event Heartbeat.' },
  { name: 'a Heartbeat routine on an output with another event', options: { method: 'heartbeat' },
    change: model => { worker(model).heartbeats[0].output = 'send'; },
    path: 'types[0].heartbeats[0].output', message: 'Choose an output with event Heartbeat.' },
  { name: 'two watchdogs on one connector', change: model => {
    model.instances.push({ ...model.instances[0], id: 'backup' });
    watchConnector(model).attachments.push({ role: 'watchdog', endpoint: 'backup.ping' }, { role: 'report', endpoint: 'backup.echo' });
  }, path: 'connectorInstances[0].attachments', message: 'A monitoring connector has one watchdog.' },
  { name: 'a watchdog port that is not its Watch port', change: model => {
    watchdog(model).outputs.push({ id: 'probe', event: 'Ping' });
    watchConnector(model).attachments[0].endpoint = 'monitor.probe';
  }, path: 'connectorInstances[0].attachments', message: 'Attach the watchdog\'s Watch ports to the watchdog roles.' },
  { name: 'a watched component without its echo', change: model => {
    watchConnector(model).attachments = watchConnector(model).attachments.filter(binding => binding.role !== 'answer');
  }, path: 'connectorInstances[0].attachments', message: 'Attach both the ping and the echo port of each watched component.' },
  { name: 'a watchdog that watches itself', change: model => {
    const type = watchdog(model);
    type.inputs.push({ id: 'pinged', event: 'Ping' });
    type.outputs.push({ id: 'echoed', event: 'Echo' });
    type.handlers.push({ input: 'pinged', outcomes: [{ probability: 1, durationMs: 0, emit: ['echoed'] }] });
    watchConnector(model).attachments.push({ role: 'monitored', endpoint: 'monitor.pinged' }, { role: 'answer', endpoint: 'monitor.echoed' });
  }, path: 'connectorInstances[0].attachments', message: 'A watchdog cannot watch itself.' },
  { name: 'a heartbeat output without a Heartbeat routine', options: { method: 'heartbeat' }, change: model => { delete worker(model).heartbeats; },
    path: 'connectorInstances[0].attachments', message: 'Attach a heartbeat output that has a Heartbeat routine.' },
  { name: 'authored elements on a monitoring connector type', change: model => {
    model.connectorTypes[0].elements = [{ element: 'distribute', to: 'all' }, { element: 'transfer', delayMs: 0 },
      { element: 'deliver', whenBusy: 'reject' }, { element: 'reply', timeoutMs: 200, replyDelayMs: 0, callerWaits: false }];
  }, path: 'connectorTypes[0].elements', message: 'A monitoring connector\'s elements are fixed.' },
];

test('validation names each mistake', async () => {
  const { validateArchitecture } = await engine;
  for (const { name, change, options, path: field, message } of mistakes) {
    const issues = issuesOf(validateArchitecture, change, options);
    assert.ok(issues.some(issue => issue.path === field && issue.message === message),
      `${name}: expected ${field}: ${message}, got ${JSON.stringify(issues)}`);
  }
});

test('the text syntax round-trips the new fields', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await dsl;
  for (const method of methods) {
    const model = watchedDesign({ method, mttfMs: 60000, startupMs: 1000 });
    const architecture = printArchitectureDsl(model, topology);
    assert.match(architecture, /MeanFailure 60000 ms;/);
    assert.match(architecture, /Startup 1000 ms;/);
    const types = printArchitectureDsl(model, library);
    assert.match(types, /Watch \{/);
    for (const view of [topology, library]) {
      assert.deepEqual(applyArchitectureDsl(model, view, printArchitectureDsl(model, view)), model, `${method} ${view.kind}`);
    }
  }
  const never = watchedDesign();
  never.instances[1].mttfMs = null;
  assert.match(printArchitectureDsl(never, topology), /MeanFailure never;/);
  assert.deepEqual(applyArchitectureDsl(never, topology, printArchitectureDsl(never, topology)), never);
});

test('the Reply element of a Ping/echo connector carries the watchdog\'s timeout', async () => {
  const { elaborateArchitecture } = await engine;
  const replyTimeout = model => elaborateArchitecture(model).namedConnectors.find(connector => connector.id === 'watch')
    .elements.find(element => element.element === 'reply').timeoutMs;
  const model = watchedDesign();
  assert.equal(replyTimeout(model), 200);
  model.types[1].watch.timeoutMs = 350;
  assert.equal(replyTimeout(model), 350);
});

test('detection bounds', async () => {
  const { detectionBounds } = await engine;
  assert.deepEqual(detectionBounds({ method: 'ping-echo', intervalMs: 1000, timeoutMs: 200 }, 10, 5), { minMs: 185, maxMs: 1200 });
  assert.deepEqual(detectionBounds({ method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000 }, 10), { minMs: 1010, maxMs: 2010 });
  assert.deepEqual(detectionBounds({ method: 'ping-echo', intervalMs: 1000, timeoutMs: 200 }, 150, 100), { minMs: 0, maxMs: 1200 });
});

test('watch expectations', async () => {
  const { watchExpectations } = await engine;
  assert.deepEqual(watchExpectations(watchedDesign()), [
    { watchdog: 'monitor', component: 'worker', method: 'ping-echo', travelMs: 10, answerMs: 5, minMs: 185, maxMs: 1200 },
  ]);
  assert.deepEqual(watchExpectations(watchedDesign({ method: 'heartbeat' })), [
    { watchdog: 'monitor', component: 'worker', method: 'heartbeat', travelMs: 10, answerMs: 0, minMs: 1010, maxMs: 2010 },
  ]);
  // 10 ms transfer delay, then 0.001024 ms to serialize 128 bytes at 1000 Mbps and 40 ms of link latency.
  const [remote] = watchExpectations(watchedDesign({ link: { latencyMs: 40 } }));
  assert.equal(remote.travelMs, 50.001024);
});

test('isMonitoringKind names exactly the two monitoring kinds', async () => {
  const { isMonitoringKind, namedConnectorProtocols } = await engine;
  assert.deepEqual(Object.keys(namedConnectorProtocols).filter(isMonitoringKind), ['ping-echo', 'heartbeat']);
});

test('a design without the new fields is untouched', async () => {
  const { validateArchitecture } = await engine;
  const { applyArchitectureDsl, printArchitectureDsl } = await dsl;
  const fixtures = readFileSync(path.join(__dirname, 'fixtures/architecture-studio-queueing-oracles.jsonl'), 'utf8')
    .trim().split('\n').map(line => JSON.parse(line)).filter(line => line.model);
  for (const { id, model } of fixtures) {
    assert.deepEqual(validateArchitecture(model, { forRun: true }), [], id);
    for (const view of [topology, library]) {
      const text = printArchitectureDsl(model, view);
      assert.doesNotMatch(text, /\b(Startup|Watch|Heartbeat)\b/, `${id} ${view.kind}`);
      if (view === topology) assert.doesNotMatch(text, /MeanFailure/, id);
      assert.deepEqual(applyArchitectureDsl(model, view, text), model, `${id} ${view.kind}`);
    }
  }
});
