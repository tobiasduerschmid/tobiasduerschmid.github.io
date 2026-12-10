// The connector part of the architectural code model: what each Library connector type is in code. A catalog type
// is a framework class, so it has no unit of its own and its instances name the framework class. A customized type
// (one with its own `elements`) is a class of the design: it composes exactly its elements, with their parameters,
// in pipeline order, and offers its roles. The focus functions here say which design unit and which framework
// classes a Code view shows for a connector type, a connector element, a role and a framework class.
// Members hold model facts only; printers decide the syntax.
import { connectorElements, namedConnectorProtocols } from './analysis.mjs';
import { frameworkConcepts } from './code-framework.mjs';
import { authored, codeMember as member } from './code-members.mjs';
import { codeTargetKey } from './code-targets.mjs';
import { catalogEntryOf, monitoringConnectorKinds } from './connector-catalog.mjs';
import { slotOf } from './connector-composition.mjs';

const list = value => (Array.isArray(value) ? value : []);
const phaseOf = role => role.phase ?? 'request';
const signature = role => `${role.direction}:${phaseOf(role)}`;
/** A type the engine knows how to compose; a draft may name a kind that does not exist. */
const composable = type => Boolean(type) && Object.hasOwn(namedConnectorProtocols, type.kind);
const elementTarget = (typeId, slot) => ({ kind: 'connector-element', id: `${typeId}.${slot}` });
const roleTarget = (typeId, roleId) => ({ kind: 'role', id: `${typeId}.${roleId}` });

/** `Owner.part` split at its last dot; null without one. */
function ownedPart(id) {
  const dot = id.lastIndexOf('.');
  return dot > 0 && dot < id.length - 1 ? { owner: id.slice(0, dot), part: id.slice(dot + 1) } : null;
}

/**
 * The framework connector of a type's catalog entry: its own class for a catalog type, its base for a customized one.
 * A monitoring type's elements are fixed, so its class is the framework's monitoring connector of its kind.
 */
export function catalogConcept(type) {
  const entry = composable(type) ? catalogEntryOf(type) ?? monitoringConnectorKinds.find(item => item.kind === type.kind) : undefined;
  return entry ? `connector:${entry.id}` : null;
}

/** The framework's id of a role of the type: the role of the kind with the same direction and phase. */
function frameworkRole(type, role) {
  return namedConnectorProtocols[type.kind].roles.find(item => signature(item) === signature(role))?.id;
}

/** Whether a connector type joins branches: its pipeline has a Join, whose continuation a receiver's role types. */
export const joinsBranches = type => composable(type) && connectorElements(type).some(element => element.element === 'join');

/** The type's elements in pipeline order, each with its slot and its parameters (the type's settings applied). */
function elementsOf(type) {
  return connectorElements(type).map(element => {
    const { element: name, ...parameters } = element;
    return { slot: slotOf(element), element: name, parameters };
  });
}

/**
 * The settings the creation of a connector instance passes. A customized type's class already composes the type's
 * settings, so only the instance's own are passed; a catalog type passes the type's and the instance's, without the
 * ones its catalog entry fixes (an asynchronous call–return does not say it does not block).
 * @param {object|undefined} type
 * @param {object} [instanceSettings]
 */
export function creationSettings(type, instanceSettings = {}) {
  if (!composable(type) || type.elements) return { ...instanceSettings };
  const fixed = catalogEntryOf(type)?.settings ?? {};
  return Object.fromEntries(Object.entries({ ...type.settings, ...instanceSettings })
    .filter(([key, value]) => fixed[key] !== value));
}

/**
 * The roles a catalog type names otherwise than its framework class does: framework role id to the type's role id.
 * A customized type declares its roles in its own class, so it renames none.
 * @param {object|undefined} type
 * @returns {Record<string, string>}
 */
export function renamedRoles(type) {
  if (!composable(type) || type.elements) return {};
  return Object.fromEntries(list(type.roles).map(role => [frameworkRole(type, role), role.id])
    .filter(([framework, own]) => framework && framework !== own));
}

function connectorClass(type) {
  const target = { kind: 'connector-type', id: type.id };
  return {
    id: codeTargetKey(target), kind: 'connector-class', name: type.id, base: { concept: 'connector' }, target,
    origin: authored,
    members: [
      ...elementsOf(type).map(({ slot, element, parameters }) => member('compose', elementTarget(type.id, slot),
        { element, slot, concept: `element:${element}`, parameters })),
      ...list(type.roles).map(role => member('role', roleTarget(type.id, role.id),
        { role: role.id, direction: role.direction, phase: phaseOf(role) })),
    ],
  };
}

/**
 * One class per customized connector type of the design.
 * @param {object} model
 * @returns {import('./code-model.mjs').Unit[]}
 */
export function connectorClasses(model) {
  return list(model.connectorTypes).filter(type => type.elements && composable(type)).map(connectorClass);
}

/**
 * The facts of every Library connector type that a Code view of a type, an element or a role needs, also for the
 * catalog types that have no unit of their own.
 * @param {object} model
 * @returns {{ id: string, concept: string|null, settings: object, elements: object[],
 *   roles: { id: string, framework?: string }[] }[]}
 */
export function connectorTypeFacts(model) {
  return list(model.connectorTypes).filter(composable).map(type => ({
    id: type.id, concept: catalogConcept(type), settings: creationSettings(type), elements: elementsOf(type),
    roles: list(type.roles).map(role => ({ id: role.id, framework: frameworkRole(type, role) })),
  }));
}

const factsOf = (codeModel, typeId) => list(codeModel.connectorTypes).find(type => type.id === typeId);
const classOf = (codeModel, typeId) => codeModel.units.find(unit => unit.kind === 'connector-class'
  && unit.target.id === typeId);

/** The attachments that use a role of a type, in the first scope that has any: the system, then assembly classes. */
function attachmentsUsing(codeModel, typeId, roleId) {
  const scopes = [...codeModel.units.filter(unit => unit.kind === 'wiring'),
    ...codeModel.units.filter(unit => unit.kind === 'assembly-class')];
  for (const unit of scopes) {
    const instances = new Set(unit.members.filter(item => item.kind === 'creation' && item.data.of === 'connector'
      && item.data.type === typeId).map(item => item.data.connector));
    const members = unit.members.filter(item => item.kind === 'binding' && item.data.via === 'attachment'
      && instances.has(item.data.connector) && item.data.role === roleId).map(item => item.id);
    if (members.length) return { unit, members };
  }
  return { unit: null, members: [] };
}

/**
 * Each returns what a Code view shows for a target: the design unit (null when the design has no code of its own for
 * it), the ids in focus, further design units with their own ids in focus (`also`: the attachments that use a role of
 * a customized type), and the framework classes to show after them, each with the design's values (`parameters`) or
 * the parts of the class in focus (`focus`). Null when the target is not in the design.
 */
export const connectorFocusByKind = {
  'connector-type'(codeModel, target) {
    const type = factsOf(codeModel, target.id);
    const unit = classOf(codeModel, target.id);
    if (unit) return { unit, members: [unit.id, ...unit.members.map(item => item.id)] };
    if (!type?.concept) return null;
    const values = Object.keys(type.settings).length ? { parameters: type.settings } : {};
    return { unit: null, members: [], framework: [{ concept: type.concept, ...values }] };
  },
  'connector-element'(codeModel, target) {
    const parts = ownedPart(target.id);
    const type = parts && factsOf(codeModel, parts.owner);
    const element = type?.elements.find(item => item.slot === parts.part);
    if (!element) return null;
    const concept = `element:${element.element}`;
    const shown = { concept, parameters: element.parameters };
    const unit = classOf(codeModel, type.id);
    if (unit) return { unit, members: [codeTargetKey(elementTarget(type.id, element.slot))], framework: [shown] };
    return { unit: null, members: [], framework: [shown, ...(type.concept ? [{ concept: type.concept, focus: [concept] }] : [])] };
  },
  role(codeModel, target) {
    const parts = ownedPart(target.id);
    const type = parts && factsOf(codeModel, parts.owner);
    const role = type?.roles.find(item => item.id === parts.part);
    if (!role) return null;
    const unit = classOf(codeModel, type.id);
    const using = attachmentsUsing(codeModel, type.id, role.id);
    if (unit) {
      return { unit, members: [codeTargetKey(roleTarget(type.id, role.id))], ...(using.unit && { also: [using] }) };
    }
    const roleLine = role.framework ? [`connector-role:${role.framework}`] : [];
    const framework = type.concept ? [{ concept: type.concept, focus: roleLine }] : [];
    // A draft whose type has neither its own class nor a catalog concept has no code to show.
    return using.unit || framework.length ? { ...using, framework } : null;
  },
  concept: (codeModel, target) => (frameworkConcepts().includes(target.id)
    ? { unit: null, members: [], framework: [{ concept: target.id }] } : null),
};
