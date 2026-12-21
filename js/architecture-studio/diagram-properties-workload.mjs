import { unusedId } from './diagram-edit-utils.mjs';
import { addFieldHint } from './editor-hints.mjs';
import { diagramEndpoints } from './diagram-model.mjs';
import {
  actions, button, editRows, fieldGrid, node, numberField, readFields, selectField, subgroup, wrapField,
} from './editor-forms.mjs';
import { arrivalPatternLabels, defaultIntervalMs, intervalFromRate, onTimePercent, ratePerSecond, workloadSentence } from './workload-summary.mjs';
import { choices, disclosure, fieldValues, identifierField, identifierPattern } from './diagram-properties-controls.mjs';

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
    make: (group, milestone, isNew) => ({ originalId: isNew ? undefined : milestone.id, read: milestoneProperties(group, milestone, outputs) }),
  });
  updateLimit();
  form.append(section);
  return () => {
    const observations = milestones.rows.map(row => row.read());
    const milestoneRenames = milestones.rows.flatMap((row, index) =>
      row.originalId && row.originalId !== observations[index].id ? [[row.originalId, observations[index].id]] : []);
    return { observations: observations.length ? observations : undefined, milestoneRenames };
  };
}

function linkRateAndInterval(rate, interval) {
  const show = (field, value) => { field.control.value = value ?? ''; };
  rate.control.addEventListener('input', () => show(interval, intervalFromRate(rate.read())));
  interval.control.addEventListener('input', () => show(rate, ratePerSecond(interval.read())));
}

function stimulusFields(record) {
  const fields = {
    schedule: selectField('Arrival pattern', choices(arrivalPatternLabels), record.schedule),
    rate: numberField('Rate (requests/s)', ratePerSecond(record.intervalMs), { optional: true }),
    intervalMs: numberField('Interval (ms)', record.intervalMs),
    priority: numberField('Priority', record.priority, { optional: true, integer: true, max: 9 }),
  };
  explain(fields.priority, 'Leave it empty for 0, the lowest. It counts only on a host that schedules by fixed priority.');
  const arrivalWindow = {
    startMs: numberField('Start time (ms)', record.startMs),
    untilMs: numberField('Stop before (ms)', record.untilMs, { optional: true }),
    requestClass: identifierField('Request class', record.requestClass, true),
  };
  linkRateAndInterval(fields.rate, fields.intervalMs);
  function refresh() {
    const single = fields.schedule.read() === 'once';
    for (const field of [fields.rate, fields.intervalMs]) field.wrapper.hidden = field.control.disabled = single;
  }
  // A repeating pattern needs a rate: with none set, it starts at 1 request per second, saved with the pattern.
  function defaultRate() {
    if (fields.schedule.read() === 'once' || fields.intervalMs.read() > 0) return;
    fields.intervalMs.control.value = defaultIntervalMs;
    fields.rate.control.value = ratePerSecond(defaultIntervalMs);
  }
  fields.schedule.control.addEventListener('change', () => {
    defaultRate();
    refresh();
  });
  refresh();
  const group = subgroup('Stimulus');
  const timing = disclosure('Arrival window and request class');
  timing.append(fieldGrid(arrivalWindow), node('p', 'Stochastic arrivals use the interval as the mean time between arrivals. Leave the stop time empty to generate arrivals through the run horizon.', 'studio-help'));
  group.append(fieldGrid(fields), timing);
  return { group, fields: { schedule: fields.schedule, intervalMs: fields.intervalMs, priority: fields.priority, ...arrivalWindow } };
}

function scenarioPart(label, fields) {
  const group = subgroup(label);
  group.append(fieldGrid(fields));
  return group;
}

/** Restate the draft as the scenario sentence whenever its fields hold a valid value. */
function followScenario(form, sentence, draft, eventOf) {
  const update = () => {
    if (form.querySelector('[data-studio-scenario-field]:invalid')) return;
    sentence.textContent = workloadSentence(draft(), eventOf);
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();
}

function arrivalProperties(form, record, endpoints, host) {
  const { inputs, outputs } = endpoints;
  const id = identifierField('Workload ID', record.id);
  const stimulus = stimulusFields(record);
  const target = selectField('Arrives at', inputs, record.target);
  const completion = selectField('Completes at', outputs, record.completion);
  const deadlineMs = numberField('Completion deadline (ms)', record.deadlineMs);
  addFieldHint(deadlineMs, 'deadline');
  const onTime = numberField('On time at least (%)', onTimePercent(record), { max: 100 });
  explain(onTime, 'The share of requests that must meet the deadline. With random arrivals some request is late eventually, so a run can show 95% but never 100%.');
  const scenario = { ...stimulus.fields, target, completion, deadlineMs, onTime };
  for (const field of Object.values(scenario)) field.control.dataset.studioScenarioField = '';

  const sentence = node('p', '', 'studio-scenario-sentence');
  sentence.dataset.studioScenarioSentence = '';
  const sourceNote = node('p', 'Source and environment belong to the scenario record.', 'studio-help');
  const review = button('Open Architecture review', () => host.openReview());
  form.append(fieldGrid({ id }), sentence, sourceNote, actions(review), stimulus.group,
    scenarioPart('Artifact', { target }), scenarioPart('Response', { completion }), scenarioPart('Response measure', { deadlineMs, onTime }));

  const assertions = disclosure('Output assertions');
  assertions.append(node('p', 'A count of zero checks that the output stays absent. Leave the assertion deadline empty to check through the run horizon.', 'studio-help'));
  const { rows } = editRows(assertions, {
    label: 'output assertion', initial: record.assertions ?? [],
    createDefault: () => ({ output: record.completion, count: 1 }),
    make: (group, assertion) => ({ read: assertionProperties(group, assertion, outputs) }),
  });
  const readMilestones = outputMilestones(form, record, outputs);
  form.append(assertions);

  const draft = () => {
    const { onTime: percent, ...values } = readFields(scenario);
    // The share is stored only below 100%; an omitted share means every request.
    const onTimeTarget = percent < 100 ? Number((percent / 100).toPrecision(12)) : undefined;
    return {
      ...values, intervalMs: values.schedule === 'once' ? null : values.intervalMs, requestClass: values.requestClass || undefined,
      priority: values.priority ?? undefined, onTimeTarget,
    };
  };
  followScenario(form, sentence, draft, address => inputs.find(input => input.value === address)?.event);
  return () => ({
    id: id.read(), ...draft(),
    assertions: rows.length ? rows.map(row => row.read()) : undefined,
    ...readMilestones(),
  });
}

/** One line of help under a field, read with the field. */
function explain(field, text) {
  const help = node('p', text, 'studio-help');
  help.id = `${field.control.id}-help`;
  field.control.setAttribute('aria-describedby', help.id);
  field.wrapper.append(help);
}

export function experimentProperties(form, record) {
  const main = {
    horizonMs: numberField('Horizon (ms)', record.horizonMs),
    replications: numberField('Replications', record.replications, { min: 1, max: 200, integer: true }),
    seed: numberField('Seed', record.seed, { max: 0xffffffff, integer: true }),
  };
  explain(main.horizonMs, 'Simulated time: how long the modeled system runs.');
  explain(main.replications, 'Runs: independent repetitions; more runs narrow the estimates.');
  explain(main.seed, 'Seed: the same seed repeats the same random arrivals.');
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
  'workload-target': (form, record, { inputs }) => fieldValues(form, { target: selectField('Arrives at', inputs, record.target) }),
  'workload-completion': (form, record, { outputs }) => fieldValues(form, { completion: selectField('Completes at', outputs, record.completion) }),
};

export function workloadProperties(form, item, model, host) {
  const fields = workloadFields[item.kind];
  if (!fields) return undefined;
  const scope = { kind: 'topology' };
  return fields(form, item.record, {
    inputs: diagramEndpoints(model, scope, 'input'), outputs: diagramEndpoints(model, scope, 'output'),
  }, host);
}
