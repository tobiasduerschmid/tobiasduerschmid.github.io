const assert = require('node:assert/strict');
const test = require('node:test');

const diagram = import('../../js/architecture-studio/diagram-model.mjs')
  .catch(error => ({ loadError: error.message }));
const analysis = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const models = import('../../js/architecture-studio/model.mjs');

async function setup(example) {
  const api = await diagram;
  assert.equal(api.loadError, undefined, 'Load the diagram commands');
  const model = example
    ? structuredClone((await examples).studioExamples.find(item => item.id === example).model)
    : (await models).blankModel();
  return { model, ...api, ...await analysis };
}

const topology = { kind: 'topology' };
const deployment = { kind: 'deployment' };
const workload = { kind: 'workload' };
const library = { kind: 'library' };
const handle = (node, port) => ({ node, port });
const node = id => ({ kind: 'node', id });
const edge = id => ({ kind: 'edge', id });

test('dropping an existing Decoder, wiring typed ports and changing transfer delay changes the Relay execution', async () => {
  const { model, diagramSnapshot, diagramAdd, diagramConnect, diagramUpdate, diagramConnectionIssue, analyzeArchitecture } = await setup('relay');
  const canvas = diagramSnapshot(model, topology);
  const decoder = canvas.nodes.find(item => item.id === 'instance:decoder1');
  assert.equal(decoder.ports.find(port => port.direction === 'input').event, 'Frame');
  assert.ok(canvas.palette.some(tool => tool.id === 'type:Decoder'));
  const added = diagramAdd(model, topology, 'type:Decoder');
  const receiver = handle('instance:receiver', 'dispatch');
  const incompatible = handle('instance:alerts', 'notify');
  assert.match(diagramConnectionIssue(added.model, topology, receiver, incompatible), /Frame.*Alert|Alert.*Frame/);
  const connected = diagramConnect(added.model, topology, receiver, handle(added.select.id, 'decode'));
  const revised = diagramUpdate(connected.model, topology, connected.select, { delayMs: 3 }).model;
  const revisedNode = diagramSnapshot(revised, topology).nodes.find(item => item.id === added.select.id);
  assert.equal(revisedNode.record.type, 'Decoder');
  assert.deepEqual(new Set(revised.connections.filter(link => link.from === 'receiver.dispatch')
    .map(link => `${link.mode}/${link.delayMs}`)), new Set(['dispatch/3']));
  const result = analyzeArchitecture(revised, { replications: 1 });
  const selected = result.trace.find(entry => entry.routing?.selected === `${revisedNode.record.id}.decode`);
  assert.equal(selected?.timeMs, 1000);
  // At 1000 ms the receiver dispatches; the edited 3 ms delay and the 6 ms physical uplink precede admission.
  assert.equal(result.trace.find(entry => entry.event === 'Admitted' && entry.invocation === selected.invocation)?.timeMs, 1009);
  assert.equal(model.instances.length, 8);
});

test('a blank canvas can place a working component, move it to a host and run a drawn workload', async () => {
  const { model, diagramSnapshot, diagramAdd, diagramConnect, diagramUpdate, analyzeArchitecture } = await setup();
  const placed = diagramAdd(model, topology, 'component');
  const component = diagramSnapshot(placed.model, topology).nodes.find(item => item.id === placed.select.id);
  const newHost = diagramAdd(placed.model, deployment, 'host');
  const allocated = diagramConnect(newHost.model, deployment, handle(component.id, 'host'), handle(newHost.select.id, 'allocation'));
  const result = diagramAdd(allocated.model, workload, 'workload');
  const out = component.ports.find(port => port.direction === 'output');
  const edited = diagramUpdate(result.model, workload, result.select, { schedule: 'once', deadlineMs: 25 });
  const observed = diagramConnect(edited.model, workload, handle(component.id, out.id), handle(result.select.id, 'assertion'));
  const report = analyzeArchitecture(observed.model, { replications: 1 });
  assert.equal(report.simulated.workloads[0].successful, 1);
  assert.equal(report.simulated.workloads[0].assertions[0].passed, 1);
  assert.equal(observed.model.instances[0].host, diagramSnapshot(newHost.model, deployment).nodes.find(item => item.id === newHost.select.id).record.id);
});

test('moving a dispatch arm preserves its effective authored weight without changing the routing table', async () => {
  const { model, diagramSnapshot } = await setup('relay');
  const { prepareDiagramReconnection } = await import('../../js/architecture-studio/diagram-reconnect.mjs');
  const weights = { 'decoder2.decode': 5, 'spare.decode': 17 };
  const router = model.types.find(type => type.id === 'Receiver');
  router.routes[0] = { ...router.routes[0], policy: 'weighted-random', weights };
  model.instances.push({ id: 'spare', type: 'Decoder', host: 'Compute', queue: 8 });
  const move = prepareDiagramReconnection(model, topology, diagramSnapshot(model, topology), 'connection:dispatch2', 'to');
  const changed = move(handle('instance:spare', 'decode')).model;
  assert.deepEqual(changed.connections.find(link => link.id === 'dispatch2'),
    { id: 'dispatch2', from: 'receiver.dispatch', to: 'spare.decode', mode: 'dispatch', delayMs: 0, weight: 5 });
  assert.deepEqual(changed.types.find(type => type.id === 'Receiver').routes[0].weights, { 'decoder2.decode': 5, 'spare.decode': 17 });
  assert.equal(model.connections.find(link => link.id === 'dispatch2').to, 'decoder2.decode');
});

test('a queued wire cannot move onto a routed output even in a definition with no occurrence', async () => {
  const { model, diagramSnapshot } = await setup('relay');
  const { prepareDiagramReconnection } = await import('../../js/architecture-studio/diagram-reconnect.mjs');
  const view = { kind: 'topology', assembly: 'Spare' };
  model.assemblyLibrary = [{
    id: 'Spare', kind: 'component', hostRoles: ['cpu'], inputs: [], outputs: [],
    instances: ['Decoder', 'Receiver', 'Archive'].map(type => ({ id: type.toLowerCase(), type, host: 'cpu', queue: 0 })),
    connections: [{ id: 'archived', from: 'decoder.decoded', to: 'archive.write', mode: 'queue', delayMs: 30 }],
  }];
  const move = prepareDiagramReconnection(model, view, diagramSnapshot(model, view), 'connection:archived', 'from');
  assert.throws(() => move(handle('instance:receiver', 'dispatch')), /routed output must use dispatch/i);
  assert.deepEqual(model.assemblyLibrary[0].connections,
    [{ id: 'archived', from: 'decoder.decoded', to: 'archive.write', mode: 'queue', delayMs: 30 }]);
});

test('a nested definition can be authored with typed bindings and reused as one occurrence', async () => {
  const { model, diagramSnapshot, diagramAdd, diagramConnect, diagramUpdate, validateArchitecture, elaborateArchitecture } = await setup('nested');
  const definition = diagramAdd(model, library, 'connector');
  const scope = definition.open;
  assert.equal(scope.kind, 'topology');
  const child = diagramAdd(definition.model, scope, 'type:Verify');
  const start = diagramAdd(child.model, scope, 'input');
  const end = diagramAdd(start.model, scope, 'output');
  const inNode = diagramSnapshot(end.model, scope).nodes.find(item => item.id === start.select.id);
  const rebound = diagramConnect(end.model, scope, handle(inNode.id, inNode.record.id), handle(child.select.id, 'take'));
  const replacement = diagramAdd(rebound.model, scope, 'type:Verify');
  const replacementId = diagramSnapshot(replacement.model, scope).nodes.find(item => item.id === replacement.select.id).record.id;
  const changed = diagramUpdate(replacement.model, scope, rebound.select, { to: `${replacementId}.take` });
  const renamed = diagramUpdate(changed.model, scope, start.select, { id: 'receive' });
  const added = diagramAdd(renamed.model, topology, `assembly:${scope.assembly}`);
  const rootOccurrence = diagramSnapshot(added.model, topology).nodes.find(item => item.id === added.select.id);
  assert.ok(rootOccurrence.ports.some(port => port.id === 'receive' && port.event === 'Parcel'));
  assert.deepEqual(validateArchitecture(added.model), []);
  const expanded = elaborateArchitecture(added.model);
  const [{ address }] = expanded.occurrences.find(item => item.id === rootOccurrence.record.id).inputs;
  assert.equal(expanded.assemblySourceMap.instances[address.split('.')[0]].localId, replacementId);
  assert.equal(added.model.styleClaims.length, 2);
});

test('renaming a shared component boundary updates authored wiring and emits its renamed event', async () => {
  const { model, diagramSnapshot, diagramUpdate, analyzeArchitecture } = await setup('nested');
  const behavior = { kind: 'behavior', typeId: 'Verify' };
  const original = diagramSnapshot(model, behavior);
  assert.ok(original.edges.some(item => item.kind === 'emission' && item.to.node === 'output:done'));
  const changed = diagramUpdate(model, behavior, node('output:done'), { id: 'verified' });
  assert.equal(changed.model.assemblyLibrary.find(item => item.id === 'Leaf').outputs[0].from, 'work.verified');
  assert.equal(analyzeArchitecture(changed.model, { replications: 1 }).simulated.workloads[0].successful, 5);
});

test('behavior connections and properties alter outcomes without discarding an existing input or state', async () => {
  const { model, diagramSnapshot, diagramAdd, diagramConnect, diagramUpdate, diagramRemove, validateArchitecture } = await setup('pipeline');
  const behavior = { kind: 'behavior', typeId: 'Stage' };
  const next = diagramAdd(model, behavior, 'state');
  const timer = diagramConnect(next.model, behavior, handle('outcome:0:0', 'timer'), handle('input:take', 'timer'));
  const changed = diagramUpdate(timer.model, behavior, timer.select, { delayMs: 5 });
  const snapshot = diagramSnapshot(changed.model, behavior);
  assert.equal(snapshot.edges.find(item => item.id === timer.select.id).record.delayMs, 5);
  assert.deepEqual(validateArchitecture(changed.model), []);
  assert.equal(model.types[0].handlers[0].outcomes[0].timers, undefined);
  const removed = diagramRemove(changed.model, behavior, timer.select);
  assert.ok(!diagramSnapshot(removed.model, behavior).edges.some(item => item.kind === 'timer'));
  assert.ok(diagramSnapshot(removed.model, behavior).nodes.some(item => item.id === next.select.id));
});

test('removing an occurrence detaches its wires and preserves referenced requirements and the original model', async () => {
  const { model, diagramRemove } = await setup('relay');
  assert.throws(() => diagramRemove(model, topology, node('instance:receiver')), /disconnect|referenced|used/i);
  const withoutDecoder = diagramRemove(model, topology, node('instance:decoder4')).model;
  assert.ok(!withoutDecoder.instances.some(item => item.id === 'decoder4'));
  assert.deepEqual(withoutDecoder.connections, model.connections.filter(item => !['dispatch4', 'decoded4'].includes(item.id)));
  assert.ok(model.instances.some(item => item.id === 'decoder4'));
  assert.equal(model.connections.filter(item => ['dispatch4', 'decoded4'].includes(item.id)).length, 2);
  const removed = diagramRemove(model, topology, edge('connection:live-alert'));
  assert.ok(!removed.model.connections.some(item => item.id === 'live-alert'));
  assert.ok(model.connections.some(item => item.id === 'live-alert'));
});

test('editing a workload retains formal tactics, style claims and library definitions', async () => {
  const { model, diagramUpdate, planTactic } = await setup('nested');
  const draft = planTactic(model, { id: 'increase-waiting-capacity', instanceId: 'left/inner/work', capacity: 32 }).after;
  const revised = diagramUpdate(draft, { kind: 'workload' }, node('workload:parcels'), { deadlineMs: 30 }).model;
  assert.deepEqual(revised.tacticApplications, draft.tacticApplications);
  assert.deepEqual(revised.styleClaims, draft.styleClaims);
  assert.deepEqual(revised.assemblyLibrary, draft.assemblyLibrary);
});

test('an exposed output and its private dispatch sibling keep one mode and one delay', async () => {
  const { model, diagramConnect, diagramUpdate, validateArchitecture, elaborateArchitecture } = await setup('pipeline');
  model.assemblyLibrary = [{
    id: 'Router', kind: 'component', hostRoles: ['cpu'], inputs: [], outputs: [{ id: 'send', event: 'Item', from: 'privateSender.done' }],
    instances: [{ id: 'privateSender', type: 'Stage', host: 'cpu', queue: 8 }, { id: 'privateWorker', type: 'Stage', host: 'cpu', queue: 8 }],
    connections: [{ id: 'dispatch', from: 'privateSender.done', to: 'privateWorker.take', mode: 'dispatch', delayMs: 4 }],
  }];
  model.assemblies = [{ id: 'router', definition: 'Router', hosts: { cpu: 'Line' } }];
  const wired = diagramConnect(model, topology, handle('assembly:router', 'send'), handle('instance:pack', 'take'));
  assert.deepEqual(validateArchitecture(wired.model), []);
  const changed = diagramUpdate(wired.model, topology, wired.select, { delayMs: 12 }).model;
  const routes = elaborateArchitecture(changed).model.connections.filter(link => link.from.endsWith('privateSender.done'));
  assert.equal(routes.length, 2);
  assert.ok(routes.every(link => link.mode === 'dispatch' && link.delayMs === 12));
  assert.equal(model.assemblyLibrary[0].connections[0].delayMs, 4);
});

test('connection preview rejects an assembly alias that duplicates a private route', async () => {
  const { model, diagramConnectionIssue } = await setup('nested');
  model.assemblyLibrary.find(item => item.id === 'Link').outputs.push({ id: 'verified', event: 'Parcel', from: 'inner.finish' });
  model.assemblyLibrary.find(item => item.id === 'Link').inputs.push({ id: 'stamping', event: 'Parcel', to: 'marker.take' });
  assert.match(diagramConnectionIssue(model, topology, handle('assembly:left', 'verified'), handle('assembly:left', 'stamping')), /already connects/i);
  assert.equal(diagramConnectionIssue(model, topology, handle('assembly:left', 'verified'), handle('assembly:right', 'stamping')), null);
});

test('an empty optional assembly label still provides usable diagram and palette names', async () => {
  const { model, diagramSnapshot } = await setup('nested');
  const definition = model.assemblyLibrary.find(item => item.id === 'Link');
  definition.label = '   ';
  const canvas = diagramSnapshot(model, topology);
  assert.equal(canvas.nodes.find(item => item.id === 'assembly:left').detail, 'Link');
  assert.equal(canvas.palette.find(item => item.id === 'assembly:Link').label, 'Link');
  assert.equal(diagramSnapshot(model, { kind: 'topology', assembly: 'Link' }).title, 'Link');
  assert.equal(diagramSnapshot(model, library).nodes.find(item => item.id === 'assembly:Link').record.label, '   ');
});

test('adding a component to a placed role-free assembly assigns a role and maps it in every occurrence', async () => {
  const { model, diagramAdd, elaborateArchitecture } = await setup('pipeline');
  model.assemblyLibrary = [{ id: 'Empty', kind: 'component', hostRoles: [], inputs: [], outputs: [], instances: [], connections: [] }];
  model.assemblies = ['first', 'second'].map(id => ({ id, definition: 'Empty', hosts: {} }));
  const added = diagramAdd(model, { kind: 'topology', assembly: 'Empty' }, 'type:Stage');
  const resolved = elaborateArchitecture(added.model);
  const addedInstances = resolved.model.instances.filter(item => item.id.startsWith('first--') || item.id.startsWith('second--'));
  assert.deepEqual(addedInstances.map(item => item.host), ['Line', 'Line']);
  assert.deepEqual(model.assemblies.map(item => item.hosts), [{}, {}]);
});

test('renaming a connection with the same name as an instance leaves an instance-targeted tactic intact', async () => {
  const { model, diagramUpdate, planTactic, elaborateArchitecture } = await setup('pipeline');
  model.assemblyLibrary = [];
  model.connections[0].id = 'inspect';
  const before = planTactic(model, { id: 'increase-waiting-capacity', instanceId: 'inspect', capacity: 32 }).after;
  const changed = diagramUpdate(before, topology, edge('connection:inspect'), { id: 'between' }).model;
  const resolved = elaborateArchitecture(changed);
  assert.equal(resolved.model.instances.find(item => item.id === 'inspect').queue, 32);
  assert.ok(resolved.model.connections.some(item => item.id === 'between'));
});

test('a renamed workload retains a persisted tactic that observes its branch completion', async () => {
  const { model, diagramUpdate, diagramRemove, planTactic, elaborateArchitecture } = await setup('relay');
  model.assemblyLibrary = [];
  model.connections.find(item => item.id === 'live-alert').mode = 'call';
  const before = planTactic(model, {
    id: 'decouple-blocking', connectionId: 'live-alert', delayMs: 10, capacity: 20,
    workloadId: 'contact', branchCompletion: 'alerts.delivered', branchDeadlineMs: 2500,
  }).after;
  const revised = diagramUpdate(before, workload, node('workload:contact'), { id: 'incoming' }).model;
  assert.equal(elaborateArchitecture(revised).model.workloads[0].id, 'incoming');
  assert.equal(elaborateArchitecture(revised).model.connections.find(item => item.id === 'live-alert').mode, 'queue');
  assert.throws(() => diagramRemove(revised, workload, node('workload:incoming')), /still in use|tactic/i);
});

test('deployment projects shared host membership instead of a communication path', async () => {
  const { model, diagramSnapshot, diagramConnect } = await setup('nested');
  const before = diagramSnapshot(model, deployment);
  assert.equal(before.notation, 'deployment');
  assert.equal(before.nodes.filter(item => item.notation === 'device').length, 1);
  assert.deepEqual(before.nodes.find(item => item.id === 'assembly:left').containers, [{ host: 'host:physical', role: 'processor' }]);
  assert.deepEqual(before.nodes.find(item => item.id === 'assembly:right').containers, [{ host: 'host:physical', role: 'processor' }]);
  assert.ok(before.edges.every(item => item.presentation === 'containment'));
  const localView = { kind: 'deployment', assembly: 'Link' };
  const local = diagramSnapshot(model, localView);
  assert.deepEqual(local.nodes.find(item => item.id === 'assembly:inner').containers, [{ host: 'host-role:processor', role: 'processor' }]);
  const unchanged = diagramConnect(model, localView, handle('assembly:inner', 'role:processor'), handle('host-role:processor', 'allocation'));
  assert.equal(unchanged.model.assemblyLibrary[1].assemblies[0].hosts.processor, 'processor');
});

test('activity events and scenario measurements expose their actual directions and purpose', async () => {
  const { model, diagramSnapshot } = await setup('relay');
  const behavior = diagramSnapshot(model, { kind: 'behavior', typeId: 'Decoder' });
  assert.equal(behavior.notation, 'activity');
  assert.equal(behavior.nodes.find(item => item.id === 'input:decode').eventDirection, 'receive');
  assert.equal(behavior.nodes.find(item => item.id === 'output:decoded').eventDirection, 'send');
  assert.equal(behavior.nodes.find(item => item.kind === 'handler').notation, 'action');
  assert.equal(behavior.alternate, undefined);
  const scenario = diagramSnapshot(model, workload);
  assert.equal(scenario.notation, 'activity');
  assert.equal(scenario.nodes.find(item => item.id === 'workload:contact').notation, 'action');
  assert.equal(scenario.edges.find(item => item.kind === 'workload-completion').presentation, 'observation');
});

test('state-machine guards honor handler precedence and transitions edit the executable outcome', async () => {
  const { model, diagramSnapshot, diagramUpdate, analyzeArchitecture } = await setup('pipeline');
  model.workloads[0].requestClass = 'fast';
  const type = model.types[0];
  type.states = ['Waiting', 'Busy'];
  type.initialState = 'Waiting';
  const outcome = (durationMs, nextState) => ({ probability: 1, durationMs, emit: ['done'], ...(nextState && { nextState }) });
  type.handlers = [
    { input: 'take', outcomes: [outcome(2)] },
    { input: 'take', requestClass: 'fast', outcomes: [outcome(2, 'Waiting')] },
    { input: 'take', state: 'Waiting', outcomes: [outcome(3, 'Busy')] },
  ];
  const activity = diagramSnapshot(model, { kind: 'behavior', typeId: 'Stage' });
  const { view } = activity.alternate;
  const chart = diagramSnapshot(model, view);
  const start = chart.nodes.find(item => item.notation === 'initial');
  assert.equal(chart.notation, 'state');
  assert.equal(chart.edges.find(item => item.from.node === start.id).to.node, 'state:Waiting');
  const waiting = chart.edges.filter(item => item.from.node === 'state:Waiting');
  assert.equal(waiting.length, 1);
  assert.equal(waiting[0].to.node, 'state:Busy');
  assert.match(waiting[0].label, /take.*Item.*\/.*3 ms.*done/);
  const fallback = chart.edges.find(item => item.from.node === 'state:Busy' && item.internal);
  assert.match(fallback.label, /\[request class not in \{fast\}\]/);
  const revised = diagramUpdate(model, view, edge(waiting[0].id), { durationMs: 9 }).model;
  const result = analyzeArchitecture(revised, { replications: 1 });
  assert.ok(result.trace.some(entry => entry.event === 'Service starts' && entry.subject === 'inspect.take' && entry.detail === 'Duration 9 ms'));
});

test('drawing between declared states adds an executable guarded transition on an available typed input', async () => {
  const { model, diagramAdd, diagramConnect, diagramSnapshot, validateArchitecture } = await setup('pipeline');
  const view = { kind: 'behavior', typeId: 'Stage', notation: 'state' };
  const start = diagramAdd(model, view, 'state');
  const finish = diagramAdd(start.model, view, 'state');
  const connected = diagramConnect(finish.model, view, handle(start.select.id, 'transition-out'), handle(finish.select.id, 'transition-in'));
  assert.deepEqual(validateArchitecture(connected.model), []);
  const projected = diagramSnapshot(connected.model, view).edges.find(item => item.id === connected.select.id);
  assert.equal(projected.from.node, start.select.id);
  assert.equal(projected.to.node, finish.select.id);
  assert.match(projected.label, /take.*Item/);
});

test('drop on empty space offers every compatible authored input and attaches the chosen one atomically', async () => {
  const { model, diagramCreationChoices, diagramCreateAttached, analyzeArchitecture } = await setup('relay');
  const decoder = model.types.find(item => item.id === 'Decoder');
  decoder.inputs.push({ id: 'verify', event: 'Frame' });
  decoder.handlers.push({ input: 'verify', outcomes: [{ probability: 1, durationMs: 12, emit: ['decoded'] }] });
  const endpoint = handle('instance:receiver', 'dispatch');
  const offer = diagramCreationChoices(model, topology, endpoint);
  assert.equal(offer.direction, 'output');
  assert.equal(offer.event, 'Frame');
  const ports = offer.choices.filter(choice => choice.toolId === 'type:Decoder' && !choice.issue);
  assert.deepEqual(new Set(ports.map(choice => `${choice.portId}:${choice.direction}`)), new Set(['decode:input', 'verify:input']));
  assert.ok(!offer.choices.some(choice => choice.toolId === 'type:AlertReceiver' && !choice.issue));
  assert.throws(() => diagramCreateAttached(model, topology, endpoint, { toolId: 'type:AlertReceiver', portId: 'notify' }), /Frame.*Alert|compatible/i);
  const created = diagramCreateAttached(model, topology, endpoint, { toolId: 'type:Decoder', portId: 'verify' });
  const after = analyzeArchitecture(created.model, { replications: 1 });
  assert.ok(after.trace.some(entry => entry.routing?.selected === 'decoder5.verify'));
  assert.equal(model.instances.length, 8);
  assert.equal(created.model.instances.length, 9);
  assert.equal(created.model.connections.length, model.connections.length + 1);
});

test('drop from an existing input creates a sender with an event accepted by that input', async () => {
  const { model, diagramCreationChoices, diagramCreateAttached, diagramSnapshot } = await setup('relay');
  const endpoint = handle('instance:alerts', 'notify');
  const offer = diagramCreationChoices(model, topology, endpoint);
  const passThrough = offer.choices.find(choice => choice.toolId === 'component');
  assert.equal(passThrough.event, 'Alert');
  assert.equal(passThrough.direction, 'output');
  const created = diagramCreateAttached(model, topology, endpoint, passThrough);
  const board = diagramSnapshot(created.model, topology);
  const connection = board.edges.find(item => item.id === created.connection.id);
  assert.equal(connection.from.node, created.select.id);
  assert.equal(connection.to.node, endpoint.node);
  assert.equal(connection.to.port, endpoint.port);
});

test('attached deployment and behavior edits create only the resource or output required by the gesture', async () => {
  const { model, diagramCreationChoices, diagramCreateAttached, diagramSnapshot, validateArchitecture } = await setup('pipeline');
  const allocation = handle('instance:inspect', 'host');
  const deployed = diagramCreateAttached(model, deployment, allocation, diagramCreationChoices(model, deployment, allocation).choices[0]);
  const physical = diagramSnapshot(deployed.model, deployment).nodes.find(item => item.id === deployed.select.id).record.id;
  assert.equal(deployed.model.instances.find(item => item.id === 'inspect').host, physical);
  const behavior = { kind: 'behavior', typeId: 'Stage' };
  const emission = handle('outcome:0:0', 'emit');
  const newOutput = diagramCreationChoices(deployed.model, behavior, emission).choices.find(choice => choice.toolId === 'output');
  const added = diagramCreateAttached(deployed.model, behavior, emission, newOutput);
  assert.deepEqual(validateArchitecture(added.model), []);
  assert.equal(added.model.types[0].outputs.length, 2);
  assert.equal(added.model.types[0].handlers[0].outcomes[0].emit.length, 2);
  assert.equal(added.model.types[0].handlers[0].outcomes[1].emit.length, 1);
});
