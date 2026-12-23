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

test('a handle with fewer choices says why when none of those left can be used', async () => {
  const { model, diagramCreationChoices, withCreationChoices } = await setup('relay');
  const offer = diagramCreationChoices(model, topology, handle('instance:receiver', 'dispatch'));
  const unusable = offer.choices.filter(choice => choice.issue);
  assert.ok(unusable.length > 0 && unusable.length < offer.choices.length, 'the relay offers usable and unusable choices here');
  assert.equal(offer.issue, undefined);

  assert.deepEqual(withCreationChoices(offer, offer.choices), offer);
  assert.deepEqual(withCreationChoices(offer, unusable), { ...offer, choices: unusable, issue: unusable[0].issue });
  assert.deepEqual(withCreationChoices(offer, []), { ...offer, choices: [], issue: 'No new element can attach to this handle.' });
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

const paletteGroups = palette => new Map(palette.map(tool => [tool.id, tool.group]));
const groupOrder = palette => [...new Set(palette.map(tool => tool.group))];

const newComponentType = ['New component', 'Sink', 'Splitter', 'Router', 'Request–reply service', 'Load balancer'];
const components = palette => palette.filter(tool => tool.group === 'Components');

test('the Architecture palette offers the design\'s own types first, then New component type', async () => {
  const { model, diagramSnapshot } = await setup('relay');
  const { palette } = diagramSnapshot(model, topology);
  assert.deepEqual(groupOrder(palette), ['Components', 'Connectors']);
  const offered = components(palette);
  const relayTypes = model.types.map(type => type.id);
  assert.deepEqual(relayTypes.length, 5);
  assert.deepEqual(offered.filter(tool => !tool.menu).map(tool => [tool.id, tool.label]), relayTypes.map(id => [`type:${id}`, id]));
  assert.deepEqual(offered.slice(0, relayTypes.length).map(tool => tool.menu), relayTypes.map(() => undefined), 'the types come first');
  const nested = offered.slice(relayTypes.length);
  assert.deepEqual(nested.map(tool => tool.label), newComponentType);
  assert.ok(nested.every(tool => tool.menu === 'New component type'));
  assert.equal(nested[0].id, 'component');
});

test('a blank design offers only New component type among the components', async () => {
  const { model, diagramSnapshot } = await setup();
  const offered = components(diagramSnapshot(model, topology).palette);
  assert.deepEqual(offered.map(tool => [tool.label, tool.menu]), newComponentType.map(label => [label, 'New component type']));
});

test('the Architecture never offers a watchdog type, which Availability adds', async () => {
  const { model, diagramSnapshot } = await setup('watched-worker');
  const watchdogs = model.types.filter(type => type.watch).map(type => `type:${type.id}`);
  assert.ok(watchdogs.length > 0);
  const offered = components(diagramSnapshot(model, topology).palette).map(tool => tool.id);
  assert.deepEqual(offered.filter(id => watchdogs.includes(id)), []);
});

test('New component and each kind create a type, place one component of it and say so', async () => {
  const { model, diagramAdd } = await setup('relay');
  for (const [toolId, typeId] of [['component', 'Component1'], ['component-kind:sink', 'Sink1']]) {
    const added = diagramAdd(model, topology, toolId);
    const placed = added.model.instances.find(item => `instance:${item.id}` === added.select.id);
    assert.equal(placed.type, typeId);
    assert.ok(added.model.types.some(type => type.id === typeId));
    assert.equal(added.notice, `Created type ${typeId} and placed ${placed.id}.`);
  }
  assert.equal(diagramAdd(model, topology, 'type:Decoder').notice, undefined, 'placing an existing type keeps the usual notice');
});

test('connector types and an assembly’s public ports have their own palette groups, in order', async () => {
  const channel = await setup('notifications');
  const top = channel.diagramSnapshot(channel.model, topology).palette;
  assert.equal(paletteGroups(top).get('connector-type:NoticeChannel'), 'Connectors');
  assert.deepEqual(groupOrder(top), ['Components', 'Connectors']);
  const nested = await setup('nested');
  const inside = nested.diagramSnapshot(nested.model, { kind: 'topology', assembly: 'Link' }).palette;
  assert.equal(paletteGroups(inside).get('assembly:Leaf'), 'Components');
  assert.equal(paletteGroups(inside).get('input'), 'Public ports');
  assert.equal(paletteGroups(inside).get('output'), 'Public ports');
  // The connector catalog is offered in every component view, so an assembly's palette has Connectors too.
  assert.deepEqual(groupOrder(inside), ['Components', 'Connectors', 'Public ports']);
});

test('the Workloads view states each workload as a scenario over the architecture wiring', async () => {
  const { model, diagramSnapshot } = await setup('relay');
  const scenario = diagramSnapshot(model, workload);
  const context = scenario.edges.filter(item => item.kind === 'context');
  assert.equal(context.length, 10);
  assert.ok(context.every(item => item.readOnly && item.label === '' && item.presentation === 'context' && !item.rewire));
  assert.equal(scenario.nodes.find(item => item.id === 'workload:contact').detail, 'every 250 ms (4 requests/s) · within 1,200 ms');
  assert.equal(scenario.nodes.find(item => item.kind === 'experiment').detail, '23,000 ms simulated · 8 runs');
  const column = id => scenario.nodes.find(item => item.id === id).column;
  assert.ok(column('instance:receiver') < column('instance:decoder1'));
  assert.equal(scenario.nodes.some(item => item.kind === 'connector-instance'), false);
});

test('the Workloads view draws each connector as context from its senders to its receivers in the same phase', async () => {
  const { model, diagramSnapshot } = await setup('show-cue-call');
  const scenario = diagramSnapshot(model, workload);
  const address = ({ node: id, port }) => `${id.split(':')[1]}.${port}`;
  const pairs = scenario.edges.filter(item => item.kind === 'context').map(item => `${address(item.from)} -> ${address(item.to)}`);
  assert.deepEqual(new Set(pairs), new Set([
    'desk.show -> display.cue', 'display.displayed -> desk.displayReply',
    'desk.record -> archive.cue', 'archive.recorded -> desk.archiveReply',
  ]));
  assert.equal(pairs.length, 4);
});

const behaviorOf = typeId => ({ kind: 'behavior', typeId });

test('the Architecture and Types palettes offer every component kind beside New component', async () => {
  const { model, diagramSnapshot } = await setup('relay');
  const kinds = ['processor', 'sink', 'splitter', 'router', 'service', 'balancer'].map(kind => `component-kind:${kind}`);
  const top = paletteGroups(diagramSnapshot(model, topology).palette);
  for (const id of kinds.slice(1)) assert.equal(top.get(id), 'Components', `${id} is offered in the Architecture palette`);
  const shelf = new Set(diagramSnapshot(model, library).palette.map(tool => tool.id));
  for (const id of kinds.slice(1)) assert.ok(shelf.has(id), `${id} is offered in the Types palette`);
});

test('a component kind from the Architecture palette places an instance of a new type', async () => {
  const { model, diagramAdd } = await setup();
  const placed = diagramAdd(model, topology, 'component-kind:splitter');
  assert.deepEqual(placed.model.types.map(type => type.id), ['Splitter1']);
  assert.equal(placed.select.id, `instance:${placed.model.instances[0].id}`);
  assert.equal(placed.model.instances[0].type, 'Splitter1');
  const shelved = diagramAdd(model, library, 'component-kind:sink');
  assert.deepEqual(shelved.select, node('type:Sink1'));
  assert.equal(shelved.model.instances.length, 0);
});

/** A design with one component type that has no ports and no behavior yet, as a type stripped to its name. */
function withEmptyType(model) {
  return { ...model, types: [...model.types, { id: 'Empty', inputs: [], outputs: [], handlers: [] }] };
}

test('the Components view’s Component type tool adds a starter type and stays in the view', async () => {
  const { model, diagramAdd } = await setup();
  const { isStarterBehavior } = await import('../../js/architecture-studio/design-path.mjs');
  const added = diagramAdd(model, library, 'component');
  const [type] = added.model.types;
  assert.equal(isStarterBehavior(type), true);
  assert.deepEqual(added.select, node(`type:${type.id}`));
  assert.equal(added.open, undefined, 'the type’s diagram does not open');
  assert.equal(added.model.instances.length, 0);
});

test('a type card in the Components view lists its ports for display, its rule lines and its use', async () => {
  const { model, diagramSnapshot } = await setup('relay');
  const { ruleLines, typeUseText } = await import('../../js/architecture-studio/type-rules.mjs');
  const decoder = model.types.find(type => type.id === 'Decoder');
  const card = diagramSnapshot(model, library).nodes.find(item => item.id === 'type:Decoder');
  assert.deepEqual(card.ports.map(({ id, direction, event, display }) => ({ id, direction, event, display })), [
    { id: 'decode', direction: 'input', event: 'Frame', display: true },
    { id: 'decoded', direction: 'output', event: 'Frame', display: true },
  ]);
  assert.deepEqual(card.rules, ruleLines(model, decoder));
  assert.deepEqual(card.rules, ['decode → 820 ms → decoded']);
  assert.equal(card.use, typeUseText(model, 'Decoder'));
  assert.equal(card.use, 'Used by 4 components');
});

test('assemblies and connector types in the Components view keep their cards without ports, rules or use', async () => {
  for (const [example, id] of [['nested', 'assembly:Leaf'], ['nested', 'assembly:Link'], ['notifications', 'connector-type:NoticeChannel']]) {
    const { model, diagramSnapshot } = await setup(example);
    const card = diagramSnapshot(model, library).nodes.find(item => item.id === id);
    assert.deepEqual(card.ports, [], `${id} has no ports`);
    assert.equal(card.rules, undefined, `${id} has no rules`);
    assert.equal(card.use, undefined, `${id} has no use`);
  }
});

test('a type card’s ports are not handles a connection can use', async () => {
  const { model, diagramSnapshot } = await setup('relay');
  const { diagramHandle } = await import('../../js/architecture-studio/diagram-commands.mjs');
  const { nodes } = diagramSnapshot(model, library);
  assert.throws(() => diagramHandle(nodes, handle('type:Decoder', 'decode')), /visible diagram handle/);
});

test('a new input port in a behavior view comes with its handler and stays selected', async () => {
  const { model, diagramAdd } = await setup();
  const view = behaviorOf('Empty');
  const added = diagramAdd(withEmptyType(model), view, 'input');
  assert.deepEqual(added.select, node('input:input1'));
  assert.deepEqual(added.model.types[0].handlers, [{ input: 'input1', outcomes: [{ probability: 1, durationMs: 10, emit: [] }] }]);
});

test('a new output port is emitted by the selected outcome, or by a selected handler’s only outcome', async () => {
  const { model, diagramAdd } = await setup();
  const view = behaviorOf('Empty');
  const withInput = diagramAdd(withEmptyType(model), view, 'input').model;
  const fromOutcome = diagramAdd(withInput, view, 'output', node('outcome:0:0'));
  assert.deepEqual(fromOutcome.model.types[0].handlers[0].outcomes[0].emit, ['output1']);
  const fromHandler = diagramAdd(fromOutcome.model, view, 'output', node('handler:0'));
  assert.deepEqual(fromHandler.model.types[0].handlers[0].outcomes[0].emit, ['output1', 'output2']);
  const unselected = diagramAdd(fromHandler.model, view, 'output', node('input:input1'));
  assert.deepEqual(unselected.model.types[0].handlers[0].outcomes[0].emit, ['output1', 'output2']);
});

test('a handler with several outcomes does not pick which one emits a new output', async () => {
  const { model, diagramAdd } = await setup();
  const shelved = diagramAdd(model, library, 'component-kind:router');
  const view = behaviorOf('Router1');
  const added = diagramAdd(shelved.model, view, 'output', node('handler:0'));
  assert.deepEqual(added.model.types[0].handlers[0].outcomes.map(outcome => outcome.emit), [['first'], ['second']]);
});

test('duplicating a library type copies its ports and behavior and leaves the instances on the original', async () => {
  const { model, diagramUpdate } = await setup('relay');
  const original = model.types.find(type => type.id === 'Decoder');
  const users = model.instances.filter(item => item.type === 'Decoder').map(item => item.id);
  const copied = diagramUpdate(model, library, node('type:Decoder'), { duplicate: true });
  assert.deepEqual(copied.select, node('type:DecoderCopy'));
  const { id, ...behavior } = copied.model.types.find(type => type.id === 'DecoderCopy');
  const { id: originalId, ...originalBehavior } = original;
  assert.deepEqual(behavior, originalBehavior);
  assert.deepEqual(copied.model.instances.filter(item => item.type === 'Decoder').map(item => item.id), users);
  const again = diagramUpdate(copied.model, library, node('type:Decoder'), { duplicate: true });
  assert.deepEqual(again.select, node('type:DecoderCopy2'));
});

test('a processing time set on a component type changes the simulated service time of every instance of the type', async () => {
  const { model, diagramAdd, diagramConnect, analyzeArchitecture } = await setup();
  const { setRuleTime } = await import('../../js/architecture-studio/type-rule-edits.mjs');
  const first = diagramAdd(model, topology, 'component');
  const second = diagramAdd(first.model, topology, `type:${first.model.types[0].id}`);
  const wired = diagramConnect(second.model, topology, handle(first.select.id, 'send'), handle(second.select.id, 'receive'));
  const scenario = diagramAdd(wired.model, workload, 'workload').model;
  const timed = setRuleTime(scenario, scenario.types[0].id, 0, 0, 25);
  assert.equal(timed.types[0].handlers[0].outcomes[0].durationMs, 25);
  const { instances } = analyzeArchitecture(timed, { replications: 1 }).simulated;
  assert.deepEqual(instances.map(item => item.execution.meanMs), [25, 25]);
});

// Task 8b: a connector type opens like a behavior, its elements in order between its roles.
const connectorOf = typeId => ({ kind: 'connector', typeId });
const contracts = import('../../js/architecture-studio/connector-contracts.mjs');
const elementsOf = canvas => canvas.nodes.filter(item => item.kind === 'connector-element');
const presetKinds = ['broadcast', 'publish-subscribe', 'pipe', 'message-queue', 'competing-queue', 'correlated-join', 'call-return'];

function oneTypeModel(model, namedConnectorProtocols, kind) {
  return { ...model, connectorTypes: [{ id: 'Channel', kind, roles: structuredClone(namedConnectorProtocols[kind].roles) }] };
}

test('the connector view of each catalog preset lists its elements in pipeline order between its roles', async () => {
  const { model, diagramSnapshot, namedConnectorProtocols, presetElements } = await setup();
  const { describeElements } = await contracts;
  for (const kind of presetKinds) {
    const design = oneTypeModel(model, namedConnectorProtocols, kind);
    const canvas = diagramSnapshot(design, connectorOf('Channel'));
    assert.equal(canvas.title, 'Channel connector');
    assert.deepEqual(elementsOf(canvas).map(item => item.record), presetElements(kind), `${kind} shows its preset in order`);
    assert.equal(canvas.contract, describeElements(presetElements(kind)), `${kind} states the contract its elements compose`);
    const request = canvas.nodes.filter(item => item.kind === 'connector-role' && item.record.phase !== 'reply');
    const flow = canvas.edges.filter(item => item.layout !== 'return').map(item => [item.from.node, item.to.node]);
    const chain = [...request.filter(item => item.record.direction === 'input'),
      ...elementsOf(canvas).filter(item => item.record.element !== 'reply'), ...request.filter(item => item.record.direction === 'output')];
    assert.deepEqual(flow, chain.slice(1).map((item, index) => [chain[index].id, item.id]), `${kind} flows from its input role to its output role`);
    assert.ok(canvas.edges.every(item => item.readOnly), `${kind} draws its flow read-only`);
  }
  const pipe = diagramSnapshot(oneTypeModel(model, namedConnectorProtocols, 'pipe'), connectorOf('Channel'));
  assert.equal(elementsOf(pipe)[0].label, 'Buffer · shared · 8 · block');
});

test('a call–return connector carries its reply back in a second row from the callee’s role to the caller’s', async () => {
  const { model, diagramSnapshot } = await setup('show-cue-call');
  const canvas = diagramSnapshot(model, connectorOf('ShowCueCall'));
  const replyRow = canvas.edges.filter(item => item.layout === 'return').map(item => [item.from.node, item.to.node]);
  assert.deepEqual(replyRow, [['role:reply', 'element:reply'], ['element:reply', 'role:return']]);
  const column = id => canvas.nodes.find(item => item.id === id).column;
  assert.ok(column('role:reply') > column('element:reply') && column('element:reply') > column('role:return'),
    'the reply row runs from right to left');
});

test('a catalog preset is read-only until it is customized', async () => {
  const { model, diagramSnapshot, diagramUpdate } = await setup('notifications');
  const canvas = diagramSnapshot(model, connectorOf('NoticeChannel'));
  assert.equal(canvas.preset, 'This is the catalog’s Publish–subscribe. Customize it to change its elements.');
  assert.deepEqual(canvas.palette, []);
  assert.ok(elementsOf(canvas).every(item => item.locked && !item.removable));
  assert.throws(() => diagramUpdate(model, connectorOf('NoticeChannel'), node('element:distribute'), { to: 'all' }), /Customize/);
});

test('Customize stores the type’s elements with its settings folded in, and opens nothing new', async () => {
  const { model, diagramSnapshot, diagramUpdate, connectorElements } = await setup('notifications');
  const before = structuredClone(model);
  const customized = diagramUpdate(model, connectorOf('NoticeChannel'), node('connector-type:NoticeChannel'), { customize: true });
  const type = customized.model.connectorTypes.find(item => item.id === 'NoticeChannel');
  assert.deepEqual(type.elements, connectorElements(before.connectorTypes[0]));
  assert.equal(type.settings, undefined);
  assert.deepEqual(model, before);
  const canvas = diagramSnapshot(customized.model, connectorOf('NoticeChannel'));
  assert.equal(canvas.preset, undefined);
  assert.deepEqual(canvas.palette.map(tool => tool.id), ['element:join', 'element:shared', 'element:receiver', 'element:reply']);
});

async function customizedNotices() {
  const api = await setup('notifications');
  const view = connectorOf('NoticeChannel');
  const { model } = api.diagramUpdate(api.model, view, node('connector-type:NoticeChannel'), { customize: true });
  return { ...api, model, view };
}

test('a receiver buffer and Deliver wait make a publish–subscribe a durable subscription that validates', async () => {
  const { model, view, diagramAdd, diagramUpdate, diagramSnapshot, validateArchitecture } = await customizedNotices();
  const buffered = diagramAdd(model, view, 'element:receiver');
  assert.deepEqual(buffered.select, node('element:receiver'));
  const waiting = diagramUpdate(buffered.model, view, node('element:deliver'), { whenBusy: 'wait' });
  assert.deepEqual(waiting.model.connectorTypes[0].elements, [
    { element: 'distribute', to: 'matching' }, { element: 'buffer', scope: 'receiver', capacity: 8, whenFull: 'block' },
    { element: 'transfer', delayMs: 3 }, { element: 'deliver', whenBusy: 'wait' },
  ]);
  assert.deepEqual(validateArchitecture(waiting.model), []);
  assert.match(diagramSnapshot(waiting.model, view).contract, /Each receiver has its own buffer of 8 items.*A busy receiver is waited for/);
});

test('Deliver wait without a buffer is refused with the engine’s rule and leaves the model unchanged', async () => {
  const { model, view, diagramUpdate, elementRules } = await customizedNotices();
  const before = structuredClone(model);
  assert.throws(() => diagramUpdate(model, view, node('element:deliver'), { whenBusy: 'wait' }), { message: elementRules.bufferForWaiting });
  assert.deepEqual(model, before);
});

test('the element palette disables an element that is present or that the engine’s rules refuse, and says why', async () => {
  const { model, view, diagramAdd, diagramSnapshot, elementRules } = await customizedNotices();
  const tools = canvas => new Map(canvas.palette.map(tool => [tool.id, tool.disabled]));
  const open = tools(diagramSnapshot(model, view));
  assert.equal(open.get('element:reply'), elementRules.replyNeedsCallRoles);
  assert.equal(open.get('element:receiver'), undefined);
  const buffered = tools(diagramSnapshot(diagramAdd(model, view, 'element:receiver').model, view));
  assert.equal(buffered.get('element:receiver'), 'Receiver buffer is already in this connector.');
  assert.equal(buffered.get('element:join'), elementRules.directOnly);
});

test('only Join, the buffers and Reply can be removed, and the rules still apply to a removal', async () => {
  const { model, diagramSnapshot, diagramUpdate, diagramRemove, elementRules } = await setup('show-cue-call');
  const view = connectorOf('ShowCueCall');
  const { model: customized } = diagramUpdate(model, view, node('connector-type:ShowCueCall'), { customize: true });
  const removable = new Map(elementsOf(diagramSnapshot(customized, view)).map(item => [item.id, item.removable]));
  assert.deepEqual(Object.fromEntries(removable), {
    'element:distribute': false, 'element:transfer': false, 'element:deliver': false, 'element:reply': true,
  });
  assert.throws(() => diagramRemove(customized, view, node('element:reply')), { message: elementRules.callRolesNeedReply });
});

test('the Reply element’s Caller makes a call–return asynchronous', async () => {
  const { model, diagramUpdate, connectorLabel, connectorElements } = await setup('show-cue-call');
  const view = connectorOf('ShowCueCall');
  const { model: customized } = diagramUpdate(model, view, node('connector-type:ShowCueCall'), { customize: true });
  const calling = diagramUpdate(customized, view, node('element:reply'), { callerWaits: false }).model;
  const type = calling.connectorTypes.find(item => item.id === 'ShowCueCall');
  assert.equal(connectorLabel({ kind: type.kind, elements: connectorElements(type) }), 'Asynchronous call–return');
});

test('Customize a copy gives a placed connector its own type and opens it, leaving the shared type alone', async () => {
  const { model, diagramUpdate } = await setup('notifications');
  const before = structuredClone(model.connectorTypes[0]);
  const copied = diagramUpdate(model, topology, node('connector-instance:notifications'), { customize: true });
  assert.deepEqual(copied.open, connectorOf('NoticeChannelCustom'));
  assert.deepEqual(copied.select, node('connector-instance:notifications'));
  assert.equal(copied.model.connectorInstances[0].type, 'NoticeChannelCustom');
  assert.deepEqual(copied.model.connectorTypes[0], before);
  const copy = copied.model.connectorTypes[1];
  assert.equal(copy.id, 'NoticeChannelCustom');
  assert.deepEqual(copy.elements, [{ element: 'distribute', to: 'matching' }, { element: 'transfer', delayMs: 3 }, { element: 'deliver', whenBusy: 'reject' }]);
});

test('a Library connector type opens its connector view', async () => {
  const { model, diagramSnapshot } = await setup('notifications');
  const card = diagramSnapshot(model, library).nodes.find(item => item.id === 'connector-type:NoticeChannel');
  assert.deepEqual(card.open, connectorOf('NoticeChannel'));
});

// Event types in the editor: compatibility follows the order in both directions of a gesture, sends keep their stated
// type through renames and leave with their output, and the type's diagrams read the guard and the stated type.
const { replyTypesDesign } = require('./helpers/architecture-studio-reply-types.js');
const typeIn = (model, id) => model.types.find(type => type.id === id);

test('a port fits the other end of a link by the order, whichever end the gesture starts at', async () => {
  const { portMismatch } = await import('../../js/architecture-studio/diagram-port-contract.mjs');
  const { eventTypeOrder } = await analysis;
  const order = eventTypeOrder(replyTypesDesign());
  const subject = 'A connection at alarm.failed';
  const output = event => ({ direction: 'output', event });
  const input = event => ({ direction: 'input', event });
  // Started at a Failed input: a more specific output fits, a more general one does not.
  assert.equal(portMismatch(subject, 'output', 'Failed', 'alarm.timeout', output('TimedOut'), order), null);
  assert.equal(portMismatch(subject, 'output', 'Failed', 'store.reply', output('Reply'), order),
    'A connection at alarm.failed requires an output port for event type Failed or one of its subtypes. store.reply is an output port carrying Reply.');
  // Started at a TimedOut output: a more general input fits, a more specific one does not.
  assert.equal(portMismatch('A connection at alarm.timeout', 'input', 'TimedOut', 'alarm.failed', input('Failed'), order), null);
  assert.equal(portMismatch('A connection at store.reply', 'input', 'Reply', 'alarm.failed', input('Failed'), order),
    'A connection at store.reply requires an input port for event type Reply or one of its supertypes. alarm.failed is an input port carrying Failed.');
  // Without declared event types the wording is that of equal types, as before.
  assert.equal(portMismatch('A connection at a.b', 'input', 'Frame', 'c.d', input('Alert')),
    'A connection at a.b requires an input port for event type Frame. c.d is an input port carrying Alert.');
});

test('a line connects a more specific output to a more general input, and refuses the other way with the rule', async () => {
  const { diagramConnect, diagramConnectionIssue, validateArchitecture } = await setup();
  const model = replyTypesDesign();
  const connected = diagramConnect(model, topology, handle('instance:alarm', 'timeout'), handle('instance:alarm', 'failed'));
  assert.ok(connected.model.connections.some(link => link.from === 'alarm.timeout' && link.to === 'alarm.failed'));
  assert.deepEqual(validateArchitecture(connected.model), []);
  assert.equal(diagramConnectionIssue(model, topology, handle('instance:alarm', 'raised'), handle('instance:alarm', 'late')),
    'alarm.raised carries Failed. alarm.late accepts TimedOut. The output\'s event type must be the input\'s type or one of its subtypes.');
});

test('moving a line\'s end and attaching to a connector role accept a more specific output and refuse a more general one', async () => {
  const { diagramConnect, diagramSnapshot } = await setup();
  const { prepareDiagramReconnection } = await import('../../js/architecture-studio/diagram-reconnect.mjs');
  const model = replyTypesDesign();
  const graph = diagramSnapshot(model, topology);
  const fromEnd = prepareDiagramReconnection(model, topology, graph, 'connection:replies', 'from');
  assert.equal(fromEnd(handle('instance:alarm', 'timeout')).model.connections[0].from, 'alarm.timeout');
  const toEnd = prepareDiagramReconnection(model, topology, graph, 'connection:replies', 'to');
  assert.throws(() => toEnd(handle('instance:alarm', 'failed')), /requires an input port for event type Reply or one of its supertypes/);

  model.connectorTypes = [{ id: 'FailedPipe', kind: 'pipe', roles: [
    { id: 'writer', direction: 'input', event: 'Failed' }, { id: 'reader', direction: 'output', event: 'Failed' }] }];
  model.connectorInstances = [{ id: 'alerts', type: 'FailedPipe', attachments: [] }];
  const pipe = role => handle('connector-instance:alerts', role);
  const read = diagramConnect(model, topology, pipe('reader'), handle('instance:gateway', 'result'));
  const written = diagramConnect(read.model, topology, handle('instance:alarm', 'timeout'), pipe('writer'));
  assert.equal(written.model.connectorInstances[0].type, 'FailedPipe', 'a role that takes the port keeps its type');
  assert.deepEqual(written.model.connectorInstances[0].attachments.map(item => item.role), ['reader', 'writer']);
  assert.throws(() => diagramConnect(read.model, topology, handle('instance:store', 'reply'), pipe('writer')),
    /requires an output port for event type Failed or one of its subtypes\. store\.reply is an output port carrying Reply/);
  assert.throws(() => diagramConnect(read.model, topology, pipe('reader'), handle('instance:alarm', 'late')),
    /requires an input port for event type Failed or one of its supertypes\. alarm\.late is an input port carrying TimedOut/);
});

test('a component changes type only when every connection still fits the order', async () => {
  const { componentTypeChoices } = await import('../../js/architecture-studio/diagram-component-actions.mjs');
  const model = replyTypesDesign();
  const handler = input => ({ input, outcomes: [{ probability: 1, durationMs: 1, emit: [] }] });
  model.types.push(
    { id: 'Picky', inputs: [{ id: 'result', event: 'Failed' }], outputs: [{ id: 'done', event: 'Reply' }], handlers: [handler('result')] },
    { id: 'Strict', inputs: [{ id: 'save', event: 'Upload' }], outputs: [{ id: 'reply', event: 'Failed' }], handlers: [handler('save')] },
    { id: 'Loose', inputs: [{ id: 'save', event: 'Upload' }], outputs: [{ id: 'reply', event: 'Event' }], handlers: [handler('save')] },
  );
  const issueOf = (member, id) => componentTypeChoices(model, topology, member).find(choice => choice.id === id).issue;
  // The gateway takes every Reply the store sends; a type that takes only Failed would refuse a Stored.
  assert.match(issueOf({ id: 'gateway', type: 'Gateway' }, 'Picky'), /must be the input's type or one of its subtypes/);
  // The store's reply may become more specific (a Failed is a Reply), not unrelated to Reply.
  assert.equal(issueOf({ id: 'store', type: 'Store' }, 'Strict'), undefined);
  assert.match(issueOf({ id: 'store', type: 'Store' }, 'Loose'), /must be the input's type or one of its subtypes/);
});

test('renaming an output carries its stated type, and a send removed from an outcome takes its type with it', async () => {
  const { diagramUpdate, diagramRemove, validateArchitecture } = await setup();
  const model = replyTypesDesign();
  const renamed = diagramUpdate(model, behaviorOf('Store'), node('output:reply'), { id: 'answer' }).model;
  assert.deepEqual(typeIn(renamed, 'Store').handlers[0].outcomes.map(outcome => [outcome.emit, outcome.emitAs]),
    [[['answer'], { answer: 'Stored' }], [['answer'], { answer: 'TimedOut' }]]);
  assert.deepEqual(validateArchitecture(renamed), []);
  const removed = diagramRemove(model, behaviorOf('Store'), edge('emission:0:1:0')).model;
  const outcome = typeIn(removed, 'Store').handlers[0].outcomes[1];
  assert.deepEqual(outcome.emit, []);
  assert.equal(Object.hasOwn(outcome, 'emitAs'), false);
  assert.deepEqual(validateArchitecture(removed), []);
});

test('the activity diagram reads a rule\'s type on its trigger and a stated send as "Emits as"', async () => {
  const { diagramSnapshot } = await setup();
  const model = replyTypesDesign();
  typeIn(model, 'Gateway').handlers.push({ input: 'result', event: 'Failed', outcomes: [{ probability: 1, durationMs: 2, emit: [] }] });
  const gateway = diagramSnapshot(model, behaviorOf('Gateway'));
  assert.deepEqual(gateway.edges.filter(item => item.kind === 'trigger').map(item => [item.label, item.caption]),
    [['Starts handler', false], ['[is Failed]', true]]);
  const store = diagramSnapshot(model, behaviorOf('Store'));
  assert.deepEqual(store.edges.filter(item => item.kind === 'emission').map(item => [item.label, item.caption]),
    [['Emits as Stored', true], ['Emits as TimedOut', true]]);
  // Without a stated type the line reads as before.
  const plain = diagramSnapshot(model, behaviorOf('Gateway')).edges.find(item => item.kind === 'emission');
  assert.deepEqual([plain.label, plain.caption], ['Emits', false]);
});

test('the state machine reads a rule\'s type, a general rule as the rest, and a stated send as "emit … as"', async () => {
  const { diagramSnapshot } = await setup();
  const model = replyTypesDesign();
  const gateway = typeIn(model, 'Gateway');
  gateway.states = ['Open'];
  gateway.initialState = 'Open';
  gateway.handlers.push({ input: 'result', event: 'Failed', outcomes: [{ probability: 1, durationMs: 2, emit: ['done'], emitAs: { done: 'TimedOut' } }] });
  const chart = diagramSnapshot(model, { ...behaviorOf('Gateway'), notation: 'state' });
  assert.deepEqual(chart.edges.filter(item => item.kind === 'outcome').map(item => item.label), [
    'result(Reply) [not is Failed] / service 10 ms, emit done',
    'result(Reply) [is Failed] / service 2 ms, emit done as TimedOut',
  ]);
});
