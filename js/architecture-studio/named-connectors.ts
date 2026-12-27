import type { AssemblyDefinition, AssemblyExpansion } from './assembly.ts';
import type { ArchitectureModel, ComponentType, ModelIssue } from './contracts.ts';
import { missingHandlerIssue } from './model.mjs';
import { EventTypeOrder } from './event-types.ts';
import { classifyElements, connectorElements, elementIssues, elementPipeline, presetElements, settingTargets } from './connector-elements.ts';
import type { ConnectorElement, WhenFull } from './connector-elements.ts';
import { isMonitoringKind, isWatchedAttachment, monitoringIssues, monitoringLegs, watchRules, withWatchdogTimeout } from './watch.ts';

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
  /** The catalog kind. With `elements`, it is the base that fixes role structure and attachment limits. */
  kind: NamedConnectorKind;
  roles: ConnectorRole[];
  settings?: ConnectorSettings;
  /** The connector's own pipeline; without it the type runs its kind's preset (`presetElements`). */
  elements?: ConnectorElement[];
}

export interface ConnectorAttachment {
  role: string;
  endpoint: string;
  match?: string;
  /** A receiving attachment's own buffer (a subscriber's queue), in place of the type's receiver buffer. */
  buffer?: { capacity: number; whenFull: WhenFull };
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

interface Protocol {
  label: string;
  roles: readonly ConnectorRole[];
  defaults: ConnectorSettings;
  maximum: { input: number; output: number };
}

function protocol<T extends ConnectorSettings & { delayMs: number }>(definition: Protocol & { defaults: T }) {
  const roles = definition.roles.map(entry => Object.freeze(entry));
  return Object.freeze({ ...definition, roles: Object.freeze(roles), defaults: Object.freeze(definition.defaults),
    maximum: Object.freeze(definition.maximum) });
}

const fanout = { input: 64, output: 64 };

/**
 * Role structure, attachment limits and default settings of each catalog kind. Its behavior is the kind's element
 * composition (`presetElements`). Role names and event types are freely authored.
 */
export const namedConnectorProtocols = Object.freeze({
  broadcast: protocol({ label: 'Broadcast', roles: [role('sender', 'input'), role('receiver', 'output')],
    defaults: { delayMs: 0 }, maximum: fanout }),
  'publish-subscribe': protocol({ label: 'Publish–subscribe', roles: [role('publisher', 'input'), role('subscriber', 'output')],
    defaults: { delayMs: 0 }, maximum: fanout }),
  pipe: protocol({ label: 'Pipe', roles: [role('writer', 'input'), role('reader', 'output')],
    defaults: { delayMs: 0, capacity: 8 },
    maximum: { input: 1, output: 1 } }),
  'message-queue': protocol({ label: 'Message queue', roles: [role('producer', 'input'), role('consumer', 'output')],
    defaults: { delayMs: 0, capacity: 8, overflow: 'drop', retryMs: 1 },
    maximum: { input: 64, output: 1 } }),
  'competing-queue': protocol({ label: 'Competing consumers', roles: [role('producer', 'input'), role('consumer', 'output')],
    defaults: { delayMs: 0, capacity: 8, overflow: 'drop', retryMs: 1 },
    maximum: fanout }),
  'correlated-join': protocol({ label: 'Join', roles: [role('branch', 'input'), role('complete', 'output')],
    defaults: { delayMs: 0, timeoutMs: 1000 },
    maximum: { input: 64, output: 1 } }),
  'call-return': protocol({ label: 'Call–return', roles: [role('caller', 'input', 'Request', 'request'),
    role('callee', 'output', 'Request', 'request'), role('response', 'input', 'Reply', 'reply'), role('return', 'output', 'Reply', 'reply')],
    defaults: { delayMs: 0, replyDelayMs: 0, timeoutMs: 1000, blocking: true }, maximum: fanout }),
  // The two monitoring kinds belong to a watchdog: one watchdog, any number of watched components (watch.ts).
  'ping-echo': protocol({ label: 'Ping/echo', roles: [role('watchdog', 'input', 'Ping', 'request'),
    role('monitored', 'output', 'Ping', 'request'), role('answer', 'input', 'Echo', 'reply'), role('report', 'output', 'Echo', 'reply')],
    defaults: { delayMs: 0, replyDelayMs: 0 }, maximum: fanout }),
  heartbeat: protocol({ label: 'Heartbeat', roles: [role('monitored', 'input', 'Heartbeat'), role('watchdog', 'output', 'Heartbeat')],
    defaults: { delayMs: 0 }, maximum: fanout }),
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
  /** The pipeline this occurrence runs: the type's elements with type and instance settings applied. */
  elements: readonly ConnectorElement[];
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

/** A setting is available when an element takes it; a pipe's buffer always blocks; a watchdog sets a monitoring connector's timing. */
function settingProblem(key: string, setting: unknown, elements: readonly ConnectorElement[], kind: NamedConnectorKind): string | undefined {
  if (key === 'overflow' && classifyElements(elements) === 'pipe') return 'A pipe blocks its writer when full. Use a message queue to drop.';
  if (isMonitoringKind(kind) && key === 'timeoutMs') return watchRules.watchdogTimeout;
  if (isMonitoringKind(kind) && key === 'blocking') return 'This setting is unavailable for the selected protocol.';
  if (!settingTargets(elements).has(key as keyof ConnectorSettings)) return 'This setting is unavailable for the selected protocol.';
  const number = typeof setting === 'number' && Number.isFinite(setting);
  switch (key as keyof ConnectorSettings) {
    case 'capacity':
      if (number && Number.isInteger(setting) && setting === 0) return 'A buffered connector holds at least one item.';
      return number && Number.isInteger(setting) && setting >= 1 && setting <= 10000 ? undefined : 'Enter a capacity from 1 to 10000 items.';
    case 'overflow': return setting === 'drop' || setting === 'block' ? undefined : 'Choose drop or block.';
    case 'blocking': return typeof setting === 'boolean' ? undefined : 'Enter true or false.';
    default: {
      const minimum = key === 'retryMs' || key === 'timeoutMs' ? Number.MIN_VALUE : 0;
      return number && setting >= minimum && setting <= 1e12 ? undefined : 'Enter a finite time in milliseconds within the supported range.';
    }
  }
}

function checkSettings(value: unknown, elements: readonly ConnectorElement[], kind: NamedConnectorKind, path: string, report: Report): value is ConnectorSettings {
  if (!row(value)) {
    report(path, 'Enter a connector settings object.');
    return false;
  }
  let valid = true;
  for (const [key, setting] of Object.entries(value)) {
    const problem = settingProblem(key, setting, elements, kind);
    if (!problem) continue;
    report(`${path}.${key}`, problem);
    valid = false;
  }
  return valid;
}

function checkRoles(value: unknown, protocol: Protocol, path: string, order: EventTypeOrder, report: Report): ConnectorRole[] {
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
    if (output && !order.conforms(input.event, output.event)) {
      report(path, order.declared ? 'The input role\'s event type must be the output role\'s type or one of its subtypes.'
        : 'The input and output for the same phase must carry the same event type.');
    }
  }
  return roles;
}

/** Report an authored element list's issues at the list, the element, or the parameter. */
function checkElements(value: unknown, protocol: Protocol, path: string, report: Report): value is ConnectorElement[] {
  const issues = elementIssues(value, protocol.roles.some(role => role.phase !== undefined));
  for (const { index, field, message } of issues) {
    report(index === undefined ? path : `${path}[${index}]${field === undefined ? '' : `.${field}`}`, message);
  }
  return issues.length === 0;
}

function readTypes(value: unknown, order: EventTypeOrder, report: Report): Map<string, ConnectorType> {
  const result = new Map<string, ConnectorType>();
  for (const [record, path] of records(value === undefined ? [] : value, 'connectorTypes', report)) {
    const { id: name, kind: program, roles, settings, elements } = record;
    if (!id(name) || result.has(name)) {
      report(`${path}.id`, 'Use a unique connector type identifier.');
      continue;
    }
    if (!kind(program)) {
      report(`${path}.kind`, 'Choose a supported connector protocol.');
      continue;
    }
    const descriptor = namedConnectorProtocols[program];
    const fields = checkRoles(roles, descriptor, `${path}.roles`, order, report);
    if (elements !== undefined && isMonitoringKind(program)) report(`${path}.elements`, watchRules.fixedElements);
    const authored = elements !== undefined && !isMonitoringKind(program) && checkElements(elements, descriptor, `${path}.elements`, report)
      ? elements : undefined;
    const pipeline = authored ?? presetElements(program);
    const defaults = settings !== undefined && checkSettings(settings, pipeline, program, `${path}.settings`, report) ? settings : undefined;
    result.set(name, { id: name, kind: program, roles: fields, settings: defaults, ...(authored && { elements: authored }) });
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

/** Attaching to an input-direction role sends a member output's messages; an output-direction role delivers to a member input. */
function attachmentRefusal(roleName: string, role: ConnectorRole, endpoint: string, port: PortSignature, order: EventTypeOrder) {
  const required = role.direction === 'input' ? 'output' : 'input';
  const fits = port.direction === required
    && (required === 'output' ? order.conforms(port.event, role.event) : order.conforms(role.event, port.event));
  if (fits) return undefined;
  const wanted = !order.declared ? `carrying ${role.event}`
    : required === 'output' ? `carrying ${role.event} or one of its subtypes` : `accepting ${role.event} or one of its supertypes`;
  return `${roleName} requires a component ${required} ${wanted}. ${endpoint} is an ${port.direction} carrying ${port.event}. Choose a matching port for this attachment.`;
}

/**
 * A receiving attachment's own buffer: how many items wait for that receiver and what happens when it is full. Only on a
 * type whose elements give each receiver a buffer (`scope: 'receiver'`); the type's buffer is then this receiver's default.
 */
function ownBuffer(value: unknown, role: ConnectorRole, hasReceiverBuffer: boolean, field: string, report: Report) {
  if (value === undefined) return undefined;
  if (role.direction !== 'output' || !hasReceiverBuffer) {
    report(field, 'Give a buffer of its own only to a receiving attachment of a connector type with a receiver buffer.');
    return undefined;
  }
  const { capacity, whenFull } = (row(value) ? value : {}) as Row;
  if (!Number.isInteger(capacity) || (capacity as number) < 1 || (capacity as number) > 100000) {
    report(`${field}.capacity`, 'Write the capacity as a whole number from 1 to 100000.');
    return undefined;
  }
  if (!['block', 'drop-newest', 'drop-oldest'].includes(whenFull as string)) {
    report(`${field}.whenFull`, 'Choose block, drop-newest or drop-oldest.');
    return undefined;
  }
  return { capacity: capacity as number, whenFull: whenFull as WhenFull };
}

function readAttachments(value: unknown, type: ConnectorType, members: MemberSignatures, connector: { name: string; path: string },
  order: EventTypeOrder, report: Report) {
  const roles = new Map(type.roles.map(role => [role.id, role]));
  const pipeline = elementPipeline(connectorElements(type));
  const subscribes = pipeline.distribute.to === 'matching';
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
    const refusal = attachmentRefusal(roleName, role, endpoint, port, order);
    if (refusal) {
      report(`${field}.endpoint`, refusal);
      continue;
    }
    if (endpoints.has(endpoint)) report(`${field}.endpoint`, 'Attach this member port only once to this connector.');
    endpoints.add(endpoint);
    if (match !== undefined && (!subscribes || role.direction !== 'output' || !id(match))) {
      report(`${field}.match`, 'Match one topic identifier on a subscriber attachment, or omit the match.');
    }
    const buffer = ownBuffer(binding.buffer, role, Boolean(pipeline.receiver), `${field}.buffer`, report);
    attachments.push({ role: role.id, endpoint, authoredEndpoint: endpoint, direction: role.direction, event: role.event,
      ...(role.phase && { phase: role.phase }), ...(typeof match === 'string' && { match }), ...(buffer && { buffer }), path: field });
  }
  return attachments;
}

/**
 * Attachment counts. The base kind limits them; a Join needs two branches and releases to one receiver, and a Reply
 * pairs each caller's request with its return.
 */
function checkedCounts(connector: AuthoredConnector, roles: readonly ConnectorRole[], report: Report, forRun: boolean) {
  const { id: name, kind, attachments, path } = connector;
  const field = `${path}.attachments`;
  const { join, distribute, reply } = elementPipeline(connector.elements);
  if (!reply) {
    const limits = namedConnectorProtocols[kind].maximum;
    const maximum = { input: limits.input, output: join ? 1 : limits.output };
    for (const direction of ['input', 'output'] as const) {
      const count = attachments.filter(binding => binding.direction === direction).length;
      if (count > maximum[direction]) report(field, `This protocol accepts up to ${maximum[direction]} ${direction} attachment(s).`);
      const minimum = join && direction === 'input' ? 2 : 1;
      if (forRun && count < minimum) {
        const role = roles.find(item => item.direction === direction)!;
        const memberDirection = direction === 'input' ? 'output' : 'input';
        const ports = minimum === 1 ? `a component ${memberDirection} port` : `two distinct component ${memberDirection} ports`;
        const participants = distribute.to === 'matching' ? direction === 'input' ? ' publisher' : ' subscriber' : '';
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

function readScope(scope: Scope, members: MemberSignatures, types: Map<string, ConnectorType>, path: string, report: Report,
  componentTypes: ReadonlyMap<string, ComponentType>, forRun: boolean, order: EventTypeOrder) {
  const memberTypes = new Map(scope.instances.map(instance => [instance.id, componentTypes.get(instance.type)]));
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
      report(`${item}.type`, 'Choose a connector type declared in Components.');
      continue;
    }
    const overrides = settings !== undefined && checkSettings(settings, connectorElements(type), type.kind, `${item}.settings`, report)
      ? settings : undefined;
    const connector = { id: name, type: type.id, kind: type.kind, path: item, elements: connectorElements(type, overrides),
      attachments: readAttachments(attachments, type, members, { name, path: `${item}.attachments` }, order, report) };
    if (isMonitoringKind(type.kind)) {
      for (const message of monitoringIssues(connector, member => memberTypes.get(member), forRun)) report(`${item}.attachments`, message);
    } else checkedCounts(connector, type.roles, report, false);
    for (const binding of connector.attachments) if (binding.direction === 'input') claimOutput(outputs, binding, report);
    list.push(connector);
  }
  return list;
}

function claimOutput(outputs: Set<string>, binding: ResolvedConnectorAttachment, report: Report): void {
  if (outputs.has(binding.endpoint)) report(`${binding.path}.endpoint`, `${binding.authoredEndpoint} already sends through another connector. Choose a free output or detach its existing connection.`);
  outputs.add(binding.endpoint);
}

/** Every copy a saved tactic generated of each expanded instance, including copies of copies. */
function generatedCopies(expansion: AssemblyExpansion): (instance: string) => string[] {
  const direct = new Map<string, string[]>();
  for (const [expanded, origin] of Object.entries(expansion.sourceMap.instances)) {
    if (origin.generated) direct.set(origin.generated.sourceId, [...direct.get(origin.generated.sourceId) ?? [], expanded]);
  }
  const copiesOf = (instance: string): string[] => (direct.get(instance) ?? []).flatMap(copy => [copy, ...copiesOf(copy)]);
  return copiesOf;
}

/** A watched component's monitoring attachments, repeated on each generated copy, so the same watchdogs watch every replica. */
function replicaAttachments(kind: NamedConnectorKind, attachments: readonly ResolvedConnectorAttachment[],
  copiesOf: (instance: string) => string[]): ResolvedConnectorAttachment[] {
  return attachments.filter(binding => isWatchedAttachment(kind, binding)).flatMap(binding => {
    const [member, port] = binding.endpoint.split('.');
    return copiesOf(member).map(copy => ({ ...binding, endpoint: `${copy}.${port}` }));
  });
}

function expandConnectors(connectors: AuthoredConnector[], scope: readonly string[], expansion: AssemblyExpansion): ResolvedConnector[] {
  const key = scope.join('/');
  const primitive = new Map(Object.entries(expansion.sourceMap.instances)
    .filter(([, origin]) => !origin.generated && origin.scope.join('/') === key).map(([expanded, origin]) => [origin.localId, expanded]));
  const nested = new Map(expansion.occurrences.filter(member => member.scope.length === scope.length + 1 && member.scope.slice(0, -1).join('/') === key)
    .map(member => [member.scope.at(-1)!, member]));
  const copiesOf = generatedCopies(expansion);
  return connectors.map(connector => {
    const attachments = connector.attachments.map(binding => {
      const [member, port] = binding.authoredEndpoint.split('.');
      const endpoint = primitive.has(member) ? `${primitive.get(member)}.${port}`
        : nested.get(member)?.[binding.direction === 'input' ? 'outputs' : 'inputs'].find(candidate => candidate.id === port)?.address;
      return { ...binding, endpoint: endpoint ?? binding.authoredEndpoint };
    });
    return { ...connector, reference: [...scope, connector.id].join('/'), scope,
      attachments: [...attachments, ...replicaAttachments(connector.kind, attachments, copiesOf)] };
  });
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
  const order = EventTypeOrder.of(model);
  const types = readTypes(model.connectorTypes, order, report);
  const members = signatures(model);
  const componentTypes = new Map(model.types.map(type => [type.id, type]));
  const root = readScope(model, members(model), types, '', report, componentTypes, forRun, order);
  for (const [index, definition] of (model.assemblyLibrary ?? []).entries()) {
    templates.set(definition.id, readScope(definition, members(definition), types, `assemblyLibrary[${index}].`, report, componentTypes, forRun, order));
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
  for (const [index, connector] of active.entries()) active[index] = withWatchdogTimeout(connector, member => actors.get(member));
  for (const connector of active) {
    const monitoring = isMonitoringKind(connector.kind);
    if (forRun && !monitoring) checkedCounts(connector, types.get(connector.type)!.roles, report, true);
    for (const binding of connector.attachments) {
      const [member, port] = binding.endpoint.split('.');
      const type = actors.get(member);
      if (binding.direction === 'input') {
        claimOutput(reservedOutputs, binding, report);
        if (type?.routes?.some(route => route.output === port)) report(`${binding.path}.endpoint`, 'Remove the separate routing attachment from this output.');
      } else if (forRun && type && !type.handlers.some(handler => handler.input === port) && !(monitoring && type.watch?.input === port)) {
        const occurrence = expansion.sourceMap.instances[member].reference;
        issues.push(missingHandlerIssue(`${binding.path}.endpoint`, `${occurrence}.${port}`, type.id, port, binding.event));
      }
    }
  }
  reportBlockingCycles(active, expansion.model.connections, report);
  return { active, issues };
}

/** Whether a caller waits for its reply: a synchronous call–return. False for every other connector. */
export function callerWaits(connector: Pick<ResolvedConnector, 'elements'>): boolean {
  return elementPipeline(connector.elements).reply?.callerWaits === true;
}

/**
 * The name a student sees for a connector: its kind's catalog label, and for call–return the catalog entry its
 * Reply element selects, since synchronous and asynchronous call–return share one kind.
 */
export function connectorLabel(connector: Pick<ResolvedConnector, 'kind' | 'elements'>): string {
  if (connector.kind !== 'call-return') return namedConnectorProtocols[connector.kind].label;
  return callerWaits(connector) ? 'Synchronous call–return' : 'Asynchronous call–return';
}

/** Whether the connector correlates replies with requests (it has Reply). */
export function correlatesReplies(connector: Pick<ResolvedConnector, 'elements'>): boolean {
  return elementPipeline(connector.elements).reply !== undefined;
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
  if (isMonitoringKind(connector.kind)) return monitoringLegs(connector);
  if (correlatesReplies(connector)) {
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
    if (!callerWaits(connector)) continue;
    const call = connectorCall(connector);
    for (const { request } of call?.callers ?? []) add(request.endpoint, call!.callee.endpoint);
  }
  for (const connector of connectors) {
    if (!callerWaits(connector)) continue;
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
