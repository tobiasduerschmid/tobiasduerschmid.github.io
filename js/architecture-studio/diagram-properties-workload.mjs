import { unusedId } from './diagram-edit-utils.mjs';
import { addFieldHint } from './editor-hints.mjs';
import { diagramEndpoints } from './diagram-model.mjs';
import { editRows, fieldGrid, node, numberField, readFields, selectField, wrapField } from './editor-forms.mjs';
import { choices, disclosure, fieldValues, identifierField, identifierPattern } from './diagram-properties-controls.mjs';

const schedules = choices({ once: 'Once', periodic: 'Periodic', poisson: 'Poisson' });
const requestScopes = choices({ all: 'All request classes', listed: 'Listed request classes', none: 'No request classes' });

function assertionProperties(form, record, outputs) {
  const read = fieldValues(form, {
    output: selectField('Assertion output', outputs, record.output),
    count: numberField('Expected occurrences', record.count, { max: 10000, integer: true }),
    withinMs: numberField('Assertion deadline (ms)', record.withinMs, { optional: true }),
  });
  return () => {
    const patch = read();
    return { ...patch, withinMs: patch.withinMs ?? undefined };
  };
}

function milestoneProperties(form, record, outputs) {
  const classScope = record.requestClasses === undefined ? 'all' : record.requestClasses.length ? 'listed' : 'none';
  const classesInput = node('input');
  classesInput.type = 'text';
  classesInput.required = true;
  classesInput.pattern = `\\s*${identifierPattern}(\\s*,\\s*${identifierPattern})*\\s*`;
  classesInput.value = record.requestClasses?.join(', ') ?? '';
  const classes = wrapField('Request classes', classesInput, () => classesInput.value.split(',').map(value => value.trim()));
  const scope = selectField('Request scope', requestScopes, classScope);
  function updateClasses() {
    classes.wrapper.hidden = classes.control.disabled = scope.read() !== 'listed';
  }
  updateClasses();
  scope.control.addEventListener('change', updateClasses);
  const fields = {
    id: identifierField('Milestone ID', record.id),
    output: selectField('Observed output', outputs, record.output),
    deadlineMs: numberField('Milestone deadline (ms)', record.deadlineMs, { optional: true }),
    scope,
    requestClasses: classes,
  };
  for (const [key, field] of Object.entries(fields)) field.control.dataset.studioMilestoneField = key;
  form.dataset.studioMilestone = '';
  const read = fieldValues(form, fields);
  return () => {
    const { id, output, deadlineMs } = read();
    return { id, output, deadlineMs: deadlineMs ?? undefined,
      requestClasses: { all: undefined, none: [], listed: classes.read() }[scope.read()] };
  };
}

function outputMilestones(form, record, outputs) {
  const section = disclosure('Output milestones');
  section.append(node('p', 'Measure when each applicable request first produces an output. A blank deadline uses the completion deadline. Separate listed request classes with commas.', 'studio-help'));
  function updateLimit() { milestones.add.disabled = milestones.rows.length >= 16 || !outputs.length; }
  const milestones = editRows(section, {
    label: 'milestone', initial: record.observations ?? [], onChange: updateLimit,
    createDefault: rows => ({ id: unusedId('milestone', rows.map(row => row.read().id)), output: record.completion }),
    make: (group, milestone) => ({ read: milestoneProperties(group, milestone, outputs) }),
  });
  updateLimit();
  form.append(section);
  return () => milestones.rows.length ? milestones.rows.map(row => row.read()) : undefined;
}

function arrivalProperties(form, record, endpoints) {
  const { inputs, outputs } = endpoints;
  const fields = {
    id: identifierField('Workload ID', record.id),
    target: selectField('Inject at input', inputs, record.target),
    completion: selectField('Observe output', outputs, record.completion),
    schedule: selectField('Arrival schedule', schedules, record.schedule),
    deadlineMs: numberField('Completion deadline (ms)', record.deadlineMs),
  };
  addFieldHint(fields.deadlineMs, 'deadline');
  const timing = disclosure('Arrival timing and request class');
  const timingFields = {
    startMs: numberField('Start time (ms)', record.startMs),
    intervalMs: numberField('Interval (ms)', record.intervalMs),
    untilMs: numberField('Stop before (ms)', record.untilMs, { optional: true }),
    requestClass: identifierField('Request class', record.requestClass, true),
  };
  timing.append(fieldGrid(timingFields), node('p', 'Poisson arrivals use the interval as the mean time between arrivals. Leave the stop time empty to use the run horizon.', 'studio-help'));
  function refresh() {
    const once = fields.schedule.read() === 'once';
    const { intervalMs } = timingFields;
    intervalMs.wrapper.hidden = intervalMs.control.disabled = once;
    if (!once && !intervalMs.control.value) timing.open = true;
  }
  fields.schedule.control.addEventListener('change', refresh);
  refresh();

  const assertions = disclosure('Output assertions');
  assertions.append(node('p', 'A count of zero checks that the output stays absent. Leave the assertion deadline empty to check through the run horizon.', 'studio-help'));
  const { rows } = editRows(assertions, {
    label: 'output assertion', initial: record.assertions ?? [],
    createDefault: () => ({ output: record.completion, count: 1 }),
    make: (group, assertion) => ({ read: assertionProperties(group, assertion, outputs) }),
  });
  form.append(fieldGrid(fields), timing);
  const readMilestones = outputMilestones(form, record, outputs);
  form.append(assertions);
  return () => {
    const { requestClass, intervalMs, ...times } = readFields(timingFields);
    return {
      ...readFields(fields), ...times, intervalMs: fields.schedule.read() === 'once' ? null : intervalMs,
      requestClass: requestClass || undefined, assertions: rows.length ? rows.map(row => row.read()) : undefined,
      observations: readMilestones(),
    };
  };
}

export function experimentProperties(form, record) {
  const main = {
    horizonMs: numberField('Horizon (ms)', record.horizonMs),
    replications: numberField('Replications', record.replications, { min: 1, max: 200, integer: true }),
    seed: numberField('Seed', record.seed, { max: 0xffffffff, integer: true }),
  };
  const notes = disclosure('Observation window');
  const observations = {
    observationStartMs: numberField('Observation start (ms)', record.observationStartMs, { optional: true }),
    observationEndMs: numberField('Observation end (ms)', record.observationEndMs, { optional: true }),
  };
  notes.append(fieldGrid(observations), node('p', 'Leave both times empty to measure throughout the run.', 'studio-help'));
  form.append(fieldGrid(main), notes);
  return () => {
    const { observationStartMs, observationEndMs } = readFields(observations);
    return { ...readFields(main), observationStartMs: observationStartMs ?? undefined, observationEndMs: observationEndMs ?? undefined };
  };
}

const workloadFields = {
  workload: arrivalProperties,
  'workload-assertion': (form, record, { outputs }) => assertionProperties(form, record, outputs),
  'workload-target': (form, record, { inputs }) => fieldValues(form, { target: selectField('Inject at input', inputs, record.target) }),
  'workload-completion': (form, record, { outputs }) => fieldValues(form, { completion: selectField('Observe output', outputs, record.completion) }),
};

export function workloadProperties(form, item, model) {
  const fields = workloadFields[item.kind];
  if (!fields) return undefined;
  const scope = { kind: 'topology' };
  return fields(form, item.record, {
    inputs: diagramEndpoints(model, scope, 'input'), outputs: diagramEndpoints(model, scope, 'output'),
  });
}
