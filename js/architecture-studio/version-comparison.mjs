// Compare versions of a design by quality attribute: one column per version, the reference first, and for every other
// version the difference from the reference and whether the runs support it. Pure: designs, inspections and results
// in, plain data out. A difference counts as clear only when the run-to-run intervals do not overlap; a measure of a
// run with randomness that has no interval is not judged, so the comparison never claims more than the runs show.
import { scenarioChecks } from './scenario-checks.mjs';
import { canonicalJson } from './comparison-runs.mjs';
import { hostRows, workloadOutcome } from './result-findings.mjs';
import { levelWords } from './workload-summary.mjs';

/** Values from sums of fractions can differ by rounding error; within this relative tolerance they are the same. */
const TOLERANCE = 1e-9;
const UNAVAILABLE = 'Unavailable';
const NOT_IN_VERSION = 'Not in this version';

const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const orNull = value => (isNumber(value) ? value : null);
const meanOf = stats => (stats?.n ? orNull(stats.mean) : null);
const boundsOf = stats => ({ low: orNull(stats?.low), high: orNull(stats?.high) });
const lowerFirst = text => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
const sum = (items, read) => items.reduce((total, item) => total + (orNull(read(item)) ?? 0), 0);

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const twoSignificant = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 });
const threeSignificant = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });
/** A format with at most 0, 1, 2 or 3 decimals, by index, for values that would otherwise read the same. */
const decimals = [whole, oneDecimal, ...[2, 3].map(digits => new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }))];
/** The most decimals a value gains to tell it from another; a smaller difference reads as less than 0.001. */
const MOST_DECIMALS = 3;
const roundTo = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;

/** A millisecond count at a precision that keeps a small positive time from reading as zero, as Results writes them. */
function millisecondNumber(value) {
  const format = Math.abs(value) >= 100 ? whole : Math.abs(value) >= 1 || value === 0 ? oneDecimal : twoSignificant;
  return format.format(value);
}

/** A percentage with `digits` decimals that never rounds a strict share up to 100% or down to 0%. */
function percent(share, digits = 0) {
  const rounded = roundTo(share * 100, digits);
  const step = 10 ** -digits;
  if (share > 0 && rounded === 0) return `less than ${decimals[digits].format(step)}%`;
  if (share < 1 && rounded === 100) return `more than ${decimals[digits].format(100 - step)}%`;
  return `${decimals[digits].format(rounded)}%`;
}

function points(difference, digits = 0) {
  const rounded = roundTo(difference * 100, digits);
  if (rounded === 0) return `less than ${decimals[digits].format(10 ** -digits)} ${digits ? 'points' : 'point'}`;
  return `${decimals[digits].format(rounded)} ${rounded === 1 ? 'point' : 'points'}`;
}

/**
 * A unit named `suffix` whose values read with `usual`, or with a given number of decimals. `usualDigits` is the
 * number of decimals `usual` keeps, so that a difference it would round to zero reads "less than" its step instead;
 * a unit that keeps significant digits has none.
 */
function numberUnit(suffix, usual, usualDigits = null) {
  const withSuffix = text => (suffix ? `${text} ${suffix}` : text);
  const display = (value, digits) => withSuffix(digits === undefined ? usual(value) : decimals[digits].format(value));
  const amount = (difference, digits) => {
    const kept = digits ?? usualDigits;
    if (kept !== null && roundTo(difference, kept) === 0) return `less than ${withSuffix(decimals[kept].format(10 ** -kept))}`;
    return display(difference, digits);
  };
  return { display, amount };
}

/**
 * How a measure reads: `display(value, digits)` for a value and `amount(difference, digits)` for the size of a
 * nonzero difference. Without `digits` a unit reads at its usual precision; with them, at that many decimals.
 */
const units = {
  share: { display: percent, amount: points },
  milliseconds: numberUnit('ms', millisecondNumber),
  joules: numberUnit('J', value => oneDecimal.format(value), 1),
  requestRate: numberUnit('requests/s', value => threeSignificant.format(value)),
  messageRate: numberUnit('messages/s', value => threeSignificant.format(value)),
  count: numberUnit('', value => whole.format(value), 0),
  verdict: { display: level => levelWords[level] ?? levelWords.unknown },
};

const sameValue = (left, right) => Math.abs(left - right) <= TOLERANCE * Math.max(Math.abs(left), Math.abs(right));

/** An exact side is its own interval; a side of a run with randomness has its run-to-run interval, or none. */
function intervalOf({ value, low, high, exact }) {
  if (exact) return { low: value, high: value };
  return isNumber(low) && isNumber(high) ? { low, high } : null;
}

/**
 * Whether `candidate` is better than `reference` on a measure where `direction` ('higher' or 'lower') is better.
 * Each side is `{ value, low, high, exact }`. Null when a value is missing or the measure has no direction.
 */
export function judgeDifference(reference, candidate, direction) {
  if (!direction || !isNumber(reference?.value) || !isNumber(candidate?.value)) return null;
  const towards = higher => ((higher === (direction === 'higher')) ? 'better' : 'worse');
  if (reference.exact && candidate.exact) {
    return sameValue(reference.value, candidate.value) ? 'same' : towards(candidate.value > reference.value);
  }
  const before = intervalOf(reference);
  const after = intervalOf(candidate);
  if (!before || !after) return 'not-judged';
  if (after.low > before.high) return towards(true);
  if (after.high < before.low) return towards(false);
  return 'unclear';
}

const judgementMarks = { better: ['better', '✓'], worse: ['worse', '✗'], same: ['the same', '='] };

/** A judgement in words, with its mark for better, worse and the same; null for a cell without a judgement. */
export function judgementText(judgement, runs) {
  if (judgementMarks[judgement]) {
    const [words, mark] = judgementMarks[judgement];
    return { words, mark };
  }
  if (judgement === 'unclear') return { words: `no clear difference in ${whole.format(runs)} ${runs === 1 ? 'run' : 'runs'}`, mark: null };
  if (judgement === 'not-judged') return { words: 'not judged', mark: null };
  return null;
}

/** The reference of a comparison: the version the open one was made from, when the project lists it, else the first. */
export function comparisonReference(project) {
  const names = project.versions.map(version => version.name);
  const from = project.versions.find(version => version.name === project.open)?.from;
  return from && names.includes(from) ? from : names[0];
}

/** A copy of a design that runs with another version's run settings. */
export function comparisonModel(design, settings) {
  return { ...design, experiment: structuredClone(settings) };
}

/** Workload fields in the editor's words, with the value an omitted field means. */
const workloadFields = [
  ['schedule', 'arrival pattern'], ['intervalMs', 'arrival rate', null], ['startMs', 'start time'], ['untilMs', 'end time', null],
  ['target', 'entry point'], ['completion', 'completion output'], ['deadlineMs', 'deadline'], ['onTimeTarget', 'on-time target', 1],
  ['requestClass', 'request class'], ['assertions', 'output checks', []], ['observations', 'output milestones', []],
  ['mix', 'arrival mix', null], ['completionEvent', 'completion type', null],
];

/** What a workload defines differently from the reference's workload of the same id, in the editor's words. */
export function workloadDifferences(reference, workload) {
  return workloadFields
    .filter(([field, , omitted = null]) => canonicalJson(reference[field] ?? omitted) !== canonicalJson(workload[field] ?? omitted))
    .map(([, words]) => words);
}

/** The outcome of every simulated workload, judged with the run's randomness and run count, as Results computes them. */
export function versionOutcomes(result, design) {
  const definitions = new Map((design.workloads ?? []).map(workload => [workload.id, workload]));
  const run = { stochastic: Boolean(result.stochastic), runs: result.experiment.replications };
  return result.simulated.workloads.map(workload => workloadOutcome(workload, definitions.get(workload.id), run));
}

/** What one version's column reads from: its outcomes by workload, and whether its result is exact. */
function versionFacts({ design, inspection, result }) {
  const definitions = new Map((design.workloads ?? []).map(workload => [workload.id, workload]));
  const outcomes = versionOutcomes(result, design);
  const workloads = new Map(result.simulated.workloads.map((simulated, index) =>
    [simulated.id, { simulated, definition: definitions.get(simulated.id), outcome: outcomes[index] }]));
  return { inspection, result, simulated: result.simulated, exact: !result.stochastic, workloads };
}

/** A reading of a workload measure; a version without the workload reads as absent. */
const ABSENT = Symbol('absent');
const ofWorkload = (id, read) => facts => (facts.workloads.has(id) ? read(facts.workloads.get(id)) : ABSENT);

function milestoneRow(workloadId, milestoneId) {
  return {
    id: `on-time:${milestoneId}`, label: `On time at ${milestoneId}`, direction: 'higher', unit: units.share,
    read: ofWorkload(workloadId, ({ simulated }) => {
      const milestone = (simulated.observations ?? []).find(observation => observation.id === milestoneId);
      if (!milestone) return ABSENT;
      return { value: milestone.eligible ? orNull(milestone.onTime / milestone.eligible) : null, ...boundsOf(milestone.deadlineProbability) };
    }),
  };
}

/** Output milestones lined up by id, the reference's first. */
function milestoneIds(workloadId, columns) {
  const ids = columns.flatMap(facts => (facts.workloads.get(workloadId)?.simulated.observations ?? []).map(observation => observation.id));
  return [...new Set(ids)];
}

function performanceRows(workloadId, columns) {
  const read = reader => ofWorkload(workloadId, reader);
  return [
    { id: 'verdict', label: 'Verdict', direction: null, unit: units.verdict, read: read(({ outcome }) => ({ value: outcome.level })) },
    { id: 'on-time-share', label: 'On-time share', direction: 'higher', unit: units.share,
      read: read(({ outcome }) => ({ value: outcome.onTimeShare, ...outcome.interval })) },
    ...milestoneIds(workloadId, columns).map(milestoneId => milestoneRow(workloadId, milestoneId)),
    // The per-run estimate of mean latency exists once the engine reports it; without it a random run is not judged.
    { id: 'mean-latency', label: 'Mean latency', direction: 'lower', unit: units.milliseconds,
      read: read(({ outcome, simulated }) => ({ value: outcome.latency.typicalMs, ...boundsOf(simulated.meanLatency) })) },
    { id: 'within-95', label: '95% finish within', direction: 'lower', unit: units.milliseconds,
      read: read(({ outcome }) => ({ value: outcome.latency.withinMs })) },
    { id: 'completed-per-second', label: 'Completed per second', direction: 'higher', unit: units.requestRate,
      read: read(({ outcome, simulated }) => ({ value: outcome.completedPerSecond, ...boundsOf(simulated.throughputPerSecond) })) },
    { id: 'lost', label: 'Requests lost', direction: 'lower', unit: units.count, read: read(({ simulated }) => ({ value: orNull(simulated.lost) })) },
  ].map(row => ({ ...row, measure: `${lowerFirst(row.label)} for ${workloadId}` }));
}

/** The instance whose measure `read` is extreme by `better`, with that measure; none when no instance has it. */
function extremeInstance(instances, read, better) {
  return instances.reduce((found, instance) => {
    const value = orNull(read(instance));
    return value !== null && (!found || better(value, found.value)) ? { instance, value } : found;
  }, null);
}

const uptimeOf = instance => instance.availability?.uptime?.mean;
const repairOf = instance => instance.availability?.repair?.meanMs;
const watchdogMessages = simulated => sum(simulated.watchdogs ?? [], watchdog => watchdog.messagesPerSecond?.mean);

function availabilityRows(workloadIds, columns) {
  const instancesOf = facts => facts.simulated.instances ?? [];
  const measured = read => columns.some(facts => instancesOf(facts).some(instance => isNumber(read(instance))));
  const lowestUptime = {
    id: 'lowest-uptime', label: 'Lowest component uptime', direction: 'higher', unit: units.share,
    read: facts => {
      const lowest = extremeInstance(instancesOf(facts), uptimeOf, (value, best) => value < best);
      return lowest ? { value: lowest.value, ...boundsOf(lowest.instance.availability.uptime), name: lowest.instance.id } : { value: null };
    },
  };
  const longestRepair = {
    id: 'longest-repair', label: 'Longest mean time to repair', direction: 'lower', unit: units.milliseconds,
    read: facts => ({ value: extremeInstance(instancesOf(facts), repairOf, (value, best) => value > best)?.value ?? null }),
  };
  return [
    ...workloadIds.map(id => ({
      id: `readiness:${id}`, label: `Readiness of ${id}`, direction: 'higher', unit: units.share,
      read: ofWorkload(id, ({ simulated }) => ({ value: meanOf(simulated.availability), ...boundsOf(simulated.availability) })),
    })),
    {
      id: 'rejected-while-down', label: 'Arrivals rejected because a host or component was down', direction: 'lower', unit: units.count,
      read: facts => ({ value: sum(instancesOf(facts), instance => (orNull(instance.rejectedBy?.hostDown) ?? 0) + (orNull(instance.rejectedBy?.componentDown) ?? 0)) }),
    },
    ...(measured(uptimeOf) ? [lowestUptime] : []),
    ...(measured(repairOf) ? [longestRepair] : []),
  ].map(row => ({ ...row, measure: lowerFirst(row.label) }));
}

function resourceRows(columns) {
  const modelHosts = facts => facts.inspection?.model?.hosts;
  const busiestHost = facts => {
    const busiest = hostRows(facts.result).reduce((found, host) =>
      (isNumber(host.utilization) && (!found || host.utilization > found.utilization) ? host : found), null);
    if (!busiest) return { value: null };
    const utilization = facts.simulated.hosts.find(host => host.id === busiest.id)?.utilization;
    return { value: busiest.utilization, ...boundsOf(utilization), name: busiest.id };
  };
  const monitored = columns.some(facts => watchdogMessages(facts.simulated) > 0);
  return [
    { id: 'hosts', label: 'Hosts', direction: 'lower', unit: units.count, structural: true,
      read: facts => ({ value: modelHosts(facts)?.length ?? null }) },
    { id: 'lanes', label: 'Processing lanes', direction: 'lower', unit: units.count, structural: true,
      read: facts => ({ value: modelHosts(facts) ? sum(modelHosts(facts), host => host.slots) : null }) },
    { id: 'occurrences', label: 'Component occurrences', direction: 'lower', unit: units.count, structural: true,
      read: facts => ({ value: facts.simulated.instances?.length ?? null }) },
    { id: 'energy', label: 'Mean energy', direction: 'lower', unit: units.joules,
      read: facts => ({ value: meanOf(facts.simulated.energyJ), ...boundsOf(facts.simulated.energyJ) }) },
    ...(monitored ? [{ id: 'monitoring', label: 'Monitoring messages per second', direction: 'lower', unit: units.messageRate,
      read: facts => ({ value: watchdogMessages(facts.simulated) }) }] : []),
    { id: 'busiest-host', label: 'Utilization of the busiest host', direction: 'lower', unit: units.share, read: busiestHost },
  ].map(row => ({ ...row, measure: lowerFirst(row.label) }));
}


/**
 * The decimals a numeric row reads with: none (its usual precision) unless a version's value differs from the
 * reference's but would read the same; then the fewest decimals, up to three, at which every such pair reads apart.
 */
function rowDigits(unit, values) {
  const [reference, ...others] = values;
  if (!isNumber(reference)) return undefined;
  const differing = others.filter(value => isNumber(value) && !sameValue(reference, value));
  const apart = digits => differing.every(value => unit.display(value, digits) !== unit.display(reference, digits));
  if (apart(undefined)) return undefined;
  for (let digits = 1; digits < MOST_DECIMALS; digits += 1) if (apart(digits)) return digits;
  return MOST_DECIMALS;
}

/** The change from `before` to `after` at `digits`; two values that still read the same differ by less than the last decimal. */
function changeText(unit, before, after, digits) {
  if (sameValue(before, after)) return null;
  const direction = after > before ? 'more' : 'less';
  const difference = Math.abs(after - before);
  if (digits !== undefined && unit.display(before, digits) === unit.display(after, digits)) return `${unit.amount(0, digits)} ${direction}`;
  return `${unit.amount(difference, digits)} ${direction}`;
}

function displayOf(unit, reading, digits) {
  if (reading.value === null || reading.value === undefined) return UNAVAILABLE;
  const value = unit.display(reading.value, digits);
  return reading.name ? `${value} (${reading.name})` : value;
}

/** One row of cells: the reference's value, then each version's value, change and judgement against it. */
function tableRow({ read, ...row }, columns) {
  const readings = columns.map(read);
  const side = (reading, facts) => ({ ...reading, exact: row.structural || facts.exact });
  const [reference] = readings;
  const numeric = row.unit.amount ? rowDigits(row.unit, readings.map(reading => (reading === ABSENT ? null : reading.value))) : undefined;
  const cells = readings.map((reading, index) => {
    if (reading === ABSENT) return { display: NOT_IN_VERSION, change: null, judgement: null };
    const display = displayOf(row.unit, reading, numeric);
    if (index === 0 || reference === ABSENT || !row.direction) return { display, change: null, judgement: null };
    const bothValues = isNumber(reference.value) && isNumber(reading.value);
    return {
      display,
      change: bothValues ? changeText(row.unit, reference.value, reading.value, numeric) : null,
      judgement: judgeDifference(side(reference, columns[0]), side(reading, columns[index]), row.direction),
    };
  });
  const { unit, ...visible } = row;
  return { ...visible, cells };
}

function joinWords(words) {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** Per version: missing from it, defined differently from the reference, or nothing to note. */
function workloadNotes(workloadId, entries, columns) {
  const definitionOf = entry => (entry.design.workloads ?? []).find(workload => workload.id === workloadId);
  return columns.map((facts, index) => {
    if (!facts.workloads.has(workloadId)) return NOT_IN_VERSION;
    const reference = definitionOf(entries[0]);
    const own = definitionOf(entries[index]);
    if (index === 0 || !columns[0].workloads.has(workloadId) || !reference || !own) return null;
    const differences = workloadDifferences(reference, own);
    return differences.length ? `Defined differently: ${joinWords(differences)}.` : null;
  });
}

/** Compare each version against its own target. Different goals cannot be judged as a gain or loss. */
function scenarioGroup(entries) {
  const versions = entries.map(({ design, result }) =>
    new Map(scenarioChecks(design, result).map(check => [check.id, check])));
  const ids = new Set(versions.flatMap(checks => [...checks.keys()]));
  if (!ids.size) return [];
  const rows = [...ids].map(id => ({
    id, label: id, measure: id,
    cells: versions.map(checks => {
      const check = checks.get(id);
      const observed = check?.actual == null ? '' : ' · ' + Number(check.actual.toPrecision(6)) + ' ' + check.unit;
      return { display: check ? check.target + ' · ' + check.status + observed : NOT_IN_VERSION, change: null, judgement: null };
    }),
  }));
  return [{ id: 'scenarios', label: 'Quality attribute scenarios', notes: versions.map(() => null), rows }];
}

/**
 * The comparison of `entries` ([{ name, design, inspection, result }], the reference first), grouped by quality
 * attribute: performance per workload (the reference's workloads first), availability and resource use. Every cell
 * reads `{ display, change, judgement }`; `runs` is the run count the judgements rest on.
 */
export function comparisonTable(entries) {
  const columns = entries.map(versionFacts);
  const workloadIds = [...new Set(columns.flatMap(facts => [...facts.workloads.keys()]))];
  const rowsOf = rows => rows.map(row => tableRow(row, columns));
  const quiet = columns.map(() => null);
  return {
    runs: entries[0].result.experiment.replications,
    groups: [
      ...scenarioGroup(entries),
      ...workloadIds.map(id => ({
        id: `performance:${id}`, label: `Performance · ${id}`, notes: workloadNotes(id, entries, columns), rows: rowsOf(performanceRows(id, columns)),
      })),
      { id: 'availability', label: 'Availability', notes: quiet, rows: rowsOf(availabilityRows(workloadIds, columns)) },
      { id: 'resource-use', label: 'Resource use', notes: quiet, rows: rowsOf(resourceRows(columns)) },
    ],
  };
}

const sentenceParts = [['better', 'better on'], ['worse', 'worse on'], ['unclear', 'no clear difference on'], ['same', 'the same on'], ['not-judged', 'not judged on']];

/** One sentence for the version in column `index`: how many measures are better, worse, unclear, the same, not judged. */
export function versionSentence(table, index, name) {
  const rows = table.groups.flatMap(group => group.rows).filter(row => row.cells[index]?.judgement);
  if (!rows.length) return `${name}: no measure to compare.`;
  const counts = sentenceParts
    .map(([judgement, words]) => [words, rows.filter(row => row.cells[index].judgement === judgement).length])
    .filter(([, count]) => count > 0)
    .map(([words, count], position) => `${words} ${whole.format(count)}${position === 0 ? ` ${count === 1 ? 'measure' : 'measures'}` : ''}`);
  const worse = rows.filter(row => row.cells[index].judgement === 'worse').map(row => row.measure);
  return `${name}: ${counts.join(', ')}.${worse.length ? ` Worse: ${worse.join(', ')}.` : ''}`;
}
