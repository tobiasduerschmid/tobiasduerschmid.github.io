import { showStudioError } from './assistant-diagnostics.mjs';
import { elaborateArchitecture, planTactic, printDesignDsl, routingLibrary, tacticDefinitions } from './analysis.mjs';
import { codeTargetLabel } from './code-targets.mjs';
import { number, percent, table } from './editor-results.mjs';
import { renderTacticFields } from './tactic-controls.mjs';

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function field(root, name) {
  return root.querySelector(`[data-studio-${name}]`);
}

function words(id) {
  return id.replaceAll('-', ' ');
}

function setOptions(select, choices, placeholder) {
  const remembered = new Set(Array.from(select.selectedOptions, choice => choice.value));
  const options = choices.map(([value, label]) => new Option(label, value, false, remembered.has(value)));
  if (placeholder) options.unshift(new Option(placeholder, '', false, remembered.has('')));
  select.replaceChildren(...options);
}

function designDisclosure(label, model) {
  const details = element('details');
  const data = element('pre', printDesignDsl(model));
  data.className = 'studio-definition-data';
  data.tabIndex = 0;
  data.setAttribute('role', 'region');
  data.setAttribute('aria-label', label);
  details.append(element('summary', label), data);
  return details;
}

const owner = address => address.split('.')[0];

function replicaExample(model) {
  const ingress = model.connections.find(link => link.mode === 'dispatch') ?? model.connections[0];
  const actor = model.instances.find(instance => ingress && instance.id === owner(ingress.to)) ?? model.instances[0];
  const base = `${(actor?.id ?? 'worker').slice(0, 27)}-replica`;
  let id = base;
  for (let suffix = 2; model.instances.some(instance => instance.id === id); suffix += 1) id = `${base}-${suffix}`;
  const host = model.hosts.find(candidate => candidate.id !== actor?.host) ?? model.hosts[0];
  return { instanceId: actor?.id ?? 'worker', ingressConnectionId: ingress?.id ?? 'worker-ingress', replicas: [{ id, host: host?.id ?? 'host' }] };
}

function decouplingExample(model) {
  const link = model.connections.find(connection => connection.mode === 'call');
  const receiver = model.instances.find(instance => link && instance.id === owner(link.to));
  const type = model.types.find(candidate => candidate.id === receiver?.type);
  const workload = model.workloads[0];
  return { connectionId: link?.id ?? 'blocking-branch', delayMs: 10, capacity: 8,
    workloadId: workload?.id ?? 'requests', branchCompletion: `${receiver?.id ?? 'branch'}.${type?.outputs[0]?.id ?? 'done'}`,
    branchDeadlineMs: workload?.deadlineMs ?? 1000 };
}

function exampleParameters(tactic, { model, assemblySourceMap: sources }) {
  const reference = (kind, id) => sources[kind][id]?.reference ?? id;
  if (tactic === 'replicate-and-distribute') {
    const parameters = replicaExample(model);
    return { ...parameters, instanceId: reference('instances', parameters.instanceId),
      ingressConnectionId: reference('connections', parameters.ingressConnectionId) };
  }
  if (tactic === 'decouple-blocking') {
    const parameters = decouplingExample(model);
    const [member, port] = parameters.branchCompletion.split('.');
    return { ...parameters, connectionId: reference('connections', parameters.connectionId),
      branchCompletion: `${reference('instances', member)}.${port}` };
  }
  const instance = model.instances.find(actor => actor.queue < 10000);
  return { instanceId: reference('instances', instance?.id ?? 'worker'), capacity: Math.min(10000, (instance?.queue ?? 0) + 16) };
}

function showTacticPreview(target, plan) {
  const format = value => value === undefined ? '—' : (typeof value === 'object' ? JSON.stringify(value) : String(value));
  const rows = plan.edits.map(edit => [[edit.collection, edit.id, edit.field].filter(Boolean).join(' · '), format(edit.before), format(edit.after)]);
  target.replaceChildren(table('Proposed tactic edits', ['Edit location', 'Before', 'After'], rows),
    designDisclosure('Expanded before', plan.execution.before), designDisclosure('Expanded after', plan.execution.after));
  target.hidden = false;
}

function showAppliedTactics(target, inspection, openDefinition, edit, remove, showCode) {
  target.hidden = inspection.applications.length === 0;
  if (!inspection.applications.length) {
    target.replaceChildren();
    return;
  }
  const list = element('ul');
  for (const application of inspection.applications) {
    const { id } = application;
    const definition = inspection.nodes.find(node => node.id === `tactic-application:${id}`);
    const item = element('li');
    item.className = 'studio-actions';
    for (const [label, action] of [[definition?.title ?? id, () => openDefinition(`tactic-application:${id}`)],
      [`Edit ${id}`, () => edit(application)], [`Remove ${id}`, () => remove(id)]]) {
      const button = element('button', label);
      button.type = 'button';
      button.addEventListener('click', action);
      item.append(button);
    }
    // The design's code before and after the tactic, in the Code view.
    const code = element('button', 'Code');
    code.type = 'button';
    const target = { kind: 'tactic', id };
    // Named as the Code view's heading names it.
    code.setAttribute('aria-label', `Show ${codeTargetLabel(target)} as code`);
    code.addEventListener('click', () => showCode(target));
    item.append(code);
    list.append(item);
  }
  target.replaceChildren(element('h3', 'Applied tactics'), list);
}

function nextApplicationId(applications) {
  let number = 1;
  while (applications.some(item => item.id === `tactic-${number}`)) number += 1;
  return `tactic-${number}`;
}

function renameApplicationReferences(application, oldId, newId) {
  if (!oldId || newId === oldId) return application;
  const request = { ...application.request };
  for (const key of ['instanceId', 'connectionId', 'ingressConnectionId', 'branchCompletion']) {
    if (typeof request[key] === 'string') request[key] = request[key].replaceAll(`@${oldId}/`, `@${newId}/`);
  }
  return { ...application, request };
}

function reviseTactic(model, inspection, originalId, application) {
  const applications = model.tacticApplications ?? [];
  const index = originalId ? applications.findIndex(item => item.id === originalId) : applications.length;
  if (index < 0) throw new Error('The selected tactic is no longer in this design.');
  const prior = { ...model, tacticApplications: applications.slice(0, index) };
  const proposal = planTactic(prior, application.request);
  const replacement = { ...application, request: proposal.after.tacticApplications.at(-1).request };
  const remaining = applications.slice(index + (originalId ? 1 : 0))
    .map(item => renameApplicationReferences(item, originalId, application.id));
  const after = { ...model, tacticApplications: [...prior.tacticApplications, replacement, ...remaining] };
  const expanded = elaborateArchitecture(after);
  const edits = expanded.applications.find(item => item.id === application.id).edits;
  return { ...proposal, applicationId: application.id, before: model, after, edits,
    execution: { before: inspection.model, after: expanded.model } };
}

const tacticMetricNames = {
  'dispatch-attempts': 'Dispatch attempts',
  rejections: 'Rejections',
  'mean-queue-wait-ms': 'Mean queue wait (ms)',
  'mean-energy-j': 'Mean energy (J)',
  'p95-latency-ms': '95th percentile latency (ms)',
  'deadline-fraction': 'On-time fraction',
  'branch-completions': 'Branch completions',
};

function showTacticComparison(target, { before, after, evidence }) {
  const rows = evidence.map(item => {
    const identity = item.definition.workloadId ?? item.definition.instanceId;
    const label = tacticMetricNames[item.definition.metric] ?? words(item.definition.metric);
    const format = item.definition.metric === 'deadline-fraction' ? percent : number;
    const value = (quantity, eligible) => eligible === undefined ? format(quantity) : `${format(quantity)} of ${number(eligible)}`;
    return [identity ? `${label} · ${identity}` : label, value(item.before, item.eligibleBefore), value(item.after, item.eligibleAfter), item.status];
  });
  const counts = before.experiment.replications === after.experiment.replications ? before.experiment.replications : `${before.experiment.replications} and ${after.experiment.replications}`;
  target.replaceChildren(element('p', `Matched experiment seed ${before.experiment.seed} with ${counts} replications.`),
    table('Tactic comparison', ['Consequence', 'Before', 'After', 'Evidence'], rows));
}

export function mountTacticExperiment(root, host, openDefinition) {
  const form = field(root, 'tactic-form');
  const tactic = field(form, 'tactic-select');
  const args = field(form, 'tactic-fields');
  const status = field(form, 'tactic-status');
  const compare = field(form, 'tactic-compare');
  const apply = field(form, 'tactic-apply');
  const preview = field(root, 'tactic-preview');
  const comparison = field(root, 'tactic-comparison');
  const applied = field(root, 'applied-tactics');
  const startNew = field(form, 'tactic-new');
  let inspection;
  let plan;
  let fields;
  let originalId;

  // On an exercise page the form lists the tactics its exercise offers.
  const offeredTactics = Object.values(tacticDefinitions).filter(definition => host.offersTactic?.(definition.id) ?? true);
  setOptions(tactic, offeredTactics.map(definition => [definition.id, definition.label]));
  tactic.value = offeredTactics.some(definition => definition.id === 'increase-waiting-capacity')
    ? 'increase-waiting-capacity' : offeredTactics[0]?.id ?? '';

  function clearPlan() {
    plan = undefined;
    preview.hidden = true;
    preview.replaceChildren();
    comparison.replaceChildren();
    compare.disabled = true;
    apply.disabled = true;
    status.textContent = '';
  }

  function choicesForCurrent() {
    if (!originalId) return inspection;
    const current = host.getModel();
    const applications = current.tacticApplications ?? [];
    const index = applications.findIndex(item => item.id === originalId);
    return elaborateArchitecture({ ...current, tacticApplications: applications.slice(0, index) });
  }

  function render(application, choices) {
    startNew.hidden = !originalId;
    fields = renderTacticFields(args, choices, application, clearPlan);
  }

  function useExample({ keepId = true } = {}) {
    clearPlan();
    const choices = choicesForCurrent();
    const id = (keepId && fields?.read().id) || nextApplicationId(inspection.applications);
    render({ id, request: { ...exampleParameters(tactic.value, choices), id: tactic.value } }, choices);
  }

  function edit(application) {
    originalId = application.id;
    tactic.value = application.request.id;
    clearPlan();
    render(application, choicesForCurrent());
    fields.focus();
  }

  function remove(id) {
    const model = host.getModel();
    const next = { ...model, tacticApplications: model.tacticApplications.filter(item => item.id !== id) };
    try {
      elaborateArchitecture(next);
      originalId = undefined;
      fields = undefined;
      if (host.replaceModel(next, 'Tactic removed.')) {
        status.textContent = 'Tactic removed.';
        tactic.focus();
      }
    } catch (error) {
      showStudioError(status, error.message);
    }
  }

  tactic.addEventListener('change', () => useExample());
  args.addEventListener('input', clearPlan);
  field(form, 'tactic-example').addEventListener('click', () => useExample());
  startNew.addEventListener('click', () => {
    originalId = undefined;
    useExample({ keepId: false });
    fields.focus();
  });
  field(form, 'tactic-inspect').addEventListener('click', () => openDefinition(`tactic:${tactic.value}`));
  form.addEventListener('submit', event => {
    event.preventDefault();
    clearPlan();
    try {
      plan = reviseTactic(host.getModel(), inspection, originalId, fields.read());
      showTacticPreview(preview, plan);
      status.textContent = 'Tactic preview ready.';
      compare.disabled = false;
      apply.disabled = false;
    } catch (error) {
      showStudioError(status, error.message);
    }
  });

  compare.addEventListener('click', () => {
    if (!plan) return;
    const beforeRun = plan;
    comparison.replaceChildren();
    host.runAux('compare-tactic', { plan }, result => {
      if (plan === beforeRun) host.shareEvidence('tactic', {
        result, application: plan.applicationId, tacticName: tacticDefinitions[tactic.value].label,
      });
    });
  });

  apply.addEventListener('click', () => {
    if (!plan) return;
    const next = plan.after;
    const notice = originalId ? 'Tactic updated.' : 'Tactic applied.';
    originalId = undefined;
    fields = undefined;
    if (host.replaceModel(next, notice)) {
      status.textContent = notice;
      tactic.focus();
    }
  });

  function announceForm(message) {
    status.textContent = message;
    tactic.focus();
  }

  return {
    showResult({ result, application, tacticName }) {
      showTacticComparison(comparison, result);
      comparison.prepend(element('p', `Results for ${tacticName} (${application}).`));
    },
    refresh(current) {
      const draft = fields?.read();
      inspection = current;
      showAppliedTactics(applied, inspection, openDefinition, edit, remove, host.showCode);
      clearPlan();
      if (originalId && !inspection.applications.some(item => item.id === originalId)) {
        originalId = undefined;
        fields = undefined;
      }
      if (draft && fields) render(draft, choicesForCurrent());
      else useExample({ keepId: false });
    },
    /** Start a new application from a prefilled `{ id, request }` and move focus to the form. */
    prefill(application) {
      originalId = undefined;
      tactic.value = application.request.id;
      clearPlan();
      render(application, inspection);
      announceForm(`${tacticDefinitions[application.request.id].label} is ready to preview.`);
    },
    /** Start a new application of `tacticId` from example parameters. */
    start(tacticId) {
      originalId = undefined;
      tactic.value = tacticId;
      useExample({ keepId: false });
      announceForm(`${tacticDefinitions[tacticId].label} is ready to preview with example parameters.`);
    },
    /** Open a saved application for editing; false when the design no longer holds it. */
    edit(applicationId) {
      const application = inspection.applications.find(item => item.id === applicationId);
      if (!application) return false;
      edit(application);
      status.textContent = `Editing tactic ${applicationId}.`;
      return true;
    },
  };
}

const rowStatus = {
  'meets-targets': 'Meets targets', 'misses-targets': 'Misses targets',
  unresolved: 'Unresolved', 'no-targets': 'Targets unspecified',
};

function utilized(resources) {
  const busiest = resources.reduce((winner, candidate) => Number.isFinite(candidate.utilization)
    && (!winner || candidate.utilization > winner.utilization) ? candidate : winner, null);
  return busiest ? `${busiest.id} · ${percent(busiest.utilization)}` : 'Unavailable';
}

function showSweepResults(target, result) {
  const policyName = policy => policy ? words(policy) : 'Installed policy';
  const rows = result.rows.map(row => {
    const evidence = [row.error, ...(row.unresolvedReasons ?? [])];
    if (row.p95Evidence === 'observed-only' && Number.isFinite(row.p95Ms)) evidence.push('The latency percentile describes sampled observations.');
    return [number(row.replicas), number(row.requestsPerSecond), policyName(row.policy), number(row.offeredPerSecond),
      number(row.throughputPerSecond), percent(row.onTimeFraction), number(row.p95Ms), number(row.rejections),
      number(row.observedWindowEnergyJ), number(row.energyJ), utilized(row.resources), rowStatus[row.status] ?? row.status,
      evidence.filter(Boolean).join(' ') || '—'];
  });
  const envelope = result.envelope.map(item => [number(item.replicas), policyName(item.policy),
    Number.isFinite(item.largestObservedRate) ? number(item.largestObservedRate) : 'No feasible rate established']);
  target.replaceChildren(table('Scalability sweep results', [
    'Replicas', 'Target rate (requests/s)', 'Routing policy', 'Observed offered rate (requests/s)', 'Completion throughput (requests/s)',
    'On time', '95th percentile (ms)', 'Rejections', 'Observed window energy (J)', 'Whole experiment energy (J)',
    'Busiest host', 'Target result', 'Notes',
  ], rows), table('Observed envelope', ['Replicas', 'Routing policy', 'Largest measured rate meeting targets (requests/s)'], envelope));
}

const commaSeparated = value => value.split(',').map(part => part.trim()).filter(Boolean);
const manySelected = control => Array.from(control.selectedOptions, option => option.value);

export function mountScalabilitySweep(root, host) {
  const form = field(root, 'sweep-form');
  const get = name => field(form, `sweep-${name}`);
  const workload = get('workload');
  const instance = get('instance');
  const ingress = get('ingress');
  const policies = get('policies');
  const results = field(root, 'sweep-results');
  const status = get('status');
  let model;

  setOptions(policies, Object.keys(routingLibrary).map(id => [id, words(id)]));

  function choicesForIngress() {
    const links = model.connections.filter(link => owner(link.to) === instance.value);
    setOptions(ingress, links.map(link => [link.id, link.id]), 'Choose ingress');
  }

  function readSpecification() {
    const value = name => get(name).value;
    const optional = name => value(name) === '' ? undefined : get(name).valueAsNumber;
    return {
      workloadId: workload.value, schedule: value('schedule'),
      replicaCounts: commaSeparated(value('counts')).map(Number), offeredRates: commaSeparated(value('rates')).map(Number),
      ...(instance.value && { scale: {
        instanceId: instance.value, ingressConnectionId: ingress.value, hosts: commaSeparated(value('hosts')),
      } }),
      policies: manySelected(policies),
      experiment: {
        horizonMs: get('horizon').valueAsNumber, observationStartMs: get('start').valueAsNumber,
        observationEndMs: get('end').valueAsNumber, replications: get('replications').valueAsNumber, seed: get('seed').valueAsNumber,
      },
      targets: {
        minimumOnTimeFraction: optional('on-time'), maximumP95Ms: optional('p95'), minimumCompletionRateFraction: optional('completion'),
      },
    };
  }

  instance.addEventListener('change', choicesForIngress);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const specification = readSpecification();
    if (instance.value && !ingress.value) {
      showStudioError(status, 'Choose the connection that feeds the replica template.');
      ingress.focus();
      return;
    }
    const submitted = model;
    status.textContent = '';
    results.replaceChildren();
    host.runAux('sweep', { specification }, result => {
      if (model !== submitted) return;
      host.shareEvidence('sweep', { result, workload: specification.workloadId });
    });
  });

  function refresh(current) {
    model = current;
    setOptions(workload, model.workloads.map(item => [item.id, item.id]));
    setOptions(instance, model.instances.map(item => [item.id, item.id]), 'Keep installed replicas');
    choicesForIngress();
    get('host-options').textContent = model.hosts.length ? `Available hosts — ${model.hosts.map(item => item.id).join(', ')}.` : '';
    const experiment = model.experiment;
    get('horizon').value = experiment.horizonMs;
    get('start').value = experiment.observationStartMs ?? 0;
    get('end').value = experiment.observationEndMs ?? experiment.horizonMs;
    get('replications').value = experiment.replications;
    get('seed').value = experiment.seed;
    results.replaceChildren();
    status.textContent = '';
  }

  return {
    refresh,
    showResult({ result, workload }) {
      showSweepResults(results, result);
      results.prepend(element('p', `Results for workload ${workload}.`));
      status.textContent = `Sweep completed with ${result.rows.length} experiment ${result.rows.length === 1 ? 'cell' : 'cells'}.`;
    },
  };
}
