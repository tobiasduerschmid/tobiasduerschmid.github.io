import type { StyleMode, StyleProfile, StyleRoute, StyleRule } from './design-rules-styles.ts';

// These records are the executable constraints shown in the Studio definition inspector.
const one = { minimum: 1 };
const optional = { minimum: 0 };
const several = { minimum: 2 };
const oneStore = { minimum: 1, maximum: 1 };
const channel = { minimum: 1, connectorMember: true };
const calls: StyleMode[] = ['call', 'call-return'];
const messages: StyleMode[] = ['queue', 'message-queue', 'competing-queue'];
const notifications: StyleMode[] = ['publish-subscribe', 'broadcast'];
const flow: StyleMode[] = [...messages, ...notifications, 'dispatch', 'pipe', 'correlated-join'];
const transfers: StyleMode[] = [...calls, ...flow];

const route = (from: string, to: string, modes: readonly StyleMode[] = transfers): StyleRoute => ({ from, to, modes });
const allow = (...routes: StyleRoute[]): StyleRule => ({ id: 'permitted-bindings', kind: 'allow-routes', routes });
const needs = (binding: StyleRoute, owner: 'source' | 'destination' | 'either', distinctNeighbors = 1): StyleRule => ({
  id: `${binding.from}-${binding.to}-${owner}`, kind: 'require-binding', route: binding, owner, distinctNeighbors,
});
const both = (binding: StyleRoute) => [needs(binding, 'source'), needs(binding, 'destination')];
const path = (from: string, to: string, owner: 'source' | 'destination'): StyleRule => ({
  id: `path-${from}-${to}-${owner}`, kind: 'require-path', from, to, owner,
});
const memory = (role: string): StyleRule => ({
  id: 'read-and-update', kind: 'handler-pair', role, first: { assignsState: true }, second: { guarded: true, emits: true },
  inputs: 'different', explanation: 'Provide an operation that stores a state value and a separate read operation whose output depends on state.',
});
const factUpdates = (role: string): StyleRule => ({
  id: 'state-triggered-facts', kind: 'handler-pair', role, first: { assignsState: true }, second: { guarded: true, emits: true },
  inputs: 'different', explanation: 'Store a fact and let a separate input emit an event under a guard on the stored state.',
});
const profile = (label: string, description: string, roles: StyleProfile['roles'], rules: StyleRule[]): StyleProfile =>
  ({ version: 1, label, description, roles, rules, references: [] });

const batchInput = route('producer', 'gate', flow);
const batchOutput = route('gate', 'consumer', flow);
const starts = route('fork', 'branch', ['broadcast', 'queue']);
const collected = route('branch', 'join', ['correlated-join']);
const released = route('join', 'sink', ['correlated-join']);
const controlLoop = [route('sensor', 'controller'), route('controller', 'actuator'), route('actuator', 'plant'), route('plant', 'sensor')];
const enqueue = route('producer', 'queue', messages);
const dequeue = route('queue', 'consumer', messages);
const announces = route('announcer', 'handler', notifications);
const changes = route('store', 'rule', notifications);
const call = route('caller', 'callee', calls);
const serves = route('client', 'server', calls);
const subroutine = { ...route('main', 'subroutine', calls), blocking: true };
const nestedCall = { ...route('subroutine', 'subroutine', calls), blocking: true };
const methods = route('client', 'object', calls);
const components = route('component', 'component');
const peers = route('peer', 'peer');
const lookup = route('client', 'registry', calls);
const invocation = route('client', 'provider', calls);
const layers = ['presentation', 'application', 'data'];
const layerUse = [route('presentation', 'application'), route('application', 'data')];
const layerRoles = { presentation: one, application: one, data: one };
const layeredRules = [
  allow(...layers.map(level => route(level, level)), ...layerUse),
  path('presentation', 'application', 'source'), path('application', 'data', 'source'), path('presentation', 'data', 'destination'),
];
const write = route('writer', 'store');
const read = route('reader', 'store');
const storageRoles = { writer: optional, reader: optional, store: oneStore };
const accessRules = [
  allow(write, read, route('store', 'writer'), route('store', 'reader')),
  needs(write, 'source'), needs(read, 'source'), memory('store'),
];
const post = route('knowledgeSource', 'board');
const notify = route('board', 'knowledgeSource', notifications);
const update = route('controller', 'model');
const refresh = route('model', 'view', notifications);
const service = route('gateway', 'service');
const brokerSubmission = route('client', 'broker');
const brokerInvocation = route('broker', 'service');
const sample = route('sensor', 'edge');
const uplink = route('edge', 'cloud');

export const additionalStyleProfiles = {
  'batch-sequential': profile('Batch sequential',
    'This finite-batch model collects successive records on one input. A later state releases a completed batch to the next stage.',
    { producer: optional, gate: one, consumer: one }, [
      allow(batchInput, batchOutput), needs(batchInput, 'source'), ...both(batchOutput),
      { id: 'collect-before-release', kind: 'handler-pair', role: 'gate', inputs: 'same', differentGuardStates: true,
        first: { guarded: true, assignsState: true, emits: false }, second: { guarded: true, emits: true },
        explanation: 'The same input must be able to collect without emitting in one state and emit the batch in a different state.' },
    ]),
  workflow: profile('Workflow',
    'Every task in this workflow is on a directed dataflow path from an input to a result. Branches, joins and intermediate tasks can be composed.',
    { source: one, step: { ...one, connectorMember: true }, sink: one }, [
      allow(route('source', 'step', flow), route('step', 'step', flow), route('step', 'sink', flow)),
      path('source', 'step', 'destination'), path('step', 'sink', 'source'), path('source', 'sink', 'destination'),
    ]),
  'fork-join': profile('Fork and join',
    'One fork output fans out to at least two distinct branches. The executable join waits for every bound branch of the same original request before it releases a result.',
    { fork: one, branch: several, join: channel, sink: one }, [
      allow(starts, collected, released), { id: 'same-emission', kind: 'require-binding', route: starts, owner: 'source', distinctNeighbors: 2, sameOutput: true },
      needs(starts, 'destination'),
      needs(collected, 'source'), needs(collected, 'destination', 2), ...both(released),
    ]),
  'process-control': profile('Process control',
    'Measurements flow to a controller, commands reach an actuator, and the plant feeds the next sensor reading. The model checks this feedback structure.',
    { sensor: one, controller: one, actuator: one, plant: one },
    [allow(...controlLoop, route('sensor', 'plant')), ...controlLoop.flatMap(both)]),
  'asynchronous-messaging': profile('Asynchronous messaging',
    'Producers offer messages through a queue that supplies consumers. Inspect its capacity, overflow behavior and receiver policy.',
    { producer: one, queue: channel, consumer: one }, [
      allow(enqueue, dequeue), ...both(enqueue), ...both(dequeue),
    ]),
  'implicit-invocation': profile('Implicit invocation',
    'An event channel determines which bound handlers receive announcements. This profile checks the notification slice of an application.',
    { announcer: one, handler: one }, [allow(announces, route('handler', 'announcer', calls)), ...both(announces)]),
  'data-triggered': profile('Data-triggered',
    'State changes in a store announce events to rules. Rules can write derived facts back to the store.',
    { store: oneStore, rule: one }, [
      allow(changes, route('rule', 'store')), ...both(changes), factUpdates('store'),
    ]),
  'call-return': profile('Call–return',
    'Calls reach a callee through a blocking terminal handoff or a correlated request/reply protocol. A named protocol declares its continuation and timing.',
    { caller: one, callee: one }, [allow(call), ...both(call)]),
  'client-server': profile('Client–server',
    'Clients initiate service requests. Servers expose the service endpoints; a matched reply can use the return roles of the same connector.',
    { client: one, server: one }, [allow(serves), ...both(serves)]),
  'main-subroutine': profile('Main program and subroutines',
    'A main program enters a synchronous call hierarchy. A subroutine may call a lower subroutine. This profile checks the acyclic variant.',
    { main: one, subroutine: one }, [
      allow(subroutine, nestedCall), needs(subroutine, 'source'), path('main', 'subroutine', 'destination'), { id: 'call-hierarchy', kind: 'acyclic' },
    ]),
  'object-oriented': profile('Object / abstract data type',
    'A client uses typed methods of an object. This mutable-object profile checks for an encapsulated state-changing operation and a separate state-sensitive query.',
    { client: one, object: one }, [
      allow(methods, route('object', 'object', calls)), needs(methods, 'source'), path('client', 'object', 'destination'), memory('object'),
    ]),
  'component-based': profile('Component-based assembly',
    'Typed runtime members, including reusable composite occurrences, participate in explicit connector bindings. Each selected member has a collaborator.',
    { component: several }, [allow(components), needs(components, 'either')]),
  'peer-to-peer': profile('Peer-to-peer',
    'A peer both initiates communication with and accepts communication from a different peer. The profile permits different incoming and outgoing neighbors.',
    { peer: several }, [allow(peers), ...both(peers)]),
  'service-oriented': profile('Service-oriented',
    'Clients invoke a provider service. A registry, when assigned, exposes a separate lookup interaction and can receive provider registrations.',
    { client: one, registry: optional, provider: one }, [
      allow(lookup, invocation, route('provider', 'registry', calls)), needs(lookup, 'destination'), ...both(invocation),
    ]),
  layered: profile('Strict layers · runtime projection',
    'Modeled service use crosses only adjacent lower groups. To check static module dependencies independently, choose Architecture review in the Menu and pick Static module.',
    layerRoles, layeredRules),
  'n-tier': profile('N-tier · logical three-tier model',
    'Presentation, application and data processing are runtime responsibilities. Each group can contain multiple members. Requests cross adjacent tiers, which may share a device.',
    layerRoles, layeredRules),
  'physical-tiers': profile('Three physically separate tiers',
    'This deployed three-tier variant groups presentation, application and data processing. Requests follow adjacent tiers and their execution hosts are disjoint.',
    layerRoles, [
      ...layeredRules, { id: 'deployed-tiers', kind: 'host-placement', roles: layers, relation: 'separate-roles' },
    ]),
  repository: profile('Shared repository',
    'A central resource stores a value and returns results through a separate state-sensitive read operation. Workloads may be the external reader or writer.',
    storageRoles, accessRules),
  blackboard: profile('Blackboard',
    'Independent knowledge sources contribute to a common board and receive notifications from it. Queries and updates use the shared board boundary.',
    { board: oneStore, knowledgeSource: several }, [
      allow(post, notify), ...both(post), ...both(notify), factUpdates('board'),
    ]),
  'shared-variables': profile('Shared variables',
    'This single-device abstraction represents a shared variable with separate stateful read and write operations. Host co-location is the model’s shared address-space assumption.',
    storageRoles, [
      ...accessRules, { id: 'shared-address-space', kind: 'host-placement', roles: ['writer', 'reader', 'store'], relation: 'together' },
    ]),
  'model-view-controller': profile('Model–View–Controller',
    'The controller updates the model and each view receives a model-change notification. A view may query the model. The event channel controls notification delivery.',
    { model: one, view: one, controller: one }, [
      allow(update, refresh, route('view', 'model', calls), route('view', 'controller')), ...both(update), ...both(refresh),
    ]),
  microservice: profile('Microservices',
    'A gateway reaches at least two different service types. Services can call peers and share a downstream data dependency. The profile checks modeled boundaries and visits.',
    { gateway: one, service: several, store: optional }, [
      allow(service, route('service', 'service'), route('service', 'store')), needs(service, 'source'),
      path('gateway', 'service', 'destination'), { id: 'service-types', kind: 'distinct-types', role: 'service', minimum: 2 },
    ]),
  broker: profile('Broker',
    'An intermediary receives client requests and forwards them to a service. A direct client-to-service path inside the claimed scope bypasses the broker.',
    { client: one, broker: one, service: one }, [
      allow(brokerSubmission, brokerInvocation), ...both(brokerSubmission), ...both(brokerInvocation),
    ]),
  'industrial-edge': profile('Industrial edge',
    'Sensor data reaches an edge node before the cloud. The edge and cloud execute on separate devices. An optional local actuator receives commands from the edge.',
    { sensor: one, edge: one, cloud: one, actuator: optional }, [
      allow(sample, uplink, route('edge', 'actuator'), route('actuator', 'sensor')), ...both(sample), ...both(uplink),
      { id: 'edge-cloud-placement', kind: 'host-placement', roles: ['edge', 'cloud'], relation: 'separate-roles' },
    ]),
} satisfies Record<string, StyleProfile>;
