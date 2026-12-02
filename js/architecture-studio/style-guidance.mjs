// What a declared architectural style means where the student is looking: the requirements its profile's rules
// state, the qualities the course source gives the style, roles read off the topology, the role stereotypes the
// Architecture cards show, the toolbar's status line, and the connector choices the style allows.
import { classifyElements, connectorElements, evaluateStyleClaim, namedConnectorProtocols, styleProfiles } from './analysis.mjs';
import { lineLabel, lineModes, typedConnectorKinds } from './connector-catalog.mjs';

const listed = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const alternatives = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`);
const capitalized = text => `${text[0].toUpperCase()}${text.slice(1)}`;
const modeLabel = mode => (lineModes.some(item => item.mode === mode) ? lineLabel(mode) : namedConnectorProtocols[mode].label);

function cardinality({ minimum, maximum }) {
  if (maximum === undefined) return minimum ? `at least ${minimum}` : 'any number';
  if (minimum === maximum) return `exactly ${minimum}`;
  return minimum ? `${minimum} to ${maximum}` : `at most ${maximum}`;
}

function rolesSentence(roles) {
  const entries = Object.entries(roles).map(([role, limits]) =>
    `${role} (${cardinality(limits)}${limits.connectorMember ? '; a connector may play it' : ''})`);
  return `Roles: ${entries.join(', ')}.`;
}

function routePhrase(route) {
  const waits = route.blocking === true ? ', the caller waiting' : route.blocking === false ? ', the caller continuing' : '';
  return `${route.from} to ${route.to} by ${alternatives(route.modes.map(modeLabel))}${waits}`;
}

/** The owner of a required binding is the role every member of which needs it. */
function requiredBinding({ route, owner, distinctNeighbors = 1, sameOutput }) {
  const role = owner === 'destination' ? route.to : route.from;
  const neighbors = distinctNeighbors > 1 ? `, to at least ${distinctNeighbors} different members` : '';
  const output = sameOutput ? ' from one output' : '';
  return `Every ${role} needs a connector from ${route.from} to ${route.to}${output}${neighbors}.`;
}

// One sentence per rule kind, from the rule's own fields. A new rule kind needs its sentence here.
const ruleSentences = {
  'allow-routes': rule => `Allowed connectors: ${rule.routes.map(routePhrase).join('; ')}.`,
  'require-binding': requiredBinding,
  'require-path': rule => `A path must lead from ${rule.from} to ${rule.to}.`,
  acyclic: () => 'No cycles: events never flow back to an earlier stage.',
  'host-placement': rule => `${capitalized(listed(rule.roles))} run on ${rule.relation === 'together' ? 'the same host' : 'separate hosts'}.`,
  'distinct-types': rule => `At least ${rule.minimum} different component types play ${rule.role}.`,
  'handler-pair': rule => rule.explanation,
};

/** What a style profile requires: its roles, then one sentence per rule, generated from the rules themselves. */
export function styleRequirements(profile) {
  return [rolesSentence(profile.roles), ...profile.rules.map(rule => ruleSentences[rule.kind](rule))];
}

const dsa = (style, section, pages) =>
  `The ${style} style, in Clements et al., Documenting Software Architectures, 2nd ed., section ${section}, pp. ${pages}.`;

/**
 * What each style promotes and what it costs, paraphrased from the style guide of Documenting Software Architectures
 * (2nd ed., chapter 4). Only styles whose tradeoffs that chapter states are listed.
 */
export const styleQualities = Object.freeze({
  'pipes-and-filters': Object.freeze({
    promotes: 'Filters are independent of each other, so they can be reused, run in parallel for more throughput, and composed so that the behavior of the whole follows from the behavior of each filter.',
    costs: 'Filters interact only through pipes, connected filters must agree on the type of data each pipe carries, and each pipe needs a capacity and a rule for blocking when it is full or empty.',
    source: dsa('pipe-and-filter', '4.2.1', '158–160'),
  }),
  'client-server': Object.freeze({
    promotes: 'Common services are factored out into servers that any number of clients can use, which supports reuse and makes new clients easy to add, and replicated servers improve scalability and availability.',
    costs: 'Clients start every interaction and wait while the server completes each request, so the servers must keep up with the volume and rate of requests.',
    source: dsa('client-server', '4.3.1', '162–164'),
  }),
  'peer-to-peer': Object.freeze({
    promotes: 'Peers can join and leave with little impact, and peers with overlapping capabilities stand in for one another, which improves scalability and availability.',
    costs: 'Spreading the work across peers reduces central server storage at the expense of storing the data locally on the peers.',
    source: dsa('peer-to-peer', '4.3.2', '166–168'),
  }),
  'publish-subscribe': Object.freeze({
    promotes: 'Producers announce events without knowing their recipients, so new subscribers can be added without changing the producers.',
    costs: 'Because the recipients are unknown, a producer’s correctness cannot depend on them, and the infrastructure, not the producer, decides the order in which subscribers receive an event.',
    source: dsa('publish-subscribe', '4.4.1', '174–176'),
  }),
  repository: Object.freeze({
    promotes: 'Several components can use persistent data, and producers of data are decoupled from its consumers, which supports modifiability.',
    costs: 'Accessors interact only through the data store, so it has to manage concurrent access, persistence, fault tolerance and access control for all of them.',
    source: dsa('shared-data', '4.5.1', '178–180'),
  }),
});

const membersOf = scope => [...scope.instances, ...scope.assemblies ?? []].map(member => member.id);
const ownerOf = endpoint => endpoint.split('.')[0];
const phaseOf = role => role.phase ?? 'request';

function definitionOf(model, member) {
  return 'definition' in member
    ? model.assemblyLibrary?.find(item => item.id === member.definition)
    : model.types.find(item => item.id === member.type);
}

/** A connector instance as the style check reads it: its classified kind, whether its caller waits, its senders and receivers. */
function connectorFacts(model, instance) {
  const type = model.connectorTypes.find(item => item.id === instance.type);
  const elements = connectorElements(type, instance.settings);
  const request = direction => instance.attachments.filter(attachment => {
    const role = type.roles.find(item => item.id === attachment.role);
    return role?.direction === direction && phaseOf(role) === 'request';
  }).map(attachment => ownerOf(attachment.endpoint));
  return {
    id: instance.id, mode: classifyElements(elements, type.kind),
    blocking: elements.find(element => element.element === 'reply')?.callerWaits ?? false,
    senders: request('input'), receivers: request('output'),
  };
}

/** The scope's member-to-member edges: each line, and each sender-to-receiver pair of a connector instance. */
function memberEdges(scope, connectors) {
  const lines = scope.connections.map(link => ({
    source: ownerOf(link.from), destination: ownerOf(link.to), mode: link.mode, blocking: link.mode === 'call',
  }));
  const named = connectors.flatMap(({ mode, blocking, senders, receivers }) =>
    senders.flatMap(source => receivers.map(destination => ({ source, destination, mode, blocking }))));
  return [...lines, ...named].filter(edge => edge.source !== edge.destination);
}

/** Roles from who sends and who receives: a member on both sides is left out, since one role cannot be read off. */
function bySide(ordered, senders, receivers, [sending, receiving]) {
  const both = new Set([...senders].filter(id => receivers.has(id)));
  return {
    [sending]: ordered.filter(id => senders.has(id) && !both.has(id)),
    [receiving]: ordered.filter(id => receivers.has(id) && !both.has(id)),
  };
}

function callRoles(names) {
  return ({ members, edges }) => {
    const calls = edges.filter(edge => ['call', 'call-return'].includes(edge.mode));
    return bySide(members, new Set(calls.map(edge => edge.source)), new Set(calls.map(edge => edge.destination)), names);
  };
}

/** A channel role played by connector instances of the given kinds, with the members on either side of them. */
function channelRoles([sending, channel, receiving], kinds) {
  return ({ members, connectors }) => {
    const channels = connectors.filter(connector => kinds.includes(connector.mode));
    const sides = bySide(members, new Set(channels.flatMap(item => item.senders)), new Set(channels.flatMap(item => item.receivers)),
      [sending, receiving]);
    return { [sending]: sides[sending], [channel]: channels.map(item => item.id), [receiving]: sides[receiving] };
  };
}

/** Pipes and filters by port shape: no inputs is a source, no outputs a sink, both a filter. Only connected members. */
function pipelineRoles({ model, scope, members, edges }) {
  const connected = new Set(edges.flatMap(edge => [edge.source, edge.destination]));
  const shapes = new Map([...scope.instances, ...scope.assemblies ?? []].map(member => {
    const definition = definitionOf(model, member);
    return [member.id, { inputs: definition?.inputs.length ?? 0, outputs: definition?.outputs.length ?? 0 }];
  }));
  const chosen = members.filter(id => connected.has(id));
  return {
    source: chosen.filter(id => !shapes.get(id).inputs),
    filter: chosen.filter(id => shapes.get(id).inputs && shapes.get(id).outputs),
    sink: chosen.filter(id => !shapes.get(id).outputs),
  };
}

/** Brokered work by position on the submission and delivery path: only senders, both, only receivers. */
function brokerRoles({ members, edges }) {
  const work = edges.filter(edge => ['queue', 'dispatch', 'call', 'message-queue', 'competing-queue', 'call-return'].includes(edge.mode));
  const senders = new Set(work.map(edge => edge.source));
  const receivers = new Set(work.map(edge => edge.destination));
  return {
    producer: members.filter(id => senders.has(id) && !receivers.has(id)),
    broker: members.filter(id => senders.has(id) && receivers.has(id)),
    worker: members.filter(id => receivers.has(id) && !senders.has(id)),
  };
}

// The profiles whose roles follow from the connections alone. Any other profile needs the student's judgment.
const suggesters = {
  'pipes-and-filters': pipelineRoles,
  'publish-subscribe': channelRoles(['publisher', 'channel', 'subscriber'], ['publish-subscribe']),
  'asynchronous-messaging': channelRoles(['producer', 'queue', 'consumer'], ['message-queue', 'competing-queue']),
  'brokered-worker': brokerRoles,
  'call-return': callRoles(['caller', 'callee']),
  'client-server': callRoles(['client', 'server']),
};

/** True when `suggestStyleRoles` can read the profile's roles off the topology. */
export const suggestsRoles = profileId => Object.hasOwn(suggesters, profileId);

/**
 * The role bindings the topology determines for `profileId`, as `{ role: memberIds }`, or null for a profile
 * whose roles the connections do not determine. `model` may carry an assembly definition's members and
 * connections in place of its own, to suggest roles inside that assembly.
 */
export function suggestStyleRoles(model, profileId) {
  if (!suggestsRoles(profileId)) return null;
  const connectors = (model.connectorInstances ?? []).map(instance => connectorFacts(model, instance));
  return suggesters[profileId]({ model, scope: model, members: membersOf(model), connectors, edges: memberEdges(model, connectors) });
}

const topLevelClaims = model => (model.styleClaims ?? [])
  .filter(claim => claim.inAssembly === undefined && Object.hasOwn(styleProfiles, claim.profile));

/** The roles saved top-level claims give each member or connector instance, as their stereotypes. */
export function styleRoleLabels(model) {
  const labels = new Map();
  for (const claim of topLevelClaims(model)) {
    for (const [role, ids] of Object.entries(claim.roles)) {
      for (const id of ids) {
        const roles = labels.get(id) ?? [];
        if (!roles.includes(role)) labels.set(id, [...roles, role]);
      }
    }
  }
  return labels;
}

const statuses = new WeakMap();

/** The design's declared style, its first top-level claim, with the number of violations; null when none is declared. */
export function styleStatus(model) {
  if (statuses.has(model)) return statuses.get(model);
  const [claim] = topLevelClaims(model);
  const status = claim
    ? { label: styleProfiles[claim.profile].label, violations: evaluateStyleClaim(model, claim).length }
    : null;
  statuses.set(model, status);
  return status;
}

/** The toolbar's words for a style status. */
export function styleStatusText(status) {
  if (!status) return 'Style: none declared';
  const { label, violations } = status;
  return `Style: ${label}, ${violations ? `${violations} ${violations === 1 ? 'violation' : 'violations'}` : 'conforms'}`;
}

/** How the style check classifies a connector choice: its mode and whether its caller waits. */
function choiceMode(type) {
  const elements = connectorElements(type);
  return { mode: classifyElements(elements, type.kind), blocking: elements.find(element => element.element === 'reply')?.callerWaits ?? false };
}

function choiceModes(model) {
  return [
    ...lineModes.map(({ mode }) => [`direct:${mode}`, { mode, blocking: mode === 'call' }]),
    ...typedConnectorKinds.map(entry => [`kind:${entry.id}`, choiceMode({ kind: entry.kind, settings: entry.settings })]),
    ...(model.connectorTypes ?? []).map(type => [type.id, choiceMode(type)]),
  ];
}

/**
 * The connector vocabulary of the declared top-level styles: the choice values (`direct:{mode}`, `kind:{entry}`,
 * Library type ids) some allowed route of theirs permits, and the styles' names; null when no style is declared.
 */
export function styleVocabulary(model) {
  const claims = topLevelClaims(model);
  if (!claims.length) return null;
  const profiles = [...new Set(claims.map(claim => claim.profile))].map(id => styleProfiles[id]);
  const routes = profiles.flatMap(profile => profile.rules.flatMap(rule => (rule.kind === 'allow-routes' ? rule.routes : [])));
  const allowed = ({ mode, blocking }) => routes.some(route => route.modes.includes(mode) && (route.blocking === undefined || route.blocking === blocking));
  const values = new Set(choiceModes(model).filter(([, mode]) => allowed(mode)).map(([value]) => value));
  return { values, label: listed(profiles.map(profile => profile.label)) };
}

/** The connector choice values the saved top-level style claims allow. */
export function styleConnectorChoices(model) {
  return styleVocabulary(model)?.values ?? new Set();
}
