import { createLoadBalancerType, eventTypeOrder } from './analysis.mjs';
import { connectorMemberEndpoints } from './diagram-connectors.mjs';
import { updateWorkloadReferences } from './diagram-references.mjs';
import { renameNetworkHost } from './diagram-network.mjs';
import { arrivalPatternLabels, defaultIntervalMs } from './workload-summary.mjs';
import { schedulingLabels, schedulingOf, storedScheduling } from './scheduling-labels.mjs';

const connectorModes = [
  { value: 'queue', label: 'Queue and fan out' },
  { value: 'call', label: 'Blocking call' },
  { value: 'dispatch', label: 'Dispatch to one available instance' },
];

const schedules = Object.entries(arrivalPatternLabels).map(([value, label]) => ({ value, label }));
const schedulingPolicies = Object.entries(schedulingLabels).map(([value, label]) => ({ value, label }));

const routingPolicies = [
  { value: 'capacity-aware', label: 'Capacity aware' },
  { value: 'round-robin', label: 'Round robin' },
  { value: 'uniform-random', label: 'Uniform random' },
  { value: 'weighted-random', label: 'Weighted random' },
  { value: 'least-outstanding', label: 'Least outstanding' },
  { value: 'least-reported-queue', label: 'Least reported queue' },
];

const telemetryModes = [
  { value: 'blind', label: 'Blind' },
  { value: 'live', label: 'Live' },
  { value: 'sampled', label: 'Sampled' },
];

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(label, listener, type = 'button') {
  const element = node('button', label);
  element.type = type;
  if (listener) element.addEventListener('click', listener);
  return element;
}

let nextFieldId = 0;

function wrapField(label, control, read = () => control.value) {
  const wrapper = node('div', null, 'studio-field');
  const labelNode = node('label', label);
  control.id = `architecture-studio-field-${++nextFieldId}`;
  labelNode.htmlFor = control.id;
  wrapper.append(labelNode, control);
  return { wrapper, control, read };
}

export function textEntry(label, value, placeholder = '', required = false) {
  const control = node('input');
  control.value = value ?? '';
  control.maxLength = 2000;
  control.required = required;
  if (required) control.pattern = '.*\\S.*';
  control.placeholder = placeholder;
  return wrapField(label, control, () => control.value.trim());
}

function textField(label, value, { optional = false } = {}) {
  const control = node('input');
  control.type = 'text';
  control.required = !optional;
  control.maxLength = 40;
  control.value = value ?? '';
  return wrapField(label, control, () => control.value.trim());
}

function numberField(label, value, { min = 0, max, integer = false, optional = false } = {}) {
  const control = node('input');
  control.type = 'number';
  control.min = String(min);
  if (max != null) control.max = String(max);
  control.step = integer ? '1' : 'any';
  control.required = !optional;
  control.value = value ?? '';
  return wrapField(label, control, () => control.value === '' ? null : control.valueAsNumber);
}

function setOptions(control, options, value, placeholder) {
  const items = [new Option(placeholder, '')];
  for (const option of options) {
    items.push(new Option(option.label ?? option.value, option.value));
  }
  control.replaceChildren(...items);
  control.value = options.some(option => option.value === value) ? value : '';
}

function selectField(label, options, value, placeholder = 'Choose an option') {
  const control = node('select');
  control.required = true;
  setOptions(control, options, value, placeholder);
  return wrapField(label, control);
}

/** Lay out fields side by side. Keyed fields mark each control with the property it edits, so a link can focus it. */
function fieldGrid(fields) {
  const grid = node('div', null, 'studio-field-grid');
  if (!Array.isArray(fields)) for (const [key, field] of Object.entries(fields)) field.control.dataset.studioField = key;
  grid.append(...Object.values(fields).map(field => field.wrapper));
  return grid;
}

function readFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.read()]));
}

function subgroup(label) {
  const group = node('fieldset', null, 'studio-subgroup');
  group.append(node('legend', label));
  return group;
}

function actions(...items) {
  const container = node('div', null, 'studio-actions');
  container.append(...items);
  return container;
}

function nextIdentifier(prefix, taken) {
  let index = 1;
  while (taken.includes(`${prefix}${index}`)) index += 1;
  return `${prefix}${index}`;
}

function endpoints(model, direction, inspection) {
  const types = new Map(model.types.map(type => [type.id, type]));
  const members = model.instances.map(instance => ({ id: instance.id, ports: types.get(instance.type)?.[direction] ?? [] }));
  for (const occurrence of inspection?.occurrences ?? []) {
    if (occurrence.scope.length === 1) members.push({ id: occurrence.id, ports: occurrence[direction] });
  }
  return members.flatMap(member => member.ports.map(port => ({
    value: `${member.id}.${port.id}`,
    label: `${member.id}.${port.id} (${port.event})`,
    event: port.event,
  })));
}

function idOptions(records) {
  return records.map(record => ({ value: record.id }));
}

function portRenames(rows) {
  return new Map(rows.filter(row => row.originalId).map(row => [row.originalId, row.id.read()]));
}

function editRows(parent, { label, initial, createDefault, make, onChange = () => {} }) {
  const rows = [];
  const list = node('div');
  const add = button(`Add ${label}`, () => {
    const row = append(createDefault(rows), true);
    onChange();
    row.group.querySelector('input, select, button')?.focus();
  });
  add.dataset.studioStructuralEdit = '';
  let count = 0;

  function append(record, isNew = false) {
    count += 1;
    const group = subgroup(`${label.charAt(0).toUpperCase()}${label.slice(1)} ${count}`);
    const row = { group, key: String(count), ...make(group, record, isNew) };
    const remove = button(`Remove ${label} ${count}`, () => {
      rows.splice(rows.indexOf(row), 1);
      group.remove();
      onChange();
      add.focus();
    });
    remove.dataset.studioStructuralEdit = '';
    group.append(actions(remove));
    list.append(group);
    rows.push(row);
    return row;
  }

  parent.append(list, add);
  for (const record of initial) append(record);
  return { rows, add };
}

// Keeping a row key while editing preserves local bindings through a rename.
function linkedChoice(label, getRows, id, placeholder, { optional = false } = {}) {
  const labels = new Map();
  const choices = () => getRows().map(row => {
    const name = row.id.read();
    labels.set(row.key, name);
    return { value: row.key, label: name || 'Unnamed entry' };
  });
  const initial = getRows().find(row => row.originalId === id)?.key ?? '';
  const field = selectField(label, choices(), initial, placeholder);
  field.control.required = !optional;
  return {
    ...field,
    refresh() {
      const previous = field.read();
      const options = choices();
      if (previous && labels.has(previous) && !options.some(option => option.value === previous)) {
        options.push({ value: previous, label: `Removed: ${labels.get(previous)}` });
      }
      setOptions(field.control, options, previous, placeholder);
    },
    useFirst() { if (getRows().length && !field.read()) field.control.value = getRows()[0].key; },
    read: () => labels.get(field.read()) ?? '',
  };
}

function componentFields(form, type) {
  const id = textField('Component type ID', type.id);
  form.append(id.wrapper);
  const stateGroup = subgroup('Local states');
  const inputGroup = subgroup('Input ports');
  const outputGroup = subgroup('Output ports');
  const routeGroup = subgroup('Routing attachments');
  const stateEditor = editRows(stateGroup, {
    label: 'state', initial: type.states ?? [],
    createDefault: rows => nextIdentifier('State', rows.map(row => row.id.read())),
    make(group, state, isNew) {
      const id = textField('State ID', state);
      id.control.addEventListener('input', refresh);
      group.append(id.wrapper);
      return { id, originalId: isNew ? null : state };
    },
    onChange: refresh,
  });
  const stateRows = () => stateEditor.rows;
  const initialState = linkedChoice('Initial state', stateRows, type.initialState, 'Choose initial state', { optional: true });
  stateGroup.querySelector('legend').after(initialState.wrapper);
  const ports = (parent, direction, records) => editRows(parent, {
    label: `${direction} port`, initial: records,
    createDefault: rows => ({ id: nextIdentifier(direction, rows.map(row => row.id.read())), event: 'Event' }),
    make(group, port, isNew) {
      const fields = { id: textField('Port ID', port.id), event: textField('Event type', port.event) };
      fields.id.control.addEventListener('input', refresh);
      group.append(fieldGrid(fields));
      return { ...fields, originalId: isNew ? null : port.id, read: () => readFields(fields) };
    },
    onChange: refresh,
  });
  const inputs = ports(inputGroup, 'input', type.inputs);
  const outputs = ports(outputGroup, 'output', type.outputs);
  const inputRows = () => inputs.rows;
  const outputRows = () => outputs.rows;

  const routes = editRows(routeGroup, {
    label: 'routing attachment', initial: type.routes ?? [],
    createDefault: () => ({ output: '', policy: 'capacity-aware', telemetry: { kind: 'live' } }),
    make: (group, record) => editRoute(group, record, outputRows),
  });

  function refresh() {
    initialState.refresh();
    initialState.control.required = stateRows().length > 0;
    initialState.control.disabled = stateRows().length === 0;
    initialState.useFirst();
    for (const input of inputRows()) {
      if (!input.behavior) input.behavior = editBehavior(input, type, { stateRows, inputRows, outputRows });
      input.behavior.refresh();
    }
    for (const route of routes.rows) route.refresh();
    routes.add.disabled = outputRows().length === 0;
  }

  refresh();
  form.append(stateGroup, inputGroup, outputGroup, routeGroup);
  return {
    read() {
      const states = stateRows().map(row => row.id.read());
      return {
        ...type,
        id: id.read(),
        inputs: inputRows().map(row => row.read()),
        outputs: outputRows().map(row => row.read()),
        handlers: inputRows().flatMap(row => row.behavior.read()),
        states: states.length ? states : undefined,
        initialState: states.length ? initialState.read() : undefined,
        routes: routes.rows.length ? routes.rows.map(route => route.read()) : undefined,
      };
    },
    portChanges: () => ({ inputs: portRenames(inputs.rows), outputs: portRenames(outputs.rows) }),
  };
}

function editBehavior(input, type, references) {
  const details = node('details', null, 'studio-behavior');
  const caption = () => `Behavior for ${input.id.read() || 'unnamed input'}`;
  const summary = node('summary', caption());
  details.append(summary, node('p', 'An empty guard applies to any value. Outcome probabilities for each guarded handler must add up to 1.', 'studio-help'));
  input.group.insertBefore(details, input.group.lastChild);
  const handlers = editRows(details, {
    label: 'guarded handler', initial: type.handlers.filter(handler => handler.input === input.originalId),
    createDefault: () => ({ outcomes: [{ probability: 1, durationMs: 0, emit: [] }] }),
    make(group, handler) {
      const state = linkedChoice('Guard state', references.stateRows, handler.state, 'Any state', { optional: true });
      const requestClass = textField('Guard request class', handler.requestClass, { optional: true });
      group.append(fieldGrid({ state, requestClass }));
      const outcomes = editRows(group, {
        label: 'outcome', initial: handler.outcomes,
        createDefault: rows => ({ probability: rows.length ? 0.5 : 1, durationMs: 0, emit: [] }),
        make: (part, outcome) => editOutcome(part, outcome, references),
      });
      return {
        refresh() {
          state.refresh();
          for (const outcome of outcomes.rows) outcome.refresh();
        },
        read: () => ({
          input: input.id.read(), state: state.read() || undefined, requestClass: requestClass.read() || undefined,
          outcomes: outcomes.rows.map(row => row.read()),
        }),
      };
    },
  });
  return {
    refresh() {
      summary.textContent = caption();
      for (const handler of handlers.rows) handler.refresh();
    },
    read: () => handlers.rows.map(handler => handler.read()),
  };
}

function editOutcome(group, outcome, { stateRows, inputRows, outputRows }) {
  const probability = numberField('Probability', outcome.probability, { max: 1 });
  const durationMs = numberField('Service time (ms)', outcome.durationMs);
  const nextState = linkedChoice('Next state', stateRows, outcome.nextState, 'Keep current state', { optional: true });
  group.append(fieldGrid({ probability, durationMs, nextState }));
  const emissions = editRows(group, {
    label: 'emission', initial: outcome.emit, createDefault: () => '',
    make(row, port) {
      const output = linkedChoice('Output port to emit', outputRows, port, 'Choose output port');
      row.append(output.wrapper);
      return { refresh: output.refresh, read: output.read };
    },
  });
  const timers = editRows(group, {
    label: 'timed input', initial: outcome.timers ?? [], createDefault: () => ({ input: '', delayMs: 0 }),
    make(row, timer) {
      const input = linkedChoice('Timed input port', inputRows, timer.input, 'Choose input port');
      const delayMs = numberField('Timer delay (ms)', timer.delayMs);
      row.append(fieldGrid({ input, delayMs }));
      return { refresh: input.refresh, read: () => ({ input: input.read(), delayMs: delayMs.read() }) };
    },
  });
  emissions.add.disabled = outputRows().length === 0;
  return {
    refresh() {
      nextState.refresh();
      for (const row of [...emissions.rows, ...timers.rows]) row.refresh();
      emissions.add.disabled = outputRows().length === 0;
    },
    read: () => ({
      probability: probability.read(), durationMs: durationMs.read(), emit: emissions.rows.map(row => row.read()),
      nextState: nextState.read() || undefined, timers: timers.rows.length ? timers.rows.map(row => row.read()) : undefined,
    }),
  };
}

function editRoute(group, route, outputRows) {
  const inline = route.policy && typeof route.policy === 'object';
  const policies = inline ? [...routingPolicies, { value: 'inline', label: 'Imported inline definition' }] : routingPolicies;
  const output = linkedChoice('Routed output', outputRows, route.output, 'Choose output port');
  const policy = selectField('Routing policy', policies, inline ? 'inline' : route.policy);
  const kind = selectField('Routing telemetry', telemetryModes, route.telemetry?.kind, 'Default (blind)');
  kind.control.required = false;
  const settings = {
    periodMs: numberField('Telemetry period (ms)', route.telemetry?.periodMs, { optional: true }),
    delayMs: numberField('Telemetry delay (ms)', route.telemetry?.delayMs, { optional: true }),
    maxAgeMs: numberField('Telemetry maximum age (ms)', route.telemetry?.maxAgeMs, { optional: true }),
    terminalDelayMs: numberField('Terminal report delay (ms)', route.telemetry?.terminalDelayMs, { optional: true }),
  };
  const refreshTelemetry = () => { settings.periodMs.control.required = kind.read() === 'sampled'; };
  kind.control.addEventListener('change', refreshTelemetry);
  refreshTelemetry();
  group.append(fieldGrid({ output, policy, kind, ...settings }));
  return {
    refresh: output.refresh,
    read() {
      const telemetry = Object.fromEntries(Object.entries(readFields(settings)).filter(([, value]) => value !== null));
      return { ...route, output: output.read(), policy: policy.read() === 'inline' ? route.policy : policy.read(), telemetry: kind.read() ? { kind: kind.read(), ...telemetry } : undefined };
    },
  };
}

function hostFields(form, record) {
  const fields = {
    id: textField('Host ID', record.id),
    slots: numberField('Processing lanes', record.slots, { min: 1, integer: true }),
    scheduling: selectField('Scheduling', schedulingPolicies, schedulingOf(record)),
    mttfMs: numberField('Mean time to failure (ms)', record.mttfMs, { optional: true }),
    mttrMs: numberField('Mean time to repair (ms)', record.mttrMs, { optional: true }),
    idleW: numberField('Idle power (W)', record.idleW),
    activeW: numberField('Extra power per occupied lane (W)', record.activeW),
    downW: numberField('Power while down (W)', record.downW),
  };
  form.append(fieldGrid(fields), node('p', 'Leave both failure and repair times empty to model a host that stays up.', 'studio-help'));
  return {
    read() {
      const values = readFields(fields);
      // The record's other properties, such as its site, are not on this form and are kept.
      return { ...record, ...values, scheduling: storedScheduling(values.scheduling) };
    },
  };
}

function instanceFields(form, record, model) {
  const fields = {
    id: textField('Instance ID', record.id),
    type: selectField('Component type', idOptions(model.types), record.type),
    host: selectField('Assigned host', idOptions(model.hosts), record.host),
    queue: numberField('Waiting capacity', record.queue, { integer: true }),
  };
  form.append(fieldGrid(fields), node('p', 'Waiting capacity excludes the request already running.', 'studio-help'));
  return { read: () => ({ ...record, ...readFields(fields) }) };
}

function connectionFields(form, record, model, inspection) {
  const outputs = endpoints(model, 'outputs', inspection);
  const inputs = endpoints(model, 'inputs', inspection);
  // An input accepts the output's event type or a more general one.
  const events = eventTypeOrder(model);
  const compatible = source => inputs.filter(input => events.conforms(outputs.find(output => output.value === source)?.event, input.event));
  const fields = {
    id: textField('Connection ID', record.id),
    from: selectField('From output', outputs, record.from, 'Choose output'),
    to: selectField('To input', compatible(record.from), record.to, 'Choose compatible input'),
    mode: selectField('Connector type', connectorModes, record.mode),
    delayMs: numberField('Transfer delay (ms)', record.delayMs),
  };
  fields.from.control.addEventListener('change', () => {
    setOptions(fields.to.control, compatible(fields.from.read()), fields.to.read(), 'Choose compatible input');
  });
  form.append(fieldGrid(fields), node('p', 'A blocking call keeps the caller waiting for its destination. Queued sends release the caller after admission. Dispatch sends to one available destination.', 'studio-help'));
  return { read: () => ({ ...record, ...readFields(fields) }) };
}

function workloadFields(form, record, model, inspection) {
  const outputs = endpoints(model, 'outputs', inspection);
  const fields = {
    id: textField('Workload ID', record.id),
    target: selectField('Arrives at', endpoints(model, 'inputs', inspection), record.target, 'Choose input'),
    completion: selectField('Completes at', outputs, record.completion, 'Choose output'),
    schedule: selectField('Arrival pattern', schedules, record.schedule),
    requestClass: textField('Request class', record.requestClass, { optional: true }),
    priority: numberField('Priority', record.priority, { optional: true, integer: true, max: 9 }),
    startMs: numberField('Start time (ms)', record.startMs),
    intervalMs: numberField('Interval (ms)', record.intervalMs),
    untilMs: numberField('Stop before (ms)', record.untilMs, { optional: true }),
    deadlineMs: numberField('Completion deadline (ms)', record.deadlineMs),
  };
  const refresh = () => {
    const once = fields.schedule.read() === 'once';
    fields.intervalMs.wrapper.hidden = once;
    fields.intervalMs.control.disabled = once;
  };
  fields.schedule.control.addEventListener('change', () => {
    // A repeating pattern needs a rate: with none set, it starts at one request per second.
    if (fields.schedule.read() !== 'once' && !(fields.intervalMs.read() > 0)) fields.intervalMs.control.value = defaultIntervalMs;
    refresh();
  });
  refresh();
  form.append(fieldGrid(fields), node('p', 'For stochastic arrivals, the interval is the mean time between arrivals. Leave the stop time empty to generate arrivals through the run horizon. Leave the priority empty for 0, the lowest; it counts only on a host that schedules by fixed priority.', 'studio-help'));
  const assertionGroup = subgroup('Output assertions');
  assertionGroup.append(node('p', 'Check how often this request emits an output. Use a count of zero to check that it stays absent. Leave the deadline empty to check through the run horizon.', 'studio-help'));
  const assertions = editRows(assertionGroup, {
    label: 'output assertion', initial: record.assertions ?? [],
    createDefault: () => ({ output: '', count: 1 }),
    make(group, assertion) {
      const fields = {
        output: selectField('Assertion output', outputs, assertion.output, 'Choose output'),
        count: numberField('Expected occurrences', assertion.count, { integer: true }),
        withinMs: numberField('Assertion deadline (ms)', assertion.withinMs, { optional: true }),
      };
      group.append(fieldGrid(fields));
      return {
        read() {
          const values = readFields(fields);
          return { ...values, withinMs: values.withinMs ?? undefined };
        },
      };
    },
  });
  assertions.add.disabled = outputs.length === 0;
  form.append(assertionGroup);
  return {
    read() {
      const values = readFields(fields);
      if (values.schedule === 'once') values.intervalMs = null;
      return {
        ...record, ...values, requestClass: values.requestClass || undefined, priority: values.priority ?? undefined,
        assertions: assertions.rows.length ? assertions.rows.map(row => row.read()) : undefined,
      };
    },
  };
}

const collections = [
  { key: 'types', title: 'Component types', item: 'component type', prefix: 'Component', fields: componentFields,
    initial: id => ({ id, inputs: [], outputs: [], handlers: [] }) },
  { key: 'connections', title: 'Connector editing', item: 'connection', prefix: 'Connection', fields: connectionFields,
    initial: id => ({ id, from: '', to: '', mode: 'queue', delayMs: 0 }) },
  { key: 'hosts', title: 'Hosts', item: 'host', prefix: 'Host', fields: hostFields,
    initial: id => ({ id, slots: 1, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }) },
  { key: 'instances', title: 'Instances', item: 'instance', prefix: 'Instance', fields: instanceFields,
    initial: (id, model) => ({ id, type: model.types[0]?.id ?? '', host: model.hosts[0]?.id ?? '', queue: 8 }) },
  { key: 'workloads', title: 'Workloads', item: 'workload', prefix: 'Workload', fields: workloadFields,
    initial: id => ({ id, target: '', schedule: 'once', startMs: 0, intervalMs: null, untilMs: null, completion: '', deadlineMs: 1000 }) },
];

function renameEndpoint(address, instanceNames, portNames) {
  const [instance, port] = address.split('.');
  if (!instanceNames.has(instance)) return address;
  return `${instanceNames.get(instance)}.${portNames?.get(port) ?? port}`;
}

function updateConnections(connections, instanceNames, portChanges) {
  for (const connection of connections) {
    connection.from = renameEndpoint(connection.from, instanceNames, portChanges?.outputs);
    connection.to = renameEndpoint(connection.to, instanceNames, portChanges?.inputs);
  }
}

function updateNamedAttachments(model, scope, instanceNames, portChanges) {
  for (const { arm, side } of connectorMemberEndpoints(model, scope)) {
    arm.endpoint = renameEndpoint(arm.endpoint, instanceNames, portChanges?.[side]);
  }
}

function updateAddresses(model, instanceNames, portChanges) {
  updateConnections(model.connections, instanceNames, portChanges);
  updateNamedAttachments(model, model, instanceNames, portChanges);
  for (const workload of model.workloads) {
    workload.target = renameEndpoint(workload.target, instanceNames, portChanges?.inputs);
    workload.completion = renameEndpoint(workload.completion, instanceNames, portChanges?.outputs);
    for (const assertion of workload.assertions ?? []) {
      assertion.output = renameEndpoint(assertion.output, instanceNames, portChanges?.outputs);
    }
    for (const milestone of workload.observations ?? []) {
      milestone.output = renameEndpoint(milestone.output, instanceNames, portChanges?.outputs);
    }
  }
  for (const type of model.types) {
    for (const route of type.routes ?? []) {
      if (!route.weights) continue;
      route.weights = Object.fromEntries(Object.entries(route.weights).map(([address, weight]) => [
        renameEndpoint(address, instanceNames, portChanges?.inputs), weight,
      ]));
    }
  }
}

function updateTypeReferences(model, original, replacement, portChanges) {
  const renameTypes = instances => {
    const affected = new Map();
    for (const instance of instances) {
      if (instance.type !== original.id) continue;
      instance.type = replacement.id;
      affected.set(instance.id, instance.id);
    }
    return affected;
  };
  updateAddresses(model, renameTypes(model.instances), portChanges);
  for (const assembly of model.assemblyLibrary ?? []) {
    const affected = renameTypes(assembly.instances);
    updateConnections(assembly.connections, affected, portChanges);
    updateNamedAttachments(model, assembly, affected, portChanges);
    for (const port of assembly.inputs) port.to = renameEndpoint(port.to, affected, portChanges?.inputs);
    for (const port of assembly.outputs) port.from = renameEndpoint(port.from, affected, portChanges?.outputs);
  }
}

function updateStyleInstanceReferences(claims, oldId, newId) {
  const renamed = ids => ids.map(id => id === oldId ? newId : id);
  for (const claim of claims ?? []) {
    claim.roles = Object.fromEntries(Object.entries(claim.roles).map(([role, ids]) => [role, renamed(ids)]));
    if (Array.isArray(claim.scope)) claim.scope = renamed(claim.scope);
    else if (claim.scope) claim.scope.instances = renamed(claim.scope.instances);
  }
}

function replaceRecord(model, key, original, replacement, portChanges) {
  const next = structuredClone(model);
  if (!original) {
    next[key].push(replacement);
    return next;
  }
  const index = model[key].indexOf(original);
  next[key][index] = replacement;
  if (key === 'types') {
    updateTypeReferences(next, original, replacement, portChanges);
  } else if (key === 'workloads') {
    updateWorkloadReferences(next, original.id, replacement.id);
  } else if (key === 'hosts') {
    renameNetworkHost(next, original.id, replacement.id);
    for (const instance of next.instances.filter(instance => instance.host === original.id)) instance.host = replacement.id;
    for (const occurrence of next.assemblies ?? []) {
      occurrence.hosts = Object.fromEntries(Object.entries(occurrence.hosts).map(([role, host]) => [
        role, host === original.id ? replacement.id : host,
      ]));
    }
  } else if (key === 'instances') {
    updateAddresses(next, new Map([[original.id, replacement.id]]));
    updateStyleInstanceReferences(next.styleClaims, original.id, replacement.id);
  }
  return next;
}

function renderCollection(root, model, context, config) {
  const { key, title, item, prefix, initial, fields } = config;
  const container = root.querySelector(`[data-studio-editor="${key}"]`);
  const records = model[key];
  const initialSelection = context.selections.get(key);
  const selected = initialSelection === '' || records.some(record => record.id === initialSelection)
    ? initialSelection : records[0]?.id ?? '';
  const card = node('div', null, 'studio-form-card');
  const picker = selectField(`${item[0].toUpperCase()}${item.slice(1)} to edit`, idOptions(records), selected, `New ${item}`);
  picker.control.required = false;
  picker.control.dataset.studioFocus = `${key}-picker`;
  const host = node('div');
  const newButton = button(`New ${item}`, () => selectRecord('', true));
  const heading = node('h3', title);
  heading.id = `architecture-studio-${key}-edit-title`;
  card.append(heading, actions(picker.wrapper, newButton), host);
  container.replaceChildren(card);

  function selectRecord(id, focusFirst) {
    picker.control.value = id;
    context.selections.set(key, id);
    const original = records.find(record => record.id === id);
    const record = original ?? initial(nextIdentifier(prefix, records.map(record => record.id)), model);
    const form = node('form', null, 'studio-form');
    form.setAttribute('aria-labelledby', heading.id);
    const editor = fields(form, record, model, context.inspection);
    const submit = button(`Save ${item}`, null, 'submit');
    submit.dataset.studioFocus = `${key}-save`;
    const buttons = actions(submit, button('Discard field changes', () => selectRecord(id, true)));

    if (original) {
      const remove = button(`Remove ${item}`, async () => {
        if (!await context.confirm({ title: `Remove ${item}?`, message: `Remove ${original.id} from this design?`, confirmLabel: 'Remove', trigger: remove })) return;
        const next = structuredClone(model);
        next[key] = next[key].filter(record => record.id !== original.id);
        context.commit(next, { selection: [key, undefined], focus: `${key}-picker` });
      });
      buttons.append(remove);
    }

    form.append(buttons);
    form.addEventListener('invalid', event => {
      for (let details = event.target.closest('details'); details; details = details.parentElement.closest('details')) {
        details.open = true;
      }
    }, true);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const replacement = editor.read();
      const next = replaceRecord(model, key, original, replacement, editor.portChanges?.());
      context.commit(next, { selection: [key, replacement.id], focus: `${key}-save` });
    });
    host.replaceChildren(form);
    if (focusFirst) form.querySelector('input, select')?.focus();
  }

  picker.control.addEventListener('change', () => selectRecord(picker.read(), false));
  selectRecord(selected, false);
}

function renderExperiment(root, model, context) {
  const target = root.querySelector('[data-studio-editor="experiment"]');
  const card = node('div', null, 'studio-form-card');
  const heading = node('h3', 'Experiment settings');
  heading.id = 'architecture-studio-experiment-title';
  const form = node('form', null, 'studio-form');
  form.setAttribute('aria-labelledby', heading.id);
  const fields = {
    horizonMs: numberField('Horizon (ms)', model.experiment.horizonMs),
    replications: numberField('Replications', model.experiment.replications, { min: 1, integer: true }),
    seed: numberField('Seed', model.experiment.seed, { max: 0xffffffff, integer: true }),
    observationStartMs: numberField('Observation start (ms)', model.experiment.observationStartMs, { optional: true }),
    observationEndMs: numberField('Observation end (ms)', model.experiment.observationEndMs, { optional: true }),
  };
  const submit = button('Save experiment', null, 'submit');
  submit.dataset.studioFocus = 'experiment-save';
  form.append(fieldGrid(fields), node('p', 'Leave the observation times empty to measure throughout the run. Use the same design and settings to reproduce an experiment.', 'studio-help'), submit);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const experiment = Object.fromEntries(Object.entries(readFields(fields)).filter(([, value]) => value !== null));
    context.commit({ ...model, experiment }, { focus: 'experiment-save' });
  });
  card.append(heading, form);
  target.replaceChildren(card);
}

function renderComponentLibrary(root, model, context) {
  const container = root.querySelector('[data-studio-editor="types"]');
  const library = node('details', null, 'studio-form-card studio-behavior');
  const form = node('form', null, 'studio-form');
  form.setAttribute('aria-label', 'Load balancer component');
  const id = textField('Load balancer type ID', nextIdentifier('LoadBalancer', model.types.map(type => type.id)));
  const event = textField('Port event type', 'Work');
  for (const field of [id, event]) field.control.pattern = '[A-Za-z][A-Za-z0-9_\\-]{0,39}';
  const policy = selectField('Load balancer policy', routingPolicies, 'round-robin');
  form.append(fieldGrid({ id, event, policy }), button('Add load balancer type', null, 'submit'));
  form.addEventListener('submit', submission => {
    submission.preventDefault();
    const type = createLoadBalancerType(readFields({ id, event, policy }));
    context.commit({ ...model, types: [...model.types, type] }, { selection: ['types', type.id], focus: 'types-picker' });
  });
  library.append(node('summary', 'Types of this design'), form);
  container.append(library);
}

export function renderStudioForms(root, model, context) {
  for (const collection of collections) renderCollection(root, model, context, collection);
  renderComponentLibrary(root, model, context);
  renderExperiment(root, model, context);
}

/**
 * Outages or crashes at a set time (a host's, a link's, a component's) as editable rows; `read` returns them, or undefined when
 * there are none.
 */
export function setTimeRows(parent, initial, { help, label, start, length }) {
  parent.append(node('p', help, 'studio-help'));
  const { rows } = editRows(parent, {
    label, initial,
    createDefault: () => ({ atMs: null, forMs: null }),
    make(group, outage) {
      const fields = { atMs: numberField(start, outage.atMs), forMs: numberField(length, outage.forMs) };
      group.append(fieldGrid(fields));
      return { read: () => readFields(fields) };
    },
  });
  return { read: () => (rows.length ? rows.map(row => row.read()) : undefined) };
}

export { actions, button, editRows, fieldGrid, idOptions, node, numberField, readFields, selectField, setOptions, subgroup, textField, wrapField };
