const test = require('node:test');
const assert = require('node:assert/strict');

test('Availability focuses on monitoring: work lines muted, work ports quiet, monitoring marked', async () => {
  const { availabilityFocus } = await import('../../js/architecture-studio/monitoring-filter.mjs');
  const model = { types: [{ id: 'Worker' }, { id: 'Dog', watch: { method: 'heartbeat' } }], connectorTypes: [] };
  const worker = { id: 'instance:worker', kind: 'instance', record: { type: 'Worker' },
    ports: [{ id: 'receive' }, { id: 'beat' }] };
  const sink = { id: 'instance:sink', kind: 'instance', record: { type: 'Worker' }, ports: [{ id: 'receive' }] };
  const dog = { id: 'instance:dog', kind: 'instance', record: { type: 'Dog' }, ports: [{ id: 'heartbeat' }] };
  const work = { from: { node: worker.id, port: 'receive' }, to: { node: sink.id, port: 'receive' }, id: 'connection:work' };
  const watch = { from: { node: worker.id, port: 'beat' }, to: { node: dog.id, port: 'heartbeat' }, id: 'connection:watch' };
  const graph = { nodes: [worker, sink, dog], edges: [work, watch] };
  const architecture = { nodes: [worker, sink], edges: [work] };

  const focused = availabilityFocus(graph, architecture, model);
  const node = id => focused.nodes.find(item => item.id === id);
  const port = (id, name) => node(id).ports.find(item => item.id === name);
  const edge = id => focused.edges.find(item => item.id === id);

  assert.equal(edge('connection:work').muted, true);
  assert.equal(edge('connection:work').availability, undefined);
  assert.equal(edge('connection:watch').availability, true);
  assert.equal(edge('connection:watch').muted, undefined);
  assert.equal(port(worker.id, 'receive').quiet, true, 'a work port is drawn without its labels');
  assert.equal(port(worker.id, 'beat').availability, true, 'a port a monitoring line uses glows');
  assert.equal(port(worker.id, 'beat').quiet, undefined);
  assert.equal(node(dog.id).availability, true, 'the watchdog glows');
  assert.equal(port(dog.id, 'heartbeat').availability, true);
  assert.equal(node(worker.id).availability, undefined, 'a watched component itself does not glow');
});

test('a port monitoring gave a type stays labelled before any line uses it', async () => {
  const { availabilityFocus } = await import('../../js/architecture-studio/monitoring-filter.mjs');
  const model = { types: [{ id: 'Worker', heartbeats: [{ output: 'beat' }] }], connectorTypes: [] };
  const worker = { id: 'instance:worker', kind: 'instance', record: { type: 'Worker' }, ports: [{ id: 'beat' }, { id: 'receive' }] };
  const graph = { nodes: [worker], edges: [] };
  const focused = availabilityFocus(graph, graph, model);
  assert.equal(focused.nodes[0].ports.find(item => item.id === 'beat').availability, true);
  assert.equal(focused.nodes[0].ports.find(item => item.id === 'receive').quiet, true);
});
