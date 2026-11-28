import { namedConnectorProtocols } from './analysis.mjs';
import { alternatives, fail, fieldPath, id, listOf, mapped, milliseconds, number, property, record, reference, slot } from './studio-dsl-schema.mjs';

const many = { required: true, repeat: true };
const required = { required: true };
const settings = record([], [
  property('Delay', 'delayMs', milliseconds),
  property('ReplyDelay', 'replyDelayMs', milliseconds),
  property('Timeout', 'timeoutMs', milliseconds),
  property('Capacity', 'capacity', number),
  property('Overflow', 'overflow', alternatives('drop', 'block')),
  property('Blocking', 'blocking', alternatives(true, false)),
  property('Retry', 'retryMs', milliseconds),
]);

function withTail(signature, optionalTail) {
  const base = record(signature);
  const extended = record([...signature, ...optionalTail]);
  return {
    forms: [...base.forms, ...extended.forms],
    read: (note, context, path) => (note.args.length > signature.length ? extended : base).read(note, context, path),
    write: (name, value) => (value[optionalTail.at(-1)[0]] === undefined ? base : extended).write(name, value),
  };
}

const role = withTail([
  id(), ['direction', alternatives('input', 'output')], id('event', 'event'),
], ['Phase', ['phase', alternatives('request', 'reply')]]);

export const connectorDefinition = record([id()], [
  property('Protocol', 'kind', alternatives(...Object.keys(namedConnectorProtocols)), required),
  slot('Role', 'roles', role, many),
  slot('Settings', 'settings', settings),
]);

export const connectorAttachment = withTail([
  id('endpoint', 'attachmentEndpoint'), 'To', id('role', 'connectorRole'),
], ['Match', id('match', 'requestClass')]);

const namedFields = record([id(), ':', id('type', 'connectorType')], [
  slot('Settings', 'settings', settings),
  slot('Attachment', 'attachments', connectorAttachment, many),
], { optionalBody: true });

const namedConnector = mapped(namedFields, ({ id, attachments, ...value }, _note, { locations }, path) => ({
  id, ...value, attachments: attachments.map((attachment, index) => {
    if (!attachment.role.startsWith(`${id}.`)) {
      const field = `${path}.attachments[${index}].role`;
      fail(`Refer to a role owned by ${id}.`, locations.get(field), field);
    }
    return { ...attachment, role: attachment.role.slice(id.length + 1) };
  }),
}), ({ id, attachments, ...value }) => ({
  id, ...value, attachments: attachments.map(attachment => ({ ...attachment, role: `${id}.${attachment.role}` })),
}));

/** The typed declaration and the legacy two-ended declaration share the Connector spelling. */
export function connectorDeclarations(legacy) {
  const connector = {
    forms: [...legacy.forms, ...namedConnector.forms],
    read: (note, context, path) => (note.args.length > 1 ? namedConnector : legacy).read(note, context, path),
    write: (name, value) => (value.type === undefined ? legacy : namedConnector).write(name, value),
  };
  return [
    slot('Connector', 'connectorDeclarations', connector, many),
    property('ConnectorInstances', 'clearConnectors', listOf(reference)),
  ];
}

export function splitConnectorDeclarations(codec) {
  return mapped(codec, ({ connectorDeclarations, clearConnectors, ...rest }, _note, { locations }, path) => {
    const connections = [];
    const connectorInstances = [];
    for (const [index, item] of connectorDeclarations.entries()) {
      const list = item.type === undefined ? connections : connectorInstances;
      const field = list === connections ? 'connections' : 'connectorInstances';
      locations.copyPrefix(fieldPath(path, `connectorDeclarations[${index}]`), fieldPath(path, `${field}[${list.length}]`));
      list.push(item);
    }
    const clearPath = fieldPath(path, 'clearConnectors');
    if (clearConnectors && (clearConnectors.length || connectorInstances.length)) {
      fail('Use ConnectorInstances [] only for an empty list of named connectors.', locations.get(clearPath), clearPath);
    }
    return { ...rest, connections, ...((connectorInstances.length || clearConnectors) && { connectorInstances }) };
  }, ({ connections, connectorInstances, ...rest }) => ({
    ...rest, connectorDeclarations: [...connections, ...(connectorInstances ?? [])],
    ...(connectorInstances?.length === 0 && { clearConnectors: [] }),
  }));
}
