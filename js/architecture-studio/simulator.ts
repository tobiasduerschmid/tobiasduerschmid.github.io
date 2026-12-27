import type { AnalysisResult, ArchitectureModel, ExecutionMessage, ExecutionSample, SimulatedEventType, SimulatedPool } from './contracts.ts';
import { EventPriority, EventQueue } from './event-queue.ts';
import { randomStream } from './random-stream.ts';
import { milliseconds, ticks } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';
import { compileReachability } from './reachability.ts';
import { createRoutingRuntime } from './router.ts';
import type { ElaboratedArchitecture, RoutingController, RoutingDecisionEvidence, RoutingTarget } from './router.ts';
import { analyzeExact, probabilityBounds, ReplicationRatio, Samples } from './statistics.ts';
import type { Sampling } from './statistics.ts';
import { ConnectorMeasurements, mountConnector } from './connector-runtime.ts';
import { isMonitoringKind, monitoringExpectations } from './watch.ts';
import { MarkLog, watchdogMeasurements, watchPlans, WatchdogRuntime } from './watchdog-runtime.ts';
import type { Ping, WatchdogEnvironment, WatchdogMeasurements, WatchPlan } from './watchdog-runtime.ts';
import type { CallerHandle, CallTicket, ConnectorEnvironment, ConnectorItem, ConnectorSender } from './connector-runtime.ts';
import type { ResolvedConnector } from './named-connectors.ts';
import { NetworkTransport, summarizeNetwork } from './network.ts';
import type { NetworkSamples, PhysicalNetwork } from './network.ts';
import { physicalPorts } from './network-bindings.ts';
import type { PhysicalPorts } from './network-bindings.ts';
import { scenarioDeadlines } from './scenario-checks.mjs';
import { ObservationMeasurements, ObservationRun } from './observation-measurements.ts';
import { appendExecutionMessage, ExecutionRecorder } from './execution-sequences.ts';
import { carriedEventType, EventTypeOrder, joinedEventType, sentEventType } from './event-types.ts';
import { ruleChooser } from './rule-choice.ts';
import type { RuleChooser } from './rule-choice.ts';
import { availabilityTimeline, AvailabilityMeasurements, ComponentLifecycle, PoolServing } from './component-lifecycle.ts';
import { compareWaiting, offeredIndex } from './lane-scheduling.ts';
import { SpareMeasurements, StandbyPool } from './standby-pool.ts';
import type { Waiting } from './lane-scheduling.ts';
import type { RestartOutcome } from './component-lifecycle.ts';
import { DepthRecorder } from './queue-depth.ts';
import { FlowRecorder } from './flow-recorder.ts';
import type { FlowRequest } from './flow-recorder.ts';
import { CompletionGaps } from './completion-gaps.ts';

export { analyzeExact } from './statistics.ts';

type Host = ArchitectureModel['hosts'][number];
type Instance = ArchitectureModel['instances'][number];
type Component = ArchitectureModel['types'][number];
type Connection = ArchitectureModel['connections'][number];
type Workload = ArchitectureModel['workloads'][number];
type Handler = Component['handlers'][number];
type Outcome = Handler['outcomes'][number];
type TraceEntry = AnalysisResult['trace'][number];
type TerminalStatus = 'completed' | 'rejected' | 'aborted' | 'failed';
type RejectionCause = 'queueFull' | 'hostDown' | 'componentDown' | 'noHandler';

const MAX_EVENTS = 500_000;
const MAX_TRACE_ENTRIES = 300;

function randomOrigin(instance: Instance): string {
  return instance.streamId ?? instance.id;
}

/** Whether a component occurrence has a mean time to failure, so that it can crash. */
function canCrash(instance: Instance): boolean {
  return typeof instance.mttfMs === 'number';
}

/** How each two-ended connection releases its sender: asynchronous modes at emission, a blocking call at settlement. */
export const connectorProtocols = Object.freeze({
  queue: Object.freeze({ recipients: 'all', release: 'emission' }),
  call: Object.freeze({ recipients: 'one', release: 'terminal' }),
  dispatch: Object.freeze({ recipients: 'policy', release: 'emission' }),
});

/** An exponential draw of the given mean, entering simulation time as whole ticks. */
function exponential(meanMs: number, random: () => number): Ticks {
  return ticks(-Math.log1p(-random()) * meanMs);
}

type Guard = {
  state?: string;
  requestClass?: string;
  event?: string;
  alternatives: Outcome[];
  totalWeight: number;
};

/** An input of an instance: its rule choice, and `typed` when a rule guards by event type. */
type Input = { instanceId: string; choose: RuleChooser<Guard>; typed: boolean };

function compileGuard(handler: Handler): Guard {
  const alternatives = handler.outcomes.filter(outcome => outcome.probability > 0);
  return {
    state: handler.state,
    requestClass: handler.requestClass,
    event: handler.event,
    alternatives,
    totalWeight: alternatives.reduce((sum, outcome) => sum + outcome.probability, 0),
  };
}

function compile(model: ArchitectureModel) {
  const types = new Map(model.types.map(type => [type.id, type]));
  const order = EventTypeOrder.of(model);
  const inputs = new Map<string, Input>();
  const connections = new Map<string, Connection[]>();

  for (const instance of model.instances) {
    const rules = new Map<string, Guard[]>();
    for (const handler of types.get(instance.type)!.handlers) rules.set(handler.input, [...rules.get(handler.input) ?? [], compileGuard(handler)]);
    for (const [port, guards] of rules) {
      inputs.set(`${instance.id}.${port}`, { instanceId: instance.id, choose: ruleChooser(guards, order),
        typed: guards.some(guard => guard.event !== undefined) });
    }
  }
  for (const connection of model.connections) {
    const outgoing = connections.get(connection.from) ?? [];
    outgoing.push(connection);
    connections.set(connection.from, outgoing);
  }

  return { types, inputs, connections, order };
}

type Topology = ReturnType<typeof compile>;

class ObservationWindow {
  constructor(readonly start: Ticks, readonly end: Ticks) {}

  contains(time: Ticks): boolean {
    return this.start <= time && time < this.end;
  }

  overlap(from: Ticks, to: Ticks): Ticks {
    return Math.max(0, Math.min(this.end, to) - Math.max(this.start, from));
  }

  /** Events per second of window. */
  rate(events: number): number {
    return events * 1000 / milliseconds(this.end - this.start);
  }
}

class HostRuntime {
  /** Whether the host is up: its random failure process is up and no outage at a set time holds it down. */
  up = true;
  /** The state of the random failure process, which keeps running and drawing during an outage at a set time. */
  randomUp = true;
  /** Inside an outage at a set time. */
  plannedDown = false;
  /** A lane choice is scheduled for the end of this tick's deliveries (scheduling by priority or deadline). */
  choicePending = false;
  busy = 0;
  energyJ = 0;
  observedWindowEnergyJ = 0;
  upTime = 0;
  availableLaneTime = 0;
  busyLaneTime = 0;
  /** Time in the observation window while the host was up: the interval utilization and occupancy are sampled over. */
  observedUpTime = 0;
  lastTime = 0;
  instances: InstanceRuntime[] = [];

  constructor(readonly definition: Host, readonly random: () => number, readonly window: ObservationWindow) {}

  advanceTo(time: Ticks): void {
    const interval = time - this.lastTime;
    const { idleW, activeW, downW } = this.definition;
    const watts = this.up ? idleW + activeW * this.busy : downW;
    const observedTime = this.window.overlap(this.lastTime, time);
    this.energyJ += watts * (milliseconds(interval) / 1000);
    this.observedWindowEnergyJ += watts * (milliseconds(observedTime) / 1000);
    if (this.up) {
      this.upTime += interval;
      this.observedUpTime += observedTime;
      this.availableLaneTime += this.definition.slots * observedTime;
      this.busyLaneTime += this.busy * observedTime;
    }
    this.lastTime = time;
  }
}

class InstanceRuntime {
  active: Job | null = null;
  queue: Job[] = [];
  /** Arrivals refused because every waiting place was taken. */
  refusedFull = 0;
  state: string | undefined;
  /** Time in the observation window while this instance held a job. */
  occupiedWindowTime = 0;
  /** The part of `occupiedWindowTime` spent on system work: answering pings. */
  monitoringWindowTime = 0;
  /** Time from a start until the component serves. */
  readonly startup: Ticks;

  constructor(readonly definition: Instance, readonly component: Component, readonly host: HostRuntime, readonly random: () => number,
    readonly lifecycle: ComponentLifecycle, readonly crashRandom: () => number) {
    this.state = component.initialState;
    this.startup = ticks(definition.startupMs ?? 0);
    host.instances.push(this);
  }

  /** Whether it admits and processes inputs: its host is up and it is neither failed nor starting. */
  get serving(): boolean {
    return this.host.up && this.lifecycle.serving;
  }

  occupy(job: Job, time: Ticks): void {
    this.active = job;
    job.startedAt = time;
  }

  vacate(time: Ticks): void {
    if (this.active) {
      const held = this.host.window.overlap(this.active.startedAt!, time);
      this.occupiedWindowTime += held;
      if (isSystemWork(this.active.invocation.packet)) this.monitoringWindowTime += held;
    }
    this.active = null;
  }

  /** A continuation resumes this instance's suspended work, so it goes ahead of queued arrivals in reply order. */
  enqueue(job: Job): void {
    if (!job.continuation) {
      this.queue.push(job);
      return;
    }
    const position = this.queue.findIndex(queued => !queued.continuation);
    this.queue.splice(position < 0 ? this.queue.length : position, 0, job);
  }

  /**
   * Whether an arrival finds room: a waiting place, or, with no job running and a lane free, the one job about to start.
   * A host that chooses its next job at the end of the tick holds that job in the queue until then, so it counts here.
   */
  canAccept(): boolean {
    if (!this.serving) return false;
    const canStart = !this.active && this.host.busy < this.host.definition.slots;
    return this.queue.length < this.definition.queue + (canStart ? 1 : 0);
  }
}

type TargetReport = {
  measuredAt: Ticks;
  eligible: boolean;
  queueLength: number;
  admissible: boolean;
  load: number;
};

/** Why an instance refuses an arrival, and the trace's words for it. */
function admissionRefusal(instance: InstanceRuntime): [RejectionCause, string] {
  if (!instance.host.up) return ['hostDown', 'The host is unavailable'];
  if (!instance.lifecycle.serving) return ['componentDown', 'The component has failed or is starting'];
  return ['queueFull', 'The waiting queue is full'];
}

type RoutingBinding = { link: Connection; target: InstanceRuntime };

function observeTarget(binding: RoutingBinding, time: Ticks): TargetReport {
  const { target } = binding;
  return {
    measuredAt: time, eligible: target.serving, queueLength: target.queue.length,
    admissible: target.canAccept(), load: target.queue.length + Number(target.active !== null),
  };
}

class ControllerRuntime {
  readonly policy: ReturnType<typeof createRoutingRuntime>;
  private reports = new Map<string, TargetReport>();

  constructor(
    readonly definition: RoutingController,
    readonly owner: InstanceRuntime,
    readonly bindings: RoutingBinding[],
    readonly random: () => number,
  ) {
    this.policy = createRoutingRuntime(definition.definition);
  }

  reset(): void {
    this.policy.reset();
    this.reports.clear();
  }

  sample(time: Ticks): Map<string, TargetReport> {
    return new Map(this.bindings.map(binding => [binding.link.to, observeTarget(binding, time)]));
  }

  applyReport(endpoint: string, report: TargetReport): void {
    if ((this.reports.get(endpoint)?.measuredAt ?? -Infinity) <= report.measuredAt) this.reports.set(endpoint, report);
  }

  targets(time: Ticks, explain: boolean): RoutingTarget[] {
    const { telemetry, weights } = this.definition;
    return this.bindings.map(binding => {
      const id = binding.link.to;
      const weight = weights[id] ?? 1;
      // A warm spare standing by is never a target, whatever the telemetry reports.
      if (binding.target.lifecycle.standingBy) {
        return { id, eligible: false, queueLength: null, weight, ...(explain && { observation: { kind: 'standing-by' as const } }) };
      }
      if (telemetry.kind === 'blind') {
        return { id, eligible: true, queueLength: null, weight, ...(explain && { observation: { kind: 'blind' } }) };
      }

      const report = telemetry.kind === 'live' ? observeTarget(binding, time) : this.reports.get(id);
      const expired = report && telemetry.maxAgeMs !== undefined && time > report.measuredAt + ticks(telemetry.maxAgeMs);
      const observation = (() => {
        if (!explain) return undefined;
        if (!report) return { kind: 'unavailable' } as const;
        return { kind: expired ? 'expired' as const : telemetry.kind,
          measuredAtMs: milliseconds(report.measuredAt), ageMs: milliseconds(time - report.measuredAt) };
      })();
      const known = !expired && report;
      const target = { id, eligible: Boolean(known && known.eligible), queueLength: known ? known.queueLength : null, weight };
      return { ...target, ...(known && { admissible: known.admissible, load: known.load }), ...(observation && { observation }) };
    });
  }
}

type WorkloadCounts = {
  arrivals: number;
  observed: number;
  eligible: number;
  onTime: number;
  duplicates: number;
  rejected: number;
  /** Requests whose last work ended before they reached the completion output. */
  lost: number;
  /** Requests not completed with work still in the system at the horizon. */
  pending: number;
  successful: number;
  successfulEligible: number;
  successfulOnTime: number;
};

function emptyCounts(): WorkloadCounts {
  return {
    arrivals: 0, observed: 0, eligible: 0, onTime: 0, duplicates: 0, rejected: 0, lost: 0, pending: 0,
    successful: 0, successfulEligible: 0, successfulOnTime: 0,
  };
}

class Readiness {
  ready: boolean;
  upTime: Ticks = 0;
  firstLoss: Ticks | null = null;
  outageStart: Ticks | null = null;
  lastTime: Ticks = 0;

  constructor(readonly initiallyReady: boolean) {
    this.ready = initiallyReady;
  }

  change(ready: boolean, time: Ticks, repairs: Samples): void {
    if (ready === this.ready) return;
    if (this.ready) {
      this.upTime += time - this.lastTime;
      this.firstLoss ??= time;
      this.outageStart = time;
    } else if (this.outageStart !== null) {
      repairs.add(milliseconds(time - this.outageStart));
      this.outageStart = null;
    }
    this.ready = ready;
    this.lastTime = time;
  }

  availableFraction(horizon: Ticks): number {
    const upTime = this.upTime + (this.ready ? horizon - this.lastTime : 0);
    return upTime / horizon;
  }
}

type RunWorkload = {
  definition: Workload;
  random: () => number;
  /** Draws the type of each arrival; present only for a mix of two or more types. */
  mixRandom?: () => number;
  counts: WorkloadCounts;
  readiness: Readiness;
  injections: number;
  completionsInWindow: number;
  /** When this run's completions inside the observation window happened. */
  completionTimes: Ticks[];
  /** Latency of this run's completed requests that arrived inside the observation window. */
  latency: Samples;
  pendingAssertions: Packet[];
  /** Arrivals inside the observation window, to classify at the horizon. */
  cohortPackets: Packet[];
  observations?: ObservationRun;
};

/**
 * One workload arrival, or one unit of system work (a ping), which belongs to no workload and is never in a cohort.
 * Its times are simulation ticks.
 */
type Packet = {
  request: string;
  /** The event type the request arrived as. */
  event: string;
  /** Absent for system work. */
  workload?: RunWorkload;
  /** The ping this system work answers. */
  ping?: Ping;
  arrival: Ticks;
  deadline: Ticks;
  eligible: boolean;
  cohort: boolean;
  matchedAt: Ticks | null;
  /** Live work items: admitted jobs, hand-offs and timers under way, and items a connector or join holds. */
  work: number;
  assertionMatches?: number[];
  observedMilestones?: Set<string>;
  sequence?: ExecutionSample;
  /** The first type emitted at the completion output that the workload's completion type excludes. */
  excludedEvent?: string;
};

/** A component's crashes at a set time that begin before the horizon. */
function crashesBefore(instance: Instance, horizonMs: number): NonNullable<Instance['crashes']> {
  return (instance.crashes ?? []).filter(crash => crash.atMs < horizonMs);
}

/** A host's outages at a set time that begin before the horizon. */
function outagesBefore(host: Host, horizonMs: number): NonNullable<Host['outages']> {
  return (host.outages ?? []).filter(outage => outage.atMs < horizonMs);
}

/** Monitoring work: it runs ordinary handlers but is never counted for a workload or in the request statistics. */
function isSystemWork(packet: Packet): boolean {
  return packet.workload === undefined;
}

/** A message in flight or being handled. `event` is its type: the most specific event type it was created as. */
type Invocation = {
  id: string; parent: string | null; createdAt: Ticks; definition?: string; packet: Packet; event: string; call?: CallTicket<ConnectorItem>;
};

/** An admitted input. Its `Waiting` fields are what a host's scheduling policy ranks it by. */
type Job = Waiting & {
  instance: InstanceRuntime;
  input: Input;
  address: string;
  invocation: Invocation;
  admittedAt: Ticks;
  startedAt?: Ticks;
  /** Processing time of the chosen outcome, set when service finishes. */
  execution?: Ticks;
  /** Where the emitting job waits now: the callee instance of a blocking call, or the connector it writes to. */
  hold?: { cause: string; since: Ticks };
  /** Time this job spent held, by cause. */
  blockedBy?: Map<string, Ticks>;
  /** A matched reply resuming its caller: it bypasses the waiting-capacity check and runs before queued arrivals. */
  continuation: boolean;
  settle?: (status: TerminalStatus) => void;
  phase: 'waiting' | 'processing' | 'emitting' | 'finished';
};

type TransferOptions = {
  immediate?: boolean;
  messageKind?: 'call' | 'async' | false;
  blocking?: boolean;
  sentAt?: Ticks;
};

type Assertion = NonNullable<Workload['assertions']>[number];

class AssertionMeasurements {
  observed = 0;
  passed = 0;
  failed = 0;
  censored = 0;

  constructor(readonly definition: Assertion) {}

  evaluate(packet: Packet, count: number, horizon: Ticks): boolean | null {
    const { withinMs } = this.definition;
    const supported = withinMs === undefined || packet.arrival + ticks(withinMs) <= horizon;
    const passes = supported ? count === this.definition.count : null;
    if (packet.cohort) {
      this.observed += count;
      if (!supported) this.censored += 1;
      else if (passes) this.passed += 1;
      else this.failed += 1;
    }
    return passes;
  }

  summary() {
    return {
      output: this.definition.output, count: this.definition.count, withinMs: this.definition.withinMs ?? null,
      observed: this.observed, evaluated: this.passed + this.failed, passed: this.passed, failed: this.failed, censored: this.censored,
    };
  }
}

function markSuccessful(packet: Packet, window: ObservationWindow): void {
  if (packet.matchedAt === null) return;
  const workload = packet.workload!;
  if (window.contains(packet.matchedAt)) {
    workload.completionsInWindow += 1;
    workload.completionTimes.push(packet.matchedAt);
  }
  if (!packet.cohort) return;
  workload.counts.successful += 1;
  if (packet.eligible && packet.matchedAt <= packet.deadline) workload.counts.successfulOnTime += 1;
}

/** A workload's measures for the requests that arrived as one event type, read from its requests at the end of each run. */
class EventTypeMeasurements {
  readonly counts = { arrivals: 0, observed: 0, lost: 0, pending: 0, eligible: 0, onTime: 0 };
  readonly latency = new Samples({ quantiles: true });
  readonly deadlineProbability = new ReplicationRatio();

  /** The run's requests of this type that arrived inside the observation window. */
  addRun(packets: readonly Packet[]): void {
    const run = { arrivals: 0, observed: 0, lost: 0, pending: 0, eligible: 0, onTime: 0 };
    for (const packet of packets) {
      run.arrivals += 1;
      if (packet.eligible) run.eligible += 1;
      if (packet.matchedAt === null) {
        if (packet.work > 0) run.pending += 1;
        else run.lost += 1;
        continue;
      }
      run.observed += 1;
      if (packet.eligible && packet.matchedAt <= packet.deadline) run.onTime += 1;
      this.latency.add(milliseconds(packet.matchedAt - packet.arrival));
    }
    for (const key of Object.keys(run) as (keyof typeof run)[]) this.counts[key] += run[key];
    this.deadlineProbability.add(run.onTime, run.eligible);
  }

  summary(event: string, sampling: Sampling): SimulatedEventType {
    return { event, ...this.counts, deadlineProbability: this.deadlineProbability.interval(sampling, probabilityBounds),
      latency: this.latency.durations() };
  }
}

class WorkloadMeasurements {
  counts = emptyCounts();
  latency = new Samples({ quantiles: true });
  /** Mean latency of each run that completed a request arriving inside the window, one sample per such run. */
  meanLatency = new Samples();
  deadlineProbability = new ReplicationRatio();
  successfulDeadlineProbability = new ReplicationRatio();
  completionRateFraction = new ReplicationRatio();
  throughput = new Samples();
  gaps = new CompletionGaps();
  offered = new Samples();
  availability = new Samples();
  missionReliability = new Samples();
  firstFailure = new Samples();
  repair = new Samples();
  firstFailures = 0;
  censoredFirstFailures = 0;
  censoredRepairs = 0;
  assertions: AssertionMeasurements[];
  readonly observations: ObservationMeasurements[];
  /** Measures by arriving type, in mix order, for a mix of two or more types. */
  private readonly byEvent?: Map<string, EventTypeMeasurements>;
  /** With a completion type: requests that ended without completing, by the first excluded type they emitted there. */
  private readonly excludedCompletions?: Map<string, number>;

  private readonly authoredCount: number;

  constructor(workload: Workload, review: ArchitectureModel['review']) {
    if (workload.mix && workload.mix.length > 1) {
      this.byEvent = new Map(workload.mix.map(({ event }) => [event, new EventTypeMeasurements()]));
    }
    if (workload.completionEvent !== undefined) this.excludedCompletions = new Map();
    this.assertions = (workload.assertions ?? []).map(assertion => new AssertionMeasurements(assertion));
    const milestones = workload.observations ?? [];
    this.authoredCount = milestones.length;
    this.observations = [...milestones, ...scenarioDeadlines(workload, review?.scenarios)]
      .map(observation => new ObservationMeasurements(observation, workload.deadlineMs));
  }

  addRun(workload: RunWorkload, horizon: Ticks, window: ObservationWindow): void {
    const { counts, readiness } = workload;
    counts.pending = workload.cohortPackets.filter(packet => packet.matchedAt === null && packet.work > 0).length;
    this.addRequestsByEvent(workload.cohortPackets);
    workload.observations?.finish();
    for (const packet of workload.pendingAssertions) {
      const outcomes = this.assertions.map((metric, index) => metric.evaluate(packet, packet.assertionMatches![index], horizon));
      if (packet.cohort && packet.sequence) {
        const failures = outcomes.flatMap((outcome, index) => outcome === false ? [{ index, observed: packet.assertionMatches![index] }] : []);
        if (failures.length) packet.sequence.failedAssertions = failures;
      }
      if (packet.eligible && outcomes.every(outcome => outcome !== null)) counts.successfulEligible += 1;
      if (outcomes.every(outcome => outcome === true)) markSuccessful(packet, window);
    }
    for (const key of Object.keys(this.counts) as (keyof WorkloadCounts)[]) {
      this.counts[key] += counts[key];
    }
    this.deadlineProbability.add(counts.onTime, counts.eligible);
    this.successfulDeadlineProbability.add(counts.successfulOnTime, counts.successfulEligible);
    this.completionRateFraction.add(workload.completionsInWindow, counts.arrivals);
    this.offered.add(window.rate(counts.arrivals));
    this.throughput.add(window.rate(workload.completionsInWindow));
    this.gaps.addRun(workload.completionTimes);
    const { meanMs } = workload.latency.durations();
    if (meanMs !== null) this.meanLatency.add(meanMs);
    this.availability.add(readiness.availableFraction(horizon));
    if (readiness.outageStart !== null) this.censoredRepairs += 1;
    if (!readiness.initiallyReady) return;

    this.firstFailure.add(milliseconds(readiness.firstLoss ?? horizon));
    this.missionReliability.add(Number(readiness.firstLoss === null));
    if (readiness.firstLoss === null) this.censoredFirstFailures += 1;
    else this.firstFailures += 1;
  }

  private addRequestsByEvent(packets: readonly Packet[]): void {
    for (const [event, measures] of this.byEvent ?? []) measures.addRun(packets.filter(packet => packet.event === event));
    if (!this.excludedCompletions) return;
    for (const { matchedAt, work, excludedEvent } of packets) {
      if (matchedAt !== null || work > 0 || excludedEvent === undefined) continue;
      this.excludedCompletions.set(excludedEvent, (this.excludedCompletions.get(excludedEvent) ?? 0) + 1);
    }
  }

  private excludedSummary(): { event: string; requests: number }[] {
    return Array.from(this.excludedCompletions ?? [], ([event, requests]) => ({ event, requests }))
      .sort((first, second) => second.requests - first.requests || (first.event < second.event ? -1 : 1));
  }

  summary(id: string, sampling: Sampling) {
    const { arrivals, observed, eligible } = this.counts;
    const excludedCompletions = this.excludedSummary();
    const { n: repairs, mean: mttrMs } = this.repair.interval(sampling);
    const meanLatency = this.meanLatency.interval(sampling, { minimum: 0 });
    return {
      id, ...this.counts, unobserved: arrivals - observed, rightCensored: arrivals - eligible,
      latency: this.latency.durations(), deadlineProbability: this.deadlineProbability.interval(sampling, probabilityBounds),
      successfulDeadlineProbability: this.successfulDeadlineProbability.interval(sampling, probabilityBounds),
      completionRateFraction: this.completionRateFraction.interval(sampling, { minimum: 0 }),
      offeredPerSecond: this.offered.interval(sampling), throughputPerSecond: this.throughput.interval(sampling),
      longestGap: this.gaps.summary(),
      availability: this.availability.interval(sampling, probabilityBounds), mttfMs: this.firstFailure.interval(sampling),
      missionReliability: this.missionReliability.interval(sampling, probabilityBounds),
      firstFailures: this.firstFailures, censoredFirstFailures: this.censoredFirstFailures,
      mttrMs, repairs, censoredRepairs: this.censoredRepairs, assertions: this.assertions.map(assertion => assertion.summary()),
      ...(meanLatency.n > 0 && { meanLatency }),
      ...(this.authoredCount > 0 && { observations: this.observations.slice(0, this.authoredCount).map(item => item.summary(sampling)) }),
      ...(this.observations.length > this.authoredCount && {
        scenarioDeadlines: this.observations.slice(this.authoredCount).map(item => item.summary(sampling)),
      }),
      ...(this.byEvent && { byEvent: Array.from(this.byEvent, ([event, measures]) => measures.summary(event, sampling)) }),
      ...(excludedCompletions.length > 0 && { excludedCompletions }),
    };
  }
}

/**
 * Per-instance counters. A job counts when the request it serves arrived inside the observation window, the rule the
 * workload counters use, so the two reconcile. Occupancy and the queue at the end are time-based instead.
 */
class InstanceMeasurements {
  execution = new Samples({ quantiles: true });
  waiting = new Samples({ quantiles: true });
  occupied = new Samples({ quantiles: true });
  blocked = new Samples({ quantiles: true });
  blockedBy = new Map<string, Samples>();
  occupancy = new Samples();
  waitingAtEnd = new Samples();
  admitted = 0;
  aborted = 0;
  rejectedBy: Record<RejectionCause, number> = { queueFull: 0, hostDown: 0, noHandler: 0, componentDown: 0 };
  readonly availability = new AvailabilityMeasurements();
  /** Pings whose handler completed, counted when the ping was sent inside the window. */
  pingsAnswered = 0;
  /** Share of the observed up time spent answering pings, one sample per run. */
  readonly monitoringShare = new Samples();

  /**
   * `reportsAvailability`: the instance or its host can fail, or a watchdog watches it, so its summary includes `availability`.
   * `answersPings`: a ping/echo watchdog watches it, so its runs sample `monitoringShare`.
   */
  constructor(readonly reportsAvailability: boolean, readonly answersPings: boolean) {}

  /** A finished job: occupied is service start to finish, and the part that was not processing was blocked. */
  addFinished(job: Job, occupied: Ticks): void {
    this.occupied.add(milliseconds(occupied));
    this.blocked.add(milliseconds(occupied - job.execution!));
    for (const [cause, held] of job.blockedBy ?? []) {
      const samples = this.blockedBy.get(cause) ?? new Samples();
      samples.add(milliseconds(held));
      this.blockedBy.set(cause, samples);
    }
  }

  summary(id: string, sampling: Sampling) {
    const { queueFull, hostDown, noHandler, componentDown } = this.rejectedBy;
    const blockedBy = Array.from(this.blockedBy, ([cause, samples]) => {
      const { n, meanMs } = samples.durations();
      return { id: cause, n, meanMs: meanMs! };
    }).sort((first, second) => second.n * second.meanMs - first.n * first.meanMs || (first.id < second.id ? -1 : 1));
    return {
      id, admitted: this.admitted, execution: this.execution.durations(), waiting: this.waiting.durations(),
      occupied: this.occupied.durations(), blocked: this.blocked.durations(), blockedBy,
      occupancy: this.occupancy.interval(sampling, probabilityBounds), waitingAtEnd: this.waitingAtEnd.interval(sampling),
      rejected: queueFull + hostDown + noHandler + componentDown, rejectedBy: { ...this.rejectedBy }, aborted: this.aborted,
      ...(this.reportsAvailability && { availability: this.availability.summary(sampling) }),
      ...(this.pingsAnswered > 0 && {
        monitoring: { pingsAnswered: this.pingsAnswered, share: this.monitoringShare.interval(sampling, probabilityBounds) },
      }),
    };
  }
}

/** Where an executable instance comes from: a tactic's copy names the instance it copied. */
type InstanceOrigins = Readonly<Record<string, { reference: string; generated?: { sourceId: string } }>>;

/**
 * Each component a saved tactic replicated, with its copies (copies of copies included), as executable instance ids in
 * model order, the original first.
 */
function replicaGroups(instances: readonly Instance[], origins: InstanceOrigins | undefined): string[][] {
  const originalOf = (id: string): string => {
    const source = origins?.[id]?.generated?.sourceId;
    return source === undefined ? id : originalOf(source);
  };
  const groups = new Map<string, string[]>();
  for (const { id } of instances) {
    const original = originalOf(id);
    groups.set(original, [...groups.get(original) ?? [], id]);
  }
  return [...groups.values()].filter(members => members.length > 1);
}

/** A replicated component that can fail and its copies: the share of the window in which at least one served. */
class PoolMeasurements {
  readonly anyServing = new Samples();
  /** Present when a member is a warm spare. */
  readonly spares: SpareMeasurements | null;

  constructor(readonly members: readonly string[], readonly standby: ReadonlySet<string>) {
    this.spares = members.some(member => standby.has(member)) ? new SpareMeasurements() : null;
  }

  summary(sampling: Sampling): SimulatedPool {
    return { members: [...this.members], anyServing: this.anyServing.interval(sampling, probabilityBounds),
      ...(this.spares && { spares: this.spares.summary() }) };
  }
}

class Measurements {
  energy = new Samples();
  observedWindowEnergy = new Samples();
  hosts: Map<string, {
    energy: Samples; windowEnergy: Samples; availability: Samples; utilization: Samples;
    /** Starts ahead of an earlier admitted job, over all runs (`countReordering`). */
    reordered: number;
    scheduling: Host['scheduling'];
  }>;
  instances: Map<string, InstanceMeasurements>;
  connectors: Map<string, ConnectorMeasurements>;
  workloads: Map<string, WorkloadMeasurements>;
  readonly watchdogs: ReadonlyMap<string, WatchdogMeasurements>;
  readonly pools: readonly PoolMeasurements[];
  rejectedDispatches = 0;
  stochastic = false;

  constructor(model: ArchitectureModel, namedConnectors: readonly ResolvedConnector[], plans: readonly WatchPlan[],
    origins: InstanceOrigins | undefined) {
    this.hosts = new Map(model.hosts.map(host => [host.id, {
      energy: new Samples(), windowEnergy: new Samples(), availability: new Samples(), utilization: new Samples(),
      reordered: 0, scheduling: host.scheduling,
    }]));
    const failingHosts = new Set(model.hosts.flatMap(host =>
      host.mttfMs === null && outagesBefore(host, model.experiment.horizonMs).length === 0 ? [] : [host.id]));
    const watched = plans.flatMap(plan => plan.watched);
    const pinged = new Set(watched.flatMap(legs => legs.ping ? [legs.component] : []));
    const restarted = new Set(watched.map(legs => legs.component));
    this.instances = new Map(model.instances.map(instance => [instance.id,
      new InstanceMeasurements(canCrash(instance) || crashesBefore(instance, model.experiment.horizonMs).length > 0
        || failingHosts.has(instance.host) || restarted.has(instance.id), pinged.has(instance.id))]));
    this.watchdogs = watchdogMeasurements(plans, plans.length ? monitoringExpectations(model, namedConnectors) : []);
    const standbyMembers = new Set(model.instances.flatMap(instance => instance.standby ? [instance.id] : []));
    this.pools = replicaGroups(model.instances, origins)
      .filter(members => members.some(id => this.instances.get(id)!.reportsAvailability))
      .map(members => new PoolMeasurements(members, standbyMembers));
    this.connectors = new Map(namedConnectors.map(connector => [connector.reference,
      new ConnectorMeasurements(connector.elements)]));
    this.workloads = new Map(model.workloads.map(workload => [workload.id, new WorkloadMeasurements(workload, model.review)]));
  }

  addRun(hosts: Iterable<HostRuntime>, workloads: RunWorkload[], horizon: Ticks, window: ObservationWindow): void {
    let energy = 0;
    let windowEnergy = 0;
    for (const host of hosts) {
      host.advanceTo(horizon);
      const counters = this.hosts.get(host.definition.id)!;
      counters.energy.add(host.energyJ);
      counters.windowEnergy.add(host.observedWindowEnergyJ);
      counters.availability.add(host.upTime / horizon);
      if (host.availableLaneTime > 0) counters.utilization.add(host.busyLaneTime / host.availableLaneTime);
      for (const instance of host.instances) {
        instance.vacate(horizon);
        instance.lifecycle.finish(horizon);
        const measured = this.instances.get(instance.definition.id)!;
        measured.waitingAtEnd.add(instance.queue.length);
        if (host.observedUpTime > 0) measured.occupancy.add(instance.occupiedWindowTime / host.observedUpTime);
        if (host.observedUpTime > 0 && measured.answersPings) measured.monitoringShare.add(instance.monitoringWindowTime / host.observedUpTime);
      }
      energy += host.energyJ;
      windowEnergy += host.observedWindowEnergyJ;
    }
    this.energy.add(energy);
    this.observedWindowEnergy.add(windowEnergy);
    for (const workload of workloads) this.workloads.get(workload.definition.id)!.addRun(workload, horizon, window);
  }

  summary(): AnalysisResult['simulated'] {
    const sampling: Sampling = { stochastic: this.stochastic };
    return {
      sampling: this.stochastic ? 'stochastic' : 'deterministic',
      energyJ: this.energy.interval(sampling), observedWindowEnergyJ: this.observedWindowEnergy.interval(sampling),
      rejectedDispatches: this.rejectedDispatches,
      hosts: Array.from(this.hosts, ([id, metrics]) => ({
        id, energyJ: metrics.energy.interval(sampling), observedWindowEnergyJ: metrics.windowEnergy.interval(sampling),
        availability: metrics.availability.interval(sampling, probabilityBounds),
        utilization: metrics.utilization.interval(sampling, probabilityBounds),
        ...(metrics.scheduling !== undefined && metrics.scheduling !== 'arrival' && {
          scheduling: metrics.scheduling, reordered: metrics.reordered,
        }),
      })),
      instances: Array.from(this.instances, ([id, metrics]) => metrics.summary(id, sampling)),
      connectors: Array.from(this.connectors, ([id, metrics]) => metrics.summary(id)),
      workloads: Array.from(this.workloads, ([id, metrics]) => metrics.summary(id, sampling)),
      ...(this.watchdogs.size > 0 && { watchdogs: Array.from(this.watchdogs.values(), watchdog => watchdog.summary(sampling)) }),
      ...(this.pools.length > 0 && { pools: this.pools.map(pool => pool.summary(sampling)) }),
    };
  }
}

type RunOptions = {
  replication: number;
  eventLimit: number;
  measurements: Measurements;
  executions: ExecutionRecorder;
  reachable: ReturnType<typeof compileReachability>;
  controllers: RoutingController[];
  namedConnectors: readonly ResolvedConnector[];
  watchPlans: readonly WatchPlan[];
  network: { specification: PhysicalNetwork; ports: PhysicalPorts };
  /** Records the waiting places' depth over time (the first run only, when asked for). */
  depth?: DepthRecorder;
  /** Records the hand-offs and services inside a window (the first run only, when asked for). */
  flow?: FlowRecorder;
};

class SimulationRun {
  private readonly calendar = new EventQueue();
  private readonly hosts = new Map<string, HostRuntime>();
  private readonly instances = new Map<string, InstanceRuntime>();
  /** The pools of replicated components, whose members' life cycles report to them. */
  private readonly pools: PoolServing[] = [];
  /** The pool with a warm spare of each of its members. */
  private readonly standbyPools = new Map<string, StandbyPool>();
  private readonly controllers = new Map<string, ControllerRuntime>();
  private readonly departures = new Map<string, ConnectorSender<Invocation>>();
  /** Connectors waiting for room at a receiver, by the receiver's host. */
  private readonly receiverWatchers = new Map<string, (() => void)[]>();
  private readonly workloads: RunWorkload[];
  private readonly horizon: Ticks;
  private readonly window: ObservationWindow;
  private readonly transport: NetworkTransport;
  /** The network's links, which may have outages at a set time: the device links, or else the site links. */
  private readonly links: readonly { id: string; outages?: { atMs: number; forMs: number }[] }[];
  /** The watchdogs and Heartbeat routines, when the design has a watchdog. */
  private readonly watchdogs: WatchdogRuntime | null = null;
  /** The first run's watchdog decisions for the timeline. */
  private readonly marks: MarkLog | null = null;
  /** The current simulation time in ticks. */
  private now: Ticks = 0;
  private admitted = 0;
  private invocationSequence = 0;
  /** Numbers the system work separately, so that workload invocations keep their identities. */
  private systemSequence = 0;
  scheduledEvents = 0;
  readonly trace: TraceEntry[] = [];
  traceTruncated = false;

  constructor(model: ArchitectureModel, private readonly topology: Topology, private readonly options: RunOptions) {
    const { seed, horizonMs, observationStartMs, observationEndMs } = model.experiment;
    const randomFor = (identity: string) => {
      const draw = randomStream(seed, options.replication, identity);
      return () => {
        options.measurements.stochastic = true;
        return draw();
      };
    };
    this.horizon = ticks(horizonMs);
    this.window = new ObservationWindow(ticks(observationStartMs ?? 0), ticks(observationEndMs ?? horizonMs));
    this.links = model.networkLinks ?? model.siteLinks ?? [];
    this.transport = new NetworkTransport(options.network.specification, this.window,
      (time, callback) => this.schedule(time, EventPriority.Delivery, callback), host => this.hosts.get(host)!.up);

    for (const host of model.hosts) this.hosts.set(host.id, new HostRuntime(host, randomFor(`host:${host.id}`), this.window));
    const poolOf = new Map<string, PoolServing>();
    for (const pool of options.measurements.pools) {
      const serving = new PoolServing(pool.members.filter(member => !pool.standby.has(member)).length, this.window, pool.anyServing);
      this.pools.push(serving);
      for (const member of pool.members) poolOf.set(member, serving);
    }
    for (const instance of model.instances) {
      const component = this.topology.types.get(instance.type)!;
      const origin = randomOrigin(instance);
      const lifecycle = new ComponentLifecycle(options.measurements.instances.get(instance.id)!.availability, this.window,
        { timeline: options.replication === 0, pool: poolOf.get(instance.id), standby: instance.standby === true });
      this.instances.set(instance.id, new InstanceRuntime(instance, component, this.hosts.get(instance.host)!, randomFor(`instance:${origin}`),
        lifecycle, randomFor(`crash:${origin}`)));
    }
    for (const pool of options.measurements.pools) {
      if (!pool.spares) continue;
      const standbyPool = new StandbyPool(pool.members.map(member => this.instances.get(member)!), pool.spares, time => this.window.contains(time));
      for (const member of pool.members) this.standbyPools.set(member, standbyPool);
    }
    for (const controller of options.controllers) {
      const links = this.topology.connections.get(controller.output)!;
      const bindings = links.map(link => ({ link, target: this.targetInstance(link.to) }));
      const owner = this.instances.get(controller.instance)!;
      const localPort = controller.output.slice(controller.instance.length + 1);
      const origin = randomOrigin(owner.definition);
      this.controllers.set(controller.output, new ControllerRuntime(controller, owner, bindings, randomFor(`route:${origin}.${localPort}`)));
    }
    const connectors = this.connectorEnvironment();
    for (const connector of options.namedConnectors) {
      // The watchdog runtime carries a monitoring connector's messages itself.
      if (isMonitoringKind(connector.kind)) continue;
      const counts = options.measurements.connectors.get(connector.reference)!;
      for (const [endpoint, sender] of mountConnector(connector, connectors, counts)) this.departures.set(endpoint, sender);
    }
    if (options.depth) {
      for (const instance of this.instances.values()) {
        options.depth.place(instance.definition.id, 'component', instance.definition.queue,
          () => instance.queue.length, () => instance.refusedFull);
      }
    }
    if (options.watchPlans.length > 0) {
      this.marks = options.replication === 0 ? new MarkLog() : null;
      this.watchdogs = new WatchdogRuntime(options.watchPlans, options.measurements.watchdogs, this.watchdogEnvironment(), this.marks);
      for (const [endpoint, owners] of this.watchdogs.echoOutputs()) this.departures.set(endpoint, this.echoDeparture(endpoint, owners));
    }
    this.workloads = model.workloads.map(definition => {
      const { observations } = options.measurements.workloads.get(definition.id)!;
      return {
        definition, random: randomFor(`workload:${definition.id}`), counts: emptyCounts(),
        ...(definition.mix && definition.mix.length > 1 && { mixRandom: randomFor(`workload-mix:${definition.id}`) }),
        readiness: new Readiness(this.isReachable(definition)),
        injections: 0, completionsInWindow: 0, completionTimes: [], latency: new Samples(), pendingAssertions: [], cohortPackets: [],
        ...(observations.length > 0 && {
          observations: new ObservationRun(observations, definition.requestClass, this.horizon, this.topology.order, time => this.window.contains(time)),
        }),
      };
    });
  }

  run(): void {
    for (const host of this.hosts.values()) {
      this.scheduleHostTransition(host);
      this.scheduleOutages(host);
    }
    for (const link of this.links) {
      for (const { atMs, forMs } of link.outages ?? []) {
        this.schedule(ticks(atMs), EventPriority.HostState, () => this.transport.setLinkUp(link.id, false, this.now));
        this.schedule(ticks(atMs) + ticks(forMs), EventPriority.HostState, () => this.transport.setLinkUp(link.id, true, this.now));
      }
    }
    for (const instance of this.instances.values()) {
      if (instance.serving) this.beginServing(instance);
      this.scheduleCrashes(instance);
    }
    for (const controller of this.controllers.values()) {
      if (controller.definition.telemetry.kind === 'sampled') this.scheduleTelemetry(controller, 0);
    }
    for (const workload of this.workloads) this.scheduleArrival(workload);

    for (let event = this.calendar.next(); event; event = this.calendar.next()) {
      this.now = event.time;
      event.run();
      this.options.depth?.sample(this.now);
    }
    this.watchdogs?.finish(this.horizon, this.window.end - this.window.start);
    for (const pool of this.pools) pool.finish(this.horizon);
    this.options.measurements.addRun(this.hosts.values(), this.workloads, this.horizon, this.window);
  }

  networkSamples(): NetworkSamples {
    return this.transport.samples();
  }

  /** The first run's availability timeline, once `run` finished: a row per component that can fail and per watchdog. */
  availabilityTimeline(): AnalysisResult['availabilityTimeline'] {
    const rows = Array.from(this.instances.values()).flatMap(instance => {
      const role = instance.component.watch ? 'watchdog' as const : 'component' as const;
      const reports = this.options.measurements.instances.get(instance.definition.id)!.reportsAvailability;
      const timeline = instance.lifecycle.timeline();
      return timeline && (reports || role === 'watchdog') ? [{ id: instance.definition.id, role, ...timeline }] : [];
    });
    if (rows.length === 0) return undefined;
    const horizonMs = milliseconds(this.horizon);
    const outages = Array.from(this.hosts.values()).flatMap(({ definition }) => outagesBefore(definition, horizonMs)
      .map(({ atMs, forMs }) => ({ host: definition.id, fromMs: atMs, toMs: Math.min(atMs + forMs, horizonMs) })));
    const crashes = Array.from(this.instances.values()).flatMap(({ definition }) => crashesBefore(definition, horizonMs)
      .map(({ atMs, forMs }) => ({ component: definition.id, fromMs: atMs, toMs: Math.min(atMs + forMs, horizonMs) })));
    return { ...availabilityTimeline(horizonMs, rows, this.marks ?? undefined), ...(outages.length > 0 && { outages }),
      ...(crashes.length > 0 && { crashes }) };
  }

  /** The links' outages at a set time that begin before the horizon. */
  linkOutages(): { link: string; fromMs: number; toMs: number }[] {
    const horizonMs = milliseconds(this.horizon);
    return this.links.flatMap(link => (link.outages ?? []).filter(outage => outage.atMs < horizonMs)
      .map(({ atMs, forMs }) => ({ link: link.id, fromMs: atMs, toMs: Math.min(atMs + forMs, horizonMs) })));
  }

  /**
   * A platform restart of a component occurrence, effective at once. It starts a failed component and aborts and starts
   * a serving one (an unnecessary restart); it does nothing to one that is starting or whose host is down.
   */
  restartInstance(id: string): RestartOutcome {
    const instance = this.instances.get(id)!;
    const { host, lifecycle } = instance;
    const outcome = lifecycle.restart(this.now, instance.startup);
    if (outcome === 'ignored') return outcome;
    this.record('Component restarted', id, outcome === 'unnecessary' ? 'Restarted while it was serving' : 'Restarted after it failed');
    if (outcome === 'unnecessary') {
      host.advanceTo(this.now);
      if (instance.active?.phase === 'processing') host.busy -= 1;
      this.stopInstance(instance, 'The component was restarted before the job settled');
      this.startAvailable(host);
    }
    this.startInstance(instance);
    this.updateReadiness();
    return outcome;
  }

  /**
   * A watchdog suspects `id`: in a pool with a warm spare, the spare that the pool chooses takes over. The suspected
   * member goes off duty and, if it still served, stops at once; the spare starts and serves after its startup time.
   */
  private takeOverFrom(id: string, watchdog: string): void {
    const spareId = this.standbyPools.get(id)?.suspected(id, this.now);
    if (!spareId) return;
    const replaced = this.instances.get(id)!;
    const spare = this.instances.get(spareId)!;
    const wasServing = replaced.serving;
    replaced.lifecycle.standBy(this.now);
    if (wasServing) {
      const { host } = replaced;
      host.advanceTo(this.now);
      if (replaced.active?.phase === 'processing') host.busy -= 1;
      this.stopInstance(replaced, 'A warm spare took over before the job settled');
      this.startAvailable(host);
    }
    this.record('Spare takes over', spareId, `Takes over from ${id}`);
    spare.lifecycle.takeOver(this.now, spare.startup);
    this.marks?.add({ timeMs: milliseconds(this.now), watchdog, component: spareId, kind: 'takeover' });
    this.watchdogs?.tookOver(spareId);
    this.startInstance(spare);
    this.updateReadiness();
  }

  private schedule(time: Ticks, priority: EventPriority, callback: () => void): void {
    if (time > this.horizon) return;
    if (this.scheduledEvents >= this.options.eventLimit) {
      throw new Error('The simulation exceeded its event budget. Shorten the horizon, reduce the replications or input rate, or add a delay to feedback.');
    }
    this.scheduledEvents += 1;
    this.calendar.add(time, priority, callback);
  }

  private record(
    event: string, subject: string, detail: string, invocation?: Invocation, status?: TerminalStatus, routing?: RoutingDecisionEvidence,
  ): TraceEntry | undefined {
    // System work stays out of the trace, which follows the workloads' requests.
    if (this.options.replication > 0 || (invocation && isSystemWork(invocation.packet))) return;
    if (this.trace.length >= MAX_TRACE_ENTRIES) {
      this.traceTruncated = true;
      return;
    }
    const entry: TraceEntry = {
      timeMs: milliseconds(this.now), event, subject, detail, request: invocation?.packet.request ?? null,
      invocation: invocation?.id ?? null, parentInvocation: invocation?.parent ?? null,
      ...(invocation?.definition === undefined ? {} : { definition: invocation.definition }),
      ...(status === undefined ? {} : { status }),
      ...(routing === undefined ? {} : { routing }),
    };
    this.trace.push(entry);
    return entry;
  }

  private isReachable({ target, completion, requestClass }: Workload): boolean {
    return this.options.reachable(target, completion, host => this.hosts.get(host)!.up, requestClass,
      instance => this.instances.get(instance)!.serving);
  }

  /** Re-evaluate every workload's structural readiness after a host or component changed whether it serves. */
  private updateReadiness(): void {
    for (const workload of this.workloads) {
      const { repair } = this.options.measurements.workloads.get(workload.definition.id)!;
      workload.readiness.change(this.isReachable(workload.definition), this.now, repair);
    }
  }

  private createInvocation(packet: Packet, event: string, parent?: Invocation, definition?: string): Invocation {
    return { id: `invocation-${++this.invocationSequence}`, parent: parent?.id ?? null, createdAt: this.now, definition, packet, event,
      call: parent?.call };
  }

  /** The event type a port declares. */
  private portEvent(address: string): string {
    return this.options.network.ports.get(address)!.event;
  }

  /** The type a message of type `event` keeps where `address` expects its own type: itself when it is one, else the port's. */
  private carried(event: string, address: string): string {
    return carriedEventType(this.topology.order, event, this.portEvent(address));
  }

  /**
   * Record a hand-off of a sampled request; `sentAt` is the originating emission in ticks. `sentAs` is the message's
   * type, recorded when it differs from the port's; null for a record that is no message, such as a call's settlement.
   */
  private recordMessage(invocation: Invocation,
    { sentAt, ...message }: Omit<ExecutionMessage, 'timeMs' | 'sentAtMs' | 'invocation' | 'parentInvocation' | 'sentAs'> & { sentAt?: Ticks },
    sentAs: string | null = invocation.event): void {
    const { sequence } = invocation.packet;
    if (!sequence) return;
    appendExecutionMessage(sequence, {
      ...message, ...(sentAs !== null && sentAs !== message.event && { sentAs }), ...(sentAt !== undefined && { sentAtMs: milliseconds(sentAt) }),
      timeMs: milliseconds(this.now), invocation: invocation.id, parentInvocation: invocation.parent,
    });
  }

  private scheduleHostTransition(host: HostRuntime): void {
    const delay = host.randomUp ? host.definition.mttfMs : host.definition.mttrMs;
    if (delay === null) return;
    this.schedule(this.now + exponential(delay, host.random), EventPriority.HostState, () => {
      host.randomUp = !host.randomUp;
      this.setHostUp(host, 'random');
      this.scheduleHostTransition(host);
    });
  }

  /**
   * A component's crashes at a set time: it crashes at each start if it is serving or starting, and at each end it is
   * restarted if it is still down from that crash (a watchdog may have restarted it sooner).
   */
  private scheduleCrashes(instance: InstanceRuntime): void {
    for (const { atMs, forMs } of instance.definition.crashes ?? []) {
      let epoch = -1;
      this.schedule(ticks(atMs), EventPriority.HostState, () => {
        const { phase } = instance.lifecycle;
        if (!instance.host.up || (phase !== 'serving' && phase !== 'starting')) return;
        this.crash(instance, 'A crash at a set time: the component is unavailable until it is restarted');
        epoch = instance.lifecycle.epoch;
      });
      this.schedule(ticks(atMs) + ticks(forMs), EventPriority.HostState, () => {
        if (epoch === instance.lifecycle.epoch && instance.lifecycle.phase === 'failed') this.restartInstance(instance.definition.id);
      });
    }
  }

  /** The host's outages at a set time: it goes down at each start and comes back, if its random process is up, at each end. */
  private scheduleOutages(host: HostRuntime): void {
    for (const { atMs, forMs } of host.definition.outages ?? []) {
      this.schedule(ticks(atMs), EventPriority.HostState, () => {
        host.plannedDown = true;
        this.setHostUp(host, 'outage-begins');
      });
      this.schedule(ticks(atMs) + ticks(forMs), EventPriority.HostState, () => {
        host.plannedDown = false;
        this.setHostUp(host, 'outage-ends');
      });
    }
  }

  private scheduleTelemetry(controller: ControllerRuntime, time: Ticks): void {
    const { telemetry } = controller.definition;
    this.schedule(time, EventPriority.Terminal, () => {
      const { owner } = controller;
      if (owner.serving) {
        const epoch = owner.lifecycle.epoch;
        const reports = controller.sample(this.now);
        this.schedule(this.now + ticks(telemetry.delayMs ?? 0), EventPriority.Terminal, () => {
          for (const [endpoint, report] of reports) {
            this.transmit(endpoint, controller.definition.output, null, () => {
              if (owner.serving && owner.lifecycle.epoch === epoch) controller.applyReport(endpoint, report);
            });
          }
        });
      }
      this.scheduleTelemetry(controller, time + ticks(telemetry.periodMs!));
    });
  }

  /**
   * The host fails or is repaired when its random process or an outage at a set time changes whether it is up. Its
   * components stop with it, and start again when it is repaired. A change that leaves it as it was does nothing.
   */
  private setHostUp(host: HostRuntime, cause: 'random' | 'outage-begins' | 'outage-ends'): void {
    const up = host.randomUp && !host.plannedDown;
    if (up === host.up) return;
    host.advanceTo(this.now);
    host.up = up;
    const detail = cause === 'random'
      ? (host.up ? 'Host is available' : 'Host is unavailable')
      : `An outage at a set time ${cause === 'outage-begins' ? 'begins' : 'ends'}`;
    this.record(host.up ? 'Host repaired' : 'Host failed', host.definition.id, detail);
    if (!host.up) {
      host.busy = 0;
      for (const instance of host.instances) {
        instance.lifecycle.hostFailed(this.now);
        this.stopInstance(instance, 'The host failed before the job settled');
      }
    } else {
      // With startup time 0 a component serves here, before the network learns of the repair, as it did before startup times.
      for (const instance of host.instances) {
        instance.lifecycle.hostRepaired(this.now, instance.startup);
        this.startInstance(instance);
      }
      this.transport.deviceRepaired(host.definition.id, this.now);
      this.notifyConnectorBuffers(host);
    }
    this.updateReadiness();
  }

  /** The component began serving: at time 0, at the end of its startup, or at once on a start that needs no startup. */
  private beginServing(instance: InstanceRuntime): void {
    this.watchdogs?.began(instance.definition.id);
    this.standbyPools.get(instance.definition.id)?.served(instance.definition.id, this.now);
    if (!canCrash(instance.definition)) return;
    const epoch = instance.lifecycle.epoch;
    this.schedule(this.now + exponential(instance.definition.mttfMs!, instance.crashRandom), EventPriority.HostState, () => {
      if (instance.lifecycle.epoch === epoch) this.crash(instance);
    });
  }

  /** After a restart or a host repair: serve now when the component needs no startup, else after its startup time. */
  private startInstance(instance: InstanceRuntime): void {
    const { lifecycle } = instance;
    // A member off duty that came back stands by; it starts only when it takes over.
    if (lifecycle.standingBy) return;
    if (lifecycle.serving) {
      this.beginServing(instance);
      return;
    }
    const epoch = lifecycle.epoch;
    this.schedule(this.now + instance.startup, EventPriority.HostState, () => {
      if (lifecycle.epoch !== epoch) return;
      lifecycle.started(this.now);
      this.record('Component serves', instance.definition.id, 'The component finished its startup');
      this.beginServing(instance);
      this.notifyConnectorBuffers(instance.host);
      this.updateReadiness();
    });
  }

  private crash(instance: InstanceRuntime, detail = 'The component is unavailable until it is restarted'): void {
    const { host, lifecycle } = instance;
    this.record('Component crashed', instance.definition.id, detail);
    host.advanceTo(this.now);
    if (instance.active?.phase === 'processing') host.busy -= 1;
    lifecycle.crash(this.now);
    this.stopInstance(instance, 'The component crashed before the job settled');
    this.updateReadiness();
    this.startAvailable(host);
  }

  /**
   * Abort a component's running and waiting jobs and reset its local state and its routing policies. The caller has
   * already released the processor lane of a job that was processing.
   */
  private stopInstance(instance: InstanceRuntime, reason: string): void {
    this.watchdogs?.stopped(instance.definition.id);
    const jobs = instance.active ? [instance.active, ...instance.queue] : instance.queue;
    instance.vacate(this.now);
    instance.queue = [];
    instance.state = instance.component.initialState;
    for (const job of jobs) {
      job.phase = 'finished';
      const measured = this.windowed(instance, job.invocation);
      if (measured) measured.aborted += 1;
      this.record('Aborted', job.address, reason, job.invocation, 'aborted');
      this.settleJob(job, 'aborted');
      this.endWork(job.invocation.packet);
    }
    for (const controller of this.controllers.values()) {
      if (controller.owner === instance) controller.reset();
    }
  }

  /** An instance's counters, when the request this invocation serves arrived inside the observation window. */
  private windowed(instance: InstanceRuntime, invocation: Invocation): InstanceMeasurements | undefined {
    return invocation.packet.cohort ? this.options.measurements.instances.get(instance.definition.id) : undefined;
  }

  /** Register live work of a request: an admitted job, a hand-off or timer under way, or an item a connector holds. */
  private beginWork(packet: Packet): void {
    packet.work += 1;
  }

  /** End one item of live work. A request whose last work ends before it completed is lost. */
  private endWork(packet: Packet): void {
    packet.work -= 1;
    if (packet.work === 0 && packet.matchedAt === null && packet.cohort) packet.workload!.counts.lost += 1;
  }

  /** Run `step` as one item of live work, so the work it hands on is registered before this item ends. */
  private asWork(packet: Packet, step: () => void): () => void {
    this.beginWork(packet);
    return () => {
      step();
      this.endWork(packet);
    };
  }

  private scheduleArrival(source: RunWorkload): void {
    const { schedule, startMs, intervalMs, untilMs } = source.definition;
    const count = source.injections;
    if (schedule === 'once' && count > 0) return;

    const start = ticks(startMs);
    let time = start;
    if (schedule === 'periodic') time += count * ticks(intervalMs!);
    if (schedule === 'poisson') time = (count ? this.now : start) + exponential(intervalMs!, source.random);
    if (untilMs !== null && ticks(untilMs) <= time) return;
    this.schedule(time, EventPriority.Delivery, () => this.arrive(source));
  }

  /** The type of an arriving message: from the workload's mix, with one draw when it has several types, else the target's type. */
  private arrivingEvent({ definition, mixRandom }: RunWorkload): string {
    const { mix, target } = definition;
    if (!mix?.length) return this.portEvent(target);
    if (!mixRandom) return mix[0].event;
    let threshold = mixRandom();
    for (const { event, share } of mix) {
      threshold -= share;
      if (threshold < 0) return event;
    }
    return mix[mix.length - 1].event;
  }

  private arrive(source: RunWorkload): void {
    const deadline = this.now + ticks(source.definition.deadlineMs);
    source.injections += 1;
    const cohort = this.window.contains(this.now);
    const event = this.arrivingEvent(source);
    const packet: Packet = {
      request: `${source.definition.id}:${source.injections}`, event, workload: source,
      arrival: this.now, deadline, eligible: cohort && deadline <= this.horizon, cohort, matchedAt: null, work: 0,
    };
    if (source.definition.assertions?.length) {
      packet.assertionMatches = source.definition.assertions.map(() => 0);
      source.pendingAssertions.push(packet);
    }
    if (cohort) {
      source.counts.arrivals += 1;
      source.cohortPackets.push(packet);
      source.observations?.offer(this.now);
    }
    if (packet.eligible) {
      source.counts.eligible += 1;
      if (!packet.assertionMatches) source.counts.successfulEligible += 1;
    }
    packet.sequence = this.options.executions.start(source.definition.id, packet.request,
      this.options.replication + 1, source.injections, milliseconds(this.now));
    const invocation = this.createInvocation(packet, event, undefined, source.definition.id);
    const targetEvent = this.portEvent(source.definition.target);
    this.record('Arrival', source.definition.target,
      `Workload ${source.definition.id}${event === targetEvent ? '' : `, as ${event}`}`, invocation);
    if (packet.sequence) this.recordMessage(invocation, { kind: 'arrival', from: null, to: source.definition.target, event: targetEvent });
    this.asWork(packet, () => this.admit(source.definition.target, invocation))();
    this.scheduleArrival(source);
  }

  private targetInstance(address: string): InstanceRuntime {
    return this.instances.get(this.topology.inputs.get(address)!.instanceId)!;
  }

  /** Offer an input to its instance. Returns whether the instance admitted it. */
  private admit(address: string, invocation: Invocation, settle?: Job['settle'], continuation = false): boolean {
    const input = this.topology.inputs.get(address)!;
    const instance = this.instances.get(input.instanceId)!;
    if (!instance.serving || (!continuation && !instance.canAccept())) {
      const [cause, reason] = admissionRefusal(instance);
      this.reject(address, invocation, reason, { instance, cause });
      settle?.('rejected');
      return false;
    }
    const { packet } = invocation;
    const job: Job = {
      input, instance, invocation, address, settle, order: this.admitted++, admittedAt: this.now, continuation, phase: 'waiting',
      system: isSystemWork(packet), priority: packet.workload?.definition.priority ?? 0, deadline: packet.deadline,
    };
    instance.enqueue(job);
    this.beginWork(invocation.packet);
    const measured = this.windowed(instance, invocation);
    if (measured) measured.admitted += 1;
    this.record('Admitted', address, continuation ? 'Reply resumes its caller' : 'Input accepted', invocation);
    this.startAvailable(instance.host);
    return true;
  }

  private reject(address: string, invocation: Invocation, reason: string, at?: { instance: InstanceRuntime; cause: RejectionCause }): void {
    if (!at) this.options.measurements.rejectedDispatches += 1;
    else {
      const measured = this.windowed(at.instance, invocation);
      if (measured) measured.rejectedBy[at.cause] += 1;
      if (at.cause === 'queueFull') at.instance.refusedFull += 1;
    }
    if (invocation.packet.cohort) invocation.packet.workload!.counts.rejected += 1;
    this.record('Rejected', address, reason, invocation, 'rejected');
  }

  /**
   * Fill the host's free lanes. Each idle instance offers the job its host's policy picks from its queue, and the lane
   * takes the offer that goes first: under first come, first served the oldest admitted job.
   */
  private startAvailable(host: HostRuntime): void {
    const policy = host.definition.scheduling ?? 'arrival';
    if (policy !== 'arrival') {
      // The lane chooses once every job released at this tick is in: one choice per host and tick.
      if (!host.choicePending) {
        host.choicePending = true;
        this.schedule(this.now, EventPriority.LaneChoice, () => {
          host.choicePending = false;
          this.fillLanes(host, policy);
        });
      }
      return;
    }
    this.fillLanes(host, policy);
  }

  private fillLanes(host: HostRuntime, policy: NonNullable<Host['scheduling']>): void {
    while (host.up && host.busy < host.definition.slots) {
      let chosen: Job | undefined;
      let chosenIndex = 0;
      let earliestOffered = Infinity;
      for (const instance of host.instances) {
        if (instance.active || instance.queue.length === 0) continue;
        const index = offeredIndex(policy, instance.queue);
        const next = instance.queue[index];
        earliestOffered = Math.min(earliestOffered, next.order);
        const goesFirst = !chosen || (policy === 'arrival' ? next.order < chosen.order : compareWaiting(policy, next, chosen) < 0);
        if (goesFirst) {
          chosen = next;
          chosenIndex = index;
        }
      }
      if (!chosen) break;
      if (policy !== 'arrival') this.countReordering(host, chosen, earliestOffered);
      this.startService(chosen, chosenIndex);
    }
    this.notifyConnectorBuffers(host);
  }

  /**
   * Count a start of an observed request's job ahead of a job admitted earlier: one another instance offered, or one
   * waiting in the same queue. A reply resuming its caller is not counted, because it goes first under every policy.
   */
  private countReordering(host: HostRuntime, job: Job, earliestOffered: number): void {
    if (job.continuation || !job.invocation.packet.cohort) return;
    if (earliestOffered < job.order || job.instance.queue.some(waiting => waiting.order < job.order)) {
      this.options.measurements.hosts.get(host.definition.id)!.reordered += 1;
    }
  }

  private startService(job: Job, index: number): void {
    const { instance, input, invocation } = job;
    instance.queue.splice(index, 1);
    const requestClass = invocation.packet.workload?.definition.requestClass;
    const guard = input.choose(instance.state, requestClass, invocation.event);
    if (!guard) {
      job.phase = 'finished';
      const reason = input.typed ? `No handler guard matches the current state, request class and event type ${invocation.event}`
        : 'No handler guard matches the current state and request class';
      this.reject(job.address, invocation, reason, { instance, cause: 'noHandler' });
      this.settleJob(job, 'rejected');
      this.endWork(invocation.packet);
      return;
    }
    instance.occupy(job, this.now);
    this.windowed(instance, invocation)?.waiting.add(milliseconds(this.now - job.admittedAt));
    job.phase = 'processing';
    instance.host.advanceTo(this.now);
    instance.host.busy += 1;
    const selected = this.chooseOutcome(guard, instance.random);
    this.record('Service starts', job.address, `Duration ${selected.durationMs} ms`, invocation);
    this.schedule(this.now + ticks(selected.durationMs), EventPriority.ServiceFinish, () => this.finishService(job, selected));
  }

  private chooseOutcome(guard: Guard, random: () => number): Outcome {
    if (guard.alternatives.length === 1) return guard.alternatives[0];
    let threshold = random() * guard.totalWeight;
    for (const outcome of guard.alternatives) {
      threshold -= outcome.probability;
      if (threshold < 0) return outcome;
    }
    return guard.alternatives[guard.alternatives.length - 1];
  }

  private finishService(job: Job, outcome: Outcome): void {
    if (job.phase !== 'processing') return;
    const { instance, invocation } = job;
    instance.host.advanceTo(this.now);
    instance.host.busy -= 1;
    job.phase = 'emitting';
    job.execution = ticks(outcome.durationMs);
    this.windowed(instance, invocation)?.execution.add(milliseconds(job.execution));
    this.options.flow?.service(instance.definition.id, job.admittedAt, job.startedAt!, this.now);
    this.record('Service finishes', job.address, 'Processor lane released', invocation);
    if (outcome.nextState !== undefined) {
      instance.state = outcome.nextState;
      this.record('State changes', instance.definition.id, `Entered state ${outcome.nextState}`, invocation);
    }
    this.scheduleTimers(job, outcome.timers ?? []);
    this.emitFrom(job, outcome, 0);
    this.startAvailable(instance.host);
  }

  private scheduleTimers(job: Job, timers: NonNullable<Outcome['timers']>): void {
    const { instance, invocation } = job;
    const epoch = instance.lifecycle.epoch;
    for (const timer of timers) {
      const address = `${instance.definition.id}.${timer.input}`;
      const timed = this.createInvocation(invocation.packet, this.carried(invocation.event, address), invocation, address);
      this.record('Timer scheduled', address, `Delay ${timer.delayMs} ms`, timed);
      this.schedule(this.now + ticks(timer.delayMs), EventPriority.Delivery, this.asWork(timed.packet, () => {
        if (instance.lifecycle.epoch !== epoch) {
          this.record('Aborted', address, 'Timer belonged to an earlier execution of the component', timed, 'aborted');
          return;
        }
        this.admit(address, timed);
      }));
    }
  }

  private emitFrom(job: Job, outcome: Outcome, next: number): void {
    if (job.phase !== 'emitting') return;
    this.releaseHold(job);
    const { invocation } = job;
    for (let position = next; position < outcome.emit.length; position += 1) {
      const port = outcome.emit[position];
      const address = `${job.instance.definition.id}.${port}`;
      const message = this.emission(invocation, address, outcome.emitAs?.[port]);
      const portEvent = this.portEvent(address);
      const output = this.record('Output', address, message.event === portEvent ? 'Event emitted' : `Event emitted as ${message.event}`, invocation);
      this.observe(address, invocation.packet, message.event, output);
      const departure = this.departures.get(address);
      if (departure) {
        job.hold = { cause: departure.holder, since: this.now };
        departure.depart({ item: message, resume: () => this.emitFrom(job, outcome, position + 1),
          stillWaiting: () => job.phase === 'emitting', caller: () => this.callerHandle(job) });
        return;
      }
      const links = this.topology.connections.get(address);
      if (!links) {
        if (invocation.packet.sequence) this.recordMessage(message, { kind: 'output', from: address, to: null, event: portEvent });
        continue;
      }

      job.hold = { cause: this.targetInstance(links[0].to).definition.id, since: this.now };
      this.send(links, message, () => this.emitFrom(job, outcome, position + 1), reason => this.failCaller(job, reason));
      return;
    }
    this.record('Completed', job.address, 'Invocation completed', invocation, 'completed');
    this.finishJob(job, 'completed');
  }

  /**
   * What an emission on `address` sends: the handled message itself when its type travels on unchanged, otherwise the
   * same message carrying the sent type (`sentAs`, else the port's type). The job's own invocation keeps the handled type.
   */
  private emission(invocation: Invocation, address: string, sentAs?: string): Invocation {
    const event = sentEventType(this.topology.order, invocation.event, this.portEvent(address), sentAs);
    return event === invocation.event ? invocation : { ...invocation, event };
  }

  /** A blocking call failed or timed out: the caller's handler stops here and emits nothing further (an exception). */
  private failCaller(job: Job, reason: string): void {
    if (job.phase !== 'emitting') return;
    this.record('Call failed', job.address, reason, job.invocation, 'failed');
    this.finishJob(job, 'failed');
  }

  private finishJob(job: Job, status: 'completed' | 'failed'): void {
    const { instance } = job;
    job.phase = 'finished';
    this.releaseHold(job);
    this.windowed(instance, job.invocation)?.addFinished(job, this.now - job.startedAt!);
    instance.vacate(this.now);
    this.settleJob(job, status);
    this.startAvailable(instance.host);
    this.endWork(job.invocation.packet);
  }

  /** The emitting job resumes or ends: add the time since it was held to its cause. */
  private releaseHold(job: Job): void {
    const { hold } = job;
    if (!hold) return;
    job.hold = undefined;
    const held = this.now - hold.since;
    if (held === 0) return;
    job.blockedBy ??= new Map();
    job.blockedBy.set(hold.cause, (job.blockedBy.get(hold.cause) ?? 0) + held);
  }

  /** An emission of type `event` at `address`: milestones, assertions, and the completion of its request. */
  private observe(address: string, packet: Packet, event: string, output?: TraceEntry): void {
    if (!packet.workload) return;
    const { definition, counts, observations, latency } = packet.workload;
    if (packet.cohort && observations) {
      const observed = observations.observe(address, packet, this.now, event);
      if (output && observed) {
        const milestones = observed.filter(item => !item.id.startsWith('@'));
        if (milestones.length) output.observations = milestones;
      }
    }
    if (packet.assertionMatches) {
      for (const [index, assertion] of definition.assertions!.entries()) {
        if (assertion.output === address && (assertion.withinMs === undefined || this.now <= packet.arrival + ticks(assertion.withinMs))) {
          packet.assertionMatches[index] += 1;
        }
      }
    }
    if (address !== definition.completion) return;
    if (definition.completionEvent !== undefined && !this.topology.order.isA(event, definition.completionEvent)) {
      packet.excludedEvent ??= event;
      return;
    }
    if (packet.matchedAt !== null) {
      if (packet.cohort) counts.duplicates += 1;
      return;
    }
    packet.matchedAt = this.now;
    if (!packet.assertionMatches) markSuccessful(packet, this.window);
    if (!packet.cohort) return;
    counts.observed += 1;
    if (packet.eligible && this.now <= packet.deadline) counts.onTime += 1;
    const latencyMs = milliseconds(this.now - packet.arrival);
    this.options.measurements.workloads.get(definition.id)!.latency.add(latencyMs);
    latency.add(latencyMs);
  }

  private settleJob(job: Job, status: TerminalStatus): void {
    const { settle } = job;
    if (settle) this.schedule(this.now, EventPriority.Terminal, () => settle(status));
  }

  private transfer(source: string, target: string, invocation: Invocation, delayMs: number, arrive: () => void,
    { immediate = false, messageKind = 'async', blocking, sentAt = invocation.createdAt }: TransferOptions = {}): void {
    const arrival = this.asWork(invocation.packet, arrive);
    const receive = messageKind && invocation.packet.sequence ? () => {
      this.recordMessage(invocation, { kind: messageKind, from: source, to: target, event: this.portEvent(source), sentAt,
        connection: invocation.definition, ...(blocking !== undefined && { blocking }) });
      arrival();
    } : arrival;
    const transmit = () => this.transmit(source, target, invocation.event, receive, invocation);
    const delay = ticks(delayMs);
    if (immediate || delay === 0) transmit();
    else this.schedule(this.now + delay, EventPriority.Delivery, transmit);
  }

  /** Carry a payload of type `event` (null: a control frame) between the hosts of two ports, sized by that type. */
  private transmit(source: string, target: string, event: string | null, arrive: () => void, invocation?: Invocation): void {
    const { ports } = this.options.network;
    const fromHost = ports.get(source)!.host;
    const toHost = ports.get(target)!.host;
    if (fromHost === toHost) return arrive();
    const sent = this.transport.send({ fromHost, toHost, event, time: this.now }, arrive, hop => {
      const entry = this.record('Network hop', hop.id, `${event ?? 'Control frame'}, ${hop.bytes} bytes from ${hop.from} to ${hop.to}. `
        + `Serializes at ${milliseconds(hop.starts)} ms and arrives at ${milliseconds(hop.arrives)} ms.`, invocation);
      if (entry) entry.definition = `network-link:${hop.id}`;
    });
    if (!sent) throw new Error(`No physical network path carries ${event ?? 'the control frame'} from ${fromHost} to ${toHost}.`);
  }

  /** The emitting job of a call, with the host execution it called in. */
  private callerHandle(job: Job): CallerHandle<Invocation> {
    const { instance } = job;
    const epoch = instance.lifecycle.epoch;
    return { item: job.invocation, alive: () => instance.serving && instance.lifecycle.epoch === epoch, fail: reason => this.failCaller(job, reason) };
  }

  /** The services a mounted connector uses; it reaches the simulation only through these. */
  private connectorEnvironment(): ConnectorEnvironment<Invocation> {
    const priority = { delivery: EventPriority.Delivery, timeout: EventPriority.Timeout } as const;
    return {
      now: () => this.now,
      schedule: (delay, action, kind = 'delivery') => this.schedule(this.now + delay, priority[kind], action),
      holdsItems: (reference, capacity, depth, losses) => this.options.depth?.place(reference, 'connector', capacity, depth, losses),
      derive: (parent, connector) => this.createInvocation(parent.packet, parent.event, parent, `connector-instance:${connector}`),
      retype: (item, event) => item.event === event ? item : { ...item, event },
      joinedEvent: (events, roleEvent) => joinedEventType(this.topology.order, events, roleEvent),
      transfer: (source, target, item, delayMs, arrive, options) => this.transfer(source, target, item, delayMs, arrive, options),
      transmit: (source, target, item, arrive, control = false) => this.transmit(source, target, control ? null : item.event, arrive, item),
      noteHandOff: (kind, source, target, item) => {
        if (item.packet.sequence) this.recordMessage(item, { kind, from: source, to: target, event: this.portEvent(source),
          sentAt: item.createdAt, connection: item.definition });
      },
      canAdmit: address => this.targetInstance(address).canAccept(),
      admit: (address, item, settle, continuation) => this.admit(address, item, settle, continuation),
      executionOf: address => {
        const receiver = this.targetInstance(address);
        return { up: receiver.serving, epoch: receiver.lifecycle.epoch };
      },
      memberAt: address => this.targetInstance(address).definition.id,
      beginWork: item => this.beginWork(item.packet),
      endWork: item => this.endWork(item.packet),
      asWork: (item, step) => this.asWork(item.packet, step),
      record: (name, subject, detail, item, status) => this.record(name, subject, detail, item, status),
      countRejection: item => {
        if (item.packet.cohort) item.packet.workload!.counts.rejected += 1;
      },
      inWindow: item => item.packet.cohort,
      topicOf: item => item.packet.workload?.definition.requestClass,
      requestOf: item => item.packet,
      watchReceiver: (address, wake) => {
        const host = this.targetInstance(address).host.definition.id;
        const watchers = this.receiverWatchers.get(host) ?? [];
        watchers.push(wake);
        this.receiverWatchers.set(host, watchers);
      },
    };
  }

  /** The services the watchdog runtime uses; it reaches the simulation only through these. */
  private watchdogEnvironment(): WatchdogEnvironment {
    const { ports, specification } = this.options.network;
    return {
      now: () => this.now,
      schedule: (delay, kind, action) => this.schedule(this.now + delay, kind === 'round' ? EventPriority.Delivery : EventPriority.Timeout, action),
      inWindow: time => this.window.contains(time),
      condition: id => {
        const instance = this.instances.get(id)!;
        if (instance.serving) return { state: 'serving' };
        if (instance.lifecycle.standingBy) return { state: 'standing-by' };
        const since = instance.lifecycle.crashedAt;
        return since === null ? { state: 'unavailable' } : { state: 'crashed', since };
      },
      startupOf: id => this.instances.get(id)!.startup,
      restart: id => this.restartInstance(id),
      suspected: (id, watchdog) => this.takeOverFrom(id, watchdog),
      carry: (source, target, delayMs, arrive, onLink) => {
        const { event } = ports.get(source)!;
        const carry = () => this.carryMonitoring(source, target, event, arrive, onLink);
        const delay = ticks(delayMs);
        if (delay === 0) carry();
        else this.schedule(this.now + delay, EventPriority.Delivery, carry);
        return specification.bytes(event);
      },
      offerPing: (address, ping) => {
        if (!this.topology.inputs.has(address)) return;
        const event = this.portEvent(address);
        const packet: Packet = { request: `ping:${++this.systemSequence}`, event, arrival: this.now, deadline: this.now, eligible: false,
          cohort: false, matchedAt: null, work: 0, ping };
        this.admit(address, { id: `system-${this.systemSequence}`, parent: null, createdAt: this.now, definition: address, packet, event });
      },
    };
  }

  /** A monitoring message over the network, outside the trace; `onLink` hears each hop's serialization inside the window. */
  private carryMonitoring(source: string, target: string, event: string, arrive: () => void,
    onLink: (link: string, direction: string, busy: Ticks) => void): void {
    const { ports } = this.options.network;
    const fromHost = ports.get(source)!.host;
    const toHost = ports.get(target)!.host;
    if (fromHost === toHost) return arrive();
    const sent = this.transport.send({ fromHost, toHost, event, time: this.now }, arrive,
      hop => onLink(hop.id, `${hop.id}:${hop.from}>${hop.to}`, this.window.overlap(hop.starts, hop.finishes)));
    if (!sent) throw new Error(`No physical network path carries ${event} from ${fromHost} to ${toHost}.`);
  }

  /** A watched component's echo output: the echo of a ping goes to the watchdog runtime, and the emitting job goes on. */
  private echoDeparture(endpoint: string, { watchdog, component }: { watchdog: string; component: string }): ConnectorSender<Invocation> {
    const owner = this.options.measurements.instances.get(component)!;
    return {
      holder: watchdog,
      depart: ({ item, resume }) => {
        const { ping } = item.packet;
        if (this.watchdogs!.echoed(endpoint, ping) && this.window.contains(ping!.sentAt)) owner.pingsAnswered += 1;
        resume();
      },
    };
  }

  private notifyConnectorBuffers(host: HostRuntime): void {
    for (const wake of this.receiverWatchers.get(host.definition.id) ?? []) wake();
  }

  private send(links: Connection[], parent: Invocation, resume: () => void, fail: (reason: string) => void): void {
    const first = links[0];
    const protocol = connectorProtocols[first.mode];
    if (protocol.recipients === 'policy') {
      const controller = this.controllers.get(first.from)!;
      const sentAt = this.now;
      const decisionTime = sentAt + ticks(controller.definition.implicit ? first.delayMs : 0);
      const dispatch = this.asWork(parent.packet, () => this.dispatch(controller, parent, sentAt));
      if (decisionTime === sentAt) dispatch();
      else this.schedule(decisionTime, EventPriority.Delivery, dispatch);
      resume();
      return;
    }
    if (protocol.release === 'terminal') {
      this.call(first, this.createInvocation(parent.packet, parent.event, parent, first.id), resume, fail);
      return;
    }
    for (const link of links) this.offer(link, this.createInvocation(parent.packet, parent.event, parent, link.id));
    resume();
  }

  /** A queued hand-off: the delay is transfer latency, and the sender has already moved on. */
  private offer(link: Connection, invocation: Invocation): void {
    this.record('Offer', link.to, 'Queued handoff sent', invocation);
    this.options.flow?.item(link.id, this.now);
    this.transfer(link.from, link.to, invocation, link.delayMs, () => this.admit(link.to, invocation));
  }

  /** A blocking call: its settlement returns over the same delay as the request, and a failed callee fails the caller. */
  private call(link: Connection, invocation: Invocation, resume: () => void, fail: (reason: string) => void): void {
    const settle = (status: TerminalStatus) => {
      const sentAt = this.now;
      const settleBack = () => this.transmit(link.to, link.from, null, () => {
        if (invocation.packet.sequence) this.recordMessage(invocation, {
          kind: 'return', from: link.to, to: link.from, event: `Settlement (${status})`, sentAt, connection: link.id,
        }, null);
        if (status === 'completed') resume();
        else fail(`The call over ${link.id} was ${status}`);
      }, invocation);
      if (link.delayMs > 0) this.schedule(this.now + ticks(link.delayMs), EventPriority.Delivery, settleBack);
      else settleBack();
    };
    this.record('Offer', link.to, 'Blocking call sent', invocation);
    this.options.flow?.item(link.id, this.now);
    this.transfer(link.from, link.to, invocation, link.delayMs, () => this.admit(link.to, invocation, settle),
      { messageKind: 'call', blocking: true });
  }

  private dispatch(controller: ControllerRuntime, parent: Invocation, sentAt: Ticks): void {
    const { id, output, implicit, definition } = controller.definition;
    const invocation = this.createInvocation(parent.packet, parent.event, parent, id);
    const explain = this.options.replication === 0 && this.trace.length < MAX_TRACE_ENTRIES;
    let evidence: RoutingDecisionEvidence | undefined;
    const selected = controller.policy.choose(controller.targets(this.now, explain), invocation.id, controller.random,
      explain ? decision => { evidence = decision; } : undefined);
    this.record('Routing decision', output, selected ? `Selected ${selected.id}` : 'No destination selected', invocation, undefined, evidence);
    if (!selected) {
      this.reject(output, invocation, 'The routing policy had no eligible destination');
      return;
    }
    const { link } = controller.bindings.find(binding => binding.link.to === selected.id)!;
    const sent = { ...invocation, definition: link.id };
    this.record('Dispatched', link.to, `Connection ${link.id}`, sent);
    this.options.flow?.item(link.id, sentAt);
    const settle = definition.onSettle?.length ? this.routeSettlement(controller, link.to, invocation) : undefined;
    const deliver = () => this.admit(link.to, sent, settle);
    this.transfer(link.from, link.to, sent, implicit ? 0 : link.delayMs, deliver, { immediate: implicit, sentAt });
  }

  private routeSettlement(controller: ControllerRuntime, from: string, invocation: Invocation): (status: TerminalStatus) => void {
    const { owner } = controller;
    const epoch = owner.lifecycle.epoch;
    const delay = ticks(controller.definition.telemetry.terminalDelayMs ?? 0);
    return status => this.schedule(this.now + delay, EventPriority.Terminal, () =>
      this.transmit(from, controller.definition.output, null, () => {
        if (!owner.serving || owner.lifecycle.epoch !== epoch) return;
        controller.policy.settle(invocation.id);
        this.record('Routing feedback', controller.definition.output, `Offer settled as ${status}`, invocation);
      }, invocation));
  }
}

function unreachableOutputs(model: ArchitectureModel, summaries: AnalysisResult['simulated']['workloads'],
  reachable: ReturnType<typeof compileReachability>) {
  const definitions = new Map(model.workloads.map(workload => [workload.id, workload]));
  const unreachable: NonNullable<AnalysisResult['unreachableOutputs']> = [];
  for (const summary of summaries) {
    const { id: workloadId, target, completion, requestClass } = definitions.get(summary.id)!;
    const hasPath = (output: string) => reachable(target, output, () => true, requestClass);
    if (summary.arrivals && !summary.observed && !hasPath(completion)) unreachable.push({ workloadId });
    for (const { id, output, applicable, observed } of summary.observations ?? []) {
      if (applicable && !observed && !hasPath(output)) unreachable.push({ workloadId, milestoneId: id });
    }
  }
  return unreachable;
}

/** Execute a validated snapshot. An exhausted budget throws without returning partial results. */
export function simulate(model: ArchitectureModel, elaborated: ElaboratedArchitecture,
  namedConnectors: readonly ResolvedConnector[], network: PhysicalNetwork, origins?: InstanceOrigins,
  { queueDepth = false, flow }: { queueDepth?: boolean; flow?: FlowRequest } = {}): AnalysisResult {
  const { model: executable, controllers } = elaborated;
  const topology = compile(executable);
  const reachable = compileReachability(executable, namedConnectors, network);
  const transport = { specification: network, ports: physicalPorts(executable) };
  const instanceTypes = new Map(executable.instances.map(instance => [instance.id, instance.type]));
  const plans = watchPlans(namedConnectors, instance => topology.types.get(instanceTypes.get(instance) ?? ''));
  const measurements = new Measurements(executable, namedConnectors, plans, origins);
  const executions = new ExecutionRecorder(executable, origins);
  const { experiment } = executable;
  let processedEvents = 0;
  let trace: TraceEntry[] = [];
  let traceTruncated = false;
  let timeline: AnalysisResult['availabilityTimeline'];
  let linkOutages: NonNullable<AnalysisResult['linkOutages']> = [];
  const networkSamples: NetworkSamples[] = [];
  const depth = queueDepth ? new DepthRecorder(ticks(experiment.observationStartMs ?? 0),
    ticks(experiment.observationEndMs ?? experiment.horizonMs)) : undefined;
  // A window longer than the run is the run.
  const flowRecorder = flow ? new FlowRecorder({ ...flow, windowMs: Math.min(flow.windowMs, experiment.horizonMs) }) : undefined;

  for (let replication = 0; replication < experiment.replications; replication += 1) {
    const run = new SimulationRun(executable, topology, {
      replication, measurements, executions, reachable, controllers, namedConnectors, watchPlans: plans, network: transport,
      eventLimit: MAX_EVENTS - processedEvents, ...(replication === 0 && depth && { depth }),
      ...(replication === 0 && flowRecorder && { flow: flowRecorder }),
    });
    run.run();
    networkSamples.push(run.networkSamples());
    processedEvents += run.scheduledEvents;
    if (replication === 0) {
      ({ trace, traceTruncated } = run);
      timeline = run.availabilityTimeline();
      linkOutages = run.linkOutages();
    }
  }

  const simulated = measurements.summary();
  simulated.network = summarizeNetwork(network,
    { start: experiment.observationStartMs ?? 0, end: experiment.observationEndMs ?? experiment.horizonMs }, networkSamples,
    { stochastic: measurements.stochastic });
  const unreachable = unreachableOutputs(executable, simulated.workloads, reachable);
  return { experiment: { ...experiment }, stochastic: measurements.stochastic, exact: analyzeExact(model), simulated, trace, traceTruncated, processedEvents,
    executionSequences: executions.result(),
    ...(depth && { queueDepth: depth.result() }),
    ...(flowRecorder && { flow: flowRecorder.result() }),
    ...(linkOutages.length > 0 && { linkOutages }),
    ...(timeline && { availabilityTimeline: timeline }),
    ...(unreachable.length > 0 && { unreachableOutputs: unreachable }) };
}
