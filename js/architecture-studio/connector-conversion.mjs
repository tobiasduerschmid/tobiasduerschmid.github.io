// Changing a connector's type. To the student every interaction is one connector with a type; in the document it is
// either a line (the connections of one output, which share a mode) or a connector instance of a Library type. A
// conversion rewrites one record kind into the other, or switches an instance's type, keeping the attachments. What the
// new type cannot hold is refused with a sentence that names the limit and what to do next; the document is a draft
// copy, so a refusal changes nothing.
import { connectorElements, isMonitoringKind, namedConnectorProtocols, validateArchitecture } from './analysis.mjs';
import {
  catalogShaped, connectorChoiceOf, connectorTypeFor, connectorTypeLabel, lineLabel, parseConnectorChoice, uniqueTypeId,
} from './connector-catalog.mjs';
import { connectorInstanceNode, connectorScopeIds, connectorType } from './diagram-connectors.mjs';
import { unusedId } from './diagram-edit-utils.mjs';
import { diagramMembers, memberDefinition } from './diagram-projection.mjs';
import { connectionTactics, routeDestinationWeight } from './diagram-references.mjs';

const phaseOf = role => role.phase ?? 'request';
const signature = (direction, phase) => `${direction}:${phase}`;
const selectedLine = id => ({ select: { kind: 'edge', id: `connection:${id}` } });
const selectedInstance = id => ({ select: { kind: 'node', id: connectorInstanceNode(id) } });
const scopes = model => [model, ...(model.assemblyLibrary ?? [])];
const usedBy = (model, typeId) => scopes(model).flatMap(scope => scope.connectorInstances ?? []).filter(item => item.type === typeId);

function listed(items) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

function counted(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * The connector as its participants: one arm per attached port, with the side of the connector it attaches to
 * (`input` for a sender, `output` for a receiver), its phase, and any subscription filter.
 */
function currentConnector(model, scope, item) {
  if (item.kind === 'connection') {
    const selected = scope.connections.find(link => link.id === item.record.id);
    const links = scope.connections.filter(link => link.from === selected.from);
    return {
      kind: 'line', id: selected.id, links, selected, mode: selected.mode, delayMs: selected.delayMs,
      arms: [{ endpoint: selected.from, direction: 'input', phase: 'request' },
        ...links.map(link => ({ endpoint: link.to, direction: 'output', phase: 'request' }))],
      weights: links.filter(link => link.weight !== undefined || routeDestinationWeight(model, scope, link) !== undefined).length,
    };
  }
  const instance = (scope.connectorInstances ?? []).find(row => row.id === item.record.id);
  const type = connectorType(model, instance.type);
  const roles = new Map(type.roles.map(role => [role.id, role]));
  const transfer = connectorElements(type, instance.settings).find(element => element.element === 'transfer');
  return {
    kind: 'instance', id: instance.id, instance, type, delayMs: transfer.delayMs, weights: 0,
    arms: instance.attachments.map(arm => ({ ...arm, direction: roles.get(arm.role).direction, phase: phaseOf(roles.get(arm.role)) })),
  };
}

/** What a choice converts to: a line mode, or a connector type with its roles, limits and whether it filters. */
function targetOf(model, value) {
  const { mode, entry, typeId } = parseConnectorChoice(value);
  if (mode) return { mode, label: lineLabel(mode) };
  const type = entry ? { kind: entry.kind, settings: entry.settings } : connectorType(model, typeId);
  if (!type) throw new Error('Choose an existing connector type.');
  const protocol = namedConnectorProtocols[type.kind];
  const distribute = connectorElements(type).find(element => element.element === 'distribute');
  return {
    entry, type: entry ? undefined : type, kind: type.kind, label: connectorTypeLabel(type), maximum: protocol.maximum,
    roles: type.roles ?? protocol.roles, filters: distribute.to === 'matching',
    replies: protocol.roles.some(role => role.phase === 'reply'),
  };
}

const roleNouns = { complete: 'receiver' };
const noun = role => roleNouns[role] ?? role;
const plural = word => (/(ch|sh|s|x)$/.test(word) ? `${word}es` : `${word}s`);

function reach(maximum, role) {
  return maximum === 1 ? `one ${noun(role)}` : `any number of ${plural(noun(role))}`;
}

/** Refuse a type that cannot hold the connector's senders or receivers, naming its limit and the alternatives. */
function requireRoom(current, target) {
  const owner = current.kind === 'line' ? 'This output' : 'This connector';
  const senders = current.arms.filter(arm => arm.direction === 'input' && arm.phase === 'request').length;
  const receivers = current.arms.filter(arm => arm.direction === 'output' && arm.phase === 'request').length;
  if (target.mode) {
    if (target.mode === 'call' && receivers > 1) {
      throw new Error(`A Blocking call connects one caller to one callee. ${owner} has ${counted(receivers, 'receiver')}. Choose Queued or Dispatch, or remove receivers first.`);
    }
    return;
  }
  const [input, output] = ['input', 'output'].map(direction => target.roles.find(role => role.direction === direction && phaseOf(role) === 'request').id);
  // A call–return correlates each reply with one callee, so its request goes to exactly one.
  const maximum = target.kind === 'call-return' ? { ...target.maximum, output: 1 } : target.maximum;
  const limit = `A ${target.label} connects ${reach(maximum.input, input)} to ${reach(maximum.output, output)}.`;
  if (receivers > maximum.output) {
    throw new Error(`${limit} ${owner} has ${counted(receivers, 'receiver')}. Choose Broadcast or Publish–subscribe, or remove receivers first.`);
  }
  if (senders > maximum.input) {
    throw new Error(`${limit} ${owner} has ${counted(senders, 'sender')}. Choose Message queue or Competing consumers, or remove senders first.`);
  }
}

/** Refuse a conversion that would lose who receives what (filters, weights), a reply, or a tactic's reference. */
function requireNothingLost(model, scope, current, target) {
  const ids = current.kind === 'line' ? current.links.map(link => link.id) : [current.id];
  const tactics = [...new Set(ids.flatMap(id => connectionTactics(model, scope, id)))];
  if (tactics.length) {
    const subject = tactics.length === 1 ? `Tactic ${tactics[0]} refers` : `Tactics ${listed(tactics)} refer`;
    throw new Error(`${subject} to connector ${current.id}. Remove or revise that tactic application first.`);
  }
  const filters = current.arms.filter(arm => arm.match !== undefined).length;
  if (filters && !target.filters) {
    const [them, decide] = filters === 1 ? ['It', 'decides'] : ['They', 'decide'];
    throw new Error(`Remove the ${counted(filters, 'subscription filter')} first. ${them} ${decide} which subscriber receives an event.`);
  }
  if (current.weights && target.mode !== 'dispatch') {
    const [them, decide] = current.weights === 1 ? ['It', 'decides'] : ['They', 'decide'];
    throw new Error(`Remove the ${counted(current.weights, 'dispatch weight')} first. ${them} ${decide} which receiver gets each item.`);
  }
  const replies = current.arms.filter(arm => arm.phase === 'reply');
  if (replies.length && !target.replies) {
    throw new Error(`Remove the reply attachments ${listed(replies.map(arm => arm.endpoint))} first. A ${target.label} has no reply roles.`);
  }
}

/** The event type a member port carries, for a connector's request or reply phase. */
function portEvent(model, scope, address, side) {
  const [memberId, portId] = address.split('.');
  const member = diagramMembers(scope).find(item => item.id === memberId);
  return memberDefinition(model, member)?.[side].find(port => port.id === portId)?.event;
}

/** Drop a Library type the catalog made when nothing uses it any more; the catalog can make it again. */
function releaseCatalogType(model, type) {
  if (type && catalogShaped(type) && !usedBy(model, type.id).length) model.connectorTypes.splice(model.connectorTypes.indexOf(type), 1);
}

/**
 * Between the two call–return entries only `blocking` differs. A catalog-made type switches to the other entry's
 * type; an authored type keeps its name and roles and changes the setting, in place when only this instance uses it.
 */
function callerSetting(model, instance, type, entry) {
  if (catalogShaped(type)) return undefined;
  const waits = entry.settings?.blocking !== false;
  const shared = usedBy(model, type.id).some(other => other !== instance);
  const target = shared ? { ...structuredClone(type), id: uniqueTypeId(model, `${type.id}${waits ? 'Sync' : 'Async'}`) } : type;
  if (target.elements) {
    for (const element of target.elements) if (element.element === 'reply') element.callerWaits = waits;
    if (target.settings) delete target.settings.blocking;
  } else target.settings = { ...target.settings, blocking: waits };
  if (shared) model.connectorTypes.splice(model.connectorTypes.indexOf(type) + 1, 0, target);
  return target;
}

/** The Library type a typed choice resolves to for these participants. */
function resolveType(model, scope, current, target) {
  if (target.type) return target.type;
  if (current.kind === 'instance' && current.type.kind === target.kind && target.kind === 'call-return') {
    const kept = callerSetting(model, current.instance, current.type, target.entry);
    if (kept) return kept;
  }
  const phaseEvent = (phase, direction, side) => {
    const arm = current.arms.find(item => item.phase === phase && item.direction === direction);
    if (current.kind === 'instance') return current.type.roles.find(role => phaseOf(role) === phase)?.event;
    return arm && portEvent(model, scope, arm.endpoint, side);
  };
  return connectorTypeFor(model, target.entry.id, phaseEvent('request', 'input', 'outputs'), phaseEvent('reply', 'input', 'outputs'));
}

/**
 * The instance settings the new type still takes: the instance's own overrides, except what a catalog entry fixes,
 * and the connector's delay wherever the new type would change it.
 */
function carriedSettings(current, type, entry) {
  const takes = new Set(Object.keys(namedConnectorProtocols[type.kind].defaults));
  const fixed = new Set(Object.keys(entry?.settings ?? {}));
  const own = current.kind === 'line' ? {} : current.instance.settings ?? {};
  const settings = Object.fromEntries(Object.entries(own).filter(([key]) => takes.has(key) && !fixed.has(key)));
  const transfer = connectorElements(type, settings).find(element => element.element === 'transfer');
  if (transfer.delayMs !== current.delayMs) settings.delayMs = current.delayMs;
  return Object.keys(settings).length ? settings : undefined;
}

function toInstance(model, scope, current, target) {
  const type = resolveType(model, scope, current, target);
  const roles = new Map(type.roles.map(role => [signature(role.direction, phaseOf(role)), role.id]));
  const attachments = current.arms.map(({ endpoint, direction, phase, match }) => ({
    role: roles.get(signature(direction, phase)), endpoint, ...(match !== undefined && { match }),
  }));
  const settings = carriedSettings(current, type, target.entry);
  const record = { id: current.id, type: type.id, attachments, ...(settings && { settings }) };
  if (current.kind === 'line') {
    const removed = new Set(current.links);
    scope.connections = scope.connections.filter(link => !removed.has(link));
    (scope.connectorInstances ??= []).push(record);
  } else {
    const previous = current.type;
    scope.connectorInstances.splice(scope.connectorInstances.indexOf(current.instance), 1, record);
    if (previous !== type) releaseCatalogType(model, previous);
  }
  return selectedInstance(record.id);
}

function toLines(model, scope, current, mode) {
  if (current.kind === 'line') {
    for (const link of current.links) {
      link.mode = mode;
      if (mode === 'dispatch') link.delayMs = current.delayMs;
    }
    return selectedLine(current.id);
  }
  scope.connectorInstances = scope.connectorInstances.filter(item => item !== current.instance);
  releaseCatalogType(model, current.type);
  const senders = current.arms.filter(arm => arm.direction === 'input');
  const receivers = current.arms.filter(arm => arm.direction === 'output');
  for (const [index, { from, to }] of senders.flatMap(sender => receivers.map(receiver => ({ from: sender.endpoint, to: receiver.endpoint }))).entries()) {
    const id = index === 0 ? current.id : unusedId('connection', connectorScopeIds(scope));
    scope.connections.push({ id, from, to, mode, delayMs: current.delayMs });
  }
  return selectedLine(current.id);
}

/**
 * Change the type of the selected connector (a `connection` edge or a `connector-instance` node of the view's
 * projection) to the choice `value`, in a copy of `model`. Throws an Error whose message is the refusal.
 */
export function convertConnector(model, view, item, value) {
  const next = structuredClone(model);
  const scope = view.assembly === undefined ? next : next.assemblyLibrary.find(entry => entry.id === view.assembly);
  const current = currentConnector(next, scope, item);
  if (connectorChoiceOf(item) === value) {
    return { model: next, ...(current.kind === 'line' ? selectedLine(current.id) : selectedInstance(current.id)) };
  }
  const target = targetOf(next, value);
  if (isMonitoringKind(target.kind ?? '') || (current.kind === 'instance' && isMonitoringKind(current.type.kind))) {
    throw new Error('A monitoring connector belongs to its watchdog. Connect or disconnect the watchdog instead.');
  }
  requireNothingLost(next, scope, current, target);
  requireRoom(current, target);
  const result = target.mode ? toLines(next, scope, current, target.mode) : toInstance(next, scope, current, target);
  const [issue] = validateArchitecture(next);
  if (issue) throw new Error(issue.message);
  return { model: next, ...result, notice: `Connector ${current.id} is now ${target.label}.` };
}
