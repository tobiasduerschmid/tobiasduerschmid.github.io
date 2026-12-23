import {
  connectorAttachmentEdge, connectorAttachmentRole, connectorInstanceNode, connectorType,
} from './diagram-connectors.mjs';
import { connectorElements, elaborateArchitecture, eventTypeOrder, siteOf, usesSites } from './analysis.mjs';
import {
  drawnSites, networkIn, networkLinkId, networkOut, networkSettingsId, siteLinkEdgeId, siteLinkIn, siteLinkOut, siteNodeId,
} from './diagram-network.mjs';
import { networkProfiles, profileFor } from './network-profiles.mjs';
import { arrivalLine, experimentLine, responseMeasureLine } from './workload-summary.mjs';
import { componentKinds, isWatchdogKind } from './component-kinds.mjs';
import {
  connectorTypeLabel, drawChoices, isMonitoringType, lineLabel, monitoringConnectorKinds, monitoringPlacement, typedConnectorKinds,
} from './connector-catalog.mjs';
import { styleRoleLabels, styleVocabulary } from './style-guidance.mjs';
import { connectorElementsView, connectorView } from './diagram-connector-view.mjs';
import { lifecycleTags, watchDetail, watchdogTags } from './watch-summary.mjs';
import { typePortAttached } from './watch-edits.mjs';
import { availabilityFocus, isAvailabilityView, withoutMonitoring } from './monitoring-filter.mjs';
import { guardText, ruleLines, typeCardDescription, typeCardResponsibilities, typeUseText } from './type-rules.mjs';
import {
  eventTypeLayers, eventTypePayload, eventTypeUsers, payloadText, shownEventTypes, withArticle,
} from './event-type-edits.mjs';

const handle = (node, port) => ({ node, port });
const port = (id, label, direction, event) => ({ id, label, direction, event });
const input = (id, label, event) => port(id, label, 'input', event);
const output = (id, label, event) => port(id, label, 'output', event);
const tool = (id, label, disabled) => ({ id, label, ...(disabled && { disabled }) });
const inGroup = (group, tools) => tools.map(item => ({ ...item, group }));
const moreKinds = 'More component kinds';
const newComponentType = 'New component type';
const kindTool = kind => ({ ...tool(`component-kind:${kind.id}`, kind.label), note: kind.describe });
// New component already makes the processor; the other kinds wait behind a menu.
const kindTools = (menu = moreKinds) => componentKinds.filter(kind => kind.id !== 'processor').map(kind => ({ ...kindTool(kind), menu }));
// The Architecture offers no watchdog kind: watchdogs are added in the Availability view (spec section 6).
const workKindTools = menu => kindTools(menu).filter(item => !isWatchdogKind(item.id.slice('component-kind:'.length)));
const watchdogTools = () => inGroup('Watchdogs', componentKinds.filter(kind => isWatchdogKind(kind.id)).map(kindTool));
const connectorCatalog = 'Connector catalog';
/** Tools whose choice value a declared style allows come first, marked `inStyle` and noted as allowed by the style. */
function inStyleFirst(tools, style, valueOf) {
  if (!style) return tools;
  const allowed = item => style.values.has(valueOf(item));
  const marked = item => ({ ...item, inStyle: true, note: [`Allowed by ${style.label}.`, item.note].filter(Boolean).join(' ') });
  return [...tools.filter(allowed).map(marked), ...tools.filter(item => !allowed(item))];
}
// The monitoring connectors are listed after the others, unavailable: connecting a watchdog creates them.
const catalogTools = style => [...inStyleFirst(typedConnectorKinds
  .map(entry => ({ ...tool(`connector-kind:${entry.id}`, entry.label), menu: connectorCatalog, note: entry.describe })),
style, item => `kind:${item.id.slice('connector-kind:'.length)}`),
...monitoringConnectorKinds.map(entry => ({ ...tool(`connector-kind:${entry.id}`, entry.label, true), menu: connectorCatalog,
  note: monitoringPlacement }))];
const libraryConnectorTools = (model, style) => inStyleFirst((model.connectorTypes ?? []).filter(item => !isMonitoringType(item))
  .map(item => tool(`connector-type:${item.id}`, item.id)), style, item => item.id.slice('connector-type:'.length));
// Not a tool: the choice of what a port-to-port drag creates, first in the Connector catalog. The editor holds the value.
const newConnectors = style => ({ id: 'new-connectors', label: 'New connectors', choices: drawChoices(style), menu: connectorCatalog });
const memberKind = record => ('definition' in record ? 'assembly' : 'instance');
const memberId = record => `${memberKind(record)}:${record.id}`;
const typeView = typeId => ({ kind: 'behavior', typeId });
const assemblyView = (assembly, from) => ({ kind: 'topology', assembly, ...(isAvailabilityView(from) && { concern: from.concern }) });
const definitionLabel = definition => definition.label?.trim() || definition.id;

function node(kind, record, options = {}) {
  return { id: `${kind}:${record.id}`, kind, record, label: record.id, ports: [], ...options };
}

function edge(kind, id, from, to, label, record) {
  return { id: `${kind}:${id}`, kind, from, to, label, record };
}

export function diagramScope(model, view) {
  if (view.assembly === undefined) return model;
  const scope = model.assemblyLibrary?.find(item => item.id === view.assembly);
  if (!scope) throw new Error(`Assembly definition ${view.assembly} is no longer available.`);
  return scope;
}

export function diagramType(model, view) {
  const type = model.types.find(item => item.id === view.typeId);
  if (!type) throw new Error(`Component type ${view.typeId} is no longer available.`);
  return type;
}

export function diagramMembers(scope) {
  return [...scope.instances, ...(scope.assemblies ?? [])];
}

export function memberDefinition(model, record) {
  return 'definition' in record
    ? model.assemblyLibrary.find(item => item.id === record.definition)
    : model.types.find(item => item.id === record.type);
}

export function diagramAddresses(scope, nodes) {
  const members = new Map(diagramMembers(scope).map(item => [item.id, memberId(item)]));
  function endpoint(address) {
    const [member, portId] = address.split('.');
    return handle(members.get(member), portId);
  }
  function addresses(direction) {
    return nodes.filter(item => item.kind === 'instance' || item.kind === 'assembly')
      .flatMap(item => item.ports.filter(candidate => candidate.direction === direction)
        .map(candidate => ({ address: `${item.record.id}.${candidate.id}`, event: candidate.event })));
  }
  return { endpoint, addresses };
}

/** A member's card; an assembly opens in the topology view `from` was, Architecture or Availability. */
/** A definition's ports as a card draws them: its inputs, then its outputs, each in its own order. */
const definitionPorts = definition => [...definition.inputs.map(item => input(item.id, item.id, item.event)),
  ...definition.outputs.map(item => output(item.id, item.id, item.event))];

function memberNode(model, record, from) {
  const definition = memberDefinition(model, record);
  return node(memberKind(record), record, {
    notation: 'component',
    detail: definitionLabel(definition),
    ports: definitionPorts(definition),
    open: 'definition' in record ? assemblyView(record.definition, from) : typeView(record.type),
  });
}

/**
 * What a component occurrence's card adds in the Availability view: a watchdog's «watchdog» stereotype with its interval and
 * timeout, and any component's mean time to failure and startup time that differ from the defaults, as tagged values.
 */
function lifecycleNotation(model, record) {
  if ('definition' in record) return {};
  const { watch } = memberDefinition(model, record);
  const tags = [...(watch ? watchdogTags(watch) : []), ...lifecycleTags(record)];
  return { ...watchdogStereotype(model, record), ...(tags.length && { tags }) };
}

/** A watchdog's «watchdog» stereotype, which marks its card in the Availability and the Deployment view. */
function watchdogStereotype(model, record) {
  return !('definition' in record) && memberDefinition(model, record).watch ? { stereotypes: ['watchdog'] } : {};
}

/** A line's non-default properties, as the tagged values its caption shows after the stereotype. */
function lineTags(link) {
  const tags = [...(link.delayMs ? [`delay = ${link.delayMs} ms`] : []), ...(link.weight !== undefined ? [`weight = ${link.weight}`] : [])];
  return tags.length ? tags : undefined;
}

/** A call–return connector says whether its caller waits for the reply or continues; a monitoring connector's elements are fixed, so it says nothing. */
function connectorTags(type, settings) {
  if (isMonitoringType(type)) return undefined;
  const reply = connectorElements(type, settings).find(element => element.element === 'reply');
  return reply && [`caller = ${reply.callerWaits ? 'waits' : 'continues'}`];
}

function setTopologyColumns(nodes, edges) {
  const byId = new Map(nodes.map(item => [item.id, item]));
  const incoming = new Map(nodes.map(item => [item.id, 0]));
  const outgoing = new Map(nodes.map(item => [item.id, []]));
  for (const { from, to, layout } of edges) {
    if (from.node === to.node || layout === 'feedback') continue;
    incoming.set(to.node, incoming.get(to.node) + 1);
    outgoing.get(from.node).push(to.node);
  }
  const frontier = nodes.filter(item => incoming.get(item.id) === 0);
  for (const item of frontier) {
    for (const targetId of outgoing.get(item.id)) {
      const target = byId.get(targetId);
      target.column = Math.max(target.column ?? 0, Math.min((item.column ?? 0) + 1, 5));
      incoming.set(targetId, incoming.get(targetId) - 1);
      if (!incoming.get(targetId)) frontier.push(target);
    }
  }
  // Keep isolated nodes next to peers of their type when the topology already has them.
  for (const item of nodes) {
    if (item.column !== undefined || edges.some(link => link.to.node === item.id || link.from.node === item.id)) continue;
    const peer = nodes.find(other => other.column !== undefined && other.kind === item.kind && other.detail === item.detail);
    if (peer) item.column = peer.column;
  }
}

function assemblyTools(model, scope) {
  return (model.assemblyLibrary ?? []).filter(item => item !== scope)
    .map(item => tool(`assembly:${item.id}`, definitionLabel(item)));
}

function boundaryNode(record, direction) {
  const handlePort = direction === 'input' ? output : input;
  return node(direction, record, { notation: 'boundary-port', detail: `Public ${direction} · ${record.event}`, ports: [handlePort(record.id, record.id, record.event)] });
}

function namedConnectorNode(model, record, nested) {
  const type = connectorType(model, record.type);
  const tags = connectorTags(type, record.settings);
  return node('connector-instance', record, {
    notation: 'named-connector', role: nested, detail: type.id,
    protocol: connectorTypeLabel(type, record.settings), ...(tags && { tags }),
    ports: type.roles.map(role => ({ ...port(role.id, role.id, role.direction, role.event), phase: role.phase })),
  });
}

function namedConnectorArms(model, scope, endpoint) {
  return (scope.connectorInstances ?? []).flatMap(instance => instance.attachments.map((arm, index) => {
    const role = connectorAttachmentRole(model, instance, arm);
    const connector = handle(connectorInstanceNode(instance.id), role.id);
    const member = endpoint(arm.endpoint);
    const [from, to] = role.direction === 'input' ? [member, connector] : [connector, member];
    const label = arm.match === undefined ? 'Attachment' : `Match ${arm.match}`;
    return {
      id: connectorAttachmentEdge(instance.id, index), kind: 'connector-attachment', from, to, label, record: arm,
      connectorId: instance.id, attachmentIndex: index, notation: 'connector-arm', caption: arm.match !== undefined,
      rewire: [role.direction === 'input' ? 'from' : 'to'], ...(role.phase === 'reply' && { layout: 'feedback' }),
    };
  }));
}

/** Columns for a topology's cards; inside an assembly, its public inputs come first and its public outputs last. */
function setScopeColumns(nodes, edges, nested) {
  setTopologyColumns(nodes, edges);
  if (!nested) return;
  const placements = nodes.filter(item => item.kind !== 'input' && item.kind !== 'output');
  for (const item of nodes) if (item.kind === 'input') item.column = 0;
  for (const item of placements) item.column = Math.max(1, item.column ?? 1);
  const last = Math.max(1, ...placements.map(item => item.column)) + 1;
  for (const item of nodes) if (item.kind === 'output') item.column = last;
}

/**
 * The Availability graph: the Architecture's cards in the Architecture's columns, so that an unsaved card sits where
 * it does there, followed by the watchdogs in the first column and their monitoring connectors in the next.
 */
function withMonitoringAfter(architecture, drawn, nested) {
  const columns = new Map(architecture.nodes.map(item => [item.id, item.column]));
  const first = nested ? 1 : 0;
  for (const item of drawn.nodes) {
    const column = columns.has(item.id) ? columns.get(item.id) : first + Number(item.kind === 'connector-instance');
    if (column !== undefined) item.column = column;
  }
  const shown = item => columns.has(item.id);
  return { nodes: [...drawn.nodes.filter(shown), ...drawn.nodes.filter(item => !shown(item))], edges: drawn.edges };
}

// What each top-level view shows. The Menu's About this view offers it, and an empty view shows it on its canvas.
const architectureDescription = 'Architecture shows the runtime components of the design and the connections between their ports.';
const deploymentDescription = 'Deployment places component instances on hosts. Instances on a host share its processing lanes and its failures.';
const workloadDescription = 'Workloads set where requests arrive, which output completes them, and the experiment that measures them.';
const libraryDescription = 'Components holds the component types, with what each is responsible for, and the assemblies and connector types the design reuses.';
const availabilityHint = 'Availability shows the Architecture diagram with what concerns availability: failure and startup times, '
  + 'watchdogs, and their Ping/echo or Heartbeat connectors. Add a watchdog from the palette, then drag from its port onto a component.';

/**
 * The palette of a topology. The Architecture offers the design's own component types and assemblies first, then New
 * component type, whose tools each create a type and place one component of it. The Availability view offers only the
 * watchdog kinds, which the Architecture leaves out, together with the watchdog types, whose occurrences the
 * Architecture would not show.
 */
function topologyPalette(model, scope, view, publicPorts) {
  if (isAvailabilityView(view)) return watchdogTools();
  const style = view.assembly ? null : styleVocabulary(model);
  return [
    ...inGroup('Components', [...model.types.filter(item => !item.watch).map(item => tool(`type:${item.id}`, item.id)),
      ...assemblyTools(model, scope),
      { ...tool('component', 'New component'), menu: newComponentType }, ...workKindTools(newComponentType)]),
    ...inGroup('Connectors', [newConnectors(style), ...catalogTools(style), ...libraryConnectorTools(model, style)]),
    ...inGroup('Public ports', publicPorts),
  ];
}

/**
 * The component-and-connector diagram of a scope. The Architecture view leaves out everything monitoring adds
 * (`withoutMonitoring`); the Availability view of the same scope shows it, with the life-cycle tags, at the same saved
 * positions, since both share the layout key.
 */
function topology(model, view) {
  const scope = diagramScope(model, view);
  const availability = isAvailabilityView(view);
  const nested = Boolean(view.assembly);
  // The design's declared style shows on the top-level Architecture: roles as stereotypes, its connectors first.
  const roles = nested ? new Map() : styleRoleLabels(model);
  const styled = item => (roles.has(item.record.id) ? { ...item, stereotypes: [...(item.stereotypes ?? []), ...roles.get(item.record.id)] } : item);
  const placements = [
    ...diagramMembers(scope).map(item => ({ ...memberNode(model, item, view), ...(availability && lifecycleNotation(model, item)), role: nested })),
    ...(scope.connectorInstances ?? []).map(item => namedConnectorNode(model, item, nested)),
  ].map(styled);
  const { endpoint } = diagramAddresses(scope, placements);
  const inputs = (scope.inputs ?? []).map(item => boundaryNode(item, 'input'));
  const outputs = (scope.outputs ?? []).map(item => boundaryNode(item, 'output'));
  const nodes = [...inputs, ...placements, ...outputs];
  const edges = scope.connections.map(item => {
    const tags = lineTags(item);
    return { ...edge('connection', item.id, endpoint(item.from), endpoint(item.to), lineLabel(item.mode), item),
      notation: 'assembly', rewire: ['from', 'to'], ...(tags && { tags }) };
  });
  for (const item of inputs) edges.push({ ...edge('binding', item.id, handle(item.id, item.record.id), endpoint(item.record.to), 'Input binding', item.record),
    notation: 'delegation', caption: false, rewire: ['to'] });
  for (const item of outputs) edges.push({ ...edge('binding', item.id, endpoint(item.record.from), handle(item.id, item.record.id), 'Output binding', item.record),
    notation: 'delegation', caption: false, rewire: ['from'] });
  edges.push(...namedConnectorArms(model, scope, endpoint));
  const architecture = withoutMonitoring({ nodes, edges }, model);
  setScopeColumns(architecture.nodes, architecture.edges, nested);
  // Availability keeps the work's cards but puts the watchdogs and their connectors in front (availabilityFocus).
  const shown = availability
    ? availabilityFocus(withMonitoringAfter(architecture, { nodes, edges }, nested), architecture, model) : architecture;
  const { addresses } = diagramAddresses(scope, architecture.nodes);
  const publicPorts = nested ? [
    ...(addresses('input').length ? [tool('input', 'Public input')] : []),
    ...(addresses('output').length ? [tool('output', 'Public output')] : []),
  ] : [];
  const label = nested ? definitionLabel(scope) : 'Architecture';
  return { key: nested ? `topology:${view.assembly}` : 'topology', title: availability ? `${nested ? `${label} · ` : ''}Availability` : label,
    notation: 'component', internalStructure: nested, nodes: shown.nodes, edges: shown.edges,
    palette: topologyPalette(model, scope, view, publicPorts),
    ...(availability ? { description: availabilityHint } : !nested && { description: architectureDescription }) };
}

function deploymentMember(model, hostKind) {
  return record => {
    const base = memberNode(model, record);
    const containers = 'definition' in record ? Object.entries(record.hosts)
      .map(([role, host]) => ({ host: `${hostKind}:${host}`, role })) : [{ host: `${hostKind}:${record.host}` }];
    return { ...base, ...watchdogStereotype(model, record), containers, role: hostKind === 'host-role', column: 0, ports: 'definition' in record
      ? memberDefinition(model, record).hostRoles.map(role => output(`role:${role}`, role))
      : [{ ...output('host', 'Runs on'), editOnly: true }], record, open: base.open };
  };
}

function networkConnections(model) {
  return (model.networkLinks ?? []).map(record => ({
    id: networkLinkId(record.id), kind: 'network-link', record, notation: 'physical-link',
    label: `${record.latencyMs} ms · ${record.bandwidthMbps} Mbps`,
    detail: record.bidirectional ? 'Both directions, with an independent lane in each direction.' : 'One direction, from source to destination.',
    from: handle(`host:${record.from}`, networkOut), to: handle(`host:${record.to}`, networkIn),
    bidirectional: record.bidirectional, rewire: ['from', 'to'],
  }));
}

const profileLabel = (latencyMs, bandwidthMbps) => networkProfiles.find(profile => profile.id === profileFor(latencyMs, bandwidthMbps))?.label ?? 'Custom';
const networkCaption = ({ latencyMs, bandwidthMbps }) => `${latencyMs} ms · ${bandwidthMbps} Mbps`;

/** Each site is a UML node frame around its devices; a site link is a communication path between two frames. */
function siteNodes(model) {
  return drawnSites(model).map(record => node('site', record, {
    id: siteNodeId(record.id), notation: 'site', stereotype: '«site»',
    detail: `${profileLabel(record.latencyMs, record.bandwidthMbps)} · ${networkCaption(record)}`,
    ports: [input(siteLinkIn, 'Site link'), output(siteLinkOut, 'Site link')],
  }));
}

function siteConnections(model) {
  return (model.siteLinks ?? []).map(record => ({
    id: siteLinkEdgeId(record.id), kind: 'site-link', record, notation: 'physical-link', label: networkCaption(record),
    detail: 'A site link, usable in both directions with an independent lane in each direction.',
    from: handle(siteNodeId(record.from), siteLinkOut), to: handle(siteNodeId(record.to), siteLinkIn),
    bidirectional: true, rewire: ['from', 'to'],
  }));
}

const elaborations = new WeakMap();

/**
 * The design as the simulator runs it, worked out once per design and content (an edit's draft is changed in place
 * after it is first drawn); null for a draft the engine refuses.
 */
function elaborated(model) {
  const content = JSON.stringify(model);
  const known = elaborations.get(model);
  if (known?.content === content) return known.result;
  let result = null;
  try {
    result = elaborateArchitecture(model);
  } catch {
    result = null;
  }
  elaborations.set(model, { content, result });
  return result;
}

/**
 * The replicas a recorded tactic adds, each on the host it runs on. A warm spare is marked «warm spare» and says that
 * it stands by. Its record is the replica as the tactic asks for it (`application`, `id`, `host`), and its Runs on
 * handle moves it to another device by changing that host; the editor leaves replicas read-only where the student may
 * not move them (`readOnlyReplicas`).
 */
function tacticReplicas(model) {
  const expansion = elaborated(model);
  if (!expansion) return [];
  const sources = expansion.assemblySourceMap?.instances ?? {};
  const originalOf = id => (sources[id]?.generated ? originalOf(sources[id].generated.sourceId) : id);
  return expansion.model.instances.filter(instance => sources[instance.id]?.generated && sources[instance.id].scope.length === 0)
    .map(instance => {
      const original = originalOf(instance.id);
      const tactic = sources[instance.id].generated.applicationId;
      return node('replica', { id: instance.id, host: instance.host, application: tactic, ...(instance.standby && { standby: true }) }, {
        notation: 'component',
        detail: instance.standby ? `Stands by for ${original} (tactic ${tactic})` : `Replica of ${original} (tactic ${tactic})`,
        ...(instance.standby && { stereotypes: ['warm spare'] }),
        containers: [{ host: `host:${instance.host}` }], column: 0,
        ports: [{ ...output('host', 'Runs on'), editOnly: true }],
      });
    });
}

/** A Deployment graph whose replicas a tactic placed stay as drawn: no selection, no handle, no move. */
export function readOnlyReplicas(graph) {
  if (graph?.notation !== 'deployment') return graph;
  const replicas = new Set(graph.nodes.filter(item => item.kind === 'replica').map(item => item.id));
  if (!replicas.size) return graph;
  return {
    ...graph,
    nodes: graph.nodes.map(item => (replicas.has(item.id) ? { ...item, readOnly: true, ports: [] } : item)),
    edges: graph.edges.filter(item => !replicas.has(item.from.node)),
  };
}

function deployment(model, view) {
  const scope = diagramScope(model, view);
  const hostKind = view.assembly ? 'host-role' : 'host';
  const hosts = view.assembly ? scope.hostRoles.map(id => ({ id })) : model.hosts;
  const members = [...diagramMembers(scope).map(deploymentMember(model, hostKind)), ...(view.assembly ? [] : tacticReplicas(model))];
  const sites = !view.assembly && usesSites(model);
  const resources = hosts.map(record => node(hostKind, record, {
    notation: view.assembly ? 'host-role' : 'device',
    detail: view.assembly ? 'Host role' : `${record.slots} processing ${record.slots === 1 ? 'lane' : 'lanes'}`,
    column: 1, ports: view.assembly || sites ? [input('allocation', 'Allocation')]
      : [input(networkIn, 'Network'), output(networkOut, 'Network'), input('allocation', 'Allocation')],
    ...(sites && { containers: [{ host: siteNodeId(siteOf(record)) }] }),
  }));
  if (sites) resources.push(...siteNodes(model));
  const allocation = (member, name, host, role) => ({
    ...edge('allocation', `${member.id}:${name}`, handle(member.id, name),
      handle(`${hostKind}:${host}`, 'allocation'), role ? `Host role ${role}` : 'Runs on', { host, role }),
    presentation: 'containment',
  });
  const edges = members.flatMap(member => {
    if (member.kind === 'replica') return [allocation(member, 'host', member.record.host)];
    return member.kind === 'instance'
      ? [allocation(member, 'host', member.record.host)]
      : Object.entries(member.record.hosts).map(([role, host]) => allocation(member, `role:${role}`, host, role));
  });
  const physical = view.assembly ? [] : [node('network-settings', { id: 'configuration' }, {
    id: networkSettingsId, label: 'Network settings', presentation: 'settings',
  })];
  if (!view.assembly) edges.push(...(sites ? siteConnections(model) : networkConnections(model)));
  return {
    key: view.assembly ? `deployment:${view.assembly}` : 'deployment',
    title: view.assembly ? `Deployment roles for ${definitionLabel(scope)}` : 'Deployment',
    notation: 'deployment', nodes: [...members, ...resources, ...physical], edges,
    ...(physical.length && { settings: networkSettingsId, settingsLabel: 'Network settings' }),
    ...(!view.assembly && { description: deploymentDescription }),
    palette: view.assembly ? [tool('host-role', 'Host role')] : [tool('host', 'Host'), ...(sites ? [tool('site', 'Site')] : [])],
  };
}

const contextEdge = (id, from, to, record) => ({ ...edge('context', id, from, to, '', record), readOnly: true, presentation: 'context' });

// Senders reach the receivers of the same phase: a request goes to the callee, a reply back to the caller.
function connectorContext(model, scope, endpoint) {
  return (scope.connectorInstances ?? []).flatMap(instance => {
    const arms = instance.attachments.map(arm => ({ arm, role: connectorAttachmentRole(model, instance, arm) }));
    const senders = arms.filter(({ role }) => role.direction === 'input');
    return senders.flatMap(sender => arms.filter(({ role }) => role.direction === 'output' && role.phase === sender.role.phase)
      .map(receiver => contextEdge(`${instance.id}:${sender.arm.endpoint}:${receiver.arm.endpoint}`,
        endpoint(sender.arm.endpoint), endpoint(receiver.arm.endpoint), instance)));
  });
}

/** The architecture's wiring, read-only, so the path from a workload's entry to its completion is visible. */
function architectureContext(model, members, endpoint) {
  const edges = [
    ...model.connections.map(item => contextEdge(item.id, endpoint(item.from), endpoint(item.to), item)),
    ...connectorContext(model, model, endpoint),
  ];
  setTopologyColumns(members, edges);
  for (const item of members) item.column = (item.column ?? 0) + 1;
  return edges;
}

function workload(model) {
  const members = diagramMembers(model).map(item => memberNode(model, item));
  const { endpoint, addresses } = diagramAddresses(model, members);
  const context = architectureContext(model, members, endpoint);
  const streams = model.workloads.map(record => node('workload', record, {
    notation: 'action', stereotype: '«workload»',
    detail: `${arrivalLine(record)} · ${responseMeasureLine(record)}`,
    column: 0, ports: [output('target', 'Arrives at'), input('completion', 'Completes at'), input('assertion', 'Also check')],
  }));
  const edges = streams.flatMap(item => {
    const { record } = item;
    return [flow(edge('workload-target', record.id, handle(item.id, 'target'), endpoint(record.target), 'Arrives', record)),
      observation(edge('workload-completion', record.id, endpoint(record.completion), handle(item.id, 'completion'), 'Completes', record)),
      ...(record.assertions ?? []).map((assertion, index) => observation(edge('workload-assertion', `${record.id}:${index}`,
        endpoint(assertion.output), handle(item.id, 'assertion'), `Check ${assertion.count} ${assertion.count === 1 ? 'event' : 'events'}`, assertion)))];
  });
  const settings = node('experiment', model.experiment, { id: 'experiment:settings', label: 'Experiment', detail: experimentLine(model.experiment), notation: 'note', column: 0 });
  const canPlace = addresses('input').length > 0 && addresses('output').length > 0;
  const prerequisite = 'Add a component with input and output ports before placing a workload.';
  return { key: 'workload', title: 'Workload', notation: 'activity', nodes: [...streams, settings, ...members], edges: [...context, ...edges],
    palette: [tool('workload', 'Workload', !canPlace && prerequisite)], needsArchitecture: !canPlace,
    description: canPlace ? workloadDescription : prerequisite };
}

/**
 * A component type's card in the Components view: its purpose, responsibilities and collaborators as on a CRC card, its
 * ports for display only (no connection starts or ends on a type), its rules as lines, and how many components use it.
 */
const typeCard = (model, record) => node('type', record, {
  notation: 'component', detail: 'Component type', open: typeView(record.id),
  responsibilities: typeCardResponsibilities(model, record),
  ports: definitionPorts(record).map(item => ({ ...item, display: true })),
  rules: ruleLines(model, record), use: typeUseText(model, record.id), description: typeCardDescription(model, record),
});

export const eventTypeNodeId = type => `event-type:${type}`;
export const generalizationEdgeId = (child, parent) => `generalization:${child}:${parent}`;
const listedNames = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });
const sentence = text => `${text[0].toUpperCase()}${text.slice(1)}.`;

/**
 * An event type's card in the Components view: a UML signal, with its payload as its one line. Its handles exist only to
 * draw a generalization: from a type's Is a handle to its new parent's Subtypes handle. `layer` places it in the band
 * of event types, parents above children (diagram-surface-layout.mjs).
 */
function eventTypeCard(model, order, type, layer) {
  const parents = order.parents(type);
  const users = eventTypeUsers(model, type).filter(user => !user.startsWith('subtype '));
  const payload = payloadText(eventTypePayload(model, type, order));
  const description = [
    'Event type', parents.length ? `Is ${listedNames.format(parents.map(withArticle))}` : 'Has no parent', `Payload ${payload}`,
    users.length ? `Used by ${listedNames.format(users)}` : 'Not used yet',
  ].map(sentence).join(' ');
  return node('event-type', { id: type, parents }, {
    notation: 'signal', stereotype: '«signal»', detail: payload, description,
    band: { layer, parents: parents.map(eventTypeNodeId) },
    ports: [{ ...output('generalization', 'Is a'), editOnly: true }, { ...input('specialization', 'Subtypes'), editOnly: true }],
  });
}

/** The hierarchy: a card per shown type and a generalization from each child to each of its parents. */
function eventTypeHierarchy(model) {
  const order = eventTypeOrder(model);
  const types = shownEventTypes(model, order);
  const layers = eventTypeLayers(order, types);
  const nodes = types.map(type => eventTypeCard(model, order, type, layers.get(type)));
  const edges = types.flatMap(child => order.parents(child).map(parent => ({
    ...edge('generalization', `${child}:${parent}`, handle(eventTypeNodeId(child), 'generalization'),
      handle(eventTypeNodeId(parent), 'specialization'), 'Generalization', { type: child, parent }),
    notation: 'generalization', layout: 'upward', caption: false, name: `Generalization: ${child} is ${withArticle(parent)}`,
    detail: `Every ${child} is also ${withArticle(parent)}.`,
  })));
  return { nodes, edges };
}

function library(model) {
  const types = model.types.map(record => typeCard(model, record));
  const assemblies = (model.assemblyLibrary ?? []).map(record => node('assembly', record, {
    notation: 'component', label: definitionLabel(record), detail: record.kind === 'connector' ? 'Reusable connector' : 'Reusable assembly', open: assemblyView(record.id),
  }));
  const connectors = (model.connectorTypes ?? []).map(record => node('connector-type', record, {
    notation: 'named-connector', detail: connectorTypeLabel(record), open: connectorView(record.id), openLabel: 'connector',
  }));
  const hierarchy = eventTypeHierarchy(model);
  return { key: 'library', title: 'Components', description: libraryDescription, nodes: [...types, ...assemblies, ...connectors, ...hierarchy.nodes],
    edges: hierarchy.edges,
    // Event type follows Component type and its menu of more kinds, which belongs to it.
    palette: [tool('component', 'Component type'), ...kindTools(), tool('event-type', 'Event type'), tool('assembly', 'Assembly'),
      tool('connector-type', 'Connector type'), tool('connector', 'Connector assembly')] };
}

const flow = item => ({ ...item, notation: 'flow' });
const observation = item => ({ ...flow(item), presentation: 'observation', detail: 'Measures an output. It does not generate an arrival.' });

function behaviorPort(record, direction, receivesTimer = false) {
  return direction === 'input'
    ? node('input', record, { notation: 'event', eventDirection: 'receive', detail: record.event, column: 0,
      ports: [output('trigger', 'Start handler'), { ...input('timer', 'Receive timer'), editOnly: !receivesTimer }] })
    : node('output', record, { notation: 'event', eventDirection: 'send', detail: record.event, column: 3, ports: [input('emit', 'Emit event')] });
}

function handlerDiagram(handler, handlerIndex) {
  const id = `handler:${handlerIndex}`;
  const guard = guardText(handler);
  const entry = node('handler', handler, { id, label: `Handle ${handler.input}`, notation: 'action',
    column: 1, ports: [input('trigger', 'Input event'), output('alternative', 'Outcomes')] });
  const nodes = [entry];
  const edges = [flow({ ...edge('trigger', handlerIndex, handle(`input:${handler.input}`, 'trigger'), handle(id, 'trigger'),
    guard ? `[${guard}]` : 'Starts handler', handler), caption: Boolean(guard) })];
  for (const [index, outcome] of handler.outcomes.entries()) {
    const key = `${handlerIndex}:${index}`;
    const id = `outcome:${key}`;
    nodes.push(node('outcome', outcome, {
      id, label: `Outcome ${index + 1}`, notation: 'action', detail: `${outcome.durationMs} ms · ${Number((outcome.probability * 100).toPrecision(5))}%`,
      column: 2, ports: [input('alternative', 'Handler outcome'),
        { ...output('emit', 'Emit event'), editOnly: !outcome.emit.length },
        { ...output('timer', 'Schedule timer'), editOnly: !outcome.timers?.length },
        { ...output('state', 'Set state'), editOnly: !outcome.nextState }],
    }));
    edges.push(flow({ ...edge('alternative', key, handle(entry.id, 'alternative'), handle(id, 'alternative'), 'Outcome', outcome), caption: false }));
    for (const [position, outputId] of outcome.emit.entries()) {
      // A send stated as a type names it on the line, as a guard does on its trigger.
      const sentAs = outcome.emitAs?.[outputId];
      edges.push(flow({ ...edge('emission', `${key}:${position}`, handle(id, 'emit'), handle(`output:${outputId}`, 'emit'),
        sentAs ? `Emits as ${sentAs}` : 'Emits', { output: outputId }), caption: Boolean(sentAs) }));
    }
    for (const [position, timer] of (outcome.timers ?? []).entries()) {
      edges.push(flow(edge('timer', `${key}:${position}`, handle(id, 'timer'), handle(`input:${timer.input}`, 'timer'), `Timer · ${timer.delayMs} ms`, timer)));
    }
    if (outcome.nextState) edges.push(flow(edge('state-change', key, handle(id, 'state'), handle(`state:${outcome.nextState}`, 'state'), 'Sets state', { nextState: outcome.nextState })));
  }
  return { nodes, edges };
}


/**
 * A watchdog type's Watch element, which belongs to its kind and is not removed, and each Heartbeat routine, removable
 * while no occurrence's heartbeat output is attached to a watchdog (spec sections 2 and 3).
 */
function monitoringBehavior(model, type) {
  const { watch } = type;
  const routines = type.heartbeats ?? [];
  return [
    ...(watch ? [node('watch', watch, { id: 'watch', label: 'Watch', notation: 'action', column: 4, removable: false,
      detail: watchDetail(watch) })] : []),
    ...routines.map(routine => node('heartbeat', routine, {
      id: `heartbeat:${routine.output}`, label: routines.length > 1 ? `Heartbeat routine on ${routine.output}` : 'Heartbeat routine',
      detail: `Sends on ${routine.output}`, notation: 'action', column: 4, removable: !typePortAttached(model, type.id, routine.output),
    })),
  ];
}

function behavior(model, view) {
  const type = diagramType(model, view);
  if (view.notation === 'state') return stateMachine(type, eventTypeOrder(model));
  const steps = type.handlers.map(handlerDiagram);
  const receivesTimer = new Set(type.handlers.flatMap(handler => handler.outcomes.flatMap(
    outcome => (outcome.timers ?? []).map(timer => timer.input))));
  const outputs = type.outputs.map(record => behaviorPort(record, 'output'));
  const routes = (type.routes ?? []).map(record => node('route', record, {
    id: `route:${record.output}`, label: `Route ${record.output}`, detail: typeof record.policy === 'string' ? record.policy : 'Custom policy',
    notation: 'action', column: 4,
  }));
  const nodes = [
    ...type.inputs.map(record => behaviorPort(record, 'input', receivesTimer.has(record.id))),
    ...steps.flatMap(step => step.nodes), ...outputs,
    ...(type.states ?? []).map(id => node('state', { id, initial: id === type.initialState }, {
      notation: 'state', detail: id === type.initialState ? 'Initial state' : 'Local state', column: 3, ports: [input('state', 'Set state')],
    })),
    ...routes, ...monitoringBehavior(model, type),
  ];
  const settings = node('type', type, { notation: 'component', detail: 'Component type', presentation: nodes.length ? 'settings' : undefined });
  nodes.unshift(settings);
  const alternate = type.states?.length ? { label: 'State machine', view: { ...typeView(type.id), notation: 'state' } } : undefined;
  return { key: `behavior:${type.id}`, title: `${type.id} behavior`, notation: 'activity', alternate, settings: settings.presentation ? settings.id : undefined,
    nodes, edges: steps.flatMap(step => step.edges),
    palette: [tool('input', 'Input port'), tool('output', 'Output port'), tool('handler', 'Handler', !type.inputs.length),
      tool('outcome', 'Outcome', !type.handlers.length), tool('state', 'Local state'), tool('route', 'Routing attachment', !type.outputs.length)] };
}

/**
 * Whether the engine chooses rule `winner` over `rule` for a message that both match (rule-choice.ts): a state guard
 * first, then the more specific event type, then a request class guard.
 */
function chosenOver(order, winner, rule) {
  const byState = Number(winner.state !== undefined) - Number(rule.state !== undefined);
  if (byState) return byState > 0;
  if (winner.event !== rule.event) return winner.event !== undefined && (rule.event === undefined || order.isA(winner.event, rule.event));
  return winner.requestClass !== undefined && rule.requestClass === undefined;
}

/**
 * The guard of the handler's transitions from `state`, as the messages it is chosen for: its own event type and
 * request class, less what a rule chosen over it takes. Null when it is never chosen in that state.
 */
function stateGuard(type, handler, state, order) {
  if (handler.state !== undefined && handler.state !== state) return null;
  const sharesEvents = other => other.event === undefined || handler.event === undefined || order.canOccurTogether(other.event, handler.event);
  const sharesClasses = other => other.requestClass === undefined || handler.requestClass === undefined || other.requestClass === handler.requestClass;
  const winners = type.handlers.filter(candidate => candidate !== handler && candidate.input === handler.input
    && (candidate.state === undefined || candidate.state === state) && chosenOver(order, candidate, handler)
    && sharesEvents(candidate) && sharesClasses(candidate));
  // Each winner takes every message of the handler, or those of its own (more specific) type, or of its class.
  const allEvents = other => other.event === undefined || (handler.event !== undefined && order.isA(handler.event, other.event));
  const allClasses = other => other.requestClass === undefined || other.requestClass === handler.requestClass;
  if (winners.some(other => allEvents(other) && allClasses(other))) return null;
  const classes = [...new Set(winners.filter(allEvents).map(other => other.requestClass))];
  const excluded = [...new Set(winners.filter(other => !allEvents(other)).map(other => (allClasses(other)
    ? `not is ${other.event}` : `not (is ${other.event}, request class = ${other.requestClass})`)))];
  return [handler.event && `is ${handler.event}`, handler.requestClass && `request class = ${handler.requestClass}`, ...excluded,
    classes.length && `request class not in {${classes.join(', ')}}`].filter(Boolean).join(', ');
}

function transitionLabel(eventPort, guard, outcome) {
  const event = `${eventPort.id}(${eventPort.event})`;
  const condition = guard ? ` [${guard}]` : '';
  const effects = [`service ${outcome.durationMs} ms`, ...(outcome.timers ?? []).map(timer => `schedule ${timer.input} after ${timer.delayMs} ms`),
    ...outcome.emit.map(id => (outcome.emitAs?.[id] ? `emit ${id} as ${outcome.emitAs[id]}` : `emit ${id}`))];
  const chance = outcome.probability === 1 ? '' : ` {p = ${outcome.probability}${outcome.probability === 0 ? ', disabled' : ''}}`;
  return `${event}${condition} / ${effects.join(', ')}${chance}`;
}

export const stateTransitionId = (handler, outcome, from) => `outcome:${handler}:${outcome}:${from}`;

function projectedTransitions(type, state, order) {
  return type.handlers.flatMap((handler, handlerIndex) => {
    const condition = stateGuard(type, handler, state, order);
    if (condition === null) return [];
    const event = type.inputs.find(port => port.id === handler.input);
    return handler.outcomes.map((outcome, index) => {
      const internal = outcome.nextState === undefined;
      const source = handle(`state:${state}`, 'transition-out');
      const target = handle(`state:${outcome.nextState ?? state}`, 'transition-in');
      return {
        ...edge('outcome', `${handlerIndex}:${index}:${state}`, source, target, transitionLabel(event, condition, outcome), outcome),
        notation: 'transition', internal,
        ...(internal && { presentation: 'internal' }),
        detail: `Conditional on the selected handler. ${internal ? 'Keeps the current state.' : 'Sets the destination state after service.'}`,
      };
    });
  });
}

function stateMachine(type, order) {
  const states = (type.states ?? []).map(id => node('state', { id, initial: id === type.initialState }, {
    notation: 'state',
    ports: [input('transition-in', 'Transition to'), output('transition-out', 'Transition from')],
  }));
  const edges = states.flatMap(item => projectedTransitions(type, item.record.id, order));
  if (type.initialState) {
    states.unshift(node('initial', { id: 'entry' }, { label: 'Initial pseudostate', notation: 'initial', readOnly: true }));
    edges.unshift({
      ...edge('initial-transition', type.initialState, handle('initial:entry'), handle(`state:${type.initialState}`), '', { state: type.initialState }),
      notation: 'transition', readOnly: true, detail: `Initial pseudostate enters ${type.initialState}.`,
    });
  }
  return {
    key: `behavior:${type.id}:state`, title: `${type.id} state machine`, notation: 'state', nodes: states, edges, palette: [tool('state', 'Local state')],
    alternate: { label: 'Activity', view: typeView(type.id) },
  };
}

const views = { topology, deployment, workload, library, behavior, connector: connectorElementsView };

/** Project authored records into the selected diagram without changing the design. */
export function diagramSnapshot(model, view) {
  const project = views[view.kind];
  if (!project) throw new Error('Choose a diagram view.');
  return project(model, view);
}

/** A nested scope may exist in only one of two designs, or disappear after a change. */
export function availableDiagramSnapshot(model, view) {
  if ((view.assembly && !model.assemblyLibrary?.some(item => item.id === view.assembly)) ||
      (view.kind === 'behavior' && !model.types.some(type => type.id === view.typeId)) ||
      (view.kind === 'connector' && !model.connectorTypes?.some(type => type.id === view.typeId))) return null;
  return diagramSnapshot(model, view);
}
