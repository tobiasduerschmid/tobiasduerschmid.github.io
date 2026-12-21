// Overlay rows: allocation, workload, and result annotations that the Architecture and Deployment
// diagrams show on request, one list of rows per diagram node.
const assert = require('node:assert/strict');
const test = require('node:test');

const overlays = import('../../js/architecture-studio/diagram-overlays.mjs');
const diagram = import('../../js/architecture-studio/diagram-model.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');

const topology = { kind: 'topology' };
const deployment = { kind: 'deployment' };
const all = new Set(['allocation', 'workloads', 'results']);

async function example(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

/** The rows of one node for the given view and overlays, with a run of the model when results are asked for. */
async function rowsFor(model, view, active, { run = active.has('results') } = {}) {
  const { overlayRows } = await overlays;
  const { diagramSnapshot } = await diagram;
  const { analyzeArchitecture, inspectArchitecture } = await engine;
  const inspection = inspectArchitecture(model);
  const result = run ? analyzeArchitecture(model) : undefined;
  return overlayRows(diagramSnapshot(model, view), view, { model, inspection, result, active });
}
const texts = rows => (rows ?? []).map(row => row.text);

test('no overlay is active: no node gets a row', async () => {
  const relay = await example('relay');
  for (const view of [topology, deployment]) {
    const rows = await rowsFor(relay, view, new Set(), { run: true });
    assert.equal(rows.size, 0, `${view.kind} has no rows without an active overlay`);
  }
});

test('allocation names the host of each component and opens it in Deployment', async () => {
  const rows = await rowsFor(await example('relay'), topology, new Set(['allocation']));
  assert.deepEqual(rows.get('instance:decoder1'), [{
    kind: 'allocation', text: '{host = Compute}',
    target: { view: deployment, kind: 'node', id: 'instance:decoder1' }, action: 'Open decoder1 in Deployment',
  }]);
  assert.deepEqual(texts(rows.get('instance:receiver')), ['{host = Antenna}']);
});

test('allocation adds nothing to Deployment, which already shows it', async () => {
  const rows = await rowsFor(await example('relay'), deployment, new Set(['allocation']));
  assert.equal(rows.size, 0);
});

test('an assembly lists the host of each of its host roles', async () => {
  const model = await example('nested');
  const rows = await rowsFor(model, topology, new Set(['allocation']));
  const [left] = model.assemblies;
  const expected = Object.entries(left.hosts).map(([role, host]) => `{${role} = ${host}}`);
  assert.deepEqual(texts(rows.get(`assembly:${left.id}`)), expected);
});

test('workloads mark where each workload arrives and completes, and open the workload', async () => {
  const relay = await example('relay');
  const rows = await rowsFor(relay, topology, new Set(['workloads']));
  assert.deepEqual(rows.get('instance:receiver'), [{
    kind: 'workloads', text: 'contact arrives at receive', target: { view: { kind: 'workload' }, kind: 'node', id: 'workload:contact' },
    action: 'Open workload contact',
  }]);
  assert.deepEqual(texts(rows.get('instance:archive')), ['contact completes at written']);
  assert.equal(rows.get('instance:decoder1'), undefined, 'a component the workload only passes through has no row');
});

test('results on a component: served, waiting and processing as in the time table', async () => {
  const rows = await rowsFor(await example('relay'), topology, new Set(['results']));
  assert.deepEqual(rows.get('instance:decoder1'), [{ kind: 'results', text: '160 served · wait 0 ms · work 820 ms' }]);
});

test('results on a host: its utilization in Deployment', async () => {
  const rows = await rowsFor(await example('relay'), deployment, new Set(['results']));
  assert.deepEqual(rows.get('host:Compute'), [{ kind: 'results', text: '71% busy' }]);
  assert.equal(rows.get('instance:decoder1'), undefined, 'Deployment shows results on hosts only');
});

test('results name rejected arrivals when positive and replicas when above one', async () => {
  const { componentResultText } = await overlays;
  const row = { kind: 'component', id: 'worker', completed: 640, waitingMs: 3.25, processingMs: 820, rejected: 12, replicas: 3 };
  assert.equal(componentResultText(row), '640 served · wait 3.3 ms · work 820 ms · 12 rejected · 3 replicas');
  assert.equal(componentResultText({ ...row, rejected: 0, replicas: 1 }), '640 served · wait 3.3 ms · work 820 ms');
});

test('a component that never ran reads as zero served, not as a missing number', async () => {
  const { componentResultText } = await overlays;
  const text = componentResultText({ kind: 'component', id: 'idle', completed: 0, waitingMs: null, processingMs: null, rejected: 0, replicas: 1 });
  assert.equal(text, '0 served');
});

test('a host without a utilization sample says so', async () => {
  const { hostResultText } = await overlays;
  assert.equal(hostResultText({ id: 'Spare', utilization: null }), 'Utilization unavailable');
});

test('a host that scheduled jobs ahead of earlier arrivals says how many', async () => {
  const { hostResultText } = await overlays;
  assert.equal(hostResultText({ utilization: 0.5, reordered: 3 }), '50% busy · 3 ahead of earlier arrivals');
  assert.equal(hostResultText({ utilization: 0.5, reordered: 0 }), '50% busy');
});

test('nested members show their results on the assembly that contains them', async () => {
  const model = await example('nested');
  const rows = await rowsFor(model, topology, new Set(['results']));
  const left = texts(rows.get('assembly:left'));
  assert.equal(left.length, 2, 'one row per nested member');
  assert.ok(left.every(text => /^(inner\/work|marker): 20 served · wait [\d.]+ ms · work [\d.]+ ms$/.test(text)), left.join(' | '));
});

test('results rows need a result: without one, the Results overlay adds nothing', async () => {
  const rows = await rowsFor(await example('relay'), topology, new Set(['results']), { run: false });
  assert.equal(rows.size, 0);
});

test('rows keep the overlay order: allocation, then workloads, then results', async () => {
  const rows = await rowsFor(await example('relay'), topology, all);
  assert.deepEqual(rows.get('instance:receiver').map(row => row.kind), ['allocation', 'workloads', 'results']);
});

test('combined row sources keep each source and its order per node', async () => {
  const { combineRows } = await overlays;
  const first = new Map([['a', [{ kind: 'allocation', text: '1' }]]]);
  const second = new Map([['a', [{ kind: 'tactic', text: '2' }]], ['b', [{ kind: 'tactic', text: '3' }]]]);
  assert.deepEqual(texts(combineRows(first, second).get('a')), ['1', '2']);
  assert.deepEqual(texts(combineRows(first, second).get('b')), ['3']);
});
