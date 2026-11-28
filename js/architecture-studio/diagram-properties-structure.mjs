import { diagramEndpoints } from './diagram-model.mjs';
import { diagramScope } from './diagram-projection.mjs';
import {
  fieldGrid, idOptions, node, numberField, readFields, selectField, setOptions, wrapField,
} from './editor-forms.mjs';
import { choices, disclosure, fieldValues, identifierField } from './diagram-properties-controls.mjs';

const connectorModes = choices({ queue: 'Queued', call: 'Blocking call', dispatch: 'Dispatch to one target' });

function scopeHosts(model, view) {
  return view.assembly ? diagramScope(model, view).hostRoles.map(value => ({ value })) : idOptions(model.hosts);
}

function textArea(label, value, rows, maxLength) {
  const control = node('textarea');
  control.rows = rows;
  if (maxLength !== undefined) control.maxLength = maxLength;
  control.value = value ?? '';
  const displayed = control.value;
  return wrapField(label, control, () => control.value === displayed ? value : control.value || undefined);
}

function instanceProperties(form, record, { model, view }) {
  const fields = {
    id: identifierField('Instance ID', record.id),
    type: selectField('Component type', idOptions(model.types), record.type),
    host: selectField(view.assembly ? 'Host role' : 'Assigned host', scopeHosts(model, view), record.host),
    queue: numberField('Waiting capacity', record.queue, { integer: true, max: 10000 }),
  };
  form.append(fieldGrid(fields));
  const advanced = disclosure('Execution settings');
  const streamId = textArea('Random stream identity', record.streamId, 2, 512);
  advanced.append(streamId.wrapper, node('p', 'Leave empty to use the instance’s scoped identifier.', 'studio-help'));
  form.append(advanced);
  return () => ({ ...readFields(fields), streamId: streamId.read() });
}

function occurrenceProperties(form, record, { model, view }) {
  const definitions = (model.assemblyLibrary ?? []).filter(item => item.id !== view.assembly);
  const definitionOptions = definitions.map(item => ({ value: item.id, label: item.label ?? item.id }));
  const id = identifierField('Occurrence ID', record.id);
  const definition = selectField('Assembly definition', definitionOptions, record.definition);
  form.append(fieldGrid({ id, definition }));
  const deployment = disclosure('Host role bindings');
  const assignments = node('div', null, 'studio-field-grid');
  deployment.append(assignments);
  form.append(deployment);
  const hosts = scopeHosts(model, view);
  const bindings = new Map(Object.entries(record.hosts));
  let fields = {};
  function refresh() {
    for (const [role, value] of Object.entries(readFields(fields))) bindings.set(role, value);
    const roles = definitions.find(candidate => candidate.id === definition.read())?.hostRoles ?? [];
    fields = Object.fromEntries(roles.map(role => [role,
      selectField(`Host for ${role}`, hosts, bindings.get(role), 'Choose an allocation'),
    ]));
    deployment.hidden = roles.length === 0;
    assignments.replaceChildren(...Object.values(fields).map(field => field.wrapper));
    if (definition.read() !== record.definition) deployment.open = true;
  }
  definition.control.addEventListener('change', refresh);
  refresh();
  return () => ({ id: id.read(), definition: definition.read(), hosts: readFields(fields) });
}

function definitionProperties(form, record) {
  return fieldValues(form, {
    id: identifierField('Definition ID', record.id),
    label: textArea('Display label', record.label, 2),
    kind: selectField('Definition kind', choices({ component: 'Assembly', connector: 'Connector' }), record.kind),
  });
}

function hostProperties(form, record) {
  const main = {
    id: identifierField('Host ID', record.id),
    slots: numberField('Processing lanes', record.slots, { min: 1, max: 64, integer: true }),
  };
  const failure = disclosure('Failure and repair');
  const reliability = {
    mttfMs: numberField('Mean time to failure (ms)', record.mttfMs, { optional: true }),
    mttrMs: numberField('Mean time to repair (ms)', record.mttrMs, { optional: true }),
  };
  failure.append(fieldGrid(reliability), node('p', 'Leave both times empty for an always-up host.', 'studio-help'));
  const energy = disclosure('Power');
  const power = {
    idleW: numberField('Idle power (W)', record.idleW, { max: 1e9 }),
    activeW: numberField('Extra power per occupied lane (W)', record.activeW, { max: 1e9 }),
    downW: numberField('Power while down (W)', record.downW, { max: 1e9 }),
  };
  energy.append(fieldGrid(power));
  form.append(fieldGrid(main), failure, energy);
  return () => readFields({ ...main, ...reliability, ...power });
}

function connectionProperties(form, record, { model, view }) {
  const inputs = diagramEndpoints(model, view, 'input');
  const outputs = diagramEndpoints(model, view, 'output');
  const compatible = source => inputs.filter(input => input.event === outputs.find(output => output.value === source)?.event);
  const fields = {
    id: identifierField('Connection ID', record.id),
    from: selectField('From output', outputs, record.from, 'Choose an output'),
    to: selectField('To input', compatible(record.from), record.to, 'Choose a compatible input'),
    mode: selectField('Connection mode', connectorModes, record.mode),
    delayMs: numberField('Transfer delay (ms)', record.delayMs),
  };
  form.append(fieldGrid(fields));
  const advanced = disclosure('Connection properties');
  const weight = numberField('Connection weight', record.weight, { optional: true, max: 1e12 });
  const { connections } = diagramScope(model, view);
  const currentPosition = connections.findIndex(connection => connection.id === record.id) + 1;
  const order = numberField('Connection position', currentPosition, { min: 1, max: connections.length, integer: true });
  advanced.append(fieldGrid({ weight, order }), node('p', 'Among targets of the same dispatch output, relative connection position determines the default candidate order.', 'studio-help'));
  form.append(advanced);
  const refresh = () => {
    weight.wrapper.hidden = weight.control.disabled = fields.mode.read() !== 'dispatch';
  };
  fields.mode.control.addEventListener('change', refresh);
  fields.from.control.addEventListener('change', () => {
    setOptions(fields.to.control, compatible(fields.from.read()), fields.to.read(), 'Choose a compatible input');
  });
  refresh();
  return () => ({
    ...readFields(fields), weight: weight.control.disabled ? undefined : weight.read() ?? undefined,
    ...(order.read() !== currentPosition && { order: order.read() }),
  });
}

function boundaryProperties(form, record, { model, view, binding }) {
  const direction = Object.hasOwn(record, 'to') ? 'input' : 'output';
  const addresses = diagramEndpoints(model, view, direction);
  const field = direction === 'input' ? 'to' : 'from';
  const endpoint = selectField(`Bound ${direction}`, addresses, record[field]);
  const event = node('p', `Event type ${record.event}`, 'studio-help');
  const currentEvent = () => addresses.find(item => item.value === endpoint.read())?.event;
  endpoint.control.addEventListener('change', () => { event.textContent = `Event type ${currentEvent() ?? '—'}`; });
  const id = identifierField('Public port ID', record.id);
  form.append(fieldGrid(binding ? { endpoint } : { id, endpoint }), event);
  return () => ({ ...(!binding && { id: id.read() }), [field]: endpoint.read(), event: currentEvent() ?? record.event });
}

function allocationProperties(form, record, { model, view }) {
  if (record.role) form.append(node('p', `Host role ${record.role}`, 'studio-help'));
  return fieldValues(form, {
    host: selectField(view.assembly ? 'Assigned host role' : 'Assigned host', scopeHosts(model, view), record.host),
  });
}

const structureFields = {
  instance: instanceProperties,
  assembly: (form, record, context) => context.view.kind === 'library' ? definitionProperties(form, record) : occurrenceProperties(form, record, context),
  host: hostProperties,
  'host-role': (form, record) => fieldValues(form, { id: identifierField('Host role ID', record.id) }),
  connection: connectionProperties,
  allocation: allocationProperties,
  input: boundaryProperties,
  output: boundaryProperties,
  binding: (form, record, context) => boundaryProperties(form, record, { ...context, binding: true }),
};

export function structureProperties(form, item, view, model) {
  return structureFields[item.kind]?.(form, item.record, { model, view });
}
