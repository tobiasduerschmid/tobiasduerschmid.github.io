// Tactics in the course's vocabulary. The catalog names the performance and availability tactics of
// Software Architecture in Practice by quality and category and says how the Studio expresses each one:
// as a recorded rewrite, as a property to change, as a watchdog to add, or not at all. The helpers are pure: they read a
// diagram item, the authored model, or its inspection and return plain data for the editor to render.
import { connectorInstanceNode } from './diagram-connectors.mjs';
import { namedConnectorProtocols } from './analysis.mjs';

const rewrite = tactic => ({ kind: 'rewrite', tactic });
const property = (element, field) => ({ kind: 'property', element, field });
const none = reason => ({ kind: 'none', reason });
// A watchdog of the method's kind, 'ping-echo' or 'heartbeat'; without a method the card offers both.
const watchdog = method => ({ kind: 'watchdog', ...(method && { method }) });

const performance = 'Performance';
const availability = 'Availability';
const demand = 'Control resource demand';
const manage = 'Manage resources';
const detect = 'Detect faults';
const recover = 'Recover from faults';
const prevent = 'Prevent faults';

/**
 * `{ id, name, quality, category, approach, promotes, inhibits, inStudio, studio }`. Approach, promotes,
 * and inhibits paraphrase the book in one sentence each; `inStudio` says where the tactic lives here.
 */
export const tacticCatalog = [
  { id: 'manage-sampling-rate', name: 'Manage sampling rate', quality: performance, category: demand,
    approach: 'Capture fewer of the arriving events, for example by reading a sensor less often.',
    promotes: 'Lower latency and more headroom, because fewer events compete for the same resources.',
    inhibits: 'Fidelity, because the system sees less of what happens.',
    inStudio: 'A workload’s rate sets how often its events arrive.', studio: property('workload', 'rate') },
  { id: 'limit-event-response', name: 'Limit event response', quality: performance, category: demand,
    approach: 'Accept events only up to a set rate or queue size and drop or hold the rest.',
    promotes: 'Predictable response times for the events that are processed.',
    inhibits: 'Completeness, because events beyond the limit are lost or delayed.',
    inStudio: 'A named connector’s capacity and its rule for a full buffer bound what it accepts.', studio: property('connector', 'capacity') },
  { id: 'prioritize-events', name: 'Prioritize events', quality: performance, category: demand,
    approach: 'Serve more important events first when they compete for a resource.',
    promotes: 'Response times of the important events under load.',
    inhibits: 'Response times of the less important events, which may starve.',
    inStudio: 'A workload’s priority decides which of its requests a host that schedules by fixed priority serves first.',
    studio: property('workload', 'priority') },
  { id: 'reduce-overhead', name: 'Reduce overhead', quality: performance, category: demand,
    approach: 'Remove intermediaries and co-locate components that talk often, so less work goes into communication.',
    promotes: 'Latency, because each request crosses fewer hops and networks.',
    inhibits: 'Modifiability, because co-located or merged parts are harder to change and move separately.',
    inStudio: 'A component’s assigned host decides whether its messages cross the network.', studio: property('component', 'host') },
  { id: 'bound-execution-times', name: 'Bound execution times', quality: performance, category: demand,
    approach: 'Cap how long a response may compute, for example by limiting iterations.',
    promotes: 'Predictable latency, because no request holds a resource for long.',
    inhibits: 'Result quality, because a capped computation may stop with a less exact answer.',
    inStudio: 'A handler’s processing time sets how long each request holds its component.', studio: property('component', 'processing') },
  { id: 'increase-resource-efficiency', name: 'Increase resource efficiency', quality: performance, category: demand,
    approach: 'Improve the algorithms on the critical path so each event needs less processing.',
    promotes: 'Latency and throughput on the same hardware.',
    inhibits: 'Development effort and often readability, because faster code tends to be more intricate.',
    inStudio: 'A handler’s processing time stands for the work an improved algorithm saves.', studio: property('component', 'processing') },
  { id: 'increase-resources', name: 'Increase resources', quality: performance, category: manage,
    approach: 'Add processors, memory, or faster hardware so more work runs at once.',
    promotes: 'Throughput and latency under load.',
    inhibits: 'Cost and energy use.',
    inStudio: 'A host’s processing lanes set how many requests it serves at once.', studio: property('host', 'slots') },
  { id: 'introduce-concurrency', name: 'Introduce concurrency', quality: performance, category: manage,
    approach: 'Process independent requests or branches in parallel instead of one after another.',
    promotes: 'Latency and throughput, because waiting work no longer blocks other work.',
    inhibits: 'Simplicity and testability, because parallel paths need coordination.',
    inStudio: 'A recorded tactic turns a blocking call into a queued message and observes the branch it frees.', studio: rewrite('decouple-blocking') },
  { id: 'maintain-multiple-copies-of-computations', name: 'Maintain multiple copies of computations', quality: performance, category: manage,
    approach: 'Run several replicas of a component and spread the requests across them.',
    promotes: 'Throughput, because the copies share the load.',
    inhibits: 'Cost and consistency, because every copy needs resources and copies must agree.',
    inStudio: 'A recorded tactic adds replicas on chosen hosts and dispatches the incoming connection to them.', studio: rewrite('replicate-and-distribute') },
  { id: 'maintain-multiple-copies-of-data', name: 'Maintain multiple copies of data', quality: performance, category: manage,
    approach: 'Keep caches or replicas of data close to where it is used.',
    promotes: 'Latency of reads, because data is near at hand.',
    inhibits: 'Consistency, because the copies must be kept up to date.',
    inStudio: 'Not expressible.', studio: none('The Studio models no data stores, so there is no data to copy.') },
  { id: 'bound-queue-sizes', name: 'Bound queue sizes', quality: performance, category: manage,
    approach: 'Set how many requests may wait for a resource, and so how many are turned away when it is busy.',
    promotes: 'Bounded waiting with a small queue, or fewer rejections with a large one.',
    inhibits: 'Completeness with a small queue, or latency with a large one.',
    inStudio: 'A recorded tactic sets a component’s waiting capacity.', studio: rewrite('increase-waiting-capacity') },
  { id: 'schedule-resources', name: 'Schedule resources', quality: performance, category: manage,
    approach: 'Choose by policy which request or which server goes next when several compete.',
    promotes: 'Latency and balanced load when the policy fits the workload.',
    inhibits: 'Simplicity, and fairness for requests the policy disfavors.',
    inStudio: 'A host’s scheduling policy chooses which waiting job a free lane takes next; a dispatch output’s routing policy chooses which target takes each request.',
    studio: property('host', 'scheduling') },
  { id: 'exception-detection-by-timeout', name: 'Exception detection by timeout', quality: availability, category: detect,
    approach: 'Treat a reply that does not arrive within a set time as a fault.',
    promotes: 'Availability, because a caller stops waiting for a failed callee.',
    inhibits: 'Correctness of slow but healthy replies, which a short timeout treats as failures.',
    inStudio: 'A call–return connector’s reply timeout ends the wait for a missing reply.', studio: property('connector', 'timeoutMs') },
  { id: 'ping-echo', name: 'Ping/echo', quality: availability, category: detect,
    approach: 'Send a request to a component and treat a missing answer as a fault.',
    promotes: 'Fast fault detection.',
    inhibits: 'Network and processing capacity, which the probes consume.',
    inStudio: 'A ping/echo watchdog pings the components it watches and restarts one that does not answer in time.',
    studio: watchdog('ping-echo') },
  { id: 'heartbeat', name: 'Heartbeat', quality: availability, category: detect,
    approach: 'Have each component signal periodically and treat a missing signal as a fault.',
    promotes: 'Fault detection without a request from the observer.',
    inhibits: 'Network and processing capacity, which the signals consume.',
    inStudio: 'A heartbeat watchdog expects a heartbeat from every component it watches and restarts one that stays silent.',
    studio: watchdog('heartbeat') },
  { id: 'monitor', name: 'Monitor', quality: availability, category: detect,
    approach: 'Run a separate component that watches the health of the others.',
    promotes: 'Fault detection in one place for the whole system.',
    inhibits: 'Simplicity and cost, because the monitor itself must run and stay available.',
    inStudio: 'A watchdog is the Studio’s monitor: a component that watches others.', studio: watchdog() },
  { id: 'active-redundancy', name: 'Active redundancy', quality: availability, category: recover,
    approach: 'Keep several replicas processing at once so another one serves when one fails.',
    promotes: 'Availability, because a failure needs no switchover.',
    inhibits: 'Cost, because every replica uses resources all the time.',
    inStudio: 'A recorded tactic adds replicas on distinct hosts that serve together.', studio: rewrite('replicate-and-distribute') },
  { id: 'passive-redundancy', name: 'Passive redundancy', quality: availability, category: recover,
    approach: 'Let a primary serve while backups are kept up to date and take over on failure.',
    promotes: 'Availability at lower cost than active redundancy.',
    inhibits: 'Recovery time, because a backup must take over first.',
    inStudio: 'A recorded tactic adds a replica that stands by as a warm spare and takes over when a watchdog suspects the replica it stands in for.',
    studio: rewrite('replicate-and-distribute') },
  { id: 'spare', name: 'Spare', quality: availability, category: recover,
    approach: 'Keep a spare machine that is configured and started when another one fails.',
    promotes: 'Availability at low standing cost.',
    inhibits: 'Recovery time, because the spare must start and load its state.',
    inStudio: 'Not expressible.', studio: none('A host cannot stay off until it is needed; a warm spare with a long startup time comes closest.') },
  { id: 'retry', name: 'Retry', quality: availability, category: recover,
    approach: 'Repeat an operation that failed, assuming the fault was transient.',
    promotes: 'Availability under transient faults.',
    inhibits: 'Latency and load, because repeated attempts take time and capacity.',
    inStudio: 'Not expressible.', studio: none('A request lost to a fault is not sent again.') },
  { id: 'degradation', name: 'Degradation', quality: availability, category: recover,
    approach: 'Keep the most important functions running and drop the others when resources fail.',
    promotes: 'Availability of the essential functions.',
    inhibits: 'The functions that are dropped.',
    inStudio: 'Not expressible.', studio: none('Components cannot switch to a reduced service when a host fails.') },
  { id: 'removal-from-service', name: 'Removal from service', quality: availability, category: prevent,
    approach: 'Take a component out of service on purpose, for example to restart it before faults build up.',
    promotes: 'Availability over time, because latent faults are cleared.',
    inhibits: 'Capacity while the component is out of service.',
    inStudio: 'Not expressible.', studio: none('An outage at a set time takes a host out of service, but the Studio has no latent faults for it to clear.') },
];

const tacticLabels = {
  'replicate-and-distribute': 'Replicate and distribute…',
  'increase-waiting-capacity': 'Increase waiting capacity…',
  'decouple-blocking': 'Decouple (introduce concurrency)…',
};
const owner = address => address.split('.')[0];
const offer = tactic => ({ tactic, label: tacticLabels[tactic] });
const maximumCapacity = 10000;

const selectionElements = { instance: 'component', host: 'host', workload: 'workload', 'connector-instance': 'connector' };

/**
 * The catalog category (`{ quality, category }`) that fits where the student came from: the recorded tactic they
 * chose (from an element's Tactics or a finding's remedy), else the selected element (`{ view, item }`) and the
 * first tactic it offers or the first property tactic of its kind. Null from nowhere.
 */
export function tacticCategoryFor({ tactic, selection, model } = {}) {
  const offered = tactic ?? (selection && model ? tacticsFor(selection.item, selection.view, model)[0]?.tactic : undefined);
  const element = selectionElements[selection?.item?.kind];
  const entry = (offered && tacticCatalog.find(candidate => candidate.studio.tactic === offered))
    ?? (element && tacticCatalog.find(candidate => candidate.studio.element === element));
  return entry ? { quality: entry.quality, category: entry.category } : null;
}

/**
 * The offer to watch a component with a watchdog (spec section 6): `{ label }` for a component occurrence in the
 * Architecture or the Availability diagram of any scope, otherwise null. It opens the field Watch with a watchdog of the
 * component's Properties in the Availability view.
 */
export function watchOfferFor(item, view) {
  return view.kind === 'topology' && item?.kind === 'instance' ? { label: 'Watch with a watchdog…' } : null;
}

/** The recorded tactics that apply to a component or a blocking call of the top-level Architecture diagram. */
export function tacticsFor(item, view, model) {
  if (view.kind !== 'topology' || view.assembly !== undefined || !item) return [];
  if (item.kind === 'connection') return item.record.mode === 'call' ? [offer('decouple-blocking')] : [];
  if (item.kind !== 'instance') return [];
  const { id, queue } = item.record;
  const fed = model.connections.some(link => owner(link.to) === id);
  return [...(fed ? [offer('replicate-and-distribute')] : []), ...(queue < maximumCapacity ? [offer('increase-waiting-capacity')] : [])];
}

function nextApplicationId(applications) {
  let number = 1;
  while (applications.some(item => item.id === `tactic-${number}`)) number += 1;
  return `tactic-${number}`;
}

/** The executable id and origin of the member a reference names. */
function member(sources, reference) {
  const [id, origin] = Object.entries(sources).find(([, source]) => source.reference === reference) ?? [];
  return id === undefined ? null : { id, origin };
}

function unusedReplicaName(inspection, origin) {
  const scope = origin.scope.join('/');
  const taken = new Set(Object.values(inspection.assemblySourceMap.instances)
    .filter(source => source.scope.join('/') === scope).map(source => source.localId));
  const base = `${origin.localId.slice(0, 31)}-replica`;
  let name = base;
  for (let suffix = 2; taken.has(name); suffix += 1) name = `${base}-${suffix}`;
  return name;
}

function replicateRequest(inspection, template, actor) {
  const { model, assemblySourceMap: sources } = inspection;
  const incoming = model.connections.filter(link => owner(link.to) === template.id);
  const ingress = incoming.find(link => link.mode === 'dispatch') ?? incoming[0];
  // Replicas go on a host the pool does not use yet; a pool that already shares a host cannot be kept distinct.
  const pool = ingress?.mode === 'dispatch'
    ? model.connections.filter(link => link.mode === 'dispatch' && link.from === ingress.from).map(link => owner(link.to)) : [template.id];
  const poolHosts = pool.map(id => model.instances.find(instance => instance.id === id).host);
  const free = model.hosts.find(host => !poolHosts.includes(host.id));
  return {
    id: 'replicate-and-distribute', instanceId: template.origin.reference,
    ingressConnectionId: ingress && sources.connections[ingress.id].reference,
    replicas: [{ id: unusedReplicaName(inspection, template.origin), host: (free ?? model.hosts.find(host => host.id === actor.host)).id }],
    requireDistinctHosts: Boolean(free) && new Set(poolHosts).size === poolHosts.length,
  };
}

function decoupleRequest(inspection, reference) {
  const { model, assemblySourceMap: sources } = inspection;
  const link = model.connections.find(connection => sources.connections[connection.id]?.reference === reference);
  const receiver = model.instances.find(instance => instance.id === owner(link.to));
  const workload = model.workloads[0];
  const output = model.types.find(type => type.id === receiver.type).outputs
    .map(port => `${receiver.id}.${port.id}`).find(address => address !== workload?.completion);
  const local = address => address && `${sources.instances[owner(address)].reference}.${address.split('.')[1]}`;
  return {
    id: 'decouple-blocking', connectionId: reference, delayMs: link.delayMs, capacity: receiver.queue,
    workloadId: workload?.id, branchCompletion: local(output), branchDeadlineMs: workload?.deadlineMs ?? 1000,
  };
}

/**
 * `{ id, request }`: the next free application id and a request for `planTactic` with the item filled in as
 * its target. Defaults start from the effective design, so a second tactic builds on the first.
 */
export function tacticRequestFor(tactic, item, inspection) {
  const id = nextApplicationId(inspection.applications);
  if (tactic === 'decouple-blocking') return { id, request: decoupleRequest(inspection, item.record.id) };
  const template = member(inspection.assemblySourceMap.instances, item.record.id);
  const actor = inspection.model.instances.find(instance => instance.id === template.id);
  if (tactic === 'replicate-and-distribute') return { id, request: replicateRequest(inspection, template, actor) };
  const capacity = Math.min(maximumCapacity, Math.max(actor.queue * 2, actor.queue + 1));
  return { id, request: { id: 'increase-waiting-capacity', instanceId: template.origin.reference, capacity } };
}

/** The top-level diagram element that holds an executable member, following replicas back to their template. */
function rootElement(sources, collection, id) {
  let origin = sources[collection][id];
  while (origin?.generated) origin = sources[collection][origin.generated.sourceId];
  if (!origin) return null;
  if (origin.scope.length) return `assembly:${origin.scope[0]}`;
  return `${collection === 'instances' ? 'instance' : 'connection'}:${origin.localId}`;
}

function touchedElements(inspection, application) {
  const sources = inspection.assemblySourceMap;
  // Only components and connections are diagram elements; a type's routing or a monitoring connector's attachments
  // (when a watched component is replicated) are not.
  return new Set(application.edits.filter(edit => edit.collection === 'instances' || edit.collection === 'connections')
    .map(edit => rootElement(sources, edit.collection, edit.copiedFrom?.sourceId ?? edit.id)).filter(Boolean));
}

/**
 * Rows naming each applied tactic on the top-level elements it changed (a node or connection id), in the
 * row shape of the diagram overlays. Each row opens its application for editing.
 */
export function appliedTacticRows(inspection) {
  const rows = new Map();
  for (const application of inspection.applications) {
    const { id } = application;
    const row = { kind: 'tactic', applicationId: id, text: `tactic ${id}`, target: { tactic: id }, action: `Edit tactic ${id}` };
    for (const element of touchedElements(inspection, application)) rows.set(element, [...rows.get(element) ?? [], row]);
  }
  return rows;
}

const modeLabels = { queue: 'Queued', call: 'Blocking call', dispatch: 'Dispatch to one target' };
const valueText = (field, value) => (field === 'mode' ? modeLabels[value] ?? value : String(value));

/**
 * `{ field, text }` for each authored field of a top-level component or connection whose effective value an
 * applied tactic replaced; the last tactic to change a field wins, as it does when the design is elaborated.
 */
export function effectiveValues(item, view, inspection) {
  if (view.kind !== 'topology' || view.assembly !== undefined || !['instance', 'connection'].includes(item?.kind)) return [];
  const collection = item.kind === 'instance' ? 'instances' : 'connections';
  const executable = member(inspection.assemblySourceMap[collection], item.record.id)?.id;
  const values = new Map();
  for (const application of inspection.applications) {
    for (const edit of application.edits) {
      if (edit.collection === collection && edit.id === executable && edit.field && edit.kind === 'replace') {
        values.set(edit.field, `Effective with ${application.id}: ${valueText(edit.field, edit.after)}`);
      }
    }
  }
  return [...values].map(([field, text]) => ({ field, text }));
}

const deploymentView = { kind: 'deployment' };
const node = (view, id) => ({ view, kind: 'node', id });

function selectedInstance(selection) {
  return ['instance'].includes(selection?.item?.kind) && selection.view.assembly === undefined ? selection.item.record : null;
}

function hostLocation(selection, model) {
  const selected = selection?.item?.kind === 'host' ? selection.item.record.id : selectedInstance(selection)?.host;
  const host = model.hosts.find(candidate => candidate.id === selected) ?? model.hosts[0];
  return host ? node(deploymentView, `host:${host.id}`) : null;
}

function componentLocation(selection, model) {
  const instance = selectedInstance(selection) ?? model.instances[0];
  return instance ? node({ kind: 'topology' }, `instance:${instance.id}`) : null;
}

function workloadLocation(selection, model) {
  const selected = selection?.item?.kind === 'workload' ? selection.item.record.id : null;
  const workload = model.workloads.find(candidate => candidate.id === selected) ?? model.workloads[0];
  return workload ? node({ kind: 'workload' }, `workload:${workload.id}`) : null;
}

function connectorLocation(selection, model, field) {
  const offers = instance => {
    const type = model.connectorTypes?.find(candidate => candidate.id === instance.type);
    return type && Object.hasOwn(namedConnectorProtocols[type.kind]?.defaults ?? {}, field);
  };
  const candidates = (model.connectorInstances ?? []).filter(offers);
  const selected = selection?.item?.kind === 'connector-instance' ? selection.item.record.id : null;
  const connector = candidates.find(candidate => candidate.id === selected) ?? candidates[0];
  return connector ? node({ kind: 'topology' }, connectorInstanceNode(connector.id)) : null;
}

function behaviorLocation(selection, model) {
  const selectedType = selectedInstance(selection)?.type;
  const routed = model.types.filter(type => type.routes?.length);
  const type = routed.find(candidate => candidate.id === selectedType) ?? routed[0];
  return type ? node({ kind: 'behavior', typeId: type.id }, `route:${type.routes[0].output}`) : null;
}

const locations = { host: hostLocation, component: componentLocation, workload: workloadLocation, connector: connectorLocation, behavior: behaviorLocation };

const missing = {
  host: 'This design has no host yet. Add one in Deployment first.',
  component: 'This design has no component yet. Add one in Architecture first.',
  workload: 'This design has no workload yet. Add one in Workloads first.',
  connector: 'This design has no named connector that offers this setting. Add a connector type and a connector in Architecture first.',
  behavior: 'No component type routes a dispatch output yet. Add a routing attachment to a component’s behavior first.',
};

/**
 * Where a property tactic is changed: `{ target, field }`, a diagram location and the property to focus there,
 * for the selected element of the right kind (`selection` is `{ view, item }` or null) or else the first one;
 * `{ reason }` when the design has no such element.
 */
export function propertyLocation(studio, selection, model) {
  const target = locations[studio.element](selection, model, studio.field);
  return target ? { target, field: studio.field } : { reason: missing[studio.element] };
}
