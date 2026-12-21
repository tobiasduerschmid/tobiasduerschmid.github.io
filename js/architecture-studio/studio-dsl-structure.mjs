import {
  alternatives, fail, fieldPath, id, keyword, listOf, mapped, milliseconds, nullable, number, property, record, slot, symbolReference, text,
} from './studio-dsl-schema.mjs';
import { connectorAttachment, connectorDeclarations, splitConnectorDeclarations } from './studio-dsl-connectors.mjs';
import { reviewGrammar } from './studio-dsl-review.mjs';

const many = { required: true, repeat: true };
const repeated = empty => ({ repeat: true, empty });
const required = { required: true };
const typedId = (key, domain) => [id(), ':', id(key, domain)];

const crash = record(['At', ['atMs', milliseconds], 'For', ['forMs', milliseconds]]);
const component = record(typedId('type', 'componentType'), [
  property('Host', 'host', symbolReference('host')), property('WaitingCapacity', 'queue', number), property('Stream', 'streamId', text),
  property('MeanFailure', 'mttfMs', nullable(milliseconds, 'never')), property('Startup', 'startupMs', milliseconds),
  slot('Crash', 'crashes', crash, repeated('Crashes')),
], { optionalBody: true });

const binding = record([id('role', 'assemblyHostRole'), 'To', id('host', 'host')]);
const occurrence = mapped(record(typedId('definition', 'representation'), [slot('Bind', 'bindings', binding, many)], { optionalBody: true }),
  ({ bindings, ...value }, _note, { locations }, path) => {
    const hosts = new Map();
    for (const [index, { role, host }] of bindings.entries()) {
      const authored = `${path}.bindings[${index}]`;
      if (hosts.has(role)) fail(`Bind ${role} only once for this occurrence.`, locations.get(authored), `${path}.hosts.${role}`);
      hosts.set(role, host);
      locations.copyPrefix(`${authored}.host`, `${path}.hosts.${role}`);
    }
    return { ...value, hosts: Object.fromEntries(hosts) };
  }, ({ hosts, ...value }) => ({ ...value, bindings: Object.entries(hosts).map(([role, host]) => ({ role, host })) }));

const attachment = record([id('endpoint', 'attachmentEndpoint'), 'To', id('role', 'connectorRole')]);

/** Allow an attachment to be written at either its connector or its containing scope. */
export function scopedAttachments(codec) {
  return {
    forms: codec.forms.map(form => ({ ...form, slots: [...form.slots, slot('Attachment', 'scopeAttachments', connectorAttachment, many)] })),
    read(note, context, path) {
      const direct = note.body?.filter(statement => keyword(statement.name, 'Attachment')) ?? [];
      if (!direct.length) return codec.read(note, context, path);
      const connectors = new Map(note.body.filter(statement => keyword(statement.name, 'Connector'))
        .map(statement => [statement.args[0]?.value, statement]));
      const pending = new Map();
      for (const [index, statement] of direct.entries()) {
        const authored = `${fieldPath(path, 'scopeAttachments')}[${index}]`;
        const { role } = connectorAttachment.read(statement, context, authored);
        const connector = connectors.get(role.slice(0, role.lastIndexOf('.')));
        if (!connector) fail(`No connector in this scope declares ${role}.`, context.locations.get(`${authored}.role`), authored);
        const queued = pending.get(connector) ?? [];
        queued.push(statement);
        pending.set(connector, queued);
      }
      const body = note.body.filter(statement => !keyword(statement.name, 'Attachment')).map(statement => {
        if (!pending.has(statement)) return statement;
        return { ...statement, body: [...statement.body ?? [], ...pending.get(statement)] };
      });
      return codec.read({ ...note, body }, context, path);
    },
    write: codec.write,
  };
}
const connectorFields = record([id()], [
  property('Role', 'roles', alternatives('source', 'destination'), many),
  property('Mode', 'mode', alternatives('queue', 'call', 'dispatch'), required),
  property('Delay', 'delayMs', milliseconds, required), property('Weight', 'weight', number),
  slot('Attachment', 'attachments', attachment, many),
]);
const connector = mapped(connectorFields, ({ id, roles, attachments, ...value }, note, { locations }, path) => {
  if (roles.length !== 2 || !roles.includes('source') || !roles.includes('destination')) {
    fail('Declare Role source and Role destination exactly once on this connector.', note.at, `${path}.roles`);
  }
  const endpoints = {};
  for (const [index, { endpoint, role }] of attachments.entries()) {
    const authored = `${path}.attachments[${index}]`;
    const field = role === `${id}.source` ? 'from' : role === `${id}.destination` ? 'to' : null;
    if (!field) fail(`Attach to ${id}.source or ${id}.destination.`, locations.get(`${authored}.role`), authored);
    if (Object.hasOwn(endpoints, field)) fail(`The role ${role} already has an attachment.`, locations.get(authored), authored);
    endpoints[field] = endpoint;
    locations.copyPrefix(`${authored}.endpoint`, `${path}.${field}`);
  }
  if (endpoints.from === undefined || endpoints.to === undefined) {
    fail(`Attach an output to ${id}.source and an input to ${id}.destination.`, note.at, `${path}.attachments`);
  }
  return { id, ...endpoints, ...value };
}, ({ from, to, ...value }) => ({
  ...value, roles: ['source', 'destination'],
  attachments: [{ endpoint: from, role: `${value.id}.source` }, { endpoint: to, role: `${value.id}.destination` }],
}));

const inputBoundary = record([id(), 'Input', id('event', 'event'), 'To', id('to', 'boundaryInput')]);
const outputBoundary = record([id(), 'Output', id('event', 'event'), 'From', id('from', 'boundaryOutput')]);
const boundary = {
  forms: [...inputBoundary.forms, ...outputBoundary.forms],
  read(note, context, path) {
    const direction = note.args[1];
    if (keyword(direction?.value, 'Input')) return inputBoundary.read(note, context, path);
    if (keyword(direction?.value, 'Output')) return outputBoundary.read(note, context, path);
    fail('Choose Input or Output for this boundary.', direction?.at ?? note.end, path);
  },
  write(name, value) { return (Object.hasOwn(value, 'to') ? inputBoundary : outputBoundary).write(name, value); },
};

const members = [
  slot('Component', 'instances', component, many),
  slot('Assembly', 'assemblies', occurrence, repeated('Assemblies')),
  ...connectorDeclarations(connector),
];

const assemblyFields = record([id()], [
  property('Kind', 'kind', alternatives('component', 'connector'), required),
  property('Label', 'label', text), property('HostRole', 'hostRoles', undefined, many),
  slot('Boundary', 'boundaries', boundary, many), ...members,
]);

export const representation = scopedAttachments(splitConnectorDeclarations(mapped(assemblyFields, ({ boundaries, ...value }, _note, { locations }, path) => {
  const ports = { inputs: [], outputs: [] };
  for (const [index, port] of boundaries.entries()) {
    const list = Object.hasOwn(port, 'to') ? 'inputs' : 'outputs';
    const canonical = `${fieldPath(path, list)}[${ports[list].length}]`;
    locations.copyPrefix(`${fieldPath(path, 'boundaries')}[${index}]`, canonical);
    ports[list].push(port);
  }
  return { ...value, ...ports };
}, ({ inputs, outputs, ...value }) => ({ ...value, boundaries: [...inputs, ...outputs] }))));

const styleRole = record([id('role', 'styleRole'), ['members', listOf(symbolReference('styleMember'))]]);
const scopedRoleMembers = record([], [
  property('Members', 'instances', listOf(symbolReference('styleMember')), required),
  property('Boundary', 'boundary', alternatives('open', 'closed')),
]);
const styleFields = record(typedId('profile', 'styleProfile'), [
  property('Version', 'version', number), property('InAssembly', 'inAssembly', symbolReference('occurrencePath')),
  property('Members', 'simpleScope', listOf(symbolReference('styleMember'))), slot('Scope', 'scope', scopedRoleMembers),
  slot('Role', 'roles', styleRole, many),
]);

const style = mapped(styleFields, ({ simpleScope, scope, roles, ...value }, note, { locations }, path) => {
  if (simpleScope !== undefined && scope !== undefined) fail('Choose Members or a Scope block for this style.', note.at, `${path}.scope`);
  const roleMap = new Map();
  for (const [index, role] of roles.entries()) {
    if (roleMap.has(role.role)) fail(`Set the style role ${role.role} only once.`, locations.get(`${path}.roles[${index}]`), `${path}.roles`);
    roleMap.set(role.role, role.members);
  }
  const scopeValue = scope ?? simpleScope;
  return { ...value, ...(scopeValue !== undefined && { scope: scopeValue }), roles: Object.fromEntries(roleMap) };
}, ({ scope, roles, ...value }) => ({
  ...value, ...(Array.isArray(scope) ? { simpleScope: scope } : { scope }),
  roles: Object.entries(roles).map(([role, members]) => ({ role, members })),
}));

const replicaSignature = [id(), 'On', id('host', 'physicalHost')];
const spareReplica = record(replicaSignature, [property('Standby', 'standby', alternatives(true))], { optionalBody: true });
const plainReplica = record(replicaSignature);
/** A replica reads with or without a block; it prints a block only for a warm spare, so a plain replica reads as before. */
const replica = {
  ...spareReplica,
  write: (name, value) => (value.standby === undefined ? plainReplica : spareReplica).write(name, value),
};
const tacticFields = {
  'increase-waiting-capacity': [property('Instance', 'instanceId', symbolReference('instancePath'), required), property('Capacity', 'capacity', number, required)],
  'replicate-and-distribute': [
    property('Instance', 'instanceId', symbolReference('instancePath'), required),
    property('Ingress', 'ingressConnectionId', symbolReference('ingressPath'), required),
    slot('Replica', 'replicas', replica, many), property('DistinctHosts', 'requireDistinctHosts', alternatives(true, false)),
  ],
  'decouple-blocking': [
    property('Connection', 'connectionId', symbolReference('callPath'), required), property('Delay', 'delayMs', milliseconds, required),
    property('Capacity', 'capacity', number, required), property('Workload', 'workloadId', symbolReference('workload'), required),
    property('Branch', 'branchCompletion', symbolReference('outputEndpoint'), required),
    property('BranchDeadline', 'branchDeadlineMs', milliseconds, required),
  ],
};

function tacticCodec(name) {
  return record([id(), ':', ['tactic', alternatives(name)]], tacticFields[name]);
}

const tactic = {
  forms: Object.keys(tacticFields).flatMap(name => tacticCodec(name).forms),
  read(note, context, path) {
    const name = note.args[2]?.value;
    if (typeof name !== 'string' || !Object.hasOwn(tacticFields, name.toLowerCase())) {
      fail('Choose increase-waiting-capacity, replicate-and-distribute, or decouple-blocking.', note.args[2]?.at ?? note.end, `${path}.request.id`);
    }
    const { id, tactic, ...fields } = tacticCodec(name.toLowerCase()).read(note, context, path);
    context.locations.copyPrefix(`${path}.tactic`, `${path}.request.id`);
    for (const key of Object.keys(fields)) context.locations.copyPrefix(`${path}.${key}`, `${path}.request.${key}`);
    return { id, request: { id: tactic, ...fields } };
  },
  write(name, { id, request }) {
    const { id: tactic, ...fields } = request;
    return tacticCodec(tactic).write(name, { id, tactic, ...fields });
  },
};

export const systemStructure = [
  ...members, slot('Style', 'styleClaims', style, repeated('Styles')),
  slot('Review', 'review', reviewGrammar),
  slot('Tactic', 'tacticApplications', tactic, repeated('Tactics')),
];
