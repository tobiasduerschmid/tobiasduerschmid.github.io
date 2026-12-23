import { diagramEndpoints } from './diagram-model.mjs';
import { diagramScope } from './diagram-projection.mjs';
import {
  fieldGrid, idOptions, node, numberField, readFields, selectField, setOptions, setTimeRows, subgroup, wrapField,
} from './editor-forms.mjs';
import { choices, disclosure, fieldValues, identifierField } from './diagram-properties-controls.mjs';
import { typeUseCount } from './type-rules.mjs';
import { eventTypeOrder, siteOf, siteTable, usesSites, watchExpectations } from './analysis.mjs';
import { messageCrossing } from './diagram-network.mjs';
import { connectorTypeField } from './diagram-properties-connectors.mjs';
import { ruleList } from './diagram-properties-rules.mjs';
import { responsibilitySummary } from './diagram-properties-responsibilities.mjs';
import { watchedComponentsGroup, watchGroup } from './diagram-properties-watch.mjs';
import { watchdogMethod } from './watch-edits.mjs';
import { watchSentence } from './watch-summary.mjs';
import { isAvailabilityView } from './monitoring-filter.mjs';
import { schedulingLabels, schedulingOf, storedScheduling } from './scheduling-labels.mjs';

function sharingSentence(model, type) {
  const users = typeUseCount(model, type.id);
  return users === 1 ? `Only this component uses type ${type.id}.` : `Shared by ${users} components of type ${type.id}.`;
}

/** The instance's type behavior as sentences, the same rule list as Components shows; an edit applies to every instance of the type. */
function typeBehavior(form, model, type, host) {
  const group = ruleList(form, model, type, host.rules, { actions: false, given: host.exercise?.isGiven(['types', type.id]) });
  group.append(node('p', sharingSentence(model, type), 'studio-help'));
}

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

/** The group Failure and startup of a component occurrence (spec section 1). Empty mean time to failure means never. */
function lifecycleGroup(form, record) {
  const group = subgroup('Failure and startup');
  const fields = {
    mttfMs: numberField('Mean time to failure (ms)', record.mttfMs, { optional: true }),
    startupMs: numberField('Startup time (ms)', record.startupMs ?? 0),
  };
  const help = node('p', 'Leave the mean time to failure empty for a component that never crashes.', 'studio-help');
  help.id = `${fields.mttfMs.control.id}-help`;
  fields.mttfMs.control.setAttribute('aria-describedby', help.id);
  group.append(fieldGrid(fields), help);
  const crashes = setTimeRows(group, record.crashes ?? [], {
    help: 'A crash at a set time is the same in every run; its host stays up.', label: 'crash at a set time',
    start: 'Crashes at (ms)', length: 'Restarted after (ms)',
  });
  form.append(group);
  return () => ({ ...readFields(fields), crashes: crashes.read() });
}

/**
 * The sentence under a top-level watchdog's Watch fields. The expectations come from the elaborated design, which a
 * design that does not validate yet cannot give; the fields then stand without it.
 */
function watchConsequence(model, id) {
  try {
    return watchSentence(model, watchExpectations(model), id);
  } catch {
    return null;
  }
}

function instanceProperties(form, record, { model, view, host }) {
  const fields = {
    id: identifierField('Instance ID', record.id),
    // The Architecture view does not show watchdogs, so a component there does not become one (spec section 6).
    type: selectField('Component type', idOptions(model.types.filter(type => !type.watch || view.kind !== 'topology'
      || isAvailabilityView(view) || type.id === record.type)), record.type),
    host: selectField(view.assembly ? 'Host role' : 'Assigned host', scopeHosts(model, view), record.host),
    queue: numberField('Waiting capacity', record.queue, { integer: true, max: 10000 }),
  };
  // The type's rules, with the processing times a student changes most, sit directly under the type they belong to.
  form.append(fieldGrid({ id: fields.id, type: fields.type }));
  const type = model.types.find(item => item.id === record.type);
  // What the type is responsible for, read-only under its name; it is edited in Components.
  responsibilitySummary(form, type, host.rules);
  typeBehavior(form, model, type, host);
  form.append(fieldGrid({ host: fields.host, queue: fields.queue }));
  // Failure and startup, Watch and Watched components concern availability, and the Availability view alone shows them.
  const availability = isAvailabilityView(view);
  const readLifecycle = availability ? lifecycleGroup(form, record) : () => ({});
  const watch = availability && watchdogMethod(model, record) && model.types.find(type => type.id === record.type).watch;
  // The Watch values belong to the type, so they are written only while the occurrence keeps that type.
  const readWatch = watch ? watchGroup(form, watch, view.assembly ? null : watchConsequence(model, record.id)) : null;
  if (host && watch) watchedComponentsGroup(form, record, { model, view, host });
  const advanced = disclosure('Execution settings');
  const streamId = textArea('Random stream identity', record.streamId, 2, 512);
  advanced.append(streamId.wrapper, node('p', 'Leave empty to use the instance’s scoped identifier.', 'studio-help'));
  form.append(advanced);
  return () => {
    const values = readFields(fields);
    const sameType = values.type === record.type;
    return { ...values, ...readLifecycle(), streamId: streamId.read(), ...(readWatch && sameType && { watch: readWatch() }) };
  };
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

function hostProperties(form, record, { model }) {
  const main = {
    id: identifierField('Host ID', record.id),
    slots: numberField('Processing lanes', record.slots, { min: 1, max: 64, integer: true }),
    scheduling: selectField('Scheduling', choices(schedulingLabels), schedulingOf(record)),
    ...(usesSites(model) && { site: selectField('Site', [...siteTable(model).keys()].map(value => ({ value })), siteOf(record)) }),
  };
  const failure = disclosure('Failure and repair');
  const reliability = {
    mttfMs: numberField('Mean time to failure (ms)', record.mttfMs, { optional: true }),
    mttrMs: numberField('Mean time to repair (ms)', record.mttrMs, { optional: true }),
  };
  failure.append(fieldGrid(reliability), node('p', 'Leave both times empty for an always-up host.', 'studio-help'));
  const outages = setTimeRows(failure, record.outages ?? [], {
    help: 'An outage at a set time is the same in every run.', label: 'outage at a set time', start: 'Starts at (ms)', length: 'Lasts (ms)',
  });
  const energy = disclosure('Power');
  const power = {
    idleW: numberField('Idle power (W)', record.idleW, { max: 1e9 }),
    activeW: numberField('Extra power per occupied lane (W)', record.activeW, { max: 1e9 }),
    downW: numberField('Power while down (W)', record.downW, { max: 1e9 }),
  };
  energy.append(fieldGrid(power));
  form.append(fieldGrid(main), failure, energy);
  return () => {
    const values = readFields({ ...main, ...reliability, ...power });
    return { ...values, scheduling: storedScheduling(values.scheduling), outages: outages.read() };
  };
}

/** A line is a connector too: its two ends are the source and destination roles, its mode is its connector type. */
function connectionProperties(form, record, { model, view, item, host }) {
  const inputs = diagramEndpoints(model, view, 'input');
  const outputs = diagramEndpoints(model, view, 'output');
  // An input accepts the output's event type or a more general one.
  const events = eventTypeOrder(model);
  const compatible = source => inputs.filter(input => events.conforms(outputs.find(output => output.value === source)?.event, input.event));
  const fields = {
    id: identifierField('Connector ID', record.id),
    from: selectField('Source role attached to', outputs, record.from, 'Choose an output'),
    to: selectField('Destination role attached to', compatible(record.from), record.to, 'Choose a compatible input'),
    connectorType: connectorTypeField(model, view, item, host.exercise?.offeredChoices),
    delayMs: numberField('Transfer delay (ms)', record.delayMs),
  };
  form.append(fieldGrid(fields));
  const crossing = !view.assembly && messageCrossing(model, record.from, record.to);
  if (crossing) form.append(node('p', `This connection ${crossing.sentence}.`, 'studio-help'));
  const advanced = disclosure('Connection properties');
  const weight = numberField('Connection weight', record.weight, { optional: true, max: 1e12 });
  const { connections } = diagramScope(model, view);
  const currentPosition = connections.findIndex(connection => connection.id === record.id) + 1;
  const order = numberField('Connection position', currentPosition, { min: 1, max: connections.length, integer: true });
  advanced.append(fieldGrid({ weight, order }), node('p', 'Among targets of the same dispatch output, relative connection position determines the default candidate order.', 'studio-help'));
  form.append(advanced);
  weight.wrapper.hidden = weight.control.disabled = record.mode !== 'dispatch';
  fields.from.control.addEventListener('change', () => {
    setOptions(fields.to.control, compatible(fields.from.read()), fields.to.read(), 'Choose a compatible input');
  });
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

/** A replica a recorded tactic adds: where it runs, which is the tactic's own choice. */
function replicaProperties(form, record, { model }) {
  form.append(node('p', `Added by the tactic ${record.application}${record.standby ? ' as a warm spare' : ''}; its host is the tactic’s replica host.`, 'studio-help'));
  return fieldValues(form, { host: selectField('Assigned host', idOptions(model.hosts), record.host) });
}

const structureFields = {
  instance: instanceProperties,
  replica: replicaProperties,
  assembly: (form, record, context) => context.view.kind === 'library' ? definitionProperties(form, record) : occurrenceProperties(form, record, context),
  host: hostProperties,
  'host-role': (form, record) => fieldValues(form, { id: identifierField('Host role ID', record.id) }),
  connection: connectionProperties,
  allocation: allocationProperties,
  input: boundaryProperties,
  output: boundaryProperties,
  binding: (form, record, context) => boundaryProperties(form, record, { ...context, binding: true }),
};

export function structureProperties(form, item, view, model, host) {
  return structureFields[item.kind]?.(form, item.record, { model, view, item, host });
}
