const assert = require('node:assert/strict');
const test = require('node:test');
const api = import('../../js/architecture-studio/analysis.mjs');

const port = id => ({ id, event: 'Item' });
const stage = { id: 'Stage', inputs: [port('in')], outputs: [port('out'), port('other')],
  handlers: [{ input: 'in', outcomes: [{ probability: 1, durationMs: 1, emit: ['out'] }] }] };
const member = (id, host = 'A', type = 'Stage') => ({ id, type, host, queue: 2 });
const wire = (from, to, mode = 'queue') => ({ id: `${from}-${to}`, from: `${from}.out`, to: `${to}.in`, mode, delayMs: 0 });
const claim = (profile, roles) => ({ id: 'study', profile, roles });
const model = (instances, connections = []) => ({
  version: 1, title: 'Structural constraint fixture', types: [structuredClone(stage)], instances, connections,
  hosts: ['A', 'B', 'C'].map(id => ({ id, slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 })),
  workloads: [], experiment: { horizonMs: 10, replications: 1, seed: 7 },
});
const roleBindings = (source, receive, kind) => ({
  connectorTypes: [{ id: 'Channel', kind, roles: [{ ...port('sender'), direction: 'input' }, { ...port('receiver'), direction: 'output' }] }],
  connectorInstances: [{ id: 'channel', type: 'Channel', attachments: [
    ...source.map(id => ({ role: 'sender', endpoint: `${id}.out` })),
    ...receive.map(id => ({ role: 'receiver', endpoint: `${id}.in` })),
  ] }],
});

test('logical runtime tiers permit co-location while a physical-tier deployment claim detects a shared device', async () => {
  const { evaluateStyleClaim } = await api;
  const design = model([member('front', 'A'), member('logic', 'B'), member('records', 'C')],
    [wire('front', 'logic', 'call'), wire('logic', 'records', 'call')]);
  const roles = { presentation: ['front'], application: ['logic'], data: ['records'] };
  const deployment = claim('physical-tiers', roles);
  assert.deepEqual(evaluateStyleClaim(design, deployment), []);
  design.instances[1].host = 'A';
  assert.ok(evaluateStyleClaim(design, deployment).some(issue => issue.message.includes('A') && issue.instanceId));
  const tiers = claim('n-tier', roles);
  assert.deepEqual(evaluateStyleClaim(design, tiers), []);
  const layers = claim('layered', roles);
  assert.deepEqual(evaluateStyleClaim(design, layers), []);
  design.connections.push({ ...wire('front', 'records', 'call'), from: 'front.other' });
  assert.ok(evaluateStyleClaim(design, tiers).some(issue => issue.connectorId === 'front-records'));
  assert.ok(evaluateStyleClaim(design, layers).some(issue => issue.connectorId === 'front-records'));
});

test('a named message queue can occupy the channel role; replacing its protocol with broadcast is visible', async () => {
  const { evaluateStyleClaim } = await api;
  const design = Object.assign(model([member('source'), member('sink')]), roleBindings(['source'], ['sink'], 'message-queue'));
  const messaging = claim('asynchronous-messaging', { producer: ['source'], queue: ['channel'], consumer: ['sink'] });
  assert.deepEqual(evaluateStyleClaim(design, messaging), []);
  design.connectorTypes[0].kind = 'broadcast';
  assert.ok(evaluateStyleClaim(design, messaging).some(issue => issue.connectorId === 'channel'));
});

test('fork/join requires a real correlation barrier for at least two distinct branches', async () => {
  const { evaluateStyleClaim } = await api;
  const design = Object.assign(model(['origin', 'photo', 'rights', 'catalog'].map(id => member(id))),
    roleBindings(['origin'], ['photo', 'rights'], 'broadcast'));
  design.connectorTypes.push({ ...design.connectorTypes[0], id: 'WaitForBoth', kind: 'correlated-join' });
  design.connectorInstances.push({ id: 'gate', type: 'WaitForBoth', attachments: [
    { role: 'sender', endpoint: 'photo.out' }, { role: 'sender', endpoint: 'rights.out' },
    { role: 'receiver', endpoint: 'catalog.in' },
  ] });
  const forkJoin = claim('fork-join', { fork: ['origin'], branch: ['photo', 'rights'], join: ['gate'], sink: ['catalog'] });
  assert.deepEqual(evaluateStyleClaim(design, forkJoin), []);
  const independent = structuredClone(design);
  independent.connectorInstances.shift();
  independent.connections = [wire('origin', 'photo'), { ...wire('origin', 'rights'), from: 'origin.other' }];
  assert.ok(evaluateStyleClaim(independent, forkJoin).some(issue => issue.instanceId === 'origin'),
    'Unrelated output emissions do not establish the same request was forked to both branches.');
  design.connectorTypes[1].kind = 'broadcast';
  assert.ok(evaluateStyleClaim(design, forkJoin).some(issue => issue.connectorId === 'gate'));
});

test('a store claim needs typed operations for reading and changing its own finite state', async () => {
  const { evaluateStyleClaim } = await api;
  const design = model([member('cell')]);
  const store = design.types[0];
  Object.assign(store, { states: ['old', 'new'], initialState: 'old' });
  store.inputs.push(port('read'));
  store.handlers[0].outcomes[0].nextState = 'new';
  store.handlers.push({ input: 'read', state: 'new', outcomes: [{ probability: 1, durationMs: 0, emit: ['out'] }] });
  const declared = claim('repository', { store: ['cell'] });
  assert.deepEqual(evaluateStyleClaim(design, declared), []);
  delete store.handlers[0].outcomes[0].nextState;
  assert.ok(evaluateStyleClaim(design, declared).some(issue => issue.instanceId === 'cell'));
});

test('complete-batch requires a state-guarded collecting step and a releasing step for the same input', async () => {
  const { evaluateStyleClaim } = await api;
  const design = model([member('gate', 'A', 'Gate'), member('archive')], [wire('gate', 'archive')]);
  const gate = { ...structuredClone(stage), id: 'Gate', states: ['empty', 'partial'], initialState: 'empty',
    handlers: [
      { input: 'in', state: 'empty', outcomes: [{ probability: 1, durationMs: 0, emit: [], nextState: 'partial' }] },
      { input: 'in', state: 'partial', outcomes: [{ probability: 1, durationMs: 0, emit: ['out'], nextState: 'empty' }] },
    ] };
  design.types.push(gate);
  const batch = claim('batch-sequential', { gate: ['gate'], consumer: ['archive'] });
  assert.deepEqual(evaluateStyleClaim(design, batch), []);
  gate.handlers[0].outcomes[0].emit = ['out'];
  assert.ok(evaluateStyleClaim(design, batch).some(issue => issue.instanceId === 'gate'));
});

test('peer symmetry detects a client that only invokes, and process control requires a returning measurement', async () => {
  const { evaluateStyleClaim } = await api;
  const peers = model([member('left'), member('right')], [wire('left', 'right'), wire('right', 'left')]);
  const claimPeers = claim('peer-to-peer', { peer: ['left', 'right'] });
  assert.deepEqual(evaluateStyleClaim(peers, claimPeers), []);
  peers.connections.pop();
  assert.ok(evaluateStyleClaim(peers, claimPeers).some(issue => issue.instanceId === 'left'));

  const control = model(['sensor', 'brain', 'motor', 'plant'].map(id => member(id)),
    [wire('sensor', 'brain'), wire('brain', 'motor'), wire('motor', 'plant'), wire('plant', 'sensor')]);
  const loop = claim('process-control', { sensor: ['sensor'], controller: ['brain'], actuator: ['motor'], plant: ['plant'] });
  assert.deepEqual(evaluateStyleClaim(control, loop), []);
  control.connections.pop();
  assert.ok(evaluateStyleClaim(control, loop).some(issue => issue.fromRole === 'plant' && issue.toRole === 'sensor'));
});

test('a workflow step disconnected from the declared input still fails when it can reach the output', async () => {
  const { evaluateStyleClaim } = await api;
  const design = model(['source', 'first', 'second', 'sink'].map(id => member(id)),
    [wire('source', 'first'), wire('first', 'sink'), wire('source', 'second'), wire('second', 'sink')]);
  const workflow = claim('workflow', { source: ['source'], step: ['first', 'second'], sink: ['sink'] });
  assert.deepEqual(evaluateStyleClaim(design, workflow), []);
  design.connections = design.connections.filter(connection => connection.id !== 'source-second');
  assert.ok(evaluateStyleClaim(design, workflow).some(issue => issue.instanceId === 'second'));
});

test('service, call and component profiles diagnose their own missing typed collaborator', async () => {
  const { evaluateStyleClaim } = await api;
  const cases = [
    ['call-return', { caller: ['client'], callee: ['worker'] }, [wire('client', 'worker', 'call')]],
    ['client-server', { client: ['client'], server: ['worker'] }, [wire('client', 'worker', 'call')]],
    ['main-subroutine', { main: ['client'], subroutine: ['worker'] }, [wire('client', 'worker', 'call')]],
    ['component-based', { component: ['client', 'worker'] }, [wire('client', 'worker')]],
    ['broker', { client: ['client'], broker: ['middle'], service: ['worker'] }, [wire('client', 'middle'), wire('middle', 'worker')]],
    ['service-oriented', { client: ['client'], registry: ['middle'], provider: ['worker'] },
      [wire('client', 'middle', 'call'), { ...wire('client', 'worker', 'call'), from: 'client.other' }]],
  ];
  for (const [profile, roles, wires] of cases) {
    const design = model(['client', 'middle', 'worker'].map(id => member(id)), wires);
    const declared = claim(profile, roles);
    assert.deepEqual(evaluateStyleClaim(design, declared), [], profile);
    design.connections = wires.slice(0, -1);
    assert.ok(evaluateStyleClaim(design, declared).some(issue => issue.instanceId), profile);
  }
});

test('model-view-controller and implicit invocation distinguish change notification from a direct call to a view', async () => {
  const { evaluateStyleClaim } = await api;
  const design = Object.assign(model(['model', 'view', 'controller'].map(id => member(id)),
    [wire('controller', 'model', 'call'), wire('view', 'model', 'call')]), roleBindings(['model'], ['view'], 'publish-subscribe'));
  const mvc = claim('model-view-controller', { model: ['model'], view: ['view'], controller: ['controller'] });
  const invocation = claim('implicit-invocation', { announcer: ['model'], handler: ['view'] });
  assert.deepEqual(evaluateStyleClaim(design, mvc), []);
  // Open claim scope contains only notification participants. Leave the view's independent query out of this slice.
  const notification = { ...design, connections: [] };
  assert.deepEqual(evaluateStyleClaim(notification, invocation), []);
  delete design.connectorInstances;
  delete design.connectorTypes;
  design.connections = [wire('controller', 'model', 'call'), wire('model', 'view', 'call')];
  for (const style of [mvc, invocation]) {
    assert.ok(evaluateStyleClaim(design, style).some(issue => issue.connectorId === 'model-view'));
  }
});

test('an industrial edge paths claim catches the sensor bypassing local processing', async () => {
  const { evaluateStyleClaim } = await api;
  const design = model([member('probe'), member('gateway'), member('analysis', 'B')], [wire('probe', 'gateway'), wire('gateway', 'analysis')]);
  const edge = claim('industrial-edge', { sensor: ['probe'], edge: ['gateway'], cloud: ['analysis'] });
  assert.deepEqual(evaluateStyleClaim(design, edge), []);
  design.connections.push(wire('probe', 'analysis'));
  assert.ok(evaluateStyleClaim(design, edge).some(issue => issue.connectorId === 'probe-analysis'));
});

test('microservices may share downstream data but replicas of only one type do not show multiple service types', async () => {
  const { evaluateStyleClaim } = await api;
  const design = model([member('api'), member('purchase'), member('stock', 'B', 'Inventory'), member('db', 'C')],
    [wire('api', 'purchase'), wire('purchase', 'stock', 'call'), wire('stock', 'db', 'call')]);
  design.types.push({ ...structuredClone(stage), id: 'Inventory' });
  const services = claim('microservice', { gateway: ['api'], service: ['purchase', 'stock'], store: ['db'] });
  assert.deepEqual(evaluateStyleClaim(design, services), []);
  design.instances.find(item => item.id === 'stock').type = 'Stage';
  assert.ok(evaluateStyleClaim(design, services).some(issue => /type/i.test(issue.message)));
});

test('blackboard and data-triggered rules require a stored change to notify the knowledge sources', async () => {
  const { evaluateStyleClaim } = await api;
  const cell = { ...structuredClone(stage), id: 'Memory', states: ['empty', 'written'], initialState: 'empty' };
  cell.handlers[0].outcomes[0].nextState = 'written';
  cell.inputs.push(port('read'));
  cell.handlers.push({ input: 'read', state: 'written', outcomes: [{ probability: 1, durationMs: 0, emit: ['out'] }] });
  const design = Object.assign(model([member('store', 'A', 'Memory'), member('vision'), member('speech')],
    [wire('vision', 'store'), wire('speech', 'store')]), roleBindings(['store'], ['vision', 'speech'], 'publish-subscribe'));
  design.types.push(cell);
  const styles = [
    claim('blackboard', { board: ['store'], knowledgeSource: ['vision', 'speech'] }),
    claim('data-triggered', { store: ['store'], rule: ['vision', 'speech'] }),
  ];
  for (const style of styles) assert.deepEqual(evaluateStyleClaim(design, style), [], style.profile);
  design.connectorInstances[0].attachments.pop();
  for (const style of styles) assert.ok(evaluateStyleClaim(design, style).some(issue => issue.instanceId === 'speech'), style.profile);
});

test('stateful objects expose callable operations while shared-variable access requires the caller and cell in one address-space approximation', async () => {
  const { evaluateStyleClaim } = await api;
  const design = model([member('client'), member('cell', 'A', 'Memory')], [wire('client', 'cell', 'call')]);
  const cell = { ...structuredClone(stage), id: 'Memory', states: ['empty', 'written'], initialState: 'empty' };
  cell.handlers[0].outcomes[0].nextState = 'written';
  cell.inputs.push(port('read'));
  cell.handlers.push({ input: 'read', state: 'written', outcomes: [{ probability: 1, durationMs: 0, emit: ['out'] }] });
  design.types.push(cell);
  const cellAccess = claim('shared-variables', { writer: ['client'], store: ['cell'] });
  assert.deepEqual(evaluateStyleClaim(design, cellAccess), []);
  design.instances[1].host = 'B';
  assert.ok(evaluateStyleClaim(design, cellAccess).some(issue => issue.instanceId));
  const object = claim('object-oriented', { client: ['client'], object: ['cell'] });
  assert.deepEqual(evaluateStyleClaim(design, object), []);
  design.connections[0].mode = 'queue';
  assert.ok(evaluateStyleClaim(design, object).some(issue => issue.connectorId === 'client-cell'));
});
