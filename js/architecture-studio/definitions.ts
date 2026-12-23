import { styleProfiles, tacticDefinitions } from './design-rules.ts';
import { EventPriority } from './event-queue.ts';
import { routingLibrary } from './router.ts';
import type { ElaboratedArchitecture, RouterDefinition } from './router.ts';
import { connectorProtocols } from './simulator.ts';
import type { ArchitectureModel, TraceEntry } from './contracts.ts';
import type { AssemblyDefinition, AssemblyExpansion } from './assembly.ts';
import type { AppliedTactic } from './tactic-applications.ts';
import { connectorLabel, namedConnectorProtocols } from './named-connectors.ts';
import type { ConnectorInstance, ConnectorType, NamedConnectorKind, ResolvedConnector } from './named-connectors.ts';
import { connectorElements, presetElements } from './connector-elements.ts';
import type { ConnectorElement } from './connector-elements.ts';
import { PhysicalNetwork, usesSites } from './network.ts';
import { connectionControl, namedTransportLegs, physicalPorts, physicalRoute } from './network-bindings.ts';

export interface DefinitionNode {
  id: string;
  kind: 'assembly' | 'assembly-definition' | 'port' | 'component' | 'instance' | 'host' | 'host-role'
    | 'connection' | 'protocol' | 'routing' | 'style' | 'tactic' | 'tactic-application'
    | 'constraint' | 'rewrite' | 'consequence' | 'axiom' | 'workload'
    | 'connector-type' | 'connector-instance' | 'attachment' | 'connector-operation' | 'network-link' | 'observation';
  title: string;
  data: unknown;
  children: string[];
}

const priorityOrder = [EventPriority.HostState, EventPriority.ServiceFinish, EventPriority.Terminal, EventPriority.Delivery, EventPriority.LaneChoice, EventPriority.Timeout]
  .map(priority => EventPriority[priority]);

const kernelAxioms = {
  calendar: { title: 'Event calendar', definition: 'Run the earliest scheduled event. Break ties by priority and insertion order.', priorityOrder },
  admission: { title: 'Finite queue admission', definition: 'An up host admits a request that can start immediately or has a free waiting place. A matched reply resumes its caller without a waiting place, ahead of queued arrivals. The earliest eligible queued job gets the next free lane; a host that schedules by priority or deadline chooses after the tick\'s deliveries, among every job admitted by then.' },
  execution: { title: 'Service on a processor lane', definition: 'An admitted handler holds its logical instance. Its selected service duration occupies one host lane. Release the lane before processing emissions.' },
  state: { title: 'Local state transition', definition: 'Prefer a rule guarded by state, then the most specific event type, then request class, then the default. Commit the next state at service completion.' },
  'event-order': { title: 'Event type order', definition: 'A type t is a u when t is u or a parent of t is a u; a rule guarded by a type handles every message that is one. An arrival takes its type from the workload’s mix, or else the target’s type. An emission sends the type its outcome names, else the handled type when the output’s type includes it, else the output’s type; a timer delivery keeps the handled type when its input’s type includes it, else takes the input’s type. A join continues as the join of its branches’ types, the one most specific type they all are, else as its delivering role’s type. Every other move keeps the type.' },
  timer: { title: 'Local timer', definition: 'Schedule admission to a local input with the same request identity. The host epoch invalidates timers left behind by a failure.' },
  draw: { title: 'Seeded draw', definition: 'Take the next draw on the named replication stream. For authored alternatives, use the draw to select one positive-weight interval.' },
  offer: { title: 'Typed offer and terminal status', definition: 'Carry the request and a new invocation linked to its parent. Record admission and return completion, rejection, abortion, or failure.' },
  'fifo-buffer': { title: 'Finite FIFO transfer buffer', definition: 'Hold at most the capacity, counting items in transfer. Transfers overlap; items leave and blocked offers enter in their arrival order.' },
  'call-identity': { title: 'Correlated invocation context', definition: 'Give an offer a fresh invocation ID. A descendant inherits the current call context unless it starts a new call; the matching return restores the caller’s context.' },
  'topic-match': { title: 'Exact topic match', definition: 'A subscriber match equals the offered workload request class. An omitted selector accepts every class.' },
  'request-set': { title: 'Request-keyed set insertion', definition: 'Track a set of branch endpoints and their first invocation IDs for each original request, local connector occurrence and receiver uptime epoch. Repeated insertion of the same endpoint leaves the set unchanged.' },
  'set-complete': { title: 'All required members present', definition: 'The first insertion that completes the required set of distinct branches enables one continuation. Partial sets wait.' },
  'network-route': { title: 'Fixed physical route', definition: 'Each inter-device transfer needs a directed path. For each payload size choose the path of least unloaded serialization and propagation delay. A down forwarding device holds its link FIFO until repair. Colocated ports need no physical link. Without explicit links, a transfer first takes the sending device’s outgoing lane with its site’s delay and bandwidth, then each site link on the chain of least delay.' },
  'network-serialization': { title: 'Directional FIFO serialization', definition: 'A physical direction serializes one payload at a time; the lane is free after bytes are sent. Propagation follows serialization. A later hop starts only after receipt of the whole payload.' },
  fault: { title: 'Physical host failure and repair', definition: 'An alternating host up/down process controls all its placed instances. Failure aborts jobs. Repair reinitializes the local state.' },
  energy: { title: 'Power integral', definition: 'Integrate each host once using down power or base power plus incremental occupied-lane power.' },
  workload: { title: 'Open workload boundary', definition: 'Inject once, periodically or after exponential interarrival gaps. Associate descendants with the injected request and its observation criteria.' },
  'milestone-observation': { title: 'Correlated output observation', definition: 'Count only applicable offered requests. Time the first actual emission at the named output. Later matching emissions increment duplicates. An offered request enters the deadline denominator only when its deadline is within the experiment horizon.' },
  telemetry: { title: 'Routing observations', definition: 'A blind controller uses membership. An ideal live probe reads the current host and queue. Sampled reports and terminal receipts traverse the return network as zero-payload control frames, with their configured additional delay.' },
  'graph-members': { title: 'Resolve an authored graph member', definition: 'Resolve one member identifier within its containing assembly. A child assembly is one member at that boundary and exposes its declared ports.' },
  'host-placement': { title: 'Resolve physical placement', definition: 'Resolve each executable leaf’s host through its enclosing occurrence bindings. Two leaves with the same resulting host ID use one physical device.' },
  'graph-binding': { title: 'Read a directed binding', definition: 'Resolve the source output and destination input of one connection. Read its connector mode from that binding.' },
  'graph-path': { title: 'Directed path', definition: 'Reach a vertex by following zero or more outgoing edges in the specified subgraph.' },
  'graph-copy': { title: 'Copy a model record', definition: 'Copy its fields into a new record with an unused identifier and the supplied replacement fields.' },
  'graph-update': { title: 'Set a model field', definition: 'Replace the named field of a record on the edited snapshot with the specified value.' },
  'compare-evidence': { title: 'Compare observations', definition: 'Compare eligible measurements of the chosen statistic between runs. Missing measurements are unavailable.' },
};

const routerAxioms = {
  filter: { title: 'Filter candidates', definition: 'Retain candidates that satisfy the named predicate in the supplied snapshot.' },
  rotate: { title: 'Rotate candidates', definition: 'Start just after the stored last selection in the bound role order.' },
  minimize: { title: 'Retain minimum-score candidates', definition: 'Retain every candidate at the least score in its current order. Missing observations score as infinity.' },
  first: { title: 'Choose the first candidate', definition: 'Select the first retained candidate. An empty set makes no offer.' },
  random: { title: 'Draw a candidate', definition: 'Select from the retained candidates using equal weights or the supplied positive weights and a named seeded draw.' },
  advance: { title: 'Record cursor position', definition: 'Set the named cursor to the selected role.' },
  reserve: { title: 'Record an outstanding invocation', definition: 'Record an offer under its fresh invocation ID and add one to that role’s outstanding count.' },
  release: { title: 'Settle an outstanding invocation', definition: 'Remove the matching invocation once when a terminal receipt arrives.' },
};

function routingChildren(definition: RouterDefinition): string[] {
  const operations = [...definition.steps, ...definition.onChoose ?? [], ...definition.onSettle ?? []];
  return [...new Set(operations.map(({ op }) => `axiom:routing:${op}`)), 'axiom:telemetry', 'axiom:offer'];
}

type StyleConstraint = (typeof styleProfiles)[keyof typeof styleProfiles]['rules'][number];
type TacticLibraryEntry = (typeof tacticDefinitions)[keyof typeof tacticDefinitions];
type ArchitectureRule = StyleConstraint | TacticLibraryEntry['applicability'][number] | TacticLibraryEntry['operations'][number];

const rulePrimitives: Readonly<Record<ArchitectureRule['kind'], readonly string[]>> = {
  'allow-routes': ['axiom:graph-members', 'axiom:graph-binding'],
  'require-binding': ['axiom:graph-members', 'axiom:graph-binding'],
  'require-path': ['axiom:graph-members', 'axiom:graph-path'],
  'host-placement': ['axiom:graph-members', 'axiom:host-placement'],
  'handler-pair': ['axiom:graph-members', 'axiom:state', 'axiom:execution'],
  'distinct-types': ['axiom:graph-members'],
  'acyclic': ['axiom:graph-path'],
  'instance-exists': ['axiom:graph-members'],
  'point-bindings-only': ['axiom:graph-members', 'axiom:graph-binding'],
  'compatible-replica-ingress': ['axiom:graph-members', 'axiom:graph-binding', 'protocol:dispatch'],
  'valid-replica-placement': ['axiom:graph-members', 'axiom:fault'],
  'no-self-binding': ['axiom:graph-binding'],
  'watched-template': ['axiom:graph-members', 'axiom:graph-binding'],
  'valid-capacity': ['axiom:graph-members', 'axiom:admission'],
  'blocking-branch': ['axiom:graph-binding', 'protocol:call'],
  'observation-exists': ['axiom:graph-members', 'axiom:workload'],
  'copy-instances': ['axiom:graph-copy', 'axiom:draw'],
  'copy-outgoing-bindings': ['axiom:graph-copy', 'axiom:graph-binding'],
  'copy-monitoring-attachments': ['axiom:graph-copy', 'axiom:graph-binding'],
  'set-dispatch-mode': ['axiom:graph-update', 'protocol:dispatch'],
  'copy-dispatch-bindings': ['axiom:graph-copy', 'axiom:graph-binding', 'protocol:dispatch'],
  'set-waiting-capacity': ['axiom:graph-update', 'axiom:admission'],
  'replace-connection-mode': ['axiom:graph-update', 'axiom:graph-binding'],
};

type InspectionModel = ElaboratedArchitecture & {
  occurrences: AssemblyExpansion['occurrences'];
  assemblySourceMap: AssemblyExpansion['sourceMap'];
  applications: AppliedTactic[];
  namedConnectors: ResolvedConnector[];
};

type AddDefinition = (id: string, kind: DefinitionNode['kind'], title: string, data: unknown, children: string[], root?: boolean) => void;

type ElementStep = { title: string; description: string; primitives: string[] };

/** How each connector element runs on the kernel primitives. Keyed by `elementStepId`. */
const elementSteps: Record<string, ElementStep> = {
  join: { title: 'join', description: 'Each branch crosses the connector to the receiver, where its sender and invocation ID join the set for the original request. When every attached branch has arrived, release one continuation; a set still incomplete at the timeout is dropped, naming its missing branches. The set is volatile across receiver failures.', primitives: ['request-set', 'set-complete', 'workload', 'fault', 'calendar', 'offer'] },
  'buffer-shared': { title: 'shared buffer', description: 'Accept an offer while fewer than capacity items are held, counting items in transfer, and release its sender. When full, block the sender until an item leaves, drop the new item, or drop the oldest item not yet under way.', primitives: ['fifo-buffer', 'offer'] },
  'buffer-receiver': { title: 'receiver buffer', description: 'Hold the items bound to one receiving attachment, first in, first out, with its own capacity and its own policy when full.', primitives: ['fifo-buffer', 'offer'] },
  'distribute-all': { title: 'distribute to all', description: 'Select every bound receiving attachment; each gets its own copy.', primitives: ['graph-binding'] },
  'distribute-matching': { title: 'distribute to matching', description: 'Select every receiving attachment whose static subscription accepts the event topic.', primitives: ['graph-binding', 'topic-match'] },
  'distribute-one-ready': { title: 'distribute to one ready', description: 'Visit receiving attachments in order from the last selection and choose the first that can take the item now. With one possible receiver the item is bound to it on acceptance.', primitives: ['graph-binding', 'admission'] },
  transfer: { title: 'transfer', description: 'Deliver after the declared latency and any network time; transfers of different items overlap. Each delivery uses a fresh causal invocation of the receiving input.', primitives: ['calendar', 'offer'] },
  'deliver-reject': { title: 'deliver or reject', description: 'Offer the item to the receiver; a receiver that cannot admit it drops it, counted by this connector.', primitives: ['admission', 'offer'] },
  'deliver-wait': { title: 'deliver when ready', description: 'Keep the item at the head until the receiver’s capacity changes, then offer it again.', primitives: ['admission', 'fifo-buffer'] },
  'deliver-poll': { title: 'deliver by polling', description: 'Keep the item at the head and check the receiver again after each retry interval until admitted.', primitives: ['calendar', 'admission', 'fifo-buffer'] },
  reply: { title: 'reply', description: 'Bind the caller’s return port to the request and make a timed offer to the callee. Accept the first causally matching event on the callee’s reply port and send it only to that caller, as a continuation that needs no waiting place. A waiting caller holds its instance and stops with status failed on a callee failure or timeout; a continuing caller gets no continuation.', primitives: ['call-identity', 'offer', 'calendar', 'admission'] },
};

function elementStepId(element: ConnectorElement): string {
  switch (element.element) {
    case 'buffer': return `buffer-${element.scope}`;
    case 'distribute': return `distribute-${element.to}`;
    case 'deliver': return `deliver-${element.whenBusy}`;
    default: return element.element;
  }
}

const elementLinks = (elements: readonly ConnectorElement[]) => elements.map(element => `connector-element:${elementStepId(element)}`);

function addNamedType(type: ConnectorType, add: AddDefinition): void {
  const root = `connector-type:${type.id}`;
  const roles = type.roles.map(role => {
    const id = `${root}:role:${role.id}`;
    add(id, 'port', `${role.id} · ${role.direction} · ${role.event}`, role, ['axiom:graph-binding', 'axiom:offer']);
    return id;
  });
  const behavior = type.elements ? elementLinks(connectorElements(type)) : [`named-protocol:${type.kind}`];
  const label = connectorLabel({ kind: type.kind, elements: connectorElements(type) });
  add(root, 'connector-type', `${type.id} · ${label}`, type, [...roles, ...behavior], true);
}

function addNamedInstance(
  root: string, connector: ConnectorInstance | ResolvedConnector, add: AddDefinition,
  memberLink: (endpoint: string) => string, context: string[], atRoot = false,
): void {
  const type = `connector-type:${connector.type}`;
  const attachments = connector.attachments.map((attachment, index) => {
    const id = `${root}:attachment:${index}`;
    add(id, 'attachment', `${attachment.role} · ${attachment.endpoint}`, attachment,
      [memberLink(attachment.endpoint), `${type}:role:${attachment.role}`, 'axiom:graph-binding']);
    return id;
  });
  add(root, 'connector-instance', `${connector.id} · ${connector.type}`, connector, [type, ...attachments, ...context], atRoot);
}

const observationId = (workload: string, observation: string) => `workload:${workload}:observation:${observation}`;

function addAssemblyDefinition(template: AssemblyDefinition, add: AddDefinition): void {
  const root = `assembly-definition:${template.id}`;
  const members = new Map<string, string>();
  const children: string[] = [];
  const addChild = (name: string, kind: DefinitionNode['kind'], title: string, data: unknown, links: string[]) => {
    const id = `${root}:${kind}:${name}`;
    add(id, kind, title, data, links);
    children.push(id);
    return id;
  };
  for (const role of template.hostRoles) addChild(role, 'host-role', `${role} · host role`, { role }, ['axiom:graph-members']);
  for (const member of template.instances) {
    const id = addChild(member.id, 'instance', member.id, member, [`component:${member.type}`, `${root}:host-role:${member.host}`]);
    members.set(member.id, id);
  }
  for (const member of template.assemblies ?? []) {
    const id = addChild(member.id, 'assembly', member.id, member,
      [`assembly-definition:${member.definition}`, ...Object.values(member.hosts).map(role => `${root}:host-role:${role}`)]);
    members.set(member.id, id);
  }
  const memberOf = (endpoint: string) => members.get(endpoint.split('.')[0])!;
  for (const port of [...template.inputs, ...template.outputs]) {
    addChild(port.id, 'port', `${port.id} · ${port.event}`, port, [memberOf('to' in port ? port.to : port.from), 'axiom:offer']);
  }
  for (const wire of template.connections) {
    addChild(wire.id, 'connection', wire.id, wire, [memberOf(wire.from), memberOf(wire.to), `protocol:${wire.mode}`]);
  }
  for (const connector of template.connectorInstances ?? []) {
    const id = `${root}:connector-instance:${connector.id}`;
    addNamedInstance(id, connector, add, memberOf, []);
    children.push(id);
  }
  add(root, 'assembly-definition', `Library definition · ${template.label ?? template.id}`, template, children, true);
}

/** Name the next inspectable layer from real model records or the exact data the interpreter consumes. */
export function buildDefinitionGraph(elaborated: InspectionModel, authored: ArchitectureModel): { roots: string[]; nodes: DefinitionNode[] } {
  const { model, controllers } = elaborated;
  const network = PhysicalNetwork.forModel(model);
  const networkPorts = physicalPorts(model);
  function transit(from: string, to: string, control = false): string[] {
    return physicalRoute(network, networkPorts, from, to, control)?.map(hop => `network-link:${hop.id}`) ?? [];
  }
  const index = new Map<string, DefinitionNode>();
  const roots: string[] = [];
  const add: AddDefinition = (id, kind, title, data, children, root = false) => {
    index.set(id, { id, kind, title, data, children: [...new Set(children)] });
    if (root) roots.push(id);
  };
  const applied = new Map<string, string[]>();
  const editKinds = { instances: 'instance', connections: 'connection', types: 'component', connectorInstances: 'connector-instance' };
  for (const application of elaborated.applications) {
    const key = `tactic-application:${application.id}`;
    const affected = application.edits.map(edit => `${editKinds[edit.collection]}:${edit.id}`);
    add(key, 'tactic-application', `Applied ${tacticDefinitions[application.request.id].label.toLowerCase()} · ${application.id}`,
      application, [`tactic:${application.request.id}`, ...affected], true);
    for (const id of new Set(affected)) applied.set(id, [...applied.get(id) ?? [], key]);
  }
  const ruleNodes = (owner: string, kind: 'constraint' | 'rewrite', rules: readonly (ArchitectureRule & { id?: string })[]) =>
    rules.map((rule, position) => {
      const id = `${owner}:${kind}:${rule.id ?? position}`;
      const primitives = [...rulePrimitives[rule.kind]];
      if (rule.kind === 'replace-connection-mode' && 'mode' in rule) primitives.push(`protocol:${rule.mode}`);
      add(id, kind, (rule.id ?? rule.kind).replaceAll('-', ' '), rule, primitives);
      return id;
    });
  for (const [id, entry] of Object.entries(kernelAxioms)) add(`axiom:${id}`, 'axiom', entry.title, entry, []);
  for (const [id, entry] of Object.entries(routerAxioms)) {
    add(`axiom:routing:${id}`, 'axiom', entry.title, entry, id === 'random' ? ['axiom:draw'] : []);
  }
  for (const [mode, protocol] of Object.entries(connectorProtocols)) {
    add(`protocol:${mode}`, 'protocol', `${mode} connector protocol`, protocol, ['axiom:offer', 'axiom:admission', 'axiom:calendar'], true);
  }
  for (const [id, step] of Object.entries(elementSteps)) {
    add(`connector-element:${id}`, 'connector-operation', step.title, step, step.primitives.map(primitive => `axiom:${primitive}`));
  }
  for (const [kind, protocol] of Object.entries(namedConnectorProtocols)) {
    add(`named-protocol:${kind}`, 'protocol', `${protocol.label} protocol`, protocol,
      elementLinks(presetElements(kind as NamedConnectorKind)), true);
  }
  for (const type of authored.connectorTypes ?? []) addNamedType(type, add);
  for (const [name, definition] of Object.entries(routingLibrary)) {
    add(`library:${name}`, 'routing', name.replaceAll('-', ' '), definition, routingChildren(definition), true);
  }
  for (const route of controllers) add(route.id, 'routing', `Routing at ${route.output}`, route, routingChildren(route.definition));
  for (const type of model.types) {
    const key = `component:${type.id}`;
    add(key, 'component', `${type.id} behavior`, type,
      ['axiom:state', 'axiom:event-order', 'axiom:execution', 'axiom:timer', 'axiom:draw', ...applied.get(key) ?? [],
        ...controllers.filter(route => route.type === type.id).map(route => route.id)], true);
  }
  const { occurrences, assemblySourceMap } = elaborated;
  for (const instance of model.instances) {
    const key = `instance:${instance.id}`;
    const source = assemblySourceMap.instances[instance.id];
    const containingAssembly = source?.scope.length ? [`assembly:${source.scope.join('/')}`] : [];
    const original = source?.generated ? [`instance:${source.generated.sourceId}`] : [];
    add(key, 'instance', instance.id, { ...instance, ...(source && { source }) },
      [`component:${instance.type}`, `host:${instance.host}`, ...containingAssembly, ...original, ...applied.get(key) ?? [],
        ...controllers.filter(route => route.instance === instance.id).map(route => route.id)], !containingAssembly.length);
  }
  for (const host of model.hosts) add(`host:${host.id}`, 'host', `${host.id} host`, host, ['axiom:fault', 'axiom:energy', 'axiom:admission']);
  for (const link of model.networkLinks ?? []) {
    add(`network-link:${link.id}`, 'network-link', `${link.id} · physical link`, link,
      [`host:${link.from}`, `host:${link.to}`, 'axiom:network-route', 'axiom:network-serialization'], true);
  }
  if (usesSites(model)) for (const lane of network.directions) {
    const device = lane.device ? [`host:${lane.device}`] : [];
    add(`network-link:${lane.id}`, 'network-link', `${lane.id} · ${lane.device ? 'outgoing lane' : 'site link direction'}`, lane,
      [...device, 'axiom:network-route', 'axiom:network-serialization'], true);
  }
  for (const connection of model.connections) {
    const key = `connection:${connection.id}`;
    const route = `route:${connection.from}`;
    const source = assemblySourceMap.connections[connection.id];
    const containingAssembly = source?.scope.length ? [`assembly:${source.scope.join('/')}`] : [];
    const original = source?.generated ? [`connection:${source.generated.sourceId}`] : [];
    const returning = connectionControl(connection, controllers.find(item => item.output === connection.from));
    add(key, 'connection', connection.id, { ...connection, ...(source && { source }) },
      [`protocol:${connection.mode}`, `instance:${connection.from.split('.')[0]}`, `instance:${connection.to.split('.')[0]}`, ...transit(connection.from, connection.to),
        ...(returning ? transit(connection.to, connection.from, true) : []),
        ...containingAssembly, ...original, ...applied.get(key) ?? [], ...index.has(route) ? [route] : []], !containingAssembly.length);
  }
  const authoredWorkloads = new Map(authored.workloads.map(workload => [workload.id, workload]));
  for (const workload of model.workloads) {
    const source = authoredWorkloads.get(workload.id);
    const observations = (workload.observations ?? []).map(observation => {
      const id = observationId(workload.id, observation.id);
      const output = source?.observations?.find(item => item.id === observation.id)?.output ?? observation.output;
      const resolution = output !== observation.output ? { resolvedOutput: observation.output } : {};
      add(id, 'observation', `${observation.id} · ${output}`, { ...observation, output, ...resolution, deadlineMs: observation.deadlineMs ?? workload.deadlineMs },
        ['axiom:workload', 'axiom:milestone-observation', `instance:${observation.output.split('.')[0]}`]);
      return id;
    });
    add(`workload:${workload.id}`, 'workload', `${workload.id} workload`, workload,
      ['axiom:workload', `instance:${workload.target.split('.')[0]}`, `instance:${workload.completion.split('.')[0]}`, ...observations], true);
  }
  for (const [id, definition] of Object.entries(styleProfiles)) {
    const key = `style:${id}`;
    add(key, 'style', definition.label, definition, ruleNodes(key, 'constraint', definition.rules), true);
  }
  for (const [id, definition] of Object.entries(tacticDefinitions)) {
    const key = `tactic:${id}`;
    const effects = definition.consequences.map((consequence, position) => {
      const effect = `${key}:consequence:${position}`;
      add(effect, 'consequence', consequence.metric.replaceAll('-', ' '), consequence, ['axiom:compare-evidence']);
      return effect;
    });
    add(key, 'tactic', definition.label, definition, [
      ...ruleNodes(key, 'constraint', definition.applicability), ...ruleNodes(key, 'rewrite', definition.operations), ...effects,
    ], true);
  }
  const templates = new Map(authored.assemblyLibrary?.map(template => [template.id, template]) ?? []);
  for (const template of templates.values()) addAssemblyDefinition(template, add);
  const byScope = new Map(occurrences.map(occurrence => [occurrence.id, occurrence]));
  const namedByScope = new Map<string, string[]>();
  for (const connector of elaborated.namedConnectors) {
    const scope = connector.scope.join('/');
    const occurrence = byScope.get(scope);
    const id = `connector-instance:${connector.reference}`;
    const context = occurrence ? [`assembly-definition:${occurrence.definition}:connector-instance:${connector.id}`] : [];
    const links = namedTransportLegs(connector).flatMap(({ from, to, control }) => transit(from.endpoint, to.endpoint, Boolean(control)));
    addNamedInstance(id, connector, add, endpoint => `instance:${endpoint.split('.')[0]}`, [...context, ...links], !scope);
    namedByScope.set(scope, [...namedByScope.get(scope) ?? [], id]);
  }
  for (const occurrence of occurrences) {
    const id = `assembly:${occurrence.id}`;
    const ports = [...occurrence.inputs, ...occurrence.outputs].map(port => {
      const portId = `${id}.${port.id}`;
      add(portId, 'port', `${port.id} · ${port.event}`, port, [`instance:${port.address.split('.')[0]}`, 'axiom:offer']);
      return portId;
    });
    const immediate = occurrences.filter(child => child.scope.length === occurrence.scope.length + 1
      && child.id.startsWith(`${occurrence.id}/`));
    const actors = Object.entries(assemblySourceMap.instances)
      .filter(([, source]) => source.scope.join('/') === occurrence.id).map(([name]) => `instance:${name}`);
    const links = Object.entries(assemblySourceMap.connections)
      .filter(([, source]) => source.scope.join('/') === occurrence.id).map(([name]) => `connection:${name}`);
    add(id, 'assembly', `${occurrence.id} · ${occurrence.label ?? occurrence.definition}`,
      { occurrence, definition: templates.get(occurrence.definition) },
      [...ports, ...immediate.map(item => `assembly:${item.id}`), ...actors, ...links, ...namedByScope.get(occurrence.id) ?? [],
        `assembly-definition:${occurrence.definition}`], occurrence.scope.length === 1);
  }
  for (const claim of authored.styleClaims ?? []) {
    const children = [`style:${claim.profile}`, `assembly:${claim.inAssembly ?? ''}`].filter(id => index.has(id));
    add(`style-claim:${claim.id}`, 'style', `Claim ${claim.id}`, claim, children, true);
  }
  return { roots, nodes: [...index.values()] };
}

export function traceDefinitionIds(entry: TraceEntry, nodes: readonly DefinitionNode[]): string[] {
  const { definition = '', subject, request } = entry;
  const byId = new Map(nodes.map(node => [node.id, node]));
  const observations = request ? entry.observations?.map(observation => observationId(request.split(':')[0], observation.id)) ?? [] : [];
  const exact = [definition, `connection:${definition}`, `workload:${definition}`, `host:${subject}`, `instance:${subject.split('.')[0]}`, ...observations];
  const linked = exact.filter(id => byId.has(id));
  const applications = linked.flatMap(id => byId.get(id)!.children.filter(child => byId.get(child)?.kind === 'tactic-application'));
  return [...new Set([...linked, ...applications])];
}
