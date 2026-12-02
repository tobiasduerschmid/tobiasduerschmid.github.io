// Editing a connector type's elements: customizing a catalog preset, adding and removing the optional elements, and
// setting parameters. Every edit is checked by the engine's composition rules (`elementIssues`), and a refusal throws
// the engine's own rule text, so the editor never restates a rule. Functions mutate the draft model they are given.
import { connectorElements, elementIssues, namedConnectorProtocols, presetElements } from './analysis.mjs';
import { connectorType } from './diagram-connectors.mjs';
import { uniqueTypeId } from './connector-catalog.mjs';

/** The pipeline's slots in canonical order. The four optional ones are the palette's; the others are always present. */
export const elementSlots = Object.freeze([
  Object.freeze({ slot: 'join', label: 'Join', optional: true }),
  Object.freeze({ slot: 'shared', label: 'Shared buffer', optional: true }),
  Object.freeze({ slot: 'distribute', label: 'Distribute', optional: false }),
  Object.freeze({ slot: 'receiver', label: 'Receiver buffer', optional: true }),
  Object.freeze({ slot: 'transfer', label: 'Transfer', optional: false }),
  Object.freeze({ slot: 'deliver', label: 'Deliver', optional: false }),
  Object.freeze({ slot: 'reply', label: 'Reply', optional: true }),
]);

export const slotOf = element => (element.element === 'buffer' ? element.scope : element.element);
const rank = slot => elementSlots.findIndex(item => item.slot === slot);
const slotLabel = slot => elementSlots[rank(slot)].label;

/** A new optional element starts with the catalog's parameters: Join's, the pipe's buffer, the call's Reply. */
function catalogElement(slot) {
  if (slot === 'join') return presetElements('correlated-join')[0];
  if (slot === 'reply') return presetElements('call-return').at(-1);
  return { ...presetElements('pipe')[0], scope: slot };
}

/** Whether a type's base kind has request and reply roles, as the engine's rules ask. */
const hasCallRoles = type => namedConnectorProtocols[type.kind].roles.some(role => role.phase);

/** The first thing the engine finds wrong with `elements` on `type`, as its message, or undefined. */
function refusal(type, elements) {
  return elementIssues(elements, hasCallRoles(type))[0]?.message;
}

function customizedType(model, typeId) {
  const type = connectorType(model, typeId);
  if (!type) throw new Error(`Connector type ${typeId} is no longer available.`);
  if (!type.elements) throw new Error(`Customize ${typeId} before you change its elements.`);
  return type;
}

function commitElements(type, elements) {
  const message = refusal(type, elements);
  if (message) throw new Error(message);
  type.elements = elements;
}

/** The type's own elements, with its settings folded in, so later element edits are not overridden by settings. */
export function customizeConnectorType(type) {
  type.elements = connectorElements(type);
  delete type.settings;
  return type;
}

/** A customized copy of an instance's type, named {type}Custom, placed after it in the Library; the instance moves to it. */
export function customizeConnectorCopy(model, instance) {
  const type = connectorType(model, instance.type);
  const copy = customizeConnectorType({ ...structuredClone(type), id: uniqueTypeId(model, `${type.id}Custom`) });
  model.connectorTypes.splice(model.connectorTypes.indexOf(type) + 1, 0, copy);
  instance.type = copy.id;
  return copy;
}

/**
 * Why an optional element cannot be added to `type` now, or undefined when it can: a preset is customized first,
 * a slot takes one element, and the engine's rules decide the rest.
 */
export function elementUnavailable(type, slot) {
  if (!type.elements) return `Customize ${type.id} to add elements.`;
  if (type.elements.some(element => slotOf(element) === slot)) return `${slotLabel(slot)} is already in this connector.`;
  return refusal(type, withElement(type.elements, catalogElement(slot)));
}

function withElement(elements, element) {
  const position = elements.findIndex(item => rank(slotOf(item)) > rank(slotOf(element)));
  const next = elements.map(item => ({ ...item }));
  next.splice(position < 0 ? next.length : position, 0, element);
  return next;
}

/** Add an optional element in its canonical place. */
export function addConnectorElement(model, typeId, slot) {
  if (!elementSlots[rank(slot)]?.optional) throw new Error('Choose Join, Shared buffer, Receiver buffer or Reply.');
  const type = customizedType(model, typeId);
  const reason = elementUnavailable(type, slot);
  if (reason) throw new Error(reason);
  type.elements = withElement(type.elements, catalogElement(slot));
}

/** Remove an optional element. Distribute, Transfer and Deliver stay: every connector has one of each. */
export function removeConnectorElement(model, typeId, slot) {
  const type = customizedType(model, typeId);
  if (!elementSlots[rank(slot)]?.optional) throw new Error(`${slotLabel(slot)} stays: every connector has one Distribute, one Transfer and one Deliver.`);
  commitElements(type, type.elements.filter(element => slotOf(element) !== slot));
}

const parameterKeys = {
  join: ['timeoutMs'], buffer: ['capacity', 'whenFull'], distribute: ['to'], transfer: ['delayMs'],
  deliver: ['whenBusy', 'retryMs'], reply: ['timeoutMs', 'replyDelayMs', 'callerWaits'],
};

/**
 * Set an element's parameters from `patch`. Deliver poll takes the message queue's retry interval until one is given,
 * and drops it for reject and wait.
 */
export function setConnectorElement(model, typeId, slot, patch) {
  const type = customizedType(model, typeId);
  const elements = type.elements.map(element => {
    if (slotOf(element) !== slot) return { ...element };
    const next = { ...element };
    for (const key of parameterKeys[element.element]) if (patch[key] !== undefined) next[key] = patch[key];
    if (next.element === 'deliver') {
      if (next.whenBusy === 'poll') next.retryMs ??= presetElements('message-queue').at(-1).retryMs;
      else delete next.retryMs;
    }
    return next;
  });
  commitElements(type, elements);
}
