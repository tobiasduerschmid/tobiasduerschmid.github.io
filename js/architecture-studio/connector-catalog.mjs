// The connector catalog: the typed connectors the palette offers, and the Library types behind them. A placed
// catalog connector gets a type of its kind on first use; the first port attached in a phase gives that phase
// the port's event type. Role structure, limits and default settings come from the engine's protocols.
import { connectorElements, connectorLabel, eventTypeOrder, isMonitoringKind, namedConnectorProtocols } from './analysis.mjs';
import { connectorContracts, connectorTypeMeaning } from './connector-contracts.mjs';
import { connectorType, placeConnector } from './diagram-connectors.mjs';
import { eventsMeet } from './diagram-port-contract.mjs';

/** The name a student sees for a connector type, with an instance's overrides: the engine's `connectorLabel`. */
export function connectorTypeLabel(type, overrides) {
  return connectorLabel({ kind: type.kind, elements: connectorElements(type, overrides) });
}

function entry(id, base, describe, { kind = id, settings } = {}) {
  const label = connectorTypeLabel({ kind, settings });
  return Object.freeze({ id, kind, label, base, describe, ...(settings && { settings: Object.freeze(settings) }) });
}

/**
 * The catalog entries in palette order, named by the engine's labels. Synchronous and asynchronous call–return share a
 * kind and differ in `blocking`.
 */
export const typedConnectorKinds = Object.freeze([
  entry('pipe', 'Pipe',
    'Carries items from one writer to one reader in order, and the writer waits while the pipe is full.'),
  entry('message-queue', 'MessageQueue',
    'Holds items from any number of producers until its one consumer is ready and drops new items while it is full; customized to one place that drops the oldest item, it keeps only the newest.'),
  entry('competing-queue', 'CompetingQueue',
    'Holds items from producers and hands each one to the next ready consumer, so the consumers share the work.'),
  entry('publish-subscribe', 'PublishSubscribe',
    'Delivers each published event to every subscriber whose filter matches it, and the publisher does not wait.'),
  entry('broadcast', 'Broadcast',
    'Delivers each event to every receiver at once, and a receiver that cannot take it loses it.'),
  entry('call-return', 'CallReturn',
    'The caller waits for the matched reply and holds its place until it arrives or the call times out.'),
  entry('call-return-async', 'AsyncCallReturn',
    'The caller continues at once, and each matched reply arrives later at a continuation input on the caller.',
    { kind: 'call-return', settings: { blocking: false } }),
  entry('correlated-join', 'Join',
    'Waits until every branch has delivered its part of a request, then releases one item for it.'),
]);

/**
 * The two monitoring connectors. The catalog lists them so a student can read what they are made of, but a monitoring
 * connector exists only with its watchdog: connecting the watchdog creates it (watch-edits.mjs), so they are neither
 * placed nor drawn nor converted to.
 */
export const monitoringConnectorKinds = Object.freeze(['ping-echo', 'heartbeat']
  .map(kind => Object.freeze({ id: kind, kind, label: namedConnectorProtocols[kind].label })));

export const monitoringPlacement = 'Created by connecting a watchdog.';

/** Whether a Library type is a monitoring connector's, which belongs to a watchdog. */
export const isMonitoringType = type => isMonitoringKind(type.kind);

const phaseOf = role => role.phase ?? 'request';
const signature = role => `${role.direction}:${phaseOf(role)}`;
const scopes = model => [model, ...(model.assemblyLibrary ?? [])];
const sameSettings = (left = {}, right = {}) => JSON.stringify(Object.entries(left).sort()) === JSON.stringify(Object.entries(right).sort());

export function catalogEntry(id) {
  const found = typedConnectorKinds.find(item => item.id === id);
  if (!found) throw new Error('Choose a connector from the catalog.');
  return found;
}

/** The catalog entry a connector type belongs to: its kind, told apart by the settings an entry fixes. */
export function catalogEntryOf(type) {
  const { defaults } = namedConnectorProtocols[type.kind];
  const fixes = item => Object.entries(item.settings ?? {})
    .every(([key, value]) => (type.settings?.[key] ?? defaults[key]) === value);
  return typedConnectorKinds.filter(item => item.kind === type.kind)
    .sort((left, right) => Object.keys(right.settings ?? {}).length - Object.keys(left.settings ?? {}).length)
    .find(fixes);
}

function phaseEvent(roles, phase) {
  return roles.find(role => phaseOf(role) === phase)?.event;
}

const carries = (type, phase, event) => type.roles.filter(role => phaseOf(role) === phase).every(role => role.event === event);

/** A type the catalog would make: the kind's roles and the entry's settings, with any event types and no elements. */
export function catalogShaped(type) {
  const item = catalogEntryOf(type);
  const defaults = namedConnectorProtocols[type.kind].roles;
  return Boolean(item) && !type.elements && sameSettings(type.settings, item.settings)
    && type.roles.length === defaults.length
    && type.roles.every((role, index) => role.id === defaults[index].id && signature(role) === signature(defaults[index]));
}

/** A Library type id from `name`, numbered when it is taken, at most 40 characters. */
export function uniqueTypeId(model, name) {
  const taken = new Set((model.connectorTypes ?? []).map(type => type.id));
  const base = name.slice(0, 38);
  let id = name.slice(0, 40);
  for (let suffix = 2; taken.has(id); suffix += 1) id = `${base}${suffix}`;
  return id;
}

/**
 * The Library type for a catalog entry carrying `event` on its request roles (and `reply` on its reply roles, when
 * given): an existing type of the entry, or a new one named {event}{Base}, or {Base} for the kind's default event.
 */
export function connectorTypeFor(model, entryId, event, reply) {
  const item = catalogEntry(entryId);
  const defaults = namedConnectorProtocols[item.kind].roles;
  const request = event ?? phaseEvent(defaults, 'request');
  const existing = (model.connectorTypes ?? []).find(type => catalogEntryOf(type) === item
    && carries(type, 'request', request) && (reply === undefined || carries(type, 'reply', reply)));
  if (existing) return existing;
  const answer = reply ?? phaseEvent(defaults, 'reply');
  const prefix = request === phaseEvent(defaults, 'request') ? '' : request;
  const type = {
    id: uniqueTypeId(model, `${prefix}${item.base}`), kind: item.kind,
    roles: defaults.map(role => ({ ...role, event: phaseOf(role) === 'reply' ? answer : request })),
    ...(item.settings && { settings: { ...item.settings } }),
  };
  (model.connectorTypes ??= []).push(type);
  return type;
}

/** Place an unattached connector of a catalog entry, on the entry's type for its default event. */
export function placeCatalogConnector(model, scope, entryId) {
  const item = catalogEntry(entryId);
  const placed = placeConnector(model, scope, connectorTypeFor(model, entryId).id);
  const id = placed.select.id.slice('connector-instance:'.length);
  return { ...placed, notice: `${item.label} connector ${id} added. Attach a port to give it an event type.` };
}

const usedBy = (model, typeId) => scopes(model).flatMap(scope => scope.connectorInstances ?? [])
  .filter(instance => instance.type === typeId);

/** A copy of a customized type with one phase's event changed: the type itself when only `instance` uses it. */
function retypedCustom(model, instance, type, phase, event) {
  const shared = usedBy(model, type.id).some(other => other !== instance);
  const target = shared ? { ...structuredClone(type), id: uniqueTypeId(model, `${event}${type.id}`) } : type;
  for (const role of target.roles) if (phaseOf(role) === phase) role.event = event;
  if (shared) model.connectorTypes.splice(model.connectorTypes.indexOf(type) + 1, 0, target);
  return target;
}

/**
 * The catalog type with the given events for an instance leaving a catalog-made type. The type it leaves goes when
 * nothing else uses it, since the catalog can make it again; a new type takes its place in the Library's order.
 */
function replacedCatalogType(model, instance, type, { request, reply }) {
  const types = model.connectorTypes;
  const index = types.indexOf(type);
  const disposable = usedBy(model, type.id).every(other => other === instance);
  if (disposable) types.splice(index, 1);
  const count = types.length;
  const target = connectorTypeFor(model, catalogEntryOf(type).id, request, reply);
  if (disposable && types.length > count) types.splice(index, 0, types.pop());
  return target;
}

/**
 * Give a connector the event type of the first port attached in a role's phase. With no attachment in that phase
 * yet, a role that already takes the port's `event` (a more specific output, a more general input) keeps its type;
 * otherwise the instance moves to the type that carries `event` there (`connectorTypeFor`, or a typed copy of a
 * customized type) and its other attachments follow by direction and phase. Returns the role to attach to.
 */
export function adaptConnectorEvent(model, instance, role, event) {
  const type = connectorType(model, instance.type);
  const phase = phaseOf(role);
  const roleOf = attachment => type.roles.find(item => item.id === attachment.role);
  const attached = instance.attachments.some(attachment => phaseOf(roleOf(attachment)) === phase);
  const member = role.direction === 'input' ? 'output' : 'input';
  if (attached || !event || eventsMeet(eventTypeOrder(model), member, role.event, event)) return role;
  const target = catalogShaped(type)
    ? replacedCatalogType(model, instance, type, {
      request: phase === 'request' ? event : phaseEvent(type.roles, 'request'),
      reply: phase === 'reply' ? event : phaseEvent(type.roles, 'reply'),
    })
    : retypedCustom(model, instance, type, phase, event);
  if (target !== type) {
    const bySignature = new Map(target.roles.map(item => [signature(item), item.id]));
    for (const attachment of instance.attachments) attachment.role = bySignature.get(signature(roleOf(attachment)));
    instance.type = target.id;
  }
  return target.roles.find(item => signature(item) === signature(role));
}

/** The three line modes: a connection record, drawn as a line whose caption is the mode's stereotype. */
export const lineModes = Object.freeze([
  Object.freeze({ mode: 'queue', label: 'Queued' }),
  Object.freeze({ mode: 'call', label: 'Blocking call' }),
  Object.freeze({ mode: 'dispatch', label: 'Dispatch' }),
]);

export const lineLabel = mode => lineModes.find(item => item.mode === mode).label;

/**
 * What a Connector type choice names: `direct:{mode}` a line mode, `kind:{entry id}` a catalog entry, and anything
 * else the id of a Library type (identifiers never contain a colon).
 */
export function parseConnectorChoice(value) {
  if (value.startsWith('direct:')) {
    const mode = value.slice('direct:'.length);
    if (!lineModes.some(item => item.mode === mode)) throw new Error('Choose a connector type from the list.');
    return { mode };
  }
  if (value.startsWith('kind:')) return { entry: catalogEntry(value.slice('kind:'.length)) };
  return { typeId: value };
}

/** The choice that describes a connector as it is: its line mode, or its instance's Library type. */
export function connectorChoiceOf(item) {
  return item.kind === 'connection' ? `direct:${item.record.mode}` : item.record.type;
}

/** The choices a new connector can be drawn with: the line modes and the catalog, in two groups, a style's first. */
export function drawChoices(style) {
  return inStyleFirst([
    ...lineModes.map(({ mode, label }) => ({ value: `direct:${mode}`, label, group: 'Lines' })),
    ...typedConnectorKinds.map(item => ({ value: `kind:${item.id}`, label: item.label, group: 'Catalog connectors' })),
  ], style);
}

/**
 * The choices a declared style allows (`style` = `{ values, label }`, from style-guidance's `styleVocabulary`) first,
 * in their own group named for the style and marked `inStyle`; the others keep their groups and order.
 */
export function inStyleFirst(choices, style) {
  if (!style) return choices;
  const group = `Allowed by ${style.label}`;
  return [
    ...choices.filter(choice => style.values.has(choice.value)).map(choice => ({ ...choice, group, inStyle: true })),
    ...choices.filter(choice => !style.values.has(choice.value)),
  ];
}

/**
 * Every type a selected connector (a line or a connector instance) can change to, grouped as Lines, Catalog
 * connectors and Library types, with its current type marked `selected`. Library types are global, so every view
 * offers the same choices. A declared `style` lists the choices it allows first (`inStyleFirst`).
 */
export function connectorChoices(model, _view, item, style) {
  const current = connectorChoiceOf(item);
  // A monitoring type is listed only on its own connector, so that the field can show it.
  const library = (model.connectorTypes ?? []).filter(type => !isMonitoringType(type) || type.id === current)
    .map(type => ({ value: type.id, label: `${type.id} (${connectorTypeLabel(type)})`, group: 'Types of this design' }));
  return inStyleFirst([...drawChoices(), ...library], style).map(choice => ({ ...choice, selected: choice.value === current }));
}

/**
 * One sentence on what a choice means for the participants. A typed connector's meaning is composed from the
 * elements the simulator executes, with an instance's `overrides` when given; a line mode's is stated next to its
 * contract.
 */
export function connectorMeaning(value, model, overrides) {
  const { mode, entry: item, typeId } = parseConnectorChoice(value);
  if (mode) return connectorContracts[mode].meaning;
  const type = item ? { kind: item.kind, settings: item.settings } : connectorType(model, typeId);
  return connectorTypeMeaning(type.kind, connectorElements(type, overrides));
}
