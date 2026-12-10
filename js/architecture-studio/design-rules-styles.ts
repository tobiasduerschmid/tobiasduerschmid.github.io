import type { ArchitectureModel, ComponentType, ConnectionMode } from './contracts.ts';
import { AssemblyModelError } from './assembly.ts';
import type { AssemblyDefinition, AssemblyExpansion } from './assembly.ts';
import { TacticApplicationError } from './design-rules-tactics.ts';
import { elaborateDesign } from './tactic-applications.ts';
import { validateFlatModel } from './event-validation.ts';
import { callerWaits, compileNamedConnectors, connectorLegs } from './named-connectors.ts';
import { classifyElements } from './connector-elements.ts';
import type { NamedConnectorKind, ResolvedConnector } from './named-connectors.ts';
import { additionalStyleProfiles } from './style-profiles.ts';
import { edgeFields, evaluateConstraints } from './style-constraints.ts';
import type { Binding, ScopedEdge, StyleMember } from './style-constraints.ts';

export type StyleProfileId = 'pipes-and-filters' | 'brokered-worker' | 'publish-subscribe' | keyof typeof additionalStyleProfiles;
export type StyleBoundary = 'open' | 'closed';

export interface StyleClaim {
  id: string;
  profile: StyleProfileId;
  version?: number;
  roles: Readonly<Record<string, readonly string[]>>;
  scope?: readonly string[] | { instances: readonly string[]; boundary?: StyleBoundary };
  inAssembly?: string;
}

export interface StyleDiagnostic {
  claimId: string;
  profile: StyleProfileId;
  ruleId: string;
  message: string;
  path?: string;
  connectorId?: string;
  instanceId?: string;
  fromRole?: string;
  toRole?: string;
}

export type StyleMode = ConnectionMode | NamedConnectorKind;
export interface StyleRoute {
  from: string;
  to: string;
  modes: readonly StyleMode[];
  blocking?: boolean;
}

type HandlerPattern = { guarded?: boolean; assignsState?: boolean; emits?: boolean };

export type StyleRule =
  | { id: string; kind: 'allow-routes'; routes: readonly StyleRoute[] }
  | { id: string; kind: 'require-binding'; route: StyleRoute; owner: 'source' | 'destination' | 'either'; distinctNeighbors?: number; sameOutput?: boolean }
  | { id: string; kind: 'require-path'; from: string; to: string; owner: 'source' | 'destination' }
  | { id: string; kind: 'host-placement'; roles: readonly string[]; relation: 'together' | 'separate-roles' }
  | { id: string; kind: 'distinct-types'; role: string; minimum: number }
  | { id: string; kind: 'handler-pair'; role: string; first: HandlerPattern; second: HandlerPattern;
      inputs: 'same' | 'different'; differentGuardStates?: boolean; explanation: string }
  | { id: string; kind: 'acyclic' };

export interface StyleProfile {
  version: 1;
  label: string;
  description: string;
  references: readonly string[];
  roles: Readonly<Record<string, { minimum: number; maximum?: number; connectorMember?: boolean }>>;
  rules: readonly StyleRule[];
}

const pipe = (from: string, to: string): StyleRoute => ({ from, to, modes: ['queue', 'pipe'] });
const submission: StyleRoute = { from: 'producer', to: 'broker', modes: ['queue', 'call', 'message-queue', 'call-return'] };
const delivery: StyleRoute = { from: 'broker', to: 'worker', modes: ['queue', 'dispatch', 'call', 'message-queue', 'competing-queue', 'call-return'] };
const publication: StyleRoute = { from: 'publisher', to: 'channel', modes: ['queue', 'publish-subscribe'] };
const subscription: StyleRoute = { from: 'channel', to: 'subscriber', modes: ['queue', 'publish-subscribe'] };

export const styleProfiles: Readonly<Record<StyleProfileId, StyleProfile>> = {
  'pipes-and-filters': {
    version: 1,
    label: 'Pipes and filters', description: 'Filter stages communicate over directed stream or queued bindings in an acyclic pipeline.',
    references: [],
    roles: { source: { minimum: 0 }, filter: { minimum: 1 }, sink: { minimum: 0 } },
    rules: [
      { id: 'typed-pipe', kind: 'allow-routes', routes: [pipe('source', 'filter'), pipe('filter', 'filter'), pipe('filter', 'sink')] },
      { id: 'no-feedback', kind: 'acyclic' },
    ],
  },
  'brokered-worker': {
    version: 1,
    label: 'Brokered worker', description: 'Producers submit to an intermediary that delivers work to the worker pool.',
    references: [],
    roles: { producer: { minimum: 1 }, broker: { minimum: 1 }, worker: { minimum: 1 } },
    rules: [
      { id: 'brokered-route', kind: 'allow-routes', routes: [submission, delivery] },
      { id: 'producer-submission', kind: 'require-binding', route: submission, owner: 'source' },
      { id: 'broker-ingress', kind: 'require-binding', route: submission, owner: 'destination' },
      { id: 'broker-delivery', kind: 'require-binding', route: delivery, owner: 'source' },
      { id: 'worker-ingress', kind: 'require-binding', route: delivery, owner: 'destination' },
    ],
  },
  'publish-subscribe': {
    version: 1,
    label: 'Publish–subscribe', description: 'Publishers submit to a channel. Subscriptions determine the receiving handlers.',
    references: [],
    roles: { publisher: { minimum: 1 }, channel: { minimum: 1, connectorMember: true }, subscriber: { minimum: 1 } },
    rules: [
      { id: 'channel-bindings', kind: 'allow-routes', routes: [publication, subscription] },
      { id: 'publisher-output', kind: 'require-binding', route: publication, owner: 'source' },
      { id: 'channel-publication', kind: 'require-binding', route: publication, owner: 'destination' },
      { id: 'channel-fan-out', kind: 'require-binding', route: subscription, owner: 'source' },
      { id: 'independent-subscription', kind: 'require-binding', route: subscription, owner: 'destination' },
    ],
  },
  ...additionalStyleProfiles,
};

type AuthoredScope = Pick<AssemblyDefinition, 'instances' | 'assemblies'>;
type StyleExpansion = AssemblyExpansion & { namedConnectors?: readonly ResolvedConnector[] };

/** Map each public member to the actual executable leaves below this occurrence, after tactics. */
function memberDetails(expansion: StyleExpansion, graph: AuthoredScope, scope: string) {
  const depth = scope ? scope.split('/').length : 0;
  const types = new Map(expansion.model.types.map(type => [type.id, type]));
  const classifiers = new Map(graph.instances.map(instance => [instance.id, `component:${instance.type}`]));
  for (const assembly of graph.assemblies ?? []) classifiers.set(assembly.id, `assembly:${assembly.definition}`);
  const members = new Map<string, StyleMember>();
  for (const instance of expansion.model.instances) {
    const origin = expansion.sourceMap.instances[instance.id];
    if (origin.scope.length < depth || origin.scope.slice(0, depth).join('/') !== scope) continue;
    const id = origin.scope[depth] ?? origin.localId;
    const original = origin.generated ? expansion.sourceMap.instances[origin.generated.sourceId]?.localId : undefined;
    const classifier = classifiers.get(id) ?? (original && classifiers.get(original)) ?? `component:${instance.type}`;
    const member = members.get(id) ?? { classifier, hosts: new Set<string>(), types: new Set<ComponentType>() };
    member.hosts.add(instance.host);
    member.types.add(types.get(instance.type)!);
    members.set(id, member);
  }
  return members;
}

function authoredScope(model: ArchitectureModel, occurrencePath?: string): AuthoredScope | undefined {
  if (occurrencePath === undefined) return model;
  const definitions = new Map(model.assemblyLibrary?.map(definition => [definition.id, definition]));
  let scope: AuthoredScope | undefined = model;
  for (const name of occurrencePath.split('/')) {
    const occurrence = scope?.assemblies?.find(candidate => candidate.id === name);
    if (!occurrence) return undefined;
    scope = definitions.get(occurrence.definition);
  }
  return scope;
}

function namedBindings(connector: ResolvedConnector, exposeRoles: boolean): Binding[] {
  const owner = (endpoint: string) => endpoint.split('.')[0];
  const binding = (sourceEndpoint: string, destination: string) => ({
    connector: { id: connector.id, mode: classifyElements(connector.elements, connector.kind), blocking: callerWaits(connector) },
    sourceEndpoint, source: owner(sourceEndpoint), destination,
  });
  if (exposeRoles) {
    return connector.attachments.map(({ authoredEndpoint, direction, role }) => direction === 'input'
      ? binding(authoredEndpoint, connector.id) : binding(`${connector.id}.${role}`, owner(authoredEndpoint)));
  }
  // Call–return is one architectural relation. Its response is examined by the executable behavior.
  return connectorLegs(connector).filter(({ from }) => from.phase !== 'reply')
    .map(({ from, to }) => binding(from.authoredEndpoint, owner(to.authoredEndpoint)));
}

/** Evaluate the induced graph at the authored boundary. Open boundaries ignore crossing connectors. */
export function evaluateStyleClaim(model: ArchitectureModel, claim: StyleClaim, expanded?: StyleExpansion): StyleDiagnostic[] {
  const diagnostics: StyleDiagnostic[] = [];
  const report = (ruleId: string, message: string, fields: Partial<StyleDiagnostic> = {}) => {
    diagnostics.push({ claimId: claim.id, profile: claim.profile, ruleId, message, ...fields });
  };
  if (!Object.hasOwn(styleProfiles, claim.profile)) {
    report('profile', 'Choose a known style profile.');
    return diagnostics;
  }
  const profile = styleProfiles[claim.profile];
  if (claim.version !== undefined && claim.version !== profile.version) {
    report('profile-version', `Use version ${profile.version} of ${claim.profile}.`);
    return diagnostics;
  }
  let effective: StyleExpansion;
  try {
    effective = expanded ?? elaborateDesign(model);
  } catch (error) {
    if (!(error instanceof AssemblyModelError || error instanceof TacticApplicationError)) throw error;
    for (const issue of error.issues) report('model-validation', issue.message, { path: issue.path });
    return diagnostics;
  }
  const modelIssues = expanded ? [] : validateFlatModel(effective.model);
  if (modelIssues.length) {
    for (const issue of modelIssues) report('model-validation', issue.message, { path: issue.path });
    return diagnostics;
  }

  const graph = authoredScope(model, claim.inAssembly);
  if (!graph) {
    report('assembly-scope', `Choose an existing assembly occurrence. ${claim.inAssembly} is unavailable.`, { path: 'inAssembly' });
    return diagnostics;
  }
  const scopeKey = claim.inAssembly ?? '';
  const compiled = effective.namedConnectors === undefined ? compileNamedConnectors(model, effective) : undefined;
  if (compiled?.issues.length) {
    for (const issue of compiled.issues) report('model-validation', issue.message, { path: issue.path });
    return diagnostics;
  }
  const named = (effective.namedConnectors ?? compiled!.active).filter(connector => connector.scope.join('/') === scopeKey);
  const localCopies = Object.values(effective.sourceMap.instances)
    .filter(source => source.generated && source.scope.join('/') === scopeKey);
  const known = new Set([...graph.instances, ...graph.assemblies ?? []].map(instance => instance.id));
  const connectorMembers = new Set(Object.entries(claim.roles).flatMap(([role, ids]) => profile.roles[role]?.connectorMember ? ids : []));
  for (const connector of named) if (connectorMembers.has(connector.id)) known.add(connector.id);
  for (const replica of localCopies) known.add(replica.localId);
  const scope = claim.scope && 'instances' in claim.scope ? claim.scope.instances : claim.scope;
  const boundary = claim.scope && 'instances' in claim.scope ? claim.scope.boundary : 'open';
  const roleOf = new Map<string, string>();
  for (const [role, instances] of Object.entries(claim.roles)) {
    if (!Object.hasOwn(profile.roles, role)) {
      report('known-role', `Role ${role} is unavailable in the selected profile.`);
      continue;
    }
    for (const instanceId of instances) {
      if (!known.has(instanceId)) report('known-instance', `Role ${role} names unknown instance ${instanceId}.`, { instanceId });
      else if (roleOf.has(instanceId)) report('one-role', `Instance ${instanceId} has more than one role assignment.`, { instanceId });
      else roleOf.set(instanceId, role);
    }
  }
  const included = new Set(scope ?? roleOf.keys());
  for (const replica of localCopies) {
    const source = effective.sourceMap.instances[replica.generated!.sourceId].localId;
    const inheritedRole = roleOf.get(source);
    if (!roleOf.has(replica.localId) && inheritedRole) roleOf.set(replica.localId, inheritedRole);
    if (included.has(source)) included.add(replica.localId);
  }
  for (const instanceId of included) {
    if (!known.has(instanceId)) report('scope-membership', `The scope names unknown instance ${instanceId}.`, { instanceId });
    else if (!roleOf.has(instanceId)) report('scope-role', `Assign a role to scoped instance ${instanceId}.`, { instanceId });
  }
  for (const [instanceId, role] of roleOf) {
    if (!included.has(instanceId)) report('scope-membership', `Role ${role} assigns ${instanceId} outside this scope.`, { instanceId });
  }
  for (const [role, { minimum, maximum }] of Object.entries(profile.roles)) {
    const numberInScope = [...included].filter(instanceId => roleOf.get(instanceId) === role).length;
    if (numberInScope < minimum) report('role-cardinality', `Assign at least ${minimum} scoped instance to role ${role}.`);
    if (maximum !== undefined && numberInScope > maximum) report('role-cardinality', `Assign at most ${maximum} scoped member to role ${role}.`);
  }

  const bindings = named.flatMap(connector => namedBindings(connector, connectorMembers.has(connector.id)));
  for (const link of effective.model.connections) {
    const binding = effective.sourceMap.connections[link.id];
    if (binding.scope.join('/') !== scopeKey) continue;
    bindings.push({ connector: { id: binding.localId, mode: link.mode, blocking: link.mode === 'call' },
      sourceEndpoint: binding.from, source: binding.from.split('.')[0], destination: binding.to.split('.')[0] });
  }
  const edges: ScopedEdge[] = [];
  for (const binding of bindings) {
    const { source, destination } = binding;
    const edge = { ...binding, fromRole: roleOf.get(source), toRole: roleOf.get(destination) };
    if (included.has(source) && included.has(destination)) edges.push(edge);
    else if (boundary === 'closed' && included.has(source) !== included.has(destination)) {
      report('scope-boundary', `Connector ${edge.connector.id} crosses the closed boundary.`, edgeFields(edge));
    }
  }
  const members = memberDetails(effective, graph, scopeKey);
  const inRole = (role: string) => [...included].filter(id => roleOf.get(id) === role);
  evaluateConstraints(profile, { edges, members, inRole }, report);
  return diagnostics;
}
