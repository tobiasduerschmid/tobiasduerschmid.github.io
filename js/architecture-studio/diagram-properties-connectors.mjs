import { connectorAttachmentEdge, connectorType } from './diagram-connectors.mjs';
import { namedConnectorProtocols } from './analysis.mjs';
import { diagramEndpoints } from './diagram-commands.mjs';
import { diagramScope } from './diagram-projection.mjs';
import { button, fieldGrid, idOptions, node, numberField, readFields, selectField, setOptions, subgroup } from './editor-forms.mjs';
import { choices, disclosure, identifierField, optionalSelect } from './diagram-properties-controls.mjs';

const protocolChoices = () => Object.entries(namedConnectorProtocols).map(([value, protocol]) => ({ value, label: protocol.label }));
const overflowChoices = choices({ drop: 'Drop new event', block: 'Wait for space' });
const blockingChoices = choices({ true: 'Wait for the reply', false: 'Continue before the reply' });

function numericSetting(label, value, inherited, options) {
  const field = numberField(label, value, { optional: true, ...options });
  field.control.placeholder = String(inherited);
  return field;
}

function choiceSetting(label, options, value, inherited) {
  const current = options.find(option => option.value === String(inherited)).label;
  return optionalSelect(label, options, value === undefined ? undefined : String(value), `Inherit ${current.toLowerCase()}`);
}

const settingField = {
  delayMs: (value, inherited, kind) => numericSetting(kind === 'call-return' ? 'Request delay (ms)' : 'Transfer delay (ms)', value, inherited),
  replyDelayMs: (value, inherited) => numericSetting('Reply delay (ms)', value, inherited),
  timeoutMs: (value, inherited) => numericSetting('Reply timeout (ms)', value, inherited),
  capacity: (value, inherited) => numericSetting('Waiting capacity', value, inherited, { integer: true }),
  retryMs: (value, inherited) => numericSetting('Retry interval (ms)', value, inherited),
  overflow: (value, inherited) => choiceSetting('When full', overflowChoices, value, inherited),
  blocking: (value, inherited) => choiceSetting('Caller behavior', blockingChoices, value, inherited),
};

function settingsEditor(container, type, values, label, inherited = {}) {
  const defaults = { ...namedConnectorProtocols[type].defaults, ...inherited };
  const fields = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, settingField[key](values?.[key], value, type)]));
  const detail = node('p', label, 'studio-help');
  container.replaceChildren(container.firstElementChild, fieldGrid(fields), detail);
  return () => Object.fromEntries(Object.entries(readFields(fields))
    .filter(([, value]) => value != null)
    .map(([key, value]) => [key, key === 'blocking' ? value === 'true' : value]));
}

function roleLabels(role) {
  const phase = role.phase ? `${role.phase[0].toUpperCase()}${role.phase.slice(1)} ` : '';
  const name = role.phase ? role.direction : `${role.direction[0].toUpperCase()}${role.direction.slice(1)}`;
  return { role: `${phase}${name} role ID`, event: phase ? `${phase.trim()} event type` : 'Event type' };
}

function rolesEditor(container, roles) {
  const events = new Map();
  for (const role of roles) {
    if (!events.has(role.phase)) events.set(role.phase, identifierField(roleLabels(role).event, role.event));
  }
  const names = roles.map(role => identifierField(roleLabels(role).role, role.id));
  container.replaceChildren(container.firstElementChild, fieldGrid([...events.values(), ...names]));
  return () => roles.map((role, index) => ({ ...role, id: names[index].read(), event: events.get(role.phase).read() }));
}

function typeProperties(form, record) {
  const id = identifierField('Connector type ID', record.id);
  const protocol = selectField('Protocol', protocolChoices(), record.kind);
  const roles = subgroup('Typed roles');
  const settings = subgroup('Protocol settings');
  form.append(fieldGrid({ id, protocol }), roles, settings);
  const drafts = new Map([[record.kind, { roles: record.roles, settings: record.settings }]]);
  let current;
  let read;
  function refresh() {
    if (read) drafts.set(current, read());
    current = protocol.read();
    if (!current) return;
    const unset = namedConnectorProtocols[current].roles;
    const draft = drafts.get(current) ?? { roles: unset };
    const roleFields = rolesEditor(roles, draft.roles);
    const parameters = settingsEditor(settings, current, draft.settings, 'Blank fields use the protocol defaults.');
    read = () => ({ roles: roleFields(), settings: parameters() });
  }
  protocol.control.addEventListener('change', refresh);
  refresh();
  return () => ({ id: id.read(), kind: protocol.read(), ...read() });
}

function attachmentList(form, connector, model, activate) {
  const details = disclosure('Attachments');
  details.open = true;
  if (!connector.attachments.length) {
    details.append(node('p', 'Use the diagram’s connection handles to attach component ports to the connector roles.', 'studio-help'));
  } else {
    const list = node('ul', null, 'studio-connector-attachments');
    const { roles } = connectorType(model, connector.type);
    for (const [index, arm] of connector.attachments.entries()) {
      const incoming = roles.find(role => role.id === arm.role).direction === 'input';
      const route = incoming ? `${arm.endpoint} to ${arm.role}` : `${arm.role} to ${arm.endpoint}`;
      const name = arm.match === undefined ? route : `${route} · Match ${arm.match}`;
      const item = node('li');
      item.append(button(name, () => activate({ kind: 'edge', id: connectorAttachmentEdge(connector.id, index) })));
      list.append(item);
    }
    details.append(list);
  }
  form.append(details);
}

function instanceProperties(form, connector, model, activate) {
  const id = identifierField('Connector instance ID', connector.id);
  const type = selectField('Connector type', idOptions(model.connectorTypes), connector.type);
  const settings = subgroup('Instance overrides');
  form.append(fieldGrid({ id, type }), settings);
  const drafts = new Map([[connector.type, connector.settings]]);
  let current;
  let parameters;
  function refresh() {
    if (parameters) drafts.set(current, parameters());
    current = type.read();
    if (!current) return;
    const definition = connectorType(model, current);
    parameters = settingsEditor(settings, definition.kind, drafts.get(current), 'Blank fields inherit settings from the connector type.', definition.settings);
  }
  type.control.addEventListener('change', refresh);
  refresh();
  attachmentList(form, connector, model, activate);
  return () => ({ id: id.read(), type: type.read(), settings: parameters() });
}

function attachmentProperties(form, item, view, model) {
  const connector = diagramScope(model, view).connectorInstances.find(instance => instance.id === item.connectorId);
  const type = connectorType(model, connector.type);
  const { record } = item;
  const role = selectField('Connector role', idOptions(type.roles), record.role);
  const endpoint = selectField('Member port', [], undefined, 'Choose a typed port');
  const match = identifierField('Match request class', record.match, true);
  const classes = [...new Set(model.workloads.map(workload => workload.requestClass).filter(Boolean))].sort();
  const classList = node('datalist');
  classList.id = 'studio-subscription-classes';
  for (const value of classes) classList.append(node('option', value));
  if (classes.length) match.control.setAttribute('list', classList.id);
  const classHelp = classes.length ? ` Workload classes include ${classes.slice(0, 4).join(', ')}${classes.length > 4 ? ', and more' : ''}.` : '';
  const help = node('p', `Leave blank to deliver every request class.${classHelp}`, 'studio-help');
  help.id = 'studio-subscription-class-help';
  match.control.setAttribute('aria-describedby', help.id);
  function refresh(preferred = endpoint.read()) {
    const descriptor = type.roles.find(item => item.id === role.read());
    const direction = descriptor?.direction === 'input' ? 'output' : 'input';
    const members = diagramEndpoints(model, view, direction).filter(item => item.event === descriptor?.event);
    setOptions(endpoint.control, members, preferred, 'Choose a typed port');
    const filterable = type.kind === 'publish-subscribe' && descriptor?.direction === 'output';
    match.wrapper.hidden = match.control.disabled = help.hidden = !filterable;
  }
  role.control.addEventListener('change', () => refresh());
  refresh(record.endpoint);
  form.append(fieldGrid({ role, endpoint, match }), classList, help);
  return () => ({ role: role.read(), endpoint: endpoint.read(), match: match.control.disabled ? undefined : match.read() || undefined });
}

export function namedConnectorProperties(form, item, view, model, activate) {
  if (item.kind === 'connector-type') return typeProperties(form, item.record);
  if (item.kind === 'connector-instance') return instanceProperties(form, item.record, model, activate);
  if (item.kind === 'connector-attachment') return attachmentProperties(form, item, view, model);
}
