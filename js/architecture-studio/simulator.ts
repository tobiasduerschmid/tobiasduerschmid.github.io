import type { AnalysisResult, ArchitectureModel, ExecutionMessage, ExecutionSample } from './contracts.ts';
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
import type { CallerHandle, CallTicket, ConnectorEnvironment, ConnectorItem, ConnectorSender } from './connector-runtime.ts';
import type { ResolvedConnector } from './named-connectors.ts';
import { NetworkTransport, summarizeNetwork } from './network.ts';
import type { NetworkSamples, PhysicalNetwork } from './network.ts';
import { physicalPorts } from './network-bindings.ts';
import type { PhysicalPorts } from './network-bindings.ts';
import { ObservationMeasurements, ObservationRun } from './observation-measurements.ts';
import { appendExecutionMessage, ExecutionRecorder } from './execution-sequences.ts';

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
type RejectionCause = 'queueFull' | 'hostDown' | 'noHandler';

const MAX_EVENTS = 500_000;
const MAX_TRACE_ENTRIES = 300;

function randomOrigin(instance: Instance): string {
  return instance.streamId ?? instance.id;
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
  alternatives: Outcome[];
  totalWeight: number;
};

type Input = { instanceId: string; guards: Guard[] };

function compileGuard(handler: Handler): Guard {
  const alternatives = handler.outcomes.filter(outcome => outcome.probability > 0);
  return {
    state: handler.state,
    requestClass: handler.requestClass,
    alternatives,
    totalWeight: alternatives.reduce((sum, outcome) => sum + outcome.probability, 0),
  };
}

function specificity(guard: Guard): number {
  return 2 * Number(guard.state !== undefined) + Number(guard.requestClass !== undefined);
}

function compile(model: ArchitectureModel) {
  const types = new Map(model.types.map(type => [type.id, type]));
  const inputs = new Map<string, Input>();
  const connections = new Map<string, Connection[]>();

  for (const instance of model.instances) {
    for (const handler of types.get(instance.type)!.handlers) {
      const address = `${instance.id}.${handler.input}`;
      const input = inputs.get(address) ?? { instanceId: instance.id, guards: [] };
      input.guards.push(compileGuard(handler));
      inputs.set(address, input);
    }
  }
  for (const input of inputs.values()) {
    input.guards.sort((first, second) => specificity(second) - specificity(first));
  }
  for (const connection of model.connections) {
    const outgoing = connections.get(connection.from) ?? [];
    outgoing.push(connection);
    connections.set(connection.from, outgoing);
  }

  return { types, inputs, connections };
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
  up = true;
  epoch = 0;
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
  state: string | undefined;
  /** Time in the observation window while this instance held a job. */
  occupiedWindowTime = 0;

  constructor(readonly definition: Instance, readonly component: Component, readonly host: HostRuntime, readonly random: () => number) {
    this.state = component.initialState;
    host.instances.push(this);
  }

  occupy(job: Job, time: Ticks): void {
    this.active = job;
    job.startedAt = time;
  }

  vacate(time: Ticks): void {
    if (this.active) this.occupiedWindowTime += this.host.window.overlap(this.active.startedAt!, time);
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

  canAccept(): boolean {
    if (!this.host.up) return false;
    const canStart = !this.active && this.host.busy < this.host.definition.slots;
    return canStart || this.queue.length < this.definition.queue;
  }
}

type TargetReport = {
  measuredAt: Ticks;
  eligible: boolean;
  queueLength: number;
  admissible: boolean;
  load: number;
};

type RoutingBinding = { link: Connection; target: InstanceRuntime };

function observeTarget(binding: RoutingBinding, time: Ticks): TargetReport {
  const { target } = binding;
  return {
    measuredAt: time, eligible: target.host.up, queueLength: target.queue.length,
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
  counts: WorkloadCounts;
  readiness: Readiness;
  injections: number;
  completionsInWindow: number;
  pendingAssertions: Packet[];
  /** Arrivals inside the observation window, to classify at the horizon. */
  cohortPackets: Packet[];
  observations?: ObservationRun;
};

/** One workload arrival. Its times are simulation ticks. */
type Packet = {
  request: string;
  workload: RunWorkload;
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
};

type Invocation = { id: string; parent: string | null; createdAt: Ticks; definition?: string; packet: Packet; call?: CallTicket<ConnectorItem> };

type Job = {
  instance: InstanceRuntime;
  input: Input;
  address: string;
  invocation: Invocation;
  order: number;
  admittedAt: Ticks;
  startedAt?: Ticks;
  /** Processing time of the chosen outcome, set when service finishes. */
  execution?: Ticks;
  /** Where the emitting job waits now: the callee instance of a blocking call, or the connector it writes to. */
  hold?: { cause: string; since: Ticks };
  /** Time this job spent held, by cause. */
  blockedBy?: Map<string, Ticks>;
  /** A matched reply resuming its caller: it bypasses the waiting-capacity check and runs before queued arrivals. */
  continuation?: boolean;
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
  if (window.contains(packet.matchedAt)) packet.workload.completionsInWindow += 1;
  if (!packet.cohort) return;
  packet.workload.counts.successful += 1;
  if (packet.eligible && packet.matchedAt <= packet.deadline) packet.workload.counts.successfulOnTime += 1;
}

class WorkloadMeasurements {
  counts = emptyCounts();
  latency = new Samples({ quantiles: true });
  deadlineProbability = new ReplicationRatio();
  successfulDeadlineProbability = new ReplicationRatio();
  completionRateFraction = new ReplicationRatio();
  throughput = new Samples();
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

  constructor(workload: Workload) {
    this.assertions = (workload.assertions ?? []).map(assertion => new AssertionMeasurements(assertion));
    this.observations = (workload.observations ?? []).map(observation => new ObservationMeasurements(observation, workload.deadlineMs));
  }

  addRun(workload: RunWorkload, horizon: Ticks, window: ObservationWindow): void {
    const { counts, readiness } = workload;
    counts.pending = workload.cohortPackets.filter(packet => packet.matchedAt === null && packet.work > 0).length;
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
    this.availability.add(readiness.availableFraction(horizon));
    if (readiness.outageStart !== null) this.censoredRepairs += 1;
    if (!readiness.initiallyReady) return;

    this.firstFailure.add(milliseconds(readiness.firstLoss ?? horizon));
    this.missionReliability.add(Number(readiness.firstLoss === null));
    if (readiness.firstLoss === null) this.censoredFirstFailures += 1;
    else this.firstFailures += 1;
  }

  summary(id: string, sampling: Sampling) {
    const { arrivals, observed, eligible } = this.counts;
    const { n: repairs, mean: mttrMs } = this.repair.interval(sampling);
    return {
      id, ...this.counts, unobserved: arrivals - observed, rightCensored: arrivals - eligible,
      latency: this.latency.durations(), deadlineProbability: this.deadlineProbability.interval(sampling, probabilityBounds),
      successfulDeadlineProbability: this.successfulDeadlineProbability.interval(sampling, probabilityBounds),
      completionRateFraction: this.completionRateFraction.interval(sampling, { minimum: 0 }),
      offeredPerSecond: this.offered.interval(sampling), throughputPerSecond: this.throughput.interval(sampling),
      availability: this.availability.interval(sampling, probabilityBounds), mttfMs: this.firstFailure.interval(sampling),
      missionReliability: this.missionReliability.interval(sampling, probabilityBounds),
      firstFailures: this.firstFailures, censoredFirstFailures: this.censoredFirstFailures,
      mttrMs, repairs, censoredRepairs: this.censoredRepairs, assertions: this.assertions.map(assertion => assertion.summary()),
      ...(this.observations.length > 0 && { observations: this.observations.map(observation => observation.summary(sampling)) }),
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
  rejectedBy: Record<RejectionCause, number> = { queueFull: 0, hostDown: 0, noHandler: 0 };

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
    const { queueFull, hostDown, noHandler } = this.rejectedBy;
    const blockedBy = Array.from(this.blockedBy, ([cause, samples]) => {
      const { n, meanMs } = samples.durations();
      return { id: cause, n, meanMs: meanMs! };
    }).sort((first, second) => second.n * second.meanMs - first.n * first.meanMs || (first.id < second.id ? -1 : 1));
    return {
      id, admitted: this.admitted, execution: this.execution.durations(), waiting: this.waiting.durations(),
      occupied: this.occupied.durations(), blocked: this.blocked.durations(), blockedBy,
      occupancy: this.occupancy.interval(sampling, probabilityBounds), waitingAtEnd: this.waitingAtEnd.interval(sampling),
      rejected: queueFull + hostDown + noHandler, rejectedBy: { ...this.rejectedBy }, aborted: this.aborted,
    };
  }
}

class Measurements {
  energy = new Samples();
  observedWindowEnergy = new Samples();
  hosts: Map<string, { energy: Samples; windowEnergy: Samples; availability: Samples; utilization: Samples }>;
  instances: Map<string, InstanceMeasurements>;
  connectors: Map<string, ConnectorMeasurements>;
  workloads: Map<string, WorkloadMeasurements>;
  rejectedDispatches = 0;
  stochastic = false;

  constructor(model: ArchitectureModel, namedConnectors: readonly ResolvedConnector[]) {
    this.hosts = new Map(model.hosts.map(host => [host.id, {
      energy: new Samples(), windowEnergy: new Samples(), availability: new Samples(), utilization: new Samples(),
    }]));
    this.instances = new Map(model.instances.map(instance => [instance.id, new InstanceMeasurements()]));
    this.connectors = new Map(namedConnectors.map(connector => [connector.reference,
      new ConnectorMeasurements(connector.elements)]));
    this.workloads = new Map(model.workloads.map(workload => [workload.id, new WorkloadMeasurements(workload)]));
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
        const measured = this.instances.get(instance.definition.id)!;
        measured.waitingAtEnd.add(instance.queue.length);
        if (host.observedUpTime > 0) measured.occupancy.add(instance.occupiedWindowTime / host.observedUpTime);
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
      })),
      instances: Array.from(this.instances, ([id, metrics]) => metrics.summary(id, sampling)),
      connectors: Array.from(this.connectors, ([id, metrics]) => metrics.summary(id)),
      workloads: Array.from(this.workloads, ([id, metrics]) => metrics.summary(id, sampling)),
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
  network: { specification: PhysicalNetwork; ports: PhysicalPorts };
};

class SimulationRun {
  private readonly calendar = new EventQueue();
  private readonly hosts = new Map<string, HostRuntime>();
  private readonly instances = new Map<string, InstanceRuntime>();
  private readonly controllers = new Map<string, ControllerRuntime>();
  private readonly departures = new Map<string, ConnectorSender<Invocation>>();
  /** Connectors waiting for room at a receiver, by the receiver's host. */
  private readonly receiverWatchers = new Map<string, (() => void)[]>();
  private readonly workloads: RunWorkload[];
  private readonly horizon: Ticks;
  private readonly window: ObservationWindow;
  private readonly transport: NetworkTransport;
  /** The current simulation time in ticks. */
  private now: Ticks = 0;
  private admitted = 0;
  private invocationSequence = 0;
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
    this.transport = new NetworkTransport(options.network.specification, this.window,
      (time, callback) => this.schedule(time, EventPriority.Delivery, callback), host => this.hosts.get(host)!.up);

    for (const host of model.hosts) this.hosts.set(host.id, new HostRuntime(host, randomFor(`host:${host.id}`), this.window));
    for (const instance of model.instances) {
      const component = this.topology.types.get(instance.type)!;
      const origin = randomOrigin(instance);
      this.instances.set(instance.id, new InstanceRuntime(instance, component, this.hosts.get(instance.host)!, randomFor(`instance:${origin}`)));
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
      const counts = options.measurements.connectors.get(connector.reference)!;
      for (const [endpoint, sender] of mountConnector(connector, connectors, counts)) this.departures.set(endpoint, sender);
    }
    this.workloads = model.workloads.map(definition => {
      const { observations } = options.measurements.workloads.get(definition.id)!;
      return {
        definition, random: randomFor(`workload:${definition.id}`), counts: emptyCounts(),
        readiness: new Readiness(this.isReachable(definition)),
        injections: 0, completionsInWindow: 0, pendingAssertions: [], cohortPackets: [],
        ...(observations.length > 0 && { observations: new ObservationRun(observations, definition.requestClass, this.horizon) }),
      };
    });
  }

  run(): void {
    for (const host of this.hosts.values()) this.scheduleHostTransition(host);
    for (const controller of this.controllers.values()) {
      if (controller.definition.telemetry.kind === 'sampled') this.scheduleTelemetry(controller, 0);
    }
    for (const workload of this.workloads) this.scheduleArrival(workload);

    for (let event = this.calendar.next(); event; event = this.calendar.next()) {
      this.now = event.time;
      event.run();
    }
    this.options.measurements.addRun(this.hosts.values(), this.workloads, this.horizon, this.window);
  }

  networkSamples(): NetworkSamples {
    return this.transport.samples();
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
    if (this.options.replication > 0) return;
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
    return this.options.reachable(target, completion, host => this.hosts.get(host)!.up, requestClass);
  }

  private createInvocation(packet: Packet, parent?: Invocation, definition?: string): Invocation {
    return { id: `invocation-${++this.invocationSequence}`, parent: parent?.id ?? null, createdAt: this.now, definition, packet, call: parent?.call };
  }

  /** Record a hand-off of a sampled request; `sentAt` is the originating emission in ticks. */
  private recordMessage(invocation: Invocation,
    { sentAt, ...message }: Omit<ExecutionMessage, 'timeMs' | 'sentAtMs' | 'invocation' | 'parentInvocation'> & { sentAt?: Ticks }): void {
    const { sequence } = invocation.packet;
    if (!sequence) return;
    appendExecutionMessage(sequence, {
      ...message, ...(sentAt !== undefined && { sentAtMs: milliseconds(sentAt) }),
      timeMs: milliseconds(this.now), invocation: invocation.id, parentInvocation: invocation.parent,
    });
  }

  private scheduleHostTransition(host: HostRuntime): void {
    const delay = host.up ? host.definition.mttfMs : host.definition.mttrMs;
    if (delay === null) return;
    this.schedule(this.now + exponential(delay, host.random), EventPriority.HostState, () => this.changeHostState(host));
  }

  private scheduleTelemetry(controller: ControllerRuntime, time: Ticks): void {
    const { telemetry } = controller.definition;
    this.schedule(time, EventPriority.Terminal, () => {
      const { host } = controller.owner;
      if (host.up) {
        const epoch = host.epoch;
        const reports = controller.sample(this.now);
        this.schedule(this.now + ticks(telemetry.delayMs ?? 0), EventPriority.Terminal, () => {
          for (const [endpoint, report] of reports) {
            this.transmit(endpoint, controller.definition.output, null, () => {
              if (host.up && host.epoch === epoch) controller.applyReport(endpoint, report);
            });
          }
        });
      }
      this.scheduleTelemetry(controller, time + ticks(telemetry.periodMs!));
    });
  }

  private changeHostState(host: HostRuntime): void {
    host.advanceTo(this.now);
    host.up = !host.up;
    this.record(host.up ? 'Host repaired' : 'Host failed', host.definition.id, host.up ? 'Host is available' : 'Host is unavailable');
    if (!host.up) {
      host.epoch += 1;
      this.abortHostJobs(host);
      for (const controller of this.controllers.values()) {
        if (controller.owner.host === host) controller.reset();
      }
    } else {
      this.transport.deviceRepaired(host.definition.id, this.now);
      this.notifyConnectorBuffers(host);
    }

    for (const workload of this.workloads) {
      const { repair } = this.options.measurements.workloads.get(workload.definition.id)!;
      workload.readiness.change(this.isReachable(workload.definition), this.now, repair);
    }
    this.scheduleHostTransition(host);
  }

  private abortHostJobs(host: HostRuntime): void {
    host.busy = 0;
    for (const instance of host.instances) {
      const jobs = instance.active ? [instance.active, ...instance.queue] : instance.queue;
      instance.vacate(this.now);
      instance.queue = [];
      instance.state = instance.component.initialState;
      for (const job of jobs) {
        job.phase = 'finished';
        const measured = this.windowed(instance, job.invocation);
        if (measured) measured.aborted += 1;
        this.record('Aborted', job.address, 'The host failed before the job settled', job.invocation, 'aborted');
        this.settleJob(job, 'aborted');
        this.endWork(job.invocation.packet);
      }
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
    if (packet.work === 0 && packet.matchedAt === null && packet.cohort) packet.workload.counts.lost += 1;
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

  private arrive(source: RunWorkload): void {
    const deadline = this.now + ticks(source.definition.deadlineMs);
    source.injections += 1;
    const cohort = this.window.contains(this.now);
    const packet: Packet = {
      request: `${source.definition.id}:${source.injections}`, workload: source,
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
    const invocation = this.createInvocation(packet, undefined, source.definition.id);
    this.record('Arrival', source.definition.target, `Workload ${source.definition.id}`, invocation);
    if (packet.sequence) this.recordMessage(invocation, { kind: 'arrival', from: null, to: source.definition.target,
      event: this.options.network.ports.get(source.definition.target)!.event });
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
    if (!instance.host.up || (!continuation && !instance.canAccept())) {
      const cause = instance.host.up ? 'queueFull' : 'hostDown';
      this.reject(address, invocation, cause === 'queueFull' ? 'The waiting queue is full' : 'The host is unavailable', { instance, cause });
      settle?.('rejected');
      return false;
    }
    const job: Job = { input, instance, invocation, address, settle, order: this.admitted++, admittedAt: this.now, continuation, phase: 'waiting' };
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
    }
    if (invocation.packet.cohort) invocation.packet.workload.counts.rejected += 1;
    this.record('Rejected', address, reason, invocation, 'rejected');
  }

  private startAvailable(host: HostRuntime): void {
    while (host.up && host.busy < host.definition.slots) {
      let oldest: Job | undefined;
      for (const instance of host.instances) {
        const next = instance.queue[0];
        if (!instance.active && next && (!oldest || next.order < oldest.order)) oldest = next;
      }
      if (!oldest) break;
      this.startService(oldest);
    }
    this.notifyConnectorBuffers(host);
  }

  private startService(job: Job): void {
    const { instance, input, invocation } = job;
    instance.queue.shift();
    const requestClass = invocation.packet.workload.definition.requestClass;
    const guard = input.guards.find(candidate =>
      (candidate.state === undefined || candidate.state === instance.state)
      && (candidate.requestClass === undefined || candidate.requestClass === requestClass));
    if (!guard) {
      job.phase = 'finished';
      this.reject(job.address, invocation, 'No handler guard matches the current state and request class', { instance, cause: 'noHandler' });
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
    const epoch = instance.host.epoch;
    for (const timer of timers) {
      const address = `${instance.definition.id}.${timer.input}`;
      const timed = this.createInvocation(invocation.packet, invocation, address);
      this.record('Timer scheduled', address, `Delay ${timer.delayMs} ms`, timed);
      this.schedule(this.now + ticks(timer.delayMs), EventPriority.Delivery, this.asWork(timed.packet, () => {
        if (instance.host.epoch !== epoch) {
          this.record('Aborted', address, 'Timer belonged to an earlier host execution', timed, 'aborted');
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
      const address = `${job.instance.definition.id}.${outcome.emit[position]}`;
      const output = this.record('Output', address, 'Event emitted', invocation);
      this.observe(address, invocation.packet, output);
      const departure = this.departures.get(address);
      if (departure) {
        job.hold = { cause: departure.holder, since: this.now };
        departure.depart({ item: invocation, resume: () => this.emitFrom(job, outcome, position + 1),
          stillWaiting: () => job.phase === 'emitting', caller: () => this.callerHandle(job) });
        return;
      }
      const links = this.topology.connections.get(address);
      if (!links) {
        if (invocation.packet.sequence) this.recordMessage(invocation, { kind: 'output', from: address, to: null,
          event: this.options.network.ports.get(address)!.event });
        continue;
      }

      job.hold = { cause: this.targetInstance(links[0].to).definition.id, since: this.now };
      this.send(links, invocation, () => this.emitFrom(job, outcome, position + 1), reason => this.failCaller(job, reason));
      return;
    }
    this.record('Completed', job.address, 'Invocation completed', invocation, 'completed');
    this.finishJob(job, 'completed');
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

  private observe(address: string, packet: Packet, output?: TraceEntry): void {
    const { definition, counts, observations } = packet.workload;
    if (packet.cohort && observations) {
      const observed = observations.observe(address, packet, this.now);
      if (output && observed) output.observations = observed;
    }
    if (packet.assertionMatches) {
      for (const [index, assertion] of definition.assertions!.entries()) {
        if (assertion.output === address && (assertion.withinMs === undefined || this.now <= packet.arrival + ticks(assertion.withinMs))) {
          packet.assertionMatches[index] += 1;
        }
      }
    }
    if (address !== definition.completion) return;
    if (packet.matchedAt !== null) {
      if (packet.cohort) counts.duplicates += 1;
      return;
    }
    packet.matchedAt = this.now;
    if (!packet.assertionMatches) markSuccessful(packet, this.window);
    if (!packet.cohort) return;
    counts.observed += 1;
    if (packet.eligible && this.now <= packet.deadline) counts.onTime += 1;
    this.options.measurements.workloads.get(definition.id)!.latency.add(milliseconds(this.now - packet.arrival));
  }

  private settleJob(job: Job, status: TerminalStatus): void {
    const { settle } = job;
    if (settle) this.schedule(this.now, EventPriority.Terminal, () => settle(status));
  }

  private transfer(source: string, target: string, invocation: Invocation, delayMs: number, arrive: () => void,
    { immediate = false, messageKind = 'async', blocking, sentAt = invocation.createdAt }: TransferOptions = {}): void {
    const event = this.options.network.ports.get(source)!.event;
    const arrival = this.asWork(invocation.packet, arrive);
    const receive = messageKind && invocation.packet.sequence ? () => {
      this.recordMessage(invocation, { kind: messageKind, from: source, to: target, event, sentAt,
        connection: invocation.definition, ...(blocking !== undefined && { blocking }) });
      arrival();
    } : arrival;
    const transmit = () => this.transmit(source, target, event, receive, invocation);
    const delay = ticks(delayMs);
    if (immediate || delay === 0) transmit();
    else this.schedule(this.now + delay, EventPriority.Delivery, transmit);
  }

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
    const { host } = job.instance;
    const epoch = host.epoch;
    return { item: job.invocation, alive: () => host.up && host.epoch === epoch, fail: reason => this.failCaller(job, reason) };
  }

  /** The services a mounted connector uses; it reaches the simulation only through these. */
  private connectorEnvironment(): ConnectorEnvironment<Invocation> {
    const priority = { delivery: EventPriority.Delivery, timeout: EventPriority.Timeout } as const;
    const event = (address: string) => this.options.network.ports.get(address)!.event;
    return {
      now: () => this.now,
      schedule: (delay, action, kind = 'delivery') => this.schedule(this.now + delay, priority[kind], action),
      derive: (parent, connector) => this.createInvocation(parent.packet, parent, `connector-instance:${connector}`),
      transfer: (source, target, item, delayMs, arrive, options) => this.transfer(source, target, item, delayMs, arrive, options),
      transmit: (source, target, item, arrive, control = false) => this.transmit(source, target, control ? null : event(source), arrive, item),
      noteHandOff: (kind, source, target, item) => {
        if (item.packet.sequence) this.recordMessage(item, { kind, from: source, to: target, event: event(source),
          sentAt: item.createdAt, connection: item.definition });
      },
      canAdmit: address => this.targetInstance(address).canAccept(),
      admit: (address, item, settle, continuation) => this.admit(address, item, settle, continuation),
      hostOf: address => this.targetInstance(address).host,
      memberAt: address => this.targetInstance(address).definition.id,
      beginWork: item => this.beginWork(item.packet),
      endWork: item => this.endWork(item.packet),
      asWork: (item, step) => this.asWork(item.packet, step),
      record: (name, subject, detail, item, status) => this.record(name, subject, detail, item, status),
      countRejection: item => {
        if (item.packet.cohort) item.packet.workload.counts.rejected += 1;
      },
      inWindow: item => item.packet.cohort,
      topicOf: item => item.packet.workload.definition.requestClass,
      requestOf: item => item.packet,
      watchReceiver: (address, wake) => {
        const host = this.targetInstance(address).host.definition.id;
        const watchers = this.receiverWatchers.get(host) ?? [];
        watchers.push(wake);
        this.receiverWatchers.set(host, watchers);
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
      this.call(first, this.createInvocation(parent.packet, parent, first.id), resume, fail);
      return;
    }
    for (const link of links) this.offer(link, this.createInvocation(parent.packet, parent, link.id));
    resume();
  }

  /** A queued hand-off: the delay is transfer latency, and the sender has already moved on. */
  private offer(link: Connection, invocation: Invocation): void {
    this.record('Offer', link.to, 'Queued handoff sent', invocation);
    this.transfer(link.from, link.to, invocation, link.delayMs, () => this.admit(link.to, invocation));
  }

  /** A blocking call: its settlement returns over the same delay as the request, and a failed callee fails the caller. */
  private call(link: Connection, invocation: Invocation, resume: () => void, fail: (reason: string) => void): void {
    const settle = (status: TerminalStatus) => {
      const sentAt = this.now;
      const settleBack = () => this.transmit(link.to, link.from, null, () => {
        if (invocation.packet.sequence) this.recordMessage(invocation, {
          kind: 'return', from: link.to, to: link.from, event: `Settlement (${status})`, sentAt, connection: link.id,
        });
        if (status === 'completed') resume();
        else fail(`The call over ${link.id} was ${status}`);
      }, invocation);
      if (link.delayMs > 0) this.schedule(this.now + ticks(link.delayMs), EventPriority.Delivery, settleBack);
      else settleBack();
    };
    this.record('Offer', link.to, 'Blocking call sent', invocation);
    this.transfer(link.from, link.to, invocation, link.delayMs, () => this.admit(link.to, invocation, settle),
      { messageKind: 'call', blocking: true });
  }

  private dispatch(controller: ControllerRuntime, parent: Invocation, sentAt: Ticks): void {
    const { id, output, implicit, definition } = controller.definition;
    const invocation = this.createInvocation(parent.packet, parent, id);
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
    const settle = definition.onSettle?.length ? this.routeSettlement(controller, link.to, invocation) : undefined;
    const deliver = () => this.admit(link.to, sent, settle);
    this.transfer(link.from, link.to, sent, implicit ? 0 : link.delayMs, deliver, { immediate: implicit, sentAt });
  }

  private routeSettlement(controller: ControllerRuntime, from: string, invocation: Invocation): (status: TerminalStatus) => void {
    const { host } = controller.owner;
    const epoch = host.epoch;
    const delay = ticks(controller.definition.telemetry.terminalDelayMs ?? 0);
    return status => this.schedule(this.now + delay, EventPriority.Terminal, () =>
      this.transmit(from, controller.definition.output, null, () => {
        if (!host.up || host.epoch !== epoch) return;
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
  namedConnectors: readonly ResolvedConnector[], network: PhysicalNetwork, origins?: Readonly<Record<string, { reference: string }>>): AnalysisResult {
  const { model: executable, controllers } = elaborated;
  const topology = compile(executable);
  const reachable = compileReachability(executable, namedConnectors, network);
  const transport = { specification: network, ports: physicalPorts(executable) };
  const measurements = new Measurements(executable, namedConnectors);
  const executions = new ExecutionRecorder(executable, origins);
  const { experiment } = executable;
  let processedEvents = 0;
  let trace: TraceEntry[] = [];
  let traceTruncated = false;
  const networkSamples: NetworkSamples[] = [];

  for (let replication = 0; replication < experiment.replications; replication += 1) {
    const run = new SimulationRun(executable, topology, {
      replication, measurements, executions, reachable, controllers, namedConnectors, network: transport, eventLimit: MAX_EVENTS - processedEvents,
    });
    run.run();
    networkSamples.push(run.networkSamples());
    processedEvents += run.scheduledEvents;
    if (replication === 0) ({ trace, traceTruncated } = run);
  }

  const simulated = measurements.summary();
  simulated.network = summarizeNetwork(network,
    { start: experiment.observationStartMs ?? 0, end: experiment.observationEndMs ?? experiment.horizonMs }, networkSamples,
    { stochastic: measurements.stochastic });
  const unreachable = unreachableOutputs(executable, simulated.workloads, reachable);
  return { experiment: { ...experiment }, stochastic: measurements.stochastic, exact: analyzeExact(model), simulated, trace, traceTruncated, processedEvents,
    executionSequences: executions.result(),
    ...(unreachable.length > 0 && { unreachableOutputs: unreachable }) };
}
