import { fieldGrid, node, numberField, readFields, selectField, setOptions, textEntry } from './editor-forms.mjs';
import { reviewSections } from './review-schema.mjs';
import { scenarioBinding, scenarioMetrics, scenarioTarget } from './scenario-checks.mjs';

// What each text part of a scenario is, shown in its empty field.
const definitions = {
  source: 'Who or what causes the stimulus',
  stimulus: 'The event that arrives at the system',
  environment: 'The conditions under which it arrives',
  artifact: 'The part of the system it reaches',
  response: 'What that part should then do',
  measure: 'How the response is measured and judged',
};
const parts = reviewSections.scenarios.fields.filter(field => Object.hasOwn(definitions, field.key));
const choices = records => records.map(item => ({ value: item.id, label: item.title ? item.id + ' · ' + item.title : item.id }));
function includeMissing(options, value) {
  if (value && !options.some(option => option.value === value)) options.push({ value, label: value + ' (missing)' });
  return options;
}

function optionalChoice(label, options, value, placeholder) {
  const field = selectField(label, includeMissing(options, value), value, placeholder);
  field.control.required = false;
  return field;
}

export function scenarioSentence(item) {
  const { source, stimulus, environment, artifact, response } = item;
  return (environment || 'In the stated environment') + ', when ' + (source || 'the source') + ' triggers “' +
    (stimulus || 'the stimulus') + '”, ' + (artifact || 'the artifact') + ' should ' +
    (response || 'respond').replace(/\.$/, '') + '. ' + (scenarioTarget(item) || '');
}

export function scenarioDetails(model, item) {
  const { input, output, workload } = scenarioBinding(model, item);
  const links = {
    stimulus: item.workload && (workload?.id ?? item.workload + ' (missing)'),
    artifact: input, response: output ?? (item.milestone && item.milestone + ' (missing)'),
    environment: workload && model.experiment.horizonMs + ' ms run · ' + model.experiment.replications + ' replications',
  };
  const list = node('dl', null, 'studio-scenario-parts');
  for (const { key, label } of parts) {
    const description = node('dd', key === 'measure' ? scenarioTarget(item) : item[key]);
    if (links[key]) description.append(node('span', links[key], 'studio-model-link'));
    list.append(node('dt', label), description);
  }
  if (item.rationale) list.append(node('dt', 'Reason for the target'), node('dd', item.rationale));
  return list;
}

export function scenarioEditor(form, model, current) {
  const quality = textEntry('Quality attribute', current.quality, 'The quality this scenario is about');
  const requirement = optionalChoice('Functional requirement', choices(model.review?.requirements ?? []),
    current.requirement, 'Independent scenario');
  form.append(fieldGrid({ quality, requirement }));
  const summary = node('p', '', 'studio-scenario-sentence');
  form.append(summary);
  const concepts = {};
  for (const { key, label } of parts) concepts[key] = textEntry(label, current[key], definitions[key], true);
  const { source, stimulus, environment, artifact, response, measure } = concepts;
  form.append(fieldGrid({ source, stimulus }), fieldGrid({ environment, artifact }), response.wrapper);
  const metric = optionalChoice('Response measure', Object.entries(scenarioMetrics).filter(([key]) => key !== 'manual')
    .map(([value, spec]) => ({ value, label: spec.label })), current.metric === 'manual' ? '' : current.metric, 'Manual verification');
  const threshold = numberField('Target', current.threshold, { optional: true });
  const deadlineMs = numberField('Deadline (ms)', current.deadlineMs, { min: 0.000001, max: 1e12, optional: true });
  const rationale = textEntry('Reason for the target (optional)', current.rationale, 'Why this target is the right one');
  measure.wrapper.querySelector('label').textContent = 'How to verify the response';
  form.append(fieldGrid({ metric, threshold, deadlineMs }), measure.wrapper, rationale.wrapper);
  const workload = optionalChoice('Stimulus workload', choices(model.workloads), current.workload, 'Link later');
  const milestone = optionalChoice('Response output', [], current.milestone, 'Select a workload first');
  const input = node('p', '', 'studio-help');
  const mappings = node('div', null, 'studio-scenario-links');
  mappings.append(node('h4', 'Model links'), node('p', 'Link a workload when you are ready to simulate. Its target supplies the artifact input.'),
    fieldGrid({ workload, milestone }), input);
  form.append(mappings);

  function refreshLinks(selected) {
    const load = model.workloads.find(item => item.id === workload.read());
    const spec = scenarioMetrics[metric.read()];
    const options = spec && !spec.milestone ? [] : (load?.observations ?? []).map(row => ({
      value: row.id, label: row.id + ' · ' + row.output,
    }));
    setOptions(milestone.control, includeMissing(options, selected), selected,
      load ? 'Completion · ' + load.completion : 'Select a workload first');
    milestone.control.disabled = !load || (!options.length && !selected);
    input.textContent = load ? 'Artifact input · ' + load.target + '   /   Experiment · ' + model.experiment.horizonMs + ' ms' : '';
  }
  function refreshMeasure() {
    const spec = scenarioMetrics[metric.read()];
    threshold.wrapper.hidden = !spec;
    threshold.control.disabled = !spec;
    deadlineMs.wrapper.hidden = metric.read() !== 'on-time';
    deadlineMs.control.disabled = deadlineMs.wrapper.hidden;
    measure.wrapper.hidden = Boolean(spec);
    measure.control.disabled = Boolean(spec);
    if (!spec) return;
    threshold.control.max = spec.unit === '%' ? '100' : '1000000000000';
    threshold.wrapper.querySelector('label').textContent = (spec.minimum ? 'At least' : 'At most') + ' (' + spec.unit + ')';
  }
  function read() {
    const value = { ...readFields(concepts), ...readFields({ quality, requirement, workload, milestone, rationale, metric }) };
    if (value.metric) {
      value.threshold = threshold.read();
      if (value.metric === 'on-time') value.deadlineMs = deadlineMs.read();
      const unchanged = value.metric === current.metric && value.threshold === (current.threshold ?? null) &&
        (value.deadlineMs ?? null) === (current.deadlineMs ?? null);
      value.measure = unchanged ? current.measure : scenarioTarget({ ...value, measure: '' }) || scenarioMetrics[value.metric].label;
    }
    return value;
  }
  function update(next) {
    model = next;
    const linked = requirement.read();
    const stimulus = workload.read();
    setOptions(requirement.control, includeMissing(choices(model.review?.requirements ?? []), linked), linked, 'Independent scenario');
    setOptions(workload.control, includeMissing(choices(model.workloads), stimulus), stimulus, 'Link later');
    refreshLinks(milestone.read());
  }
  const refreshSummary = () => { summary.textContent = scenarioSentence(read()); };
  workload.control.addEventListener('change', () => refreshLinks(''));
  metric.control.addEventListener('change', () => {
    threshold.control.value = '';
    refreshMeasure();
    refreshLinks(scenarioMetrics[metric.read()]?.milestone ? milestone.read() : '');
    refreshSummary();
  });
  form.addEventListener('input', refreshSummary);
  refreshMeasure();
  refreshLinks(current.milestone);
  refreshSummary();
  return { read, update, controls: { workload, milestone, threshold, deadlineMs, source } };
}
