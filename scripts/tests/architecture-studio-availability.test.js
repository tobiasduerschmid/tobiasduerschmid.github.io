// Availability and watchdog rows, availability findings, overlay texts, and timeline bands, read from hand-made
// results in the shapes of the engine's contract (`SimulatedInstance.availability`, `simulated.watchdogs`, ...).
const assert = require('node:assert/strict');
const test = require('node:test');

const availabilityModule = import('../../js/architecture-studio/availability-results.mjs');
const timelineModule = import('../../js/architecture-studio/availability-timeline.mjs');
const findingsModule = import('../../js/architecture-studio/result-findings.mjs');
const overlaysModule = import('../../js/architecture-studio/diagram-overlays.mjs');

const RUNS = 4;
const none = { n: 0, minMs: null, maxMs: null, meanMs: null, rangeMs: null, jitterMs: null };
const duration = (n, meanMs, minMs = meanMs, maxMs = meanMs) => ({ n, minMs, maxMs, meanMs, rangeMs: maxMs - minMs, jitterMs: null });
const mean = value => ({ n: RUNS, mean: value, low: value, high: value });
const unmeasured = { n: 0, mean: null, low: null, high: null };

const availability = (rest = {}) => ({
  uptime: mean(1), failures: 0, repair: none, detect: none, hostWait: none, startup: none,
  openOutages: 0, unnecessaryRestarts: 0, lostServingMs: 0, ...rest,
});
/** A simulated instance that did nothing, with the given members replaced. */
const instance = (id, rest = {}) => ({
  id, admitted: 0, execution: none, waiting: none, occupied: none, blocked: none, blockedBy: [],
  occupancy: mean(0), waitingAtEnd: mean(0), rejected: 0,
  rejectedBy: { queueFull: 0, hostDown: 0, noHandler: 0, componentDown: 0 }, aborted: 0, ...rest,
});
const watch = (rest = {}) => ({
  watchdog: 'monitor', component: 'worker', method: 'ping-echo', checksSent: 0, checksAnswered: 0, checksMissed: 0,
  detected: 0, detection: none, wrongSuspicions: 0, wrongSuspicionMs: 0, unnecessaryRestarts: 0, undetectedAtEnd: 0,
  expected: { minMs: 185, maxMs: 1200 }, ...rest,
});
const watchdog = (watches, rest = {}) => ({
  id: 'monitor', messagesPerSecond: mean(2), bytesPerSecond: mean(256), busiestLink: null, watches, ...rest,
});
const pingEcho = onFailure => ({ method: 'ping-echo', intervalMs: 1000, timeoutMs: 200, onFailure, output: 'ping', input: 'echo' });

/**
 * A design with a crashing component `worker` (copied by `copies` replicas), a watchdog `monitor` unless
 * `onFailure` is null, and a run of `RUNS` runs with the given simulated instances, watchdogs and pools.
 */
function design({ onFailure = 'restart', mttfMs = 20000, copies = [], instances, watchdogs = [], pools } = {}) {
  const types = [{ id: 'Worker', inputs: [], outputs: [], handlers: [] }];
  const members = [{ id: 'worker', type: 'Worker', host: 'Machine', mttfMs, startupMs: 1000 }];
  if (onFailure) {
    types.push({ id: 'PingEchoWatchdog', inputs: [], outputs: [], handlers: [], watch: pingEcho(onFailure) });
    members.push({ id: 'monitor', type: 'PingEchoWatchdog', host: 'Machine' });
  }
  const model = {
    version: 1, title: 'Watched', types, hosts: [{ id: 'Machine', slots: 1, mttfMs: null, mttrMs: null }],
    instances: members, connections: [], workloads: [], experiment: { horizonMs: 120000, replications: RUNS, seed: 1 },
  };
  const sources = Object.fromEntries(members.map(member => [member.id, { reference: member.id, localId: member.id, scope: [], path: '' }]));
  for (const copy of copies) {
    sources[copy] = { reference: copy, localId: copy, scope: [], path: '', generated: { applicationId: 'replicate', sourceId: 'worker' } };
  }
  const elaborated = { ...model, instances: [...members, ...copies.map(id => ({ ...members[0], id }))] };
  const result = {
    stochastic: true, experiment: model.experiment, exact: {},
    simulated: {
      workloads: [], instances: instances ?? [instance('worker'), instance('monitor')], watchdogs,
      hosts: [{ id: 'Machine', availability: mean(1), energyJ: mean(0), observedWindowEnergyJ: mean(0), utilization: mean(0.05) }],
      ...(pools && { pools }),
    },
  };
  return { model, inspection: { model: elaborated, assemblySourceMap: { instances: sources } }, result };
}

async function findingsOf(parts) {
  const { resultFindings } = await findingsModule;
  return resultFindings(parts.model, parts.inspection, parts.result);
}
const byId = (findings, id) => findings.find(finding => finding.id === id);
const estimated = text => `${text} This is an estimate from ${RUNS} runs.`;
// Availability findings lead to the Availability view, which shows the watchdogs and the life-cycle tags (spec section 6).
const availabilityView = { kind: 'topology', concern: 'availability' };
const workerNode = { view: availabilityView, kind: 'node', id: 'instance:worker' };
const monitorNode = { view: availabilityView, kind: 'node', id: 'instance:monitor' };
const availabilityRules = new Set(['unwatched-crash', 'unrepaired', 'repair-time', 'unnecessary-restarts', 'monitoring-load', 'detected', 'component-down']);

/** Every number in a value is null or finite, and no text reads NaN or undefined. */
function assertNoInvalidNumbers(value, path = 'value') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is finite`);
  else if (typeof value === 'string') assert.doesNotMatch(value, /NaN|Infinity|undefined/, `${path} reads as text`);
  else if (value && typeof value === 'object') for (const [key, entry] of Object.entries(value)) assertNoInvalidNumbers(entry, `${path}.${key}`);
}

/** A worker that crashed 6 times and was repaired by `monitor` each time. */
const repairedWorker = (rest = {}) => instance('worker', {
  rejected: 12, rejectedBy: { queueFull: 0, hostDown: 0, noHandler: 0, componentDown: 12 },
  availability: availability({
    uptime: mean(0.95), failures: 6, repair: duration(6, 1400, 1100, 1700), detect: duration(6, 400, 100, 700),
    hostWait: duration(6, 0), startup: duration(6, 1000), unnecessaryRestarts: 1, ...rest,
  }),
});
const repairingWatch = (rest = {}) => watch({
  checksSent: 480, checksAnswered: 473, checksMissed: 7, detected: 6, detection: duration(6, 400, 100, 700),
  wrongSuspicions: 1, wrongSuspicionMs: 200, unnecessaryRestarts: 1, ...rest,
});

test('a watched component has one availability row and one row per watchdog', async () => {
  const { availabilityRows, watchRows } = await availabilityModule;
  const { result, inspection } = design({ instances: [repairedWorker(), instance('monitor')], watchdogs: [watchdog([repairingWatch()])] });
  assert.deepEqual(availabilityRows(result, inspection), [{
    id: 'worker', replicas: 1, uptime: 0.95, anyServing: null, failures: 6, repairMs: 1400, detectMs: 400, startupMs: 1000,
    hostWaitMs: 0, openOutages: 0, unnecessaryRestarts: 1, rejectedDown: 12, watchdogs: ['monitor'],
  }], 'the watchdog cannot fail, so it has no availability row');
  assert.deepEqual(watchRows(result, inspection), [{
    watchdog: 'monitor', component: 'worker', method: 'ping-echo', detected: 6, detection: { mean: 400, min: 100, max: 700 },
    expected: { minMs: 185, maxMs: 1200 }, checksSent: 480, checksMissed: 7, wrongSuspicions: 1, undetectedAtEnd: 0, unnecessaryRestarts: 1,
  }]);
});

test('a replicated component adds its copies together and reads the pool for at least one copy serving', async () => {
  const { availabilityRows, watchRows } = await availabilityModule;
  const copy = (id, uptime, failures, repairMs, componentDown) => instance(id, {
    rejectedBy: { queueFull: 0, hostDown: 0, noHandler: 0, componentDown },
    availability: availability({ uptime: mean(uptime), failures, repair: duration(failures, repairMs), detect: duration(failures, repairMs - 1000),
      startup: duration(failures, 1000), hostWait: duration(failures, 0), openOutages: 1 }),
  });
  const { result, inspection } = design({
    copies: ['worker-2'],
    instances: [copy('worker', 0.75, 3, 1000, 4), copy('worker-2', 0.25, 5, 2000, 6), instance('monitor')],
    watchdogs: [watchdog([
      watch({ component: 'worker', checksSent: 100, checksMissed: 3, detected: 3, detection: duration(3, 0, 0, 0) }),
      watch({ component: 'worker-2', checksSent: 90, checksMissed: 5, detected: 5, detection: duration(5, 1000, 800, 1100), undetectedAtEnd: 1 }),
    ])],
    pools: [{ members: ['worker', 'worker-2'], anyServing: mean(0.98) }],
  });
  const [row] = availabilityRows(result, inspection);
  // Repair: (3 × 1000 + 5 × 2000) / 8 = 1625 ms; detection: (3 × 0 + 5 × 1000) / 8 = 625 ms.
  assert.deepEqual(row, {
    id: 'worker', replicas: 2, uptime: 0.5, anyServing: 0.98, failures: 8, repairMs: 1625, detectMs: 625, startupMs: 1000,
    hostWaitMs: 0, openOutages: 2, unnecessaryRestarts: 0, rejectedDown: 10, watchdogs: ['monitor'],
  });
  const [watched] = watchRows(result, inspection);
  assert.deepEqual([watched.component, watched.detected, watched.detection, watched.checksSent, watched.checksMissed, watched.undetectedAtEnd],
    ['worker', 8, { mean: 625, min: 0, max: 1100 }, 190, 8, 1]);
});

test('a component that fails only with its host reads its waiting for the host and draws no crash finding', async () => {
  const { availabilityRows } = await availabilityModule;
  const parts = design({
    onFailure: null, mttfMs: null,
    instances: [instance('worker', { availability: availability({ uptime: mean(0.9), failures: 2, repair: duration(2, 5000),
      detect: duration(2, 0), hostWait: duration(2, 4000), startup: duration(2, 1000), openOutages: 1 }) })],
  });
  const [row] = availabilityRows(parts.result, parts.inspection);
  assert.deepEqual([row.failures, row.repairMs, row.detectMs, row.hostWaitMs, row.startupMs, row.watchdogs], [2, 5000, 0, 4000, 1000, []]);
  const findings = await findingsOf(parts);
  assert.equal(byId(findings, 'unwatched-crash:component:worker'), undefined, 'the host, not the component, took it down');
  assert.equal(byId(findings, 'repair-time:component:worker'), undefined, 'no watchdog detected anything');
});

test('a crashed component that no watchdog watches is a risk with the runs it stayed down in', async () => {
  const parts = design({ onFailure: null, instances: [instance('worker', { availability: availability({ uptime: mean(0.6), failures: 3, openOutages: 3 }) })] });
  const finding = byId(await findingsOf(parts), 'unwatched-crash:component:worker');
  assert.equal(finding.kind, 'risk');
  assert.equal(finding.text, 'worker crashed and stayed down in 3 of 4 runs, because no watchdog watches it.');
  assert.deepEqual(finding.target, workerNode);
  assert.deepEqual(finding.remedy, { label: 'Watch with a watchdog…', kind: 'watch', target: workerNode });
});

test('a crashed component whose watchdog only reports is a risk that leads to On failure', async () => {
  const parts = design({
    onFailure: 'report',
    instances: [instance('worker', { availability: availability({ uptime: mean(0.6), failures: 2, openOutages: 2 }) }), instance('monitor')],
    watchdogs: [watchdog([watch({ checksSent: 400, checksMissed: 200, detected: 2, detection: duration(2, 600, 500, 700) })])],
  });
  const findings = await findingsOf(parts);
  const finding = byId(findings, 'unrepaired:component:worker');
  assert.equal(finding.kind, 'risk');
  assert.equal(finding.text, estimated('worker crashed and stayed down: monitor reports failures and does not restart.'));
  assert.deepEqual(finding.remedy, { label: 'Set On failure of monitor', kind: 'property', target: monitorNode, field: 'onFailure', value: 'restart' });
  assert.equal(byId(findings, 'unwatched-crash:component:worker'), undefined, 'a watchdog watches it');
});

test('a repaired component is a sensitivity point on its watchdog’s interval', async () => {
  const parts = design({ instances: [repairedWorker(), instance('monitor')], watchdogs: [watchdog([repairingWatch()])] });
  const finding = byId(await findingsOf(parts), 'repair-time:component:worker');
  assert.equal(finding.kind, 'sensitivity');
  assert.equal(finding.text, estimated('worker takes 1,400 ms to repair: 400 ms to detect and 1,000 ms to start. Detection depends on monitor\'s interval and timeout.'));
  assert.deepEqual(finding.target, workerNode);
  assert.deepEqual(finding.remedy, { label: 'Set the interval of monitor', kind: 'property', target: monitorNode, field: 'intervalMs' });
});

test('restarts of a serving component are a risk that leads to the timeout', async () => {
  const parts = design({ instances: [repairedWorker(), instance('monitor')], watchdogs: [watchdog([repairingWatch({ unnecessaryRestarts: 4 })])] });
  const finding = byId(await findingsOf(parts), 'unnecessary-restarts:watch:monitor:worker');
  assert.equal(finding.kind, 'risk');
  assert.equal(finding.text, estimated('monitor restarted worker 4 times while it was serving. Its timeout is 200 ms.'));
  assert.deepEqual(finding.remedy, { label: 'Set the timeout of monitor', kind: 'property', target: monitorNode, field: 'timeoutMs' });
});

test('answering pings is a tradeoff point from 10% of a component’s time', async () => {
  const answering = share => design({
    instances: [repairedWorker(), instance('monitor')].map(entry => (entry.id === 'worker' ? { ...entry, monitoring: { pingsAnswered: 480, share: mean(share) } } : entry)),
    watchdogs: [watchdog([repairingWatch()])],
  });
  const finding = byId(await findingsOf(answering(0.12)), 'monitoring-load:component:worker');
  assert.equal(finding.kind, 'tradeoff');
  assert.equal(finding.text, estimated('Answering pings takes 12% of worker\'s time. A longer interval lowers this and lengthens the time to repair.'));
  assert.deepEqual(finding.target, workerNode);
  assert.deepEqual(finding.remedy, { label: 'Set the interval of monitor', kind: 'property', target: monitorNode, field: 'intervalMs' });
  assert.ok(byId(await findingsOf(answering(0.1)), 'monitoring-load:component:worker'), 'present at exactly 10%');
  assert.equal(byId(await findingsOf(answering(0.09)), 'monitoring-load:component:worker'), undefined, 'absent at 9%');
});

test('monitoring messages are a tradeoff point from 10% of a link', async () => {
  const onLink = share => design({ instances: [repairedWorker(), instance('monitor')],
    watchdogs: [watchdog([repairingWatch()], { busiestLink: { id: 'backbone', share } })] });
  const finding = byId(await findingsOf(onLink(0.15)), 'monitoring-load:link:backbone');
  assert.equal(finding.kind, 'tradeoff');
  assert.equal(finding.text, estimated('monitor\'s monitoring messages use 15% of backbone. A longer interval lowers this and lengthens the time to repair.'));
  assert.deepEqual(finding.target, { view: { kind: 'deployment' }, kind: 'edge', id: 'network-link:backbone' });
  assert.deepEqual(finding.remedy, { label: 'Set the interval of monitor', kind: 'property', target: monitorNode, field: 'intervalMs' });
  assert.equal(byId(await findingsOf(onLink(0.09)), 'monitoring-load:link:backbone'), undefined, 'absent at 9%');
});

test('every failure detected inside the computed range and repaired is a nonrisk', async () => {
  const detecting = (watchRest, availabilityRest = {}) => design({
    instances: [repairedWorker({ unnecessaryRestarts: 0, ...availabilityRest }), instance('monitor')],
    watchdogs: [watchdog([repairingWatch({ wrongSuspicions: 0, unnecessaryRestarts: 0, detection: duration(6, 600, 300, 900), ...watchRest })])],
  });
  const finding = byId(await findingsOf(detecting({})), 'detected:watch:monitor:worker');
  assert.equal(finding.kind, 'nonrisk');
  assert.equal(finding.text, estimated('monitor detected all 6 failures of worker within 900 ms.'));
  assert.deepEqual(finding.target, workerNode);
  assert.equal(finding.remedy, undefined);
  const absent = async (parts, reason) => assert.equal(byId(await findingsOf(parts), 'detected:watch:monitor:worker'), undefined, reason);
  await absent(detecting({ unnecessaryRestarts: 1 }), 'an unnecessary restart');
  await absent(detecting({ detection: duration(6, 600, 300, 1300) }), 'a detection longer than the computed 1,200 ms');
  await absent(detecting({ detected: 5 }), 'a failure not detected');
  await absent(detecting({}, { openOutages: 1 }), 'an outage still open');
});

test('arrivals rejected while a component was down are a risk and count among its rejections', async () => {
  const { timeRows } = await findingsModule;
  const parts = design({ instances: [repairedWorker(), instance('monitor')], watchdogs: [watchdog([repairingWatch()])] });
  const finding = byId(await findingsOf(parts), 'component-down:component:worker');
  assert.equal(finding.kind, 'risk');
  assert.equal(finding.text, estimated('12 arrivals at worker were rejected because worker had crashed or was starting.'));
  const row = timeRows(parts.result, parts.inspection).find(entry => entry.id === 'worker');
  assert.deepEqual(row.rejectedBy, { queueFull: 0, hostDown: 0, noHandler: 0, componentDown: 12 });
});

test('overlay rows show uptime and repair on a component and detections on a watchdog', async () => {
  const { availabilityRows, watchRows } = await availabilityModule;
  const { availabilityResultText, watchdogResultText } = await overlaysModule;
  const { result, inspection } = design({ instances: [repairedWorker(), instance('monitor')], watchdogs: [watchdog([repairingWatch({ unnecessaryRestarts: 2 })])] });
  assert.equal(availabilityResultText(availabilityRows(result, inspection)[0]), 'up 95% · repaired in 1,400 ms');
  assert.equal(watchdogResultText(watchRows(result, inspection)), '6 detected · 2 unnecessary restarts');
});

test('nothing measured reads as nothing', async () => {
  const { availabilityRows, watchRows } = await availabilityModule;
  const { availabilityResultText, watchdogResultText } = await overlaysModule;
  // A run shorter than the first interval: the worker can crash and never did, the monitor sent no check, and the
  // watchdog `idle` watches no component. The second worker measured no uptime at all.
  const parts = design({
    copies: ['worker-2'],
    instances: [
      instance('worker', { availability: availability() }),
      instance('worker-2', { availability: availability({ uptime: unmeasured }) }),
      instance('monitor'),
    ],
    watchdogs: [watchdog([watch(), watch({ component: 'worker-2' })]), watchdog([], { id: 'idle' })],
  });
  const rows = availabilityRows(parts.result, parts.inspection);
  const watches = watchRows(parts.result, parts.inspection);
  assertNoInvalidNumbers({ rows, watches });
  assert.deepEqual(rows.map(row => [row.uptime, row.failures, row.repairMs, row.detectMs, row.startupMs, row.hostWaitMs]), [[1, 0, null, null, null, null]]);
  assert.deepEqual(watches.map(row => [row.watchdog, row.detected, row.detection, row.checksSent]), [['monitor', 0, { mean: null, min: null, max: null }, 0]]);
  const findings = await findingsOf(parts);
  assertNoInvalidNumbers(findings);
  assert.deepEqual(findings.filter(finding => availabilityRules.has(finding.id.split(':')[0])), []);
  assert.equal(availabilityResultText(rows[0]), null);
  assert.equal(watchdogResultText(watches), null);
  assert.equal(watchdogResultText([]), null, 'a watchdog that watches nothing');
});

test('a band places each interval and mark as a share of the run', async () => {
  const { timelineBands } = await timelineModule;
  const timeline = {
    horizonMs: 1000, omitted: 0,
    rows: [
      { id: 'worker', role: 'component', intervals: [
        { state: 'serving', fromMs: 0, toMs: 400 }, { state: 'failed', fromMs: 400, toMs: 500 },
        { state: 'starting', fromMs: 500, toMs: 600 }, { state: 'serving', fromMs: 600, toMs: 1000 }] },
      { id: 'monitor', role: 'watchdog', intervals: [{ state: 'serving', fromMs: 0, toMs: 1000 }] },
    ],
    marks: [{ timeMs: 500, watchdog: 'monitor', component: 'worker', kind: 'restart' }],
  };
  const bands = timelineBands(timeline);
  assert.equal(bands.omitted, 0);
  const [worker, monitor] = bands.rows;
  assert.deepEqual([worker.id, worker.role, monitor.id, monitor.role], ['worker', 'component', 'monitor', 'watchdog']);
  assert.deepEqual(worker.segments.map(({ state, start, width, fromMs, toMs }) => [state, start, width, fromMs, toMs]), [
    ['serving', 0, 0.4, 0, 400], ['failed', 0.4, 0.1, 400, 500], ['starting', 0.5, 0.1, 500, 600], ['serving', 0.6, 0.4, 600, 1000]]);
  assert.deepEqual(worker.marks, [{ at: 0.5, kind: 'restart', watchdog: 'monitor', timeMs: 500 }]);
  assert.deepEqual(monitor.marks, []);
});

test('the band is cut off legibly', async () => {
  const { timelineBands } = await timelineModule;
  // 500 intervals of 2 ms alternate serving and failed; the engine already left out 7 more.
  const intervals = Array.from({ length: 500 }, (_, index) => ({ state: index % 2 ? 'failed' : 'serving', fromMs: index * 2, toMs: index * 2 + 2 }));
  const timeline = {
    horizonMs: 1000, omitted: 7, rows: [{ id: 'worker', role: 'component', intervals }],
    marks: [{ timeMs: 100, watchdog: 'monitor', component: 'worker', kind: 'restart' }, { timeMs: 500, watchdog: 'monitor', component: 'worker', kind: 'restart' }],
  };
  const bands = timelineBands(timeline, 60);
  const [worker] = bands.rows;
  assert.equal(worker.segments.length, 60);
  assert.deepEqual(worker.segments.at(-1), { state: 'failed', start: 0.118, width: 0.002, fromMs: 118, toMs: 120 });
  assert.equal(bands.omitted, 440 + 7);
  assert.deepEqual(worker.marks.map(mark => mark.timeMs), [100], 'a mark after the last shown interval is left out with it');
  assert.equal(timelineBands(timeline).rows[0].segments.length, 60, 'the default limit is 60');
});

test('a timeline without a run length places nothing at NaN', async () => {
  const { timelineBands } = await timelineModule;
  const bands = timelineBands({ horizonMs: 0, omitted: 0, rows: [{ id: 'worker', role: 'component', intervals: [{ state: 'serving', fromMs: 0, toMs: 0 }] }],
    marks: [{ timeMs: 0, watchdog: 'monitor', component: 'worker', kind: 'suspect' }] });
  assertNoInvalidNumbers(bands);
});

test('a pool with a warm spare reports its takeovers on the component row and its overlay', async () => {
  const { availabilityRows } = await availabilityModule;
  const { availabilityResultText } = await overlaysModule;
  const spares = { takeovers: 4, gap: duration(4, 1310), missed: 1 };
  const parts = design({ copies: ['spare'], instances: [repairedWorker(), instance('spare', { availability: availability() }), instance('monitor')],
    pools: [{ members: ['worker', 'spare'], anyServing: mean(0.97), spares }] });
  parts.inspection.model.instances.find(member => member.id === 'spare').standby = true;
  const [row] = availabilityRows(parts.result, parts.inspection);
  assert.deepEqual({ replicas: row.replicas, spareCount: row.spareCount, spares: row.spares }, { replicas: 2, spareCount: 1, spares });
  assert.equal(availabilityResultText(row), 'up 98% · repaired in 1,400 ms · takeover in 1,310 ms');
});
