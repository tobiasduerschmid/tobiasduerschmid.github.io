// The results a design's Python run is compared with: the Studio simulator's results for the design's experiment, in
// the unit the Python run reports them, which is a mean over the runs. A metric is `{ mean, low, high }`: the
// simulator's mean and its 95 % interval, or, for a count the simulator only sums over its runs, that sum divided by
// the runs with the interval collapsed onto the mean, so the relative tolerance alone judges it. A metric the run
// cannot be compared on is listed under `notCompared` with the reason, never left out silently: every metric of a
// design that routes by an inline policy or by sampled telemetry, which the run does not model.
import { hasInlinePolicy } from './code-routing.mjs';

/** A metric matches within the simulator's 95 % interval or within 10 % of its mean, whichever is wider. */
export const tolerance = Object.freeze({ relative: 0.1, interval: 0.95 });

export const reasons = Object.freeze({
  inlinePolicy: 'The design has an inline routing policy, which this run does not model.',
  sampledTelemetry: 'The design routes by sampled telemetry, whose delayed reports this run does not model.',
  restarts: 'The simulator does not count restarts separately.',
  noLatency: 'The simulator completed no request in the observation window, so it has no mean latency.',
  noEstimate: 'The simulator has no estimate for it.',
});

/** An estimate the simulator states per run; null when it has none. */
function estimated(meanEstimate) {
  if (!meanEstimate || meanEstimate.mean === null) return null;
  const { mean, low, high } = meanEstimate;
  return { mean, low: low ?? mean, high: high ?? mean };
}

/** A count the simulator sums over its runs, as its mean over the runs. */
const perRun = (sum, runs) => ({ mean: sum / runs, low: sum / runs, high: sum / runs });

/** `[name, estimate, reason]` for each metric of a workload; the reason says why a null estimate has none. */
function workloadMetrics(workload, runs) {
  return [
    ['completed', perRun(workload.observed, runs)],
    ['throughputPerSecond', estimated(workload.throughputPerSecond)],
    ['meanLatencyMs', estimated(workload.meanLatency), reasons.noLatency],
    ['lost', perRun(workload.lost, runs)],
    ['availability', estimated(workload.availability)],
  ];
}

/** The same for an instance: availability, crashes and restarts only where it or its host can fail. */
function instanceMetrics(instance, runs) {
  const { availability } = instance;
  return [
    ['admitted', perRun(instance.admitted, runs)],
    ...(availability ? [
      ['availability', estimated(availability.uptime)],
      ['crashes', perRun(availability.failures, runs)],
      ['restarts', null, reasons.restarts],
    ] : []),
  ];
}

/** Why the run cannot model the design at all, read from its routing; null when it can. */
function unmodeledFeature(model) {
  const types = model.types ?? [];
  if (types.some(hasInlinePolicy)) return reasons.inlinePolicy;
  const sampled = types.some(type => (type.routes ?? []).some(route => route.telemetry?.kind === 'sampled'));
  return sampled ? reasons.sampledTelemetry : null;
}

/**
 * The expected results of a design's Python run.
 * @param {{ types?: { routes?: object[] }[] }} model The design that was run.
 * @param {import('./contracts.ts').AnalysisResult} analysis The engine's results for it.
 * @returns {{ tolerance: { relative: number, interval: number },
 *   workloads: Record<string, Record<string, { mean: number, low: number, high: number }>>,
 *   instances: Record<string, Record<string, { mean: number, low: number, high: number }>>,
 *   notCompared: { metric: string, reason: string }[] }}
 */
export function expectedResults(model, analysis) {
  const runs = analysis.experiment.replications;
  const unmodeled = unmodeledFeature(model);
  const result = { tolerance, workloads: {}, instances: {}, notCompared: [] };
  const add = (kind, subjects, metricsOf) => {
    for (const subject of subjects) {
      for (const [name, estimate, reason = reasons.noEstimate] of metricsOf(subject, runs)) {
        if (estimate && !unmodeled) (result[kind][subject.id] ??= {})[name] = estimate;
        else result.notCompared.push({ metric: `${kind}.${subject.id}.${name}`, reason: unmodeled ?? reason });
      }
    }
  };
  add('workloads', analysis.simulated.workloads, workloadMetrics);
  add('instances', analysis.simulated.instances, instanceMetrics);
  return result;
}

/** A number as the comparison shows it, with four significant digits, as main.py prints it; "none" for no value. */
export const shownNumber = value => (typeof value === 'number' ? String(Number(value.toPrecision(4))) : 'none');

/**
 * The rows of the comparison a run writes to `comparison.json` (`compare` in studio_platform.py), as the page's table
 * shows them: the metric, the run's value, the simulator's mean, the verdict ("matches", "differs" or "not compared")
 * and its reason.
 * @param {{ rows: { metric: string, expected: { mean: number }|null, actual: number|null, verdict: string,
 *   reason: string }[] }} comparison
 * @returns {{ metric: string, run: string, simulator: string, verdict: string, reason: string }[]}
 */
export function comparisonRows({ rows }) {
  return rows.map(({ metric, expected, actual, verdict, reason }) => ({
    metric, run: shownNumber(actual), simulator: shownNumber(expected?.mean ?? null), verdict, reason,
  }));
}
