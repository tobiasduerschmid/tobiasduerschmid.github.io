// A warm spare (passive redundancy): a replica that Replicate and distribute adds with `standby: true` stands by until
// a watchdog suspects the replica it stands in for, then starts and takes over. The times follow from the fixture: the
// worker's last heartbeat leaves at 4000 ms and arrives at 4010 ms (plus a link transit under 0.01 ms), so the timer of
// 2000 ms runs out at about 6010 ms, and the spare serves 300 ms later.
const assert = require('node:assert/strict');
const test = require('node:test');
const { gatedDesign } = require('./helpers/architecture-studio-watch-models.js');

const engine = import('../../js/architecture-studio/analysis.mjs');

const steadyHost = (id, rest = {}) => ({ id, slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0, ...rest });
const link = (id, from, to) => ({ id, from, to, latencyMs: 0, bandwidthMbps: 1000, bidirectional: true });

/**
 * The gated, heartbeat-watched worker on `Machine` (never crashes, 300 ms startup), the watchdog on its own host
 * `Monitor`, a steady host `Spare`, and the tactic adding the warm spare `spare` on `spareHost`. `Machine` has `outage`.
 * `blindRoundRobin` makes the gate's dispatch take turns on blind telemetry.
 */
function spareDesign({ outage = { atMs: 5000, forMs: 100000 }, spareHost = 'Spare', spareIdleW = 0, blindRoundRobin = false } = {}) {
  const design = gatedDesign({ method: 'heartbeat', intervalMs: 1000, timeoutMs: 2000, mttfMs: null, startupMs: 300, horizonMs: 20000,
    monitorHost: { mttfMs: null, mttrMs: null } });
  // A gate that takes turns without asking whether a target serves would send every other job to a spare it could reach.
  if (blindRoundRobin) {
    design.connections.find(connection => connection.id === 'handoff').mode = 'dispatch';
    design.types.find(type => type.id === 'Gate').routes = [{ output: 'send', policy: 'round-robin', telemetry: { kind: 'blind' } }];
  }
  design.hosts.push(steadyHost('Spare', { idleW: spareIdleW }));
  design.networkLinks.push(link('spare-machine', 'Spare', 'Machine'), link('spare-monitor', 'Spare', 'Monitor'));
  design.hosts.find(host => host.id === 'Machine').outages = [outage];
  const request = { id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff',
    replicas: [{ id: 'spare', host: spareHost, standby: true }], ...(spareHost === 'Machine' && { requireDistinctHosts: false }) };
  design.tacticApplications = [{ id: 'warmSpare', request }];
  return design;
}

async function analyzed(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the model is valid for a run');
  return analyzeArchitecture(document);
}

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 0.01, `${message}: ${actual} is not within 0.01 of ${expected}`);
const row = (result, id) => result.availabilityTimeline.rows.find(entry => entry.id === id).intervals;
const instance = (result, id) => result.simulated.instances.find(entry => entry.id === id);

/** Each interval's state, and its times within 0.01 ms. */
function nearIntervals(actual, expected, message) {
  assert.deepEqual(actual.map(interval => interval.state), expected.map(interval => interval[0]), `${message}: states`);
  expected.forEach(([, fromMs, toMs], index) => {
    near(actual[index].fromMs, fromMs, `${message}: interval ${index} from`);
    near(actual[index].toMs, toMs, `${message}: interval ${index} to`);
  });
}

test('a warm spare takes over after the heartbeat timeout and its startup', async () => {
  const result = await analyzed(spareDesign());
  const [pool] = result.simulated.pools;
  const { takeovers, missed, gap } = pool.spares;
  assert.deepEqual({ takeovers, missed, n: gap.n }, { takeovers: 1, missed: 0, n: 1 });
  near(gap.meanMs, 1310, 'takeover gap');
  nearIntervals(row(result, 'spare'), [['standby', 0, 6010], ['starting', 6010, 6310], ['serving', 6310, 20000]], 'spare');
  const takeoverMarks = result.availabilityTimeline.marks.filter(mark => mark.kind === 'takeover');
  assert.deepEqual(takeoverMarks.map(mark => mark.component), ['spare']);
  near(takeoverMarks[0].timeMs, 6010, 'takeover mark');
  near(pool.anyServing.mean, (20000 - 1310) / 20000, 'pool serving share');
});

test('the replica that returns stands by', async () => {
  const result = await analyzed(spareDesign({ outage: { atMs: 5000, forMs: 3000 } }));
  nearIntervals(row(result, 'worker'), [['serving', 0, 5000], ['host-down', 5000, 8000], ['standby', 8000, 20000]], 'worker');
  const serving = row(result, 'spare').filter(interval => interval.state === 'serving');
  assert.equal(serving.length, 1);
  near(serving[0].fromMs, 6310, 'spare serves from');
  near(serving[0].toMs, 20000, 'spare serves until');
});

test('a spare on the same host cannot take over', async () => {
  const result = await analyzed(spareDesign({ spareHost: 'Machine' }));
  const [pool] = result.simulated.pools;
  assert.deepEqual({ takeovers: pool.spares.takeovers, missed: pool.spares.missed }, { takeovers: 0, missed: 1 });
  assert.equal(pool.anyServing.mean, 0.25);
});

test('a spare standing by takes no work and draws its host\'s idle power', async () => {
  const result = await analyzed(spareDesign({ outage: { atMs: 30000, forMs: 1000 }, spareIdleW: 2, blindRoundRobin: true }));
  assert.equal(instance(result, 'spare').admitted, 0);
  assert.equal(result.simulated.workloads[0].rejected, 0);
  assert.equal(result.simulated.hosts.find(host => host.id === 'Spare').energyJ.mean, 40);
  const watch = result.simulated.watchdogs[0].watches.find(entry => entry.component === 'spare');
  assert.deepEqual({ checksMissed: watch.checksMissed, wrongSuspicions: watch.wrongSuspicions, unnecessaryRestarts: watch.unnecessaryRestarts },
    { checksMissed: 0, wrongSuspicions: 0, unnecessaryRestarts: 0 });
});

test('no exact law covers a workload that reaches a warm spare', async () => {
  const result = await analyzed(spareDesign());
  assert.deepEqual(result.exact.services.map(service => service.status), ['warm-spare']);
});
