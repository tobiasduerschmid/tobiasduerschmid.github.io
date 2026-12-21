// Watched components and the replication tactic (design section 3a): every replica of a watched component is watched
// by the same watchdogs, the pool of copies reports when at least one copy served, and every other typed connector
// still refuses replication. Every design comes from `watchedDesign`, with a gate in front of the worker so that the
// tactic has an ingress to distribute.
const assert = require('node:assert/strict');
const test = require('node:test');
const { gatedDesign } = require('./helpers/architecture-studio-watch-models.js');

const engine = import('../../js/architecture-studio/analysis.mjs');
const dsl = import('../../js/architecture-studio/studio-dsl.mjs');

const members = ['worker', 'worker2', 'worker3'];
const replicate = {
  id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff', requireDistinctHosts: false,
  replicas: [{ id: 'worker2', host: 'Machine' }, { id: 'worker3', host: 'Machine' }],
};
const replicationRefusal = connector =>
  `The named connector ${connector} attaches to this instance. This tactic copies point bindings. Place and attach replicas explicitly for this protocol.`;

async function analyzed(document) {
  const { analyzeArchitecture, validateArchitecture } = await engine;
  assert.deepEqual(validateArchitecture(document, { forRun: true }), [], 'the model is valid for a run');
  return analyzeArchitecture(document);
}

const watchesOf = (result, watchdog) => result.simulated.watchdogs.find(entry => entry.id === watchdog).watches;
const availabilityOf = (result, id) => result.simulated.instances.find(entry => entry.id === id).availability;

/** Every replica is watched, has been detected after a crash, and has at most the one outage a run can leave open. */
function assertEveryReplicaWatched(result, replications = 1) {
  const watches = watchesOf(result, 'monitor');
  assert.deepEqual(watches.map(watch => watch.component).sort(), members);
  for (const watch of watches) assert.ok(watch.detected >= 1, `${watch.component}: ${watch.detected} detections`);
  for (const id of members) {
    const { openOutages } = availabilityOf(result, id);
    assert.ok(openOutages <= replications, `${id}: ${openOutages} open outages`);
  }
}

/** The design with the tactic saved, so that the copies are generated each time the design is expanded. */
const withSavedTactic = design => ({ ...design, tacticApplications: [{ id: 'scaleOut', request: replicate }] });

const savedRuns = {};
function savedReplication(method) {
  savedRuns[method] ??= analyzed(withSavedTactic(gatedDesign({ method })));
  return savedRuns[method];
}

test('replicating a watched component watches every replica', async () => {
  const { planTactic } = await engine;
  for (const method of ['ping-echo', 'heartbeat']) {
    // A document without saved tactics takes the tactic's design as its own, with the copies written out.
    const applied = planTactic(gatedDesign({ method }), replicate).after;
    assert.equal(applied.tacticApplications, undefined);
    assertEveryReplicaWatched(await analyzed(applied));
    assertEveryReplicaWatched(await savedReplication(method));
  }
});

test('a watchdog added later watches the replicas', async () => {
  const { applyArchitectureDsl, printArchitectureDsl } = await dsl;
  const { parseArchitecture, validateArchitecture } = await engine;
  const watched = gatedDesign();
  const unwatched = structuredClone(watched);
  unwatched.instances = unwatched.instances.filter(instance => instance.id !== 'monitor');
  unwatched.connectorInstances = [];
  Object.assign(unwatched, withSavedTactic(unwatched));
  assert.deepEqual(validateArchitecture(unwatched, { forRun: true }), [], 'the replicated design runs without a watchdog');

  const later = { ...structuredClone(unwatched), instances: structuredClone(watched.instances),
    connectorInstances: structuredClone(watched.connectorInstances) };
  assertEveryReplicaWatched(await analyzed(later));

  const topology = { kind: 'topology' };
  const text = applyArchitectureDsl(later, topology, printArchitectureDsl(later, topology));
  assert.deepEqual(text, later, 'the Architecture text keeps the saved tactic and the watchdog');
  const file = parseArchitecture(JSON.stringify(later));
  assert.deepEqual(file, later, 'the file keeps the saved tactic and the watchdog');
  assertEveryReplicaWatched(await analyzed(file));
});

/** The time in [0, horizon) in which at least one of the rows is serving, from the first run's timeline. */
function servingUnion(rows, horizonMs) {
  const edges = rows.flatMap(intervals => intervals.filter(interval => interval.state === 'serving')
    .flatMap(({ fromMs, toMs }) => [[fromMs, 1], [toMs, -1]]));
  edges.sort((first, second) => first[0] - second[0] || first[1] - second[1]);
  let serving = 0;
  let since = 0;
  let total = 0;
  for (const [time, change] of edges) {
    if (serving === 0 && change > 0) since = time;
    serving += change;
    if (serving === 0) total += time - since;
  }
  assert.equal(serving, 0);
  return total / horizonMs;
}

test('the pool serves while one copy does', async () => {
  const result = await savedReplication('ping-echo');
  assert.equal(result.simulated.pools.length, 1);
  const [pool] = result.simulated.pools;
  assert.deepEqual([...pool.members].sort(), members);
  for (const id of members) {
    const { uptime } = availabilityOf(result, id);
    assert.ok(pool.anyServing.mean >= uptime.mean, `${id}: the pool serves ${pool.anyServing.mean}, the copy ${uptime.mean}`);
  }

  // On a run short enough for the timeline to keep every interval, the pool's share is the union of the copies' serving.
  const short = await analyzed(withSavedTactic(gatedDesign({ horizonMs: 60000 })));
  const { availabilityTimeline: timeline } = short;
  assert.equal(timeline.omitted, 0);
  const rows = members.map(id => timeline.rows.find(row => row.id === id).intervals);
  const expected = servingUnion(rows, timeline.horizonMs);
  assert.ok(expected < 1, 'the copies were down together at least once');
  assert.ok(Math.abs(short.simulated.pools[0].anyServing.mean - expected) < 1e-9,
    `the pool serves ${short.simulated.pools[0].anyServing.mean}, the copies' union ${expected}`);
});

test('other typed connectors still refuse replication', async () => {
  const { planTactic, validateArchitecture } = await engine;
  const design = gatedDesign();
  design.connectorTypes.push({ id: 'Bus', kind: 'publish-subscribe',
    roles: [{ id: 'publisher', direction: 'input', event: 'Job' }, { id: 'subscriber', direction: 'output', event: 'Job' }] });
  design.connectorInstances.push({ id: 'bus', type: 'Bus', attachments: [{ role: 'publisher', endpoint: 'worker.send' }] });
  assert.deepEqual(validateArchitecture(design), []);
  assert.throws(() => planTactic(design, replicate),
    error => error.issues.some(issue => issue.path === 'instanceId' && issue.message === replicationRefusal('bus')));
});

test('a watchdog cannot be replicated', async () => {
  const { planTactic } = await engine;
  const request = { ...replicate, instanceId: 'monitor', replicas: [{ id: 'monitor2', host: 'Machine' }] };
  assert.throws(() => planTactic(gatedDesign(), request),
    error => error.issues.some(issue => issue.path === 'instanceId' && issue.message === replicationRefusal('watch')));
});

const warmSpare = {
  id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff', requireDistinctHosts: false,
  replicas: [{ id: 'spare', host: 'Machine', standby: true }],
};

test('a warm spare needs a watched template', async () => {
  const { planTactic, TacticApplicationError } = await engine;
  const unwatched = gatedDesign();
  unwatched.instances = unwatched.instances.filter(instance => instance.id !== 'monitor');
  unwatched.connectorInstances = [];
  assert.throws(() => planTactic(unwatched, warmSpare), error => error instanceof TacticApplicationError
    && error.issues.some(issue => issue.path === 'instanceId'
      && issue.message === 'A warm spare takes over when a watchdog suspects the replica it stands in for. Watch the component with a watchdog first.'));
});

test('a warm spare is a copy that stands by, watched like its template', async () => {
  const { planTactic, elaborateArchitecture } = await engine;
  const design = gatedDesign({ method: 'heartbeat' });
  assert.equal(planTactic(design, warmSpare).after.instances.find(instance => instance.id === 'spare').standby, true);
  // Saved as a decision, the tactic generates the spare each time the design is elaborated.
  const elaborated = elaborateArchitecture({ ...design, tacticApplications: [{ id: 'spare', request: warmSpare }] });
  assert.deepEqual(elaborated.model.instances.filter(instance => instance.standby).map(instance => instance.id), ['spare']);
  const watch = elaborated.namedConnectors.find(connector => connector.kind === 'heartbeat');
  assert.ok(watch.attachments.some(binding => binding.endpoint === 'spare.heartbeat'), 'the spare is watched');
});

test('only a replica that Replicate and distribute adds can be a warm spare', async () => {
  const { validateArchitecture } = await engine;
  const design = gatedDesign();
  design.instances[1].standby = true;
  assert.deepEqual(validateArchitecture(design).filter(issue => issue.path === 'instances[1].standby'),
    [{ path: 'instances[1].standby', message: 'Only a replica that Replicate and distribute adds can be a warm spare.' }]);
});
