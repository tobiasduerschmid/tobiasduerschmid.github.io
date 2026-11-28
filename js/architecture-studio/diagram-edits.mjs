import { diagramScope, diagramSnapshot, diagramType } from './diagram-projection.mjs';
import { normalizeOutcomeMass } from './diagram-edit-utils.mjs';
import { diagramConnectorUpdate, removeDiagramConnector, removeMemberConnectorArms } from './diagram-connectors.mjs';
import { networkLinkId, updateNetworkSettings } from './diagram-network.mjs';
import {
  amendHostRoles, authoredScopes, changeHostId, connectorSiblings, memberConnections, renameConnection, renameDefinitionPort, renameMember,
  requireUnusedConnection, requireUnusedMember, requireUnusedPort,
} from './diagram-references.mjs';

const record = (rows, id) => rows.find(item => item.id === id);
const findEntry = (canvas, selection) => canvas[selection.kind === 'node' ? 'nodes' : 'edges'].find(item => item.id === selection.id);
const selected = (entry, id = entry.id) => ({ select: { kind: entry.from ? 'edge' : 'node', id } });
const referenced = label => new Error(`This ${label} is still in use. Update its references before removing it.`);

function replace(row, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete row[key];
    else Object.defineProperty(row, key, { value, enumerable: true, configurable: true, writable: true });
  }
}

function collectionWithout(rows, item) {
  return rows.filter(candidate => candidate !== item);
}

function updateConnection(model, scope, entry, patch) {
  const link = record(scope.connections, entry.record.id);
  const { order, ...fields } = patch;
  const previous = { id: link.id, from: link.from, delayMs: link.delayMs };
  replace(link, fields);
  const siblings = connectorSiblings(model, scope, link);
  if (link.mode === 'call' && siblings.length) throw new Error('A blocking call can have only one destination.');
  const changedSource = link.from !== previous.from;
  if (changedSource && siblings.some(item => item.mode !== link.mode)) {
    throw new Error('Choose the routing mode already used by the new source output.');
  }
  if (changedSource && link.mode === 'dispatch' && siblings.length && link.delayMs === previous.delayMs) link.delayMs = siblings[0].delayMs;
  for (const other of siblings) {
    if (link.mode !== 'dispatch' && other.weight !== undefined) throw new Error('Clear the other dispatch weights before changing this output’s routing mode.');
    other.mode = link.mode;
    if (link.mode === 'dispatch') other.delayMs = link.delayMs;
  }
  renameConnection(model, scope, previous.id, link.id);
  if (order !== undefined) {
    if (!Number.isInteger(order) || order < 1 || order > scope.connections.length) throw new Error('Choose an order within this scope’s connections.');
    scope.connections.splice(scope.connections.indexOf(link), 1);
    scope.connections.splice(order - 1, 0, link);
  }
  return selected(entry, `connection:${link.id}`);
}

function updateMember(model, scope, entry, patch) {
  const member = entry.record;
  if (patch.id !== undefined) renameMember(model, scope, member.id, patch.id);
  replace(member, patch);
  return selected(entry, `${entry.kind}:${member.id}`);
}

function updateAllocation(model, scope, entry, patch) {
  if (!Object.hasOwn(patch, 'host')) return selected(entry);
  const [kind, id] = entry.from.node.split(':');
  if (kind === 'instance') record(scope.instances, id).host = patch.host;
  else record(scope.assemblies, id).hosts[entry.record.role] = patch.host;
  return selected(entry);
}

function updateHost(model, scope, entry, patch) {
  const host = entry.record;
  if (patch.id !== undefined) changeHostId(model, scope, host.id, patch.id);
  if (entry.kind === 'host-role') return selected(entry, `host-role:${patch.id ?? host.id}`);
  replace(host, patch);
  return selected(entry, `host:${host.id}`);
}

function updateWorkload(model, entry, patch) {
  const stream = entry.record;
  const oldSchedule = stream.schedule;
  if (patch.id !== undefined && patch.id !== stream.id) {
    for (const { request } of model.tacticApplications ?? []) if (request.workloadId === stream.id) request.workloadId = patch.id;
  }
  replace(stream, patch);
  if (stream.schedule === 'once') stream.intervalMs = null;
  else if (oldSchedule === 'once' && stream.intervalMs === null) stream.intervalMs = 1000;
  return selected(entry, `${entry.kind}:${stream.id}`);
}

function updateAssembly(model, entry, patch) {
  const definition = entry.record;
  const { hostRoles, ...fields } = patch;
  if (hostRoles !== undefined) amendHostRoles(model, definition, hostRoles);
  if (patch.id !== undefined && patch.id !== definition.id) {
    for (const scope of authoredScopes(model)) {
      for (const occurrence of scope.assemblies ?? []) {
        if (occurrence.definition === definition.id) occurrence.definition = patch.id;
      }
    }
  }
  replace(definition, fields);
  return selected(entry, `assembly:${definition.id}`);
}

function stateReferences(type, before, after) {
  for (const handler of type.handlers) {
    if (handler.state === before) handler.state = after;
    for (const outcome of handler.outcomes) if (outcome.nextState === before) outcome.nextState = after;
  }
}

function typePortReferences(type, direction, before, after) {
  const source = direction === 'inputs';
  for (const handler of type.handlers) {
    if (source && handler.input === before) handler.input = after;
    for (const outcome of handler.outcomes) {
      if (source) {
        for (const timer of outcome.timers ?? []) if (timer.input === before) timer.input = after;
      } else outcome.emit = outcome.emit.map(output => output === before ? after : output);
    }
  }
  if (!source) for (const route of type.routes ?? []) if (route.output === before) route.output = after;
}

function updatePort(model, view, scope, entry, patch) {
  const inBehavior = view.kind === 'behavior';
  const direction = `${entry.kind}s`;
  const definition = inBehavior ? diagramType(model, view) : scope;
  const port = entry.record;
  if (patch.id !== undefined && patch.id !== port.id) {
    renameDefinitionPort(model, definition, direction, port.id, patch.id, !inBehavior);
    if (inBehavior) typePortReferences(definition, direction, port.id, patch.id);
  }
  replace(port, patch);
  return selected(entry, `${entry.kind}:${port.id}`);
}

function updateState(type, entry, patch) {
  const id = patch.id ?? entry.record.id;
  const before = entry.record.id;
  if (id !== before) {
    if (type.states.includes(id)) throw new Error('This component type already uses that state name.');
    type.states[type.states.indexOf(before)] = id;
    if (type.initialState === before) type.initialState = id;
    stateReferences(type, before, id);
  }
  if (patch.initial === true) type.initialState = id;
  if (patch.initial === false && type.initialState === id) throw new Error('Set another initial state before clearing this one.');
  return selected(entry, `state:${id}`);
}

function updateType(model, view, entry, patch) {
  const type = entry.record;
  const before = type.id;
  const { portRenames, ...fields } = patch;
  for (const direction of ['inputs', 'outputs']) {
    for (const [previous, next] of Object.entries(portRenames?.[direction] ?? {})) {
      renameDefinitionPort(model, type, direction, previous, next);
      typePortReferences(type, direction, previous, next);
    }
  }
  if (patch.id !== undefined && patch.id !== before) {
    for (const scope of authoredScopes(model)) {
      for (const instance of scope.instances) if (instance.type === before) instance.type = patch.id;
    }
  }
  replace(type, fields);
  return {
    ...selected(entry, `type:${type.id}`),
    ...(view.kind === 'behavior' && type.id !== before && { open: { ...view, typeId: type.id } }),
  };
}

function outcomeRow(type, id) {
  const [, handler, position, element] = id.split(':');
  const outcomes = type.handlers[handler].outcomes;
  return { outcomes, outcome: outcomes[position], position: Number(position), element: Number(element) };
}

function updateBehaviorEdge(type, entry, patch) {
  const { outcome, element } = outcomeRow(type, entry.id);
  if (entry.kind === 'emission') outcome.emit[element] = patch.output ?? outcome.emit[element];
  else replace(outcome, patch);
  return selected(entry);
}

function updateOutcome(type, entry, patch) {
  const { outcomes, outcome } = outcomeRow(type, entry.id);
  if (patch.probability !== undefined) normalizeOutcomeMass(outcomes, outcome, patch.probability);
  replace(outcome, patch);
  return selected(entry);
}

function updateNode({ model, view, scope, entry, patch }) {
  switch (entry.kind) {
    case 'network-link':
      replace(entry.record, patch);
      return selected(entry, networkLinkId(entry.record.id));
    case 'network-settings':
      updateNetworkSettings(model, patch);
      return selected(entry);
    case 'connector-type':
    case 'connector-attachment': return diagramConnectorUpdate(model, entry, patch);
    case 'connector-instance':
      if (patch.id !== undefined) renameMember(model, scope, entry.record.id, patch.id);
      return diagramConnectorUpdate(model, entry, patch);
    case 'connection': return updateConnection(model, scope, entry, patch);
    case 'allocation': return updateAllocation(model, scope, entry, patch);
    case 'instance': return updateMember(model, scope, entry, patch);
    case 'assembly': return view.kind === 'library' ? updateAssembly(model, entry, patch) : updateMember(model, scope, entry, patch);
    case 'host':
    case 'host-role': return updateHost(model, scope, entry, patch);
    case 'workload-target':
    case 'workload-completion':
    case 'workload': return updateWorkload(model, entry, patch);
    case 'input':
    case 'output': return updatePort(model, view, scope, entry, patch);
    case 'binding': {
      const direction = entry.id.split(':')[1];
      const changed = updatePort(model, view, scope, { ...entry, kind: direction }, patch);
      return selected(entry, `binding:${changed.select.id}`);
    }
    case 'type': return updateType(model, view, entry, patch);
    case 'state': return updateState(diagramType(model, view), entry, patch);
    case 'outcome':
    case 'alternative': return updateOutcome(diagramType(model, view), entry, patch);
    case 'emission':
    case 'state-change': return updateBehaviorEdge(diagramType(model, view), entry, patch);
    case 'route':
      replace(entry.record, patch);
      return selected(entry, `route:${entry.record.output}`);
    default:
      replace(entry.record, patch);
      return selected(entry);
  }
}

function removeType(model, type) {
  if (authoredScopes(model).some(scope => scope.instances.some(item => item.type === type.id))) throw referenced('component type');
  model.types = collectionWithout(model.types, type);
}

function removeAssembly(model, definition) {
  if (authoredScopes(model).some(scope => scope.assemblies?.some(item => item.definition === definition.id))) throw referenced('assembly definition');
  model.assemblyLibrary = collectionWithout(model.assemblyLibrary, definition);
}

function removeHost(model, host) {
  if (model.instances.some(item => item.host === host.id)
    || model.assemblies?.some(item => Object.values(item.hosts).includes(host.id))
    || model.networkLinks?.some(link => link.from === host.id || link.to === host.id)
    || model.tacticApplications?.some(({ request }) => request.replicas?.some(replica => replica.host === host.id))) throw referenced('host');
  model.hosts = collectionWithout(model.hosts, host);
}

function removeState(type, id) {
  if (type.handlers.some(handler => handler.state === id || handler.outcomes.some(outcome => outcome.nextState === id))) throw referenced('state');
  if (type.initialState === id && type.states.length > 1) throw new Error('Set a different initial state before removing this one.');
  type.states = type.states.filter(item => item !== id);
  if (type.initialState === id) delete type.initialState;
}

function removePort(model, view, scope, kind, port) {
  const inBehavior = view.kind === 'behavior';
  const direction = `${kind}s`;
  const definition = inBehavior ? diagramType(model, view) : scope;
  requireUnusedPort(model, definition, direction, port.id, !inBehavior);
  if (inBehavior) {
    const usedInput = kind === 'input' && definition.handlers.some(handler => handler.input === port.id
      || handler.outcomes.some(outcome => outcome.timers?.some(timer => timer.input === port.id)));
    const usedOutput = kind === 'output' && (definition.routes?.some(route => route.output === port.id)
      || definition.handlers.some(handler => handler.outcomes.some(outcome => outcome.emit.includes(port.id))));
    if (usedInput || usedOutput) throw referenced('port');
  }
  definition[direction] = collectionWithout(definition[direction], port);
}

function removeOutcome(type, id) {
  const { outcomes, position } = outcomeRow(type, id);
  if (outcomes.length === 1) throw new Error('A handler needs at least one outcome. Remove the handler or add another outcome first.');
  outcomes.splice(position, 1);
  normalizeOutcomeMass(outcomes);
}

function removeWorkloadAssertion(model, id) {
  const [, workload, index] = id.split(':');
  record(model.workloads, workload).assertions.splice(Number(index), 1);
}

function removeMember(model, scope, collection, member) {
  const incident = new Set(memberConnections(scope, member.id));
  for (const link of incident) requireUnusedConnection(model, scope, link.id);
  scope.connections = scope.connections.filter(link => !incident.has(link));
  removeMemberConnectorArms(scope, member.id);
  requireUnusedMember(model, scope, member.id);
  scope[collection] = collectionWithout(scope[collection], member);
}

function removeEntry({ model, view, scope, entry }) {
  const item = entry.record;
  const type = view.kind === 'behavior' ? diagramType(model, view) : null;
  switch (entry.kind) {
    case 'network-link': model.networkLinks = collectionWithout(model.networkLinks, item); break;
    case 'connector-type':
    case 'connector-attachment': removeDiagramConnector(model, scope, entry); break;
    case 'connector-instance':
      requireUnusedMember(model, scope, item.id);
      removeDiagramConnector(model, scope, entry);
      break;
    case 'type': removeType(model, item); break;
    case 'assembly': {
      if (view.kind === 'library') removeAssembly(model, item);
      else removeMember(model, scope, 'assemblies', item);
      break;
    }
    case 'instance':
      removeMember(model, scope, 'instances', item);
      break;
    case 'host': removeHost(model, item); break;
    case 'host-role': amendHostRoles(model, scope, scope.hostRoles.filter(id => id !== item.id)); break;
    case 'connection':
      requireUnusedConnection(model, scope, item.id);
      scope.connections = collectionWithout(scope.connections, item);
      break;
    case 'workload': {
      if (model.tacticApplications?.some(({ request }) => request.workloadId === item.id)) throw referenced('workload');
      model.workloads = collectionWithout(model.workloads, item);
      break;
    }
    case 'workload-assertion': removeWorkloadAssertion(model, entry.id); break;
    case 'input':
    case 'output': removePort(model, view, scope, entry.kind, item); break;
    case 'handler': type.handlers = collectionWithout(type.handlers, item); break;
    case 'outcome': removeOutcome(type, entry.id); break;
    case 'state': removeState(type, item.id); break;
    case 'route': type.routes = collectionWithout(type.routes, item); break;
    case 'emission': {
      const { outcome, element } = outcomeRow(type, entry.id);
      outcome.emit.splice(element, 1);
      break;
    }
    case 'timer': {
      const { outcome, element } = outcomeRow(type, entry.id);
      outcome.timers.splice(element, 1);
      break;
    }
    case 'state-change': delete outcomeRow(type, entry.id).outcome.nextState; break;
    default: throw new Error('This relationship is required. Reconnect it or remove the owning element.');
  }
}

function editableDraft(model, view, selection) {
  const next = structuredClone(model);
  const entry = findEntry(diagramSnapshot(next, view), selection);
  if (!entry) throw new Error('Select an element or relationship in this diagram.');
  if (entry.readOnly) throw new Error('Change the initial state from the state’s properties.');
  return { model: next, view, scope: diagramScope(next, view), entry };
}

/** Patch the selected authored record, preserving fields and relevant model references. */
export function diagramUpdate(model, view, selection, patch) {
  const draft = editableDraft(model, view, selection);
  return { model: draft.model, ...updateNode({ ...draft, patch: structuredClone(patch) }) };
}

/** Remove the selected authored record only when its remaining references will still be valid. */
export function diagramRemove(model, view, selection) {
  const draft = editableDraft(model, view, selection);
  removeEntry(draft);
  return { model: draft.model };
}
