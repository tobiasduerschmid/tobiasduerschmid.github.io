// The tactic catalog in the course's vocabulary, the tactics an element offers, their prefilled requests,
// the canvas rows of applied tactics, and where a property tactic is changed.
const assert = require('node:assert/strict');
const test = require('node:test');

const catalogModule = import('../../js/architecture-studio/tactic-catalog.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const diagram = import('../../js/architecture-studio/diagram-model.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');

const topology = { kind: 'topology' };

async function example(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

/** The diagram item for a node or edge of the top-level Architecture diagram. */
async function item(model, id) {
  const { diagramSnapshot } = await diagram;
  const graph = diagramSnapshot(model, topology);
  return [...graph.nodes, ...graph.edges].find(entry => entry.id === id);
}

/** The model with the request recorded under the given application id. */
async function applied(model, id, request) {
  const { elaborateArchitecture } = await engine;
  const next = { ...model, tacticApplications: [...model.tacticApplications ?? [], { id, request }] };
  elaborateArchitecture(next);
  return next;
}

test('the catalog lists the book’s tactics by quality and category', async () => {
  const { tacticCatalog } = await catalogModule;
  const names = (quality, category) => tacticCatalog.filter(entry => entry.quality === quality && entry.category === category).map(entry => entry.name);
  assert.deepEqual(names('Performance', 'Control resource demand'), [
    'Manage sampling rate', 'Limit event response', 'Prioritize events', 'Reduce overhead', 'Bound execution times', 'Increase resource efficiency',
  ]);
  assert.deepEqual(names('Performance', 'Manage resources'), [
    'Increase resources', 'Introduce concurrency', 'Maintain multiple copies of computations', 'Maintain multiple copies of data',
    'Bound queue sizes', 'Schedule resources',
  ]);
  assert.deepEqual(names('Availability', 'Detect faults'), ['Exception detection by timeout', 'Ping/echo', 'Heartbeat', 'Monitor']);
  assert.deepEqual(names('Availability', 'Recover from faults'), ['Active redundancy', 'Passive redundancy', 'Spare', 'Retry', 'Degradation']);
  assert.deepEqual(names('Availability', 'Prevent faults'), ['Removal from service']);
});

test('every entry states its approach, what it promotes and inhibits, each in one sentence', async () => {
  const { tacticCatalog } = await catalogModule;
  for (const entry of tacticCatalog) {
    for (const field of ['approach', 'promotes', 'inhibits']) {
      assert.match(entry[field], /^[A-Z][^.]*\.$/, `${entry.name}: ${field} is one sentence`);
    }
  }
});

test('every rewrite names a tactic the engine defines, and every tactic it cannot express says why', async () => {
  const { tacticCatalog } = await catalogModule;
  const { tacticDefinitions } = await engine;
  const studio = name => tacticCatalog.find(entry => entry.name === name).studio;
  for (const entry of tacticCatalog.filter(item => item.studio.kind === 'rewrite')) {
    assert.ok(Object.hasOwn(tacticDefinitions, entry.studio.tactic), `${entry.name} names ${entry.studio.tactic}`);
  }
  assert.deepEqual(studio('Introduce concurrency'), { kind: 'rewrite', tactic: 'decouple-blocking' });
  assert.deepEqual(studio('Maintain multiple copies of computations'), { kind: 'rewrite', tactic: 'replicate-and-distribute' });
  assert.deepEqual(studio('Bound queue sizes'), { kind: 'rewrite', tactic: 'increase-waiting-capacity' });
  assert.deepEqual(studio('Increase resources'), { kind: 'property', element: 'host', field: 'slots' });
  assert.deepEqual(studio('Prioritize events'), { kind: 'property', element: 'workload', field: 'priority' });
  assert.deepEqual(studio('Schedule resources'), { kind: 'property', element: 'host', field: 'scheduling' });
  assert.deepEqual(studio('Passive redundancy'), { kind: 'rewrite', tactic: 'replicate-and-distribute' });
  assert.equal(studio('Spare').reason, 'A host cannot stay off until it is needed; a warm spare with a long startup time comes closest.');
  assert.equal(studio('Removal from service').reason,
    'An outage at a set time takes a host out of service, but the Studio has no latent faults for it to clear.');
  for (const entry of tacticCatalog.filter(item => item.studio.kind === 'none')) {
    assert.match(entry.studio.reason, /\.$/, `${entry.name} explains why the Studio cannot express it`);
  }
});

test('Ping/echo, Heartbeat and Monitor add a watchdog, and no tactic is refused for lack of an observer', async () => {
  const { tacticCatalog } = await catalogModule;
  const entry = name => tacticCatalog.find(item => item.name === name);
  assert.deepEqual([entry('Ping/echo').studio, entry('Ping/echo').inStudio], [{ kind: 'watchdog', method: 'ping-echo' },
    'A ping/echo watchdog pings the components it watches and restarts one that does not answer in time.']);
  assert.deepEqual([entry('Heartbeat').studio, entry('Heartbeat').inStudio], [{ kind: 'watchdog', method: 'heartbeat' },
    'A heartbeat watchdog expects a heartbeat from every component it watches and restarts one that stays silent.']);
  assert.deepEqual([entry('Monitor').studio, entry('Monitor').inStudio], [{ kind: 'watchdog' },
    'A watchdog is the Studio’s monitor: a component that watches others.'], 'the Monitor card offers both kinds');
  for (const item of tacticCatalog.filter(candidate => candidate.studio.kind === 'none')) {
    assert.doesNotMatch(item.studio.reason, /no component observes another/, `${item.name} keeps the removed reason`);
  }
});

test('a component in either topology view can be watched with a watchdog; other elements and views cannot', async () => {
  const { watchOfferFor } = await catalogModule;
  const relay = await example('relay');
  const decoder = await item(relay, 'instance:decoder1');
  const offer = { label: 'Watch with a watchdog…' };
  assert.deepEqual(watchOfferFor(decoder, topology), offer);
  assert.deepEqual(watchOfferFor(decoder, { kind: 'topology', concern: 'availability' }), offer);
  assert.deepEqual(watchOfferFor(decoder, { kind: 'topology', assembly: 'Link' }), offer, 'a part of an assembly can be watched');
  assert.equal(watchOfferFor(decoder, { kind: 'deployment' }), null);
  const checkout = await example('checkout');
  assert.equal(watchOfferFor(await item(checkout, 'connection:read-stock'), topology), null);
});

test('a component with an incoming connection offers replication and a larger waiting capacity', async () => {
  const { tacticsFor } = await catalogModule;
  const relay = await example('relay');
  assert.deepEqual(tacticsFor(await item(relay, 'instance:decoder1'), topology, relay), [
    { tactic: 'replicate-and-distribute', label: 'Replicate and distribute…' },
    { tactic: 'increase-waiting-capacity', label: 'Increase waiting capacity…' },
  ]);
  assert.deepEqual(tacticsFor(await item(relay, 'instance:receiver'), topology, relay).map(entry => entry.tactic),
    ['increase-waiting-capacity'], 'the receiver has no incoming connection to distribute');
});

test('a blocking call offers decoupling; a queued connection offers no tactic', async () => {
  const { tacticsFor } = await catalogModule;
  const checkout = await example('checkout');
  assert.deepEqual(tacticsFor(await item(checkout, 'connection:read-stock'), topology, checkout),
    [{ tactic: 'decouple-blocking', label: 'Decouple (introduce concurrency)…' }]);
  const relay = await example('relay');
  assert.deepEqual(tacticsFor(await item(relay, 'connection:live-alert'), topology, relay), []);
});

test('a definition inside an assembly offers no tactic, since a tactic applies to an occurrence', async () => {
  const { tacticsFor } = await catalogModule;
  const { diagramSnapshot } = await diagram;
  const nested = await example('nested');
  const view = { kind: 'topology', assembly: 'Link' };
  const marker = diagramSnapshot(nested, view).nodes.find(node => node.kind === 'instance');
  assert.deepEqual(tacticsFor(marker, view, nested), []);
});

test('each offered tactic is prefilled with a request the engine accepts', async () => {
  const { tacticRequestFor } = await catalogModule;
  const { inspectArchitecture, planTactic } = await engine;
  const relay = await example('relay');
  const inspection = inspectArchitecture(relay);
  const decoder = await item(relay, 'instance:decoder1');

  const capacity = tacticRequestFor('increase-waiting-capacity', decoder, inspection);
  assert.equal(capacity.id, 'tactic-1');
  assert.equal(capacity.request.instanceId, 'decoder1');
  assert.deepEqual(planTactic(relay, capacity.request).edits.map(edit => [edit.id, edit.field, edit.after]), [['decoder1', 'queue', 32]]);

  const replicate = tacticRequestFor('replicate-and-distribute', decoder, inspection);
  assert.equal(replicate.request.ingressConnectionId, 'dispatch1');
  assert.ok(planTactic(relay, replicate.request).edits.some(edit => edit.copiedFrom?.sourceId === 'decoder1'));

  const checkout = await example('checkout');
  const decouple = tacticRequestFor('decouple-blocking', await item(checkout, 'connection:read-stock'), inspectArchitecture(checkout));
  assert.equal(decouple.request.connectionId, 'read-stock');
  assert.ok(planTactic(checkout, decouple.request).edits.some(edit => edit.id === 'read-stock' && edit.after === 'queue'));
});

test('a request for a nested member names it by its occurrence path', async () => {
  const { tacticRequestFor } = await catalogModule;
  const { inspectArchitecture, planTactic } = await engine;
  const nested = await example('nested');
  const inspection = inspectArchitecture(nested);
  const { request } = tacticRequestFor('increase-waiting-capacity', { kind: 'instance', record: { id: 'left/inner/work' } }, inspection);
  assert.equal(request.instanceId, 'left/inner/work');
  assert.doesNotThrow(() => planTactic(nested, request));
});

test('a larger capacity starts from the effective capacity after earlier tactics', async () => {
  const { tacticRequestFor } = await catalogModule;
  const { inspectArchitecture, planTactic } = await engine;
  const relay = await applied(await example('relay'), 'tunedQueue', { id: 'increase-waiting-capacity', instanceId: 'decoder1', capacity: 32 });
  const next = tacticRequestFor('increase-waiting-capacity', await item(relay, 'instance:decoder1'), inspectArchitecture(relay));
  assert.equal(next.id, 'tactic-1');
  assert.equal(next.request.capacity, 64);
  assert.doesNotThrow(() => planTactic(relay, next.request));
});

test('a tactic applied inside an assembly tags the top-level occurrence that holds it', async () => {
  const { appliedTacticRows } = await catalogModule;
  const { inspectArchitecture } = await engine;
  const nested = await applied(await example('nested'), 'tunedQueue', { id: 'increase-waiting-capacity', instanceId: 'left/inner/work', capacity: 32 });
  const rows = appliedTacticRows(inspectArchitecture(nested));
  assert.deepEqual(rows.get('assembly:left'), [{
    kind: 'tactic', applicationId: 'tunedQueue', text: 'tactic tunedQueue',
    target: { tactic: 'tunedQueue' }, action: 'Edit tactic tunedQueue',
  }]);
  assert.equal(rows.get('assembly:right'), undefined);
});

test('replicas tag the component they copy once, and no other component', async () => {
  const { appliedTacticRows } = await catalogModule;
  const { inspectArchitecture } = await engine;
  const relay = await example('relay');
  const scaled = await applied(relay, 'scaleOut', {
    id: 'replicate-and-distribute', instanceId: 'decoder1', ingressConnectionId: 'dispatch1', replicas: [{ id: 'decoder5', host: 'Operations' }], requireDistinctHosts: false,
  });
  const rows = appliedTacticRows(inspectArchitecture(scaled));
  assert.deepEqual(rows.get('instance:decoder1').map(row => row.text), ['tactic scaleOut']);
  const tagged = [...rows.keys()].filter(id => id.startsWith('instance:'));
  assert.deepEqual(tagged, ['instance:decoder1']);
  assert.equal(appliedTacticRows(inspectArchitecture(relay)).size, 0, 'no tactic, no row');
});

test('properties show the value a tactic makes effective beside the authored field', async () => {
  const { effectiveValues } = await catalogModule;
  const { inspectArchitecture } = await engine;
  const relay = await applied(await example('relay'), 'tunedQueue', { id: 'increase-waiting-capacity', instanceId: 'decoder1', capacity: 32 });
  const inspection = inspectArchitecture(relay);
  assert.deepEqual(effectiveValues(await item(relay, 'instance:decoder1'), topology, inspection),
    [{ field: 'queue', text: 'Effective with tunedQueue: 32' }]);
  assert.deepEqual(effectiveValues(await item(relay, 'instance:decoder2'), topology, inspection), []);

  const checkout = await example('checkout');
  const decoupled = await applied(checkout, 'async', { id: 'decouple-blocking', connectionId: 'read-stock', delayMs: 0, capacity: 16,
    workloadId: checkout.workloads[0].id, branchCompletion: 'inventoryRead.store', branchDeadlineMs: 500 });
  const mode = effectiveValues(await item(decoupled, 'connection:read-stock'), topology, inspectArchitecture(decoupled))
    .find(value => value.field === 'mode');
  assert.deepEqual(mode, { field: 'mode', text: 'Effective with async: Queued' });
});

test('a property tactic opens the selected element of its kind, or the first one', async () => {
  const { propertyLocation, tacticCatalog } = await catalogModule;
  const relay = await example('relay');
  const resources = tacticCatalog.find(entry => entry.name === 'Increase resources').studio;
  const deployment = { kind: 'deployment' };
  assert.deepEqual(propertyLocation(resources, { view: deployment, item: { kind: 'host', id: 'host:Compute', record: { id: 'Compute' } } }, relay),
    { target: { view: deployment, kind: 'node', id: 'host:Compute' }, field: 'slots' });
  assert.deepEqual(propertyLocation(resources, { view: topology, item: await item(relay, 'instance:alerts') }, relay),
    { target: { view: deployment, kind: 'node', id: 'host:Operations' }, field: 'slots' }, 'a selected component leads to its host');
  assert.deepEqual(propertyLocation(resources, null, relay), { target: { view: deployment, kind: 'node', id: 'host:Antenna' }, field: 'slots' });

  const sampling = tacticCatalog.find(entry => entry.name === 'Manage sampling rate').studio;
  assert.deepEqual(propertyLocation(sampling, null, relay),
    { target: { view: { kind: 'workload' }, kind: 'node', id: 'workload:contact' }, field: 'rate' });
  const limit = tacticCatalog.find(entry => entry.name === 'Limit event response').studio;
  assert.match(propertyLocation(limit, null, relay).reason, /no named connector/);
});

test('the catalog opens on the category that fits the chosen tactic or the selected element, and none from nowhere', async () => {
  const { tacticCategoryFor } = await catalogModule;
  const relay = await example('relay');
  const manage = { quality: 'Performance', category: 'Manage resources' };
  assert.deepEqual(tacticCategoryFor({ tactic: 'increase-waiting-capacity' }), manage, 'Bound queue sizes');
  assert.deepEqual(tacticCategoryFor({ tactic: 'decouple-blocking' }), manage, 'Introduce concurrency');
  assert.deepEqual(tacticCategoryFor({ selection: { view: topology, item: await item(relay, 'instance:decoder1') }, model: relay }), manage,
    'a component opens on the first tactic it offers');
  const deployment = { kind: 'deployment' };
  assert.deepEqual(tacticCategoryFor({ selection: { view: deployment, item: { kind: 'host', record: { id: 'Compute' } } }, model: relay }), manage,
    'a host opens on Increase resources, its processing lanes');
  assert.deepEqual(tacticCategoryFor({ selection: { view: { kind: 'workload' }, item: { kind: 'workload', record: { id: 'contact' } } }, model: relay }),
    { quality: 'Performance', category: 'Control resource demand' }, 'a workload opens on Manage sampling rate, its rate');
  assert.equal(tacticCategoryFor({ selection: null, model: relay }), null);
  assert.equal(tacticCategoryFor(), null);
});

test('replicating a watched component tags the component, not the watchdog\'s connector', async () => {
  const { appliedTacticRows } = await catalogModule;
  const { inspectArchitecture } = await engine;
  const { gatedDesign } = require('./helpers/architecture-studio-watch-models.js');
  const design = { ...gatedDesign(), tacticApplications: [{ id: 'scaleOut', request: {
    id: 'replicate-and-distribute', instanceId: 'worker', ingressConnectionId: 'handoff', requireDistinctHosts: false,
    replicas: [{ id: 'worker2', host: 'Machine' }],
  } }] };
  const rows = appliedTacticRows(inspectArchitecture(design));
  assert.deepEqual(rows.get('instance:worker').map(row => row.text), ['tactic scaleOut']);
});
