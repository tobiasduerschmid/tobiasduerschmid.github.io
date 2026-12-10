import { eventTypeOrder, namedConnectorProtocols, validateArchitecture } from './analysis.mjs';
import { unusedId } from './diagram-edit-utils.mjs';
import { portMismatch } from './diagram-port-contract.mjs';
import { adaptConnectorEvent } from './connector-catalog.mjs';

export const connectorTypeNode = id => `connector-type:${id}`;
export const connectorInstanceNode = id => `connector-instance:${id}`;
export const connectorAttachmentEdge = (id, index) => `connector-attachment:${id}:${index}`;
export const connectorType = (model, id) => model.connectorTypes?.find(type => type.id === id);

const selectedNode = id => ({ select: { kind: 'node', id } });
const selectedEdge = id => ({ select: { kind: 'edge', id } });
const scopes = model => [model, ...(model.assemblyLibrary ?? [])];
const occurrences = scope => scope.connectorInstances ?? [];
const memberPortDirection = direction => direction === 'input' ? 'output' : 'input';

export function connectorDefinitionFor(item, view) {
  if (item.kind === 'connector-type') return connectorTypeNode(item.record.id);
  const instance = connectorInstanceNode(item.connectorId ?? item.record.id);
  const scope = view.assembly ? `assembly-definition:${view.assembly}:` : '';
  return `${scope}${instance}${item.kind === 'connector-attachment' ? `:attachment:${item.attachmentIndex}` : ''}`;
}

export function connectorRoles(model, connector) {
  return connectorType(model, connector.type).roles;
}

export function connectorAttachmentRole(model, connector, attachment) {
  return connectorRoles(model, connector).find(role => role.id === attachment.role);
}

export function connectorMemberEndpoints(model, scope) {
  return occurrences(scope).flatMap(connector => connector.attachments.map(arm => ({
    connector, arm, side: `${memberPortDirection(connectorAttachmentRole(model, connector, arm).direction)}s`,
  })));
}

export function requireFreeNamedOutput(model, scope, endpoint) {
  const existing = connectorMemberEndpoints(model, scope).find(({ arm, side }) => side === 'outputs' && arm.endpoint === endpoint);
  if (existing) {
    throw new Error(`${endpoint} is already attached to ${existing.connector.id}.${existing.arm.role}. Choose another output or remove that attachment.`);
  }
}

export function addConnectorType(model) {
  const definitions = model.connectorTypes ??= [];
  const id = unusedId('ConnectorType', definitions.map(type => type.id));
  const kind = 'broadcast';
  definitions.push({ id, kind, roles: structuredClone(namedConnectorProtocols[kind].roles) });
  return selectedNode(connectorTypeNode(id));
}

export function connectorScopeIds(scope) {
  return [...scope.instances, ...(scope.assemblies ?? []), ...scope.connections, ...occurrences(scope)].map(item => item.id);
}

export function placeConnector(model, scope, typeId) {
  const type = connectorType(model, typeId);
  if (!type) throw new Error('Choose an existing connector type.');
  const id = unusedId(type.id[0].toLowerCase() + type.id.slice(1), connectorScopeIds(scope));
  (scope.connectorInstances ??= []).push({ id, type: type.id, attachments: [] });
  return selectedNode(connectorInstanceNode(id));
}

function ensureValid(model) {
  const [issue] = validateArchitecture(model);
  if (issue) throw new Error(issue.message);
}

function requireConnectorMember(model, connector, role, member) {
  if (!['instance', 'assembly'].includes(member.item.kind)) throw new Error('Attach a connector role to a component or assembly port.');
  const issue = portMismatch(`Connector role ${connector.id}.${role.id}`, memberPortDirection(role.direction),
    role.event, member.address, member.port, eventTypeOrder(model));
  if (issue) throw new Error(issue);
}

/** Mutate a transaction draft by adding an arm to one named connector role. */
export function attachConnector(model, scope, from, to) {
  const [end, member] = from.item.kind === 'connector-instance' ? [from, to] : [to, from];
  const instance = end.item.record;
  const before = instance.type;
  const authored = connectorRoles(model, instance).find(role => role.id === end.port.id);
  const role = ['instance', 'assembly'].includes(member.item.kind)
    ? adaptConnectorEvent(model, instance, authored, member.port.event) : authored;
  requireConnectorMember(model, instance, role, member);
  if (role.direction === 'input') {
    requireFreeNamedOutput(model, scope, member.address);
    const occupied = scope.connections.find(wire => wire.from === member.address);
    if (occupied) {
      throw new Error(`${member.address} is already connected to ${occupied.to}. Choose a free output or remove that connection.`);
    }
  }
  const index = instance.attachments.length;
  instance.attachments.push({ role: role.id, endpoint: member.address });
  ensureValid(model);
  const retyped = instance.type !== before && { notice: `Connection saved. ${instance.id} now has connector type ${instance.type}.` };
  return { ...selectedEdge(connectorAttachmentEdge(instance.id, index)), ...retyped };
}

/** Rewire only the member end of an existing arm, retaining its role and filter. */
export function diagramConnectorRewire(model, view, edge, end, member) {
  if (!edge.rewire.includes(end)) throw new Error('This end is the named connector role. Move the component end.');
  const scope = view.assembly ? model.assemblyLibrary.find(item => item.id === view.assembly) : model;
  const instance = occurrences(scope).find(row => row.id === edge.connectorId);
  const attachment = instance.attachments[edge.attachmentIndex];
  requireConnectorMember(model, instance, connectorAttachmentRole(model, instance, attachment), member);
  attachment.endpoint = member.address;
}

function roleSignature(role) {
  return `${role.direction}:${role.phase ?? ''}`;
}

function exchangeRoles(instance, previous, next) {
  const signatureById = new Map(previous.map(role => [role.id, roleSignature(role)]));
  const newRole = new Map(next.map(role => [roleSignature(role), role.id]));
  for (const attachment of instance.attachments) {
    const replacement = newRole.get(signatureById.get(attachment.role));
    if (!replacement) throw new Error('Detach ports that use the old protocol before changing its role structure.');
    attachment.role = replacement;
  }
}

function keepProtocolSettings(record, kind) {
  if (!record.settings) return;
  const { defaults } = namedConnectorProtocols[kind];
  const settings = Object.fromEntries(Object.entries(record.settings).filter(([key]) => Object.hasOwn(defaults, key)));
  if (Object.keys(settings).length) record.settings = settings;
  else delete record.settings;
}

function replaceSettings(record, settings) {
  if (settings && Object.keys(settings).length) record.settings = settings;
  else delete record.settings;
}

function updateConnectorType(model, type, patch) {
  for (const scope of scopes(model)) {
    for (const instance of occurrences(scope).filter(row => row.type === type.id)) {
      exchangeRoles(instance, type.roles, patch.roles);
      if (type.kind !== patch.kind) keepProtocolSettings(instance, patch.kind);
      instance.type = patch.id;
    }
  }
  Object.assign(type, { id: patch.id, kind: patch.kind, roles: patch.roles });
  replaceSettings(type, patch.settings);
  return selectedNode(connectorTypeNode(type.id));
}

/** Rename an instance or set its overrides; a `type` in the patch switches its type, keeping attachments by role shape. */
function updateConnectorInstance(model, instance, patch) {
  const type = patch.type ?? instance.type;
  if (instance.type !== type) {
    exchangeRoles(instance, connectorRoles(model, instance), connectorType(model, type).roles);
  }
  Object.assign(instance, { id: patch.id ?? instance.id, type });
  replaceSettings(instance, patch.settings);
  return selectedNode(connectorInstanceNode(instance.id));
}

function updateConnectorAttachment(entry, patch) {
  Object.assign(entry.record, { role: patch.role, endpoint: patch.endpoint });
  if (patch.match === undefined) delete entry.record.match;
  else entry.record.match = patch.match;
  return selectedEdge(entry.id);
}

const updaters = {
  'connector-type': (model, entry, patch) => updateConnectorType(model, entry.record, patch),
  'connector-instance': (model, entry, patch) => updateConnectorInstance(model, entry.record, patch),
  'connector-attachment': (_model, entry, patch) => updateConnectorAttachment(entry, patch),
};

export function diagramConnectorUpdate(model, entry, patch) {
  return updaters[entry.kind](model, entry, patch);
}

export function removeDiagramConnector(model, scope, entry) {
  if (entry.kind === 'connector-attachment') {
    occurrences(scope).find(item => item.id === entry.connectorId).attachments.splice(entry.attachmentIndex, 1);
  } else if (entry.kind === 'connector-instance') {
    scope.connectorInstances = occurrences(scope).filter(item => item !== entry.record);
  } else {
    const used = scopes(model).some(owner => occurrences(owner).some(item => item.type === entry.record.id));
    if (used) throw new Error('Remove or retype its connector instances before removing this definition.');
    model.connectorTypes = model.connectorTypes.filter(item => item !== entry.record);
  }
}

export function connectorArmsForMember(scope, id) {
  return occurrences(scope).flatMap(instance => instance.attachments.filter(arm => arm.endpoint.startsWith(`${id}.`)));
}

export function removeMemberConnectorArms(scope, id) {
  const arms = new Set(connectorArmsForMember(scope, id));
  for (const instance of occurrences(scope)) instance.attachments = instance.attachments.filter(arm => !arms.has(arm));
}
