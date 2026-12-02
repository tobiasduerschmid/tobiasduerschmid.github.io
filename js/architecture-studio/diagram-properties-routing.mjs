import { routingLibrary } from './analysis.mjs';
import { diagramEndpoints } from './diagram-model.mjs';
import {
  editRows, fieldGrid, idOptions, node, numberField, readFields, selectField, textField,
} from './editor-forms.mjs';
import {
  choices, disclosure, editableSequence, identifierField, identifierPattern, optionalSelect,
} from './diagram-properties-controls.mjs';

const policies = {
  'capacity-aware': 'Capacity aware',
  'round-robin': 'Round robin',
  'uniform-random': 'Uniform random',
  'weighted-random': 'Weighted random',
  'least-outstanding': 'Least outstanding',
  'least-reported-queue': 'Least reported queue',
  custom: 'Custom steps and actions',
};
const telemetryModes = { blind: 'Blind', live: 'Live', sampled: 'Sampled' };
const predicates = {
  eligible: 'Known eligible', admissible: 'Can admit immediately or queue',
  'known-queue': 'Has a queue report', 'positive-weight': 'Positive weight',
};
const scores = {
  queueLength: 'Reported waiting count', load: 'Reported total load',
  weight: 'Target weight', outstanding: 'Outstanding offers',
};
const pickerLabels = { first: 'First remaining destination', random: 'Uniform random draw', weighted: 'Weighted random draw' };

function showWhen(field, show) {
  field.wrapper.hidden = !show;
  field.control.disabled = !show;
}

function configureStep(group, step) {
  const field = selectField('Operation', choices({
    filter: 'Filter destinations', rotate: 'Rotate candidate order', minimize: 'Minimize a score',
  }), step.op);
  const predicate = selectField('Predicate', choices(predicates), step.field ?? 'eligible');
  const cursor = identifierField('Cursor', step.cursor ?? 'last');
  const score = selectField('Score', choices(scores), step.by?.field ?? 'load');
  const ledger = identifierField('Ledger', step.by?.ledger ?? 'offers');
  group.append(fieldGrid({ field, predicate, cursor, score, ledger }));
  function refresh() {
    showWhen(predicate, field.read() === 'filter');
    showWhen(cursor, field.read() === 'rotate');
    showWhen(score, field.read() === 'minimize');
    showWhen(ledger, field.read() === 'minimize' && score.read() === 'outstanding');
  }
  field.control.addEventListener('change', refresh);
  score.control.addEventListener('change', refresh);
  refresh();

  const readOperation = {
    filter: () => ({ op: 'filter', field: predicate.read() }),
    rotate: () => ({ op: 'rotate', cursor: cursor.read() }),
    minimize: () => ({ op: 'minimize', by: { field: score.read(), ...(score.read() === 'outstanding' && { ledger: ledger.read() }) } }),
  };
  return { read: () => readOperation[field.read()]() };
}

function configureOffer(group, action) {
  const operation = selectField('Action', choices({ advance: 'Advance cursor', reserve: 'Reserve an outstanding offer' }), action.op);
  const cursor = identifierField('Cursor', action.cursor ?? 'last');
  const ledger = identifierField('Ledger', action.ledger ?? 'offers');
  group.append(fieldGrid({ operation, cursor, ledger }));
  function refresh() {
    showWhen(cursor, operation.read() === 'advance');
    showWhen(ledger, operation.read() === 'reserve');
  }
  operation.control.addEventListener('change', refresh);
  refresh();
  return { read: () => operation.read() === 'advance' ? { op: 'advance', cursor: cursor.read() } : { op: 'reserve', ledger: ledger.read() } };
}

function configureRelease(group, action) {
  const ledger = identifierField('Ledger to release', action.ledger);
  group.append(ledger.wrapper);
  return { read: () => ({ op: 'release', ledger: ledger.read() }) };
}

function customProgram(container, program) {
  const stepGroup = disclosure('Ordered routing steps');
  stepGroup.open = true;
  const steps = editableSequence(stepGroup, {
    label: 'routing step', initial: program.steps.slice(0, -1),
    initialValue: () => ({ op: 'filter', field: 'eligible' }), render: configureStep,
  });
  const lastStep = program.steps.at(-1);
  const picker = selectField('Final picker', choices(pickerLabels), lastStep.weight ? 'weighted' : lastStep.op);
  const offerGroup = disclosure('On selection');
  const onChoose = editableSequence(offerGroup, {
    label: 'selection action', initial: program.onChoose ?? [],
    initialValue: () => ({ op: 'advance', cursor: 'last' }), render: configureOffer,
  });
  const terminalGroup = disclosure('On terminal receipt');
  const onSettle = editableSequence(terminalGroup, {
    label: 'terminal release', initial: program.onSettle ?? [],
    initialValue: () => ({ op: 'release', ledger: 'offers' }), render: configureRelease,
  });
  offerGroup.open = Boolean(program.onChoose?.length);
  terminalGroup.open = Boolean(program.onSettle?.length);
  container.replaceChildren(stepGroup, picker.wrapper, offerGroup, terminalGroup);

  return () => {
    const final = picker.read() === 'weighted' ? { op: 'random', weight: 'weight' } : { op: picker.read() };
    const offerActions = onChoose.read();
    const terminalActions = onSettle.read();
    return {
      version: 1, steps: [...steps.read(), final],
      onChoose: offerActions.length ? offerActions : undefined,
      onSettle: terminalActions.length ? terminalActions : undefined,
    };
  };
}

function describeStep(step) {
  switch (step.op) {
    case 'filter': return `Keep destinations that match ${predicates[step.field].toLowerCase()}.`;
    case 'rotate': return `Rotate to the next destination using the ${step.cursor} cursor.`;
    case 'minimize': return `Keep destinations with the smallest ${scores[step.by.field].toLowerCase()}${step.by.ledger ? ` in ${step.by.ledger}` : ''}.`;
    case 'first': return 'Select the first destination still in the pool.';
    case 'random': return step.weight ? 'Draw one destination using the target weights.' : 'Draw one destination uniformly.';
  }
}

function showLibraryProgram(list, program) {
  const stepDescriptions = program.steps.map(describeStep);
  const offer = (program.onChoose ?? []).map(action => action.op === 'advance'
    ? `After selection, advance the ${action.cursor} cursor.` : `After selection, reserve an offer in ${action.ledger}.`);
  const terminal = (program.onSettle ?? []).map(action => `On terminal receipt, release the matching offer in ${action.ledger}.`);
  list.replaceChildren(...[...stepDescriptions, ...offer, ...terminal].map(text => node('li', text)));
}

function editPolicy(form, original) {
  const isLibrary = typeof original === 'string';
  const policy = selectField('Routing policy', choices(policies), isLibrary ? original : 'custom');
  policy.control.dataset.studioField = 'policy';
  const library = disclosure('Library rule steps');
  const descriptions = node('ol');
  library.append(descriptions);
  const custom = node('fieldset', null, 'studio-subgroup');
  custom.append(node('legend', 'Custom routing rules'));
  const body = node('div');
  custom.append(body);
  form.append(policy.wrapper, library, custom);
  let template = isLibrary ? original : 'round-robin';
  let readProgram;

  function refresh() {
    const selected = policy.read();
    const isCustom = selected === 'custom';
    library.hidden = isCustom;
    custom.hidden = !isCustom;
    custom.disabled = !isCustom;
    if (isCustom) readProgram ??= customProgram(body, isLibrary ? routingLibrary[template] : original);
    else if (Object.hasOwn(routingLibrary, selected)) {
      template = selected;
      showLibraryProgram(descriptions, routingLibrary[selected]);
    }
  }
  policy.control.addEventListener('change', refresh);
  refresh();
  return () => policy.read() === 'custom' ? readProgram() : policy.read();
}

function editTelemetry(form, telemetry) {
  const details = disclosure('Routing telemetry');
  const kind = optionalSelect('Health and queue reports', choices(telemetryModes), telemetry?.kind, 'Default (blind)');
  const timings = {
    periodMs: numberField('Sampling period (ms)', telemetry?.periodMs, { optional: true }),
    delayMs: numberField('Report delay (ms)', telemetry?.delayMs, { optional: true }),
    maxAgeMs: numberField('Maximum report age (ms)', telemetry?.maxAgeMs, { optional: true }),
    terminalDelayMs: numberField('Terminal report delay (ms)', telemetry?.terminalDelayMs, { optional: true }),
  };
  function refresh() { timings.periodMs.control.required = kind.read() === 'sampled'; }
  kind.control.addEventListener('change', refresh);
  refresh();
  details.append(fieldGrid({ kind, ...timings }));
  form.append(details);
  return () => {
    if (!kind.read()) return undefined;
    const values = Object.entries(readFields(timings)).filter(([, value]) => value !== null);
    return { kind: kind.read(), ...Object.fromEntries(values) };
  };
}

function allDestinationChoices(model) {
  const scopes = [{ kind: 'topology' }, ...(model.assemblyLibrary ?? []).map(assembly => ({ kind: 'topology', assembly: assembly.id }))];
  return new Map(scopes.flatMap(scope => diagramEndpoints(model, scope, 'input').map(input => [input.value, input.label])));
}

function editWeights(form, record, model) {
  const details = disclosure('Destination weights');
  details.append(node('p', 'These weights override the connection weight for this output and destination.', 'studio-help'));
  const destinations = allDestinationChoices(model);
  const { rows } = editRows(details, {
    label: 'destination weight', initial: Object.entries(record ?? {}), createDefault: () => ['', 1],
    make(group, [endpoint, amount]) {
      const destination = textField('Destination input', endpoint);
      destination.control.maxLength = 81;
      destination.control.pattern = `${identifierPattern}\\.${identifierPattern}`;
      const options = node('datalist');
      options.id = `${destination.control.id}-destinations`;
      options.replaceChildren(...Array.from(destinations, ([value, label]) => new Option(label, value)));
      destination.control.setAttribute('list', options.id);
      const weight = numberField('Weight', amount, { max: 1e12 });
      group.append(fieldGrid({ destination, weight }), options);
      return { read: () => [destination.read(), weight.read()] };
    },
  });
  form.append(details);
  return () => {
    if (!rows.length) return undefined;
    const weights = Object.fromEntries(rows.map(row => row.read()));
    if (Object.keys(weights).length !== rows.length) throw new Error('Give each destination input only one override weight.');
    return weights;
  };
}

export function routingProperties(form, record, type, model) {
  const output = selectField('Routed output', idOptions(type.outputs), record.output);
  form.append(output.wrapper);
  const policy = editPolicy(form, record.policy);
  const telemetry = editTelemetry(form, record.telemetry);
  const weights = editWeights(form, record.weights, model);
  return () => ({ output: output.read(), policy: policy(), telemetry: telemetry(), weights: weights() });
}
