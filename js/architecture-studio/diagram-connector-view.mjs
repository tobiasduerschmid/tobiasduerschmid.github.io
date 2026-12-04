// The connector view: a connector type opened like a component's behavior. Its input roles on the left, its elements
// in pipeline order, its output roles on the right, joined by read-only flow edges; with Reply, the reply roles and
// the Reply element form a second row that runs back from the callee's role to the caller's.
import { connectorElements, isMonitoringKind } from './analysis.mjs';
import { connectorTypeMeaning, formatCount, formatMilliseconds } from './connector-contracts.mjs';
import { connectorTypeLabel } from './connector-catalog.mjs';
import { connectorTypeNode } from './diagram-connectors.mjs';
import { elementSlots, elementUnavailable, slotOf } from './connector-composition.mjs';
import { connectorWatchdogs } from './watch-edits.mjs';
import { replyTimeoutLine } from './watch-summary.mjs';

export const connectorView = typeId => ({ kind: 'connector', typeId });
export const elementNodeId = slot => `element:${slot}`;
export const roleNodeId = roleId => `role:${roleId}`;

export function diagramConnectorType(model, view) {
  const type = model.connectorTypes?.find(item => item.id === view.typeId);
  if (!type) throw new Error(`Connector type ${view.typeId} is no longer available.`);
  return type;
}

const whenFullWords = { block: 'block', 'drop-newest': 'drop newest', 'drop-oldest': 'drop oldest' };
const distributeWords = { all: 'all', matching: 'matching', 'one-ready': 'one ready' };

/** An element's name and parameters as a student reads them at a glance, such as `Buffer · shared · 8 · block`. */
export function elementLabel(element) {
  const parts = {
    join: () => ['Join', `timeout ${formatMilliseconds(element.timeoutMs)}`],
    buffer: () => ['Buffer', element.scope, formatCount(element.capacity), whenFullWords[element.whenFull]],
    distribute: () => ['Distribute', distributeWords[element.to]],
    transfer: () => ['Transfer', formatMilliseconds(element.delayMs)],
    deliver: () => ['Deliver', element.whenBusy === 'poll' ? `poll every ${formatMilliseconds(element.retryMs)}` : element.whenBusy],
    reply: () => ['Reply', element.timeoutMs === undefined ? 'timeout set by watchdog' : `timeout ${formatMilliseconds(element.timeoutMs)}`, ...(element.replyDelayMs ? [`reply delay ${formatMilliseconds(element.replyDelayMs)}`] : []),
      element.callerWaits ? 'caller waits' : 'caller continues'],
  }[element.element]();
  return parts.join(' · ');
}

function roleNode(role, column) {
  const direction = role.phase === 'reply' ? `Reply ${role.direction}` : `${role.direction[0].toUpperCase()}${role.direction.slice(1)}`;
  return {
    id: roleNodeId(role.id), kind: 'connector-role', record: role, label: role.id, readOnly: true, notation: 'connector-role',
    stereotype: '«role»', detail: `${direction} · ${role.event}`, ports: [], column,
  };
}

/** `preset` is the line a catalog preset shows; its elements are locked with it and cannot be removed. */
function elementNode(element, column, preset) {
  const slot = slotOf(element);
  const optional = elementSlots.find(item => item.slot === slot).optional;
  return {
    id: elementNodeId(slot), kind: 'connector-element', record: element, label: elementLabel(element), notation: 'connector-element',
    ports: [], column, locked: preset ?? false, removable: !preset && optional,
  };
}

const flowEdge = (from, to, layout) => ({
  id: `flow:${from.id}:${to.id}`, kind: 'element-flow', from: { node: from.id }, to: { node: to.id }, label: '', record: {},
  notation: 'flow', readOnly: true, ...(layout && { layout }),
});

/** Edges through a row of nodes: every node of one stage to every node of the next. */
function chain(stages, layout) {
  return stages.slice(1).flatMap((stage, index) => stages[index]
    .flatMap(from => stage.map(to => flowEdge(from, to, layout))));
}

function palette(type) {
  return elementSlots.filter(item => item.optional).map(({ slot, label }) => {
    const reason = elementUnavailable(type, slot);
    return { id: `element:${slot}`, label, ...(reason && { disabled: reason }) };
  });
}

/**
 * A monitoring connector's Reply times out when its watchdog's Watch says, not by a value of its own: with one watchdog
 * the element carries that watchdog's timeout, otherwise none. `timeoutSource` is the line that says where it comes from.
 */
function watchdogReply(model, type, reply) {
  const watchdogs = connectorWatchdogs(model, type.id).map(({ id, watch }) => ({ id, timeoutMs: watch.timeoutMs }));
  const record = { ...reply };
  if (watchdogs.length === 1) record.timeoutMs = watchdogs[0].timeoutMs;
  else delete record.timeoutMs;
  return { record, timeoutSource: replyTimeoutLine(watchdogs) };
}

export function connectorElementsView(model, view) {
  const type = diagramConnectorType(model, view);
  const elements = connectorElements(type);
  const label = connectorTypeLabel(type);
  const monitoring = isMonitoringKind(type.kind);
  const preset = monitoring ? `This is the catalog’s ${label}. A monitoring connector’s elements are fixed.`
    : type.elements ? undefined : `This is the catalog’s ${label}. Customize it to change its elements.`;
  const forward = elements.filter(element => element.element !== 'reply');
  const reply = elements.find(element => element.element === 'reply');
  const last = forward.length + 1;
  const rolesOf = (phase, direction, column) => type.roles
    .filter(role => (role.phase ?? 'request') === phase && role.direction === direction).map(role => roleNode(role, column));
  const senders = rolesOf('request', 'input', 0);
  const receivers = rolesOf('request', 'output', last);
  const steps = forward.map((element, index) => elementNode(element, index + 1, preset));
  // The reply row runs right to left: the callee answers into its reply input role, and Reply returns it to the caller.
  const answers = rolesOf('reply', 'input', last);
  const returns = rolesOf('reply', 'output', 0);
  const watched = monitoring && reply ? watchdogReply(model, type, reply) : null;
  const replyNode = reply && { ...elementNode(watched?.record ?? reply, Math.ceil(last / 2), preset),
    ...(watched && { timeoutSource: watched.timeoutSource }) };
  const settings = {
    id: connectorTypeNode(type.id), kind: 'connector-type', record: type, label: type.id, notation: 'named-connector',
    detail: label, presentation: 'settings', ports: [],
  };
  return {
    key: `connector:${type.id}`, title: `${type.id} connector`, notation: 'connector',
    nodes: [settings, ...senders, ...returns, ...steps, ...(replyNode ? [replyNode] : []), ...receivers, ...answers],
    edges: [...chain([senders, ...steps.map(step => [step]), receivers]), ...(replyNode ? chain([answers, [replyNode], returns], 'return') : [])],
    settings: settings.id, settingsLabel: 'Connector type settings',
    contract: connectorTypeMeaning(type.kind, elements),
    ...(preset && { preset }),
    ...(monitoring && { fixedElements: true }),
    palette: preset ? [] : palette(type),
  };
}
