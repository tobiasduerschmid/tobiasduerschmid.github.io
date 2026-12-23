import { eventTypeOrder } from './analysis.mjs';
import { unusedId } from './diagram-edit-utils.mjs';
import { addFieldHint } from './editor-hints.mjs';
import { diagramEndpoints } from './diagram-model.mjs';
import {
  actions, button, editRows, fieldGrid, node, numberField, readFields, selectField, setOptions, subgroup, wrapField,
} from './editor-forms.mjs';
import { fieldDefinitions } from './field-definitions.mjs';
import { arrivalPatternLabels, defaultIntervalMs, intervalFromRate, onTimePercent, ratePerSecond, workloadSentence } from './workload-summary.mjs';
import { arrivalTypes, filterTypes, mixPercents, withShare, withType, withoutType } from './workload-mix.mjs';
import { choices, disclosure, fieldValues, identifierField, identifierPattern, optionalSelect } from './diagram-properties-controls.mjs';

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

const eventOfAddress = endpoints => address => endpoints.find(endpoint => endpoint.value === address)?.event;

/**
 * "of type [any]" for an output filter: the types a message on the chosen output can be that are narrower than the
 * output's own. Shown only when there is such a type (or the filter already names one); a change of output keeps the
 * filter when it still fits and clears it otherwise.
 */
function outputTypeFilter(label, description, output, outputs, order, value) {
  const field = optionalSelect(label, [], '', 'any');
  field.control.setAttribute('aria-description', description);
  const refresh = chosen => {
    const carried = eventOfAddress(outputs)(output.read());
    const types = carried ? filterTypes(order, carried) : [];
    setOptions(field.control, types.map(type => ({ value: type })), chosen, 'any');
    field.wrapper.hidden = field.control.disabled = !types.length;
  };
  refresh(value ?? '');
  output.control.addEventListener('change', () => refresh(field.control.value));
  return field;
}

function milestoneProperties(form, record, outputs, order) {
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
  const output = selectField('Observed output', outputs, record.output);
  const fields = {
    id: identifierField('Milestone ID', record.id),
    output,
    event: outputTypeFilter('Observed type', fieldDefinitions.workload.milestoneEvent, output, outputs, order, record.event),
    deadlineMs: numberField('Milestone deadline (ms)', record.deadlineMs, { optional: true }),
    scope,
    requestClasses: classes,
  };
  for (const [key, field] of Object.entries(fields)) field.control.dataset.studioMilestoneField = key;
  form.dataset.studioMilestone = '';
  const read = fieldValues(form, fields);
  return () => {
    const { id, output, event, deadlineMs } = read();
    return { id, output, event, deadlineMs: deadlineMs ?? undefined,
      requestClasses: { all: undefined, none: [], listed: classes.read() }[scope.read()] };
  };
}

function outputMilestones(form, record, outputs, order) {
  const section = disclosure('Output milestones');
  section.append(node('p', 'Measure when each applicable request first produces an output. A blank deadline uses the completion deadline. Separate listed request classes with commas.', 'studio-help'));
  function updateLimit() { milestones.add.disabled = milestones.rows.length >= 16 || !outputs.length; }
  const milestones = editRows(section, {
    label: 'milestone', initial: record.observations ?? [], onChange: updateLimit,
    createDefault: rows => ({ id: unusedId('milestone', rows.map(row => row.read().id)), output: record.completion }),
    make: (group, milestone, isNew) => ({ originalId: isNew ? undefined : milestone.id, read: milestoneProperties(group, milestone, outputs, order) }),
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

/**
 * Event types of arrivals: one row per type with its share, shown when the target's type has a subtype. The shares
 * always add to 100 %: a changed, added or removed share is spread over the other rows in proportion. Adding or removing
 * a row applies at once, as a choice does. `read()` is the mix, or undefined when every arrival is the target's type.
 */
function arrivalMix(record, target, inputs, order) {
  const group = subgroup('Event types of arrivals');
  const help = node('p', 'The shares always add to 100%. Changing one share takes from or gives to the other types in proportion.', 'studio-help');
  const list = node('div', null, 'studio-mix-rows');
  const add = button('Add type', () => {
    const event = unusedTypes().find(type => type !== targetEvent) ?? unusedTypes()[0];
    mix = withType(mix, event);
    render();
    apply(list.querySelectorAll('select')[mix.length - 1]);
  });
  group.append(help, list, actions(add));
  let targetEvent;
  let mix;

  const unusedTypes = (except = -1) => arrivalTypes(order, targetEvent)
    .filter(type => !mix.some((entry, index) => index !== except && entry.event === type));
  /** A row change applies like a choice: the live form saves on a select's change. */
  function apply(select) {
    select.focus();
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function row(entry, index, percent) {
    const container = node('div', null, 'studio-mix-row');
    container.setAttribute('role', 'group');
    container.setAttribute('aria-label', `Arrival type ${index + 1}`);
    const type = selectField('Event type', unusedTypes(index).map(value => ({ value })), entry.event);
    type.control.setAttribute('aria-description', fieldDefinitions.workload.mixType);
    type.control.addEventListener('change', () => {
      mix = mix.map((item, position) => (position === index ? { ...item, event: type.read() } : item));
      render(index);
    });
    const share = numberField('Share (%)', percent, { max: mix.length > 1 ? 99.99 : 100 });
    share.control.min = mix.length > 1 ? '0.01' : '100';
    share.control.disabled = mix.length === 1;
    share.control.dataset.studioScenarioField = '';
    share.control.setAttribute('aria-description', fieldDefinitions.workload.mixShare);
    share.control.addEventListener('input', () => {
      if (!share.control.checkValidity() || share.read() === null) return;
      mix = withShare(mix, index, share.read() / 100);
      const percents = mixPercents(mix);
      list.querySelectorAll('input').forEach((control, position) => {
        if (position !== index) control.value = String(percents[position]);
      });
    });
    container.append(fieldGrid([type, share]));
    if (mix.length > 1) {
      const remove = button('Remove type', () => {
        mix = withoutType(mix, index);
        render();
        apply(list.querySelectorAll('select')[Math.min(index, mix.length - 1)]);
      });
      container.append(actions(remove));
    }
    return container;
  }

  /** Draw the rows again; the type choice at `focusIndex`, which the student just used, keeps focus. */
  function render(focusIndex) {
    const percents = mixPercents(mix);
    list.replaceChildren(...mix.map((entry, index) => row(entry, index, percents[index])));
    add.disabled = mix.length >= 16 || !unusedTypes().length;
    if (focusIndex !== undefined) list.querySelectorAll('select')[focusIndex]?.focus();
  }

  /** Start over from a target: its stored mix, or every arrival of the target's type. */
  function follow(address, stored) {
    targetEvent = eventOfAddress(inputs)(address);
    mix = stored ?? [{ event: targetEvent, share: 1 }];
    group.hidden = !targetEvent || (!stored && arrivalTypes(order, targetEvent).length < 2);
    if (targetEvent) render();
  }
  follow(record.target, record.mix);
  target.control.addEventListener('change', () => follow(target.read()));

  return {
    group,
    read: () => (group.hidden || (mix.length === 1 && mix[0].event === targetEvent) ? undefined : mix),
  };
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
  const { inputs, outputs, order } = endpoints;
  const id = identifierField('Workload ID', record.id);
  const stimulus = stimulusFields(record);
  const target = selectField('Arrives at', inputs, record.target);
  const mix = arrivalMix(record, target, inputs, order);
  stimulus.group.append(mix.group);
  const completion = selectField('Completes at', outputs, record.completion);
  const completionEvent = outputTypeFilter('Completion type', fieldDefinitions.workload.completionEvent, completion, outputs, order,
    record.completionEvent);
  const deadlineMs = numberField('Completion deadline (ms)', record.deadlineMs);
  addFieldHint(deadlineMs, 'deadline');
  const onTime = numberField('On time at least (%)', onTimePercent(record), { max: 100 });
  explain(onTime, 'The share of requests that must meet the deadline. With random arrivals some request is late eventually, so a run can show 95% but never 100%.');
  const scenario = { ...stimulus.fields, target, completion, completionEvent, deadlineMs, onTime };
  for (const field of Object.values(scenario)) field.control.dataset.studioScenarioField = '';

  const sentence = node('p', '', 'studio-scenario-sentence');
  sentence.dataset.studioScenarioSentence = '';
  const sourceNote = node('p', 'Source and environment belong to the scenario record.', 'studio-help');
  const review = button('Open Architecture review', () => host.openReview());
  form.append(fieldGrid({ id }), sentence, sourceNote, actions(review), stimulus.group,
    scenarioPart('Artifact', { target }), scenarioPart('Response', { completion, completionEvent }), scenarioPart('Response measure', { deadlineMs, onTime }));

  const assertions = disclosure('Output assertions');
  assertions.append(node('p', 'A count of zero checks that the output stays absent. Leave the assertion deadline empty to check through the run horizon.', 'studio-help'));
  const { rows } = editRows(assertions, {
    label: 'output assertion', initial: record.assertions ?? [],
    createDefault: () => ({ output: record.completion, count: 1 }),
    make: (group, assertion) => ({ read: assertionProperties(group, assertion, outputs) }),
  });
  const readMilestones = outputMilestones(form, record, outputs, order);
  form.append(assertions);

  const draft = () => {
    const { onTime: percent, ...values } = readFields(scenario);
    // The share is stored only below 100%; an omitted share means every request.
    const onTimeTarget = percent < 100 ? Number((percent / 100).toPrecision(12)) : undefined;
    return {
      ...values, intervalMs: values.schedule === 'once' ? null : values.intervalMs, requestClass: values.requestClass || undefined,
      priority: values.priority ?? undefined, onTimeTarget, mix: mix.read(),
    };
  };
  followScenario(form, sentence, draft, eventOfAddress(inputs));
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

/**
 * A new target or completion output keeps the workload's mix and completion type while they still fit it; one that no
 * longer fits is dropped, since it described the old port's messages.
 */
function retargeted(record, patch, { inputs, outputs, order }) {
  const target = eventOfAddress(inputs)(patch.target ?? record.target);
  const carried = eventOfAddress(outputs)(patch.completion ?? record.completion);
  const fits = (record.mix ?? []).every(entry => target && order.isA(entry.event, target));
  const fitsCompletion = record.completionEvent === undefined || (carried && filterTypes(order, carried).includes(record.completionEvent));
  return { ...patch, ...(!fits && { mix: undefined }), ...(!fitsCompletion && { completionEvent: undefined }) };
}

const workloadFields = {
  workload: arrivalProperties,
  'workload-assertion': (form, record, { outputs }) => assertionProperties(form, record, outputs),
  'workload-target': (form, record, endpoints) => {
    const read = fieldValues(form, { target: selectField('Arrives at', endpoints.inputs, record.target) });
    return () => retargeted(record, read(), endpoints);
  },
  'workload-completion': (form, record, endpoints) => {
    const read = fieldValues(form, { completion: selectField('Completes at', endpoints.outputs, record.completion) });
    return () => retargeted(record, read(), endpoints);
  },
};

export function workloadProperties(form, item, model, host) {
  const fields = workloadFields[item.kind];
  if (!fields) return undefined;
  const scope = { kind: 'topology' };
  return fields(form, item.record, {
    inputs: diagramEndpoints(model, scope, 'input'), outputs: diagramEndpoints(model, scope, 'output'), order: eventTypeOrder(model),
  }, host);
}
