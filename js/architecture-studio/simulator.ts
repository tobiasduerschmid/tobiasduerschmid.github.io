import type { AnalysisResult, ArchitectureModel, ExecutionMessage, ExecutionSample } from './contracts.ts';
import { atOrBefore, EventPriority, EventQueue } from './event-queue.ts';
import { compileReachability } from './reachability.ts';
import { createRoutingRuntime } from './router.ts';
import type { ElaboratedArchitecture, RoutingController, RoutingDecisionEvidence, RoutingTarget } from './router.ts';
import { analyzeExact, probabilityBounds, ReplicationRatio, Samples } from './statistics.ts';
import { ConnectorBuffer } from './connector-buffer.ts';
import { CorrelatedJoin } from './connector-join.ts';
import { connectorCall } from './named-connectors.ts';
import type { ResolvedConnector, ResolvedConnectorAttachment } from './named-connectors.ts';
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
type TerminalStatus = 'completed' | 'rejected' | 'aborted';

const MAX_EVENTS = 500_000;
const MAX_TRACE_ENTRIES = 300;

function subscriptionSelection(topic: string | undefined, matches: number, receivers: readonly ResolvedConnectorAttachment[]): string {
  const label = topic === undefined ? 'Unclassified request' : `Request class ${topic}`;
  const summary = `${label} matched ${matches} of ${receivers.length} subscriber attachments.`;
  if (matches === receivers.length) return summary;
  const skipped = receivers.filter(receiver => receiver.match !== undefined && receiver.match !== topic);
  const sample = skipped.slice(0, 3).map(receiver => `${receiver.authoredEndpoint} (matches ${receiver.match})`);
  const additional = skipped.length - sample.length;
  return `${summary} Filtered ${sample.join(', ')}${additional ? ` and ${additional} more` : ''}.`;
}

function randomOrigin(instance: Instance): string {
  return instance.streamId ?? instance.id;
}

export const connectorProtocols = Object.freeze({
  queue: Object.freeze({ recipients: 'all', release: 'admission' }),
  call: Object.freeze({ recipients: 'one', release: 'terminal' }),
  dispatch: Object.freeze({ recipients: 'policy', release: 'admission' }),
});

type Protocol = typeof connectorProtocols[Connection['mode']];

function randomStream(seed: number, replication: number, identity: string): () => number {
  let state = seed ^ Math.imul(replication + 1, 0x9e3779b9);
  for (const character of identity) {
    state = Math.imul(state ^ character.charCodeAt(0), 0x01000193);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let word = Math.imul(state ^ (state >>> 15), state | 1);
    word ^= word + Math.imul(word ^ (word >>> 7), word | 61);
    return (((word ^ (word >>> 14)) >>> 0) + 0.5) / 0x100000000;
  };
}

function exponential(meanMs: number, random: () => number): number {
  return -Math.log1p(-random()) * meanMs;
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
  constructor(readonly start: number, readonly end: number) {}

  contains(time: number): boolean {
    return this.start <= time && time < this.end;
  }

  overlap(from: number, to: number): number {
    return Math.max(0, Math.min(this.end, to) - Math.max(this.start, from));
  }

  rate(events: number): number {
    return events * 1000 / (this.end - this.start);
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
  lastTime = 0;
  instances: InstanceRuntime[] = [];

  constructor(readonly definition: Host, readonly random: () => number, readonly window: ObservationWindow) {}

  advanceTo(time: number): void {
    const interval = time - this.lastTime;
    const { idleW, activeW, downW } = this.definition;
    const watts = this.up ? idleW + activeW * this.busy : downW;
    const observedTime = this.window.overlap(this.lastTime, time);
    this.energyJ += watts * (interval / 1000);
    this.observedWindowEnergyJ += watts * (observedTime / 1000);
    if (this.up) {
      this.upTime += interval;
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

  constructor(readonly definition: Instance, readonly component: Component, readonly host: HostRuntime, readonly random: () => number) {
    this.state = component.initialState;
    host.instances.push(this);
  }

  canAccept(): boolean {
    if (!this.host.up) return false;
    const canStart = !this.active && this.host.busy < this.host.definition.slots;
    return canStart || this.queue.length < this.definition.queue;
  }
}

type TargetReport = {
  measuredAt: number;
  eligible: boolean;
  queueLength: number;
  admissible: boolean;
  load: number;
};

type RoutingBinding = { link: Connection; target: InstanceRuntime };

function observeTarget(binding: RoutingBinding, time: number): TargetReport {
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

  sample(time: number): Map<string, TargetReport> {
    return new Map(this.bindings.map(binding => [binding.link.to, observeTarget(binding, time)]));
  }

  applyReport(endpoint: string, report: TargetReport): void {
    if ((this.reports.get(endpoint)?.measuredAt ?? -Infinity) <= report.measuredAt) this.reports.set(endpoint, report);
  }

  targets(time: number, explain: boolean): RoutingTarget[] {
    const { telemetry, weights } = this.definition;
    return this.bindings.map(binding => {
      const id = binding.link.to;
      const weight = weights[id] ?? 1;
      if (telemetry.kind === 'blind') {
        return { id, eligible: true, queueLength: null, weight, ...(explain && { observation: { kind: 'blind' } }) };
      }

      const report = telemetry.kind === 'live' ? observeTarget(binding, time) : this.reports.get(id);
      const expired = report && telemetry.maxAgeMs !== undefined && !atOrBefore(time, report.measuredAt + telemetry.maxAgeMs);
      const observation = (() => {
        if (!explain) return undefined;
        if (!report) return { kind: 'unavailable' } as const;
        return { kind: expired ? 'expired' as const : telemetry.kind, measuredAtMs: report.measuredAt, ageMs: time - report.measuredAt };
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
  successful: number;
  successfulEligible: number;
  successfulOnTime: number;
};

function emptyCounts(): WorkloadCounts {
  return {
    arrivals: 0, observed: 0, eligible: 0, onTime: 0, duplicates: 0, rejected: 0,
    successful: 0, successfulEligible: 0, successfulOnTime: 0,
  };
}

class Readiness {
  ready: boolean;
  upTime = 0;
  firstLoss: number | null = null;
  outageStart: number | null = null;
  lastTime = 0;

  constructor(readonly initiallyReady: boolean) {
    this.ready = initiallyReady;
  }

  change(ready: boolean, time: number, repairs: Samples): void {
    if (ready === this.ready) return;
    if (this.ready) {
      this.upTime += time - this.lastTime;
      this.firstLoss ??= time;
      this.outageStart = time;
    } else if (this.outageStart !== null) {
      repairs.add(time - this.outageStart);
      this.outageStart = null;
    }
    this.ready = ready;
    this.lastTime = time;
  }

  availableFraction(horizon: number): number {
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
  observations?: ObservationRun;
};

type Packet = {
  request: string;
  workload: RunWorkload;
  arrival: number;
  deadline: number;
  eligible: boolean;
  cohort: boolean;
  matchedAt: number | null;
  assertionMatches?: number[];
  observedMilestones?: Set<string>;
  sequence?: ExecutionSample;
};

type Invocation = { id: string; parent: string | null; createdAtMs: number; definition?: string; packet: Packet; call?: PendingCall };

type Continuation = { address: string; invocation: Invocation };

type Job = {
  instance: InstanceRuntime;
  input: Input;
  address: string;
  invocation: Invocation;
  order: number;
  settle?: (status: TerminalStatus) => void;
  returns?: Continuation[];
  phase: 'waiting' | 'processing' | 'emitting' | 'finished';
};

type CallBinding = NonNullable<ReturnType<typeof connectorCall>>;
type PendingCall = {
  connector: ResolvedConnector;
  caller: Job;
  epoch: number;
  response: string;
  returning: ResolvedConnectorAttachment;
  continueCaller: () => void;
  replyStarted: boolean;
  settled: boolean;
};
type ConnectorDeparture = (job: Job, resume: () => void) => void;
type TransferOptions = {
  immediate?: boolean;
  onHandoff?: () => void;
  messageKind?: 'call' | 'async' | false;
  blocking?: boolean;
  sentAtMs?: number;
};

type Assertion = NonNullable<Workload['assertions']>[number];

class AssertionMeasurements {
  observed = 0;
  passed = 0;
  failed = 0;
  censored = 0;

  constructor(readonly definition: Assertion) {}

  evaluate(packet: Packet, count: number, horizon: number): boolean | null {
    const { withinMs } = this.definition;
    const supported = withinMs === undefined || atOrBefore(packet.arrival + withinMs, horizon);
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
  if (packet.eligible && atOrBefore(packet.matchedAt, packet.deadline)) packet.workload.counts.successfulOnTime += 1;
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

  addRun(workload: RunWorkload, horizon: number, window: ObservationWindow): void {
    const { counts, readiness } = workload;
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

    this.firstFailure.add(readiness.firstLoss ?? horizon);
    this.missionReliability.add(Number(readiness.firstLoss === null));
    if (readiness.firstLoss === null) this.censoredFirstFailures += 1;
    else this.firstFailures += 1;
  }

  summary(id: string) {
    const { arrivals, observed, eligible } = this.counts;
    const { n: repairs, mean: mttrMs } = this.repair.interval();
    return {
      id, ...this.counts, unobserved: arrivals - observed, rightCensored: arrivals - eligible,
      latency: this.latency.durations(), deadlineProbability: this.deadlineProbability.interval(probabilityBounds),
      successfulDeadlineProbability: this.successfulDeadlineProbability.interval(probabilityBounds),
      completionRateFraction: this.completionRateFraction.interval({ minimum: 0 }),
      offeredPerSecond: this.offered.interval(), throughputPerSecond: this.throughput.interval(),
      availability: this.availability.interval(probabilityBounds), mttfMs: this.firstFailure.interval(),
      missionReliability: this.missionReliability.interval(probabilityBounds),
      firstFailures: this.firstFailures, censoredFirstFailures: this.censoredFirstFailures,
      mttrMs, repairs, censoredRepairs: this.censoredRepairs, assertions: this.assertions.map(assertion => assertion.summary()),
      ...(this.observations.length > 0 && { observations: this.observations.map(observation => observation.summary()) }),
    };
  }
}

class Measurements {
  energy = new Samples();
  observedWindowEnergy = new Samples();
  hosts: Map<string, { energy: Samples; windowEnergy: Samples; availability: Samples; utilization: Samples }>;
  instances: Map<string, { execution: Samples; rejected: number; aborted: number }>;
  workloads: Map<string, WorkloadMeasurements>;
  rejectedDispatches = 0;
  stochastic = false;

  constructor(model: ArchitectureModel) {
    this.hosts = new Map(model.hosts.map(host => [host.id, {
      energy: new Samples(), windowEnergy: new Samples(), availability: new Samples(), utilization: new Samples(),
    }]));
    this.instances = new Map(model.instances.map(instance => [instance.id, { execution: new Samples({ quantiles: true }), rejected: 0, aborted: 0 }]));
    this.workloads = new Map(model.workloads.map(workload => [workload.id, new WorkloadMeasurements(workload)]));
  }

  addRun(hosts: Iterable<HostRuntime>, workloads: RunWorkload[], horizon: number, window: ObservationWindow): void {
    let energy = 0;
    let windowEnergy = 0;
    for (const host of hosts) {
      host.advanceTo(horizon);
      const counters = this.hosts.get(host.definition.id)!;
      counters.energy.add(host.energyJ);
      counters.windowEnergy.add(host.observedWindowEnergyJ);
      counters.availability.add(host.upTime / horizon);
      if (host.availableLaneTime > 0) counters.utilization.add(host.busyLaneTime / host.availableLaneTime);
      energy += host.energyJ;
      windowEnergy += host.observedWindowEnergyJ;
    }
    this.energy.add(energy);
    this.observedWindowEnergy.add(windowEnergy);
    for (const workload of workloads) this.workloads.get(workload.definition.id)!.addRun(workload, horizon, window);
  }

  summary(): AnalysisResult['simulated'] {
    return {
      sampling: this.stochastic ? 'stochastic' : 'deterministic',
      energyJ: this.energy.interval(), observedWindowEnergyJ: this.observedWindowEnergy.interval(),
      rejectedDispatches: this.rejectedDispatches,
      hosts: Array.from(this.hosts, ([id, metrics]) => ({
        id, energyJ: metrics.energy.interval(), observedWindowEnergyJ: metrics.windowEnergy.interval(),
        availability: metrics.availability.interval(probabilityBounds), utilization: metrics.utilization.interval(probabilityBounds),
      })),
      instances: Array.from(this.instances, ([id, { execution, rejected, aborted }]) => ({ id, execution: execution.durations(), rejected, aborted })),
      workloads: Array.from(this.workloads, ([id, metrics]) => metrics.summary(id)),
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
  private readonly departures = new Map<string, ConnectorDeparture>();
  private readonly buffersByHost = new Map<string, ConnectorBuffer<Invocation>[]>();
  private readonly workloads: RunWorkload[];
  private readonly horizon: number;
  private readonly window: ObservationWindow;
  private readonly transport: NetworkTransport;
  private now = 0;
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
    this.horizon = horizonMs;
    this.window = new ObservationWindow(observationStartMs ?? 0, observationEndMs ?? horizonMs);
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
    for (const connector of options.namedConnectors) this.mountConnector(connector);
    this.workloads = model.workloads.map(definition => {
      const { observations } = options.measurements.workloads.get(definition.id)!;
      return {
        definition, random: randomFor(`workload:${definition.id}`), counts: emptyCounts(),
        readiness: new Readiness(this.isReachable(definition)),
        injections: 0, completionsInWindow: 0, pendingAssertions: [],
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
      this.now = event.timeMs;
      event.run();
    }
    this.options.measurements.addRun(this.hosts.values(), this.workloads, this.horizon, this.window);
  }

  networkSamples(): NetworkSamples {
    return this.transport.samples();
  }

  private schedule(time: number, priority: EventPriority, callback: () => void): void {
    if (!atOrBefore(time, this.horizon)) return;
    if (this.scheduledEvents >= this.options.eventLimit) {
      throw new Error('The simulation exceeded its event budget. Shorten the horizon, reduce the replications or input rate, or add a delay to feedback.');
    }
    this.scheduledEvents += 1;
    this.calendar.add(Math.min(time, this.horizon), priority, callback);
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
      timeMs: this.now, event, subject, detail, request: invocation?.packet.request ?? null,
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
    return { id: `invocation-${++this.invocationSequence}`, parent: parent?.id ?? null, createdAtMs: this.now, definition, packet, call: parent?.call };
  }

  private recordMessage(invocation: Invocation, message: Omit<ExecutionMessage, 'timeMs' | 'invocation' | 'parentInvocation'>): void {
    const { sequence } = invocation.packet;
    if (!sequence) return;
    appendExecutionMessage(sequence, {
      ...message, timeMs: this.now, invocation: invocation.id, parentInvocation: invocation.parent,
    });
  }

  private scheduleHostTransition(host: HostRuntime): void {
    const delay = host.up ? host.definition.mttfMs : host.definition.mttrMs;
    if (delay === null) return;
    this.schedule(this.now + exponential(delay, host.random), EventPriority.HostState, () => this.changeHostState(host));
  }

  private scheduleTelemetry(controller: ControllerRuntime, time: number): void {
    const { telemetry } = controller.definition;
    this.schedule(time, EventPriority.Terminal, () => {
      const { host } = controller.owner;
      if (host.up) {
        const epoch = host.epoch;
        const reports = controller.sample(this.now);
        this.schedule(this.now + (telemetry.delayMs ?? 0), EventPriority.Terminal, () => {
          for (const [endpoint, report] of reports) {
            this.transmit(endpoint, controller.definition.output, null, () => {
              if (host.up && host.epoch === epoch) controller.applyReport(endpoint, report);
            });
          }
        });
      }
      this.scheduleTelemetry(controller, time + telemetry.periodMs!);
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
      instance.active = null;
      instance.queue = [];
      instance.state = instance.component.initialState;
      this.options.measurements.instances.get(instance.definition.id)!.aborted += jobs.length;
      for (const job of jobs) {
        job.phase = 'finished';
        this.record('Aborted', job.address, 'The host failed before the job settled', job.invocation, 'aborted');
        this.settleJob(job, 'aborted');
      }
    }
  }

  private scheduleArrival(source: RunWorkload): void {
    const { schedule, startMs, intervalMs, untilMs } = source.definition;
    const count = source.injections;
    if (schedule === 'once' && count > 0) return;

    let time = startMs;
    if (schedule === 'periodic') time += count * intervalMs!;
    if (schedule === 'poisson') time = (count ? this.now : startMs) + exponential(intervalMs!, source.random);
    if (untilMs !== null && atOrBefore(untilMs, time)) return;
    this.schedule(time, EventPriority.Delivery, () => this.arrive(source));
  }

  private arrive(source: RunWorkload): void {
    const deadline = this.now + source.definition.deadlineMs;
    source.injections += 1;
    const cohort = this.window.contains(this.now);
    const packet: Packet = {
      request: `${source.definition.id}:${source.injections}`, workload: source,
      arrival: this.now, deadline, eligible: cohort && atOrBefore(deadline, this.horizon), cohort, matchedAt: null,
    };
    if (source.definition.assertions?.length) {
      packet.assertionMatches = source.definition.assertions.map(() => 0);
      source.pendingAssertions.push(packet);
    }
    if (cohort) {
      source.counts.arrivals += 1;
      source.observations?.offer(this.now);
    }
    if (packet.eligible) {
      source.counts.eligible += 1;
      if (!packet.assertionMatches) source.counts.successfulEligible += 1;
    }
    packet.sequence = this.options.executions.start(source.definition.id, packet.request,
      this.options.replication + 1, source.injections, this.now);
    const invocation = this.createInvocation(packet, undefined, source.definition.id);
    this.record('Arrival', source.definition.target, `Workload ${source.definition.id}`, invocation);
    if (packet.sequence) this.recordMessage(invocation, { kind: 'arrival', from: null, to: source.definition.target,
      event: this.options.network.ports.get(source.definition.target)!.event });
    this.admit(source.definition.target, invocation);
    this.scheduleArrival(source);
  }

  private targetInstance(address: string): InstanceRuntime {
    return this.instances.get(this.topology.inputs.get(address)!.instanceId)!;
  }

  private admit(address: string, invocation: Invocation, settle?: Job['settle']): void {
    const input = this.topology.inputs.get(address)!;
    const instance = this.instances.get(input.instanceId)!;
    if (!instance.canAccept()) {
      this.reject(address, invocation, instance.host.up ? 'The waiting queue is full' : 'The host is unavailable', instance);
      settle?.('rejected');
      return;
    }
    const job: Job = { input, instance, invocation, address, settle, order: this.admitted++, phase: 'waiting' };
    instance.queue.push(job);
    this.record('Admitted', address, 'Input accepted', invocation);
    this.startAvailable(instance.host);
  }

  private reject(address: string, invocation: Invocation, reason: string, instance?: InstanceRuntime): void {
    if (instance) this.options.measurements.instances.get(instance.definition.id)!.rejected += 1;
    else this.options.measurements.rejectedDispatches += 1;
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
      this.reject(job.address, invocation, 'No handler guard matches the current state and request class', instance);
      this.settleJob(job, 'rejected');
      return;
    }
    instance.active = job;
    job.phase = 'processing';
    instance.host.advanceTo(this.now);
    instance.host.busy += 1;
    const selected = this.chooseOutcome(guard, instance.random);
    this.record('Service starts', job.address, `Duration ${selected.durationMs} ms`, invocation);
    this.schedule(this.now + selected.durationMs, EventPriority.ServiceFinish, () => this.finishService(job, selected));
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
    this.options.measurements.instances.get(instance.definition.id)!.execution.add(outcome.durationMs);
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
      this.schedule(this.now + timer.delayMs, EventPriority.Delivery, () => {
        if (instance.host.epoch !== epoch) {
          this.record('Aborted', address, 'Timer belonged to an earlier host execution', timed, 'aborted');
          return;
        }
        this.admit(address, timed);
      });
    }
  }

  private emitFrom(job: Job, outcome: Outcome, next: number): void {
    if (job.phase !== 'emitting') return;
    const { invocation } = job;
    for (let position = next; position < outcome.emit.length; position += 1) {
      const address = `${job.instance.definition.id}.${outcome.emit[position]}`;
      const output = this.record('Output', address, 'Event emitted', invocation);
      this.observe(address, invocation.packet, output);
      const departure = this.departures.get(address);
      if (departure) {
        departure(job, () => this.emitFrom(job, outcome, position + 1));
        return;
      }
      const links = this.topology.connections.get(address);
      if (!links) {
        if (invocation.packet.sequence) this.recordMessage(invocation, { kind: 'output', from: address, to: null,
          event: this.options.network.ports.get(address)!.event });
        continue;
      }

      this.send(links, invocation, () => this.emitFrom(job, outcome, position + 1));
      return;
    }
    job.phase = 'finished';
    job.instance.active = null;
    this.record('Completed', job.address, 'Invocation completed', invocation, 'completed');
    this.settleJob(job, 'completed');
    for (const { address, invocation: reply } of job.returns ?? []) this.admit(address, reply);
    this.startAvailable(job.instance.host);
  }

  private observe(address: string, packet: Packet, output?: TraceEntry): void {
    const { definition, counts, observations } = packet.workload;
    if (packet.cohort && observations) {
      const observed = observations.observe(address, packet, this.now);
      if (output && observed) output.observations = observed;
    }
    if (packet.assertionMatches) {
      for (const [index, assertion] of definition.assertions!.entries()) {
        if (assertion.output === address && (assertion.withinMs === undefined || atOrBefore(this.now, packet.arrival + assertion.withinMs))) {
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
    if (packet.eligible && atOrBefore(this.now, packet.deadline)) counts.onTime += 1;
    this.options.measurements.workloads.get(definition.id)!.latency.add(this.now - packet.arrival);
  }

  private settleJob(job: Job, status: TerminalStatus): void {
    const { settle } = job;
    if (settle) this.schedule(this.now, EventPriority.Terminal, () => settle(status));
  }

  private transfer(source: string, target: string, invocation: Invocation, delayMs: number, arrive: () => void,
    { immediate = false, onHandoff, messageKind = 'async', blocking, sentAtMs = invocation.createdAtMs }: TransferOptions = {}): void {
    const event = this.options.network.ports.get(source)!.event;
    const receive = messageKind && invocation.packet.sequence ? () => {
      this.recordMessage(invocation, { kind: messageKind, from: source, to: target, event, sentAtMs,
        connection: invocation.definition, ...(blocking !== undefined && { blocking }) });
      arrive();
    } : arrive;
    const transmit = () => {
      this.transmit(source, target, event, receive, invocation);
      onHandoff?.();
    };
    if (immediate) transmit();
    else this.schedule(this.now + delayMs, EventPriority.Delivery, transmit);
  }

  private transmit(source: string, target: string, event: string | null, arrive: () => void, invocation?: Invocation): void {
    const { ports } = this.options.network;
    const fromHost = ports.get(source)!.host;
    const toHost = ports.get(target)!.host;
    if (fromHost === toHost) return arrive();
    const sent = this.transport.send({ fromHost, toHost, event, timeMs: this.now }, arrive, hop => {
      const entry = this.record('Network hop', hop.id,
        `${event ?? 'Control frame'}, ${hop.bytes} bytes from ${hop.from} to ${hop.to}. Serializes at ${hop.startsMs} ms and arrives at ${hop.arrivesMs} ms.`, invocation);
      if (entry) entry.definition = `network-link:${hop.id}`;
    });
    if (!sent) throw new Error(`No physical network path carries ${event ?? 'the control frame'} from ${fromHost} to ${toHost}.`);
  }

  private mountConnector(connector: ResolvedConnector): void {
    const { attachments, operations, settings } = connector;
    if (operations.includes('open-call')) {
      const call = connectorCall(connector)!;
      for (const { request, returning } of call.callers) this.departures.set(request.endpoint,
        (job, resume) => this.sendCall(connector, call.callee, call.response, request.endpoint, returning, job, resume));
      this.departures.set(call.response.endpoint, (job, resume) => {
        this.matchCallReply(connector, call.response.endpoint, job.invocation);
        resume();
      });
      return;
    }
    const receivers = attachments.filter(binding => binding.direction === 'output');
    const senders = attachments.filter(binding => binding.direction === 'input');
    if (operations.includes('collect-branch')) {
      const receiver = receivers[0].endpoint;
      const host = this.targetInstance(receiver).host;
      const gate = new CorrelatedJoin<Packet>(senders.length);
      for (const sender of senders) this.departures.set(sender.endpoint, (job, resume) => {
        const branch = this.connectorInvocation(connector, job.invocation);
        this.transfer(sender.endpoint, receiver, branch, settings.delayMs, () => {
          if (!host.up) return this.rejectConnector('Join unavailable', connector, 'The join receiver is down', branch);
          const result = gate.receive(branch.packet, host.epoch, sender.endpoint, branch.id);
          if (result.kind === 'complete') {
            this.record('Join released', connector.reference, `Received all branches: ${result.witnesses.join(', ')}`, branch);
            this.deliverConnector(receiver, branch);
          } else {
            this.record(result.kind === 'duplicate' ? 'Duplicate branch' : 'Join waiting', connector.reference, sender.endpoint, branch);
          }
        });
        resume();
      });
    } else if (operations.includes('enqueue-fifo')) {
      const buffer = this.mountConnectorBuffer(connector, receivers);
      for (const sender of senders) this.departures.set(sender.endpoint, (job, accepted) => buffer.offer({
        source: sender.endpoint, envelope: this.connectorInvocation(connector, job.invocation), accepted,
        stillWaiting: () => job.phase === 'emitting',
      }));
    } else {
      for (const sender of senders) this.departures.set(sender.endpoint, (job, resume) => {
        const topic = job.invocation.packet.workload.definition.requestClass;
        const filters = operations.includes('match-subscription');
        const audience = filters ? receivers.filter(receiver => receiver.match === undefined || receiver.match === topic) : receivers;
        this.record('Connector selects', connector.reference, filters ? subscriptionSelection(topic, audience.length, receivers) : `${audience.length} receiving attachment(s)`,
          this.connectorInvocation(connector, job.invocation));
        for (const receiver of audience) {
          const delivery = this.connectorInvocation(connector, job.invocation);
          this.transfer(sender.endpoint, receiver.endpoint, delivery, settings.delayMs,
            () => this.deliverConnector(receiver.endpoint, delivery));
        }
        resume();
      });
    }
  }

  private mountConnectorBuffer(connector: ResolvedConnector, receivers: readonly ResolvedConnectorAttachment[]): ConnectorBuffer<Invocation> {
    const { operations, settings } = connector;
    const polling = operations.includes('poll-ready');
    const targets = receivers.map(binding => ({ endpoint: binding.endpoint, instance: this.targetInstance(binding.endpoint) }));
    let current = targets[0];
    let last = -1;
    const transfer = (source: string, invocation: Invocation, after: () => void) => {
      if (!operations.includes('choose-ready')) {
        this.transfer(source, current.endpoint, invocation, settings.delayMs, after);
        return;
      }
      const choose = () => {
        for (let offset = 1; offset <= targets.length; offset += 1) {
          const index = (last + offset) % targets.length;
          const offered = targets[index];
          if (!offered.instance.canAccept()) continue;
          current = offered;
          last = index;
          this.record('Connector selects consumer', connector.reference, `Selected ${offered.endpoint}`, invocation);
          this.transfer(source, offered.endpoint, invocation, 0, after, { immediate: true });
          return;
        }
        this.record('Connector waiting', connector.reference, 'No attached consumer can admit the head offer', invocation);
        this.schedule(this.now + settings.retryMs!, EventPriority.Delivery, choose);
      };
      this.schedule(this.now + settings.delayMs, EventPriority.Delivery, choose);
    };
    const buffer = new ConnectorBuffer<Invocation>(connector.settings, {
      transfer,
      schedule: (delay, action) => this.schedule(this.now + delay, EventPriority.Delivery, action),
      receiverReady: () => current.instance.canAccept(),
      deliver: invocation => this.deliverConnector(current.endpoint, invocation),
      trace: (event, invocation, detail) => this.record(event, connector.reference, detail, invocation),
      reject: invocation => this.rejectConnector('Connector rejected', connector, 'The waiting buffer is full', invocation),
    }, polling);
    if (!polling) {
      const host = current.instance.host.definition.id;
      const buffers = this.buffersByHost.get(host) ?? [];
      buffers.push(buffer);
      this.buffersByHost.set(host, buffers);
    }
    return buffer;
  }

  private notifyConnectorBuffers(host: HostRuntime): void {
    for (const buffer of this.buffersByHost.get(host.definition.id) ?? []) buffer.receiverChanged();
  }

  private connectorInvocation(connector: ResolvedConnector, parent: Invocation): Invocation {
    return this.createInvocation(parent.packet, parent, `connector-instance:${connector.reference}`);
  }

  private deliverConnector(address: string, invocation: Invocation): void {
    this.record('Connector delivery', address, 'Receiving attachment offered the event', invocation);
    this.admit(address, invocation);
  }

  private rejectConnector(event: string, connector: ResolvedConnector, reason: string, invocation: Invocation): void {
    if (invocation.packet.cohort) invocation.packet.workload.counts.rejected += 1;
    this.record(event, connector.reference, reason, invocation, 'rejected');
  }

  private sendCall(connector: ResolvedConnector, callee: ResolvedConnectorAttachment, response: ResolvedConnectorAttachment,
    source: string, returning: ResolvedConnectorAttachment, caller: Job, resume: () => void): void {
    const { settings } = connector;
    const request = this.connectorInvocation(connector, caller.invocation);
    const ticket: PendingCall = {
      connector, caller, returning, epoch: caller.instance.host.epoch, response: response.endpoint,
      continueCaller: settings.blocking ? resume : () => {}, replyStarted: false, settled: false,
    };
    request.call = ticket;
    this.record('Connector request', callee.endpoint, `Called from ${source}`, request);
    this.schedule(this.now + settings.timeoutMs!, EventPriority.Timeout, () =>
      this.failCall(ticket, 'Connector timeout', 'No matching reply reached the caller before the deadline', request));
    this.transfer(source, callee.endpoint, request, settings.delayMs, () => {
      if (ticket.settled) return;
      this.admit(callee.endpoint, request, status => {
        if (status !== 'completed' && !ticket.replyStarted) {
          this.transmit(callee.endpoint, source, null, () =>
            this.failCall(ticket, 'Connector call failed', `The callee invocation was ${status}`, request, status), request);
        }
      });
    }, { messageKind: 'call', blocking: settings.blocking });
    if (!settings.blocking) resume();
  }

  private callerAlive(ticket: PendingCall): boolean {
    const { host } = ticket.caller.instance;
    return host.up && host.epoch === ticket.epoch;
  }

  private failCall(ticket: PendingCall, event: string, reason: string, invocation: Invocation, calleeStatus?: TerminalStatus): void {
    if (ticket.settled) return;
    ticket.settled = true;
    if (!this.callerAlive(ticket)) return;
    if (calleeStatus) this.record(event, ticket.connector.reference, reason, invocation, calleeStatus);
    else this.rejectConnector(event, ticket.connector, reason, invocation);
    ticket.continueCaller();
  }

  private matchCallReply(connector: ResolvedConnector, source: string, invocation: Invocation): void {
    const ticket = invocation.call;
    if (!ticket || ticket.connector !== connector || ticket.response !== source || ticket.settled || ticket.replyStarted) {
      this.record('Connector reply ignored', connector.reference, 'This event has no outstanding matching invocation',
        this.connectorInvocation(connector, invocation));
      return;
    }
    ticket.replyStarted = true;
    const target = ticket.returning.endpoint;
    const reply = this.connectorInvocation(connector, invocation);
    reply.call = ticket.caller.invocation.call;
    this.transfer(source, target, reply, connector.settings.replyDelayMs!, () => this.returnCall(ticket, source, target, reply),
      { messageKind: false });
  }

  private returnCall(ticket: PendingCall, source: string, address: string, invocation: Invocation): void {
    if (ticket.settled) return;
    ticket.settled = true;
    if (!this.callerAlive(ticket)) {
      this.record('Connector reply lost', address, 'The originating caller is no longer available', invocation, 'aborted');
      return;
    }
    this.record('Connector return', address, 'Reply matched the originating call', invocation);
    if (invocation.packet.sequence) this.recordMessage(invocation, {
      kind: 'return', from: source, to: address, event: this.options.network.ports.get(source)!.event,
      sentAtMs: invocation.createdAtMs, connection: invocation.definition,
    });
    if (ticket.caller.phase === 'finished') this.admit(address, invocation);
    else (ticket.caller.returns ??= []).push({ address, invocation });
    ticket.continueCaller();
  }

  private send(links: Connection[], parent: Invocation, resume: () => void): void {
    const first = links[0];
    const protocol = connectorProtocols[first.mode];
    if (protocol.recipients === 'policy') {
      const controller = this.controllers.get(first.from)!;
      const sentAtMs = this.now;
      const decisionTime = sentAtMs + (controller.definition.implicit ? first.delayMs : 0);
      this.schedule(decisionTime, EventPriority.Delivery, () => this.dispatch(controller, parent, sentAtMs, resume));
      return;
    }

    const recipients = protocol.recipients === 'one' ? [first] : links;
    let awaitingRelease = recipients.length;
    for (const link of recipients) {
      const sent = this.createInvocation(parent.packet, parent, link.id);
      this.offer(link, sent, protocol, () => {
        awaitingRelease -= 1;
        if (awaitingRelease === 0) resume();
      });
    }
  }

  private offer(link: Connection, invocation: Invocation, protocol: Protocol, release: () => void): void {
    const blocking = protocol.release === 'terminal';
    const settle = blocking ? (status: TerminalStatus) => {
      const sentAtMs = this.now;
      this.transmit(link.to, link.from, null, () => {
        if (invocation.packet.sequence) this.recordMessage(invocation, {
          kind: 'return', from: link.to, to: link.from, event: `Settlement (${status})`, sentAtMs, connection: link.id,
        });
        if (status !== 'completed') this.record('Call failed', link.id, 'The caller can continue', invocation);
        release();
      }, invocation);
    } : undefined;
    this.record('Offer', link.to, blocking ? 'Blocking call sent' : 'Queued handoff sent', invocation);
    this.transfer(link.from, link.to, invocation, link.delayMs, () => this.admit(link.to, invocation, settle),
      { messageKind: blocking ? 'call' : 'async', ...(blocking && { blocking }), onHandoff: blocking ? undefined : release });
  }

  private dispatch(controller: ControllerRuntime, parent: Invocation, sentAtMs: number, release: () => void): void {
    const { id, output, implicit, definition } = controller.definition;
    const invocation = this.createInvocation(parent.packet, parent, id);
    const explain = this.options.replication === 0 && this.trace.length < MAX_TRACE_ENTRIES;
    let evidence: RoutingDecisionEvidence | undefined;
    const selected = controller.policy.choose(controller.targets(this.now, explain), invocation.id, controller.random,
      explain ? decision => { evidence = decision; } : undefined);
    this.record('Routing decision', output, selected ? `Selected ${selected.id}` : 'No destination selected', invocation, undefined, evidence);
    if (!selected) {
      this.reject(output, invocation, 'The routing policy had no eligible destination');
      release();
      return;
    }
    const { link } = controller.bindings.find(binding => binding.link.to === selected.id)!;
    const sent = { ...invocation, definition: link.id };
    this.record('Dispatched', link.to, `Connection ${link.id}`, sent);
    const settle = definition.onSettle?.length ? this.routeSettlement(controller, link.to, invocation) : undefined;
    const deliver = () => this.admit(link.to, sent, settle);
    this.transfer(link.from, link.to, sent, implicit ? 0 : link.delayMs, deliver, { immediate: implicit, onHandoff: release, sentAtMs });
  }

  private routeSettlement(controller: ControllerRuntime, from: string, invocation: Invocation): (status: TerminalStatus) => void {
    const { host } = controller.owner;
    const epoch = host.epoch;
    const delay = controller.definition.telemetry.terminalDelayMs ?? 0;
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
  const measurements = new Measurements(executable);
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
  if (executable.networkLinks !== undefined) simulated.network = summarizeNetwork(network,
    { start: experiment.observationStartMs ?? 0, end: experiment.observationEndMs ?? experiment.horizonMs }, networkSamples);
  const unreachable = unreachableOutputs(executable, simulated.workloads, reachable);
  return { experiment: { ...experiment }, exact: analyzeExact(model), simulated, trace, traceTruncated, processedEvents,
    executionSequences: executions.result(),
    ...(unreachable.length > 0 && { unreachableOutputs: unreachable }) };
}
