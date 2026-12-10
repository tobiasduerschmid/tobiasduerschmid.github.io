// What a Code view can be opened for: a target names one model element by kind and id, has a stable key, and reads
// as a label in the Studio's own words. Ids of the parts of a component type are written inside its id:
// type `Decoder`, port `Decoder.decode`, handler `Decoder#0`, outcome `Decoder#0/1`, timer `Decoder#0/1/t0`,
// state `Echo:Ready`, a watchdog type's Watch `PingEchoWatchdog` (the type's id: a type has at most one), a Heartbeat
// routine `Worker.heartbeat` (the output it sends on). An optional `scope` names the assembly a target is declared in.
// Wiring-level targets carry the authored id: `instance`, `assembly` (an occurrence), `connection`, `connector`
// (a connector instance), `attachment` (`{connector}#{index}`), and the parts of an assembly definition, its
// `public-input` and `public-output` ports and its `host-role`s, are scoped; `assembly-definition`,
// `connector-type`, `connector-element` (`{connector type}.{slot}`), `role` (`{connector type}.{role}`), `host`,
// `site`, `site-link`, `network-link`, `workload`, `event-type`, `experiment` and `route` (`{type}.{output}`) are not.
// A `concept` target names a class of the framework by its concept id (`element:buffer`, `connector:pipe`); it has
// no place in a diagram. Nor do the targets of Styles and tactics: `style-claim` (the claim id), its `style-role` and
// `style-rule` (`{claim}/{role}`, `{claim}/{rule}`), and `tactic` (the application id, such as `tactic-1`).
// The second half of this module maps a diagram item to its target and a target back to its place in a diagram.
import { connectorAttachmentEdge, connectorInstanceNode, connectorTypeNode } from './diagram-connectors.mjs';
import { elementNodeId, roleNodeId } from './diagram-connector-view.mjs';
import { networkLinkId, siteLinkEdgeId, siteNodeId } from './diagram-network.mjs';
import { slotOf } from './connector-composition.mjs';
import { frameworkClassNames } from './code-framework.mjs';
import { shownLocation } from './monitoring-filter.mjs';

/** @typedef {{ kind: string, id: string, scope?: string }} CodeTarget */

export const typeTarget = typeId => ({ kind: 'type', id: typeId });
export const portTarget = (kind, typeId, portId) => ({ kind, id: `${typeId}.${portId}` });
export const handlerTarget = (typeId, handler) => ({ kind: 'handler', id: `${typeId}#${handler}` });
export const outcomeTarget = (typeId, handler, outcome) => ({ kind: 'outcome', id: `${typeId}#${handler}/${outcome}` });
export const timerTarget = (typeId, handler, outcome, timer) => ({
  kind: 'timer', id: `${typeId}#${handler}/${outcome}/t${timer}`,
});
export const stateTarget = (typeId, state) => ({ kind: 'state', id: `${typeId}:${state}` });
export const watchTarget = typeId => ({ kind: 'watch', id: typeId });
export const heartbeatTarget = (typeId, output) => ({ kind: 'heartbeat', id: `${typeId}.${output}` });

/**
 * The stable string identity of a target: `{kind}:{id}`, followed by ` in {scope}` for a scoped target.
 * @param {CodeTarget} target
 * @returns {string}
 */
export function codeTargetKey({ kind, id, scope }) {
  return scope ? `${kind}:${id} in ${scope}` : `${kind}:${id}`;
}

const portParts = id => {
  const dot = id.indexOf('.');
  return dot < 0 ? null : { type: id.slice(0, dot), port: id.slice(dot + 1) };
};

/** Parts of `Type#h`, `Type#h/o` or `Type#h/o/tk`; `depth` is how many of the indices the kind's form has. */
const handlerParts = depth => id => {
  const match = /^(.+)#(\d+)(?:\/(\d+)(?:\/t(\d+))?)?$/.exec(id);
  const indices = match?.slice(2).filter(index => index !== undefined).map(Number);
  if (indices?.length !== depth) return null;
  const [handler, outcome, timer] = indices;
  return { type: match[1], handler, outcome, timer };
};

const stateParts = id => {
  const colon = id.lastIndexOf(':');
  return colon < 0 ? null : { type: id.slice(0, colon), state: id.slice(colon + 1) };
};

const targetParsers = {
  type: id => ({ type: id }),
  input: portParts,
  output: portParts,
  handler: handlerParts(1),
  outcome: handlerParts(2),
  timer: handlerParts(3),
  state: stateParts,
  watch: id => ({ type: id }),
  heartbeat: portParts,
};

/** Kinds of the elements of a component type. Types are global in a design, so these kinds have no scope. */
const typeLevelKinds = new Set(['type', 'input', 'output', 'handler', 'outcome', 'state', 'timer', 'watch', 'heartbeat']);

/**
 * The target as the code model knows it: a type-level target loses its `scope`, which only wiring-level kinds
 * (instances, connections, attachments, assemblies) use to tell apart elements declared in different scopes.
 * @param {CodeTarget} target
 * @returns {CodeTarget}
 */
export function codeModelTarget(target) {
  return typeLevelKinds.has(target.kind) ? { kind: target.kind, id: target.id } : target;
}

/**
 * The parts a target's id names, or null when the id does not have its kind's form.
 * @param {CodeTarget} target
 * @returns {{ type: string, port?: string, handler?: number, outcome?: number, timer?: number, state?: string }|null}
 */
export function parseCodeTarget({ kind, id }) {
  return targetParsers[kind]?.(id) ?? null;
}

const handlerLabel = (typeId, type, index) => {
  const handler = type?.handlers?.[index];
  if (!handler) return `handler ${index + 1} of ${typeId}`;
  const sameInput = type.handlers.filter(item => item.input === handler.input);
  const ordinal = sameInput.length > 1 ? ` ${sameInput.indexOf(handler) + 1}` : '';
  return `handler${ordinal} for ${type.id}.${handler.input}`;
};

const targetLabels = {
  type: (parts) => `component type ${parts.type}`,
  input: (parts) => `port ${parts.type}.${parts.port}`,
  output: (parts) => `port ${parts.type}.${parts.port}`,
  handler: (parts, type) => handlerLabel(parts.type, type, parts.handler),
  outcome: (parts, type) => `outcome ${parts.outcome + 1} of the ${handlerLabel(parts.type, type, parts.handler)}`,
  timer: (parts, type) => {
    const timer = type?.handlers?.[parts.handler]?.outcomes?.[parts.outcome]?.timers?.[parts.timer];
    return timer ? `timer for ${parts.type}.${timer.input}` : `timer ${parts.timer + 1} of ${parts.type}`;
  },
  state: (parts) => `state ${parts.state} of ${parts.type}`,
  watch: (parts) => `Watch of ${parts.type}`,
  heartbeat: (parts) => `Heartbeat routine on ${parts.type}.${parts.port}`,
};

/** Labels of the wiring-level kinds, whose ids are the authored ids of the elements. */
const wiringLabels = {
  instance: 'component',
  assembly: 'assembly occurrence',
  'assembly-definition': 'assembly',
  connection: 'connector',
  connector: 'connector',
  'connector-type': 'connector type',
  'connector-element': 'connector element',
  role: 'role',
  attachment: 'attachment',
  host: 'host',
  site: 'site',
  'site-link': 'site link',
  'network-link': 'network link',
  workload: 'workload',
  'event-type': 'event type',
  route: 'routing attachment',
  'public-input': 'public input',
  'public-output': 'public output',
  'host-role': 'host role',
  'style-claim': 'style claim',
  tactic: 'tactic',
};

/** `{claim}/{part}` as `role filter of style claim pipeline`; the claim is everything before the last slash. */
const claimPartLabel = word => id => {
  const slash = id.lastIndexOf('/');
  return `${word} ${id.slice(slash + 1)} of style claim ${id.slice(0, slash)}`;
};
const claimPartLabels = { 'style-role': claimPartLabel('role'), 'style-rule': claimPartLabel('rule') };

/**
 * A short name for a target in the Studio's words, such as `port Decoder.decode`, for headings and link names.
 * @param {CodeTarget} target
 * @param {object} model The design document the target belongs to.
 * @returns {string}
 */
export function codeTargetLabel(target, model) {
  if (target.kind === 'experiment') return 'experiment';
  if (target.kind === 'concept') return `framework class ${frameworkClassNames[target.id] ?? target.id}`;
  if (Object.hasOwn(wiringLabels, target.kind)) return `${wiringLabels[target.kind]} ${target.id}`;
  if (Object.hasOwn(claimPartLabels, target.kind)) return claimPartLabels[target.kind](target.id);
  const parts = parseCodeTarget(target);
  if (!parts) return `${target.kind} ${target.id}`;
  const type = model?.types?.find(item => item.id === parts.type);
  return targetLabels[target.kind](parts, type);
}

const scoped = (target, view) => (view.assembly === undefined ? target : { ...target, scope: view.assembly });
/** The numbers after the kind in a behavior item's id, such as `[0, 1]` for `outcome:0:1:Ready`. */
const indicesOf = itemId => itemId.split(':').slice(1).filter(part => /^\d+$/.test(part)).map(Number);

/** Behavior-view items: the parts of the component type `view.typeId`. */
const behaviorTargets = {
  type: item => typeTarget(item.record.id),
  input: (item, view) => portTarget('input', view.typeId, item.record.id),
  output: (item, view) => portTarget('output', view.typeId, item.record.id),
  handler: (item, view) => handlerTarget(view.typeId, ...indicesOf(item.id)),
  outcome: (item, view) => outcomeTarget(view.typeId, ...indicesOf(item.id).slice(0, 2)),
  timer: (item, view) => timerTarget(view.typeId, ...indicesOf(item.id)),
  state: (item, view) => stateTarget(view.typeId, item.record.id),
  route: (item, view) => ({ kind: 'route', id: `${view.typeId}.${item.record.output}` }),
  watch: (item, view) => watchTarget(view.typeId),
  heartbeat: (item, view) => heartbeatTarget(view.typeId, item.record.output),
};

/** Items of the structural, deployment, workload, library and connector views. */
const wiringTargets = {
  instance: (item, view) => scoped({ kind: 'instance', id: item.record.id }, view),
  assembly: (item, view) => (view.kind === 'library'
    ? { kind: 'assembly-definition', id: item.record.id }
    : scoped({ kind: 'assembly', id: item.record.id }, view)),
  connection: (item, view) => scoped({ kind: 'connection', id: item.record.id }, view),
  'connector-instance': (item, view) => scoped({ kind: 'connector', id: item.record.id }, view),
  'connector-attachment': (item, view) => scoped({ kind: 'attachment', id: `${item.connectorId}#${item.attachmentIndex}` }, view),
  'connector-type': item => ({ kind: 'connector-type', id: item.record.id }),
  'connector-element': (item, view) => ({ kind: 'connector-element', id: `${view.typeId}.${slotOf(item.record)}` }),
  'connector-role': (item, view) => ({ kind: 'role', id: `${view.typeId}.${item.record.id}` }),
  type: item => typeTarget(item.record.id),
  host: item => ({ kind: 'host', id: item.record.id }),
  site: item => ({ kind: 'site', id: item.record.id }),
  'site-link': item => ({ kind: 'site-link', id: item.record.id }),
  'network-link': item => ({ kind: 'network-link', id: item.record.id }),
  workload: item => ({ kind: 'workload', id: item.record.id }),
  'event-type': item => ({ kind: 'event-type', id: item.record.id }),
  experiment: () => ({ kind: 'experiment', id: 'experiment' }),
  // Only an assembly's own Architecture and Deployment roles draw its public ports and its host roles.
  input: (item, view) => scoped({ kind: 'public-input', id: item.record.id }, view),
  output: (item, view) => scoped({ kind: 'public-output', id: item.record.id }, view),
  'host-role': (item, view) => scoped({ kind: 'host-role', id: item.record.id }, view),
};

/**
 * The target a Code view opens for a selected diagram item, or null for an item that is only drawing (a flow
 * arrow, an allocation, the delegation of a public port, the initial pseudostate).
 * @param {{ kind: string, id: string, record: object, connectorId?: string, attachmentIndex?: number }} item
 * @param {{ kind: string, assembly?: string, typeId?: string }} view The view the item is drawn in.
 * @returns {CodeTarget|null}
 */
export function codeTargetOf(item, view) {
  const targets = view.kind === 'behavior' ? behaviorTargets : wiringTargets;
  return Object.hasOwn(targets, item.kind) ? targets[item.kind](item, view) : null;
}

const library = { kind: 'library' };
const behaviorOf = typeId => ({ kind: 'behavior', typeId });
const topologyOf = scope => (scope === undefined ? { kind: 'topology' } : { kind: 'topology', assembly: scope });
const connectorOf = typeId => ({ kind: 'connector', typeId });
const node = (view, id) => ({ view, kind: 'node', id });
const edge = (view, id) => ({ view, kind: 'edge', id });
/** `Owner.part` split at its last dot, for ids whose owner is a connector type; null without a dot. */
const ownedPart = id => {
  const dot = id.lastIndexOf('.');
  return dot > 0 && dot < id.length - 1 ? { owner: id.slice(0, dot), part: id.slice(dot + 1) } : null;
};
/** `connector#index` of an attachment; null without a `#` and a whole number after it. */
const attachmentParts = id => {
  const match = /^(.+)#(\d+)$/.exec(id);
  return match ? { connector: match[1], index: Number(match[2]) } : null;
};
/** Parsers of the ids of wiring-level kinds that have parts. A location exists only for an id they accept. */
const wiringParsers = { route: portParts, attachment: attachmentParts, 'connector-element': ownedPart, role: ownedPart };

const locations = {
  type: ({ id }) => node(library, `type:${id}`),
  input: (target, parts) => node(behaviorOf(parts.type), `input:${parts.port}`),
  output: (target, parts) => node(behaviorOf(parts.type), `output:${parts.port}`),
  handler: (target, parts) => node(behaviorOf(parts.type), `handler:${parts.handler}`),
  outcome: (target, parts) => node(behaviorOf(parts.type), `outcome:${parts.handler}:${parts.outcome}`),
  timer: (target, parts) => edge(behaviorOf(parts.type), `timer:${parts.handler}:${parts.outcome}:${parts.timer}`),
  state: (target, parts) => node(behaviorOf(parts.type), `state:${parts.state}`),
  route: (target, parts) => node(behaviorOf(parts.type), `route:${parts.port}`),
  watch: (target, parts) => node(behaviorOf(parts.type), 'watch'),
  heartbeat: (target, parts) => node(behaviorOf(parts.type), `heartbeat:${parts.port}`),
  instance: ({ id, scope }) => node(topologyOf(scope), `instance:${id}`),
  assembly: ({ id, scope }) => node(topologyOf(scope), `assembly:${id}`),
  'assembly-definition': ({ id }) => node(library, `assembly:${id}`),
  'public-input': ({ id, scope }) => node(topologyOf(scope), `input:${id}`),
  'public-output': ({ id, scope }) => node(topologyOf(scope), `output:${id}`),
  'host-role': ({ id, scope }) => node({ kind: 'deployment', assembly: scope }, `host-role:${id}`),
  connection: ({ id, scope }) => edge(topologyOf(scope), `connection:${id}`),
  connector: ({ id, scope }) => node(topologyOf(scope), connectorInstanceNode(id)),
  attachment: ({ scope }, parts) => edge(topologyOf(scope), connectorAttachmentEdge(parts.connector, parts.index)),
  'connector-type': ({ id }) => node(library, connectorTypeNode(id)),
  'connector-element': (target, parts) => node(connectorOf(parts.owner), elementNodeId(parts.part)),
  role: (target, parts) => node(connectorOf(parts.owner), roleNodeId(parts.part)),
  host: ({ id }) => node({ kind: 'deployment' }, `host:${id}`),
  site: ({ id }) => node({ kind: 'deployment' }, siteNodeId(id)),
  'site-link': ({ id }) => edge({ kind: 'deployment' }, siteLinkEdgeId(id)),
  'network-link': ({ id }) => edge({ kind: 'deployment' }, networkLinkId(id)),
  workload: ({ id }) => node({ kind: 'workload' }, `workload:${id}`),
  'event-type': ({ id }) => node(library, `event-type:${id}`),
  experiment: () => node({ kind: 'workload' }, 'experiment:settings'),
};

/**
 * Where Show in diagram leads for a target: its view and the item to select there. It maps ids, and asks the design
 * only which view shows the item: a watchdog, a monitoring connector and their lines are shown in Availability, since
 * the Architecture view leaves monitoring out. Whether the element still exists is the Code view's question, answered by
 * the code model. Null for a malformed id.
 * @param {CodeTarget} target
 * @param {object} model The design document.
 * @returns {{ view: object, kind: 'node'|'edge', id: string }|null}
 */
export function diagramLocationOf(target, model) {
  if (!Object.hasOwn(locations, target.kind)) return null;
  const parse = targetParsers[target.kind] ?? wiringParsers[target.kind];
  const parts = parse ? parse(target.id) : {};
  if (!parts) return null;
  const location = locations[target.kind](target, parts);
  return model ? shownLocation(model, location) : location;
}
