import { connectorLabel } from './analysis.mjs';
import { wrapField } from './editor-forms.mjs';
import { renderExecutionSequences } from './editor-sequences.mjs';
import { element, interval, number, percent, table, wholeNames } from './editor-result-format.mjs';
import { renderResultSummary } from './editor-results-summary.mjs';
import { withArticle } from './event-type-edits.mjs';
import { schedulingLabels } from './scheduling-labels.mjs';

export { number, percent, table };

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
  // A milestone that counts one event type only names it; without one, the table is as before.
  const scope = rows.some(({ milestone }) => milestone.event)
    ? [milestoneScope[0], ['Event type', milestone => milestone.event ?? 'Any'], ...milestoneScope.slice(1)] : milestoneScope;
  return [element('h3', 'Output milestones'), milestoneExplanations(),
    milestoneTable('Observed output milestones', rows, milestoneOutcomes),
    milestoneTable('Milestone observation details', rows, scope),
    table('Output milestone latency', ['Workload and milestone', 'Observations', ...observedDurationColumns],
      rows.map(({ label, milestone }) => [label, number(milestone.latency.n), ...observedDurations(milestone.latency)])),
    ...(bins.length ? [distributions] : []),
  ];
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

/** `outages`: the hosts' outages at a set time in the first run, which the exact laws leave out. */
function exactAnalysis(exact, outages, crashes) {
  const contents = [element('h3', 'Exact model calculations')];
  if (exact.handlers.length) {
    // The event type guard is a column only when a rule has one.
    const typed = exact.handlers.some(handler => handler.event);
    const guard = handler => [handler.state ?? 'Any state', handler.requestClass ?? 'Any class', ...(typed ? [handler.event ?? 'Any type'] : [])];
    contents.push(table('Exact handler durations', ['Component input', 'Guard state', 'Request class', ...(typed ? ['Event type'] : []), ...durationColumns, 'Variance (ms²)'],
      exact.handlers.map(handler => [`${handler.type}.${handler.input}`, ...guard(handler), ...durations(handler), number(handler.varianceMs2)])));
  }
  if (exact.hosts.length) {
    contents.push(table('Exact host reliability', ['Host', 'Long-run availability', 'Mean time to failure (ms)', 'Mean time to repair (ms)', 'Survival through horizon'],
      exact.hosts.map(host => [host.id, percent(host.availability), number(host.mttfMs), number(host.mttrMs), percent(host.survival)])));
  }
  if (outages?.length) contents.push(element('p', 'The exact laws leave out outages at a set time; the simulated results include them.'));
  if (crashes?.length) contents.push(element('p', 'The exact laws leave out crashes at a set time; the simulated results include them.'));
  if (exact.services?.length) {
    const statuses = { calculated: 'Calculated', 'exceeds-state-limit': 'Exceeds state limit', 'numerically-ill-conditioned': 'Numerically ill-conditioned',
      'covers-host-failures-only': 'Unavailable: exact laws cover host failures only',
      'warm-spare': 'Unavailable: exact laws do not cover a warm spare’s takeover' };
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
  contents.push(...eventTypeTables(workloads));
  const assertions = workloads.flatMap(usage => (usage.assertions ?? []).map(assertion => [
    usage.id, assertion.output, number(assertion.count), assertion.withinMs == null ? 'Through horizon' : number(assertion.withinMs),
    number(assertion.observed), number(assertion.passed), number(assertion.failed), number(assertion.censored),
  ]));
  if (assertions.length) {
    contents.push(table('Output assertions', ['Workload', 'Output', 'Expected per request', 'Deadline (ms)', 'Emissions observed', 'Passed', 'Failed', 'Censored'], assertions));
  }
  return contents;
}

/** The workloads whose arrivals are a mix of event types, one row per type; and the requests a completion type excluded. */
function eventTypeTables(workloads) {
  const types = workloads.flatMap(usage => (usage.byEvent ?? []).map(row => ({ label: `${usage.id} · ${row.event}`, row })));
  const excluded = workloads.flatMap(usage => (usage.excludedCompletions ?? []).map(({ event, requests }) => [usage.id, event, number(requests)]));
  return [
    ...(types.length ? [
      wholeNames(table('Workload results by event type', ['Workload and event type', 'Arrivals', 'Observed', 'Lost', 'Still in the system', 'Eligible arrivals', 'On time', 'On-time fraction'],
        types.map(({ label, row }) => [label, number(row.arrivals), number(row.observed), number(row.lost), number(row.pending), number(row.eligible), number(row.onTime), interval(row.deadlineProbability, percent)]))),
      wholeNames(table('Observed latency by event type', ['Workload and event type', 'Observations', ...observedDurationColumns],
        types.map(({ label, row }) => [label, number(row.latency.n), ...observedDurations(row.latency)]))),
    ] : []),
    ...(excluded.length ? [table('Requests not completed by the completion type', ['Workload', 'First type sent at the completion output', 'Requests'], excluded)] : []),
  ];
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
    hostTable(simulated.hosts),
    table('Simulated instance execution', ['Instance', 'Completed services', ...observedDurationColumns],
      simulated.instances.map(instance => [instance.id, number(instance.execution.n), ...observedDurations(instance.execution)])),
    table('Simulated instance waiting', ['Instance', 'Jobs started', ...observedDurationColumns],
      simulated.instances.map(instance => [instance.id, number(instance.waiting.n), ...observedDurations(instance.waiting)])),
    table('Simulated admission and interruptions', ['Instance', 'Rejected arrivals', 'Aborted jobs'],
      simulated.instances.map(instance => [instance.id, number(instance.rejected), number(instance.aborted)])),
    table('Rejected arrivals by cause', ['Instance', 'Queue full', 'Host down', 'Component down', 'No matching handler'],
      simulated.instances.map(({ id, rejectedBy }) => [id, number(rejectedBy.queueFull), number(rejectedBy.hostDown), number(rejectedBy.componentDown), number(rejectedBy.noHandler)])),
    ...connectorTable(simulated.connectors),
  ];
}

/**
 * Simulated host metrics. A host that does not schedule first come, first served reports its policy and how many jobs
 * it started ahead of an earlier arrival; those columns appear only when some host does.
 */
function hostTable(hosts) {
  const scheduled = hosts.some(host => host.scheduling !== undefined);
  const columns = ['Host', 'Mean observed availability', 'Mean lane utilization', 'Mean energy over run (J)', 'Mean energy in observation window (J)'];
  return table('Simulated host metrics', scheduled ? [...columns, 'Scheduling', 'Started ahead of an earlier arrival'] : columns,
    hosts.map(host => [
      host.id, interval(host.availability, percent), interval(host.utilization, percent), interval(host.energyJ), interval(host.observedWindowEnergyJ),
      ...(scheduled ? [schedulingLabels[host.scheduling ?? 'arrival'], number(host.reordered ?? 0)] : []),
    ]));
}

function connectorTable(connectors) {
  if (!connectors.length) return [];
  return [table('Simulated connectors', ['Connector', 'Delivered', 'Dropped', 'Mean time in connector (ms)'],
    connectors.map(connector => [connector.id, number(connector.delivered), number(connector.dropped),
      connector.transit ? number(connector.transit.meanMs) : 'Not buffered']))];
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

// Whether "All measurements" is open, per Results container: it survives a rerun within the page.
const measurementsOpen = new WeakMap();

function allMeasurements(container, contents) {
  const details = element('details', null, 'studio-all-measurements');
  details.dataset.studioAllMeasurements = '';
  details.open = measurementsOpen.get(container) ?? false;
  details.append(element('summary', 'All measurements'), ...contents);
  details.addEventListener('toggle', () => measurementsOpen.set(container, details.open));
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
  const sequences = result.executionSequences && renderExecutionSequences(result.executionSequences, result.experiment.seed, context);
  const summary = renderResultSummary(result, { ...context, workloadExecutions: sequences?.workloadExecutions });
  const measurements = allMeasurements(container, [overview(result), ...milestoneAnalysis(result.simulated.workloads),
    ...exactAnalysis(result.exact, result.availabilityTimeline?.outages, result.availabilityTimeline?.crashes), ...simulatedAnalysis(result.simulated), ...styles]);
  measurements.dataset.studioResultSection = 'measurements';
  const trace = traceView(result, context);
  trace.dataset.studioResultSection = 'trace';
  if (sequences) sequences.section.dataset.studioResultSection = 'sequences';
  container.replaceChildren(...summary, ...(sequences ? [sequences.section] : []), measurements, trace);
}

function connectorSummary({ reference, type, kind, attachments, elements }) {
  const arms = attachments.map(arm => {
    const path = arm.direction === 'input' ? `${arm.authoredEndpoint} to ${arm.role}` : `${arm.role} to ${arm.authoredEndpoint}`;
    return arm.match === undefined ? path : `${path} (match ${arm.match})`;
  });
  const label = connectorLabel({ kind, elements });
  // Every connector has a Transfer element; only call–return has Reply, with its own delay for the way back.
  const transfer = elements.find(part => part.element === 'transfer');
  const reply = elements.find(part => part.element === 'reply');
  const timing = reply ? `${number(transfer.delayMs)} ms request, ${number(reply.replyDelayMs)} ms reply`
    : `${number(transfer.delayMs)} ms`;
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
    // The hierarchy, as Components draws it: each declared type with its parents.
    ...(model.eventTypes?.length ? [['Event types', model.eventTypes.map(({ id, parents }) =>
      (parents.length ? `${id} is ${parents.map(withArticle).join(' and ')}` : id))]] : []),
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
