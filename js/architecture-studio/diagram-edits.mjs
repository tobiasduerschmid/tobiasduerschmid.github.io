import { diagramScope, diagramSnapshot, diagramType } from './diagram-projection.mjs';
import { moveReplica, normalizeOutcomeMass, removeSend, renameSentOutput, setSentType } from './diagram-edit-utils.mjs';
import { defaultSizeClass } from './network-profiles.mjs';
import { eventTypeOrder, resolvedEventSizes } from './analysis.mjs';
import { removeEventType, renameEventType, setEventTypeParents, setEventTypeSize } from './event-type-edits.mjs';
import { diagramConnectorUpdate, removeDiagramConnector, removeMemberConnectorArms } from './diagram-connectors.mjs';
import { connectorChoiceOf } from './connector-catalog.mjs';
import { convertConnector } from './connector-conversion.mjs';
import {
  customizeConnectorCopy, customizeConnectorType, removeConnectorElement, setConnectorElement, slotOf,
} from './connector-composition.mjs';
import { connectorView } from './diagram-connector-view.mjs';
import {
  removeMonitoringAttachment, removeWatchdogConnector, typePortAttached, unwatchComponent, watchComponent, watchdogsOf,
} from './watch-edits.mjs';
import {
  networkLinkId, placeHostInSite, removeSite, removeSiteLink, siteLinkEdgeId, updateNetworkSettings, updateSite,
} from './diagram-network.mjs';
import {
  amendHostRoles, authoredScopes, changeHostId, connectorSiblings, memberConnections, renameConnection, renameDefinitionPort, renameMember,
  requireUnusedConnection, requireUnusedMember, requireUnusedPort, updateWorkloadReferences,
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

/**
 * A component's life cycle as stored: a mean time to failure of never and a startup time of 0 ms are the defaults, kept
 * as absent fields so a design that does not use them stays as it was.
 */
function lifecycleFields({ mttfMs, startupMs, ...fields }) {
  return {
    ...fields,
    ...(mttfMs !== undefined && { mttfMs: mttfMs ?? undefined }),
    ...(startupMs !== undefined && { startupMs: startupMs || undefined }),
  };
}

function updateMember(model, scope, entry, patch) {
  const member = entry.record;
  const { watch, ...rest } = patch;
  const fields = lifecycleFields(rest);
  // A watchdog's interval, timeout and reaction belong to its type's Watch, the only place they are stored.
  if (watch) Object.assign(record(model.types, member.type).watch, watch);
  if (fields.id !== undefined) renameMember(model, scope, member.id, fields.id);
  replace(member, fields);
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
  const { site, ...fields } = patch;
  if (fields.id !== undefined) changeHostId(model, scope, host.id, fields.id);
  if (entry.kind === 'host-role') return selected(entry, `host-role:${fields.id ?? host.id}`);
  replace(host, fields);
  if (site !== undefined) placeHostInSite(host, site);
  return selected(entry, `host:${host.id}`);
}

function updateWorkload(model, entry, { milestoneRenames, ...patch }) {
  const stream = entry.record;
  const oldSchedule = stream.schedule;
  updateWorkloadReferences(model, stream.id, patch.id ?? stream.id, milestoneRenames);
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
      } else renameSentOutput(outcome, before, after);
    }
  }
  if (!source) for (const route of type.routes ?? []) if (route.output === before) route.output = after;
}

/**
 * A size is recorded only when it differs from what the event type already sends, its own size or the one it inherits,
 * so unchanged documents keep their shape.
 */
function setPayloadSize(model, event, bytes) {
  const sends = resolvedEventSizes(model, eventTypeOrder(model)).sizes[event] ?? defaultSizeClass.bytes;
  if (bytes === sends) return;
  model.eventSizes = { ...model.eventSizes, [event]: bytes };
}

function updatePort(model, view, scope, entry, patch) {
  const inBehavior = view.kind === 'behavior';
  const direction = `${entry.kind}s`;
  const definition = inBehavior ? diagramType(model, view) : scope;
  const port = entry.record;
  const { payloadBytes, ...fields } = patch;
  if (fields.id !== undefined && fields.id !== port.id) {
    renameDefinitionPort(model, definition, direction, port.id, fields.id, !inBehavior);
    if (inBehavior) typePortReferences(definition, direction, port.id, fields.id);
  }
  replace(port, fields);
  if (payloadBytes != null) setPayloadSize(model, port.event, payloadBytes);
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

/** Add a copy of a type's ports and behavior under the name {id}Copy, numbered when that name is taken. */
function duplicateType(model, type) {
  const taken = new Set(model.types.map(item => item.id));
  const base = `${type.id.slice(0, 34)}Copy`;
  let id = base;
  for (let suffix = 2; taken.has(id); suffix += 1) id = `${base}${suffix}`;
  model.types.splice(model.types.indexOf(type) + 1, 0, { ...structuredClone(type), id });
  return { select: { kind: 'node', id: `type:${id}` } };
}

function updateType(model, view, entry, patch) {
  const type = entry.record;
  if (patch.duplicate) return duplicateType(model, type);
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

/** Customize a type in place, or patch it; a type renamed in its own connector view reopens under its new name. */
function updateConnectorDefinition(model, view, entry, patch) {
  if (patch.customize) {
    customizeConnectorType(entry.record);
    return { ...selected(entry), notice: `${entry.record.id} now has its own elements. Add, remove or change them here.` };
  }
  const before = entry.record.id;
  const result = diagramConnectorUpdate(model, entry, patch);
  const renamed = view.kind === 'connector' && entry.record.id !== before;
  return { ...result, ...(renamed && { open: connectorView(entry.record.id) }) };
}

/** Give a placed connector a customized copy of its type, and open the copy. */
function customizeCopy(model, entry) {
  const shared = entry.record.type;
  const copy = customizeConnectorCopy(model, entry.record);
  return {
    ...selected(entry), open: connectorView(copy.id),
    notice: `${entry.record.id} now uses ${copy.id}, a copy of ${shared} with its own elements. Add, remove or change them here.`,
  };
}

function outcomeRow(type, id) {
  const [, handler, position, element] = id.split(':');
  const outcomes = type.handlers[handler].outcomes;
  return { outcomes, outcome: outcomes[position], position: Number(position), element: Number(element) };
}

/**
 * An emission's patch: `output` moves the send to another output (a type stated for the old one stays with it), and
 * `as` states the event type it sends, or clears it with `undefined`.
 */
function updateEmission(outcome, element, patch) {
  const before = outcome.emit[element];
  const output = patch.output ?? before;
  if (output !== before) {
    outcome.emit[element] = output;
    if (!outcome.emit.includes(before)) setSentType(outcome, before, undefined);
  }
  if (Object.hasOwn(patch, 'as')) setSentType(outcome, output, patch.as);
}

function updateBehaviorEdge(type, entry, patch) {
  const { outcome, element } = outcomeRow(type, entry.id);
  if (entry.kind === 'emission') updateEmission(outcome, element, patch);
  else replace(outcome, patch);
  return selected(entry);
}

function updateOutcome(type, entry, patch) {
  const { outcomes, outcome } = outcomeRow(type, entry.id);
  if (patch.probability !== undefined) normalizeOutcomeMass(outcomes, outcome, patch.probability);
  replace(outcome, patch);
  return selected(entry);
}

/**
 * An event type's patch: `id` renames it everywhere, `parents` replaces its parents, and `payloadBytes` sets its own size
 * (null: it inherits again).
 */
function updateEventType(model, entry, { id, parents, payloadBytes }) {
  const type = entry.record.id;
  if (parents !== undefined) setEventTypeParents(model, type, parents);
  if (payloadBytes !== undefined) setEventTypeSize(model, type, payloadBytes);
  if (id !== undefined) renameEventType(model, type, id);
  return selected(entry, `event-type:${id ?? type}`);
}

function updateNode({ model, view, scope, entry, patch }) {
  switch (entry.kind) {
    case 'event-type': return updateEventType(model, entry, patch);
    case 'network-link':
      replace(entry.record, patch);
      return selected(entry, networkLinkId(entry.record.id));
    case 'network-settings':
      updateNetworkSettings(model, patch);
      return selected(entry);
    case 'site': return { select: { kind: 'node', id: updateSite(model, entry.record.id, patch) } };
    case 'site-link':
      replace(entry.record, patch);
      return selected(entry, siteLinkEdgeId(entry.record.id));
    case 'connector-type': return updateConnectorDefinition(model, view, entry, patch);
    case 'connector-attachment': return diagramConnectorUpdate(model, entry, patch);
    case 'connector-instance':
      if (patch.customize) return customizeCopy(model, entry);
      if (patch.id !== undefined) renameMember(model, scope, entry.record.id, patch.id);
      return diagramConnectorUpdate(model, entry, patch);
    case 'connector-element':
      setConnectorElement(model, view.typeId, slotOf(entry.record), patch);
      return selected(entry);
    case 'connection': return updateConnection(model, scope, entry, patch);
    case 'allocation': return updateAllocation(model, scope, entry, patch);
    case 'instance': return updateMember(model, scope, entry, patch);
    case 'replica':
      if (patch.host !== undefined) moveReplica(model, entry.record, patch.host);
      return selected(entry);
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
    const routine = kind === 'output' && definition.heartbeats?.some(item => item.output === port.id);
    if (usedInput || usedOutput || routine) throw referenced('port');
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
  // A watchdog's monitoring connector exists only with it (spec section 3).
  removeWatchdogConnector(model, scope, member.id);
  const incident = new Set(memberConnections(scope, member.id));
  for (const link of incident) requireUnusedConnection(model, scope, link.id);
  scope.connections = scope.connections.filter(link => !incident.has(link));
  removeMemberConnectorArms(scope, member.id);
  requireUnusedMember(model, scope, member.id);
  scope[collection] = collectionWithout(scope[collection], member);
}

/** A Heartbeat routine goes only while its output is attached to no watchdog; the output port stays, as ports do. */
function removeHeartbeatRoutine(model, type, routine) {
  if (typePortAttached(model, type.id, routine.output)) {
    throw new Error(`Output ${routine.output} is attached to a watchdog. Stop watching the component before removing its Heartbeat routine.`);
  }
  type.heartbeats = collectionWithout(type.heartbeats, routine);
  if (!type.heartbeats.length) delete type.heartbeats;
}

function removeEntry({ model, view, scope, entry }) {
  const item = entry.record;
  const type = view.kind === 'behavior' ? diagramType(model, view) : null;
  switch (entry.kind) {
    case 'network-link': model.networkLinks = collectionWithout(model.networkLinks, item); break;
    case 'site': removeSite(model, item.id); break;
    case 'site-link': removeSiteLink(model, item); break;
    case 'connector-type': removeDiagramConnector(model, scope, entry); break;
    case 'connector-attachment':
      if (!removeMonitoringAttachment(model, scope, entry.connectorId, entry.attachmentIndex)) removeDiagramConnector(model, scope, entry);
      break;
    case 'connector-instance':
      requireUnusedMember(model, scope, item.id);
      removeDiagramConnector(model, scope, entry);
      break;
    case 'type': removeType(model, item); break;
    case 'event-type': removeEventType(model, item.id); break;
    case 'generalization':
      setEventTypeParents(model, item.type, eventTypeOrder(model).parents(item.type).filter(parent => parent !== item.parent));
      break;
    case 'connector-element': removeConnectorElement(model, view.typeId, slotOf(item)); break;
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
    case 'heartbeat': removeHeartbeatRoutine(model, type, item); break;
    case 'emission': {
      const { outcome, element } = outcomeRow(type, entry.id);
      removeSend(outcome, element);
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

/** A selected watchdog's Watched components: `{ add: id }` watches a component, `{ remove: id }` stops watching it. */
function watchEdit({ model, scope, entry }, { add, remove }) {
  if (entry.kind !== 'instance') throw new Error('Select a watchdog to change the components it watches.');
  return add !== undefined ? watchComponent(model, scope, entry.record.id, add) : unwatchComponent(model, scope, entry.record.id, remove);
}

function editableDraft(model, view, selection) {
  const next = structuredClone(model);
  const entry = findEntry(diagramSnapshot(next, view), selection);
  if (!entry) throw new Error('Select an element or relationship in this diagram.');
  if (entry.readOnly) throw new Error('Change the initial state from the state’s properties.');
  return { model: next, view, scope: diagramScope(next, view), entry };
}

/**
 * Patch the selected authored record, preserving fields and relevant model references. A changed `connectorType`
 * (a Connector type choice) converts the selected connector instead, in one edit.
 */
export function diagramUpdate(model, view, selection, patch) {
  const { connectorType: choice, watched, ...fields } = patch;
  if (choice !== undefined) {
    const item = findEntry(diagramSnapshot(model, view), selection);
    if (item && choice !== connectorChoiceOf(item)) return convertConnector(model, view, item, choice);
  }
  const draft = editableDraft(model, view, selection);
  if (watched) return { model: draft.model, ...watchEdit(draft, watched) };
  return { model: draft.model, ...updateNode({ ...draft, patch: structuredClone(fields) }) };
}

const listed = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

/**
 * The notice for removing a watched component, whose monitoring attachments go with it: the Architecture view does
 * not show them, so the status names them (spec section 6). Undefined for any other element.
 */
function monitoringRemovedNotice({ model, scope, entry }) {
  if (entry.kind !== 'instance') return undefined;
  const watchdogs = watchdogsOf(model, scope, entry.record.id);
  return watchdogs.length ? `Removed ${entry.record.id} and its monitoring by ${listed.format(watchdogs)}.` : undefined;
}

/** Remove the selected authored record only when its remaining references will still be valid. */
export function diagramRemove(model, view, selection) {
  const draft = editableDraft(model, view, selection);
  const notice = monitoringRemovedNotice(draft);
  removeEntry(draft);
  return { model: draft.model, ...(notice && { notice }) };
}
