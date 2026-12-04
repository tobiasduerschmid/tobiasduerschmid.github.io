// The top of Results: evidence before interpretation. Workload outcomes, the baseline controls, run checks,
// where the time goes, availability, ranked findings, and the limits of the evidence. The numbers and sentences come from
// result-findings.mjs; this module only renders them.
import { renderAvailabilitySection } from './editor-availability.mjs';
import { mountStudioProblems } from './editor-problems.mjs';
import { element, number, table } from './editor-result-format.mjs';
import { onTimePercent } from './workload-summary.mjs';
import { baselineDeltas, hostRows, resultFindings, stressedModel, timeRows, workloadOutcome } from './result-findings.mjs';

const grouped = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const rateFormat = new Intl.NumberFormat('en', { maximumSignificantDigits: 3 });
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const ms = value => (isNumber(value) ? `${grouped.format(value)} ms` : 'Unavailable');
const share = value => (isNumber(value) ? `${Math.round(value * 100)}%` : 'Unavailable');
const rate = value => (isNumber(value) ? `${rateFormat.format(value)} requests/s` : 'Unavailable');

const kindWords = { risk: 'Risk', tradeoff: 'Tradeoff point', sensitivity: 'Sensitivity point', nonrisk: 'Nonrisk', note: 'Note' };
const levelWords = { met: 'Deadline met', missed: 'Deadline missed', 'no-miss': 'No miss observed', undecided: 'Undecided', unknown: 'No verdict' };
const stressWords = { heading: 'With 20% more arrivals', before: 'as tested', after: 'with 20% more arrivals' };
const causeWords = { queueFull: 'queue full', hostDown: 'host down', noHandler: 'no matching handler', componentDown: 'component down' };

function section(id, title, className) {
  const node = element('section', null, className);
  const heading = element('h3', title);
  heading.id = id;
  node.setAttribute('aria-labelledby', id);
  node.append(heading);
  return node;
}

/** A bar of latency against the deadline, with the same numbers as text beside it. */
function latencyBar({ typicalMs, withinMs, worstMs, deadlineMs }) {
  if (!isNumber(typicalMs)) return [element('p', 'Latency is unavailable: no request was observed.', 'studio-help')];
  const scale = Math.max(deadlineMs ?? 0, worstMs ?? 0, typicalMs) || 1;
  const bar = element('div', null, 'studio-latency');
  bar.setAttribute('role', 'img');
  // Below 20 completed requests the 95th percentile is unavailable, and the line leaves it out.
  const readings = [['mean', typicalMs], ...(isNumber(withinMs) ? [['95% within', withinMs]] : []), ['worst', worstMs]]
    .map(([name, value]) => `${name} ${ms(value)}`);
  bar.setAttribute('aria-label', `Latency against the ${ms(deadlineMs)} deadline: ${readings.join(', ')}.`);
  const marks = [['typical', typicalMs], ['within', withinMs], ['worst', worstMs], ['deadline', deadlineMs]];
  for (const [name, value] of marks) {
    if (!isNumber(value)) continue;
    const mark = element('span', null, `studio-latency-${name}`);
    mark.style.setProperty('--studio-position', `${(100 * value) / scale}%`);
    bar.append(mark);
  }
  const line = [...readings, `deadline ${ms(deadlineMs)}`].join(' · ');
  const label = element('p', `${line[0].toUpperCase()}${line.slice(1)}`, 'studio-latency-label');
  return [bar, label];
}

function metricList(entries) {
  const list = element('dl', null, 'studio-outcome-metrics');
  for (const [name, value] of entries) {
    const metric = element('div');
    metric.append(element('dt', name), element('dd', value));
    list.append(metric);
  }
  return list;
}

/** Each headline number before and after, in the given words ("before" and "now" for a baseline). */
function comparisonList(delta, labelId, words = { before: 'before', after: 'now' }) {
  const list = element('ul', null, 'studio-baseline-comparison');
  list.setAttribute('aria-labelledby', labelId);
  const lines = [
    ['On time', delta.onTimeShare, share],
    ['Mean latency', delta.typicalMs, ms],
    ['95% within', delta.withinMs, ms],
    ['Completed', delta.completedPerSecond, rate],
  ];
  for (const [label, { before, after }, format] of lines) list.append(element('li', `${label}: ${format(before)} ${words.before}, ${format(after)} ${words.after}`));
  return list;
}

function outcomeCard(workload, outcome, definition, index, context, delta) {
  const card = element('article', null, `studio-outcome-card is-${outcome.level}`);
  const label = element('h4', workload.id);
  label.id = `architecture-studio-outcome-${index}`;
  card.setAttribute('aria-labelledby', label.id);
  const observed = element('p', `${number(workload.observed)} of ${number(workload.arrivals)} observed`, 'studio-outcome-count');
  if (definition) observed.append(` at ${definition.completion}`);
  const failed = (workload.assertions ?? []).reduce((count, check) => count + check.failed, 0);
  const deadline = definition ? ` · ${number(definition.deadlineMs)} ms deadline` : '';
  const target = definition && onTimePercent(definition) < 100 ? ` · target ${number(onTimePercent(definition))}%` : '';
  const metrics = [
    ['On time', workload.eligible ? `${number(workload.onTime)} of ${number(workload.eligible)} eligible${deadline}${target}` : 'No eligible arrivals'],
    ['Throughput', `${rate(outcome.completedPerSecond)} completed of ${rate(outcome.offeredPerSecond)} offered`],
    ['Failed output checks', workload.assertions?.length ? number(failed) : 'None configured'],
  ];
  if (workload.unobserved) metrics.push(['Unobserved at run end', number(workload.unobserved)]);
  if (workload.rightCensored) metrics.push(['Arrivals without their full deadline window', number(workload.rightCensored)]);
  card.append(label, element('p', levelWords[outcome.level], 'studio-outcome-level'), element('p', outcome.headline, 'studio-outcome-headline'));
  if (outcome.note) card.append(element('p', outcome.note, 'studio-outcome-note'));
  card.append(observed, ...latencyBar(outcome.latency), metricList(metrics));
  if (workload.observations?.length) {
    const milestones = element('ul', null, 'studio-outcome-milestones');
    milestones.setAttribute('aria-label', 'Output milestones');
    for (const observation of workload.observations) {
      const result = !observation.applicable ? 'Not applicable' : observation.eligible
        ? `${number(observation.onTime)} of ${number(observation.eligible)} on time (${number(observation.deadlineMs)} ms deadline)`
        : 'No eligible arrivals';
      const item = element('li');
      item.append(element('strong', observation.id), ` · ${result}`);
      milestones.append(item);
    }
    card.append(milestones);
  }
  if (delta) {
    const heading = element('p', 'Compared with baseline', 'studio-baseline-heading');
    heading.id = `architecture-studio-outcome-${index}-baseline`;
    const comparison = element('div', null, 'studio-baseline-block');
    comparison.append(heading, comparisonList(delta, heading.id));
    card.append(comparison);
  }
  const open = context.workloadExecutions?.get(workload.id);
  if (open) {
    const action = element('button', 'View execution', 'studio-view-execution');
    action.type = 'button';
    action.setAttribute('aria-label', `View execution for ${workload.id}`);
    action.addEventListener('click', open);
    card.append(action);
  } else if (workload.arrivals) {
    card.append(element('p', 'No retained executions for this workload.', 'studio-help'));
  }
  return card;
}

/** The outcome of every simulated workload, judged with the run's randomness and run count. */
function outcomesOf(result, definitions) {
  const run = { stochastic: result.stochastic, runs: result.experiment.replications };
  return result.simulated.workloads.map(workload => workloadOutcome(workload, definitions.get(workload.id), run));
}

function outcomeSection(result, outcomes, context) {
  const node = section('architecture-studio-workload-outcomes', 'Workload outcomes', 'studio-workload-outcomes');
  const cards = element('div', null, 'studio-outcome-cards');
  const definitions = new Map((context.model?.workloads ?? context.workloadDefinitions ?? []).map(workload => [workload.id, workload]));
  const deltas = new Map(context.baseline ? baselineDeltas(outcomes, context.baseline.outcomes).map(delta => [delta.id, delta]) : []);
  result.simulated.workloads.forEach((workload, index) => {
    cards.append(outcomeCard(workload, outcomes[index], definitions.get(workload.id), index, context, deltas.get(workload.id)));
  });
  node.append(cards);
  return node;
}

/** Keep as baseline holds this run's outcomes for later runs of the same design; Clear baseline drops them. */
function baselineControls(outcomes, context, outcomeNode) {
  const controls = element('div', null, 'studio-baseline studio-actions');
  const keep = element('button', 'Keep as baseline');
  const clear = element('button', 'Clear baseline');
  keep.type = clear.type = 'button';
  const status = element('p', context.baseline ? `Compared with the baseline kept from ${context.baseline.title}.` : '', 'studio-baseline-status');
  status.setAttribute('role', 'status');
  clear.hidden = !context.baseline;
  const dropComparisons = () => { for (const block of outcomeNode.querySelectorAll('.studio-baseline-block')) block.remove(); };
  keep.addEventListener('click', () => {
    context.keepBaseline?.(outcomes);
    dropComparisons();
    clear.hidden = false;
    status.textContent = 'Baseline kept. Change the design and run it again to compare.';
  });
  clear.addEventListener('click', () => {
    context.clearBaseline?.();
    dropComparisons();
    clear.hidden = true;
    keep.focus();
    status.textContent = 'Baseline cleared.';
  });
  controls.append(keep, clear, status);
  return controls;
}

function runChecks(context) {
  if (!context.advisories?.length) return [];
  const findings = element('div');
  mountStudioProblems(findings, context.showDiagramLocation)(context.advisories);
  return [element('h3', 'Run checks'), findings];
}

function rejectionText(row) {
  if (!row.rejected) return '0';
  if (!row.rejectedBy) return `${number(row.rejected)} lost`;
  const causes = Object.entries(row.rejectedBy).filter(([, count]) => count > 0)
    .map(([cause, count]) => `${causeWords[cause]} ${number(count)}`);
  return `${number(row.rejected)} (${causes.join(', ')})`;
}

function utilizationCell(utilization) {
  const cell = element('span', null, 'studio-utilization');
  if (!isNumber(utilization)) {
    cell.textContent = 'Unavailable';
    return cell;
  }
  const meter = element('span', null, 'studio-meter');
  meter.setAttribute('aria-hidden', 'true');
  const fill = element('span');
  fill.style.setProperty('--studio-share', `${Math.min(100, utilization * 100)}%`);
  meter.append(fill);
  cell.append(meter, element('span', `${share(utilization)} busy`));
  return cell;
}

const tableMs = value => (isNumber(value) ? grouped.format(value) : 'Unavailable');

function elementName(row) {
  if (row.kind === 'connector') return `${row.id} (connector)`;
  return row.replicas > 1 ? `${row.id} (${row.replicas} replicas)` : row.id;
}

function timeSection(result, context) {
  const node = section('architecture-studio-where-time-goes', 'Where the time goes', 'studio-result-section');
  node.append(element('p', 'A request’s latency is waiting, processing, time blocked in calls, time in connectors, and time on the network. Waiting runs from admission to the start of processing; a caller is blocked while it waits for a reply or for a connector to accept its item. Rows with the longest waits come first; replicas are added onto the component they copy.', 'studio-help'));
  const rows = timeRows(result, context.inspection);
  const work = rows.filter(row => row.kind !== 'link').map(row => [
    elementName(row),
    number(row.completed),
    row.waitingMs === null && row.kind === 'connector' ? 'Not buffered' : tableMs(row.waitingMs),
    row.kind === 'component' ? tableMs(row.processingMs) : 'Not applicable',
    row.kind === 'component' ? tableMs(row.blockedMs) : 'Not applicable',
    rejectionText(row),
  ]);
  node.append(table('Components and connectors',
    ['Element', 'Completed', 'Mean waiting (ms)', 'Mean processing (ms)', 'Mean blocked in calls (ms)', 'Rejected or lost'], work));
  const links = rows.filter(row => row.kind === 'link');
  if (links.length) {
    node.append(table('Network link transfer', ['Link and direction', 'Frames delivered', 'Mean transfer (ms)'],
      links.map(row => [row.id, number(row.completed), row.completed ? tableMs(row.transferMs) : 'No frames'])));
  }
  node.append(table('Host utilization', ['Host', 'Utilization', 'Availability in this run', 'Long-run availability'],
    hostRows(result).map(host => [host.id, utilizationCell(host.utilization), share(host.availability), share(host.longRunAvailability)])));
  return node;
}

function findingItem(finding, index, context) {
  const item = element('li', null, `studio-finding is-${finding.kind}`);
  const statement = element('p', null, 'studio-finding-text');
  const text = element('span', finding.text);
  text.id = `architecture-studio-finding-${index}`;
  statement.append(element('strong', kindWords[finding.kind], 'studio-finding-kind'), ' ', text);
  item.append(statement, element('p', finding.why, 'studio-finding-why'));
  if (finding.tradeoff) item.append(element('p', finding.tradeoff, 'studio-finding-tradeoff'));
  const actions = element('div', null, 'studio-actions');
  const action = (label, perform) => {
    const button = element('button', label);
    button.type = 'button';
    button.setAttribute('aria-describedby', text.id);
    button.addEventListener('click', () => perform(button));
    actions.append(button);
  };
  if (finding.target && context.showOnDiagram) action('Show on diagram', button => context.showOnDiagram(finding.target, button));
  if (finding.remedy && context.applyRemedy) action(finding.remedy.label, button => context.applyRemedy(finding.remedy, button));
  if (actions.childElementCount) item.append(actions);
  return item;
}

/**
 * Test sensitivity: run a copy of the design with 20% more arrivals through the same analysis and show each
 * outcome next to the tested one. Nothing is saved; the comparison goes with the results when they go stale.
 */
function sensitivityTest(outcomes, definitions, context) {
  const block = element('div', null, 'studio-sensitivity');
  const run = element('button', 'Test sensitivity');
  run.type = 'button';
  const status = element('p', '', 'studio-sensitivity-status');
  status.setAttribute('role', 'status');
  const comparison = element('div', null, 'studio-sensitivity-result');
  const help = element('p', 'Reruns this design with 20% more arrivals, without changing it, to show how sensitive each outcome is.', 'studio-help');
  run.addEventListener('click', () => {
    comparison.replaceChildren();
    status.textContent = 'Running with 20% more arrivals…';
    const started = context.testSensitivity(stressedModel(context.model), stressed => {
      const deltas = baselineDeltas(outcomesOf(stressed, definitions), outcomes);
      const heading = element('h4', stressWords.heading);
      heading.id = 'architecture-studio-sensitivity-heading';
      comparison.append(heading);
      deltas.forEach((delta, index) => {
        const label = element('p', delta.id, 'studio-baseline-heading');
        label.id = `architecture-studio-sensitivity-${index}`;
        comparison.append(label, comparisonList(delta, label.id, stressWords));
      });
      status.textContent = 'Sensitivity test complete. The outcomes with 20% more arrivals are listed below the button.';
    });
    if (!started) status.textContent = '';
  });
  const actions = element('div', null, 'studio-actions');
  actions.append(run);
  block.append(help, actions, status, comparison);
  return block;
}

function findingSection(result, outcomes, definitions, context) {
  const node = section('architecture-studio-findings', 'Risks and nonrisks', 'studio-result-section');
  const findings = context.model && context.inspection ? resultFindings(context.model, context.inspection, result) : [];
  if (findings.length) {
    const list = element('ul', null, 'studio-findings');
    list.setAttribute('aria-labelledby', 'architecture-studio-findings');
    findings.forEach((finding, index) => list.append(findingItem(finding, index, context)));
    node.append(list);
  } else {
    node.append(element('p', 'No risk, sensitivity point, or nonrisk was found in this run.'));
  }
  if (context.testSensitivity && context.model && outcomes.length) node.append(sensitivityTest(outcomes, definitions, context));
  return node;
}

function limitsSection() {
  const node = section('architecture-studio-evidence-limits', 'Limits of the evidence', 'studio-result-section');
  node.append(element('p', 'These estimates are only as good as the modeled assumptions: service times, arrival patterns, failure rates, and placement. A passing run describes the tested workload only, so a different rate, mix, or duration can behave differently. The measurements cover the simulated time from an empty start, so they are not long-run averages.'));
  return node;
}

/**
 * Render the result summary. `context` carries the existing Results fields plus `model`, `inspection`,
 * `baseline` ({ title, outcomes } or undefined), `keepBaseline(outcomes)`, `clearBaseline()`,
 * `showOnDiagram(target, trigger)`, `applyRemedy(remedy, trigger)`, `workloadExecutions`, and
 * `testSensitivity(model, onResult)`, which analyzes a variant of the design and returns whether it started.
 */
export function renderResultSummary(result, context = {}) {
  const definitions = new Map((context.model?.workloads ?? context.workloadDefinitions ?? []).map(workload => [workload.id, workload]));
  const outcomes = outcomesOf(result, definitions);
  const outcomeNode = outcomeSection(result, outcomes, context);
  const time = context.inspection ? [timeSection(result, context), ...renderAvailabilitySection(result, context)] : [];
  return [outcomeNode, baselineControls(outcomes, context, outcomeNode), ...runChecks(context), ...time,
    findingSection(result, outcomes, definitions, context), limitsSection()];
}
