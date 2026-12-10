// Comparing versions of a design: the rule for clear differences, the rows by quality attribute, the sentence per
// version, and the kept comparison runs. Results are built by hand so every expected number is checkable.
const assert = require('node:assert/strict');
const test = require('node:test');

const comparisonModule = import('../../js/architecture-studio/version-comparison.mjs');
const runsModule = import('../../js/architecture-studio/comparison-runs.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');

/** A run-to-run estimate; without bounds it is an estimate with no interval. */
const estimate = (mean, low = null, high = null, n = 8) => ({ n, mean, low, high });
const exactly = value => ({ n: 1, mean: value, low: value, high: value });
const duration = (meanMs, rest = {}) => ({ n: 100, minMs: meanMs, maxMs: meanMs, meanMs, rangeMs: 0, jitterMs: 0, p95Ms: meanMs, ...rest });

/** A simulated workload; `exact` fills every estimate with its own value, as a run without randomness does. */
function simulatedWorkload(id, parts = {}) {
  const { arrivals = 100, eligible = arrivals, onTime = eligible, meanMs = 50, p95Ms = meanMs, completions = 100, lost = 0 } = parts;
  const share = eligible ? onTime / eligible : null;
  return {
    id, arrivals, observed: arrivals, unobserved: 0, duplicates: 0, eligible, onTime, rightCensored: 0,
    deadlineProbability: parts.deadlineProbability ?? (share === null ? estimate(null, null, null, 0) : exactly(share)),
    latency: completions ? duration(meanMs, { n: completions, p95Ms }) : { n: 0, minMs: null, maxMs: null, meanMs: null, rangeMs: null, jitterMs: null, p95Ms: null },
    availability: parts.availability ?? exactly(1),
    mttfMs: estimate(null, null, null, 0), firstFailures: 0, censoredFirstFailures: 0, mttrMs: null, repairs: 0, censoredRepairs: 0,
    throughputPerSecond: parts.throughputPerSecond ?? exactly(10),
    lost, pending: 0,
    ...(parts.meanLatency ? { meanLatency: parts.meanLatency } : {}),
    ...(parts.observations ? { observations: parts.observations } : {}),
  };
}

const instance = (id, rest = {}) => ({
  id, admitted: 10, execution: duration(10), waiting: duration(0), occupied: duration(10), blocked: duration(0), blockedBy: [],
  occupancy: exactly(0.5), waitingAtEnd: exactly(0), rejected: 0, rejectedBy: { queueFull: 0, hostDown: 0, noHandler: 0 }, aborted: 0, ...rest,
});
const simulatedHost = (id, utilization = exactly(0.5)) => ({ id, availability: exactly(1), energyJ: exactly(100), observedWindowEnergyJ: exactly(100), utilization });

function result({ stochastic = false, runs = 1, workloads, instances = [instance('worker')], hosts = [simulatedHost('device')], energyJ = exactly(1000), watchdogs }) {
  return {
    experiment: { horizonMs: 1000, replications: runs, seed: 1 }, stochastic,
    exact: { handlers: [], hosts: [] },
    simulated: {
      sampling: stochastic ? 'stochastic' : 'deterministic', energyJ, observedWindowEnergyJ: energyJ, hosts, instances,
      connectors: [], workloads, ...(watchdogs ? { watchdogs } : {}),
    },
    trace: [{ timeMs: 0, event: 'arrival', subject: 'checkout', request: 'r1', detail: '' }], traceTruncated: false,
    executionSequences: { samples: [], truncated: false, participants: {} }, processedEvents: 1,
  };
}

const definition = (id, rest = {}) => ({
  id, target: 'worker.take', completion: 'worker.done', schedule: 'periodic', startMs: 0, intervalMs: 10, untilMs: null, deadlineMs: 100, ...rest,
});
const inspection = (hosts = [{ id: 'device', slots: 1 }]) => ({ model: { hosts } });
const entry = (name, parts) => ({ name, design: { workloads: [definition('checkout')] }, inspection: inspection(), ...parts });

const group = (table, id) => table.groups.find(candidate => candidate.id === id);
const row = (table, groupId, label) => group(table, groupId)?.rows.find(candidate => candidate.label === label);
const rowLabels = (table, groupId) => group(table, groupId).rows.map(candidate => candidate.label);
const cell = (table, groupId, label, index = 1) => row(table, groupId, label).cells[index];
const judgements = table => table.groups.flatMap(({ id, rows }) => rows.map(({ label, direction, cells }) => ({ id, label, direction, cells })));

/** Every number in a value is null or finite, and no text reads NaN, Infinity or undefined. */
function assertNoInvalidNumbers(value, path = 'value') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is finite`);
  else if (typeof value === 'string') assert.doesNotMatch(value, /NaN|Infinity|undefined/, `${path} reads as a sentence`);
  else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) assertNoInvalidNumbers(item, `${path}.${key}`);
}

test('exact results compare exactly', async () => {
  const { judgeDifference } = await comparisonModule;
  const exact = value => ({ value, exact: true });
  assert.equal(judgeDifference(exact(0.5), exact(0.5 * (1 + 1e-12)), 'higher'), 'same', 'a rounding error is the same');
  assert.equal(judgeDifference(exact(1), exact(1 + 2e-9), 'higher'), 'better', 'more than 1e-9 relative is a difference');
  assert.equal(judgeDifference(exact(0), exact(0), 'lower'), 'same');
  assert.equal(judgeDifference(exact(412), exact(96), 'lower'), 'better');
  assert.equal(judgeDifference(exact(412), exact(96), 'higher'), 'worse');
  assert.equal(judgeDifference(exact(412), exact(96), null), null, 'a row without a direction is not judged at all');
  assert.equal(judgeDifference(exact(null), exact(96), 'lower'), null, 'a missing value is not judged at all');
  assert.equal(judgeDifference(exact(412), { value: undefined, exact: true }, 'lower'), null);
});

test('overlapping intervals are no clear difference', async () => {
  const { judgeDifference } = await comparisonModule;
  const reference = { value: 0.7, low: 0.6, high: 0.8, exact: false };
  const side = (value, low, high) => ({ value, low, high, exact: false });
  assert.equal(judgeDifference(reference, side(0.78, 0.7, 0.85), 'higher'), 'unclear');
  assert.equal(judgeDifference(reference, side(0.95, 0.9, 0.99), 'higher'), 'better');
  assert.equal(judgeDifference(reference, side(0.95, 0.9, 0.99), 'lower'), 'worse');
  assert.equal(judgeDifference(reference, side(0.9, 0.8, 0.95), 'higher'), 'unclear', 'touching bounds are not separate');
  assert.equal(judgeDifference(reference, side(0.5, 0.4, 0.59), 'higher'), 'worse');
  assert.equal(judgeDifference(reference, { value: 0.9, exact: true }, 'higher'), 'better', 'an exact side is its own interval');
  assert.equal(judgeDifference(reference, { value: 0.8, exact: true }, 'higher'), 'unclear', 'an exact side on a bound touches it');
});

test('a stochastic side without an interval is not judged', async () => {
  const { judgeDifference } = await comparisonModule;
  const withInterval = { value: 0.7, low: 0.6, high: 0.8, exact: false };
  assert.equal(judgeDifference(withInterval, { value: 0.99, exact: false }, 'higher'), 'not-judged');
  assert.equal(judgeDifference({ value: 0.2, low: null, high: null, exact: false }, withInterval, 'higher'), 'not-judged');
  assert.equal(judgeDifference({ value: 0.2, exact: true }, { value: 0.99, low: 0.98, high: null, exact: false }, 'higher'), 'not-judged');
});

test('identical deterministic versions are the same on every row', async () => {
  const { comparisonTable } = await comparisonModule;
  const main = entry('main', { result: result({ workloads: [simulatedWorkload('checkout', { onTime: 90 })] }) });
  const table = comparisonTable([main, { ...structuredClone(main), name: 'copy' }]);
  const directed = judgements(table).filter(({ direction }) => direction);
  assert.ok(directed.length >= 10, 'every quality attribute group has directed rows');
  for (const { id, label, cells } of directed) {
    assert.equal(cells[1].judgement, 'same', `${id} ${label} is the same`);
    assert.equal(cells[1].change, null, `${id} ${label} has no change`);
  }
  assert.equal(cell(table, 'performance:checkout', 'Verdict').judgement, null, 'the verdict has no direction');
});

/** Random arrivals about every 50 ms for 2 s into a 5 ms worker on one lane, 8 runs. */
function poissonDesign() {
  return {
    version: 1, title: 'Random arrivals',
    types: [{ id: 'Work', inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'done', event: 'Item' }],
      handlers: [{ input: 'take', outcomes: [{ emit: ['done'], durationMs: 5, probability: 1 }] }] }],
    hosts: [{ id: 'device', slots: 1, mttfMs: null, mttrMs: null, idleW: 1, activeW: 2, downW: 0 }],
    instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 1000 }], connections: [],
    workloads: [definition('calls', { schedule: 'poisson', intervalMs: 50, untilMs: 2000, deadlineMs: 40 })],
    experiment: { horizonMs: 3000, replications: 8, seed: 3 },
  };
}

test('a host nobody uses makes no clear difference', async () => {
  const { analyzeArchitecture, inspectArchitecture, validateArchitecture } = await engine;
  const { comparisonTable } = await comparisonModule;
  const main = poissonDesign();
  const spare = structuredClone(main);
  spare.hosts.push({ id: 'spare', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
  const entries = [['main', main], ['spare', spare]].map(([name, design]) => {
    assert.deepEqual(validateArchitecture(design, { forRun: true }), [], `${name} is valid`);
    return { name, design, inspection: inspectArchitecture(design), result: analyzeArchitecture(design) };
  });
  assert.equal(entries[0].result.stochastic, true);
  assert.deepEqual(entries[1].result.simulated.workloads, entries[0].result.simulated.workloads, 'the shared sources drew the same numbers');

  const table = comparisonTable(entries);
  for (const { id, label, cells } of judgements(table).filter(({ id: groupId }) => groupId !== 'resource-use')) {
    if (cells[1].judgement === null) continue;
    assert.ok(['unclear', 'not-judged'].includes(cells[1].judgement), `${id} ${label} reads ${cells[1].judgement}`);
  }
  assert.ok(judgements(table).some(({ cells }) => cells[1].judgement === 'unclear'), 'some measure has overlapping intervals');
  const hosts = cell(table, 'resource-use', 'Hosts');
  assert.deepEqual([hosts.display, hosts.change, hosts.judgement], ['2', '1 more', 'worse']);
});

/** The spec's sketch: main misses its 95% target; replicated and watched meet it with more occurrences and energy. */
function sketch() {
  const checkout = { checkout: definition('checkout', { onTimeTarget: 0.95 }) };
  const version = (name, { onTime, meanMs, p95Ms, energy, occurrences, utilization }) => entry(name, {
    design: { workloads: [checkout.checkout] },
    result: result({
      workloads: [simulatedWorkload('checkout', { onTime, meanMs, p95Ms })],
      instances: Array.from({ length: occurrences }, (_, index) => instance(`worker-${index + 1}`)),
      hosts: [simulatedHost('device', exactly(utilization))], energyJ: exactly(energy),
    }),
  });
  return [
    version('main', { onTime: 71, meanMs: 412, p95Ms: 900, energy: 1840, occurrences: 4, utilization: 0.9 }),
    version('replicated', { onTime: 99, meanMs: 96, p95Ms: 200, energy: 2610, occurrences: 6, utilization: 0.4 }),
    version('watched', { onTime: 99, meanMs: 101, p95Ms: 210, energy: 2655, occurrences: 7, utilization: 0.41 }),
  ];
}

test('the example table', async () => {
  const { comparisonTable, versionSentence } = await comparisonModule;
  const table = comparisonTable(sketch());
  assert.deepEqual(table.groups.map(({ id, label }) => [id, label]),
    [['performance:checkout', 'Performance · checkout'], ['availability', 'Availability'], ['resource-use', 'Resource use']]);
  assert.deepEqual(row(table, 'performance:checkout', 'Verdict').cells.map(({ display }) => display), ['Deadline missed', 'Deadline met', 'Deadline met']);

  const onTime = cell(table, 'performance:checkout', 'On-time share');
  assert.deepEqual([onTime.display, onTime.change, onTime.judgement], ['99%', '28 points more', 'better']);
  assert.equal(cell(table, 'performance:checkout', 'On-time share', 0).display, '71%');
  const latency = cell(table, 'performance:checkout', 'Mean latency', 2);
  assert.deepEqual([latency.display, latency.change, latency.judgement], ['101 ms', '311 ms less', 'better']);
  const occurrences = cell(table, 'resource-use', 'Component occurrences');
  assert.deepEqual([occurrences.display, occurrences.change, occurrences.judgement], ['6', '2 more', 'worse']);
  const energy = cell(table, 'resource-use', 'Mean energy');
  assert.deepEqual([energy.display, energy.change, energy.judgement], ['2,610 J', '770 J more', 'worse']);
  assert.equal(cell(table, 'resource-use', 'Mean energy', 0).display, '1,840 J');
  assert.equal(cell(table, 'resource-use', 'Utilization of the busiest host').display, '40% (device)');
  assert.deepEqual(row(table, 'performance:checkout', 'On-time share').cells[0], { display: '71%', change: null, judgement: null }, 'the reference has no change');

  assert.equal(versionSentence(table, 1, 'replicated'),
    'replicated: better on 4 measures, worse on 2, the same on 6. Worse: component occurrences, mean energy.');
  assert.match(versionSentence(table, 2, 'watched'), /^watched: better on /);
});

test('the words for judgements name the runs and carry a mark', async () => {
  const { judgementText } = await comparisonModule;
  assert.deepEqual(judgementText('better', 8), { words: 'better', mark: '✓' });
  assert.deepEqual(judgementText('worse', 8), { words: 'worse', mark: '✗' });
  assert.deepEqual(judgementText('same', 8), { words: 'the same', mark: '=' });
  assert.deepEqual(judgementText('unclear', 8), { words: 'no clear difference in 8 runs', mark: null });
  assert.deepEqual(judgementText('unclear', 1), { words: 'no clear difference in 1 run', mark: null });
  assert.deepEqual(judgementText('not-judged', 8), { words: 'not judged', mark: null });
  assert.equal(judgementText(null, 8), null);
});

/** Two stochastic versions of one workload, the second with lower latency and fewer lost requests. */
function stochasticPair(first = {}, second = {}) {
  const workload = parts => simulatedWorkload('checkout', {
    completions: 10, deadlineProbability: estimate(0.9, 0.85, 0.95), availability: estimate(0.99, 0.98, 1), throughputPerSecond: estimate(10, 9, 11), ...parts,
  });
  const version = (name, parts) => entry(name, { result: result({ stochastic: true, runs: 8, workloads: [workload(parts)],
    hosts: [simulatedHost('device', estimate(0.5, 0.4, 0.6))], energyJ: estimate(1000, 900, 1100) }) });
  return [version('main', { meanMs: 412, lost: 4, ...first }), version('faster', { meanMs: 96, lost: 2, ...second })];
}

test('mean latency is judged once it has a per-run estimate', async () => {
  const { comparisonTable } = await comparisonModule;
  const without = cell(comparisonTable(stochasticPair()), 'performance:checkout', 'Mean latency');
  assert.deepEqual([without.display, without.change, without.judgement], ['96 ms', '316 ms less', 'not-judged']);
  const table = comparisonTable(stochasticPair({ meanLatency: estimate(412, 380, 440) }, { meanLatency: estimate(96, 90, 104) }));
  assert.equal(cell(table, 'performance:checkout', 'Mean latency').judgement, 'better');
  assert.equal(table.runs, 8);
});

test('a stochastic count is not judged', async () => {
  const { comparisonTable, versionSentence } = await comparisonModule;
  const table = comparisonTable(stochasticPair({ meanLatency: estimate(412, 380, 440) }, { meanLatency: estimate(96, 90, 104) }));
  const lost = cell(table, 'performance:checkout', 'Requests lost');
  assert.deepEqual([lost.display, lost.change, lost.judgement], ['2', '2 less', 'not-judged']);
  // The other count without an interval, arrivals rejected while down, is 0 in both and not judged either.
  assert.equal(cell(table, 'availability', 'Arrivals rejected because a host or component was down').judgement, 'not-judged');
  assert.equal(versionSentence(table, 1, 'faster'), 'faster: better on 1 measure, no clear difference on 5, the same on 3, not judged on 2.');
});

test('missing, redefined and empty workloads read as text', async () => {
  const { comparisonTable, versionSentence } = await comparisonModule;
  const main = entry('main', {
    design: { workloads: [definition('checkout'), definition('refund')] },
    result: result({ workloads: [simulatedWorkload('checkout'), simulatedWorkload('refund')] }),
  });
  const other = entry('other', {
    design: { workloads: [definition('checkout', { intervalMs: 5, deadlineMs: 80, requestClass: 'gold' }), definition('nightly', { schedule: 'once', intervalMs: null })] },
    result: result({ workloads: [simulatedWorkload('checkout'), simulatedWorkload('nightly', { arrivals: 0, completions: 0 })] }),
  });
  const table = comparisonTable([main, other]);
  assert.deepEqual(table.groups.map(({ id }) => id), ['performance:checkout', 'performance:refund', 'performance:nightly', 'availability', 'resource-use']);
  assert.deepEqual(group(table, 'performance:checkout').notes, [null, 'Defined differently: arrival rate, deadline and request class.']);
  assert.deepEqual(group(table, 'performance:refund').notes, [null, 'Not in this version']);
  assert.deepEqual(group(table, 'performance:nightly').notes, ['Not in this version', null]);
  for (const { cells } of group(table, 'performance:refund').rows) assert.deepEqual(cells[1], { display: 'Not in this version', change: null, judgement: null });
  for (const { cells } of group(table, 'performance:nightly').rows) {
    assert.equal(cells[0].display, 'Not in this version');
    assert.equal(cells[1].judgement, null, 'nothing to compare with');
  }
  assert.equal(cell(table, 'performance:nightly', 'On-time share', 1).display, 'Unavailable', 'no arrival, no share');
  assert.equal(cell(table, 'performance:nightly', 'Mean latency', 1).display, 'Unavailable');
  assert.equal(cell(table, 'availability', 'Readiness of refund').display, 'Not in this version');
  assertNoInvalidNumbers(table);
  assertNoInvalidNumbers(versionSentence(table, 1, 'other'));
});

test('the fields of a redefined workload are named in the words of the editor', async () => {
  const { workloadDifferences } = await comparisonModule;
  const reference = definition('checkout', { observations: [{ id: 'display', output: 'worker.done' }] });
  assert.deepEqual(workloadDifferences(reference, structuredClone(reference)), []);
  assert.deepEqual(workloadDifferences(reference, { ...reference, onTimeTarget: 1 }), [], 'an omitted target means every request');
  assert.deepEqual(workloadDifferences(reference, {
    ...reference, schedule: 'poisson', intervalMs: 20, startMs: 5, untilMs: 900, target: 'other.take', completion: 'other.done',
    deadlineMs: 50, onTimeTarget: 0.9, requestClass: 'gold', assertions: [{ output: 'worker.done', count: 1 }], observations: [],
  }), ['arrival pattern', 'arrival rate', 'start time', 'end time', 'entry point', 'completion output', 'deadline', 'on-time target',
    'request class', 'output checks', 'output milestones']);
});

test('an arrival mix and a completion type are named as workload changes', async () => {
  const { workloadDifferences } = await comparisonModule;
  const reference = definition('uploads');
  const mix = [{ event: 'SmallUpload', share: 0.8 }, { event: 'LargeUpload', share: 0.2 }];
  assert.deepEqual(workloadDifferences(reference, { ...reference, mix, completionEvent: 'Stored' }), ['arrival mix', 'completion type']);
  assert.deepEqual(workloadDifferences({ ...reference, mix }, { ...reference, mix: [mix[0], { ...mix[1], share: 0.25 }] }), ['arrival mix']);
  assert.deepEqual(workloadDifferences({ ...reference, mix }, { ...reference, mix: structuredClone(mix) }), []);
});

test('watchdog rows appear only with their fields', async () => {
  const { comparisonTable } = await comparisonModule;
  const plain = comparisonTable(sketch().slice(0, 2));
  for (const label of ['Lowest component uptime', 'Longest mean time to repair']) assert.equal(row(plain, 'availability', label), undefined, `${label} is left out`);
  assert.equal(row(plain, 'resource-use', 'Monitoring messages per second'), undefined);

  const [main, watched] = sketch();
  const worker = instance('worker', {
    rejectedBy: { queueFull: 0, hostDown: 1, noHandler: 0, componentDown: 3 }, rejected: 4,
    availability: { uptime: { n: 4, mean: 0.97, low: 0.95, high: 0.99 }, repair: { meanMs: 1300 } },
  });
  watched.result.simulated.instances = [worker, instance('backup', { availability: { uptime: exactly(0.999), repair: { meanMs: 200 } } })];
  watched.result.simulated.watchdogs = [{ id: 'dog', messagesPerSecond: exactly(2) }, { id: 'pup', messagesPerSecond: exactly(0.5) }];
  const table = comparisonTable([main, watched]);
  assert.deepEqual(rowLabels(table, 'availability'),
    ['Readiness of checkout', 'Arrivals rejected because a host or component was down', 'Lowest component uptime', 'Longest mean time to repair']);
  assert.equal(cell(table, 'availability', 'Lowest component uptime').display, '97% (worker)');
  assert.equal(cell(table, 'availability', 'Lowest component uptime', 0).display, 'Unavailable', 'the reference did not measure it');
  assert.equal(cell(table, 'availability', 'Longest mean time to repair').display, '1,300 ms');
  assert.equal(cell(table, 'availability', 'Arrivals rejected because a host or component was down').display, '4');
  assert.equal(cell(table, 'resource-use', 'Monitoring messages per second').display, '2.5 messages/s');

  watched.result.simulated.watchdogs = [{ id: 'dog', messagesPerSecond: exactly(0) }];
  assert.equal(row(comparisonTable([main, watched]), 'resource-use', 'Monitoring messages per second'), undefined, 'no message anywhere, no row');
});

test('output milestones line up by id', async () => {
  const { comparisonTable } = await comparisonModule;
  const milestone = (id, onTime, eligible = 10) => ({
    id, output: `worker.${id}`, deadlineMs: 100, offered: eligible, applicable: eligible, observed: eligible, duplicates: 0, eligible, onTime,
    late: eligible - onTime, missing: 0, censored: 0, earlyObservations: 0, deadlineProbability: exactly(onTime / eligible), latency: duration(10), latencyDistribution: [],
  });
  const main = entry('main', { result: result({ workloads: [simulatedWorkload('checkout', { observations: [milestone('display', 3), milestone('confirmed', 10)] })] }) });
  const other = entry('other', { result: result({ workloads: [simulatedWorkload('checkout', { observations: [milestone('audit', 5), milestone('display', 10)] })] }) });
  const table = comparisonTable([main, other]);
  const labels = rowLabels(table, 'performance:checkout').filter(label => label.startsWith('On time at'));
  assert.deepEqual(labels, ['On time at display', 'On time at confirmed', 'On time at audit']);
  const display = row(table, 'performance:checkout', 'On time at display').cells;
  assert.deepEqual([display[0].display, display[1].display, display[1].change, display[1].judgement], ['30%', '100%', '70 points more', 'better']);
  assert.deepEqual(row(table, 'performance:checkout', 'On time at confirmed').cells.map(({ display: text }) => text), ['100%', 'Not in this version']);
  assert.deepEqual(row(table, 'performance:checkout', 'On time at audit').cells.map(({ display: text }) => text), ['Not in this version', '50%']);
});

/** main and other of the sketch with on-time shares of `before` and `after` out of 1,000 eligible requests. */
function onTimeShares(before, after) {
  const [main, other] = sketch();
  for (const [version, onTime] of [[main, before], [other, after]]) {
    Object.assign(version.result.simulated.workloads[0], { onTime, eligible: 1000, deadlineProbability: exactly(onTime / 1000) });
  }
  return [main, other];
}

test('a difference too small to show in whole units still says which way it goes', async () => {
  const { comparisonTable } = await comparisonModule;
  // 70.4% and 70.6% read 70% and 71%: the values already differ, and the change is under a point.
  const onTime = cell(comparisonTable(onTimeShares(704, 706)), 'performance:checkout', 'On-time share');
  assert.deepEqual([onTime.display, onTime.change, onTime.judgement], ['71%', 'less than 1 point more', 'better']);
});

test('two different values that would read the same get decimals until they differ', async () => {
  const { comparisonTable } = await comparisonModule;
  const share = comparisonTable(onTimeShares(990, 993));
  assert.deepEqual(row(share, 'performance:checkout', 'On-time share').cells.map(({ display, change }) => [display, change]),
    [['99%', null], ['99.3%', '0.3 points more']], 'a percentage gains decimals of a point');

  const [main, other] = sketch();
  main.result.simulated.energyJ = exactly(1.46);
  other.result.simulated.energyJ = exactly(1.54);
  main.result.simulated.workloads[0].latency.meanMs = 412.3;
  other.result.simulated.workloads[0].latency.meanMs = 412.34;
  const table = comparisonTable([main, other]);
  assert.deepEqual(row(table, 'resource-use', 'Mean energy').cells.map(({ display, change, judgement }) => [display, change, judgement]),
    [['1.46 J', null, null], ['1.54 J', '0.08 J more', 'worse']], 'one decimal more tells 1.46 J from 1.54 J');
  assert.deepEqual(row(table, 'performance:checkout', 'Mean latency').cells.map(({ display, change }) => [display, change]),
    [['412.3 ms', null], ['412.34 ms', '0.04 ms more']], 'two decimals more tell 412.3 ms from 412.34 ms');
});

test('a difference that still reads the same at three decimals is less than 0.001 in the row’s unit', async () => {
  const { comparisonTable } = await comparisonModule;
  const [main, other] = sketch();
  main.result.simulated.energyJ = exactly(1.5);
  other.result.simulated.energyJ = exactly(1.5004);
  main.result.simulated.workloads[0].latency.meanMs = 412;
  other.result.simulated.workloads[0].latency.meanMs = 411.9998;
  const table = comparisonTable([main, other]);
  const energy = cell(table, 'resource-use', 'Mean energy');
  assert.deepEqual([energy.display, energy.change, energy.judgement], ['1.5 J', 'less than 0.001 J more', 'worse']);
  assert.equal(cell(table, 'resource-use', 'Mean energy', 0).display, '1.5 J');
  const latency = cell(table, 'performance:checkout', 'Mean latency');
  assert.deepEqual([latency.display, latency.change, latency.judgement], ['412 ms', 'less than 0.001 ms less', 'better']);
  const share = cell(comparisonTable(onTimeShares(990, 990.0001)), 'performance:checkout', 'On-time share');
  assert.deepEqual([share.display, share.change], ['99%', 'less than 0.001 points more']);
});

test('a version with no judged measure says so', async () => {
  const { comparisonTable, versionSentence } = await comparisonModule;
  const main = entry('main', { result: result({ workloads: [simulatedWorkload('checkout')] }) });
  const other = entry('other', { design: { workloads: [] }, inspection: inspection([]),
    result: result({ workloads: [], instances: [], hosts: [], energyJ: estimate(null, null, null, 0) }) });
  const table = comparisonTable([main, other]);
  // Hosts, lanes and occurrences are structural and still compare; only a design with nothing measured has no measure.
  assert.match(versionSentence(table, 1, 'other'), /^other: better on 3 measures, the same on 1\.$/);
  const empty = comparisonTable([other, { ...structuredClone(other), name: 'empty' }]);
  for (const target of empty.groups.flatMap(({ rows }) => rows)) target.cells[1].judgement = null;
  assert.equal(versionSentence(empty, 1, 'empty'), 'empty: no measure to compare.');
});

test('the reference is the open version\'s from, else the first', async () => {
  const { comparisonReference } = await comparisonModule;
  const versions = [{ name: 'main', design: {} }, { name: 'fast', from: 'main', design: {} }, { name: 'faster', from: 'fast', design: {} }];
  assert.equal(comparisonReference({ project: 1, open: 'faster', versions }), 'fast');
  assert.equal(comparisonReference({ project: 1, open: 'main', versions }), 'main');
  assert.equal(comparisonReference({ project: 1, open: 'faster', versions: [versions[0], { ...versions[2], from: 'gone' }] }), 'main', 'an unlisted from falls back');
});

test('a comparison model takes the reference settings without touching the design', async () => {
  const { comparisonModel } = await comparisonModule;
  const design = poissonDesign();
  const before = structuredClone(design);
  const settings = { horizonMs: 500, replications: 2, seed: 9 };
  const model = comparisonModel(design, settings);
  assert.deepEqual(model.experiment, settings);
  assert.notEqual(model.experiment, settings, 'the settings are copied');
  assert.deepEqual(design, before, 'the design is unchanged');
  assert.deepEqual(model.workloads, design.workloads);
});

test('the outcomes of a version are the ones Results computes', async () => {
  const { versionOutcomes } = await comparisonModule;
  const [main] = sketch();
  const [outcome] = versionOutcomes(main.result, main.design);
  assert.deepEqual([outcome.id, outcome.level, outcome.onTimeShare, outcome.latency.typicalMs], ['checkout', 'missed', 0.71, 412]);
});

test('kept runs', async () => {
  const { comparableResult, createRunCache, runKey } = await runsModule;
  const design = poissonDesign();
  const settings = { horizonMs: 3000, replications: 8, seed: 3 };
  const moved = { ...structuredClone(design), diagramLayout: { topology: { worker: { x: 5, y: 9 } } }, review: { notes: 'later' } };
  assert.equal(runKey(moved, settings), runKey(design, settings), 'positions and the review do not change a run');
  assert.equal(runKey(design, { ...settings }), runKey({ ...design, experiment: { seed: 1 } }, settings), 'the settings replace the design\'s own');
  assert.notEqual(runKey(design, { ...settings, seed: 4 }), runKey(design, settings), 'the seed changes a run');
  const slower = structuredClone(design);
  slower.types[0].handlers[0].outcomes[0].durationMs = 6;
  assert.notEqual(runKey(slower, settings), runKey(design, settings));

  const full = result({ workloads: [simulatedWorkload('checkout')] });
  const trimmed = comparableResult(full);
  assert.deepEqual(Object.keys(trimmed).sort(), ['exact', 'experiment', 'simulated', 'stochastic']);
  assert.equal('trace' in trimmed, false);
  assert.deepEqual(trimmed.simulated, full.simulated);

  const cache = createRunCache(2);
  const at = seed => ({ ...settings, seed });
  cache.put(design, at(1), full);
  cache.put(design, at(2), full);
  cache.put(design, at(3), full);
  assert.equal(cache.get(design, at(1)), null, 'the oldest run is dropped');
  assert.deepEqual(cache.get(design, at(2)), trimmed);
  assert.equal('trace' in cache.get(design, at(3)), false, 'a kept run carries no trace');
  assert.equal(cache.get(slower, at(3)), null, 'another design has no kept run');
});
