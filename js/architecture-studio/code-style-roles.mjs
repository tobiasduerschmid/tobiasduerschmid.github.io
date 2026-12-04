// The roles of the Studio's style profiles that a framework base class can enforce, and what each enforces. A role's
// allow-routes rules say over which connectors its members may send (and, where a route fixes it, whether the caller
// waits for the reply). Each role class derives directly from the framework's one shared base, `SendsOnlyOver`, which
// makes the check where an output is bound, and states its own list of connector classes (and whether a call must
// wait) in a line or two. The classes are named in the course's vocabulary only. A role gets a class only when its
// routes leave out some connector (or every one: it binds no output to a connector). A role that may send over every
// connector would get a class that restricts nothing, and a role a connector may play needs no class (its connector
// class shows it); the Studio checks their rules.
import { isMonitoringKind, namedConnectorProtocols, styleProfiles } from './analysis.mjs';
import { lineModes, typedConnectorKinds } from './connector-catalog.mjs';

/**
 * Every connector a route can name: the line modes, then the catalog's kinds. A monitoring connector belongs to its
 * watchdog and no route names it, so a role that may send over every other connector restricts nothing.
 */
const everyMode = [...lineModes.map(({ mode }) => mode), ...Object.keys(namedConnectorProtocols).filter(kind => !isMonitoringKind(kind))];

/**
 * Plain role names that would collide with a class every language already has: `Object` is the root class of Java
 * and of TypeScript's types, so such a role is prefixed with its profile as if its name were shared.
 */
const takenNames = new Set(['Object']);

const pascal = id => id.split(/[^A-Za-z0-9]+/).filter(Boolean).map(word => `${word[0].toUpperCase()}${word.slice(1)}`).join('');
const sameModes = (left, right) => left.length === right.length && left.every(mode => right.includes(mode));

/** What the routes from `role` permit: the modes, and whether the caller waits when every such route says so. */
function sendsOver(profile, role) {
  const routes = profile.rules.filter(rule => rule.kind === 'allow-routes').flatMap(rule => rule.routes);
  const from = routes.filter(route => route.from === role);
  const blocking = [...new Set(from.map(route => route.blocking))];
  return {
    named: routes.some(route => route.from === role || route.to === role),
    modes: [...new Set(from.flatMap(route => route.modes))],
    // Routes that disagree on waiting cannot be enforced by one class.
    waits: blocking.length === 1 && blocking[0] !== undefined ? blocking[0] : null,
    mixedWaits: blocking.length > 1 && blocking.some(value => value !== undefined),
  };
}

/** Whether two route summaries permit the same: the same modes, in any order, and the same rule on waiting. */
const samePermission = (left, right) => sameModes(left.modes, right.modes) && left.waits === right.waits;

function computeRoles() {
  const candidates = Object.entries(styleProfiles).flatMap(([profileId, profile]) => Object.keys(profile.roles)
    .filter(role => !profile.roles[role].connectorMember)
    .map(role => ({ profile: profileId, role, ...sendsOver(profile, role) }))
    .filter(item => item.named && !item.mixedWaits && everyMode.some(mode => !item.modes.includes(mode))));
  // One class per role name and permission; a name that permits differently in several profiles is prefixed.
  const classes = [];
  for (const item of candidates) {
    const same = classes.find(entry => entry.role === item.role && samePermission(entry, item));
    if (same) same.members.push(item.profile);
    else classes.push({ role: item.role, firstProfile: item.profile, modes: item.modes, waits: item.waits, members: [item.profile] });
  }
  for (const entry of classes) {
    const shared = classes.filter(other => other.role === entry.role).length > 1 || takenNames.has(pascal(entry.role));
    entry.className = shared ? `${pascal(entry.firstProfile)}${pascal(entry.role)}` : pascal(entry.role);
    entry.concept = `role:${entry.firstProfile}/${entry.role}`;
  }
  return candidates.map(({ profile, role }) => {
    const entry = classes.find(item => item.role === role && item.members.includes(profile));
    return Object.freeze({ profile, role, concept: entry.concept, className: entry.className,
      bindsOver: entry.modes, waits: entry.waits });
  });
}

const roles = Object.freeze(computeRoles());

/**
 * The roles a framework base class enforces, one entry per profile and role. Several entries share a concept when a
 * role name permits the same connectors in several profiles; the concept is named for the first of them.
 * @returns {readonly { profile: string, role: string, concept: string, className: string,
 *   bindsOver: string[], waits: boolean|null }[]}
 *   `bindsOver` lists the modes (`queue`, `call`, `dispatch` and catalog kinds) its outputs may bind over, `waits`
 *   whether a call it makes must wait for its reply (null: either).
 */
export function enforcingRoles() {
  return roles;
}

/** The base class entry of a role of a profile, or undefined when the Studio checks the role's rules instead. */
export const roleClassOf = (profile, role) => roles.find(item => item.profile === profile && item.role === role);

/**
 * The framework concepts a mode names: its line class, or every catalog connector of that kind (an asynchronous
 * call–return is a call–return too, but never one whose caller waits).
 * @param {string} mode
 * @param {boolean|null} [waits]
 * @returns {string[]}
 */
export function modeConcepts(mode, waits = null) {
  if (lineModes.some(item => item.mode === mode)) return waits === false && mode === 'call' ? [] : [`line:${mode}`];
  return typedConnectorKinds.filter(entry => entry.kind === mode)
    .filter(entry => waits === null || (entry.settings?.blocking === false) !== waits)
    .map(entry => `connector:${entry.id}`);
}

/**
 * The framework classes a role class lets its outputs be bound over, as concepts, in the order of its routes.
 * @param {{ bindsOver: string[], waits: boolean|null }} role
 * @returns {string[]}
 */
export const permittedConcepts = ({ bindsOver, waits }) => bindsOver.flatMap(mode => modeConcepts(mode, waits));

/**
 * What a role class enforces, as segments of a comment (words and `{ concept }`), the same words its framework class
 * states: `binds its outputs only over Queued or Pipe`, or, with an empty list, `binds no output to a connector`. A
 * role class may still declare and send on an output that binds to nothing (one that completes a workload, say).
 * @param {{ bindsOver: string[], waits: boolean|null }} role
 */
export function enforcedSegments(role) {
  const concepts = permittedConcepts(role);
  if (!concepts.length) return ['binds no output to a connector'];
  const listed = concepts.flatMap((concept, index) => [...(index === 0 ? [] : [index === concepts.length - 1 ? ' or ' : ', ']), { concept }]);
  const waiting = role.waits === null ? [] : [`, where the caller ${role.waits ? 'waits' : 'does not wait'} for the reply`];
  return ['binds its outputs only over ', ...listed, ...waiting];
}

/** Each role base class once, in the order of the profiles: its concept, class name and what it permits. */
export function roleClasses() {
  const seen = new Map();
  for (const role of roles) if (!seen.has(role.concept)) seen.set(role.concept, role);
  return [...seen.values()].map(({ concept, className, bindsOver, waits }) => ({ concept, className, bindsOver, waits }));
}
