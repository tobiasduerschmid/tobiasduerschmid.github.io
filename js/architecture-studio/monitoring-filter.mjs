// The Availability view (spec section 6). The Architecture diagram of a scope shows what the design does; the
// Availability diagram of the same scope adds what keeps it available: the watchdogs, their monitoring connectors with
// their lines, and the monitoring ports. Both read the same records and the same saved positions. This module is pure:
// it names the view, removes monitoring from a projected topology graph, and tells which locations only Availability
// shows, so that whatever leads to one can open that view.
import { isMonitoringKind } from './analysis.mjs';

const concern = 'availability';

const typeOf = (model, instance) => model.types.find(type => type.id === instance?.type);
/** Whether the instance is a watchdog: its type has a Watch. */
export const isWatchdog = (model, instance) => Boolean(typeOf(model, instance)?.watch);
/** Whether the connector instance is of a monitoring kind (Ping/echo or Heartbeat), which belongs to a watchdog. */
export const isMonitoringConnector = (model, connector) =>
  isMonitoringKind(model.connectorTypes?.find(type => type.id === connector?.type)?.kind);
const memberOf = address => address?.split('.')[0];

/** Whether the view is a topology diagram that shows availability: the Availability view of its scope. */
export function isAvailabilityView(view) {
  return view?.kind === 'topology' && view.concern === concern;
}

/** The Availability view of the topology view's scope; any other view is returned as it is. */
export function availabilityViewOf(view) {
  return view.kind === 'topology' ? { ...view, concern } : view;
}

/** Whether the scope, the design or an assembly definition, has a watchdog or a monitoring connector. */
export function hasMonitoring(model, scope) {
  return scope.instances.some(instance => isWatchdog(model, instance))
    || (scope.connectorInstances ?? []).some(connector => isMonitoringConnector(model, connector));
}

/**
 * The ports monitoring gave component types, as `type.port` keys: every port that an occurrence of the type, in any
 * scope, attaches to a monitoring connector, and every output that carries a Heartbeat routine. A type's ports are on
 * every occurrence, so a replica or another occurrence of a watched type has them too. A port that merely carries an
 * event named Ping, Echo or Heartbeat is not one.
 */
function monitoringPortKeys(model) {
  const keys = new Set(model.types.flatMap(type => (type.heartbeats ?? []).map(routine => `${type.id}.${routine.output}`)));
  for (const scope of [model, ...(model.assemblyLibrary ?? [])]) {
    for (const connector of (scope.connectorInstances ?? []).filter(item => isMonitoringConnector(model, item))) {
      for (const { endpoint } of connector.attachments) {
        const [member, port] = endpoint.split('.');
        const instance = scope.instances.find(item => item.id === member);
        if (instance) keys.add(`${instance.type}.${port}`);
      }
    }
  }
  return keys;
}

/** Whether monitoring gave the component type this port (`monitoringPortKeys`), whatever else uses it. */
export function isMonitoringTypePort(model, typeId, portId) {
  return monitoringPortKeys(model).has(`${typeId}.${portId}`);
}

/** The graph nodes only the Availability view shows: watchdog cards and monitoring connector boxes. */
function isMonitoringNode(model, item) {
  return (item.kind === 'instance' && isWatchdog(model, item.record))
    || (item.kind === 'connector-instance' && isMonitoringConnector(model, item.record));
}

/**
 * A copy of a topology graph without watchdog cards, monitoring connectors, the lines that end at them, and the
 * monitoring ports (`monitoringPortKeys`) that no remaining line uses. Everything else, including the order of nodes
 * and edges, is kept. A graph without monitoring is returned as it is.
 */
export function withoutMonitoring(graph, model) {
  const hidden = new Set(graph.nodes.filter(item => isMonitoringNode(model, item)).map(item => item.id));
  const monitoringPorts = monitoringPortKeys(model);
  const hasMonitoringPort = item => item.kind === 'instance' && item.ports.some(port => monitoringPorts.has(`${item.record.type}.${port.id}`));
  if (!hidden.size && !graph.nodes.some(hasMonitoringPort)) return graph;
  const edges = graph.edges.filter(edge => !hidden.has(edge.from.node) && !hidden.has(edge.to.node));
  const used = new Set(edges.flatMap(edge => [edge.from, edge.to]).map(end => JSON.stringify([end.node, end.port])));
  const nodes = graph.nodes.filter(item => !hidden.has(item.id)).map(item => (hasMonitoringPort(item)
    ? { ...item, ports: item.ports.filter(port => !monitoringPorts.has(`${item.record.type}.${port.id}`) || used.has(JSON.stringify([item.id, port.id]))) }
    : item));
  return { ...graph, nodes, edges };
}

/**
 * The Availability graph with its focus on availability: the topology `graph` the view draws and `architecture`, the
 * same scope without monitoring (withoutMonitoring). A line that touches no watchdog or monitoring connector is
 * `muted` (drawn quietly), and a port of the work that carries no availability line and that monitoring did not give
 * its type is `quiet` (drawn without its name and event type, which stay in its accessible name). Watchdogs, monitoring
 * connectors, their lines and the ports they use keep everything and are marked `availability` (they glow).
 */
export function availabilityFocus(graph, architecture, model) {
  const work = new Set(architecture.nodes.map(item => item.id));
  const watching = id => !work.has(id);
  const availabilityLine = edge => watching(edge.from.node) || watching(edge.to.node);
  const ends = new Set(graph.edges.filter(availabilityLine).flatMap(edge => [edge.from, edge.to])
    .map(end => JSON.stringify([end.node, end.port])));
  const monitoringPorts = monitoringPortKeys(model);
  const kept = (item, port) => ends.has(JSON.stringify([item.id, port.id]))
    || (item.kind === 'instance' && monitoringPorts.has(`${item.record.type}.${port.id}`));
  // What availability adds glows: the watchdogs and monitoring connectors, their lines, and the ports those lines use.
  const glowing = port => ({ ...port, availability: true });
  return {
    ...graph,
    nodes: graph.nodes.map(item => {
      if (watching(item.id)) return { ...item, availability: true, ports: (item.ports ?? []).map(glowing) };
      if (!item.ports?.length) return item;
      return { ...item, ports: item.ports.map(port => (kept(item, port) ? glowing(port) : { ...port, quiet: true })) };
    }),
    edges: graph.edges.map(edge => (availabilityLine(edge) ? { ...edge, availability: true } : { ...edge, muted: true })),
  };
}

/** Whether a member port is one monitoring gave its type, and no line of the work uses it. */
function isMonitoringPortOf(model, scope, instance, portId) {
  if (!monitoringPortKeys(model).has(`${instance.type}.${portId}`)) return false;
  const address = `${instance.id}.${portId}`;
  const workAddresses = [
    ...scope.connections.flatMap(link => [link.from, link.to]),
    ...(scope.inputs ?? []).map(boundary => boundary.to), ...(scope.outputs ?? []).map(boundary => boundary.from),
    ...(scope.connectorInstances ?? []).filter(connector => !isMonitoringConnector(model, connector))
      .flatMap(connector => connector.attachments.map(arm => arm.endpoint)),
  ];
  return !workAddresses.includes(address);
}

/** Whether the line `kind:id` of the scope ends at a watchdog or belongs to a monitoring connector. */
function isMonitoringEdge(model, scope, id) {
  const [kind, ...rest] = id.split(':');
  if (kind === 'connector-attachment') {
    const connector = (scope.connectorInstances ?? []).find(item => item.id === rest.slice(0, -1).join(':'));
    return isMonitoringConnector(model, connector);
  }
  const watchdogAt = address => isWatchdog(model, scope.instances.find(item => item.id === memberOf(address)));
  if (kind === 'connection') {
    const link = scope.connections.find(item => item.id === rest.join(':'));
    return Boolean(link) && (watchdogAt(link.from) || watchdogAt(link.to));
  }
  if (kind === 'binding') {
    const boundary = [...(scope.inputs ?? []), ...(scope.outputs ?? [])].find(item => item.id === rest.join(':'));
    return Boolean(boundary) && watchdogAt(boundary.to ?? boundary.from);
  }
  return false;
}

/**
 * Whether a diagram location `{ kind: 'node' | 'edge', id, port? }` in the scope is one the Architecture view does not
 * show: a watchdog, a monitoring connector, one of their lines, or a monitoring port of a component.
 */
export function isMonitoringElement(model, scope, target) {
  if (!target?.id) return false;
  if (target.kind === 'edge') return isMonitoringEdge(model, scope, target.id);
  const [kind, ...rest] = target.id.split(':');
  const id = rest.join(':');
  if (kind === 'connector-instance') return isMonitoringConnector(model, (scope.connectorInstances ?? []).find(item => item.id === id));
  if (kind !== 'instance') return false;
  const instance = scope.instances.find(item => item.id === id);
  if (!instance) return false;
  return isWatchdog(model, instance) || (target.port !== undefined && isMonitoringPortOf(model, scope, instance, target.port));
}

/**
 * The location `{ view, kind, id, port? }` as a diagram shows it: a watchdog, a monitoring connector, one of their
 * lines or a monitoring port is shown in the Availability view of its scope, not in the Architecture view; any other
 * location, and one whose scope no longer exists, is returned as it is.
 */
export function shownLocation(model, target) {
  const { view } = target;
  if (view.kind !== 'topology' || isAvailabilityView(view)) return target;
  const scope = view.assembly === undefined ? model : model.assemblyLibrary?.find(item => item.id === view.assembly);
  return scope && isMonitoringElement(model, scope, target) ? { ...target, view: availabilityViewOf(view) } : target;
}
