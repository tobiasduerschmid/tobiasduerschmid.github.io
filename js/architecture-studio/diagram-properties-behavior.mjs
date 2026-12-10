import { fieldGrid, idOptions, node, numberField, readFields, selectField, wrapField } from './editor-forms.mjs';
import { defaultSizeClass, sizeClasses, sizeClassFor } from './network-profiles.mjs';
import {
  disclosure, editableSequence, fieldValues, identifierField, optionalSelect,
} from './diagram-properties-controls.mjs';
import { routingProperties } from './diagram-properties-routing.mjs';
import { watchGroup } from './diagram-properties-watch.mjs';
import { eventTypeOrder, monitoringEventTypes, watchExpectations } from './analysis.mjs';
import { eventTypePayload, payloadText } from './event-type-edits.mjs';
import { watchSentence } from './watch-summary.mjs';

const stateOptions = type => (type.states ?? []).map(value => ({ value }));

export function componentTypeProperties(form, record) {
  const fields = { id: identifierField('Component type ID', record.id) };
  if (record.states?.length) {
    fields.initialState = selectField('Initial state', stateOptions(record), record.initialState);
  }
  return fieldValues(form, fields);
}

/** Payload size of the port's event type: a size class fills Bytes, and Bytes that match no class read Custom. */
function payloadFields(bytes) {
  const options = [...sizeClasses.map(size => ({ value: size.id, label: `${size.label} (${size.bytes.toLocaleString('en')} B)` })),
    { value: 'custom', label: 'Custom' }];
  const sizeClass = selectField('Payload size', options, sizeClassFor(bytes));
  const exact = numberField('Bytes', bytes, { integer: true, max: 1e9 });
  sizeClass.control.addEventListener('change', () => {
    const chosen = sizeClasses.find(size => size.id === sizeClass.control.value);
    if (chosen) exact.control.value = String(chosen.bytes);
  });
  exact.control.addEventListener('input', () => { sizeClass.control.value = sizeClassFor(exact.read()); });
  return { sizeClass, exact };
}

/**
 * The event types a port can choose from, offered under its Event type field; a name typed there that is not offered
 * makes a new type, as before. Monitoring types are left to the ports watchdogs manage.
 */
function knownTypeList(field, model) {
  const list = node('datalist');
  list.id = `${field.control.id}-types`;
  list.append(...eventTypeOrder(model).types.filter(type => !monitoringEventTypes.has(type)).map(type => new Option(type)));
  field.control.setAttribute('list', list.id);
  field.wrapper.append(list);
}

function portProperties(form, record, type, model) {
  const fields = { id: identifierField('Port ID', record.id), event: identifierField('Event type', record.event) };
  knownTypeList(fields.event, model);
  const payload = eventTypePayload(model, record.event);
  const { sizeClass, exact } = payloadFields(payload.own ?? payload.inherited ?? defaultSizeClass.bytes);
  // A size this type inherits says where it comes from; the field edits the type's own size, as before.
  const inherited = payload.inherited !== undefined || payload.conflict
    ? [node('p', `${record.event} ${payloadText(payload)}.`, 'studio-help')] : [];
  form.append(fieldGrid({ ...fields, sizeClass, exact }), ...inherited,
    node('p', 'The payload size belongs to the event type, so every port that carries it sends this many bytes between devices.', 'studio-help'));
  return () => ({ ...readFields(fields), payloadBytes: exact.read() });
}

function stateProperties(form, record) {
  const id = identifierField('State ID', record.id);
  const checked = node('input');
  checked.type = 'checkbox';
  checked.checked = record.initial;
  checked.disabled = record.initial;
  const initial = wrapField('Initial state', checked, () => checked.checked);
  return fieldValues(form, { id, initial });
}

function emissionProperties(form, record, type) {
  return fieldValues(form, { output: selectField('Output port to emit', idOptions(type.outputs), record.output) });
}

function timerProperties(form, record, type) {
  return fieldValues(form, {
    input: selectField('Timed input port', idOptions(type.inputs), record.input),
    delayMs: numberField('Timer delay (ms)', record.delayMs),
  });
}

function outcomeProperties(form, record, type) {
  const readOutcome = fieldValues(form, {
    probability: numberField('Probability', record.probability, { max: 1 }),
    durationMs: numberField('Service time (ms)', record.durationMs),
    nextState: optionalSelect('Next state', stateOptions(type), record.nextState, 'Keep current state'),
  });
  const emitted = disclosure('Emitted outputs');
  const results = editableSequence(emitted, {
    label: 'emission', initial: record.emit,
    initialValue: () => ({ output: type.outputs[0]?.id }),
    render: (group, value) => ({ read: emissionProperties(group, typeof value === 'string' ? { output: value } : value, type) }),
  });
  results.add.disabled = type.outputs.length === 0;
  const scheduled = disclosure('Scheduled inputs');
  const timers = editableSequence(scheduled, {
    label: 'timer', initial: record.timers ?? [],
    initialValue: () => ({ input: type.inputs[0]?.id, delayMs: 0 }),
    render: (group, value) => ({ read: timerProperties(group, value, type) }),
  });
  timers.add.disabled = type.inputs.length === 0;
  form.append(emitted, scheduled);
  return () => {
    const pending = timers.read();
    return { ...readOutcome(), emit: results.read().map(row => row.output), timers: pending.length ? pending : undefined };
  };
}

function handlerProperties(form, record, type) {
  const requestClass = identifierField('Guard request class', record.requestClass, true);
  const readGuard = fieldValues(form, {
    input: selectField('Trigger input', idOptions(type.inputs), record.input),
    state: optionalSelect('Guard state', stateOptions(type), record.state, 'Any state'),
    requestClass: { ...requestClass, read: () => requestClass.read() || undefined },
  });
  const details = disclosure('Edit outcomes together');
  details.append(node('p', 'Outcome probabilities must add to 1. The simulator chooses one outcome per handler invocation.', 'studio-help'));
  const outcomes = editableSequence(details, {
    label: 'outcome', initial: record.outcomes,
    initialValue: () => ({ probability: 0, durationMs: 0, emit: [] }),
    render: (group, value) => ({ read: outcomeProperties(group, value, type) }),
  });
  form.append(details);
  return () => ({ ...readGuard(), outcomes: outcomes.read() });
}

function oneOutcomeProperties(form, record, type) {
  const read = outcomeProperties(form, record, type);
  const handler = type.handlers.find(entry => entry.outcomes.includes(record));
  if (handler.outcomes.length > 1) {
    form.append(node('p', 'Changing this probability redistributes the remaining probability among the other outcomes. Select the handler to assign all probabilities together.', 'studio-help'));
  }
  return read;
}

/**
 * The Watch element of a watchdog type: its fields, and for each top-level watchdog of the type the sentence that
 * states their consequence. The values are the type's, shared by every watchdog of it.
 */
function watchProperties(form, record, type, model) {
  let sentences = [];
  try {
    const expectations = watchExpectations(model);
    sentences = model.instances.filter(item => item.type === type.id).map(item => watchSentence(model, expectations, item.id));
  } catch {
    // A design that does not elaborate yet has no expectations; the fields stand without the sentences.
  }
  return watchGroup(form, record, sentences.join(' ') || null);
}

function heartbeatProperties(form, record) {
  form.append(node('p', `While the component serves, this routine sends a heartbeat on ${record.output} when it begins serving and then every interval of the watchdog that output is attached to. An output attached to no watchdog sends nothing.`, 'studio-help'));
  return undefined;
}

const behaviorFields = {
  type: componentTypeProperties,
  input: portProperties,
  output: portProperties,
  state: stateProperties,
  handler: handlerProperties,
  outcome: oneOutcomeProperties,
  alternative: oneOutcomeProperties,
  route: routingProperties,
  watch: watchProperties,
  heartbeat: heartbeatProperties,
  emission: emissionProperties,
  timer: timerProperties,
  trigger: (form, record, type) => fieldValues(form, { input: selectField('Trigger input', idOptions(type.inputs), record.input) }),
  'state-change': (form, record, type) => fieldValues(form, { nextState: selectField('Next state', stateOptions(type), record.nextState) }),
};

export function behaviorProperties(form, item, type, model) {
  return behaviorFields[item.kind]?.(form, item.record, type, model);
}
