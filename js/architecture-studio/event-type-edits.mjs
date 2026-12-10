// Editing the event type hierarchy (spec: Editing → Components view). An event type is a name that ports, connector
// roles, rules, sends, arrival mixes and measures use, and a declaration (`eventTypes`) gives it parents. The edit
// functions change the design passed to them in place, as the diagram's other edit functions do, and refuse with an
// Error whose message the Studio shows; the editor validates the result as it does every edit. The order itself (is a,
// subtypes, sizes) is always the engine's: `eventTypeOrder` and `resolvedEventSizes` of analysis.mjs.
import { eventTypeOrder, monitoringEventTypes, resolvedEventSizes } from './analysis.mjs';
import { defaultSizeClass } from './network-profiles.mjs';
import { unusedId } from './diagram-edit-utils.mjs';

const listed = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

/** An event type's name after its indefinite article, by its first letter: `an Upload`, `a Reply`. */
export const withArticle = type => `${/^[AEIOU]/i.test(type) ? 'an' : 'a'} ${type}`;
const bytesText = bytes => `${bytes.toLocaleString('en')} B`;

/**
 * The event types the Components view shows as cards, in the order's own order: the declared types and every type a
 * declared type names as a parent. A type that only ports use, with no declared child, has no card, so a design that
 * declares nothing shows none.
 */
export function shownEventTypes(model, order = eventTypeOrder(model)) {
  const declared = model.eventTypes ?? [];
  const shown = new Set([...declared.map(item => item.id), ...declared.flatMap(item => item.parents ?? [])]);
  return order.types.filter(type => shown.has(type));
}

/**
 * Each shown type's layer: 0 for a root, otherwise one more than its deepest parent, so every parent sits in a layer
 * above each of its children.
 */
export function eventTypeLayers(order, types) {
  const layers = new Map();
  const layerOf = (type, visiting = new Set()) => {
    if (layers.has(type)) return layers.get(type);
    // A cycle, which validation refuses, cannot make the layering loop.
    if (visiting.has(type)) return 0;
    visiting.add(type);
    const parents = order.parents(type);
    const layer = parents.length ? 1 + Math.max(...parents.map(parent => layerOf(parent, visiting))) : 0;
    visiting.delete(type);
    layers.set(type, layer);
    return layer;
  };
  for (const type of types) layerOf(type);
  return layers;
}

/**
 * What a type's messages weigh on the network: `{ own }` its own size; `{ inherited, from }` the one size its parents
 * resolve to and the parents it comes from; `{ conflict }` the parents' different sizes (the type must state its own);
 * `{ fallback }` the network's default size, when nothing sets one.
 */
export function eventTypePayload(model, type, order = eventTypeOrder(model)) {
  const own = model.eventSizes ?? {};
  if (Object.hasOwn(own, type)) return { own: own[type] };
  const { sizes, conflicts } = resolvedEventSizes(model, order);
  const conflict = conflicts.find(item => item.type === type);
  if (conflict) return { conflict: conflict.inherited };
  if (sizes[type] === undefined) return { fallback: defaultSizeClass.bytes };
  return { inherited: sizes[type], from: order.parents(type).filter(parent => sizes[parent] === sizes[type]) };
}

/** The payload as a line of text: `2,000 B`, `inherits 2,000 B from Upload`, `1,024 B, the network default`, or a conflict. */
export function payloadText(payload) {
  if (payload.own !== undefined) return bytesText(payload.own);
  if (payload.inherited !== undefined) return `inherits ${bytesText(payload.inherited)} from ${listed.format(payload.from)}`;
  if (payload.conflict) {
    return `inherits ${listed.format(payload.conflict.map(({ from, bytes }) => `${bytesText(bytes)} from ${from}`))}: give it its own size`;
  }
  return `${bytesText(payload.fallback)}, the network default`;
}

/** Every port of a component type or an assembly boundary, as `{ owner, port, record }`. */
function portsOf(model) {
  const owners = [...model.types.map(type => ({ owner: type.id, ports: [...type.inputs, ...type.outputs] })),
    ...(model.assemblyLibrary ?? []).map(definition => ({ owner: definition.id, ports: [...definition.inputs, ...definition.outputs] }))];
  return owners.flatMap(({ owner, ports }) => ports.map(record => ({ owner, record })));
}

const rolesOf = model => (model.connectorTypes ?? []).flatMap(type => type.roles.map(record => ({ owner: type.id, record })));

/**
 * What uses `type`, each named in the Studio's words: the ports and connector roles that carry it, the types declared as
 * its subtypes, the rules that handle it, the sends that state it, and the workloads that draw or measure it. Its own
 * declaration and its own payload size are not uses.
 */
export function eventTypeUsers(model, type) {
  const users = [];
  for (const { owner, record } of portsOf(model)) if (record.event === type) users.push(`port ${owner}.${record.id}`);
  for (const { owner, record } of rolesOf(model)) if (record.event === type) users.push(`role ${owner}.${record.id}`);
  for (const item of model.eventTypes ?? []) if (item.parents?.includes(type)) users.push(`subtype ${item.id}`);
  for (const component of model.types) {
    for (const handler of component.handlers) {
      if (handler.event === type) users.push(`the rule of ${component.id} for ${handler.input}`);
      const sends = new Set(handler.outcomes.flatMap(outcome => Object.entries(outcome.emitAs ?? {})
        .filter(([, sent]) => sent === type).map(([output]) => output)));
      for (const output of sends) users.push(`a send of ${component.id} on ${output}`);
    }
  }
  for (const workload of model.workloads) {
    if (workload.mix?.some(entry => entry.event === type)) users.push(`the arrival mix of ${workload.id}`);
    if (workload.completionEvent === type) users.push(`the completion of ${workload.id}`);
    for (const observation of workload.observations ?? []) {
      if (observation.event === type) users.push(`milestone ${observation.id} of ${workload.id}`);
    }
  }
  return users;
}

/**
 * The types `type` may take as a new parent: known types other than itself, its current parents, its subtypes (any of
 * which would make it its own ancestor) and the monitoring types, in the order's order.
 */
export function eventTypeParentChoices(model, type, order = eventTypeOrder(model)) {
  const parents = new Set(order.parents(type));
  return order.types.filter(candidate => candidate !== type && !parents.has(candidate)
    && !order.isA(candidate, type) && !monitoringEventTypes.has(candidate));
}

/** Declare a new event type, `Event1`, `Event2`, …, the first such name that is not a type yet. Returns its name. */
export function addEventType(model) {
  const id = unusedId('Event', eventTypeOrder(model).types);
  (model.eventTypes ??= []).push({ id, parents: [] });
  return id;
}

const declarationOf = (model, type) => model.eventTypes?.find(item => item.id === type);

/** Rename `from` to `to` in every place that names it: ports, roles, sizes, declarations, rules, sends, mixes and filters. */
export function renameEventType(model, from, to) {
  if (from === to) return;
  if (eventTypeOrder(model).has(to)) throw new Error(`${to} is already an event type. Choose another name.`);
  const rename = value => (value === from ? to : value);
  for (const { record } of [...portsOf(model), ...rolesOf(model)]) record.event = rename(record.event);
  if (model.eventSizes && Object.hasOwn(model.eventSizes, from)) {
    model.eventSizes = Object.fromEntries(Object.entries(model.eventSizes).map(([type, bytes]) => [rename(type), bytes]));
  }
  for (const item of model.eventTypes ?? []) {
    item.id = rename(item.id);
    item.parents = item.parents.map(rename);
  }
  for (const component of model.types) {
    for (const handler of component.handlers) {
      if (handler.event !== undefined) handler.event = rename(handler.event);
      for (const outcome of handler.outcomes) {
        if (outcome.emitAs) outcome.emitAs = Object.fromEntries(Object.entries(outcome.emitAs).map(([output, sent]) => [output, rename(sent)]));
      }
    }
  }
  for (const workload of model.workloads) {
    for (const entry of workload.mix ?? []) entry.event = rename(entry.event);
    if (workload.completionEvent !== undefined) workload.completionEvent = rename(workload.completionEvent);
    for (const observation of workload.observations ?? []) {
      if (observation.event !== undefined) observation.event = rename(observation.event);
    }
  }
}

/** Give `type` these parents, declaring it when it was not declared yet. */
export function setEventTypeParents(model, type, parents) {
  const declaration = declarationOf(model, type);
  if (declaration) declaration.parents = [...parents];
  else (model.eventTypes ??= []).push({ id: type, parents: [...parents] });
}

/** Give `type` its own payload size in bytes, or with null let it inherit again. */
export function setEventTypeSize(model, type, bytes) {
  if (bytes !== null) {
    model.eventSizes = { ...model.eventSizes, [type]: bytes };
    return;
  }
  if (!model.eventSizes || !Object.hasOwn(model.eventSizes, type)) return;
  const { [type]: removed, ...rest } = model.eventSizes;
  if (Object.keys(rest).length) model.eventSizes = rest;
  else delete model.eventSizes;
}

/** Remove the declaration of `type` and its own size, refused while anything still uses it, naming what does. */
export function removeEventType(model, type) {
  const users = eventTypeUsers(model, type);
  if (users.length) throw new Error(`${type} is still used by ${listed.format(users)}. Change or remove these first.`);
  model.eventTypes = (model.eventTypes ?? []).filter(item => item.id !== type);
  if (!model.eventTypes.length) delete model.eventTypes;
  setEventTypeSize(model, type, null);
}
