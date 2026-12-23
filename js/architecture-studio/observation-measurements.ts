import type { SimulatedObservation, TraceEntry, Workload, WorkloadObservation } from './contracts.ts';
import type { EventTypeOrder } from './event-types.ts';
import { milliseconds, ticks } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';
import { probabilityBounds, ReplicationRatio, Samples } from './statistics.ts';
import type { Sampling } from './statistics.ts';
import { CompletionGaps } from './completion-gaps.ts';

const histogramBins = 8;
const tally = () => ({ eligible: 0, onTime: 0, late: 0, duplicates: 0, earlyObservations: 0 });

type Tally = ReturnType<typeof tally>;
type RequestEvidence = { arrival: Ticks; observedMilestones?: Set<string> };
type ActiveObservation = { measure: ObservationMeasurements; count: Tally };

/** Accumulate first-observation latency and the eligible demand ratio across replications. */
export class ObservationMeasurements {
  readonly deadline: number;
  readonly latency = new Samples({ quantiles: true });
  private readonly proportion = new ReplicationRatio();
  private readonly count = tally();
  private offered = 0;
  private applicable = 0;
  private readonly gaps = new CompletionGaps();

  constructor(readonly definition: WorkloadObservation, workloadDeadline: number) {
    this.deadline = definition.deadlineMs ?? workloadDeadline;
  }

  addRun(offered: number, count?: Tally, times: readonly Ticks[] = []): void {
    this.offered += offered;
    this.gaps.addRun(times);
    if (!count) return;
    this.applicable += offered;
    for (const key of Object.keys(this.count) as (keyof Tally)[]) this.count[key] += count[key];
    this.proportion.add(count.onTime, count.eligible);
  }

  summary(sampling: Sampling): SimulatedObservation {
    const { id, output, requestClasses, event } = this.definition;
    const { eligible, onTime, late, earlyObservations } = this.count;
    return {
      id, output, deadlineMs: this.deadline, ...(requestClasses !== undefined && { requestClasses: [...requestClasses] }),
      ...(event !== undefined && { event }),
      offered: this.offered, applicable: this.applicable, ...this.count,
      observed: onTime + late + earlyObservations, missing: eligible - onTime - late,
      censored: this.applicable - eligible - earlyObservations,
      deadlineProbability: this.proportion.interval(sampling, probabilityBounds), latency: this.latency.durations(),
      latencyDistribution: this.latency.histogram(histogramBins), longestGap: this.gaps.summary(),
    };
  }
}

/** Count each applicable request once for each configured output, irrespective of completion order. */
export class ObservationRun {
  private readonly active = new Map<ObservationMeasurements, Tally>();
  private readonly outputs = new Map<string, ActiveObservation[]>();
  /** Each milestone's first observations inside the observation window. */
  private readonly times = new Map<ObservationMeasurements, Ticks[]>();
  private offered = 0;

  /** Times are simulation ticks. `order` decides whether an emission is of a milestone's event type. */
  constructor(private readonly measures: ObservationMeasurements[], requestClass: Workload['requestClass'], private readonly horizon: Ticks,
    private readonly order: Pick<EventTypeOrder, 'isA'>, private readonly inWindow: (time: Ticks) => boolean = () => true) {
    for (const measure of measures) {
      const { requestClasses, output } = measure.definition;
      if (requestClasses !== undefined && (requestClass === undefined || !requestClasses.includes(requestClass))) continue;
      const count = tally();
      this.active.set(measure, count);
      const watched = this.outputs.get(output) ?? [];
      watched.push({ measure, count });
      this.outputs.set(output, watched);
    }
  }

  offer(time: Ticks): void {
    this.offered += 1;
    for (const [measure, count] of this.active) {
      if (time + ticks(measure.deadline) <= this.horizon) count.eligible += 1;
    }
  }

  /** An emission of type `event` at `output`, observed by each milestone there whose event type it is. */
  observe(output: string, request: RequestEvidence, time: Ticks, event: string): TraceEntry['observations'] {
    const watched = this.outputs.get(output);
    if (!watched) return undefined;
    const seen = request.observedMilestones ??= new Set();
    const matching = watched.filter(({ measure }) => measure.definition.event === undefined || this.order.isA(event, measure.definition.event));
    return matching.map(({ measure, count }) => {
      const { id } = measure.definition;
      const duplicate = seen.has(id);
      if (duplicate) count.duplicates += 1;
      else {
        seen.add(id);
        if (this.inWindow(time)) this.times.set(measure, [...(this.times.get(measure) ?? []), time]);
        const deadline = request.arrival + ticks(measure.deadline);
        if (deadline > this.horizon) count.earlyObservations += 1;
        else if (time <= deadline) count.onTime += 1;
        else count.late += 1;
        measure.latency.add(milliseconds(time - request.arrival));
      }
      return { id, duplicate };
    });
  }

  finish(): void {
    for (const measure of this.measures) measure.addRun(this.offered, this.active.get(measure), this.times.get(measure));
  }
}
