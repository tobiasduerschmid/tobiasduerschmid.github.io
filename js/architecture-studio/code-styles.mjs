// The style part of the architectural code model. Roles belong to occurrences, classes to types. A role class (a
// subclass of the shared base `SendsOnlyOver` with its own connector classes, code-style-roles.mjs) refuses every
// binding over another connector, while the Studio checks a claim's rules only between members of the claim. So a type's class extends a role
// class only when that is true for everything the class does: the first claim that names the type gives all its
// occurrences one role that has a class; every occurrence of the type in the whole design is a member of that claim;
// every binding of every occurrence stays between members of the claim; and each binding it sends over is one the
// role class allows. Otherwise the class extends Component and each creation line states its role, once per claim.
// An assembly class never extends a role class (it holds its members); its occurrences state their roles.
// A style claim's own reading is a comment block: each role with its base class and the classes that extend it, why a
// type with a role extends Component, then each rule with the part a class enforces ("holds in the code") and the
// part the Studio checks. Comment lines are segments: words, names of model elements (`{ target }`) and framework
// classes (`{ concept }`); printers resolve the names and write the comment syntax.
import { namedConnectorProtocols, styleProfiles } from './analysis.mjs';
import { hasOrigin, originMark } from './code-comments.mjs';
import { authored, codeMember as member } from './code-members.mjs';
import { enforcedSegments, modeConcepts, permittedConcepts, roleClassOf } from './code-style-roles.mjs';
import { codeTargetKey } from './code-targets.mjs';
import { catalogEntryOf } from './connector-catalog.mjs';
import { styleRequirements } from './style-guidance.mjs';

const list = value => (Array.isArray(value) ? value : []);
const knownClaims = model => list(model.styleClaims).filter(claim => Object.hasOwn(styleProfiles, claim?.profile));
const styleOrigin = (claim, role) => ({ kind: 'style', claim: claim.id, role, label: styleProfiles[claim.profile].label });
const sameOrigin = (left, right) => left?.kind === 'style' && left.claim === right.claim && left.role === right.role;
const ownerOf = endpoint => String(endpoint ?? '').split('.')[0];
const wiringId = codeTargetKey({ kind: 'wiring', id: '' });
const definitionUnitId = id => codeTargetKey({ kind: 'assembly-definition', id });
const typeUnitId = id => codeTargetKey({ kind: 'type', id });
const occurrenceTarget = (scope, kind, id) => (scope === undefined ? { kind, id } : { kind, id, scope });

/** The assembly definition an occurrence path (`left/inner`) leads to, or undefined. */
function definitionAt(model, path) {
  let scope = model;
  for (const name of String(path).split('/')) {
    const occurrence = list(scope?.assemblies).find(item => item.id === name);
    scope = occurrence && list(model.assemblyLibrary).find(item => item.id === occurrence.definition);
  }
  return scope === model ? undefined : scope;
}

/** The kind of member an occurrence id of a scope is, or null for an id the scope does not declare. */
function occurrenceKind(record, id) {
  if (list(record?.instances).some(item => item.id === id)) return 'instance';
  if (list(record?.assemblies).some(item => item.id === id)) return 'assembly';
  if (list(record?.connectorInstances).some(item => item.id === id)) return 'connector';
  return null;
}

/** The framework concept a connector type's instances are, and whether a sender over it waits for the reply. */
function connectorSends(model, connector) {
  const type = list(model.connectorTypes).find(item => item.id === connector.type);
  if (!type || type.elements || !Object.hasOwn(namedConnectorProtocols, type.kind)) return { concept: null, waits: false };
  const entry = catalogEntryOf(type);
  const settings = { ...type.settings, ...connector.settings };
  return { concept: entry ? `connector:${entry.id}` : null, waits: type.kind === 'call-return' && settings.blocking !== false };
}

/**
 * Every binding of an occurrence in its scope: the members at its other ends (`to`; empty when it leaves the scope
 * through a boundary port), and, for a binding it sends over, the connector's concept and whether the sender waits.
 */
function bindingsOf(model, record, id) {
  const lines = list(record.connections).flatMap(link => {
    if (ownerOf(link.from) === id) return [{ to: [ownerOf(link.to)], sends: { concept: `line:${link.mode}`, waits: link.mode === 'call' } }];
    return ownerOf(link.to) === id ? [{ to: [ownerOf(link.from)] }] : [];
  });
  const attachments = list(record.connectorInstances).flatMap(connector => {
    const type = list(model.connectorTypes).find(item => item.id === connector.type);
    const others = list(connector.attachments).map(item => ownerOf(item.endpoint)).filter(owner => owner !== id);
    return list(connector.attachments).filter(item => ownerOf(item.endpoint) === id).map(attachment => {
      const role = list(type?.roles).find(item => item.id === attachment.role);
      const sends = role?.direction === 'input' && (role.phase ?? 'request') === 'request';
      return { to: [connector.id], via: others, ...(sends && { sends: connectorSends(model, connector) }) };
    });
  });
  const boundary = [...list(record.inputs).map(port => port.to), ...list(record.outputs).map(port => port.from)]
    .filter(endpoint => ownerOf(endpoint) === id).map(() => ({ to: [] }));
  return [...lines, ...attachments, ...boundary];
}

/**
 * Each claim with its scope: the record it is declared in (the effective design, or the assembly definition of its
 * occurrence), the unit that creates its members, the role of each member (a replica plays its template's role),
 * and its members.
 */
function claimScopes(model, effective, replicaOf) {
  return knownClaims(model).flatMap(claim => {
    const atTop = claim.inAssembly === undefined;
    const record = atTop ? effective : definitionAt(model, claim.inAssembly);
    if (!record) return [];
    const roles = new Map();
    for (const [role, ids] of Object.entries(claim.roles ?? {})) for (const id of list(ids)) if (!roles.has(id)) roles.set(id, role);
    if (atTop) for (const [replica, source] of replicaOf) if (roles.has(source) && !roles.has(replica)) roles.set(replica, roles.get(source));
    const explicit = Array.isArray(claim.scope) ? claim.scope : list(claim.scope?.instances);
    const members = new Set([...roles.keys(), ...explicit]);
    if (atTop) for (const [replica, source] of replicaOf) if (members.has(source)) members.add(replica);
    const scope = atTop ? undefined : record.id;
    return [{ claim, record, scope, unitId: atTop ? wiringId : definitionUnitId(record.id), roles, members }];
  });
}

/** Every occurrence of a component type in the design: in the effective top level and in each assembly definition. */
function occurrencesOf(model, effective, typeId) {
  return [effective, ...list(model.assemblyLibrary)].flatMap(record => list(record.instances)
    .filter(item => item.type === typeId).map(item => ({ record, id: item.id, scope: record === effective ? undefined : record.id })));
}

/** Why a type's class cannot extend the role class a claim gives it, as segments; null when it can. */
function obstacle(model, effective, scoped, typeId, base) {
  const type = { target: { kind: 'type', id: typeId } };
  const occurrences = occurrencesOf(model, effective, typeId);
  const inClaim = occurrences.filter(item => item.record === scoped.record);
  const played = [...new Set(inClaim.map(item => scoped.roles.get(item.id)).filter(Boolean))];
  if (played.length > 1) {
    const plays = inClaim.filter(item => scoped.roles.has(item.id))
      .flatMap((item, index) => [index ? ', ' : '', { target: occurrenceTarget(item.scope, 'instance', item.id) }, ` ${scoped.roles.get(item.id)}`]);
    return [type, ' extends Component: its occurrences play different roles (', ...plays, ')'];
  }
  const outside = occurrences.find(item => item.record !== scoped.record || !scoped.roles.has(item.id));
  if (outside) return [type, ' extends Component: ', { target: occurrenceTarget(outside.scope, 'instance', outside.id) }, ' lies outside the claim'];
  const allowed = permittedConcepts(base);
  for (const item of inClaim) {
    const at = { target: occurrenceTarget(item.scope, 'instance', item.id) };
    for (const binding of bindingsOf(model, item.record, item.id)) {
      // A line stays inside when its other end is a member; an attachment when its connector is one, or every
      // other end of the connector is.
      const member = id => scoped.members.has(id);
      const inside = binding.to.length > 0 && (binding.to.every(member) || (binding.via !== undefined && binding.via.every(member)));
      if (!inside) return [type, ' extends Component: ', at, ' has a binding that leaves the claim'];
      const { sends } = binding;
      const waitsWrong = base.waits !== null && base.waits !== sends?.waits;
      if (sends && !(allowed.includes(sends.concept) && !waitsWrong)) {
        const over = sends.concept ? [{ concept: sends.concept }] : ['a connector class of the design'];
        // A connector of the role's modes that only fails on waiting is named as such.
        const ofModes = base.bindsOver.flatMap(mode => modeConcepts(mode)).includes(sends.concept);
        const waiting = ofModes && waitsWrong ? [`, a call whose caller ${sends.waits ? 'waits' : 'does not wait'}`] : [];
        return [type, ' extends Component: ', at, ' sends over ', ...over, ...waiting,
          `, which the ${scoped.roles.get(item.id)} role does not allow`];
      }
    }
  }
  return null;
}

/**
 * What the design's style claims decide in its code, for the effective design that tactics leave: each class's base
 * (`bases`, by unit id), the roles of later claims each class names in a comment (`others`), the origins of the
 * creation lines that state a role (`creations`: unit id to member id to origins), and per claim why a type with a
 * role extends Component (`obstacles`: claim id to segments, one line each).
 * @param {object} model The authored design.
 * @param {object} effective The top level as the recorded tactics leave it.
 * @param {Map<string, string>} replicaOf Each replica a tactic added at the top level, to the component it copies.
 */
export function styleDecisions(model, effective = model, replicaOf = new Map()) {
  const scopes = claimScopes(model, effective, replicaOf);
  const bases = new Map();
  const others = new Map();
  const obstacles = new Map(scopes.map(scoped => [scoped.claim.id, []]));
  for (const type of list(effective.types)) {
    const naming = scopes.filter(scoped => list(scoped.record.instances).some(item => item.type === type.id && scoped.roles.has(item.id)));
    if (!naming.length) continue;
    const [first, ...rest] = naming;
    const rolesOf = scoped => [...new Set(list(scoped.record.instances).filter(item => item.type === type.id)
      .map(item => scoped.roles.get(item.id)).filter(Boolean))];
    const [role, ...more] = rolesOf(first);
    const base = !more.length && roleClassOf(first.claim.profile, role);
    const why = base ? obstacle(model, effective, first, type.id, base) : more.length && obstacle(model, effective, first, type.id, {});
    if (why) obstacles.get(first.claim.id).push(why);
    // Every later claim that names the type says why its class is what it is, unless the class names its role.
    for (const scoped of rest) {
      if (rolesOf(scoped).length > 1) obstacles.get(scoped.claim.id).push(obstacle(model, effective, scoped, type.id, {}));
      else if (!base || why) {
        obstacles.get(scoped.claim.id).push([{ target: { kind: 'type', id: type.id } },
          ` extends Component: only the first claim that names it, ${first.claim.id}, decides its base class`]);
      }
    }
    if (!base || why) continue;
    bases.set(typeUnitId(type.id), { concept: base.concept, origin: styleOrigin(first.claim, role) });
    others.set(typeUnitId(type.id), rest.filter(scoped => rolesOf(scoped).length === 1)
      .map(scoped => styleOrigin(scoped.claim, rolesOf(scoped)[0])));
  }
  // A role the class states, by its base or a comment, is not stated again on the creation line.
  const statedByClass = (typeId, origin) => sameOrigin(bases.get(typeUnitId(typeId))?.origin, origin)
    || (others.get(typeUnitId(typeId)) ?? []).some(other => sameOrigin(other, origin));
  const creations = new Map();
  for (const scoped of scopes) {
    const members = creations.get(scoped.unitId) ?? creations.set(scoped.unitId, new Map()).get(scoped.unitId);
    for (const [id, role] of scoped.roles) {
      const kind = occurrenceKind(scoped.record, id);
      const origin = styleOrigin(scoped.claim, role);
      const typeId = list(scoped.record.instances).find(item => item.id === id)?.type;
      if (!kind || (typeId && statedByClass(typeId, origin))) continue;
      const key = codeTargetKey(occurrenceTarget(scoped.scope, kind, id));
      members.set(key, [...(members.get(key) ?? []), origin]);
    }
  }
  return { bases, others, creations, obstacles };
}

/**
 * The comment members a class gets for the roles that claims after the first give it.
 * @param {ReturnType<typeof styleDecisions>} decisions
 * @param {string} unitId
 */
export function otherRoleMembers(decisions, unitId) {
  return (decisions.others.get(unitId) ?? []).map(origin => member('comment', { kind: 'style-claim', id: origin.claim },
    { ...origin, text: originMark(origin) }, [], origin));
}

const joinedSegments = (items, word) => items.flatMap((item, index) => [
  ...(index === 0 ? [] : [index === items.length - 1 ? ` ${word} ` : ', ']), item]);
const nameOf = target => ({ target });
const words = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/**
 * What a rule says the code holds: for an allow-routes rule, each routed role whose role class every component in it
 * extends holds what that class enforces, in the words its framework class states (`binds its outputs only over …`,
 * `binds no output to a connector`); which roles may receive, and what the other roles send, the Studio checks.
 * Any other rule is the Studio's as a whole.
 */
function verdictLines(rule, roleFacts) {
  if (rule.kind !== 'allow-routes') return [['checked by the Studio']];
  const routed = new Set(rule.routes.flatMap(route => [route.from, route.to]));
  const facts = roleFacts.filter(fact => routed.has(fact.role));
  const held = facts.filter(fact => fact.held);
  if (!held.length) return [['checked by the Studio']];
  const open = facts.filter(fact => !fact.held).map(fact => fact.role);
  return [
    ...held.map(fact => [{ concept: fact.base.concept }, ' ', ...enforcedSegments(fact.base), ' — holds in the code']),
    [`which roles may receive${open.length ? `, and what ${words(open)} send${open.length === 1 ? 's' : ''}` : ''} — checked by the Studio`],
  ];
}

/** A long requirement sentence as lines, one clause each. */
const clauses = text => text.split('; ').map((part, index, all) => [`${part}${index < all.length - 1 ? ';' : ''}`]);

/**
 * The comment block of each style claim: its heading, a member per role, a note per type with a role that extends
 * Component, a member per rule.
 * @param {object} model The authored design.
 * @param {import('./code-model.mjs').Unit[]} units The design's units, with their bases and origins decided.
 * @param {ReturnType<typeof styleDecisions>} decisions
 * @returns {import('./code-model.mjs').Unit[]}
 */
export function styleClaimUnits(model, units, decisions) {
  return knownClaims(model).map(claim => {
    const profile = styleProfiles[claim.profile];
    const ofRole = role => origin => sameOrigin(origin, { claim: claim.id, role });
    const extending = role => units.filter(unit => ofRole(role)(unit.base?.origin));
    const naming = role => units.filter(unit => unit.members.some(item => item.target.kind === 'style-claim' && ofRole(role)(item.origin)));
    const stating = role => units.flatMap(unit => unit.members.filter(item => item.kind === 'creation'
      && hasOrigin(item.origin, ofRole(role))).map(item => item.target));
    const assigned = new Set(Object.entries(claim.roles ?? {}).filter(([, ids]) => list(ids).length).map(([role]) => role));
    const roleFacts = Object.keys(profile.roles).map(role => {
      const base = roleClassOf(claim.profile, role);
      const extenders = extending(role);
      const stated = stating(role);
      // A role holds in the code when it has members, all of them created from classes that extend its role class.
      const held = Boolean(base) && assigned.has(role) && extenders.length > 0
        && !stated.some(target => target.kind === 'instance' || target.kind === 'assembly');
      return { role, base, extenders, stated, held };
    });
    const target = { kind: 'style-claim', id: claim.id };
    const roleMembers = roleFacts.map(({ role, base, extenders, stated }) => {
      const reason = profile.roles[role].connectorMember ? 'a connector may play it' : 'its rules leave every connector open';
      const line = [`role ${role}: `, ...(base
        ? ['base class ', { concept: base.concept }, ...(extenders.length
          ? [', extended by ', ...joinedSegments(extenders.map(unit => nameOf(unit.target)), 'and')]
          : [', extended by no class of this design'])]
        : [`no base class, since ${reason}`]),
      ...(naming(role).length ? ['; named in a comment of ', ...joinedSegments(naming(role).map(unit => nameOf(unit.target)), 'and')] : [])];
      const statedLine = stated.length ? [['stated on the creation of ', ...joinedSegments(stated.map(nameOf), 'and')]] : [];
      return member('comment', { kind: 'style-role', id: `${claim.id}/${role}` }, { role, lines: [line, ...statedLine] });
    });
    const notes = (decisions.obstacles.get(claim.id) ?? []).map(line => {
      const typeId = line[0].target.id;
      return member('comment', { kind: 'style-note', id: `${claim.id}/${typeId}` }, { type: typeId, lines: [line] });
    });
    const sentences = styleRequirements(profile).slice(1);
    const ruleMembers = profile.rules.map((rule, index) => {
      const [first, ...rest] = clauses(sentences[index]);
      return member('comment', { kind: 'style-rule', id: `${claim.id}/${rule.id}` }, {
        rule: rule.id, lines: [[`rule ${rule.id}: ${first[0]}`], ...rest, ...verdictLines(rule, roleFacts)],
      });
    });
    const where = claim.inAssembly === undefined ? '' : `, inside ${claim.inAssembly}`;
    return {
      id: codeTargetKey(target), kind: 'comment-block', name: claim.id, base: null, target, origin: authored,
      data: {
        heading: `style claim ${claim.id}: ${profile.label}${where}`,
        // The base classes of the roles it gives components, which its Code view shows.
        bases: roleFacts.filter(fact => fact.base && assigned.has(fact.role)).map(fact => fact.base.concept),
      },
      members: [...roleMembers, ...notes, ...ruleMembers],
    };
  });
}

/**
 * The focus of a style claim: its comment block; then the classes that extend its roles' base classes, the classes
 * that name its roles in a comment, and the wiring whose creation lines state them; then the base classes of the
 * roles it assigns and the connector classes of the connectors that play one.
 */
export const styleFocusByKind = {
  'style-claim'(codeModel, target) {
    const key = codeTargetKey(target);
    const unit = codeModel.units.find(item => item.kind === 'comment-block' && item.id === key);
    if (!unit) return null;
    const ofClaim = origin => origin?.kind === 'style' && origin.claim === target.id;
    const also = codeModel.units.flatMap(item => {
      if (item === unit) return [];
      if (ofClaim(item.base?.origin)) return [{ unit: item, members: [item.id] }];
      const members = item.members.filter(entry => hasOrigin(entry.origin, ofClaim)).map(entry => entry.id);
      return members.length ? [{ unit: item, members }] : [];
    });
    const playing = codeModel.units.flatMap(item => item.members)
      .filter(entry => entry.kind === 'creation' && entry.data.concept && hasOrigin(entry.origin, ofClaim))
      .map(entry => entry.data.concept);
    const concepts = [...new Set([...unit.data.bases, ...playing])];
    return { unit, members: [unit.id, ...unit.members.map(entry => entry.id)], also, framework: concepts.map(concept => ({ concept })) };
  },
  /** A role, a note or a rule of a claim: the claim's reading with that line in focus. */
  'style-role': partOfClaim,
  'style-note': partOfClaim,
  'style-rule': partOfClaim,
};

function partOfClaim(codeModel, target) {
  const claimId = target.id.slice(0, target.id.lastIndexOf('/'));
  const whole = styleFocusByKind['style-claim'](codeModel, { kind: 'style-claim', id: claimId });
  const key = codeTargetKey(target);
  return whole?.unit.members.some(entry => entry.id === key) ? { ...whole, members: [key] } : null;
}
