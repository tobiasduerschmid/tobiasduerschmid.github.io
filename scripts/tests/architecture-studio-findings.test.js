// Workload outcomes, the time table, ranked findings, and baseline deltas read from a simulation result.
const assert = require('node:assert/strict');
const test = require('node:test');

const engine = import('../../js/architecture-studio/analysis.mjs');
const findingsModule = import('../../js/architecture-studio/result-findings.mjs');
const examplesModule = import('../../js/architecture-studio/examples.mjs');

const port = (id, event = 'Item') => ({ id, event });
const handler = (input, emit, durationMs, extra = {}) => ({ input, ...extra, outcomes: [{ emit, durationMs, probability: 1 }] });
/** A type `Work` with input `take`, output `done`, and one outcome of the given duration. */
const work = (durationMs, extra) => ({ id: 'Work', inputs: [port('take')], outputs: [port('done')], handlers: [handler('take', ['done'], durationMs, extra)] });
const host = (rest = {}) => ({ id: 'device', slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...rest });
const workload = (id, target, completion, rest = {}) => ({
  id, target, completion, schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, deadlineMs: 100, ...rest,
});
const model = parts => ({
  version: 1, title: 'Findings', types: [work(10)], hosts: [host()], connections: [],
  instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 4 }],
  workloads: [workload('first', 'worker.take', 'worker.done')],
  experiment: { horizonMs: 100, replications: 1, seed: 1 }, ...parts,
});
/** One request every `intervalMs` into one worker of `serviceMs` on a single lane, for the whole horizon. */
const periodic = (intervalMs, serviceMs, rest = {}) => model({
  types: [work(serviceMs)], instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 10000 }],
  workloads: [workload('steady', 'worker.take', 'worker.done', { schedule: 'periodic', intervalMs, untilMs: 1000, deadlineMs: 100 })],
  experiment: { horizonMs: 1000, replications: 1, seed: 1 }, ...rest,
});
/** Random arrivals about every 100 ms for 1 s into a 1 ms worker, 60 runs: no request comes near the 500 ms deadline. */
const neverLate = (rest = {}) => model({
  types: [work(1)], instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 10000 }],
  workloads: [workload('calls', 'worker.take', 'worker.done', { schedule: 'poisson', intervalMs: 100, untilMs: 1000, deadlineMs: 500, ...rest })],
  experiment: { horizonMs: 2000, replications: 60, seed: 1 },
});

async function example(id) {
  const { studioExamples } = await examplesModule;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

async function analyze(document) {
  const { analyzeArchitecture, inspectArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the analyzed model is valid');
  return { model: document, inspection: inspectArchitecture(document), result: analyzeArchitecture(document) };
}

async function findingsOf(document) {
  const { resultFindings } = await findingsModule;
  const { model: authored, inspection, result } = await analyze(document);
  return resultFindings(authored, inspection, result);
}

/** The outcome of the first workload, read with the run's randomness and run count. */
async function outcomeOf(document) {
  const { workloadOutcome } = await findingsModule;
  const { model: authored, result } = await analyze(document);
  return workloadOutcome(result.simulated.workloads[0], authored.workloads[0],
    { stochastic: result.stochastic, runs: result.experiment.replications });
}
const byId = (findings, id) => findings.find(finding => finding.id === id);
const rules = findings => new Set(findings.map(finding => finding.id.split(':')[0]));

/** Every number in a value is null or finite: nothing reads NaN or Infinity. */
function assertNoInvalidNumbers(value, path = 'value') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is finite`);
  else if (typeof value === 'string') assert.doesNotMatch(value, /NaN|Infinity|undefined/, `${path} reads as a sentence`);
  else if (value && typeof value === 'object') for (const [key, entry] of Object.entries(value)) assertNoInvalidNumbers(entry, `${path}.${key}`);
}

test('a deterministic outcome states counts against the deadline and the requests left in the system', async () => {
  const one = await outcomeOf(model({}));
  assert.deepEqual([one.level, one.headline, one.target, one.interval], ['met', 'The request finished within 100 ms.', 1, { low: 1, high: 1 }]);

  // Arrivals every 8 ms into 10 ms of service: request k starts at 10k and takes 2k + 10 ms, so k = 0..45 are on time.
  // 125 arrive, 113 have a full window, 100 finish, and 25 are still queued or in service at 1,000 ms.
  const late = await outcomeOf(periodic(8, 10));
  assert.equal(late.level, 'missed');
  assert.equal(late.pending, 25);
  assert.equal(late.headline, '67 of 113 requests missed the 100 ms deadline (41% on time). 25 requests were still in the system when the run ended.');

  const cut = await outcomeOf(model({ experiment: { horizonMs: 50, replications: 1, seed: 1 } }));
  assert.deepEqual([cut.level, cut.headline], ['unknown', 'No request had its full deadline window. Lengthen the simulated time.']);
});

test('a deterministic outcome below 100% is compared with its on-time target', async () => {
  // As above, with the 100 ms deadline: 46 of 113 on time (41%). A 40% target is met, a 45% target is missed.
  const atForty = periodic(8, 10);
  atForty.workloads[0].onTimeTarget = 0.4;
  const met = await outcomeOf(atForty);
  assert.deepEqual([met.level, met.target], ['met', 0.4]);
  assert.match(met.headline, /^46 of 113 requests finished within 100 ms \(41%, target 40%\)\./);
  const atFortyFive = periodic(8, 10);
  atFortyFive.workloads[0].onTimeTarget = 0.45;
  assert.equal((await outcomeOf(atFortyFive)).level, 'missed');
});

test('a random-arrival run with no miss at a 100% target is an observation with its bound', async () => {
  // 60 runs that all agree: 0.05 ** (1 / 60) = 0.9513 is the tightest distribution-free lower bound on the mean
  // on-time share, so the miss rate is below 1 - 0.9513 = 4.9%, about 5%.
  const strict = await outcomeOf(neverLate());
  assert.equal(strict.level, 'no-miss');
  assert.equal(strict.runs, 60);
  assert.ok(Math.abs(strict.interval.low - 0.05 ** (1 / 60)) < 1e-12);
  assert.match(strict.headline, /^All [\d,]+ requests finished within 500 ms in 60 runs\.$/);
  assert.equal(strict.note, 'With randomness in the design, 60 runs bound the miss rate below about 5% at 95% confidence.');
  const findings = await findingsOf(neverLate());
  assert.equal(byId(findings, 'target-undecided:workload:calls'), undefined, 'no miss is not undecided');
  const nonrisk = byId(findings, 'no-miss:workload:calls');
  assert.equal(nonrisk.kind, 'nonrisk');
  assert.match(nonrisk.text, /^calls: no request missed in 60 runs of 2 s at random arrivals of about 10 requests\/s, starting empty, with none left in the system\. The slowest request took [\d.]+ ms of 500 ms\. With random arrivals, 60 runs bound the miss rate below about 5% at 95% confidence\. Add runs to narrow the bound, or state the share that must be on time\.$/);

  const relaxed = neverLate({ onTimeTarget: 0.95 });
  assert.equal((await outcomeOf(relaxed)).level, 'met');
  const met = byId(await findingsOf(relaxed), 'met-with-headroom:workload:calls');
  assert.equal(met.kind, 'nonrisk');
  assert.match(met.text, /^calls met its 95% target: 100% of [\d,]+ requests on time \(95% confidence 95\.1% to 100%\) in 60 runs of 2 s, starting empty, at random arrivals of about 10 requests\/s, with none left in the system\. This holds for the tested rate only\.$/);
});

test('a share with no interval says whether the runs were too few or all gave the same share', async () => {
  // The relay on 3 lanes of Compute: every run puts the same 22.5% of its 80 requests on time.
  const relayOnThreeLanes = async replications => {
    const document = await example('relay');
    document.hosts.find(item => item.id === 'Compute').slots = 3;
    document.experiment.replications = replications;
    return outcomeOf(document);
  };
  assert.equal((await relayOnThreeLanes(8)).headline, '22.5% of 640 requests finished within 1,200 ms, the same share in each of 8 runs.');
  assert.equal((await relayOnThreeLanes(1)).headline, '22.5% of 80 requests finished within 1,200 ms (1 run, too few for a confidence interval).');
});

test('one request per run without a miss is stated per run', async () => {
  // A single request of 5 or 10 ms at random, 8 runs, 100 ms deadline: every run is on time; 1 - 0.05 ** (1 / 8) = 31%.
  const coin = { id: 'Work', inputs: [port('take')], outputs: [port('done')], handlers: [{ input: 'take', outcomes: [
    { emit: ['done'], durationMs: 5, probability: 0.5 }, { emit: ['done'], durationMs: 10, probability: 0.5 }] }] };
  const outcome = await outcomeOf(model({ types: [coin], experiment: { horizonMs: 100, replications: 8, seed: 1 } }));
  assert.equal(outcome.level, 'no-miss');
  assert.equal(outcome.headline, 'The request finished within 100 ms in all 8 runs.');
  assert.equal(outcome.note, 'With randomness in the design, 8 runs bound the miss rate below about 31% at 95% confidence.');
});

test('the relay example states its 640 timely requests as an observed nonrisk with the bound of 8 runs', async () => {
  // Every frame takes 820 ms decoding, 6 + 5 ms on the network and 10 ms archiving: 841 ms of 1,200 ms. Only the
  // forwarder's alert branch is random, so the randomness is in the outcomes; 1 - 0.05 ** (1 / 8) = 31%.
  const outcome = await outcomeOf(await example('relay'));
  assert.equal(outcome.level, 'no-miss');
  assert.equal(outcome.headline, 'All 640 requests finished within 1,200 ms in 8 runs.');
  const nonrisk = byId(await findingsOf(await example('relay')), 'no-miss:workload:contact');
  assert.equal(nonrisk.text, 'contact: no request missed in 8 runs of 23 s at 4 requests/s, starting empty, with none left in the system. '
    + 'The slowest request took 841 ms of 1,200 ms. With random outcomes, 8 runs bound the miss rate below about 31% at 95% confidence. '
    + 'Add runs to narrow the bound, or state the share that must be on time.');
});

test('a nonrisk without a miss is withheld while requests are still in the system', async () => {
  const { resultFindings } = await findingsModule;
  const { model: authored, inspection, result } = await analyze(neverLate());
  result.simulated.workloads[0].pending = 1;
  assert.equal(byId(resultFindings(authored, inspection, result), 'no-miss:workload:calls'), undefined);
});

test('an undecided share below 100% with misses asks for more runs', async () => {
  // Two runs of a share near the target leave an interval that contains it.
  const { resultFindings } = await findingsModule;
  const { model: authored, inspection, result } = await analyze(neverLate({ onTimeTarget: 0.9 }));
  const simulated = result.simulated.workloads[0];
  simulated.onTime = simulated.eligible - 1;
  simulated.deadlineProbability = { n: 2, mean: 0.9, low: 0.85, high: 0.95 };
  const note = byId(resultFindings(authored, inspection, result), 'target-undecided:workload:calls');
  assert.equal(note.text, 'The runs do not settle whether calls meets its 90% target. Add runs or simulated time.');
  assert.equal(note.remedy, undefined);
});

test('an undecided target without a miss names the runs that would settle it', async () => {
  // With no miss in n runs the lower bound is 0.05 ** (1 / n); it reaches 95% when n >= ln 0.05 / ln 0.95 = 58.4, so 59 runs.
  const relay = await example('relay');
  relay.workloads[0].onTimeTarget = 0.95;
  const note = byId(await findingsOf(relay), 'target-undecided:workload:contact');
  assert.equal(note.text, 'The runs do not settle whether contact meets its 95% target. 59 runs without a miss would show the 95% target is met.');
  assert.deepEqual(note.remedy, { label: 'Set runs to 59', kind: 'property', target: { view: { kind: 'workload' }, kind: 'node', id: 'experiment:settings' },
    field: 'replications', value: 59 });

  // 99% needs ln 0.05 / ln 0.99 = 298.1, so 299 runs: more than the experiment's limit of 200.
  relay.workloads[0].onTimeTarget = 0.99;
  const capped = byId(await findingsOf(relay), 'target-undecided:workload:contact');
  assert.equal(capped.text, 'The runs do not settle whether contact meets its 99% target. Showing the 99% target is met would take 299 runs without a miss, more than the 200 runs an experiment allows.');
  assert.equal(capped.remedy, undefined);
});

test('variable service at 30% utilization that misses its target is a risk although nothing is near saturation', async () => {
  // One lane, service 1 ms (97%) or 100 ms (3%): mean 3.97 ms, so arrivals every 13.2 ms give utilization 0.30.
  // A 100 ms job holds everything behind it, so far more than 5% of requests miss a 20 ms deadline.
  const bimodal = { id: 'Work', inputs: [port('take')], outputs: [port('done')], handlers: [{ input: 'take', outcomes: [
    { emit: ['done'], durationMs: 1, probability: 0.97 }, { emit: ['done'], durationMs: 100, probability: 0.03 }] }] };
  const document = model({
    types: [bimodal], instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 10000 }],
    workloads: [workload('jobs', 'worker.take', 'worker.done', { schedule: 'poisson', intervalMs: 13.2, untilMs: 20000, deadlineMs: 20, onTimeTarget: 0.95 })],
    experiment: { horizonMs: 20500, replications: 10, seed: 3 },
  });
  const outcome = await outcomeOf(document);
  assert.equal(outcome.level, 'missed');
  assert.ok(outcome.interval.high < 0.95);
  const findings = await findingsOf(document);
  const missed = byId(findings, 'deadline-missed:workload:jobs');
  assert.equal(missed.kind, 'risk');
  assert.match(missed.text, /^jobs is below its 95% on-time target\. \d+(\.\d)?% of [\d,]+ requests finished within 20 ms \(95% confidence \d+(\.\d)?% to \d+(\.\d)?%, 10 runs\)\.$/);
  assert.equal(findings.filter(finding => finding.id.startsWith('overload:')).length, 0, 'nothing is overloaded');
  assert.equal(byId(findings, 'least-headroom:host:device').kind, 'sensitivity');
});

test('a deterministic host at 90% utilization is the least-headroom sensitivity point and no risk', async () => {
  const findings = await findingsOf(periodic(10, 9, { experiment: { horizonMs: 1000, replications: 2, seed: 1 } }));
  assert.deepEqual(findings.filter(finding => finding.kind === 'risk'), []);
  assert.equal(findings.filter(finding => finding.id.startsWith('least-headroom:')).length, 1, 'one element has the least headroom');
  const device = byId(findings, 'least-headroom:host:device');
  assert.equal(device.kind, 'sensitivity');
  assert.equal(device.text, 'device has the least headroom: it saturates when arrivals grow by a factor of 1.11. '
    + 'Arrival rate, its 1 processing lane, and the handler times of its components are the sensitivity points.');
  assert.deepEqual([device.remedy.kind, device.remedy.target.id], ['property', 'host:device']);
  // 100 arrivals per run, the last 9 without a full 100 ms window: 91 per run, 182 over the two runs.
  assert.equal(byId(findings, 'met-with-headroom:workload:steady').text,
    'steady met its deadline: all 182 requests with a full deadline window in 2 runs of 1 s, starting empty, at 100 requests/s, with none left in the system. This holds for the tested rate only.');
});

test('an element busy less than 10% of the time is not a sensitivity point; at 10% arrivals can grow tenfold', async () => {
  const leastHeadroom = findings => findings.filter(finding => finding.id.startsWith('least-headroom:'));
  assert.deepEqual(leastHeadroom(await findingsOf(periodic(100, 9))), [], '9% busy gives no least-headroom finding');
  const [device] = leastHeadroom(await findingsOf(periodic(100, 10)));
  assert.equal(device.id, 'least-headroom:host:device');
  assert.match(device.text, /^device has the least headroom: it saturates when arrivals grow by a factor of 10(\.00)?\. /);
});

test('random variation adds the steep growth of waiting to the least headroom', async () => {
  const document = periodic(10, 6, { experiment: { horizonMs: 1000, replications: 4, seed: 3 } });
  document.workloads[0].schedule = 'poisson';
  const device = byId(await findingsOf(document), 'least-headroom:host:device');
  assert.match(device.text, /With random arrivals or variable processing time, waiting grows roughly with u\/\(1-u\), so it rises steeply well before saturation\./);
  assert.match(device.text, /This is an estimate from 4 runs\.$/);
});

test('the relay example names Compute as the least headroom and no risk', async () => {
  const findings = await findingsOf(await example('relay'));
  const compute = byId(findings, 'least-headroom:host:Compute');
  assert.equal(compute.kind, 'sensitivity');
  assert.match(compute.text, /^Compute has the least headroom: it saturates when arrivals grow by a factor of 1\.40\. Arrival rate, its 4 processing lanes, and the handler times of its components are the sensitivity points\./);
  assert.deepEqual(compute.target, { view: { kind: 'deployment' }, kind: 'node', id: 'host:Compute' });
  assert.deepEqual(compute.remedy, { label: 'Set processing lanes on Compute', kind: 'property', target: compute.target, field: 'slots' });
  assert.equal(byId(findings, 'no-miss:workload:contact').kind, 'nonrisk');
  assert.deepEqual(findings.filter(finding => finding.kind === 'risk'), []);
  assert.deepEqual([...rules(findings)].sort(), ['least-headroom', 'longest-wait', 'no-miss']);
});

test('findings are ranked with risks first and each explains its mechanism', async () => {
  const findings = await findingsOf(periodic(8, 10));
  const order = { risk: 0, tradeoff: 1, sensitivity: 2, nonrisk: 3, note: 4 };
  assert.deepEqual(findings.map(finding => order[finding.kind]), findings.map(finding => order[finding.kind]).sort());
  for (const finding of findings) assert.match(finding.why, /^[A-Z].+\.$/, `${finding.id} has a one-sentence mechanism`);
});

test('arrivals faster than service are reported as overload with the queue left at the end', async () => {
  const findings = await findingsOf(periodic(8, 10));
  const worker = byId(findings, 'overload:component:worker');
  assert.equal(worker.kind, 'risk');
  // 125 arrivals, 100 served, 1 in service at 1,000 ms: 24 wait.
  assert.equal(worker.text, 'Work arrives at worker faster than it can finish it (offered load 125% of capacity). '
    + 'Its queue grows for as long as this load lasts, so latency has no steady value. Its queue held 24 jobs when the run ended.');
  assert.match(byId(findings, 'overload:host:device').text, /offered load 125% of capacity.+Its queue held 24 jobs when the run ended\.$/);
  assert.equal(byId(findings, 'deadline-missed:workload:steady').kind, 'risk');
  assert.equal(byId(findings, 'longest-wait:component:worker').kind, 'risk', 'the longest wait is a risk once a deadline is missed');
  assert.deepEqual(findings.filter(finding => finding.id.startsWith('least-headroom:')), [], 'an overloaded design has no least-headroom point');
});

test('overload at a bounded queue is reported as loss, not as a growing queue', async () => {
  // As above with two waiting places: arrivals that find both taken are rejected. The queue is full until the
  // service that finishes at 1,000 ms starts the next job, leaving one waiting.
  const document = periodic(8, 10);
  document.instances[0].queue = 2;
  const worker = byId(await findingsOf(document), 'overload:component:worker');
  assert.equal(worker.text, 'Work arrives at worker faster than it can finish it (offered load 125% of capacity). '
    + 'Its waiting places fill up, so arrivals are rejected for as long as this load lasts. Its queue held 1 job when the run ended.');
});

test('the longest wait names an occupied component as its cause', async () => {
  // Two simultaneous requests of 10 ms over 40 ms: the second waits 10 ms, the mean wait is 5 ms, worker is held half the time.
  const findings = await findingsOf(model({
    workloads: [workload('first', 'worker.take', 'worker.done'), workload('second', 'worker.take', 'worker.done')],
    experiment: { horizonMs: 40, replications: 1, seed: 1 },
  }));
  const wait = byId(findings, 'longest-wait:component:worker');
  assert.equal(wait.kind, 'sensitivity');
  assert.equal(wait.text, 'Requests wait 5 ms on average at worker before processing starts. worker is occupied 50% of the time (processing 50%, blocked or handing off 0%).');
  assert.deepEqual([wait.remedy.kind, wait.remedy.tactic], ['tactic', 'replicate-and-distribute']);
});

test('the longest wait names a busy host when the component itself is mostly free', async () => {
  const findings = await findingsOf(model({
    instances: ['left', 'right'].map(id => ({ id, type: 'Work', host: 'device', queue: 4 })),
    workloads: [workload('first', 'left.take', 'left.done'), workload('second', 'right.take', 'right.done')],
    experiment: { horizonMs: 40, replications: 1, seed: 1 },
  }));
  const wait = findings.find(finding => finding.id.startsWith('longest-wait:'));
  assert.match(wait.text, /^Requests wait \d+ ms on average at (left|right) before processing starts\. Its host device has its 1 lane busy 50% of the time on average\./);
});

test('the longest wait is traced from the caller to the saturated callee', async () => {
  // Two simultaneous requests at front: 1 ms of processing, then a blocking 9 ms call to back. front holds each
  // request 10 ms, 9 of them blocked, so the second waits 10 ms (mean 5 ms); back is busy 18 of 40 ms.
  const caller = { id: 'Caller', inputs: [port('start')], outputs: [port('call'), port('done')], handlers: [handler('start', ['call', 'done'], 1)] };
  const callee = { id: 'Callee', inputs: [port('start')], outputs: [port('done')], handlers: [handler('start', ['done'], 9)] };
  const findings = await findingsOf(model({
    types: [caller, callee], hosts: [host({ slots: 2 })],
    instances: [{ id: 'front', type: 'Caller', host: 'device', queue: 4 }, { id: 'back', type: 'Callee', host: 'device', queue: 4 }],
    connections: [{ id: 'invoke', from: 'front.call', to: 'back.start', mode: 'call', delayMs: 0 }],
    workloads: [workload('first', 'front.start', 'front.done', { deadlineMs: 30 }), workload('second', 'front.start', 'front.done', { deadlineMs: 30 })],
    experiment: { horizonMs: 40, replications: 1, seed: 1 },
  }));
  const wait = byId(findings, 'longest-wait:component:back');
  assert.equal(wait.text, 'Requests wait 5 ms on average at front. front is held 9 of its 10 ms per request by its call to back, '
    + 'and back is occupied 45% of the time, so the wait starts at back.');
  assert.equal(wait.target.id, 'instance:back');
  assert.deepEqual([wait.remedy.tactic, wait.remedy.target.id], ['replicate-and-distribute', 'instance:back']);
});

test('a caller whose processing outweighs its calls keeps the wait and says how its holding time splits', async () => {
  // As in the trace test, but front processes 9 ms and calls back for 1 ms: front holds each request 10 ms, 1 of them
  // blocked, so the wait stays at front. The second request waits 10 ms (mean 5 ms); front is busy 20 of 40 ms.
  const caller = { id: 'Caller', inputs: [port('start')], outputs: [port('call'), port('done')], handlers: [handler('start', ['call', 'done'], 9)] };
  const callee = { id: 'Callee', inputs: [port('start')], outputs: [port('done')], handlers: [handler('start', ['done'], 1)] };
  const findings = await findingsOf(model({
    types: [caller, callee], hosts: [host({ slots: 2 })],
    instances: [{ id: 'front', type: 'Caller', host: 'device', queue: 4 }, { id: 'back', type: 'Callee', host: 'device', queue: 4 }],
    connections: [{ id: 'invoke', from: 'front.call', to: 'back.start', mode: 'call', delayMs: 0 }],
    workloads: [workload('first', 'front.start', 'front.done', { deadlineMs: 30 }), workload('second', 'front.start', 'front.done', { deadlineMs: 30 })],
    experiment: { horizonMs: 40, replications: 1, seed: 1 },
  }));
  assert.equal(byId(findings, 'longest-wait:component:front').text, 'Requests wait 5 ms on average at front before processing starts. '
    + 'front holds each request 10 ms on average: 9 ms processing and 1 ms blocked in its call to back. front is occupied 50% of the time.');
});

test('in the checkout example the wait stays at checkout and names both calls that hold it', async () => {
  const wait = (await findingsOf(await example('checkout'))).find(finding => finding.id.startsWith('longest-wait:'));
  assert.equal(wait.id, 'longest-wait:component:checkout');
  assert.match(wait.text, /^Requests wait [\d.]+ ms on average at checkout before processing starts\. checkout holds each request [\d.]+ ms on average: 40 ms processing and [\d.]+ ms blocked in its call to inventory(Read|Reserve) \([\d.]+ ms\) and its call to inventory(Read|Reserve) \([\d.]+ ms\)\. checkout is occupied \d+% of the time\./);
});

test('a full waiting queue is reported as a risk and names the tradeoff', async () => {
  const tradeoff = 'Tradeoff point: a larger waiting capacity loses fewer requests and makes the admitted ones wait longer.';
  const full = await findingsOf(model({
    instances: [{ id: 'worker', type: 'Work', host: 'device', queue: 0 }],
    workloads: [workload('first', 'worker.take', 'worker.done'), workload('second', 'worker.take', 'worker.done')],
  }));
  const queue = byId(full, 'queue-full:component:worker');
  assert.equal(queue.kind, 'risk');
  assert.match(queue.text, /^1 arrival at worker was rejected because its queue was full\./);
  assert.equal(queue.tradeoff, tradeoff);
  assert.deepEqual([queue.remedy.kind, queue.remedy.tactic, queue.target.id], ['tactic', 'increase-waiting-capacity', 'instance:worker']);

  const relayType = { id: 'Relay', inputs: [port('take')], outputs: [port('send')], handlers: [handler('take', ['send'], 0)] };
  const dropped = byId(await findingsOf(model({
    types: [relayType], hosts: [host({ slots: 4 })],
    instances: ['source', 'sink'].map(id => ({ id, type: 'Relay', host: 'device', queue: 4 })),
    connectorTypes: [{ id: 'Link', kind: 'message-queue', settings: { delayMs: 5, capacity: 1 },
      roles: [{ ...port('in'), direction: 'input' }, { ...port('out'), direction: 'output' }] }],
    connectorInstances: [{ id: 'link', type: 'Link', attachments: [{ role: 'in', endpoint: 'source.send' }, { role: 'out', endpoint: 'sink.take' }] }],
    workloads: [workload('first', 'source.take', 'sink.send'), workload('second', 'source.take', 'sink.send', { startMs: 1 })],
  })), 'connector-dropped:connector:link');
  assert.equal(dropped.kind, 'risk');
  assert.match(dropped.text, /^The connector link lost 1 item\./);
  assert.equal(dropped.tradeoff, tradeoff);
  assert.deepEqual([dropped.target.id, dropped.remedy.kind], ['connector-instance:link', 'property']);
});

test('other rejections are reported by cause', async () => {
  const unmatched = await findingsOf(model({ types: [work(10, { requestClass: 'vip' })] }));
  assert.match(byId(unmatched, 'no-handler:component:worker').text, /^1 arrival at worker matched no handler and was rejected\./);

  const down = await findingsOf(model({ hosts: [host({ mttfMs: 1e-6, mttrMs: 1e9 })],
    workloads: [workload('late', 'worker.take', 'worker.done', { startMs: 5 })] }));
  assert.match(byId(down, 'host-down:component:worker').text, /^1 arrival at worker was rejected because its host device was down\./);
  assert.match(byId(down, 'host-downtime:host:device').text, /^device was down (more than )?\d+% of the time\./);
});

test('a nonrisk is withheld while requests are still in the system', async () => {
  // Every 10 ms, 5 ms of service, a 20 ms deadline and a 102 ms run: the 9 requests up to 80 ms have a full window and
  // are on time; the request at 100 ms is still in service when the run ends.
  const document = periodic(10, 5, {
    workloads: [workload('steady', 'worker.take', 'worker.done', { schedule: 'periodic', intervalMs: 10, untilMs: null, deadlineMs: 20 })],
    experiment: { horizonMs: 102, replications: 1, seed: 1 },
  });
  const outcome = await outcomeOf(document);
  assert.equal(outcome.level, 'met');
  assert.equal(outcome.headline, 'All 9 requests with a full deadline window finished within 20 ms. 1 request was still in the system when the run ended.');
  assert.equal(byId(await findingsOf(document), 'met-with-headroom:workload:steady'), undefined);
});

test('stressedModel shortens intervals by the factor and leaves single events and the document unchanged', async () => {
  const { stressedModel } = await findingsModule;
  const document = model({ workloads: [
    workload('steady', 'worker.take', 'worker.done', { schedule: 'periodic', intervalMs: 250 }),
    workload('random', 'worker.take', 'worker.done', { schedule: 'poisson', intervalMs: 120 }),
    workload('once', 'worker.take', 'worker.done'),
  ] });
  const original = structuredClone(document);
  const stressed = stressedModel(document);
  assert.deepEqual(stressed.workloads.map(entry => entry.intervalMs), [250 / 1.2, 100, null]);
  assert.deepEqual(stressedModel(document, 2).workloads.map(entry => entry.intervalMs), [125, 60, null]);
  assert.deepEqual(document, original, 'the document is not changed');
  assert.deepEqual({ ...stressed, workloads: original.workloads }, original, 'nothing but the intervals differs');
});

test('fewer than 20 completed requests give no 95% value', async () => {
  const twenty = await outcomeOf(model({ types: [work(1)],
    workloads: [workload('steady', 'worker.take', 'worker.done', { schedule: 'periodic', intervalMs: 10, untilMs: 200 })],
    experiment: { horizonMs: 400, replications: 1, seed: 1 } }));
  assert.equal(twenty.latency.withinMs, 1);
  const nineteen = await outcomeOf(model({ types: [work(1)],
    workloads: [workload('steady', 'worker.take', 'worker.done', { schedule: 'periodic', intervalMs: 10, untilMs: 190 })],
    experiment: { horizonMs: 400, replications: 1, seed: 1 } }));
  assert.equal(nineteen.latency.withinMs, null);
  assert.equal(nineteen.latency.worstMs, 1);
});

test('dispatches without a destination and unreachable outputs are risks', async () => {
  const router = { id: 'Router', inputs: [port('take')], outputs: [port('send')], handlers: [handler('take', ['send'], 0)],
    routes: [{ output: 'send', policy: 'round-robin', telemetry: { kind: 'live' } }] };
  const unrouted = await findingsOf(model({
    types: [router, work(10)], hosts: [host(), host({ id: 'far', mttfMs: 1e-6, mttrMs: 1e9 })],
    networkLinks: [{ id: 'wire', from: 'device', to: 'far', latencyMs: 0, bandwidthMbps: 1000 }], eventSizes: { Item: 100 },
    instances: [{ id: 'gate', type: 'Router', host: 'device', queue: 4 }, { id: 'worker', type: 'Work', host: 'far', queue: 4 }],
    connections: [{ id: 'out', from: 'gate.send', to: 'worker.take', mode: 'dispatch', delayMs: 0 }],
    workloads: [workload('routed', 'gate.take', 'worker.done', { startMs: 5 })],
  }));
  assert.match(byId(unrouted, 'unrouted').text, /^1 dispatch found no eligible destination and was rejected\./);

  const lost = await findingsOf(model({
    instances: ['a', 'b'].map(id => ({ id, type: 'Work', host: 'device', queue: 4 })),
    workloads: [workload('lost', 'a.take', 'b.done')],
  }));
  const unreachable = byId(lost, 'unreachable:workload:lost');
  assert.equal(unreachable.kind, 'risk');
  assert.match(unreachable.text, /^No modeled path carries lost to b\.done, even with every device up\./);
});

test('a network link can have the least headroom', async () => {
  const link = byId(await findingsOf(await example('network')), 'least-headroom:link:uplink:Edge:Core');
  assert.equal(link.kind, 'sensitivity');
  assert.match(link.text, /^The link uplink from Edge to Core has the least headroom: it saturates when arrivals grow by a factor of 2\.00\./);
  assert.deepEqual(link.target, { view: { kind: 'deployment' }, kind: 'edge', id: 'network-link:uplink' });
});

test('a design of single requests says so and suggests a rate', async () => {
  const findings = await findingsOf(model({}));
  const note = byId(findings, 'single-request');
  assert.equal(note.kind, 'note');
  assert.match(note.text, /single request/);
  assert.match(note.why, /rate/);
  assert.equal(byId(await findingsOf(periodic(10, 1)), 'single-request'), undefined);
});

test('replicas made by a tactic are added onto the component they copy', async () => {
  const { planTactic } = await engine;
  const { timeRows } = await findingsModule;
  const relay = { ...(await example('relay')), tacticApplications: [] };
  const replicated = planTactic(relay, { id: 'replicate-and-distribute', instanceId: 'decoder1', ingressConnectionId: 'dispatch1',
    replicas: [{ id: 'decoder1b', host: 'Compute' }, { id: 'decoder1c', host: 'Compute' }], requireDistinctHosts: false }).after;
  const { inspection, result } = await analyze(replicated);
  const rows = timeRows(result, inspection);
  const decoders = rows.filter(row => row.id.startsWith('decoder1') || row.id.includes('decoder1'));
  assert.deepEqual(decoders.map(row => [row.id, row.replicas]), [['decoder1', 3]]);
  const executed = result.simulated.instances.filter(entry => entry.id.startsWith('decoder1')).reduce((sum, entry) => sum + entry.execution.n, 0);
  assert.equal(decoders[0].completed, executed);
  assert.equal(decoders[0].processingMs, 820);
});

test('the time table lists components by waiting with processing, blocked time and rejections', async () => {
  const { timeRows, hostRows } = await findingsModule;
  const { inspection, result } = await analyze(await example('relay'));
  const rows = timeRows(result, inspection);
  const waits = rows.map(row => row.waitingMs ?? -1);
  assert.deepEqual(waits, [...waits].sort((a, b) => b - a), 'sorted by waiting, unknown last');
  const decoder = rows.find(row => row.id === 'decoder1');
  assert.deepEqual({ ...decoder, rejectedBy: undefined }, { kind: 'component', id: 'decoder1', completed: 160, waitingMs: 0,
    processingMs: 820, blockedMs: 0, rejected: 0, rejectedBy: undefined, replicas: 1 });
  assert.deepEqual(hostRows(result).find(row => row.id === 'Compute'),
    { id: 'Compute', utilization: result.simulated.hosts[1].utilization.mean, availability: 1, longRunAvailability: 1 });

  const checkout = await analyze(await example('checkout'));
  const caller = timeRows(checkout.result, checkout.inspection).find(row => row.id === 'checkout');
  const measured = checkout.result.simulated.instances.find(entry => entry.id === 'checkout').blocked.meanMs;
  assert.ok(measured > 0);
  assert.ok(Math.abs(caller.blockedMs - measured) < 1e-9, 'a caller is blocked while its calls run');
});

test('a nested occurrence is named by its authored path and targeted at its top-level assembly', async () => {
  const { timeRows } = await findingsModule;
  const nested = await example('nested');
  const { inspection, result } = await analyze(nested);
  assert.deepEqual(timeRows(result, inspection).map(row => row.id).sort(), ['left/inner/work', 'left/marker', 'right/inner/work', 'right/marker']);
  const wait = (await findingsOf(nested)).find(finding => finding.id.startsWith('longest-wait:'));
  const [, , reference] = wait.id.split(':');
  assert.match(wait.text, new RegExp(`at ${reference} before`));
  assert.deepEqual(wait.target, { view: { kind: 'topology' }, kind: 'node', id: `assembly:${reference.split('/')[0]}` });
});

test('a run with no arrivals and no utilization sample yields sentences and nulls, never NaN', async () => {
  const { workloadOutcome, timeRows, hostRows, resultFindings, baselineDeltas } = await findingsModule;
  const { model: authored, inspection, result } = await analyze(model({ workloads: [workload('late', 'worker.take', 'worker.done', { startMs: 500 })] }));
  result.simulated.hosts[0].utilization = { n: 0, mean: null, low: null, high: null };
  const outcome = workloadOutcome(result.simulated.workloads[0], authored.workloads[0], { stochastic: result.stochastic, runs: 1 });
  assert.deepEqual([outcome.level, outcome.headline, outcome.interval], ['unknown', 'No request arrived during the run.', null]);
  assert.equal(outcome.onTimeShare, null);
  assert.deepEqual(hostRows(result), [{ id: 'device', utilization: null, availability: 1, longRunAvailability: 1 }]);
  const values = { outcome, rows: timeRows(result, inspection), findings: resultFindings(authored, inspection, result),
    deltas: baselineDeltas([outcome], [outcome]) };
  assertNoInvalidNumbers(values);
});

test('baseline deltas pair each headline number for workloads in both runs', async () => {
  const { baselineDeltas } = await findingsModule;
  const outcome = (id, typicalMs) => ({ id, onTimeShare: 1, latency: { typicalMs, withinMs: typicalMs + 1, worstMs: typicalMs + 2, deadlineMs: 10 }, completedPerSecond: 4 });
  assert.deepEqual(baselineDeltas([outcome('a', 5), outcome('new', 1)], [outcome('a', 8), outcome('old', 1)]), [{
    id: 'a', onTimeShare: { before: 1, after: 1 }, typicalMs: { before: 8, after: 5 }, withinMs: { before: 9, after: 6 },
    completedPerSecond: { before: 4, after: 4 },
  }]);
});

test('an arriving event type that misses the target is a risk while the workload meets its target overall', async () => {
  const { uploadTypesDesign } = require('./helpers/architecture-studio-upload-types.js');
  const design = uploadTypesDesign();
  const { result } = await analyze(design);
  const [uploads] = result.simulated.workloads;
  const large = uploads.byEvent.find(row => row.event === 'LargeUpload');
  const share = `${Math.round((large.onTime / large.eligible) * 100)}%`;
  const findings = await findingsOf(design);
  const risks = findings.filter(finding => /requests miss the/.test(finding.text));
  assert.deepEqual(risks.map(finding => [finding.kind, finding.text]), [['risk',
    `LargeUpload requests miss the 500 ms deadline: ${share} on time, while the workload meets its target overall. This is an estimate from 8 runs.`]],
  'only LargeUpload is below the 80% target; SmallUpload is above it');
  assert.deepEqual(risks[0].target, { view: { kind: 'workload' }, kind: 'node', id: 'workload:uploads' });
  assert.ok(findings.some(finding => finding.id === 'met-with-headroom:workload:uploads'), 'the workload itself meets its target');
});

test('a type whose on-time interval still reaches the target raises no risk, however low its point estimate', async () => {
  const { resultFindings } = await findingsModule;
  const { uploadTypesDesign } = require('./helpers/architecture-studio-upload-types.js');
  const { model, inspection, result } = await analyze(uploadTypesDesign());
  // A short run: 3 LargeUpload requests arrive, 2 are on time (67%, below the 80% target), and the runs vary so much
  // that the 95% interval of the on-time share spans 20% to 100%.
  const large = result.simulated.workloads[0].byEvent.find(row => row.event === 'LargeUpload');
  Object.assign(large, { eligible: 3, onTime: 2, deadlineProbability: { n: 8, mean: 2 / 3, low: 0.2, high: 1 } });
  const findings = resultFindings(model, inspection, result);
  assert.ok(findings.some(finding => finding.id === 'met-with-headroom:workload:uploads'), 'the workload itself meets its target');
  assert.deepEqual(findings.filter(finding => /requests miss the/.test(finding.text)), []);
});

test('a workload that misses its target overall gets no risk per event type', async () => {
  const { uploadTypesDesign } = require('./helpers/architecture-studio-upload-types.js');
  const design = uploadTypesDesign();
  design.workloads[0].onTimeTarget = 0.95;
  const findings = await findingsOf(design);
  assert.ok(findings.some(finding => finding.id === 'deadline-missed:workload:uploads'), 'the workload misses its target');
  assert.deepEqual(findings.filter(finding => /requests miss the/.test(finding.text)), []);
});
