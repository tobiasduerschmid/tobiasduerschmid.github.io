// Read a simulation result as evidence: one outcome per workload, where the time goes, and findings in
// the evaluation vocabulary (risk, tradeoff point, sensitivity point, nonrisk). Pure: a model, its
// inspection and a result in, plain data out. Every rule holds for any arrival pattern, and no finding
// claims more than the run shows: a run with randomness is judged by its confidence interval, never by
// the absence of a miss.
import { connectorInstanceNode } from './diagram-connectors.mjs';
import { networkLinkId } from './diagram-network.mjs';
import { onTimePercent, rateLine } from './workload-summary.mjs';

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const precise = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const small = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 });
const twoPlaces = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const seconds = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const targetFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** Shares computed from sums of fractions can miss an exact target by rounding error. */
const TOLERANCE = 1e-9;
/** Below this many completed requests the 95th percentile is the slowest request, not a percentile. */
const PERCENTILE_MINIMUM = 20;
/** The most runs an experiment accepts (model validation of `experiment.replications`). */
const MAXIMUM_RUNS = 200;
/** Stop following blocked time after this many calls, so a long or cyclic chain cannot loop. */
const MAXIMUM_TRACE = 8;

const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const orNull = value => (isNumber(value) ? value : null);
const estimate = stats => (stats?.n ? orNull(stats.mean) : null);
/** Milliseconds at a precision that keeps a small positive time from reading as zero. */
function ms(value) {
  const format = Math.abs(value) >= 100 ? grouped : Math.abs(value) >= 1 || value === 0 ? precise : small;
  return `${format.format(value)} ms`;
}
const count = (value, singular, plural = `${singular}s`) => `${grouped.format(value)} ${value === 1 ? singular : plural}`;
/** A whole percentage that never rounds a strict share up to 100% or down to 0%. */
function percent(share) {
  const whole = Math.round(share * 100);
  if (share > 0 && whole === 0) return 'less than 1%';
  if (share < 1 && whole === 100) return 'more than 99%';
  return `${whole}%`;
}
/** A percentage to one decimal, for estimates, that never rounds a strict share to 100% or 0%. */
function finePercent(share) {
  const tenths = Math.round(share * 1000) / 10;
  if (share > 0 && tenths === 0) return 'less than 0.1%';
  if (share < 1 && tenths === 100) return 'more than 99.9%';
  return `${precise.format(tenths)}%`;
}
const targetText = workload => `${targetFormat.format(onTimePercent(workload ?? {}))}%`;
/** The growth factor 1/u, rounded down so the stated headroom is never larger than measured. */
const saturationFactor = utilization => twoPlaces.format(Math.floor(100 / utilization) / 100);
const runLength = horizonMs => (horizonMs >= 1000 ? `${seconds.format(horizonMs / 1000)} s` : ms(horizonMs));
const runsEnded = runs => (runs > 1 ? 'the runs ended' : 'the run ended');

const topology = { kind: 'topology' };
const deployment = { kind: 'deployment' };
const workloadView = { kind: 'workload' };
const node = (view, id) => ({ view, kind: 'node', id });

/** The authored origin of an executable instance: replicas made by a tactic resolve to the member they copy. */
function authoredOrigin(inspection, executableId) {
  const origins = inspection.assemblySourceMap?.instances ?? {};
  let origin = origins[executableId];
  const seen = new Set();
  while (origin?.generated && !seen.has(origin.generated.sourceId)) {
    seen.add(origin.generated.sourceId);
    origin = origins[origin.generated.sourceId] ?? origin;
  }
  return origin ?? { reference: executableId, scope: [] };
}

/** Nested members are shown on the diagram through the top-level occurrence that contains them. */
function memberTarget(reference) {
  const [top, ...rest] = reference.split('/');
  return node(topology, rest.length ? `assembly:${top}` : `instance:${reference}`);
}

function connectorTarget(reference) {
  const [top, ...rest] = reference.split('/');
  return node(topology, rest.length ? `assembly:${top}` : connectorInstanceNode(reference));
}

const hostTarget = id => node(deployment, `host:${id}`);
const linkTarget = id => ({ view: deployment, kind: 'edge', id: networkLinkId(id) });

function weightedMean(parts) {
  let total = 0;
  let weight = 0;
  for (const { n, meanMs } of parts) {
    if (!n || !isNumber(meanMs)) continue;
    total += n * meanMs;
    weight += n;
  }
  return weight ? total / weight : null;
}

/** Group executable instances under their authored reference, keeping each member's measurements. */
function componentGroups(result, inspection) {
  const hosts = new Map((inspection.model?.instances ?? []).map(instance => [instance.id, instance.host]));
  const groups = new Map();
  for (const instance of result.simulated.instances) {
    const { reference } = authoredOrigin(inspection, instance.id);
    if (!groups.has(reference)) groups.set(reference, { reference, members: [] });
    groups.get(reference).members.push({ ...instance, host: hosts.get(instance.id) });
  }
  return [...groups.values()];
}

function componentRow({ reference, members }) {
  const rejectedBy = { queueFull: 0, hostDown: 0, noHandler: 0 };
  for (const member of members) for (const cause of Object.keys(rejectedBy)) rejectedBy[cause] += member.rejectedBy?.[cause] ?? 0;
  return {
    kind: 'component', id: reference,
    completed: members.reduce((sum, member) => sum + member.execution.n, 0),
    waitingMs: weightedMean(members.map(member => member.waiting)),
    processingMs: weightedMean(members.map(member => member.execution)),
    blockedMs: weightedMean(members.map(member => member.blocked ?? { n: 0, meanMs: null })),
    rejected: members.reduce((sum, member) => sum + member.rejected, 0),
    rejectedBy, replicas: members.length,
  };
}

/**
 * Where the time goes: one row per authored component (replicas added together), per named connector
 * (time in the connector counts as waiting), and per network link direction (its mean transfer time).
 * A component's `blockedMs` is its mean time per finished job held in blocking calls and blocked writes.
 * Sorted by mean waiting, rows without a waiting measure last.
 */
export function timeRows(result, inspection) {
  const components = componentGroups(result, inspection).map(componentRow);
  const connectors = (result.simulated.connectors ?? []).map(connector => ({
    kind: 'connector', id: connector.id, completed: connector.delivered,
    waitingMs: connector.transit ? orNull(connector.transit.meanMs) : null, processingMs: null, blockedMs: null,
    rejected: connector.dropped, rejectedBy: null, replicas: 1,
  }));
  const links = (result.simulated.network?.links ?? []).map(link => ({
    kind: 'link', id: `${link.id} · ${link.from} → ${link.to}`, link: link.id, completed: link.deliveredFrames,
    waitingMs: null, processingMs: null, blockedMs: null, transferMs: estimate(link.latencyMs), rejected: 0, rejectedBy: null, replicas: 1,
  }));
  return [...components, ...connectors, ...links]
    .map((row, order) => ({ row, order }))
    .sort((left, right) => (right.row.waitingMs ?? -1) - (left.row.waitingMs ?? -1) || left.order - right.order)
    .map(({ row }) => row);
}

/** Per host: lane utilization and availability in this run, and the exact long-run availability. */
export function hostRows(result) {
  const exact = new Map((result.exact?.hosts ?? []).map(host => [host.id, host.availability]));
  return result.simulated.hosts.map(host => ({
    id: host.id, utilization: estimate(host.utilization), availability: estimate(host.availability),
    longRunAvailability: orNull(exact.get(host.id)),
  }));
}

/**
 * The on-time share as an interval. A run without randomness is exact (low = high); a run with randomness
 * uses the 95% confidence interval over runs, or null when there are too few runs for one.
 */
function onTimeInterval(simulated, stochastic) {
  const { low, high } = simulated.deadlineProbability ?? {};
  if (isNumber(low) && isNumber(high)) return { low, high };
  if (stochastic) return null;
  const share = simulated.onTime / simulated.eligible;
  return { low: share, high: share };
}

/** Met when the whole interval reaches the target, missed when it lies below it or a request missed a 100% target. */
/**
 * A run with randomness and a 100% target that observed no miss is 'no-miss': the observation is certain, but every
 * run at 100% bounds the mean on-time share only by 0.05^(1/n), so it cannot show that every request is on time.
 */
function verdict(interval, target, late, stochastic) {
  if (stochastic && target >= 1 && late === 0) return 'no-miss';
  if (interval && interval.low >= target - TOLERANCE) return 'met';
  if ((interval && interval.high < target - TOLERANCE) || (target >= 1 && late > 0)) return 'missed';
  return 'undecided';
}

function exactHeadline({ arrivals, eligible, onTime }, deadline, definition) {
  const late = eligible - onTime;
  if (eligible === 1) return late ? `The request missed the ${deadline} deadline.` : `The request finished within ${deadline}.`;
  if ((definition?.onTimeTarget ?? 1) < 1) {
    return `${grouped.format(onTime)} of ${grouped.format(eligible)} requests finished within ${deadline} (${percent(onTime / eligible)}, target ${targetText(definition)}).`;
  }
  if (late) return `${grouped.format(late)} of ${grouped.format(eligible)} requests missed the ${deadline} deadline (${percent(onTime / eligible)} on time).`;
  const scope = eligible === arrivals ? `${grouped.format(eligible)} requests` : `${grouped.format(eligible)} requests with a full deadline window`;
  return `All ${scope} finished within ${deadline}.`;
}

/**
 * A share from runs with randomness, with its 95% interval. The engine's estimate has no bounds in two cases: fewer
 * than two runs (`n` < 2), or runs that all gave the same share, which leave no variation to estimate from.
 */
function estimatedHeadline({ eligible, onTime, deadlineProbability }, deadline, interval, runs) {
  const share = `${finePercent(onTime / eligible)} of ${grouped.format(eligible)} requests finished within ${deadline}`;
  if (interval) return `${share} (95% confidence ${finePercent(interval.low)} to ${finePercent(interval.high)}, ${count(runs, 'run')}).`;
  const estimated = deadlineProbability?.n ?? runs;
  if (estimated < 2) return `${share} (${count(estimated, 'run')}, too few for a confidence interval).`;
  return `${share}, the same share in each of ${count(estimated, 'run')}.`;
}

function noMissHeadline({ arrivals, eligible }, deadline, runs) {
  if (eligible === runs) return `The request finished within ${deadline} in ${runs === 1 ? 'its single run' : `all ${count(runs, 'run')}`}.`;
  const scope = eligible === arrivals ? `${grouped.format(eligible)} requests` : `${grouped.format(eligible)} requests with a full deadline window`;
  return `All ${scope} finished within ${deadline} in ${count(runs, 'run')}.`;
}

/** "8 runs bound the miss rate below about 31% at 95% confidence", from the one-sided bound of runs without a miss. */
const missBound = (interval, runs) => `${count(runs, 'run')} bound${runs === 1 ? 's' : ''} the miss rate below about ${percent(1 - interval.low)} at 95% confidence`;

/** Runs without a miss whose bound 0.05^(1/n) reaches the target share. */
const runsToShow = target => Math.ceil(Math.log(0.05) / Math.log(target));

function pendingSentence(pending, runs) {
  if (!pending) return '';
  return ` ${count(pending, 'request')} ${pending === 1 ? 'was' : 'were'} still in the system when ${runsEnded(runs)}.`;
}

/**
 * The headline and the numbers on one workload's outcome card. `run` carries `stochastic` (the result drew
 * random numbers) and `runs` (replications). The level compares the on-time interval with the target share.
 */
export function workloadOutcome(simulated, definition, { stochastic = false, runs } = {}) {
  const { arrivals, eligible, onTime, latency } = simulated;
  const deadlineMs = orNull(definition?.deadlineMs);
  const target = definition?.onTimeTarget ?? 1;
  const pending = simulated.pending ?? 0;
  const runCount = runs ?? simulated.deadlineProbability?.n ?? 1;
  const interval = eligible ? onTimeInterval(simulated, stochastic) : null;
  const level = eligible ? verdict(interval, target, eligible - onTime, stochastic) : 'unknown';
  let headline;
  if (!arrivals) headline = 'No request arrived during the run.';
  else if (!eligible) headline = 'No request had its full deadline window. Lengthen the simulated time.';
  else if (level === 'no-miss') headline = noMissHeadline(simulated, ms(deadlineMs), runCount);
  else if (stochastic) headline = estimatedHeadline(simulated, ms(deadlineMs), interval, runCount);
  else headline = exactHeadline(simulated, ms(deadlineMs), definition);
  return {
    id: simulated.id, level, headline: `${headline}${pendingSentence(pending, runCount)}`,
    target, interval, runs: runCount, pending,
    note: level === 'no-miss' && interval ? `With randomness in the design, ${missBound(interval, runCount)}.` : null,
    onTimeShare: eligible ? onTime / eligible : null,
    latency: {
      typicalMs: orNull(latency.meanMs),
      withinMs: latency.n >= PERCENTILE_MINIMUM ? orNull(latency.p95Ms) : null,
      worstMs: orNull(latency.maxMs), deadlineMs,
    },
    offeredPerSecond: estimate(simulated.offeredPerSecond),
    completedPerSecond: estimate(simulated.throughputPerSecond),
  };
}

/** For each workload in both runs, every headline number before (baseline) and after (current). */
export function baselineDeltas(current, baseline) {
  const earlier = new Map(baseline.map(outcome => [outcome.id, outcome]));
  return current.filter(outcome => earlier.has(outcome.id)).map(after => {
    const before = earlier.get(after.id);
    const pair = read => ({ before: read(before), after: read(after) });
    return {
      id: after.id,
      onTimeShare: pair(outcome => outcome.onTimeShare),
      typicalMs: pair(outcome => outcome.latency.typicalMs),
      withinMs: pair(outcome => outcome.latency.withinMs),
      completedPerSecond: pair(outcome => outcome.completedPerSecond),
    };
  });
}

/** A copy of the design whose repeating workloads arrive `factor` times as often. Single events are unchanged. */
export function stressedModel(model, factor = 1.2) {
  const copy = structuredClone(model);
  for (const workload of copy.workloads) {
    if (workload.schedule !== 'once' && isNumber(workload.intervalMs)) workload.intervalMs /= factor;
  }
  return copy;
}

const kindOrder = { risk: 0, tradeoff: 1, sensitivity: 2, nonrisk: 3, note: 4 };
/** Rules whose sentences state their own run count and interval, so they need no estimate qualifier. */
const statesItsEvidence = new Set(['deadline-missed', 'target-undecided', 'met-with-headroom', 'no-miss']);

/** Everything the rules read, measured once. */
function evidence(model, inspection, result) {
  const { experiment, simulated } = result;
  const runs = experiment.replications;
  const stochastic = Boolean(result.stochastic);
  const hosts = new Map((inspection.model?.hosts ?? model.hosts).map(host => [host.id, host]));
  const definitions = new Map(model.workloads.map(workload => [workload.id, workload]));
  const outcomes = simulated.workloads.map(workload => workloadOutcome(workload, definitions.get(workload.id), { stochastic, runs }));
  const groups = componentGroups(result, inspection);
  return {
    runs, stochastic, horizonMs: experiment.horizonMs, runSeconds: runs * experiment.horizonMs / 1000,
    hosts, definitions, outcomes, groups, inspection,
    simulated: new Map(simulated.workloads.map(workload => [workload.id, workload])),
    groupsByReference: new Map(groups.map(group => [group.reference, group])),
    hostRows: hostRows(result),
    anyMissed: outcomes.some(outcome => outcome.level === 'missed'),
    randomArrivals: model.workloads.some(workload => workload.schedule === 'poisson'),
    qualifier: stochastic ? ` This is an estimate from ${count(runs, 'run')}.` : '',
  };
}

/** Arrivals per second at one executable instance, admitted or rejected, over every run. */
const arrivalRate = (instance, facts) => (instance.admitted + instance.rejected) / facts.runSeconds;

/** Offered load of a single-server instance: arrivals per second times the mean time it holds a job. */
function componentLoad(instance, facts) {
  if (!instance.occupied.n || !isNumber(instance.occupied.meanMs)) return null;
  return arrivalRate(instance, facts) * instance.occupied.meanMs / 1000;
}

const hostMembers = (hostId, facts) => facts.groups.flatMap(group => group.members).filter(member => member.host === hostId);

/** Offered load of a host: arrivals per second times mean lane time, summed over its components, per lane. */
function hostLoad(hostId, facts) {
  const lanes = facts.hosts.get(hostId)?.slots;
  if (!lanes) return null;
  let load = 0;
  for (const member of hostMembers(hostId, facts)) {
    if (!member.execution.n || !isNumber(member.execution.meanMs)) continue;
    load += arrivalRate(member, facts) * member.execution.meanMs / 1000;
  }
  return load / lanes;
}

function busiest(members, read) {
  let best = null;
  for (const member of members) {
    const value = read(member);
    if (isNumber(value) && (best === null || value > best.value)) best = { member, value };
  }
  return best;
}

const replicaNote = members => (members.length > 1 ? ` (busiest of ${members.length} replicas)` : '');
const replicate = reference => ({ label: `Replicate ${reference}`, kind: 'tactic', tactic: 'replicate-and-distribute', target: memberTarget(reference), instanceId: reference });
const lanes = hostId => ({ label: `Set processing lanes on ${hostId}`, kind: 'property', target: hostTarget(hostId), field: 'slots' });
const connectorSettings = reference => ({ label: `Open ${reference} settings`, kind: 'property', target: connectorTarget(reference) });
const capacityTradeoff = 'Tradeoff point: a larger waiting capacity loses fewer requests and makes the admitted ones wait longer.';

function deadlineFindings(facts) {
  return facts.outcomes.filter(outcome => outcome.level === 'missed').map(outcome => {
    const definition = facts.definitions.get(outcome.id);
    const exactAgainstAll = !facts.stochastic && outcome.target >= 1;
    return {
      id: `deadline-missed:workload:${outcome.id}`, kind: 'risk',
      text: exactAgainstAll ? `${outcome.id}: ${outcome.headline}` : `${outcome.id} is below its ${targetText(definition)} on-time target. ${outcome.headline}`,
      why: 'A request misses its deadline when the waiting, processing, blocked, connector, and network time along its path add up to more than the deadline.',
      target: node(workloadView, `workload:${outcome.id}`),
    };
  });
}

/** An undecided target below 100%; without a miss, the runs that would settle it, or the limit that prevents it. */
function undecidedFinding(outcome, facts) {
  const definition = facts.definitions.get(outcome.id);
  const simulated = facts.simulated.get(outcome.id);
  const target = targetText(definition);
  const finding = {
    id: `target-undecided:workload:${outcome.id}`, kind: 'note', target: node(workloadView, `workload:${outcome.id}`),
    text: `The runs do not settle whether ${outcome.id} meets its ${target} target. Add runs or simulated time.`,
    why: 'A target is decided only when the whole 95% confidence interval of the on-time share lies on one side of it.',
  };
  if (simulated.onTime < simulated.eligible || outcome.target >= 1) return finding;
  const runs = runsToShow(outcome.target);
  const settle = `The runs do not settle whether ${outcome.id} meets its ${target} target.`;
  if (runs > MAXIMUM_RUNS) {
    return { ...finding, text: `${settle} Showing the ${target} target is met would take ${grouped.format(runs)} runs without a miss, more than the ${MAXIMUM_RUNS} runs an experiment allows.` };
  }
  return { ...finding, text: `${settle} ${runs} runs without a miss would show the ${target} target is met.`,
    remedy: { label: `Set runs to ${runs}`, kind: 'property', target: node(workloadView, 'experiment:settings'), field: 'replications', value: runs } };
}

const undecidedFindings = facts => facts.outcomes.filter(outcome => outcome.level === 'undecided').map(outcome => undecidedFinding(outcome, facts));

/** A run with randomness in which no request missed a 100% target: the observation, its scope, and its bound. */
function noMissFindings(facts) {
  return facts.outcomes.filter(outcome => outcome.level === 'no-miss' && outcome.pending === 0 && outcome.interval).map(outcome => {
    const definition = facts.definitions.get(outcome.id);
    const { runs, rate } = testedScope(definition, facts);
    const slowest = isNumber(outcome.latency.worstMs) && isNumber(outcome.latency.deadlineMs)
      ? ` The slowest request took ${ms(outcome.latency.worstMs)} of ${ms(outcome.latency.deadlineMs)}.` : '';
    const randomness = facts.randomArrivals ? 'random arrivals' : 'random outcomes';
    return {
      id: `no-miss:workload:${outcome.id}`, kind: 'nonrisk', target: node(workloadView, `workload:${outcome.id}`),
      text: `${outcome.id}: no request missed in ${runs}${rate ? ` ${rate}` : ''}, starting empty, with none left in the system.${slowest} With ${randomness}, ${missBound(outcome.interval, outcome.runs)}. Add runs to narrow the bound, or state the share that must be on time.`,
      why: 'With every run at 100%, 0.05^(1/n) is the tightest distribution-free lower bound on the mean on-time share, so the observation is certain but the bound is weak with few runs.',
    };
  });
}

/** The queue left when the run ended; nothing when it had drained (arrivals stopped before the horizon). */
function queueAtEnd(jobs, facts) {
  if (!isNumber(jobs) || jobs <= 0) return '';
  const average = facts.runs > 1 ? ' on average' : '';
  return ` Its queue held ${precise.format(jobs)} ${jobs === 1 ? 'job' : 'jobs'}${average} when ${runsEnded(facts.runs)}.`;
}

function overloadFindings(facts, overloaded) {
  const findings = [];
  const bounded = members => members.some(member => member.rejectedBy?.queueFull > 0);
  const why = members => (bounded(members)
    ? 'A queue is stable only while work arrives more slowly than it is served; at or above capacity a bounded queue stays full and turns the excess away.'
    : 'A queue is stable only while work arrives more slowly than it is served, so at or above capacity the backlog keeps growing.');
  // A full waiting queue turns the excess away instead of growing, so the consequence is loss, not unbounded latency.
  const consequence = members => (bounded(members)
    ? 'Its waiting places fill up, so arrivals are rejected for as long as this load lasts.'
    : 'Its queue grows for as long as this load lasts, so latency has no steady value.');
  const sentence = (subject, load, members, jobs) => `Work arrives at ${subject} ${load > 1 ? 'faster than' : 'as fast as'} it can finish it (offered load ${percent(load)} of capacity). ${consequence(members)}${queueAtEnd(jobs, facts)}`;
  for (const { reference, members } of facts.groups) {
    const peak = busiest(members, member => componentLoad(member, facts));
    if (!peak || peak.value < 1) continue;
    overloaded.add(`component:${reference}`);
    findings.push({ id: `overload:component:${reference}`, kind: 'risk', why: why(members),
      text: sentence(`${reference}${replicaNote(members)}`, peak.value, members, estimate(peak.member.waitingAtEnd)),
      target: memberTarget(reference), remedy: replicate(reference) });
  }
  for (const { id } of facts.hostRows) {
    const load = hostLoad(id, facts);
    if (load === null || load < 1) continue;
    overloaded.add(`host:${id}`);
    const members = hostMembers(id, facts);
    const waiting = members.map(member => estimate(member.waitingAtEnd)).filter(isNumber);
    const jobs = waiting.length ? waiting.reduce((sum, value) => sum + value, 0) : null;
    findings.push({ id: `overload:host:${id}`, kind: 'risk', why: why(members), text: sentence(id, load, members, jobs), target: hostTarget(id), remedy: lanes(id) });
  }
  return findings;
}

function rejectionFindings(facts) {
  const findings = [];
  for (const group of facts.groups) {
    const row = componentRow(group);
    const target = memberTarget(row.id);
    const { queueFull, hostDown, noHandler } = row.rejectedBy;
    const hostsOf = [...new Set(group.members.map(member => member.host))].filter(Boolean);
    const was = value => (value === 1 ? 'was' : 'were');
    if (queueFull > 0) findings.push({ id: `queue-full:component:${row.id}`, kind: 'risk', target,
      text: `${count(queueFull, 'arrival')} at ${row.id} ${was(queueFull)} rejected because its queue was full.`,
      why: 'When every waiting place is taken, a new arrival is turned away instead of waiting.',
      tradeoff: capacityTradeoff,
      remedy: { label: `Increase waiting capacity of ${row.id}`, kind: 'tactic', tactic: 'increase-waiting-capacity', target, instanceId: row.id } });
    if (hostDown > 0) findings.push({ id: `host-down:component:${row.id}`, kind: 'risk', target,
      text: `${count(hostDown, 'arrival')} at ${row.id} ${was(hostDown)} rejected because its host ${hostsOf.join(' or ')} was down.`,
      why: 'Arrivals at a component whose host is down are rejected until the host is repaired.' });
    if (noHandler > 0) findings.push({ id: `no-handler:component:${row.id}`, kind: 'risk', target,
      text: `${count(noHandler, 'arrival')} at ${row.id} matched no handler and ${was(noHandler)} rejected.`,
      why: 'A component rejects an input when no handler’s state and request class guards match it.' });
  }
  return findings;
}

function connectorFindings(result) {
  return (result.simulated.connectors ?? []).filter(connector => connector.dropped > 0).map(connector => ({
    id: `connector-dropped:connector:${connector.id}`, kind: 'risk', target: connectorTarget(connector.id),
    text: `The connector ${connector.id} lost ${count(connector.dropped, 'item')}.`,
    why: 'A connector loses an item when it is full, its receiver refuses the item, or the item times out.',
    tradeoff: capacityTradeoff,
    remedy: connectorSettings(connector.id),
  }));
}

function downtimeFindings(facts) {
  return facts.hostRows.filter(host => isNumber(host.availability) && host.availability < 1).map(host => ({
    id: `host-downtime:host:${host.id}`, kind: 'risk', target: hostTarget(host.id),
    text: `${host.id} was down ${percent(1 - host.availability)} of the time.`,
    why: 'While a host is down, every component on it rejects its arrivals.',
  }));
}

function routingFindings(model, result) {
  const findings = [];
  const unrouted = result.simulated.rejectedDispatches ?? 0;
  if (unrouted > 0) findings.push({ id: 'unrouted', kind: 'risk',
    text: `${count(unrouted, 'dispatch', 'dispatches')} found no eligible destination and ${unrouted === 1 ? 'was' : 'were'} rejected.`,
    why: 'A router rejects a request when its policy finds no destination that can take it.' });
  for (const { workloadId, milestoneId } of result.unreachableOutputs ?? []) {
    const workload = model.workloads.find(item => item.id === workloadId);
    const output = workload?.observations?.find(item => item.id === milestoneId)?.output ?? workload?.completion;
    findings.push({ id: `unreachable:workload:${workloadId}${milestoneId ? `:${milestoneId}` : ''}`, kind: 'risk',
      text: `No modeled path carries ${workloadId} to ${output}, even with every device up.`,
      why: 'Requests that cannot reach the output are never observed there.',
      target: node(workloadView, `workload:${workloadId}`) });
  }
  return findings;
}

/** The busier of a component's own occupancy and its host's lane utilization, as a clause naming the cause. */
function loadClause(group, facts) {
  const occupancy = busiest(group.members, member => estimate(member.occupancy));
  const hostIds = [...new Set(group.members.map(member => member.host))];
  const host = hostIds.length === 1 ? facts.hostRows.find(row => row.id === hostIds[0]) : null;
  const utilization = isNumber(host?.utilization) ? host.utilization : null;
  if (occupancy && (utilization === null || occupancy.value >= utilization)) return { kind: 'occupancy', occupancy };
  if (utilization !== null) return { kind: 'host', host, utilization, lanes: facts.hosts.get(host.id)?.slots ?? 1 };
  return null;
}

const blockingVia = (reference, facts) => (facts.groupsByReference.has(reference) ? `its call to ${reference}` : `its write to the connector ${reference}`);

/** "checkout holds each request 71 ms on average: 40 ms processing and 31 ms blocked in its call to …" */
function holdingSplit(group, held, facts) {
  const number = value => precise.format(value);
  const vias = held.causes.map(cause => blockingVia(cause.reference, facts));
  const listing = vias.length === 1 ? vias[0]
    : held.causes.map((cause, index) => `${vias[index]} (${ms(cause.perRequestMs)})`).join(', ').replace(/, ([^,]*)$/, ' and $1');
  return `${group.reference} holds each request ${number(held.occupiedMs)} ms on average: ${number(held.executionMs)} ms processing and ${number(held.blockedMs)} ms blocked in ${listing}.`;
}

function waitCause(group, facts) {
  const cause = loadClause(group, facts);
  const held = holding(group, facts);
  if (held.blockedMs > 0 && held.causes.length && isNumber(held.executionMs)) {
    const load = cause?.kind === 'occupancy' ? ` ${group.reference}${replicaNote(group.members)} is occupied ${percent(cause.occupancy.value)} of the time.`
      : cause?.kind === 'host' ? ` Its host ${cause.host.id} has its ${count(cause.lanes, 'lane')} busy ${percent(cause.utilization)} of the time on average.` : '';
    return ` ${holdingSplit(group, held, facts)}${load}`;
  }
  if (cause?.kind === 'occupancy') {
    const { member, value } = cause.occupancy;
    const processing = member.occupied.n && member.occupied.meanMs
      ? value * (member.execution.n * member.execution.meanMs) / (member.occupied.n * member.occupied.meanMs) : value;
    const busy = Math.round(value * 100);
    const working = Math.min(busy, Math.round(processing * 100));
    return ` ${group.reference}${replicaNote(group.members)} is occupied ${busy}% of the time (processing ${working}%, blocked or handing off ${busy - working}%).`;
  }
  if (cause?.kind === 'host') return ` Its host ${cause.host.id} has its ${count(cause.lanes, 'lane')} busy ${percent(cause.utilization)} of the time on average.`;
  return '';
}

/** How a component's holding time splits, with its blocking causes merged by authored reference, largest total first. */
function holding(group, facts) {
  const { members } = group;
  const jobs = members.reduce((sum, member) => sum + member.occupied.n, 0);
  const causes = new Map();
  for (const member of members) for (const cause of member.blockedBy ?? []) {
    const reference = facts.groupsByReference.has(cause.id) ? cause.id : authoredOrigin(facts.inspection, cause.id).reference;
    causes.set(reference, (causes.get(reference) ?? 0) + cause.n * cause.meanMs);
  }
  return {
    executionMs: weightedMean(members.map(member => member.execution)),
    blockedMs: weightedMean(members.map(member => member.blocked ?? { n: 0, meanMs: null })),
    occupiedMs: weightedMean(members.map(member => member.occupied)),
    causes: [...causes].map(([reference, total]) => ({ reference, perRequestMs: jobs ? total / jobs : null }))
      .sort((left, right) => right.perRequestMs - left.perRequestMs),
  };
}

/**
 * Follow blocked time from the component where requests wait to the element that holds it: while a component
 * spends more of each request blocked than processing, move to what blocked it most.
 */
function blockingChain(start, facts) {
  const steps = [];
  const seen = new Set([start.reference]);
  let current = start;
  while (current && steps.length < MAXIMUM_TRACE) {
    const held = holding(current, facts);
    const [cause] = held.causes;
    if (!cause || !(held.blockedMs > held.executionMs) || seen.has(cause.reference)) break;
    seen.add(cause.reference);
    steps.push({ from: current.reference, held, cause });
    current = facts.groupsByReference.get(cause.reference);
  }
  return steps;
}

function tracedWait(row, steps, facts, kind) {
  const last = steps.at(-1).cause.reference;
  const callee = facts.groupsByReference.get(last);
  const number = value => precise.format(value);
  const step = ({ from, held, cause }) => `${from} is held ${number(cause.perRequestMs)} of its ${number(held.occupiedMs)} ms per request by ${blockingVia(cause.reference, facts)}`;
  const chain = steps.map(step).join('. ');
  let ending = `, so the wait starts at the connector ${last}.`;
  if (callee) {
    const cause = loadClause(callee, facts);
    const load = cause?.kind === 'occupancy' ? `, and ${last}${replicaNote(callee.members)} is occupied ${percent(cause.occupancy.value)} of the time`
      : cause?.kind === 'host' ? `, and the host ${cause.host.id} of ${last} has its ${count(cause.lanes, 'lane')} busy ${percent(cause.utilization)} of the time` : '';
    ending = `${load}, so the wait starts at ${last}.`;
  }
  return {
    id: `longest-wait:${callee ? 'component' : 'connector'}:${last}`, kind,
    target: callee ? memberTarget(last) : connectorTarget(last),
    remedy: callee ? replicate(last) : connectorSettings(last),
    text: `Requests wait ${ms(row.waitingMs)} on average at ${row.id}. ${chain}${ending}`,
    why: 'A caller holds its place while it waits for a callee, so waiting collects in front of the caller although the callee sets the pace.',
  };
}

function longestWaitFinding(facts, result, inspection) {
  const row = timeRows(result, inspection).find(entry => entry.kind !== 'link' && isNumber(entry.waitingMs) && entry.waitingMs > 0);
  if (!row) return [];
  const kind = facts.anyMissed ? 'risk' : 'sensitivity';
  if (row.kind === 'connector') return [{ id: `longest-wait:connector:${row.id}`, kind, target: connectorTarget(row.id),
    text: `Items spend ${ms(row.waitingMs)} on average in the connector ${row.id} between offer and delivery.`,
    why: 'Time in a connector is its configured delay plus the time items wait for a receiver to accept them.' }];
  const group = facts.groupsByReference.get(row.id);
  const steps = blockingChain(group, facts);
  if (steps.length) return [tracedWait(row, steps, facts, kind)];
  return [{ id: `longest-wait:component:${row.id}`, kind, target: memberTarget(row.id), remedy: replicate(row.id),
    text: `Requests wait ${ms(row.waitingMs)} on average at ${row.id} before processing starts.${waitCause(group, facts)}`,
    why: 'Requests wait when they arrive while earlier requests still hold the component or every processing lane of its host.' }];
}

/** Every component, host, and link with its busy share and the properties that set it. */
function headroomCandidates(facts, result) {
  const hosts = facts.hostRows.map(host => ({
    value: host.utilization, kind: 'host', key: host.id, subject: host.id, target: hostTarget(host.id), remedy: lanes(host.id),
    properties: `Arrival rate, its ${count(facts.hosts.get(host.id)?.slots ?? 1, 'processing lane')}, and the handler times of its components`,
  }));
  const components = facts.groups.map(({ reference, members }) => ({
    value: busiest(members, member => estimate(member.occupancy))?.value ?? null, kind: 'component', key: reference,
    subject: `${reference}${replicaNote(members)}`, target: memberTarget(reference), remedy: replicate(reference),
    properties: `Arrival rate, the number of replicas of ${reference}, and its handler time`,
  }));
  const links = (result.simulated.network?.links ?? []).map(link => ({
    value: estimate(link.utilization), kind: 'link', key: `${link.id}:${link.from}:${link.to}`,
    subject: `The link ${link.id} from ${link.from} to ${link.to}`, target: linkTarget(link.id),
    properties: `Arrival rate, the event sizes, and the bandwidth of ${link.id}`,
  }));
  return [...hosts, ...components, ...links];
}

/** Below this busy share (arrivals could grow more than tenfold) an element is not a sensitivity point. */
const sensitiveShare = 0.1;

/**
 * The one element with the least headroom, when nothing is overloaded and it is busy at least 10% of the time:
 * 1/u is how far arrivals can grow.
 */
function leastHeadroomFinding(facts, result, overloaded) {
  if (overloaded.size) return [];
  let least = null;
  for (const candidate of headroomCandidates(facts, result)) {
    if (isNumber(candidate.value) && candidate.value > 0 && (!least || candidate.value > least.value)) least = candidate;
  }
  if (!least || least.value < sensitiveShare) return [];
  const random = facts.stochastic ? ' With random arrivals or variable processing time, waiting grows roughly with u/(1-u), so it rises steeply well before saturation.' : '';
  return [{
    id: `least-headroom:${least.kind}:${least.key}`, kind: 'sensitivity', target: least.target, remedy: least.remedy,
    text: `${least.subject} has the least headroom: it saturates when arrivals grow by a factor of ${saturationFactor(least.value)}. ${least.properties} are the sensitivity points.${random}`,
    why: 'Utilization is the arrival rate times the service time, so it reaches 100% when arrivals grow by one over the utilization.',
  }];
}

/** What a workload was tested under: "8 runs of 23 s", "at 4 requests/s" (empty for a single event), and its limit. */
function testedScope(definition, facts) {
  const runs = `${count(facts.runs, 'run')} of ${runLength(facts.horizonMs)}`;
  if (!definition || definition.schedule === 'once') return { runs, rate: '', holds: 'This holds for the tested workload only.' };
  const rate = definition.schedule === 'poisson' ? `at random arrivals of about ${rateLine(definition.intervalMs)}` : `at ${rateLine(definition.intervalMs)}`;
  return { runs, rate, holds: 'This holds for the tested rate only.' };
}

function nonriskText(outcome, simulated, definition, facts) {
  const { runs, rate, holds } = testedScope(definition, facts);
  const scope = `in ${runs}, starting empty${rate ? `, ${rate}` : ''}, with none left in the system. ${holds}`;
  const { eligible, arrivals, onTime } = simulated;
  if (facts.stochastic) {
    return `${outcome.id} met its ${targetText(definition)} target: ${finePercent(onTime / eligible)} of ${grouped.format(eligible)} requests on time (95% confidence ${finePercent(outcome.interval.low)} to ${finePercent(outcome.interval.high)}) ${scope}`;
  }
  if (outcome.target < 1) {
    return `${outcome.id} met its ${targetText(definition)} target: ${grouped.format(onTime)} of ${grouped.format(eligible)} requests on time (${percent(onTime / eligible)}) ${scope}`;
  }
  const requests = eligible === 1 ? 'its one request'
    : `all ${grouped.format(eligible)} requests${eligible < arrivals ? ' with a full deadline window' : ''}`;
  return `${outcome.id} met its deadline: ${requests} ${scope}`;
}

function nonriskFindings(facts, result) {
  const simulated = new Map(result.simulated.workloads.map(workload => [workload.id, workload]));
  return facts.outcomes.filter(outcome => outcome.level === 'met' && outcome.pending === 0).map(outcome => ({
    id: `met-with-headroom:workload:${outcome.id}`, kind: 'nonrisk', target: node(workloadView, `workload:${outcome.id}`),
    text: nonriskText(outcome, simulated.get(outcome.id), facts.definitions.get(outcome.id), facts),
    why: facts.stochastic
      ? 'The whole 95% confidence interval of the on-time share lies at or above the target, for the tested workload.'
      : 'Without randomness every run repeats the first, so these counts are exact for the tested workload and say nothing about a higher rate.',
  }));
}

function singleRequestFinding(model) {
  if (!model.workloads.length || model.workloads.some(workload => workload.schedule !== 'once')) return [];
  return [{ id: 'single-request', kind: 'note',
    text: 'Each workload sends a single request, so no request competes with another for a component or a lane.',
    why: 'Waiting and saturation appear only when requests overlap, so give a workload a rate to see them.' }];
}

function qualified(finding, facts) {
  if (finding.kind === 'note' || statesItsEvidence.has(finding.id.split(':')[0])) return finding;
  return { ...finding, text: `${finding.text}${facts.qualifier}` };
}

/**
 * Ranked findings, risks first. Each names its element, states the measured numbers, and explains the
 * mechanism in `why`; `target` is a diagram location, `remedy` an experiment the student can run (a tactic
 * remedy names its `tactic` and the `instanceId` it applies to), and
 * `tradeoff` (when present) the response that moves the other way. A property remedy names the `field` to
 * change at its target and, when the finding knows the value, the `value` to set there.
 */
export function resultFindings(model, inspection, result) {
  const facts = evidence(model, inspection, result);
  const overloaded = new Set();
  const rejections = rejectionFindings(facts);
  const rejected = rule => rejections.filter(finding => finding.id.startsWith(`${rule}:`));
  const findings = [
    ...deadlineFindings(facts),
    ...overloadFindings(facts, overloaded),
    ...rejected('queue-full'),
    ...connectorFindings(result),
    ...rejected('host-down'),
    ...downtimeFindings(facts),
    ...rejected('no-handler'),
    ...routingFindings(model, result),
    ...longestWaitFinding(facts, result, inspection),
    ...leastHeadroomFinding(facts, result, overloaded),
    ...nonriskFindings(facts, result),
    ...noMissFindings(facts),
    ...undecidedFindings(facts),
    ...singleRequestFinding(model),
  ];
  return findings
    .map(finding => qualified(finding, facts))
    .map((finding, rank) => ({ finding, rank }))
    .sort((left, right) => kindOrder[left.finding.kind] - kindOrder[right.finding.kind] || left.rank - right.rank)
    .map(({ finding }) => finding);
}
