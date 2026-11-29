import { namedConnectorProtocols } from './analysis.mjs';
import { wrapField } from './editor-forms.mjs';
import { mountStudioProblems } from './editor-problems.mjs';
import { renderExecutionSequences } from './editor-sequences.mjs';

const decimal = new Intl.NumberFormat('en', { maximumFractionDigits: 4 });
const percentage = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function number(value) {
  if (!Number.isFinite(value)) return 'Unavailable';
  if (value !== 0 && Math.abs(value) < 0.0001) return value.toExponential(3);
  return decimal.format(value);
}

export function percent(value) {
  return Number.isFinite(value) ? percentage.format(value) : 'Unavailable';
}

function interval(stats, format = number) {
  if (!stats?.n) return 'Unavailable';
  const bounds = stats.low == null || stats.high == null ? '' : ` (${format(stats.low)} to ${format(stats.high)})`;
  return `${format(stats.mean)}${bounds}`;
}

export function table(caption, columns, rows) {
  const region = element('div', null, 'studio-table-scroll');
  region.setAttribute('role', 'region');
  region.setAttribute('aria-label', `${caption} table`);
  region.tabIndex = 0;
  const tableNode = element('table');
  tableNode.append(element('caption', caption));
  const heading = tableNode.createTHead().insertRow();
  for (const name of columns) {
    const cell = element('th', name);
    cell.scope = 'col';
    heading.append(cell);
  }
  const body = tableNode.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    const rowHeading = element('th', values[0]);
    rowHeading.scope = 'row';
    row.append(rowHeading);
    for (const value of values.slice(1)) {
      const cell = element('td');
      if (value instanceof HTMLElement) cell.append(value);
      else cell.textContent = value;
      row.append(cell);
    }
  }
  region.append(tableNode);
  return region;
}

const durationColumns = ['Minimum (ms)', 'Maximum (ms)', 'Mean (ms)', 'Range (ms)', 'Standard deviation (ms)'];

function durations(stats) {
  return [stats.minMs, stats.maxMs, stats.meanMs, stats.rangeMs, stats.jitterMs].map(number);
}

function observedDurations(stats) {
  return [...durations(stats), number(stats.p95Ms)];
}

const observedDurationColumns = [...durationColumns, '95th percentile (ms)'];

const milestoneOutcomes = [
  ['Output', milestone => milestone.output],
  ['Deadline (ms)', milestone => number(milestone.deadlineMs)],
  ['Offered', milestone => number(milestone.offered)],
  ['Applicable', milestone => number(milestone.applicable)],
  ['On time', milestone => number(milestone.onTime)],
  ['Late', milestone => number(milestone.late)],
  ['Missing', milestone => number(milestone.missing)],
  ['Censored', milestone => number(milestone.censored)],
];

const milestoneScope = [
  ['Request classes', milestone => milestone.requestClasses?.join(', ') || (milestone.requestClasses ? 'None' : 'All')],
  ['Eligible', milestone => number(milestone.eligible)],
  ['Early observations', milestone => number(milestone.earlyObservations)],
  ['Duplicate observations', milestone => number(milestone.duplicates)],
  ['On-time fraction (eligible)', milestone => interval(milestone.deadlineProbability, percent)],
];

export function milestoneExplanations() {
  return element('p', 'Offered and applicable requests are counted across runs. Eligible requests had a full deadline window. Missing means no output arrived by the run horizon. Requests with shorter follow-up are counted as early observations or censored. Latency uses the first observed output per request. Run results and sampled timing extrema describe the tested conditions.');
}

function milestoneTable(caption, rows, measures) {
  return table(caption, ['Workload and milestone', ...measures.map(([label]) => label)],
    rows.map(({ label, milestone }) => [label, ...measures.map(([, read]) => read(milestone))]));
}

function milestoneAnalysis(workloads) {
  const rows = workloads.flatMap(workload => (workload.observations ?? []).map(milestone => ({ label: `${workload.id} · ${milestone.id}`, milestone })));
  if (!rows.length) return [];
  const distributions = element('details');
  distributions.append(element('summary', 'Output latency distributions'));
  const bins = rows.flatMap(({ label, milestone }) => (milestone.latencyDistribution ?? []).map(bin =>
    [label, number(bin.minMs), number(bin.maxMs), number(bin.count)]));
  if (bins.length) distributions.append(table('Observed output latency distributions', ['Workload and milestone', 'From (ms)', 'To (ms)', 'Observations'], bins));
  return [element('h3', 'Output milestones'), milestoneExplanations(),
    milestoneTable('Observed output milestones', rows, milestoneOutcomes),
    milestoneTable('Milestone observation details', rows, milestoneScope),
    table('Output milestone latency', ['Workload and milestone', 'Observations', ...observedDurationColumns],
      rows.map(({ label, milestone }) => [label, number(milestone.latency.n), ...observedDurations(milestone.latency)])),
    ...(bins.length ? [distributions] : []),
  ];
}

export function milestoneComparisonTable(label, versions) {
  const timing = [
    ['Minimum observed latency (ms)', milestone => number(milestone.latency.minMs)],
    ['Mean observed latency (ms)', milestone => number(milestone.latency.meanMs)],
    ['95th-percentile observed latency (ms)', milestone => number(milestone.latency.p95Ms)],
    ['Maximum observed latency (ms)', milestone => number(milestone.latency.maxMs)],
  ];
  const rows = [...milestoneOutcomes, ...milestoneScope, ...timing].map(([measure, read]) => [measure, ...versions.map(({ milestone }) => read(milestone))]);
  return table(label, ['Metric', ...versions.map(version => version.label)], rows);
}

function overview(result) {
  const list = element('dl', null, 'studio-result-overview');
  const entries = [
    ['Mean total host energy over run (J)', interval(result.simulated.energyJ)],
    ['Mean total host energy in observation window (J)', interval(result.simulated.observedWindowEnergyJ)],
    ['Events processed', number(result.processedEvents)],
    ['Experiment', `${number(result.experiment.horizonMs)} ms · ${number(result.experiment.replications)} runs · seed ${number(result.experiment.seed)}`],
    ['Observation window (ms)', `${number(result.experiment.observationStartMs ?? 0)} to ${number(result.experiment.observationEndMs ?? result.experiment.horizonMs)}`],
  ];
  if (result.simulated.rejectedDispatches != null) entries.push(['Rejected dispatches', number(result.simulated.rejectedDispatches)]);
  for (const [label, value] of entries) {
    const item = element('div');
    item.append(element('dt', label), element('dd', value));
    list.append(item);
  }
  return list;
}

function workloadOutcomes(workloads, workloadExecutions, workloadDefinitions = []) {
  const section = element('section', null, 'studio-workload-outcomes');
  const heading = element('h3', 'Workload outcomes');
  heading.id = 'architecture-studio-workload-outcomes';
  section.setAttribute('aria-labelledby', heading.id);
  const cards = element('div', null, 'studio-outcome-cards');
  const definitions = new Map(workloadDefinitions.map(workload => [workload.id, workload]));
  section.append(heading, cards);

  for (const [index, workload] of workloads.entries()) {
    const card = element('article', null, 'studio-outcome-card');
    const label = element('h4', workload.id);
    label.id = `architecture-studio-outcome-${index}`;
    card.setAttribute('aria-labelledby', label.id);
    const observed = element('p', `${number(workload.observed)} of ${number(workload.arrivals)} observed`, 'studio-outcome-count');
    const definition = definitions.get(workload.id);
    if (definition) observed.append(` at ${definition.completion}`);
    const stats = element('dl', null, 'studio-outcome-metrics');
    const failed = (workload.assertions ?? []).reduce((count, check) => count + check.failed, 0);
    const deadline = definition ? ` · ${number(definition.deadlineMs)} ms deadline` : '';
    const metrics = [
      ['On time', workload.eligible ? `${number(workload.onTime)} of ${number(workload.eligible)} eligible${deadline}` : 'No eligible arrivals'],
      ['95th-percentile observed latency', Number.isFinite(workload.latency.p95Ms) ? `${number(workload.latency.p95Ms)} ms` : 'Unavailable'],
      ['Failed output checks', workload.assertions?.length ? number(failed) : 'None configured'],
    ];
    if (workload.unobserved) metrics.push(['Unobserved at run end', number(workload.unobserved)]);
    if (workload.rightCensored) metrics.push(['Arrivals without their full deadline window', number(workload.rightCensored)]);
    for (const [name, value] of metrics) {
      const metric = element('div');
      metric.append(element('dt', name), element('dd', value));
      stats.append(metric);
    }
    card.append(label, observed, stats);
    if (workload.observations?.length) {
      const milestones = element('ul', null, 'studio-outcome-milestones');
      milestones.setAttribute('aria-label', 'Output milestones');
      for (const observation of workload.observations) {
        const outcome = !observation.applicable ? 'Not applicable' : observation.eligible
          ? `${number(observation.onTime)} of ${number(observation.eligible)} on time (${number(observation.deadlineMs)} ms deadline)`
          : 'No eligible arrivals';
        const item = element('li');
        item.append(element('strong', observation.id), ` · ${outcome}`);
        milestones.append(item);
      }
      card.append(milestones);
    }
    const open = workloadExecutions?.get(workload.id);
    if (open) {
      const action = element('button', 'View execution', 'studio-view-execution');
      action.type = 'button';
      action.setAttribute('aria-label', `View execution for ${workload.id}`);
      action.addEventListener('click', open);
      card.append(action);
    } else if (workload.arrivals) {
      card.append(element('p', 'No retained executions for this workload.', 'studio-help'));
    }
    cards.append(card);
  }
  return section;
}

function exactAnalysis(exact) {
  const contents = [element('h3', 'Exact model calculations')];
  if (exact.handlers.length) {
    contents.push(table('Exact handler durations', ['Component input', 'Guard state', 'Request class', ...durationColumns, 'Variance (ms²)'],
      exact.handlers.map(handler => [`${handler.type}.${handler.input}`, handler.state ?? 'Any state', handler.requestClass ?? 'Any class', ...durations(handler), number(handler.varianceMs2)])));
  }
  if (exact.hosts.length) {
    contents.push(table('Exact host reliability', ['Host', 'Long-run availability', 'Mean time to failure (ms)', 'Mean time to repair (ms)', 'Survival through horizon'],
      exact.hosts.map(host => [host.id, percent(host.availability), number(host.mttfMs), number(host.mttrMs), percent(host.survival)])));
  }
  if (exact.services?.length) {
    const statuses = { calculated: 'Calculated', 'exceeds-state-limit': 'Exceeds state limit', 'numerically-ill-conditioned': 'Numerically ill-conditioned' };
    contents.push(table('Exact service readiness laws', ['Workload', 'Long-run readiness', 'Mean time to first outage (ms)', 'Mean time to restore readiness (ms)', 'Calculation status'],
      exact.services.map(service => [service.id, percent(service.availability), number(service.mttfMs), number(service.mttrMs), statuses[service.status] ?? service.status])));
  }
  return contents;
}

function workloadTables(workloads) {
  const contents = [
    table('Simulated workloads', ['Workload', 'Arrivals', 'Observed', 'Unobserved', 'Duplicate observations'],
      workloads.map(usage => [usage.id, number(usage.arrivals), number(usage.observed), number(usage.unobserved), number(usage.duplicates)])),
    table('Workload deadline results', ['Workload', 'Eligible arrivals', 'On time', 'Arrivals without full deadline window', 'On-time fraction'],
      workloads.map(usage => [usage.id, number(usage.eligible), number(usage.onTime), number(usage.rightCensored), interval(usage.deadlineProbability, percent)])),
    table('Successful completion and throughput', ['Workload', 'Successful requests', 'Eligible for success deadline', 'Successful on time', 'Successful on-time fraction', 'Offers per second', 'Successful completions per second', 'Rejected requests'],
      workloads.map(usage => [usage.id, number(usage.successful), number(usage.successfulEligible), number(usage.successfulOnTime), interval(usage.successfulDeadlineProbability, percent), interval(usage.offeredPerSecond), interval(usage.throughputPerSecond), number(usage.rejected)])),
    table('Observed workload latency', ['Workload', 'Observations', ...observedDurationColumns],
      workloads.map(usage => [usage.id, number(usage.latency.n), ...observedDurations(usage.latency)])),
    table('Service readiness and recovery', ['Workload', 'Mean readiness', 'Mission reliability', 'Restricted mean time to first failure (ms)', 'First failures', 'First failures unobserved', 'Mean completed outage (ms)', 'Completed outages', 'Outages still open'],
      workloads.map(usage => [usage.id, interval(usage.availability, percent), interval(usage.missionReliability, percent), interval(usage.mttfMs), number(usage.firstFailures), number(usage.censoredFirstFailures), number(usage.mttrMs), number(usage.repairs), number(usage.censoredRepairs)])),
  ];
  const assertions = workloads.flatMap(usage => (usage.assertions ?? []).map(assertion => [
    usage.id, assertion.output, number(assertion.count), assertion.withinMs == null ? 'Through horizon' : number(assertion.withinMs),
    number(assertion.observed), number(assertion.passed), number(assertion.failed), number(assertion.censored),
  ]));
  if (assertions.length) {
    contents.push(table('Output assertions', ['Workload', 'Output', 'Expected per request', 'Deadline (ms)', 'Emissions observed', 'Passed', 'Failed', 'Censored'], assertions));
  }
  return contents;
}

function simulatedAnalysis(simulated) {
  const network = simulated.network?.links.length ? [
    element('p', 'Physical link measurements use the observation window. Transfer time includes waiting, serialization, and propagation. Delivered bandwidth counts payload received. Busy time counts serialization. Frame counts are totals across runs.'),
    table('Physical network links', ['Link and direction', 'Propagation (ms)', 'Bandwidth (Mbps)', 'Frames delivered',
      'Mean transfer (ms)', 'Delivered throughput (Mbps)', 'Busy time'],
    simulated.network.links.map(link => [`${link.id} · ${link.from} → ${link.to}`, number(link.propagationMs), number(link.bandwidthMbps),
      number(link.deliveredFrames), interval(link.latencyMs), interval(link.throughputMbps), interval(link.utilization, percent)])),
  ] : [];
  return [
    element('h3', 'Simulation estimates'),
    element('p', 'Intervals in parentheses are approximate 95% intervals across replications. Deadline fractions divide passing requests by all eligible arrivals. Sampled minima and maxima describe the runs. Range is maximum minus minimum. Timing variation is also shown as population standard deviation.'),
    ...workloadTables(simulated.workloads),
    ...network,
    element('p', 'Readiness measures structural reachability through hosts that are up. Mission reliability estimates the chance of remaining ready through the run. Time to first failure is limited to the horizon. The mean outage length uses completed outages.'),
    table('Simulated host metrics', ['Host', 'Mean observed availability', 'Mean lane utilization', 'Mean energy over run (J)', 'Mean energy in observation window (J)'],
      simulated.hosts.map(host => [host.id, interval(host.availability, percent), interval(host.utilization, percent), interval(host.energyJ), interval(host.observedWindowEnergyJ)])),
    table('Simulated instance execution', ['Instance', 'Completed services', ...observedDurationColumns],
      simulated.instances.map(instance => [instance.id, number(instance.execution.n), ...observedDurations(instance.execution)])),
    table('Simulated admission and interruptions', ['Instance', 'Rejected arrivals', 'Aborted jobs'],
      simulated.instances.map(instance => [instance.id, number(instance.rejected), number(instance.aborted)])),
  ];
}

function traceValue(value) {
  if (value == null) return '—';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function definitionButtons(event, context) {
  const ids = context.definitionIds?.(event) ?? [];
  const links = element('div', null, 'studio-actions');
  const phases = { 'Connector delivery': 'async', 'Connector request': 'call', 'Connector return': 'return', Admitted: 'async' };
  const kind = phases[event.event];
  const target = kind && context.messageLocation?.({ connection: event.definition, to: event.subject, kind });
  if (target) {
    const button = element('button', `Show ${event.definition.startsWith('connector-instance:') ? 'attachment' : 'connection'} for ${event.subject}`);
    button.type = 'button';
    button.addEventListener('click', () => context.showDiagramLocation(target, { returnTo: button }));
    links.append(button);
  }
  if (context.openDefinition) for (const id of ids) {
    const button = element('button', `Open definition ${id}`);
    button.type = 'button';
    button.addEventListener('click', () => context.openDefinition(id));
    links.append(button);
  }
  return links.childElementCount ? links : '—';
}

const evidenceLabels = {
  id: 'Destination', eligible: 'Eligible', queueLength: 'Reported queue length', weight: 'Weight',
  admissible: 'Admissible now', load: 'Observed load', observation: 'Telemetry observation',
  kind: 'Kind', measuredAtMs: 'Measured at (ms)', ageMs: 'Age (ms)', op: 'Operation',
  result: 'Resulting candidates', count: 'Count', endpoints: 'Destinations in order', field: 'Filter field',
  cursor: 'Cursor', previous: 'Previous destination', by: 'Scoring field', evaluatedCount: 'Evaluated count',
  scores: 'Scores', value: 'Value', order: 'Decision order', draw: 'Random draw', weighted: 'Weighted draw',
};

function evidenceValue(value) {
  if (value == null) return 'Unavailable';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function appendEvidence(container, value) {
  if (Array.isArray(value) && value.length) {
    const list = element('ol');
    for (const entry of value) {
      const item = element('li');
      appendEvidence(item, entry);
      list.append(item);
    }
    container.append(list);
  } else if (value && typeof value === 'object' && !Array.isArray(value)) {
    const list = element('dl');
    for (const [field, entry] of Object.entries(value)) {
      const description = element('dd');
      appendEvidence(description, entry);
      list.append(element('dt', evidenceLabels[field] ?? field), description);
    }
    container.append(list);
  } else {
    container.textContent = Array.isArray(value) ? 'None' : evidenceValue(value);
  }
}

function traceOutcomes(event) {
  return (event.observations ?? []).map(({ id, duplicate }) => duplicate ? `Milestone ${id} (duplicate)` : `Milestone ${id}`);
}

function traceDetail(event) {
  if (event.observations?.length) return [traceValue(event.detail), ...traceOutcomes(event)].join(' · ');
  if (!event.routing) return traceValue(event.detail);
  const detail = element('div');
  detail.append(element('p', traceValue(event.detail)));
  const details = element('details', null, 'studio-routing-evidence');
  const body = element('div');
  details.append(element('summary', 'Routing decision evidence'), body);
  details.addEventListener('toggle', () => {
    if (!details.open || body.hasChildNodes()) return;
    const { selected, candidateCount, candidates, selectedCandidate, steps } = event.routing;
    const summary = element('dl');
    summary.append(
      element('dt', 'Selected destination'), element('dd', selected ?? 'None'),
      element('dt', 'Candidate count'), element('dd', String(candidateCount)),
    );
    body.append(summary);
    if (candidates.length < candidateCount) body.append(element('p', `Candidate records shown: ${candidates.length}.`));
    const candidateRecords = element('div');
    appendEvidence(candidateRecords, candidates);
    body.append(element('p', 'Candidate inputs'), candidateRecords);
    if (selectedCandidate && !candidates.some(candidate => candidate.id === selectedCandidate.id)) {
      const choice = element('div');
      appendEvidence(choice, selectedCandidate);
      body.append(element('p', 'Selected candidate inputs'), choice);
    }
    const stepRecords = element('div');
    appendEvidence(stepRecords, steps);
    body.append(element('p', 'Policy steps'), stepRecords);
  });
  detail.append(details);
  return detail;
}

function traceView(result, context) {
  const details = element('details', null, 'studio-trace');
  details.append(element('summary', 'View first replication trace'));
  if (result.traceTruncated) details.append(element('p', 'Trace shortened to the first recorded events. The measurements include the full simulation.'));
  if (!result.trace.length) {
    details.append(element('p', 'No events were recorded during the first replication.'));
    return details;
  }

  const filters = element('div', null, 'studio-actions');
  const request = element('select');
  const all = element('option', 'All requests');
  all.value = '';
  request.append(all);
  const requestIds = new Set(result.trace.map(event => event.request).filter(id => id != null));
  for (const id of requestIds) request.append(element('option', id));
  if (requestIds.size) filters.append(wrapField('Original request', request).wrapper);

  const milestones = element('input');
  milestones.type = 'checkbox';
  if (result.simulated.workloads.some(workload => workload.observations?.length)) {
    const milestoneLabel = element('label');
    milestoneLabel.append(milestones, ' Offers and milestones only');
    filters.append(milestoneLabel);
  }

  const entries = element('div');
  function renderEntries() {
    const matches = result.trace.filter(event =>
      (!request.value || event.request === request.value) &&
      (!milestones.checked || event.event === 'Arrival' || event.observations?.length));
    if (!matches.length) {
      entries.replaceChildren(element('p', 'No recorded events match these filters.'));
      return;
    }
    const columns = ['Time (ms)', 'Event', 'Subject', 'Request'];
    columns.push(...(milestones.checked ? ['Milestone'] : ['Invocation', 'Parent invocation', 'Status', 'Detail', 'Inspect']));
    const rows = matches.map(event => {
      const row = [number(event.timeMs), traceValue(event.event), traceValue(event.subject), traceValue(event.request)];
      if (milestones.checked) return [...row, traceOutcomes(event).join(' · ') || '—'];
      return [...row,
        traceValue(event.invocation), traceValue(event.parentInvocation), traceValue(event.status),
        traceDetail(event), definitionButtons(event, context),
      ];
    });
    entries.replaceChildren(table('First replication trace', columns, rows));
  }
  filters.addEventListener('change', renderEntries);
  if (filters.childElementCount) details.append(filters);
  details.append(entries);
  renderEntries();
  return details;
}

export function renderStudioResults(container, result, context = {}) {
  if (!result) {
    container.replaceChildren(element('p', 'Run the current design to see exact calculations, simulation estimates, and the event trace.'));
    return;
  }
  const styles = [element('h3', 'Style conformance')];
  if (result.styles?.length) {
    styles.push(table('Style diagnostics', ['Claim', 'Profile', 'Rule', 'Connector or instance', 'Explanation'],
      result.styles.map(issue => [issue.claimId, issue.profile, issue.ruleId, issue.connectorId ?? issue.instanceId ?? '—', issue.message])));
  } else {
    styles.push(element('p', 'No style diagnostics were reported.'));
  }
  const notes = [];
  if (context.advisories?.length) {
    const findings = element('div');
    mountStudioProblems(findings, context.showDiagramLocation)(context.advisories);
    notes.push(element('h3', 'Run checks'), findings);
  }
  const sequences = result.executionSequences && renderExecutionSequences(result.executionSequences, result.experiment.seed, context);
  const outcomes = workloadOutcomes(result.simulated.workloads, sequences?.workloadExecutions, context.workloadDefinitions);
  container.replaceChildren(outcomes, ...notes, overview(result),
    ...(sequences ? [sequences.section] : []), ...milestoneAnalysis(result.simulated.workloads),
    ...exactAnalysis(result.exact), ...simulatedAnalysis(result.simulated), ...styles, traceView(result, context));
}

function connectorSummary({ reference, type, kind, attachments, settings }) {
  const arms = attachments.map(arm => {
    const path = arm.direction === 'input' ? `${arm.authoredEndpoint} to ${arm.role}` : `${arm.role} to ${arm.authoredEndpoint}`;
    return arm.match === undefined ? path : `${path} (match ${arm.match})`;
  });
  const label = namedConnectorProtocols[kind].label;
  const timing = settings.replyDelayMs === undefined ? `${number(settings.delayMs)} ms`
    : `${number(settings.delayMs)} ms request, ${number(settings.replyDelayMs)} ms reply`;
  return [`${reference} : ${type} (${label}, ${timing})`, ...arms].join(' · ');
}

export function renderStudioPrintSummary(container, { model, occurrences, assemblySourceMap, namedConnectors = [] }) {
  const headings = element('h2', model.title);
  const list = element('dl');
  const members = new Map(model.instances.map(instance => [instance.id, instance]));
  const types = new Map(model.types.map(type => [type.id, type]));
  const reference = id => assemblySourceMap.instances[id]?.reference ?? id;
  const address = value => {
    const [id, port] = value.split('.');
    return `${reference(id)}.${port}`;
  };
  const entries = [
    ['Component types', model.types.map(type => type.id).join(', ')],
    ['Deployment', model.hosts.map(host => {
      const allocation = model.instances.filter(instance => instance.host === host.id)
        .map(instance => `${reference(instance.id)} : ${instance.type}`).join(', ');
      return `${host.id} (${host.slots} ${host.slots === 1 ? 'lane' : 'lanes'})${allocation ? ` — ${allocation}` : ''}`;
    })],
    ['Assembly occurrences', occurrences.map(occurrence => `${occurrence.id} : ${occurrence.definition}`)],
    ['Connections', model.connections.map(connection => {
      const [source, port] = connection.from.split('.');
      const event = types.get(members.get(source).type).outputs.find(output => output.id === port).event;
      return `${address(connection.from)} to ${address(connection.to)} (${event}, ${connection.mode}, ${number(connection.delayMs)} ms)`;
    })],
    ...(namedConnectors.length ? [['Named connectors', namedConnectors.map(connectorSummary)]] : []),
    ...(model.networkLinks ? [['Device network', model.networkLinks.map(link =>
      `${link.id} · ${link.from} ${link.bidirectional ? '↔' : '→'} ${link.to} · ${number(link.latencyMs)} ms propagation · ${number(link.bandwidthMbps)} Mbps`,
    )]] : []),
    ['Workloads', model.workloads.map(workload => `${workload.id} from ${address(workload.target)} to ${address(workload.completion)} (${workload.schedule})`)],
    ['Experiment', `${number(model.experiment.horizonMs)} ms, ${number(model.experiment.replications)} replications, seed ${number(model.experiment.seed)}`],
  ];
  for (const [label, value] of entries) {
    const data = element('dd');
    if (Array.isArray(value) && value.length) {
      const records = element('ul');
      records.append(...value.map(item => element('li', item)));
      data.append(records);
    } else {
      data.textContent = typeof value === 'string' && value ? value : 'None';
    }
    list.append(element('dt', label), data);
  }
  container.replaceChildren(headings, list);
}
