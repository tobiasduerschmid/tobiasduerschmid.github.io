import type { ArchitectureModel, ComponentInstance, ComponentType, Connection, ModelIssue, Workload } from './contracts.ts';
import { checkAssemblySource } from './assembly-validation.ts';
import type { IndexedDefinition } from './assembly-validation.ts';
import type { ConnectorInstance } from './named-connectors.ts';

export interface AssemblyInput { id: string; event: string; to: string }
export interface AssemblyOutput { id: string; event: string; from: string }

export interface AssemblyOccurrence {
  id: string;
  definition: string;
  hosts: Record<string, string>;
}

export interface AssemblyDefinition {
  id: string;
  label?: string;
  kind: 'component' | 'connector';
  hostRoles: string[];
  inputs: AssemblyInput[];
  outputs: AssemblyOutput[];
  instances: ComponentInstance[];
  connections: Connection[];
  assemblies?: AssemblyOccurrence[];
  connectorInstances?: ConnectorInstance[];
}

export interface AssemblyOrigin { scope: string[]; path: string }
export interface AssemblyMemberOrigin extends AssemblyOrigin {
  localId: string;
  reference: string;
  generated?: { applicationId: string; sourceId: string };
}
export interface AssemblyConnectionOrigin extends AssemblyMemberOrigin {
  from: string;
  to: string;
}
export interface ExpandedAssemblyPort { id: string; event: string; address: string; path: string }

export interface ExpandedOccurrence extends AssemblyOrigin {
  id: string;
  definition: string;
  kind: 'component' | 'connector';
  label?: string;
  hosts: Record<string, string>;
  inputs: ExpandedAssemblyPort[];
  outputs: ExpandedAssemblyPort[];
}

export interface AssemblyExpansion {
  model: ArchitectureModel;
  occurrences: ExpandedOccurrence[];
  sourceMap: {
    instances: Record<string, AssemblyMemberOrigin>;
    connections: Record<string, AssemblyConnectionOrigin>;
    occurrences: Record<string, AssemblyOrigin>;
  };
}

export class AssemblyModelError extends Error {
  readonly issues: ModelIssue[];

  constructor(issues: ModelIssue[]) {
    const [first] = issues;
    super(`${first.path}: ${first.message}`);
    this.name = 'AssemblyModelError';
    this.issues = issues;
  }
}

const INSTANCE_LIMIT = 64;
const CONNECTION_LIMIT = 192;
const OCCURRENCE_LIMIT = INSTANCE_LIMIT + CONNECTION_LIMIT;
const IDENTIFIER_LENGTH = 40;

type AssemblyModel = ArchitectureModel & { assemblyLibrary?: AssemblyDefinition[]; assemblies?: AssemblyOccurrence[] };
type ScopedInstance = ComponentInstance & { streamId?: string };
type Direction = 'inputs' | 'outputs';
type Members = { instances: Map<string, string>; occurrences: Map<string, ExpandedOccurrence> };

function fail(path: string, message: string): never {
  throw new AssemblyModelError([{ path, message }]);
}

function pathHash(path: string) {
  let hash = 2166136261;
  for (const character of path) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function allocateMemberId(scope: string[], local: string, allocated: Set<string>): string {
  const parts = [...scope, local];
  const expanded = parts.join('--');
  const preferred = expanded.length <= IDENTIFIER_LENGTH ? expanded
    : `${expanded.slice(0, IDENTIFIER_LENGTH - 9)}-${pathHash(parts.join('/'))}`;
  let id = preferred;
  for (let suffix = 2; allocated.has(id); suffix += 1) {
    const ending = `--${suffix}`;
    id = `${preferred.slice(0, IDENTIFIER_LENGTH - ending.length)}${ending}`;
  }
  allocated.add(id);
  return id;
}

function memberOrigin(origin: AssemblyOrigin, localId: string): AssemblyMemberOrigin {
  return { ...origin, localId, reference: [...origin.scope, localId].join('/') };
}

function boundAddress(address: string, direction: Direction, members: Members, path: string): string {
  if (typeof address !== 'string') fail(path, 'Choose a member and a port in this scope.');
  const [member, port, extra] = address.split('.');
  if (!member || !port || extra !== undefined) fail(path, 'Choose a member and a port in this scope.');
  const instance = members.instances.get(member);
  if (instance !== undefined) return `${instance}.${port}`;
  const boundary = members.occurrences.get(member)?.[direction].find(candidate => candidate.id === port);
  if (!boundary) fail(path, `Choose an ${direction === 'inputs' ? 'input' : 'output'} exposed by an assembly or instance in this scope.`);
  return boundary.address;
}

interface ExpansionState {
  definitions: Map<string, IndexedDefinition>;
  types: Map<string, ComponentType>;
  records: AssemblyExpansion['sourceMap'];
  instances: ComponentInstance[];
  connections: Connection[];
  occurrences: ExpandedOccurrence[];
  allocatedInstances: Set<string>;
  allocatedConnections: Set<string>;
  entered: number;
}

function expandInstance(instance: ScopedInstance, roles: Map<string, string>, origin: AssemblyOrigin, state: ExpansionState): string {
  const { scope, path } = origin;
  if (state.instances.length >= INSTANCE_LIMIT) fail(path, `The expanded design exceeds ${INSTANCE_LIMIT} component instances.`);
  const id = allocateMemberId(scope, instance.id, state.allocatedInstances);
  const host = roles.get(instance.host)!;
  const streamId = [...scope, instance.streamId ?? instance.id].join('/');
  const result: ScopedInstance = { ...instance, id, host, streamId };
  state.instances.push(result);
  state.records.instances[id] = memberOrigin(origin, instance.id);
  return id;
}

function expandConnection(connection: Connection, members: Members, origin: AssemblyOrigin, state: ExpansionState): void {
  const { scope, path } = origin;
  if (state.connections.length >= CONNECTION_LIMIT) fail(path, `The expanded design exceeds ${CONNECTION_LIMIT} connections.`);
  const id = scope.length ? allocateMemberId(scope, connection.id, state.allocatedConnections) : connection.id;
  const from = boundAddress(connection.from, 'outputs', members, `${path}.from`);
  const to = boundAddress(connection.to, 'inputs', members, `${path}.to`);
  const weight = connection.weight ?? dispatchWeight(connection, from, state);
  state.connections.push({ ...connection, id, from, to, ...(weight !== undefined && { weight }) });
  state.records.connections[id] = { ...memberOrigin(origin, connection.id), from: connection.from, to: connection.to };
}

function dispatchWeight(connection: Connection, from: string, state: ExpansionState): number | undefined {
  if (connection.mode !== 'dispatch') return undefined;
  const [owner, output] = from.split('.');
  const instance = state.instances.find(item => item.id === owner);
  const routes = instance && state.types.get(instance.type)?.routes;
  if (!Array.isArray(routes)) return undefined;
  // The authored address is relative to the connector's enclosing scope.
  const weight = routes.find(route => route?.output === output)?.weights?.[connection.to];
  return typeof weight === 'number' && weight > 0 && weight <= 1e12 ? weight : undefined;
}

function expandBoundary(definition: IndexedDefinition, members: Members): Pick<ExpandedOccurrence, 'inputs' | 'outputs'> {
  const { path } = definition;
  const { inputs, outputs } = definition.definition;
  return {
    inputs: inputs.map(({ id, event, to }, i) => ({
      id, event, address: boundAddress(to, 'inputs', members, `${path}.inputs[${i}].to`), path: `${path}.inputs[${i}]`,
    })),
    outputs: outputs.map(({ id, event, from }, i) => ({
      id, event, address: boundAddress(from, 'outputs', members, `${path}.outputs[${i}].from`), path: `${path}.outputs[${i}]`,
    })),
  };
}

function expandOccurrence(occurrence: AssemblyOccurrence, enclosing: Map<string, string>, origin: AssemblyOrigin, state: ExpansionState): ExpandedOccurrence {
  const { scope, path } = origin;
  state.entered += 1;
  if (state.entered > OCCURRENCE_LIMIT) fail(path, `The expanded design exceeds ${OCCURRENCE_LIMIT} assembly occurrences.`);
  const template = state.definitions.get(occurrence.definition)!;
  const { definition } = template;
  const roles = new Map(definition.hostRoles.map(role => [role, enclosing.get(occurrence.hosts[role])!]));
  const members: Members = { instances: new Map(), occurrences: new Map() };
  for (const [index, instance] of definition.instances.entries()) {
    const id = expandInstance(instance, roles, { scope, path: `${template.path}.instances[${index}]` }, state);
    members.instances.set(instance.id, id);
  }
  for (const [index, child] of (definition.assemblies ?? []).entries()) {
    const childOrigin = { scope: [...scope, child.id], path: `${template.path}.assemblies[${index}]` };
    members.occurrences.set(child.id, expandOccurrence(child, roles, childOrigin, state));
  }
  for (const [index, connection] of definition.connections.entries()) {
    expandConnection(connection, members, { scope, path: `${template.path}.connections[${index}]` }, state);
  }

  const id = scope.join('/');
  const result: ExpandedOccurrence = {
    ...origin, id, definition: definition.id, kind: definition.kind,
    ...(definition.label !== undefined && { label: definition.label }),
    hosts: Object.fromEntries(roles), ...expandBoundary(template, members),
  };
  state.occurrences.push(result);
  state.records.occurrences[id] = origin;
  return result;
}

function expandWorkload(workload: Workload, members: Members, path: string): Workload {
  return {
    ...workload,
    target: boundAddress(workload.target, 'inputs', members, `${path}.target`),
    completion: boundAddress(workload.completion, 'outputs', members, `${path}.completion`),
    ...(Array.isArray(workload.assertions) && {
      assertions: workload.assertions.map((assertion, index) => assertion && typeof assertion === 'object' ? {
        ...assertion, output: boundAddress(assertion.output, 'outputs', members, `${path}.assertions[${index}].output`),
      } : assertion),
    }),
    ...(Array.isArray(workload.observations) && {
      observations: workload.observations.map((observation, index) => observation && typeof observation === 'object' ? {
        ...observation, output: boundAddress(observation.output, 'outputs', members, `${path}.observations[${index}].output`),
      } : observation),
    }),
  };
}

const emptySourceMap = (): AssemblyExpansion['sourceMap'] => ({
  instances: Object.create(null), connections: Object.create(null), occurrences: Object.create(null),
});

/** Substitute reusable scopes into executable endpoints while retaining authored provenance. */
export function elaborateAssemblies(model: AssemblyModel): AssemblyExpansion {
  const { assemblyLibrary, assemblies, ...remaining } = model;
  const sourceMap = emptySourceMap();
  for (const [index, instance] of (Array.isArray(model.instances) ? model.instances : []).entries()) {
    if (instance && typeof instance.id === 'string') {
      sourceMap.instances[instance.id] = memberOrigin({ scope: [], path: `instances[${index}]` }, instance.id);
    }
  }
  for (const [index, connection] of (Array.isArray(model.connections) ? model.connections : []).entries()) {
    if (connection && typeof connection.id === 'string') {
      sourceMap.connections[connection.id] = {
        ...memberOrigin({ scope: [], path: `connections[${index}]` }, connection.id), from: connection.from, to: connection.to,
      };
    }
  }
  if (assemblyLibrary === undefined && assemblies === undefined) return { model, occurrences: [], sourceMap };
  const { issues, definitions } = checkAssemblySource(model);
  if (issues.length) throw new AssemblyModelError(issues);
  if (!assemblies?.length) return { model: remaining, occurrences: [], sourceMap };

  const { instances, hosts, connections, workloads } = remaining;
  if (!Array.isArray(instances) || !Array.isArray(hosts) || !Array.isArray(connections) || !Array.isArray(workloads)) {
    fail('assemblies', 'Provide the top-level instance, host, connection, and workload lists.');
  }
  const members: Members = { instances: new Map(), occurrences: new Map() };
  for (const [index, instance] of instances.entries()) {
    if (!instance || typeof instance.id !== 'string') fail(`instances[${index}]`, 'Enter a component instance with an identifier.');
    members.instances.set(instance.id, instance.id);
  }
  const roles = new Map(hosts.filter(host => host && typeof host.id === 'string').map(host => [host.id, host.id]));
  const state: ExpansionState = {
    definitions, types: new Map(Array.isArray(remaining.types) ? remaining.types.filter(type => type && typeof type.id === 'string').map(type => [type.id, type]) : []),
    records: sourceMap, instances: [...instances], connections: [], occurrences: [],
    allocatedInstances: new Set(members.instances.keys()),
    allocatedConnections: new Set(connections.filter(link => link && typeof link.id === 'string').map(link => link.id)),
    entered: 0,
  };
  for (const [index, occurrence] of assemblies.entries()) {
    const origin = { scope: [occurrence.id], path: `assemblies[${index}]` };
    members.occurrences.set(occurrence.id, expandOccurrence(occurrence, roles, origin, state));
  }
  for (const [index, connection] of connections.entries()) {
    if (!connection || typeof connection.id !== 'string') fail(`connections[${index}]`, 'Enter a connection with an identifier.');
    expandConnection(connection, members, { scope: [], path: `connections[${index}]` }, state);
  }
  const inputs = workloads.map((workload, index) => {
    if (!workload || typeof workload !== 'object') fail(`workloads[${index}]`, 'Enter a workload object.');
    return expandWorkload(workload, members, `workloads[${index}]`);
  });
  return {
    model: { ...remaining, instances: state.instances, connections: state.connections, workloads: inputs },
    occurrences: state.occurrences,
    sourceMap,
  };
}
