import type { AssemblyDefinition, AssemblyExpansion } from './assembly.ts';
import type { ArchitectureModel, ModelIssue } from './contracts.ts';
import { missingHandlerIssue } from './model.mjs';

export type ConnectorDirection = 'input' | 'output';
export type ConnectorPhase = 'request' | 'reply';

export interface ConnectorRole {
  id: string;
  direction: ConnectorDirection;
  event: string;
  phase?: ConnectorPhase;
}

export interface ConnectorSettings {
  delayMs?: number;
  replyDelayMs?: number;
  timeoutMs?: number;
  capacity?: number;
  overflow?: 'drop' | 'block';
  blocking?: boolean;
  retryMs?: number;
}

export interface ConnectorType {
  id: string;
  kind: NamedConnectorKind;
  roles: ConnectorRole[];
  settings?: ConnectorSettings;
}

export interface ConnectorAttachment {
  role: string;
  endpoint: string;
  match?: string;
}

export interface ConnectorInstance {
  id: string;
  type: string;
  attachments: ConnectorAttachment[];
  settings?: ConnectorSettings;
}

function role(id: string, direction: ConnectorDirection, event = 'Event', phase?: ConnectorPhase): ConnectorRole {
  return { id, direction, event, ...(phase && { phase }) };
}

export type ConnectorOperation = 'select-all' | 'match-subscription' | 'enqueue-fifo' | 'transfer' | 'notify-ready'
  | 'poll-ready' | 'choose-ready' | 'open-call' | 'match-reply' | 'settle-call' | 'collect-branch' | 'release-complete';

interface Protocol {
  label: string;
  roles: readonly ConnectorRole[];
  defaults: ConnectorSettings;
  operations: readonly ConnectorOperation[];
  maximum: { input: number; output: number };
}

function protocol<T extends ConnectorSettings & { delayMs: number }>(definition: Protocol & { defaults: T }) {
  const roles = definition.roles.map(entry => Object.freeze(entry));
  return Object.freeze({ ...definition, roles: Object.freeze(roles), defaults: Object.freeze(definition.defaults),
    operations: Object.freeze(definition.operations), maximum: Object.freeze(definition.maximum) });
}

const fanout = { input: 64, output: 64 };

/** Templates for the executable connector programs. Role names and event types are freely authored. */
export const namedConnectorProtocols = Object.freeze({
  broadcast: protocol({ label: 'Broadcast', roles: [role('sender', 'input'), role('receiver', 'output')],
    defaults: { delayMs: 0 }, operations: ['select-all', 'transfer'], maximum: fanout }),
  'publish-subscribe': protocol({ label: 'Publish–subscribe', roles: [role('publisher', 'input'), role('subscriber', 'output')],
    defaults: { delayMs: 0 }, operations: ['match-subscription', 'transfer'], maximum: fanout }),
  pipe: protocol({ label: 'Pipe', roles: [role('writer', 'input'), role('reader', 'output')],
    defaults: { delayMs: 0, capacity: 8, overflow: 'block' }, operations: ['enqueue-fifo', 'transfer', 'notify-ready'],
    maximum: { input: 1, output: 1 } }),
  'message-queue': protocol({ label: 'Message queue', roles: [role('producer', 'input'), role('consumer', 'output')],
    defaults: { delayMs: 0, capacity: 8, overflow: 'drop', retryMs: 1 }, operations: ['enqueue-fifo', 'transfer', 'poll-ready'],
    maximum: { input: 64, output: 1 } }),
  'competing-queue': protocol({ label: 'Competing-consumer queue', roles: [role('producer', 'input'), role('consumer', 'output')],
    defaults: { delayMs: 0, capacity: 8, overflow: 'drop', retryMs: 1 }, operations: ['enqueue-fifo', 'choose-ready', 'transfer', 'poll-ready'],
    maximum: fanout }),
  'correlated-join': protocol({ label: 'Correlated AND join', roles: [role('branch', 'input'), role('complete', 'output')],
    defaults: { delayMs: 0 }, operations: ['transfer', 'collect-branch', 'release-complete'], maximum: { input: 64, output: 1 } }),
  'call-return': protocol({ label: 'Call–return', roles: [role('caller', 'input', 'Request', 'request'),
    role('callee', 'output', 'Request', 'request'), role('response', 'input', 'Reply', 'reply'), role('return', 'output', 'Reply', 'reply')],
    defaults: { delayMs: 0, replyDelayMs: 0, timeoutMs: 1000, blocking: true },
    operations: ['open-call', 'transfer', 'match-reply', 'settle-call'], maximum: fanout }),
});

export type NamedConnectorKind = keyof typeof namedConnectorProtocols;

export interface ResolvedConnectorAttachment extends ConnectorAttachment {
  authoredEndpoint: string;
  direction: ConnectorDirection;
  event: string;
  phase?: ConnectorPhase;
  path: string;
}

export interface ResolvedConnector {
  id: string;
  reference: string;
  type: string;
  kind: NamedConnectorKind;
  scope: readonly string[];
  path: string;
  attachments: ResolvedConnectorAttachment[];
  settings: ConnectorSettings & { delayMs: number };
  operations: readonly ConnectorOperation[];
}

type Scope = Pick<AssemblyDefinition, 'instances' | 'connections' | 'assemblies' | 'connectorInstances'>;
type Row = Record<string, unknown>;
type Report = (path: string, message: string, details?: Pick<ModelIssue, 'connectorRole'>) => void;
type AuthoredConnector = Omit<ResolvedConnector, 'reference' | 'scope'>;
type PortSignature = { direction: ConnectorDirection; event: string };
type MemberSignatures = Map<string, Map<string, PortSignature>>;

const identifier = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const id = (value: unknown): value is string => typeof value === 'string' && identifier.test(value);
const row = (value: unknown): value is Row => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const kind = (value: unknown): value is NamedConnectorKind => typeof value === 'string' && Object.hasOwn(namedConnectorProtocols, value);
const direction = (value: unknown): value is ConnectorDirection => value === 'input' || value === 'output';
const phase = (value: unknown): value is ConnectorPhase => value === 'request' || value === 'reply';
const owner = (endpoint: string) => endpoint.split('.')[0];

function records(value: unknown, path: string, report: Report, limit = 64): [Row, string][] {
  if (!Array.isArray(value) || value.length > limit) {
    report(path, `Enter a list of up to ${limit} records.`);
    return [];
  }
  return value.flatMap((record, index) => {
    const field = `${path}[${index}]`;
    if (row(record)) return [[record, field]];
    report(field, 'Enter an object.');
    return [];
  });
}

function checkSettings(value: unknown, defaults: ConnectorSettings, path: string, report: Report): value is ConnectorSettings {
  if (!row(value)) {
    report(path, 'Enter a connector settings object.');
    return false;
  }
  let valid = true;
  for (const [key, setting] of Object.entries(value)) {
    if (!Object.hasOwn(defaults, key)) {
      report(`${path}.${key}`, 'This setting is unavailable for the selected protocol.');
      valid = false;
      continue;
    }
    const minimum = key === 'retryMs' || key === 'timeoutMs' ? Number.MIN_VALUE : 0;
    const number = typeof setting === 'number' && Number.isFinite(setting) && setting >= minimum;
    const checks: Partial<Record<keyof ConnectorSettings, boolean>> = {
      capacity: number && Number.isInteger(setting) && setting <= 10000,
      overflow: setting === 'drop' || setting === 'block', blocking: typeof setting === 'boolean',
    };
    if (!(checks[key as keyof ConnectorSettings] ?? (number && setting <= 1e12))) {
      report(`${path}.${key}`, key === 'capacity' ? 'Enter a waiting capacity from 0 to 10000.'
        : key === 'overflow' ? 'Choose drop or block.' : key === 'blocking' ? 'Enter true or false.' : 'Enter a finite time in milliseconds within the supported range.');
      valid = false;
    }
  }
  return valid;
}

function checkRoles(value: unknown, protocol: Protocol, path: string, report: Report): ConnectorRole[] {
  const roles: ConnectorRole[] = [];
  const names = new Set<string>();
  for (const [role, field] of records(value, path, report, protocol.roles.length)) {
    const { id: name, direction: orientation, event, phase: stage } = role;
    if (!id(name) || names.has(name)) report(`${field}.id`, 'Use a unique role identifier.');
    else names.add(name);
    if (!direction(orientation)) report(`${field}.direction`, 'Choose input or output from the connector’s perspective.');
    if (!id(event)) report(`${field}.event`, 'Name an event type.');
    if (!protocol.roles.some(candidate => candidate.phase === stage)) report(`${field}.phase`, 'Choose a phase used by this protocol.');
    if (id(name) && direction(orientation) && id(event)) roles.push({ id: name, direction: orientation, event, ...(phase(stage) && { phase: stage }) });
  }
  for (const expected of protocol.roles) {
    const count = roles.filter(role => role.direction === expected.direction && role.phase === expected.phase).length;
    if (count !== 1) report(path, `Declare one ${expected.phase ? `${expected.phase} ` : ''}${expected.direction} role.`);
  }
  for (const input of roles.filter(role => role.direction === 'input')) {
    const output = roles.find(role => role.direction === 'output' && role.phase === input.phase);
    if (output && output.event !== input.event) report(path, 'The input and output for the same phase must carry the same event type.');
  }
  return roles;
}

function readTypes(value: unknown, report: Report): Map<string, ConnectorType> {
  const result = new Map<string, ConnectorType>();
  for (const [record, path] of records(value === undefined ? [] : value, 'connectorTypes', report)) {
    const { id: name, kind: program, roles, settings } = record;
    if (!id(name) || result.has(name)) {
      report(`${path}.id`, 'Use a unique connector type identifier.');
      continue;
    }
    if (!kind(program)) {
      report(`${path}.kind`, 'Choose a supported connector protocol.');
      continue;
    }
    const descriptor = namedConnectorProtocols[program];
    const fields = checkRoles(roles, descriptor, `${path}.roles`, report);
    const defaults = settings !== undefined && checkSettings(settings, descriptor.defaults, `${path}.settings`, report) ? settings : undefined;
    result.set(name, { id: name, kind: program, roles: fields, settings: defaults });
  }
  return result;
}

function signatures(model: ArchitectureModel) {
  const groups = [...model.types, ...model.assemblyLibrary ?? []].map(template => {
    const ports = new Map<string, PortSignature>();
    for (const direction of ['input', 'output'] as const) {
      for (const { id, event } of template[`${direction}s`]) ports.set(id, { direction, event });
    }
    return [template, ports] as const;
  });
  const primitive = new Map(groups.slice(0, model.types.length).map(([item, ports]) => [item.id, ports]));
  const compound = new Map(groups.slice(model.types.length).map(([item, ports]) => [item.id, ports]));
  return (scope: Scope): MemberSignatures => new Map([
    ...scope.instances.map(item => [item.id, primitive.get(item.type)!] as const),
    ...(scope.assemblies ?? []).map(item => [item.id, compound.get(item.definition)!] as const),
  ]);
}

function attachmentPort(members: MemberSignatures, endpoint: unknown): PortSignature | undefined {
  if (typeof endpoint !== 'string') return undefined;
  const [member, port, extra] = endpoint.split('.');
  return extra === undefined ? members.get(member)?.get(port) : undefined;
}

function readAttachments(value: unknown, type: ConnectorType, members: MemberSignatures, connector: { name: string; path: string }, report: Report) {
  const roles = new Map(type.roles.map(role => [role.id, role]));
  const attachments: ResolvedConnectorAttachment[] = [];
  const endpoints = new Set<string>();
  for (const [binding, field] of records(value, connector.path, report, 128)) {
    const { role: name, endpoint, match } = binding;
    const role = typeof name === 'string' ? roles.get(name) : undefined;
    if (!role) {
      report(`${field}.role`, 'Choose a role on the selected connector type.');
      continue;
    }
    const port = attachmentPort(members, endpoint);
    const required = role.direction === 'input' ? 'output' : 'input';
    const roleName = `${connector.name}.${role.id}`;
    if (typeof endpoint !== 'string' || !port) {
      report(`${field}.endpoint`, `Connect ${roleName} to an existing component ${required} that carries ${role.event}.`);
      continue;
    }
    if (port.direction !== required || port.event !== role.event) {
      report(`${field}.endpoint`, `${roleName} requires a component ${required} carrying ${role.event}. ${endpoint} is an ${port.direction} carrying ${port.event}. Choose a matching port for this attachment.`);
      continue;
    }
    if (endpoints.has(endpoint)) report(`${field}.endpoint`, 'Attach this member port only once to this connector.');
    endpoints.add(endpoint);
    if (match !== undefined && (type.kind !== 'publish-subscribe' || role.direction !== 'output' || !id(match))) {
      report(`${field}.match`, 'Match one topic identifier on a subscriber attachment, or omit the match.');
    }
    attachments.push({ role: role.id, endpoint, authoredEndpoint: endpoint, direction: role.direction, event: role.event,
      ...(role.phase && { phase: role.phase }), ...(typeof match === 'string' && { match }), path: field });
  }
  return attachments;
}

function checkedCounts(connector: AuthoredConnector, roles: readonly ConnectorRole[], report: Report, forRun: boolean) {
  const { id: name, kind, attachments, path } = connector;
  const field = `${path}.attachments`;
  if (kind !== 'call-return') {
    const maximum = namedConnectorProtocols[kind].maximum;
    for (const direction of ['input', 'output'] as const) {
      const count = attachments.filter(binding => binding.direction === direction).length;
      if (count > maximum[direction]) report(field, `This protocol accepts up to ${maximum[direction]} ${direction} attachment(s).`);
      const minimum = kind === 'correlated-join' && direction === 'input' ? 2 : 1;
      if (forRun && count < minimum) {
        const role = roles.find(item => item.direction === direction)!;
        const memberDirection = direction === 'input' ? 'output' : 'input';
        const ports = minimum === 1 ? `a component ${memberDirection} port` : `two distinct component ${memberDirection} ports`;
        const participants = kind === 'publish-subscribe' ? direction === 'input' ? ' publisher' : ' subscriber' : '';
        report(field, `Connect ${name}.${role.id} to ${ports} carrying ${role.event}.${participants ? ` The bus needs a${participants} before it can run.` : ''}`,
          { connectorRole: role.id });
      }
    }
    return;
  }
  const service = attachments.filter(binding => binding.phase === 'request' && binding.direction === 'output');
  const response = attachments.filter(binding => binding.phase === 'reply' && binding.direction === 'input');
  if (service.length > 1 || response.length > 1) report(field, 'A call–return connector has one callee request and one callee reply attachment.');
  const senders = attachments.filter(binding => binding.phase === 'request' && binding.direction === 'input');
  const receivers = attachments.filter(binding => binding.phase === 'reply' && binding.direction === 'output');
  for (const alternatives of [senders, receivers]) {
    if (alternatives.length > namedConnectorProtocols[kind].maximum.input - 1) report(field, 'Use at most 63 calling members.');
    const memberNames = alternatives.map(binding => owner(binding.authoredEndpoint));
    if (new Set(memberNames).size < memberNames.length) report(field, 'Use one request and one return port for each calling member.');
  }
  if (!forRun) return;
  checkCallPairing(name, field, roles, { service: service[0], response: response[0], senders, receivers }, report);
}

function checkCallPairing(name: string, field: string, roles: readonly ConnectorRole[],
  { service, response, senders, receivers }: {
    service?: ResolvedConnectorAttachment; response?: ResolvedConnectorAttachment;
    senders: ResolvedConnectorAttachment[]; receivers: ResolvedConnectorAttachment[];
  }, report: Report) {
  const roleFor = (phase: ConnectorPhase, direction: ConnectorDirection) => roles.find(arm => arm.phase === phase && arm.direction === direction)!;
  const missing = (role: ConnectorRole, guidance: string) => report(field, `Connect ${name}.${role.id} ${guidance}`,
    { connectorRole: role.id });

  if (!service) {
    const role = roleFor('request', 'output');
    missing(role, `to the callee’s input port carrying ${role.event}.`);
  }
  if (!response) {
    const role = roleFor('reply', 'input');
    missing(role, service ? `to a ${role.event} output on ${owner(service.authoredEndpoint)}, the member receiving the request.`
      : `to the callee’s output port carrying ${role.event}.`);
  } else if (service && owner(response.authoredEndpoint) !== owner(service.authoredEndpoint)) {
    report(`${response.path}.endpoint`,
      `${name}.${response.role} is attached to ${response.authoredEndpoint}, but requests go to ${service.authoredEndpoint}. Move this attachment to a ${response.event} output on ${owner(service.authoredEndpoint)} so the callee can reply.`);
  }

  const senderMembers = new Set(senders.map(arm => owner(arm.authoredEndpoint)));
  const receiverMembers = new Set(receivers.map(arm => owner(arm.authoredEndpoint)));
  const missingReturns = senders.filter(arm => !receiverMembers.has(owner(arm.authoredEndpoint)));
  const strayReturns = receivers.filter(arm => !senderMembers.has(owner(arm.authoredEndpoint)));
  if (missingReturns.length === 1 && strayReturns.length === 1) {
    const [sender] = missingReturns;
    const [returning] = strayReturns;
    report(`${returning.path}.endpoint`,
      `${name}.${returning.role} returns to ${returning.authoredEndpoint}, but ${sender.authoredEndpoint} makes the unpaired call. Move this attachment to a ${returning.event} input on ${owner(sender.authoredEndpoint)} so the reply reaches its caller.`);
    return;
  }
  for (const arm of strayReturns) {
    const role = roleFor('request', 'input');
    report(`${arm.path}.endpoint`,
      `${name}.${arm.role} returns to ${arm.authoredEndpoint}, whose member has no request attachment. Move this reply to a member that calls through ${name}.${role.id}, or attach a request output from ${owner(arm.authoredEndpoint)}.`);
  }
  if (!senders.length && !receivers.length) {
    const role = roleFor('request', 'input');
    missing(role, `to a caller’s output port carrying ${role.event}.`);
  }
  for (const arm of missingReturns) {
    const role = roleFor('reply', 'output');
    missing(role, `to a ${role.event} input on ${owner(arm.authoredEndpoint)} so the reply returns to the member calling from ${arm.authoredEndpoint}.`);
  }
}

function readScope(scope: Scope, members: MemberSignatures, types: Map<string, ConnectorType>, path: string, report: Report) {
  const names = new Set([...members.keys(), ...scope.connections.map(connection => connection.id)]);
  const outputs = new Set(scope.connections.map(connection => connection.from));
  const list: AuthoredConnector[] = [];
  const authored = scope.connectorInstances === undefined ? [] : scope.connectorInstances;
  for (const [record, item] of records(authored, `${path}connectorInstances`, report)) {
    const { id: name, type: typeId, attachments, settings } = record;
    if (!id(name) || names.has(name)) {
      report(`${item}.id`, 'Choose a connector instance identifier unused in this scope.');
      continue;
    }
    names.add(name);
    const type = typeof typeId === 'string' ? types.get(typeId) : undefined;
    if (!type) {
      report(`${item}.type`, 'Choose a connector type declared in the library.');
      continue;
    }
    const protocol = namedConnectorProtocols[type.kind];
    const overrides = settings !== undefined && checkSettings(settings, protocol.defaults, `${item}.settings`, report) ? settings : undefined;
    const connector = { id: name, type: type.id, kind: type.kind, path: item, operations: protocol.operations,
      attachments: readAttachments(attachments, type, members, { name, path: `${item}.attachments` }, report),
      settings: { ...protocol.defaults, ...type.settings, ...overrides } };
    checkedCounts(connector, type.roles, report, false);
    for (const binding of connector.attachments) if (binding.direction === 'input') claimOutput(outputs, binding, report);
    list.push(connector);
  }
  return list;
}

function claimOutput(outputs: Set<string>, binding: ResolvedConnectorAttachment, report: Report): void {
  if (outputs.has(binding.endpoint)) report(`${binding.path}.endpoint`, `${binding.authoredEndpoint} already sends through another connector. Choose a free output or detach its existing connection.`);
  outputs.add(binding.endpoint);
}

function expandConnectors(connectors: AuthoredConnector[], scope: readonly string[], expansion: AssemblyExpansion): ResolvedConnector[] {
  const key = scope.join('/');
  const primitive = new Map(Object.entries(expansion.sourceMap.instances)
    .filter(([, origin]) => !origin.generated && origin.scope.join('/') === key).map(([expanded, origin]) => [origin.localId, expanded]));
  const nested = new Map(expansion.occurrences.filter(member => member.scope.length === scope.length + 1 && member.scope.slice(0, -1).join('/') === key)
    .map(member => [member.scope.at(-1)!, member]));
  return connectors.map(connector => ({ ...connector, reference: [...scope, connector.id].join('/'), scope,
    attachments: connector.attachments.map(binding => {
      const [member, port] = binding.authoredEndpoint.split('.');
      const endpoint = primitive.has(member) ? `${primitive.get(member)}.${port}`
        : nested.get(member)?.[binding.direction === 'input' ? 'outputs' : 'inputs'].find(candidate => candidate.id === port)?.address;
      return { ...binding, endpoint: endpoint ?? binding.authoredEndpoint };
    }) }));
}

/** Validate authored roles and attachments, then expand each live occurrence without inventing component instances. */
export function compileNamedConnectors(model: ArchitectureModel, expansion: AssemblyExpansion, forRun = false) {
  const issues: ModelIssue[] = [];
  const report: Report = (path, message, details) => issues.push({ path, message, ...details });
  const active: ResolvedConnector[] = [];
  const templates = new Map<string, AuthoredConnector[]>();
  if (model.connectorTypes === undefined && model.connectorInstances === undefined && !model.assemblyLibrary?.some(item => item.connectorInstances !== undefined)) {
    return { active, issues };
  }
  const types = readTypes(model.connectorTypes, report);
  const members = signatures(model);
  const root = readScope(model, members(model), types, '', report);
  for (const [index, definition] of (model.assemblyLibrary ?? []).entries()) {
    templates.set(definition.id, readScope(definition, members(definition), types, `assemblyLibrary[${index}].`, report));
  }
  if (issues.length) return { active, issues };
  active.push(...expandConnectors(root, [], expansion));
  for (const occurrence of expansion.occurrences) {
    active.push(...expandConnectors(templates.get(occurrence.definition) ?? [], occurrence.scope, expansion));
  }
  if (active.length > 192) report('connectorInstances', 'The expanded architecture can contain up to 192 named connectors.');
  if (active.reduce((count, connector) => count + connectorLegs(connector).length, 0) > 8192) {
    report('connectorInstances', 'The expanded architecture can contain up to 8192 named connector delivery legs.');
  }
  const reservedOutputs = new Set(expansion.model.connections.map(connection => connection.from));
  const typesById = new Map(expansion.model.types.map(type => [type.id, type]));
  const actors = new Map(expansion.model.instances.map(instance => [instance.id, typesById.get(instance.type)!]));
  for (const connector of active) {
    if (forRun) checkedCounts(connector, types.get(connector.type)!.roles, report, true);
    for (const binding of connector.attachments) {
      const [member, port] = binding.endpoint.split('.');
      const type = actors.get(member);
      if (binding.direction === 'input') {
        claimOutput(reservedOutputs, binding, report);
        if (type?.routes?.some(route => route.output === port)) report(`${binding.path}.endpoint`, 'Remove the separate routing attachment from this output.');
      } else if (forRun && type && !type.handlers.some(handler => handler.input === port)) {
        const occurrence = expansion.sourceMap.instances[member].reference;
        issues.push(missingHandlerIssue(`${binding.path}.endpoint`, `${occurrence}.${port}`, type.id, port, binding.event));
      }
    }
  }
  reportBlockingCycles(active, expansion.model.connections, report);
  return { active, issues };
}

export function connectorCall(connector: ResolvedConnector) {
  const { attachments } = connector;
  const callee = attachments.find(binding => binding.phase === 'request' && binding.direction === 'output');
  const response = attachments.find(binding => binding.phase === 'reply' && binding.direction === 'input');
  if (!callee || !response || owner(callee.authoredEndpoint) !== owner(response.authoredEndpoint)) return undefined;
  const returns = new Map(attachments.filter(binding => binding.phase === 'reply' && binding.direction === 'output')
    .map(binding => [owner(binding.authoredEndpoint), binding]));
  const callers = attachments.filter(binding => binding.phase === 'request' && binding.direction === 'input').flatMap(request => {
    const returning = returns.get(owner(request.authoredEndpoint));
    return returning ? [{ request, returning }] : [];
  });
  return { callee, response, callers };
}

export interface ConnectorLeg {
  from: ResolvedConnectorAttachment;
  to: ResolvedConnectorAttachment;
}

/** All possible typed transport legs before topic, failure, or admission checks. */
export function connectorLegs(connector: ResolvedConnector): ConnectorLeg[] {
  if (connector.operations.includes('open-call')) {
    const call = connectorCall(connector);
    return call?.callers.flatMap(({ request, returning }) => [{ from: request, to: call.callee }, { from: call.response, to: returning }]) ?? [];
  }
  const receivers = connector.attachments.filter(binding => binding.direction === 'output');
  return connector.attachments.filter(binding => binding.direction === 'input').flatMap(from => receivers.map(to => ({ from, to })));
}

function reportBlockingCycles(connectors: readonly ResolvedConnector[], legacy: ArchitectureModel['connections'], report: Report) {
  const outgoing = new Map<string, Set<string>>();
  const add = (from: string, to: string) => {
    const edges = outgoing.get(owner(from)) ?? new Set();
    edges.add(owner(to));
    outgoing.set(owner(from), edges);
  };
  for (const link of legacy) if (link.mode === 'call') add(link.from, link.to);
  for (const connector of connectors) {
    if (!connector.settings.blocking) continue;
    const call = connectorCall(connector);
    for (const { request } of call?.callers ?? []) add(request.endpoint, call!.callee.endpoint);
  }
  for (const connector of connectors) {
    if (!connector.settings.blocking) continue;
    const call = connectorCall(connector);
    for (const { request } of call?.callers ?? []) {
      const visited = new Set<string>();
      const queue = [owner(call!.callee.endpoint)];
      while (queue.length) {
        const member = queue.pop()!;
        if (member === owner(request.endpoint)) {
          report(`${connector.path}.attachments`, 'Blocking calls contain a cycle. Make a call nonblocking or change its endpoints.');
          break;
        }
        if (!visited.has(member)) queue.push(...outgoing.get(member) ?? []);
        visited.add(member);
      }
    }
  }
}
