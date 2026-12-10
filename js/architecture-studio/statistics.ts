import type { ArchitectureModel, AnalysisResult, MeanEstimate, ObservedLatencyBin } from './contracts.ts';

const STUDENT_95 = [
  12.7062, 4.3027, 3.1824, 2.7764, 2.5706, 2.4469, 2.3646, 2.3060, 2.2622, 2.2281,
  2.2010, 2.1788, 2.1604, 2.1448, 2.1314, 2.1199, 2.1098, 2.1009, 2.0930, 2.0860,
  2.0796, 2.0739, 2.0687, 2.0639, 2.0595, 2.0555, 2.0518, 2.0484, 2.0452, 2.0423,
];

function criticalValue(degrees: number): number {
  if (degrees <= STUDENT_95.length) return STUDENT_95[degrees - 1];
  // Large-sample expansion of the two-sided Student critical value.
  const normal = 1.959964;
  return normal + (normal ** 3 + normal) / (4 * degrees)
    + (5 * normal ** 5 + 16 * normal ** 3 + 3 * normal) / (96 * degrees ** 2);
}

type Bounds = { minimum: number; maximum?: number };
export const probabilityBounds: Bounds = { minimum: 0, maximum: 1 };

/** Whether any replication drew a random number. Without draws every replication repeats the first exactly. */
export type Sampling = { stochastic: boolean };

function withBounds(mean: number, halfWidth: number, bounds?: Bounds) {
  return {
    low: Math.max(bounds?.minimum ?? -Infinity, mean - halfWidth),
    high: Math.min(bounds?.maximum ?? Infinity, mean + halfWidth),
  };
}

/**
 * Bounds for an estimate whose replications all agree. A deterministic analysis is exact. In a stochastic analysis a
 * probability that all `runs` replications observed as 1 (or 0) gets the one-sided 95% bound 0.05 ** (1 / runs)
 * (Hanley and Lippman-Hand 1983); any other constant has no interval.
 */
function agreedBounds(mean: number, runs: number, sampling: Sampling, bounds?: Bounds): { low: number | null; high: number | null } {
  if (!sampling.stochastic) return { low: mean, high: mean };
  const unseen = 0.05 ** (1 / runs);
  if (bounds === probabilityBounds && mean === 1) return { low: unseen, high: 1 };
  if (bounds === probabilityBounds && mean === 0) return { low: 0, high: 1 - unseen };
  return { low: null, high: null };
}

/** Online observations, using centered sums so nearby long durations retain their variance. */
export class Samples {
  #count = 0;
  #mean = 0;
  #squareSum = 0;
  #min = Infinity;
  #max = -Infinity;
  #durations: number[] | null;

  constructor(options: { quantiles?: boolean } = {}) {
    this.#durations = options.quantiles ? [] : null;
  }

  add(value: number): void {
    const delta = value - this.#mean;
    this.#count += 1;
    this.#mean += delta / this.#count;
    this.#squareSum += delta * (value - this.#mean);
    this.#min = Math.min(this.#min, value);
    this.#max = Math.max(this.#max, value);
    this.#durations?.push(value);
  }

  durations() {
    const n = this.#count;
    this.#durations?.sort((first, second) => first - second);
    return {
      n,
      minMs: n ? this.#min : null,
      maxMs: n ? this.#max : null,
      meanMs: n ? this.#mean : null,
      rangeMs: n ? this.#max - this.#min : null,
      jitterMs: n ? Math.sqrt(Math.max(0, this.#squareSum / n)) : null,
      p95Ms: this.#durations?.[Math.ceil(0.95 * n) - 1] ?? null,
    };
  }

  /** Summarize the retained observations in equal-width bins, including the maximum in the last bin. */
  histogram(limit: number): ObservedLatencyBin[] {
    if (!this.#durations?.length) return [];
    const span = this.#max - this.#min;
    if (!span) return [{ minMs: this.#min, maxMs: this.#max, count: this.#count }];
    const size = Math.min(limit, this.#count);
    const boundary = (i: number) => this.#min + span * (i / size);
    const bins = Array.from({ length: size }, (_, i) => ({ minMs: boundary(i), maxMs: boundary(i + 1), count: 0 }));
    for (const duration of this.#durations) {
      const index = Math.min(size - 1, Math.floor((duration - this.#min) / span * size));
      bins[index].count += 1;
    }
    return bins;
  }

  /** One sample per replication: the Student interval of the mean, or `agreedBounds` when every sample is equal. */
  interval(sampling: Sampling, bounds?: Bounds): MeanEstimate {
    const n = this.#count;
    if (!n) return { n, mean: null, low: null, high: null };
    const mean = this.#mean;
    if (!sampling.stochastic || n < 2 || this.#squareSum <= 0) return { n, mean, ...agreedBounds(mean, n, sampling, bounds) };
    const standardError = Math.sqrt(this.#squareSum / (n - 1) / n);
    const halfWidth = criticalValue(n - 1) * standardError;
    return { n, mean, ...withBounds(this.#mean, halfWidth, bounds) };
  }
}

/** Estimate a demand-weighted ratio with the run as the independent sampling unit. */
export class ReplicationRatio {
  #observations: { numerator: number; denominator: number }[] = [];

  add(numerator: number, denominator: number): void {
    this.#observations.push({ numerator, denominator });
  }

  /** The ratio of sums with a linearized replication interval, or `agreedBounds` when every replication has the same ratio. */
  interval(sampling: Sampling, bounds?: Bounds): MeanEstimate {
    const n = this.#observations.length;
    const denominator = this.#observations.reduce((total, observation) => total + observation.denominator, 0);
    if (!denominator) return { n: 0, mean: null, low: null, high: null };
    const numerator = this.#observations.reduce((total, observation) => total + observation.numerator, 0);
    const mean = numerator / denominator;
    const residuals = this.#observations.map(observation => observation.numerator - mean * observation.denominator);
    const availableRuns = this.#observations.filter(observation => observation.denominator > 0).length;
    const residualSquares = residuals.reduce((total, residual) => total + residual ** 2, 0);
    const agreed = residualSquares <= (Number.EPSILON * denominator) ** 2;
    if (!sampling.stochastic || availableRuns < 2 || agreed) return { n, mean, ...agreedBounds(mean, availableRuns, sampling, bounds) };

    // Linearize sum(Y)/sum(X) around the sample ratio to keep correlated events within a run together.
    const standardError = Math.sqrt(residualSquares * n / (n - 1)) / denominator;
    return { n, mean, ...withBounds(mean, criticalValue(n - 1) * standardError, bounds) };
  }
}

type Handler = ArchitectureModel['types'][number]['handlers'][number];

function handlerStatistics(type: string, handler: Handler) {
  const outcomes = handler.outcomes.filter(outcome => outcome.probability > 0);
  const weight = outcomes.reduce((sum, outcome) => sum + outcome.probability, 0);
  const meanMs = outcomes.reduce((sum, outcome) => sum + outcome.probability * outcome.durationMs, 0) / weight;
  const varianceMs2 = outcomes.reduce((sum, outcome) => {
    return sum + outcome.probability * (outcome.durationMs - meanMs) ** 2;
  }, 0) / weight;
  const times = outcomes.map(outcome => outcome.durationMs);
  const minMs = Math.min(...times);
  const maxMs = Math.max(...times);
  return {
    type, input: handler.input, minMs, maxMs, meanMs, varianceMs2,
    ...(handler.state === undefined ? {} : { state: handler.state }),
    ...(handler.requestClass === undefined ? {} : { requestClass: handler.requestClass }),
    ...(handler.event === undefined ? {} : { event: handler.event }),
    rangeMs: maxMs - minMs, jitterMs: Math.sqrt(varianceMs2),
  };
}

/** Closed-form quantities from the authored component alternatives and physical host laws. */
export function analyzeExact(model: ArchitectureModel): AnalysisResult['exact'] {
  return {
    handlers: model.types.flatMap(type => type.handlers.map(handler => handlerStatistics(type.id, handler))),
    hosts: model.hosts.map(({ id, mttfMs, mttrMs }) => ({
      id, mttfMs, mttrMs,
      availability: mttfMs === null ? 1 : mttfMs / (mttfMs + mttrMs!),
      survival: mttfMs === null ? 1 : Math.exp(-model.experiment.horizonMs / mttfMs),
    })),
  };
}
