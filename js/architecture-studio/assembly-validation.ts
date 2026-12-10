import type { ArchitectureModel, ModelIssue } from './contracts.ts';
import type { AssemblyDefinition } from './assembly.ts';
import { EventTypeOrder } from './event-types.ts';

const ID = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const ADDRESS = /^[A-Za-z][A-Za-z0-9_-]{0,39}\.[A-Za-z][A-Za-z0-9_-]{0,39}$/;
type Row = Record<string, unknown>;
type IssueReporter = (path: string, message: string) => void;
type Located = { row: Row; path: string };
type Ports = { input: Map<string, string>; output: Map<string, string> };
type Signature = Map<string, Ports>;

export interface IndexedDefinition { definition: AssemblyDefinition; path: string }

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value);
}

function records(value: unknown, path: string, report: IssueReporter, optional = false): Located[] {
  if (value === undefined && optional) return [];
  if (!Array.isArray(value)) {
    report(path, 'Enter a list.');
    return [];
  }
  const result: Located[] = [];
  for (const [index, row] of value.entries()) {
    const item = `${path}[${index}]`;
    if (isRow(row)) result.push({ row, path: item });
    else report(item, 'Enter an object.');
  }
  return result;
}

function named(rows: Located[], report: IssueReporter): Map<string, Located> {
  const result = new Map<string, Located>();
  for (const entry of rows) {
    const { row, path } = entry;
    if (!isId(row.id) || result.has(row.id)) report(`${path}.id`, 'Enter a unique identifier in this scope.');
    else result.set(row.id, entry);
  }
  return result;
}

function portEvents(ports: Map<string, Located>, report: IssueReporter) {
  const result = new Map<string, string>();
  for (const [id, { row, path }] of ports) {
    if (isId(row.event)) result.set(id, row.event);
    else report(`${path}.event`, 'Enter a valid event type.');
  }
  return result;
}

function primitiveSignatures(model: ArchitectureModel): Signature {
  const signature: Signature = new Map();
  const eventMap = (ports: unknown) => new Map((Array.isArray(ports) ? ports : []).filter(isRow)
    .flatMap(port => isId(port.id) && isId(port.event) ? [[port.id, port.event] as const] : []));
  for (const type of (Array.isArray(model.types) ? model.types : []).filter(isRow)) {
    if (isId(type.id)) signature.set(type.id, { input: eventMap(type.inputs), output: eventMap(type.outputs) });
  }
  return signature;
}

interface Scope {
  hostRoles: Set<string>;
  ports: Ports;
  inputs: Map<string, Located>;
  outputs: Map<string, Located>;
  instances: Map<string, Located>;
  occurrences: Map<string, Located>;
  connections: Map<string, Located>;
}

function readRoleNames(value: unknown, path: string, report: IssueReporter): Set<string> {
  const roles = new Set<string>();
  if (!Array.isArray(value)) report(path, 'List the assembly host roles.');
  else value.forEach((role, index) => {
    if (!isId(role) || roles.has(role)) report(`${path}[${index}]`, 'Enter a unique host role identifier.');
    else roles.add(role);
  });
  return roles;
}

function readScope({ row, path }: Located, report: IssueReporter): Scope {
  const inputs = named(records(row.inputs, `${path}.inputs`, report), report);
  const outputs = named(records(row.outputs, `${path}.outputs`, report), report);
  for (const [id, item] of outputs) {
    if (inputs.has(id)) report(`${item.path}.id`, 'Use distinct input and output names.');
  }
  return {
    hostRoles: readRoleNames(row.hostRoles, `${path}.hostRoles`, report),
    ports: { input: portEvents(inputs, report), output: portEvents(outputs, report) },
    inputs, outputs,
    instances: named(records(row.instances, `${path}.instances`, report), report),
    occurrences: named(records(row.assemblies, `${path}.assemblies`, report, true), report),
    connections: named(records(row.connections, `${path}.connections`, report), report),
  };
}

function checkHostBindings(occurrence: Located, enclosing: Set<string>, desired: Set<string>, report: IssueReporter): void {
  const { hosts } = occurrence.row;
  const path = `${occurrence.path}.hosts`;
  if (!isRow(hosts)) {
    report(path, 'Map each declared role to a host in the enclosing scope.');
    return;
  }
  for (const role of desired) {
    const host = hosts[role];
    if (!Object.hasOwn(hosts, role) || typeof host !== 'string' || !enclosing.has(host)) {
      report(`${path}.${role}`, 'Choose a host in the enclosing scope for this role.');
    }
  }
  for (const role of Object.keys(hosts)) {
    if (!desired.has(role)) report(`${path}.${role}`, 'This assembly does not declare that host role.');
  }
}

function memberPorts(scope: Scope, scopes: Map<string, Scope>, types: Signature, report: IssueReporter): Signature {
  const result: Signature = new Map();
  for (const [id, { row, path }] of scope.instances) {
    if (!isId(row.type) || !types.has(row.type)) report(`${path}.type`, 'Choose an existing component type.');
    else result.set(id, types.get(row.type)!);
    if (typeof row.host !== 'string' || !scope.hostRoles.has(row.host)) report(`${path}.host`, 'Choose a host role in this scope.');
    if (typeof row.queue !== 'number' || !Number.isInteger(row.queue) || row.queue < 0 || row.queue > 10000) {
      report(`${path}.queue`, 'Enter a queue capacity from 0 to 10000.');
    }
  }
  for (const [id, occurrence] of scope.occurrences) {
    if (scope.instances.has(id)) report(`${occurrence.path}.id`, 'An instance or occurrence already uses this identifier.');
    const definition = occurrence.row.definition;
    const nested = isId(definition) && scopes.get(definition);
    if (!nested) report(`${occurrence.path}.definition`, 'Choose an existing assembly definition.');
    else {
      result.set(id, nested.ports);
      checkHostBindings(occurrence, scope.hostRoles, nested.hostRoles, report);
    }
  }
  return result;
}

function endpointEvent(address: unknown, direction: keyof Ports, members: Signature, path: string, report: IssueReporter) {
  if (typeof address === 'string' && ADDRESS.test(address)) {
    const [member, port] = address.split('.');
    const event = members.get(member)?.[direction].get(port);
    if (event !== undefined) return event;
  }
  report(path, `Choose a ${direction} port in this scope.`);
  return undefined;
}

/** A public input's messages travel to the bound inner input; the bound inner output's messages leave by the public output. */
function checkBoundary(ports: Map<string, Located>, direction: keyof Ports, members: Signature, order: EventTypeOrder, report: IssueReporter) {
  const field = direction === 'input' ? 'to' : 'from';
  for (const { row, path } of ports.values()) {
    const event = endpointEvent(row[field], direction, members, `${path}.${field}`, report);
    if (!event || !isId(row.event)) continue;
    const [from, to] = direction === 'input' ? [row.event, event] : [event, row.event];
    if (order.conforms(from, to)) continue;
    report(`${path}.event`, !order.declared ? 'The boundary and bound port must carry the same event type.'
      : direction === 'input' ? 'The boundary\'s event type must be the bound input\'s type or one of its subtypes.'
        : 'The bound output\'s event type must be the boundary\'s type or one of its subtypes.');
  }
}

function checkConnections(connections: Map<string, Located>, members: Signature, order: EventTypeOrder, report: IssueReporter) {
  for (const { row, path } of connections.values()) {
    const from = endpointEvent(row.from, 'output', members, `${path}.from`, report);
    const to = endpointEvent(row.to, 'input', members, `${path}.to`, report);
    if (from && to && !order.conforms(from, to)) {
      report(path, order.declared ? 'The output\'s event type must be the input\'s type or one of its subtypes.'
        : 'Both ports must carry the same event type.');
    }
    if (row.mode !== 'queue' && row.mode !== 'call' && row.mode !== 'dispatch') report(`${path}.mode`, 'Choose queued, blocking call, or dispatch.');
    if (typeof row.delayMs !== 'number' || !Number.isFinite(row.delayMs) || row.delayMs < 0 || row.delayMs > 1e12) {
      report(`${path}.delayMs`, 'Enter a finite delay in milliseconds from 0 to one trillion.');
    }
    if (row.weight !== undefined && (row.mode !== 'dispatch' || typeof row.weight !== 'number'
      || !Number.isFinite(row.weight) || row.weight <= 0 || row.weight > 1e12)) {
      report(`${path}.weight`, 'Give a dispatch connection a positive finite weight of at most one trillion.');
    }
  }
}

function checkRecursion(scopes: Map<string, Scope>, report: IssueReporter): void {
  const complete = new Set<string>();
  const chain = new Set<string>();
  function visit(id: string) {
    if (complete.has(id)) return;
    chain.add(id);
    for (const { row, path } of scopes.get(id)!.occurrences.values()) {
      const next = row.definition;
      if (typeof next !== 'string' || !scopes.has(next)) continue;
      if (chain.has(next)) report(`${path}.definition`, 'An assembly library cannot recursively contain itself.');
      else visit(next);
    }
    chain.delete(id);
    complete.add(id);
  }
  for (const id of scopes.keys()) visit(id);
}

/** Validate reusable scopes before allocating execution IDs. */
export function checkAssemblySource(model: ArchitectureModel & { assemblyLibrary?: unknown; assemblies?: unknown }): {
  issues: ModelIssue[];
  definitions: Map<string, IndexedDefinition>;
} {
  const issues: ModelIssue[] = [];
  const definitions = new Map<string, IndexedDefinition>();
  const report: IssueReporter = (path, message) => { issues.push({ path, message }); };
  const declared = named(records(model.assemblyLibrary, 'assemblyLibrary', report, true), report);
  const scopes = new Map<string, Scope>();
  if (declared.size > 96) report('assemblyLibrary', 'Keep the library within 96 definitions.');
  if (issues.some(issue => issue.path === 'assemblyLibrary')) return { issues, definitions };

  for (const [id, item] of declared) {
    const { row, path } = item;
    if (row.kind !== 'component' && row.kind !== 'connector') report(`${path}.kind`, 'Choose a component or connector definition.');
    if (row.label !== undefined && typeof row.label !== 'string') report(`${path}.label`, 'Enter a text label.');
    scopes.set(id, readScope(item, report));
    definitions.set(id, { definition: row as unknown as AssemblyDefinition, path });
  }
  checkRecursion(scopes, report);
  const types = primitiveSignatures(model);
  const order = EventTypeOrder.of(model);
  for (const scope of scopes.values()) {
    const members = memberPorts(scope, scopes, types, report);
    checkBoundary(scope.inputs, 'input', members, order, report);
    checkBoundary(scope.outputs, 'output', members, order, report);
    checkConnections(scope.connections, members, order, report);
  }

  // Ordinary top-level fields get their remaining checks in model.mjs.
  const rootOccurrences = named(records(model.assemblies, 'assemblies', report, true), report);
  const rootInstances = new Set((Array.isArray(model.instances) ? model.instances : []).filter(isRow).map(instance => instance.id));
  const hosts = new Set((Array.isArray(model.hosts) ? model.hosts : []).filter(isRow).map(host => host.id).filter(isId));
  for (const [id, occurrence] of rootOccurrences) {
    if (rootInstances.has(id)) report(`${occurrence.path}.id`, 'A top-level instance already uses this identifier.');
    const definition = occurrence.row.definition;
    const scope = isId(definition) && scopes.get(definition);
    if (!scope) report(`${occurrence.path}.definition`, 'Choose an existing assembly definition.');
    else checkHostBindings(occurrence, hosts, scope.hostRoles, report);
  }
  return { issues, definitions };
}
