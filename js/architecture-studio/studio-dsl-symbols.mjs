import { eventTypeOrder, namedConnectorProtocols, routingLibrary, styleProfiles } from './analysis.mjs';
import { eventsMeet } from './diagram-port-contract.mjs';
import { implicitSiteId } from './network-profiles.mjs';
import { keyword } from './studio-dsl-schema.mjs';

const value = (note, index = 0) => {
  const token = note?.args[index];
  return token && !token.incomplete && typeof token.value === 'string' ? token.value : undefined;
};

const is = (note, name) => keyword(note?.name?.value, name);
const children = (note, name) => note?.body.filter(child => is(child, name)) ?? [];
const child = (note, name) => children(note, name)[0];
const ids = (note, name) => children(note, name).map(entry => value(entry)).filter(Boolean);
const byId = (items = []) => new Map(items.filter(item => item.id).map(item => [item.id, item]));

function enclosing(node, ...names) {
  for (let current = node; current; current = current.parent) {
    if (names.some(name => is(current, name))) return current;
  }
}

function portsOf(note, statement, direction) {
  return children(note, statement).filter(port => keyword(value(port, 1), direction))
    .map(port => ({ id: value(port), event: value(port, 2) })).filter(port => port.id && port.event);
}

function componentType(note) {
  return {
    id: value(note), inputs: portsOf(note, 'Port', 'Input'), outputs: portsOf(note, 'Port', 'Output'),
    states: ids(note, 'State'),
    handlers: children(note, 'On').map(handler => ({ requestClass: value(child(handler, 'RequestClass')) })),
  };
}

function readAttachments(note) {
  return children(note, 'Attachment').map(attachment => ({
    endpoint: value(attachment), role: value(attachment, 2), note: attachment,
  }));
}

function readStructure(note) {
  const direct = readAttachments(note);
  const connectors = children(note, 'Connector').flatMap(connector => {
    const id = value(connector);
    if (!id) return [];
    const attachments = [...readAttachments(connector), ...direct.filter(entry => entry.role?.split('.')[0] === id)];
    return [{ id, type: value(connector, 2), mode: value(child(connector, 'Mode')), attachments }];
  });
  return {
    id: value(note),
    hostRoles: ids(note, 'HostRole'),
    inputs: portsOf(note, 'Boundary', 'Input'), outputs: portsOf(note, 'Boundary', 'Output'),
    instances: children(note, 'Component').map(member => ({ id: value(member), type: value(member, 2) })).filter(member => member.id),
    assemblies: children(note, 'Assembly').map(member => ({ id: value(member), definition: value(member, 2) })).filter(member => member.id),
    connections: connectors.filter(connector => connector.type === undefined).map(link => ({
      ...link,
      from: link.attachments.find(attachment => attachment.role === `${link.id}.source`)?.endpoint,
      to: link.attachments.find(attachment => attachment.role === `${link.id}.destination`)?.endpoint,
    })),
    connectorInstances: connectors.filter(connector => connector.type !== undefined),
  };
}

const names = tokens => tokens.filter(token => !token.incomplete && (token.kind === 'word' || token.kind === 'string')).map(token => token.value);

/** `Event X Is A, B;`: the declared type and its parents. */
function eventDeclaration(note) {
  const [id, is, ...parents] = names(note.args);
  return { id, parents: keyword(is, 'Is') ? parents : [] };
}

function connectorType(note) {
  return {
    id: value(note),
    roles: children(note, 'Role').map(role => ({
      id: value(role), direction: value(role, 1)?.toLowerCase(), event: value(role, 2),
    })).filter(role => role.id && role.event),
  };
}

function modelSymbols(model, root) {
  const note = root.body[0];
  const system = is(note, 'System') ? note : undefined;
  const library = is(note, 'Library') ? note : child(system, 'Library');
  const deployment = is(note, 'Deployment') ? note : child(system, 'Deployment');
  const workloads = is(note, 'Workloads') ? note : child(system, 'Workloads');
  const rootScope = system ? readStructure(system) : model;
  const types = byId(library ? children(library, 'ComponentType').map(componentType) : model.types);
  const definitions = byId(library ? children(library, 'Representation').map(readStructure) : model.assemblyLibrary);
  const connectorTypes = byId(library ? children(library, 'ConnectorType').map(connectorType) : model.connectorTypes);
  if (is(note, 'Behavior') && value(note)) types.set(value(note), componentType(note));
  if (is(note, 'Representation') && value(note)) definitions.set(value(note), readStructure(note));
  const eventTypes = library ? children(library, 'Event').map(eventDeclaration).filter(declaration => declaration.id) : model.eventTypes;
  return {
    types, definitions, connectorTypes, rootScope, eventTypes,
    hosts: deployment && value(deployment) === undefined ? ids(deployment, 'Host') : model.hosts.map(host => host.id),
    sites: [...new Set([implicitSiteId, ...(deployment && value(deployment) === undefined ? ids(deployment, 'Site')
      : (model.sites ?? []).map(site => site.id))])],
    workloads: workloads ? children(workloads, 'Workload').map(entry => ({
      id: value(entry), requestClass: value(child(entry, 'RequestClass')),
    })) : model.workloads,
  };
}

function endpoints(scope, { types, definitions }) {
  const ports = new Map();
  for (const member of [...scope.instances, ...scope.assemblies ?? []]) {
    const signature = member.type !== undefined ? types.get(member.type) : definitions.get(member.definition);
    for (const [direction, key] of [['input', 'inputs'], ['output', 'outputs']]) {
      for (const port of signature?.[key] ?? []) {
        ports.set(`${member.id}.${port.id}`, { direction, event: port.event, member });
      }
    }
  }
  return ports;
}

function pathRecords(catalog) {
  const result = [];
  function visit(scope, path, entered) {
    for (const entry of scope.instances) result.push({ path, entry, kind: 'instance' });
    for (const entry of scope.connections) result.push({ path, entry, kind: 'connection' });
    for (const entry of scope.assemblies ?? []) {
      result.push({ path, entry, kind: 'occurrence' });
      const definition = catalog.definitions.get(entry.definition);
      if (!definition || entered.has(definition.id) || result.length >= 1500) continue;
      visit(definition, [...path, entry.id], new Set([...entered, definition.id]));
    }
  }
  visit(catalog.rootScope, [], new Set());
  return result;
}

const qualified = (path, id) => [...path, id].join('/');
const options = (names, detail) => [...new Set(names.filter(Boolean))].map(label => ({ label, detail }));
/** The ports of `direction` that can meet an end carrying `event` (any port when no event is given), by the order. */
const portOptions = (ports, direction, event, order) => [...ports].flatMap(([label, port]) => (
  (!direction || port.direction === direction) && (!event || eventsMeet(order, port.direction, event, port.event))
    ? [{ label, detail: `${port.direction === 'input' ? 'Input' : 'Output'} · ${port.event}` }] : []
));

function attachmentCandidates(scope, ports, node, parent, completingRole, connectorTypes, order) {
  const endpoint = value(node);
  const role = value(node, 2);
  const inConnector = is(parent, 'Connector');
  const connectorId = inConnector ? value(parent) : role?.split('.')[0];
  const namedConnectors = (scope.connectorInstances ?? []).filter(item => !inConnector || item.id === connectorId);
  const namedScopes = namedConnectors.flatMap(instance => (connectorTypes.get(instance.type)?.roles ?? []).map(definition => ({
    label: `${instance.id}.${definition.id}`, direction: definition.direction === 'input' ? 'output' : 'input', event: definition.event,
  })));
  const roleDirection = side => side === 'source' ? 'output' : 'input';
  const opposite = side => side === 'source' ? 'destination' : 'source';
  const roleSide = endpointDirection => endpointDirection === 'output' ? 'source' : 'destination';
  const oppositePort = (connector, side) => ports.get(side === 'source' ? connector.to : connector.from);
  const isTaken = (connector, side) => connector.attachments?.some(attachment =>
    attachment.note !== node && attachment.role === `${connector.id}.${side}`);
  const connector = scope.connections.find(link => link.id === connectorId);
  if (!completingRole) {
    const knownRole = namedScopes.find(candidate => candidate.label === role);
    if (knownRole) return portOptions(ports, knownRole.direction, knownRole.event, order);
    const explicitSide = role?.split('.')[1];
    const available = ['source', 'destination'].filter(side => !isTaken(connector ?? {}, side));
    const side = ['source', 'destination'].includes(explicitSide) ? explicitSide :
      (connector && available.length === 1 ? available[0] : undefined);
    return portOptions(ports, side && roleDirection(side), connector && side && oppositePort(connector, side)?.event, order);
  }
  const known = ports.get(endpoint);
  const namedOptions = namedScopes.filter(candidate => !known
    || (known.direction === candidate.direction && eventsMeet(order, candidate.direction, candidate.event, known.event)))
    .map(candidate => ({ label: candidate.label, detail: `Connector role · ${candidate.event}` }));
  const legacyOptions = (inConnector ? [connector].filter(Boolean) : scope.connections).flatMap(link =>
    (known ? [roleSide(known.direction)] : ['source', 'destination']).flatMap(side => {
      const peer = oppositePort(link, side);
      return !isTaken(link, side) && (!known || !peer || eventsMeet(order, known.direction, peer.event, known.event))
        ? options([`${link.id}.${side}`], `Connector ${side}`) : [];
    }));
  return [...namedOptions, ...legacyOptions];
}

/** The event type order of the draft's declarations, component types, assemblies and connector types. */
function catalogOrder({ types, definitions, connectorTypes, eventTypes }) {
  return eventTypeOrder({
    eventTypes, types: [...types.values()], assemblyLibrary: [...definitions.values()], connectorTypes: [...connectorTypes.values()],
  });
}

/**
 * The event types valid where `node` names one: a send offers the output's subtypes, a rule guard the types that can
 * occur together with the input's, a mix the target's type and its subtypes, an output filter the types that can occur
 * at the output, and a parent any type that would not make a cycle.
 */
function eventTypeChoices(catalog, local, node, parent, rootPorts, order) {
  const portEvent = (ports, id) => ports?.find(port => port.id === id)?.event;
  const atOutput = endpoint => {
    const event = rootPorts().get(endpoint)?.event;
    return event === undefined ? order.types : order.types.filter(type => order.canOccurTogether(type, event));
  };
  if (is(node, 'Emit')) {
    const event = portEvent(local?.outputs, value(node));
    return event === undefined ? order.types : order.subtypes(event);
  }
  if (is(node, 'Is')) {
    const event = portEvent(local?.inputs, value(parent));
    return event === undefined ? order.types : order.types.filter(type => order.canOccurTogether(type, event));
  }
  if (is(node, 'Mix')) {
    const event = rootPorts().get(value(child(parent, 'Target')))?.event;
    return event === undefined ? order.types : [event, ...order.subtypes(event)];
  }
  if (is(node, 'Completion')) return atOutput(value(node));
  if (is(node, 'Observe')) return atOutput(value(node, 2));
  if (is(node, 'Event')) {
    const declared = value(node);
    return order.types.filter(type => !declared || !order.isA(type, declared));
  }
  return order.types;
}

function routeNames(policy, operation, position) {
  return children(policy, 'Step').concat(children(policy, 'OnChoose'), children(policy, 'OnSettle'))
    .filter(note => keyword(value(note), operation)).map(note => value(note, position));
}

/** Resolve the declared symbols that make sense in this grammar position. */
export function visibleDslSymbols({ model, view, root, parent, node }) {
  let catalog;
  let rootPorts;
  let scopePorts;
  let paths;
  let order;
  return domain => {
    catalog ??= modelSymbols(model, root);
    const { types, definitions, connectorTypes, hosts, sites, workloads, rootScope } = catalog;
    const representation = enclosing(parent, 'Representation');
    const assembly = value(representation) ?? view.assembly;
    const scope = definitions.get(assembly) ?? rootScope;
    const behavior = enclosing(parent, 'Behavior', 'ComponentType');
    const local = types.get(value(behavior) ?? view.typeId);
    const style = enclosing(parent, 'Style');
    const stylePath = value(child(style, 'InAssembly'));
    const policy = enclosing(parent, 'Policy');
    const events = () => (order ??= catalogOrder(catalog));
    const pathNames = (kind, accept = () => true) => (paths ??= pathRecords(catalog))
      .filter(record => record.kind === kind && accept(record.entry, record.path)).map(record => qualified(record.path, record.entry.id));

    switch (domain) {
      case 'componentType': return options([...types.keys()], 'Component type');
      case 'connectorType': return options([...connectorTypes.keys()], 'Connector type');
      case 'representation': return options([...definitions.keys()], 'Representation');
      case 'physicalHost': return options(hosts, 'Host');
      case 'networkDestination': return options(hosts.filter(host => host !== value(child(parent, 'From'))), 'Host');
      case 'site': return options(sites, 'Site');
      case 'siteDestination': return options(sites.filter(site => site !== value(child(parent, 'From'))), 'Site');
      case 'host': {
        const deployment = enclosing(parent, 'Deployment');
        const roles = deployment && value(deployment) !== undefined ? ids(deployment, 'HostRole') : scope.hostRoles;
        return assembly ? options(roles ?? [], 'Host role') : options(hosts, 'Host');
      }
      case 'instance': return options(scope.instances.map(instance => instance.id), 'Instance');
      case 'workload': return options(workloads.map(workload => workload.id), 'Workload');
      case 'localInput': return options(local?.inputs.map(port => port.id) ?? [], 'Input port');
      case 'localOutput': return options(local?.outputs.map(port => port.id) ?? [], 'Output port');
      case 'state': return options(local?.states ?? [], 'State');
      case 'event': return options([...(catalog.eventTypes ?? []).map(declaration => declaration.id),
        ...[...types.values(), ...definitions.values()].flatMap(type => [...type.inputs, ...type.outputs].map(port => port.event))], 'Event type');
      case 'eventType': return options(eventTypeChoices(catalog, local, node, parent, () => rootPorts ??= endpoints(rootScope, catalog), events()), 'Event type');
      case 'requestClass': return options([...workloads.map(workload => workload.requestClass),
        ...[...types.values()].flatMap(type => type.handlers.map(handler => handler.requestClass))], 'Request class');
      case 'inputEndpoint': return portOptions(rootPorts ??= endpoints(rootScope, catalog), 'input');
      case 'outputEndpoint': return portOptions(rootPorts ??= endpoints(rootScope, catalog), 'output');
      case 'boundaryInput': return portOptions(scopePorts ??= endpoints(scope, catalog), 'input', value(node, 2), events());
      case 'boundaryOutput': return portOptions(scopePorts ??= endpoints(scope, catalog), 'output', value(node, 2), events());
      case 'attachmentEndpoint':
      case 'connectorRole': return attachmentCandidates(scope, scopePorts ??= endpoints(scope, catalog), node, parent, domain === 'connectorRole', connectorTypes, events());
      case 'assemblyHostRole': {
        const definition = definitions.get(value(enclosing(parent, 'Assembly'), 2));
        return options(definition?.hostRoles ?? [], 'Host role');
      }
      case 'memberHostRole': return options((scope.assemblies ?? []).flatMap(member =>
        (definitions.get(member.definition)?.hostRoles ?? []).map(role => `${member.id}.${role}`)), 'Assembly host role');
      case 'connectorProtocol': return options(Object.keys(namedConnectorProtocols), 'Connector protocol');
      case 'policy': return options(Object.keys(routingLibrary), 'Routing policy');
      case 'routeDestination': {
        const route = enclosing(parent, 'Route');
        const destinations = [rootScope, ...definitions.values()].flatMap(owner => {
          const members = new Set(owner.instances.filter(member => member.type === local?.id).map(member => member.id));
          return owner.connections.filter(link => link.mode?.toLowerCase() === 'dispatch' &&
            members.has(link.from?.split('.')[0]) && link.from.split('.')[1] === value(route)).map(link => link.to);
        });
        return options(destinations, 'Dispatch destination');
      }
      case 'cursor': return options([...routeNames(policy, 'Rotate', 1), ...routeNames(policy, 'Advance', 1)], 'Cursor');
      case 'ledger': return options([...routeNames(policy, 'Minimize', 3),
        ...routeNames(policy, 'Reserve', 1), ...routeNames(policy, 'Release', 1)], 'Ledger');
      case 'styleProfile': return options(Object.keys(styleProfiles), 'Style profile');
      case 'styleRole': return options(Object.keys(styleProfiles[value(style, 2)]?.roles ?? {}), 'Style role');
      case 'occurrencePath': return options(pathNames('occurrence'), 'Assembly occurrence');
      case 'instancePath': return options(pathNames('instance'), 'Execution instance');
      case 'styleMember': {
        const at = stylePath?.split('/') ?? [];
        const inScope = (_entry, path) => path.join('/') === at.join('/');
        return options([...pathNames('instance', inScope), ...pathNames('occurrence', inScope)]
          .map(path => path.split('/').at(-1)), 'Scoped member');
      }
      case 'callPath': return options(pathNames('connection', link => link.mode === 'call'), 'Blocking connection');
      case 'ingressPath': {
        const instance = value(child(enclosing(parent, 'Tactic'), 'Instance'));
        return options(pathNames('connection', (link, path) => (!instance || link.to &&
          qualified(path, link.to.split('.')[0]) === instance) && link.mode !== 'call'), 'Ingress connection');
      }
      default: return [];
    }
  };
}
