// The designs whose code the tests print and run in every language: each example as authored, each example after
// every tactic the Studio offers and the engine plans on one of its top-level elements, and a few designs no example
// has, each built for one printing rule (host-role order, framework names a design takes, unusual values) or for a
// kind of class no example has (a customized connector type, an inline routing policy, a heartbeat watchdog).
const engine = import('../../../js/architecture-studio/analysis.mjs');
const examples = import('../../../js/architecture-studio/examples.mjs');
const models = import('../../../js/architecture-studio/model.mjs');
const tactics = import('../../../js/architecture-studio/tactic-catalog.mjs');
const kinds = import('../../../js/architecture-studio/component-kinds.mjs');
const watching = import('../../../js/architecture-studio/watch-edits.mjs');

async function exampleModel(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

const host = id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 10, activeW: 20, downW: 0 });

/**
 * The nested example with Link given two host roles, `processor` and `stamper`, and one occurrence that binds them in
 * the other order: the class takes its hosts in its definition's order, whatever order the occurrence names them in.
 */
async function hostRolesInOtherOrder() {
  const model = await exampleModel('nested');
  const link = model.assemblyLibrary.find(item => item.id === 'Link');
  link.hostRoles = ['processor', 'stamper'];
  link.instances.find(item => item.id === 'marker').host = 'stamper';
  model.hosts.push(host('Far'));
  model.assemblies = [{ id: 'left', definition: 'Link', hosts: { stamper: 'Far', processor: 'physical' } }];
  model.connections = [];
  model.workloads = [];
  model.styleClaims = [];
  return model;
}

/** The notifications example with the publish–subscribe style claimed, so Publisher and Subscriber extend role classes. */
async function notificationsInStyle() {
  const model = await exampleModel('notifications');
  model.styleClaims = [{ id: 'pubsub', profile: 'publish-subscribe', roles: { publisher: ['publisher'],
    channel: ['notifications'], subscriber: ['console', 'alerts', 'digest'] } }];
  return model;
}

/** Types named `Component` and `Pipe`, the names of framework classes, joined by a catalog pipe. */
async function frameworkNamedTypes() {
  const { blankModel } = await models;
  const item = id => ({ id, event: 'Item' });
  return { ...blankModel(),
    types: [
      { id: 'Component', inputs: [item('start')], outputs: [item('out')],
        handlers: [{ input: 'start', outcomes: [{ probability: 1, durationMs: 1, emit: ['out'] }] }] },
      { id: 'Pipe', inputs: [item('take')], outputs: [],
        handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 1, emit: [] }] }] },
    ],
    hosts: [host('Rack')],
    instances: [{ id: 'source', type: 'Component', host: 'Rack', queue: 1 }, { id: 'sink', type: 'Pipe', host: 'Rack', queue: 1 }],
    connectorTypes: [{ id: 'Feed', kind: 'pipe', roles: [{ id: 'writer', direction: 'input', event: 'Item' },
      { id: 'reader', direction: 'output', event: 'Item' }] }],
    connectorInstances: [{ id: 'feed', type: 'Feed', attachments: [{ role: 'writer', endpoint: 'source.out' },
      { role: 'reader', endpoint: 'sink.take' }] }],
  };
}

/** The relay with a fractional delay and one beyond the range of a 32-bit integer. */
async function unusualTimes() {
  const model = await exampleModel('relay');
  model.connections.find(connection => connection.id === 'live-alert').delayMs = 2.5;
  // The engine requires the targets of one dispatch output to share one delay, so the long one is on a queued line.
  model.connections.find(connection => connection.id === 'archive-frame').delayMs = 3e9;
  return model;
}

/** The call–return example with its `return` role, a keyword in most languages, renamed to `back`. */
async function returnRoleRenamed() {
  const model = await exampleModel('show-cue-call');
  for (const type of model.connectorTypes) type.roles.find(role => role.id === 'return').id = 'back';
  for (const instance of model.connectorInstances) {
    for (const attachment of instance.attachments) if (attachment.role === 'return') attachment.role = 'back';
  }
  return model;
}

/** The notifications example whose channel type composes its own elements: a Buffer per subscriber, Deliver waits. */
async function customizedChannel() {
  const model = await exampleModel('notifications');
  model.connectorTypes[0].elements = [{ element: 'distribute', to: 'matching' },
    { element: 'buffer', scope: 'receiver', capacity: 4, whenFull: 'block' }, { element: 'transfer', delayMs: 0 },
    { element: 'deliver', whenBusy: 'wait' }];
  return model;
}

/** The relay whose receiver dispatches by an inline routing policy, a class of the design's own. */
async function inlineRoutingPolicy() {
  const model = await exampleModel('relay');
  model.types.find(type => type.id === 'Receiver').routes = [{ output: 'dispatch',
    weights: { 'decoder1.decode': 2, 'decoder2.decode': 1 },
    policy: { version: 1, steps: [{ op: 'filter', field: 'eligible' }, { op: 'random', weight: 'weight' }] } }];
  return model;
}

/**
 * Several handlers for one input. Echo is the example of docs/architecture-studio.md, "Behavior inside a component": a
 * handler guarded by state and request class, and a general one. Gate's `open` has only guarded handlers (an item no
 * guard admits is rejected), authored with the less specific guard first, and weighted outcomes that differ in what
 * they send and schedule. Gate sends to Echo, so the wiring binds a port of each method.
 */
async function handlersOfOneInput() {
  const { blankModel } = await models;
  const pulse = id => ({ id, event: 'Pulse' });
  const once = (durationMs, emit, more = {}) => [{ probability: 1, durationMs, emit, ...more }];
  return { ...blankModel(),
    types: [
      { id: 'Echo', inputs: [pulse('in')], outputs: [pulse('out')], states: ['Ready'], initialState: 'Ready',
        handlers: [{ input: 'in', state: 'Ready', requestClass: 'Priority', outcomes: once(1, ['out']) },
          { input: 'in', outcomes: once(2, ['out']) }] },
      { id: 'Gate', inputs: [pulse('open'), pulse('tick')], outputs: [pulse('out'), { id: 'alarm', event: 'Alarm' }],
        states: ['Closed', 'Open'], initialState: 'Closed',
        handlers: [
          { input: 'open', requestClass: 'Urgent', outcomes: once(1, ['alarm']) },
          { input: 'open', state: 'Closed', outcomes: [
            { probability: 0.5, durationMs: 1, emit: ['out'], nextState: 'Open', timers: [{ input: 'tick', delayMs: 5 }] },
            { probability: 0.5, durationMs: 2, emit: ['out', 'alarm'], nextState: 'Open' }] },
          { input: 'tick', outcomes: once(0, [], { nextState: 'Closed' }) },
        ] },
    ],
    hosts: [host('Machine')],
    instances: [{ id: 'gate', type: 'Gate', host: 'Machine', queue: 1 }, { id: 'echo', type: 'Echo', host: 'Machine', queue: 0 }],
    connections: [{ id: 'gate-echo', from: 'gate.out', to: 'echo.in', mode: 'queue', delayMs: 0 }],
  };
}

/**
 * The watched worker with a second worker and a heartbeat watchdog beside the ping/echo one: the ping/echo watchdog
 * watches both workers, and the heartbeat watchdog watches both too, so that each Worker gets a heartbeat output with
 * its Heartbeat routine. Built with the editor's own watch edit, as a student would connect them.
 */
async function watchedByHeartbeat() {
  const { createComponentKind } = await kinds;
  const { watchComponent } = await watching;
  const model = await exampleModel('watched-worker');
  const heartbeat = createComponentKind(model, 'heartbeat-watchdog');
  model.instances.push({ id: 'worker2', type: 'Worker', host: 'Server', queue: 8, startupMs: 500 },
    { id: 'pulse', type: heartbeat.id, host: 'Supervisor', queue: 1 });
  watchComponent(model, model, 'monitor', 'worker2');
  watchComponent(model, model, 'pulse', 'worker');
  watchComponent(model, model, 'pulse', 'worker2');
  return model;
}

/**
 * The watched worker whose watchdog pings on an output named `watch`, the name of a method of the framework's
 * watchdogs: the port must take another name in the code, or it would hide that method.
 */
async function watchdogPortNamedWatch() {
  const model = await exampleModel('watched-worker');
  const watchdog = model.types.find(type => type.watch);
  watchdog.outputs.find(port => port.id === 'ping').id = 'watch';
  watchdog.watch.output = 'watch';
  const pings = model.connectorInstances[0].attachments.find(arm => arm.endpoint === 'monitor.ping');
  pings.endpoint = 'monitor.watch';
  return model;
}

/** Designs that hold what no example holds, each named for the rule it exercises. */
async function specialDesigns() {
  return [
    { name: 'watched workers with a heartbeat watchdog too', model: await watchedByHeartbeat() },
    { name: 'a watchdog that pings on an output named watch', model: await watchdogPortNamedWatch() },
    { name: 'notifications with a customized channel type', model: await customizedChannel() },
    { name: 'relay with an inline routing policy', model: await inlineRoutingPolicy() },
    { name: 'nested with host roles bound in the other order', model: await hostRolesInOtherOrder() },
    { name: 'notifications in the publish–subscribe style', model: await notificationsInStyle() },
    { name: 'types named Component and Pipe', model: await frameworkNamedTypes() },
    { name: 'relay with fractional and large delays', model: await unusualTimes() },
    { name: 'show-cue-call with its return role renamed', model: await returnRoleRenamed() },
    { name: 'several handlers for one input', model: await handlersOfOneInput() },
  ];
}

/** The relay with its receiver's route set to `route` (policy, telemetry) and frames every `intervalMs`. */
async function relayRouted(route, intervalMs = 250) {
  const model = await exampleModel('relay');
  model.types.find(type => type.id === 'Receiver').routes = [{ output: 'dispatch', ...route }];
  model.workloads[0].intervalMs = intervalMs;
  return model;
}

/**
 * Designs that each use one thing the simulator models and the examples do not, so that the run is checked against
 * the simulator on it: how routing policies observe their receivers (live and blind telemetry, a route that states no
 * telemetry, sampled telemetry, which the run does not model), when an implicit dispatch decides, the feedback a policy hears over the network, and
 * a network route through a host that fails.
 */
async function engineFeatureDesigns() {
  const capacityAware = await relayRouted({ policy: 'capacity-aware', telemetry: { kind: 'live' } }, 60);
  capacityAware.instances.filter(item => item.type === 'Decoder').forEach((item, index) => { item.queue = 2 ** index; });
  // A route that names no telemetry observes blind, as the engine resolves it: the capacity-aware policy then sees no
  // room in any decoder, while live telemetry would steer frames away from the full ones.
  const capacityUnstated = await relayRouted({ policy: 'capacity-aware' }, 60);
  capacityUnstated.instances.filter(item => item.type === 'Decoder').forEach((item, index) => { item.queue = 2 ** index; });
  const implicit = await exampleModel('relay');
  delete implicit.types.find(type => type.id === 'Receiver').routes;
  for (const connection of implicit.connections.filter(item => item.mode === 'dispatch')) connection.delayMs = 30;
  implicit.workloads[0].intervalMs = 60;
  const failingTargets = async policy => {
    const model = await relayRouted({ policy, telemetry: { kind: 'live' } });
    for (const id of ['decoder1', 'decoder3']) model.instances.find(item => item.id === id).mttfMs = 4000;
    return model;
  };
  const weighted = await failingTargets('weighted-random');
  weighted.connections.filter(item => item.mode === 'dispatch').forEach((item, index) => { item.weight = index + 1; });
  const blindQueue = await relayRouted({ policy: 'least-reported-queue', telemetry: { kind: 'blind' } }, 60);
  const throughCompute = await exampleModel('relay');
  for (const item of throughCompute.instances.filter(each => each.type === 'Decoder')) item.host = 'Operations';
  Object.assign(throughCompute.hosts.find(host => host.id === 'Compute'), { mttfMs: 3000, mttrMs: 800 });
  return [
    { name: 'relay routed by capacity, live', model: capacityAware },
    { name: 'relay routed by capacity, telemetry unstated', model: capacityUnstated },
    { name: 'relay with an implicit dispatch after 30 ms', model: implicit },
    { name: 'relay round robin over targets that crash, live', model: await failingTargets('round-robin') },
    { name: 'relay uniform random over targets that crash, live', model: await failingTargets('uniform-random') },
    { name: 'relay weighted random over targets that crash, live', model: weighted },
    { name: 'relay by least outstanding, live', model: await relayRouted({ policy: 'least-outstanding', telemetry: { kind: 'live' } }, 60) },
    { name: 'relay by least reported queue, live', model: await relayRouted({ policy: 'least-reported-queue', telemetry: { kind: 'live' } }, 60) },
    { name: 'relay by least reported queue, blind', model: blindQueue },
    { name: 'relay routed by capacity, blind', model: await relayRouted({ policy: 'capacity-aware', telemetry: { kind: 'blind' } }) },
    { name: 'relay whose frames cross a host that fails', model: throughCompute },
    { name: 'relay routed by sampled telemetry', model: await relayRouted({ policy: 'least-reported-queue',
      telemetry: { kind: 'sampled', periodMs: 100, delayMs: 5 } }, 60) },
  ];
}

/** Each example as authored, once per tactic the catalog offers on one of its top-level elements, and the special designs. */
async function designsToRun() {
  const { studioExamples } = await examples;
  const { inspectArchitecture, planTactic } = await engine;
  const { tacticRequestFor, tacticsFor } = await tactics;
  const found = [];
  for (const { id, model } of studioExamples) {
    found.push({ name: id, model: structuredClone(model) });
    const layered = { ...structuredClone(model), tacticApplications: model.tacticApplications ?? [] };
    const items = [...(layered.instances ?? []).map(record => ({ kind: 'instance', record })),
      ...(layered.connections ?? []).map(record => ({ kind: 'connection', record }))];
    for (const item of items) {
      for (const { tactic } of tacticsFor(item, { kind: 'topology' }, layered)) {
        try {
          const { request } = tacticRequestFor(tactic, item, inspectArchitecture(layered));
          found.push({ name: `${id} + ${tactic} on ${item.record.id}`, model: planTactic(layered, request).after });
        } catch {
          // A tactic the engine refuses for this element leaves nothing to run.
        }
      }
    }
  }
  return [...found, ...await specialDesigns()];
}

module.exports = { designsToRun, engineFeatureDesigns, frameworkNamedTypes, handlersOfOneInput, hostRolesInOtherOrder, notificationsInStyle, watchdogPortNamedWatch, watchedByHeartbeat };
