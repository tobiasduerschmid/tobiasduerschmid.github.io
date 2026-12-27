import type { AssemblyDefinition, AssemblyOccurrence } from './assembly.ts';
import type { RoutingAttachment, RoutingDecisionEvidence } from './router.ts';
import type { ConnectorInstance, ConnectorType } from './named-connectors.ts';
import type { StyleClaim, StyleDiagnostic } from './design-rules.ts';
import type { TacticApplication } from './tactic-applications.ts';
import type { NetworkLink, SimulatedNetwork, Site, SiteLink } from './network.ts';

export type ConnectionMode = 'queue' | 'call' | 'dispatch';
export type InputSchedule = 'once' | 'periodic' | 'poisson';

export interface Port {
  id: string;
  event: string;
}

export interface Outcome {
  probability: number;
  durationMs: number;
  emit: string[];
  nextState?: string;
  timers?: { input: string; delayMs: number }[];
  /** For an output listed in `emit`, the event type this outcome sends on it: that output's type or a subtype. */
  emitAs?: Record<string, string>;
}

export interface Handler {
  input: string;
  outcomes: Outcome[];
  state?: string;
  requestClass?: string;
  /** The rule handles only messages of this event type or a subtype. Omitted: any message the input accepts. */
  event?: string;
}

export interface ComponentType {
  id: string;
  inputs: Port[];
  outputs: Port[];
  handlers: Handler[];
  states?: string[];
  initialState?: string;
  routes?: RoutingAttachment[];
  /** Present on a watchdog type: how it watches the components its monitoring connector attaches. */
  watch?: Watch;
  /** Outputs that send a heartbeat while the component serves, every interval of the watchdog they are attached to. */
  heartbeats?: { output: string }[];
  /** Why the type exists, in one sentence. Documentation for the student: the simulation never reads it. */
  purpose?: string;
  /** What the type must know, do or decide (Responsibility-Driven Design). The simulation never reads them. */
  responsibilities?: Responsibility[];
}

export interface Responsibility {
  kind: 'knows' | 'does' | 'decides';
  text: string;
}

export type WatchMethod = 'ping-echo' | 'heartbeat';

/** A watchdog's configuration. Interval and timeout live here only; the monitoring connector and watched components read them. */
export interface Watch {
  method: WatchMethod;
  intervalMs: number;
  timeoutMs: number;
  onFailure: 'restart' | 'report';
  /** Ping/echo: the output that sends pings. */
  output?: string;
  /** Ping/echo: the input that takes echoes. Heartbeat: the input that takes heartbeats. */
  input: string;
}

export interface ComponentInstance {
  id: string;
  type: string;
  host: string;
  queue: number;
  streamId?: string;
  /** Mean of the exponential serving time until the component crashes. Absent or null: it never crashes. */
  mttfMs?: number | null;
  /** Time from a start until the component serves. Absent means 0 ms. */
  startupMs?: number;
  /** A warm spare: a replica that Replicate and distribute added, standing by until it takes over. */
  standby?: true;
  /** Crashes at a set time, the same in every run: crashed at `atMs`, restarted `forMs` later. */
  crashes?: ComponentCrash[];
}

/** A planned crash of a component: it crashes at `atMs` and is restarted `forMs` later, then serves after its startup. */
export interface ComponentCrash {
  atMs: number;
  forMs: number;
}

/** How a host's free lane picks its next waiting job. `arrival` (the default) takes the oldest admitted job. */
export type SchedulingPolicy = 'arrival' | 'priority' | 'deadline';

/** A planned outage of a host: down from `atMs` for `forMs`, the same in every run. */
export interface HostOutage {
  atMs: number;
  forMs: number;
}

export interface Host {
  id: string;
  slots: number;
  /** Absent means `arrival`. Non-preemptive: the choice is made only when a lane is free. */
  scheduling?: SchedulingPolicy;
  mttfMs: number | null;
  mttrMs: number | null;
  idleW: number;
  activeW: number;
  downW: number;
  /** Site of this device when the document has no networkLinks; omitted means the implicit site Local. */
  site?: string;
  /** Outages at a set time, none overlapping; absent means none. */
  outages?: HostOutage[];
}

export interface Connection {
  id: string;
  from: string;
  to: string;
  mode: ConnectionMode;
  delayMs: number;
  weight?: number;
}

export interface Workload {
  id: string;
  target: string;
  schedule: InputSchedule;
  startMs: number;
  intervalMs: number | null;
  untilMs: number | null;
  completion: string;
  deadlineMs: number;
  /** The share of requests that must finish within the deadline, in (0, 1]. Omitted means 1 (every request). */
  onTimeTarget?: number;
  requestClass?: string;
  /** The event types of arriving messages: subtypes of the target's type, with shares that sum to 1. Omitted: the target's type. */
  mix?: { event: string; share: number }[];
  /** Only an emission of this event type, or a subtype, at the completion output completes a request. */
  completionEvent?: string;
  /** A whole number 0 to 9, higher served first on a host that schedules by fixed priority. Absent means 0. */
  priority?: number;
  assertions?: WorkloadAssertion[];
  observations?: WorkloadObservation[];
}

export interface WorkloadAssertion {
  output: string;
  count: number;
  withinMs?: number;
}

export interface WorkloadObservation {
  id: string;
  output: string;
  /** Inherits the workload deadline when omitted. */
  deadlineMs?: number;
  /** Omission admits every class. An explicit empty list admits none. */
  requestClasses?: string[];
  /** Only emissions of this event type, or a subtype, are observed. */
  event?: string;
}

export interface Experiment {
  horizonMs: number;
  replications: number;
  seed: number;
  observationStartMs?: number;
  observationEndMs?: number;
}

export type AnalysisOptions = Partial<Experiment>;

export interface ArchitectureModel {
  review?: import('./architecture-review.ts').ArchitectureReview;
  version: 1;
  title: string;
  types: ComponentType[];
  instances: ComponentInstance[];
  hosts: Host[];
  connections: Connection[];
  /** Present, even empty, selects explicit host-to-host links; absent selects the site-based network. */
  networkLinks?: NetworkLink[];
  sites?: Site[];
  siteLinks?: SiteLink[];
  /** Event type declarations: a type needs one only to have parents, or to exist before a port uses it. */
  eventTypes?: EventTypeDeclaration[];
  /** Payload bytes by event type. A type without its own size takes the one size its parents resolve to. */
  eventSizes?: Record<string, number>;
  workloads: Workload[];
  experiment: Experiment;
  styleClaims?: StyleClaim[];
  assemblyLibrary?: AssemblyDefinition[];
  assemblies?: AssemblyOccurrence[];
  tacticApplications?: TacticApplication[];
  connectorTypes?: ConnectorType[];
  connectorInstances?: ConnectorInstance[];
  diagramLayout?: Record<string, Record<string, { x: number; y: number }>>;
}

/** An event type and its direct generalizations, in order. */
export interface EventTypeDeclaration {
  id: string;
  parents: string[];
}

export interface ModelIssue {
  path: string;
  message: string;
  /** Authored occurrence path and shared behavior responsible for a receiving port. */
  missingHandler?: { endpoint: string; typeId: string; portId: string; event: string };
  /** An event type that can reach a receiving port, and that no rule of its component type handles. */
  missingRule?: { endpoint: string; typeId: string; portId: string; event: string };
  /**
   * An event type that can reach a port and matches two rules whose event guards are equally specific: the indices of
   * the two rules in the type's handlers, and their guards.
   */
  ambiguousRule?: { endpoint: string; typeId: string; portId: string; event: string; handlers: [number, number]; guards: [string, string] };
  connectorRole?: string;
  networkRoute?: { fromHost: string; toHost: string };
  /** Two sites that no chain of site links joins. */
  networkSites?: { from: string; to: string };
}

export interface MeanEstimate {
  n: number;
  mean: number | null;
  low: number | null;
  high: number | null;
}

export interface ObservedDuration {
  n: number;
  minMs: number | null;
  maxMs: number | null;
  meanMs: number | null;
  rangeMs: number | null;
  jitterMs: number | null;
  p95Ms?: number | null;
}

export interface ExactHandler {
  type: string;
  input: string;
  minMs: number;
  maxMs: number;
  meanMs: number;
  rangeMs: number;
  varianceMs2: number;
  jitterMs: number;
  state?: string;
  requestClass?: string;
  /** The rule's event type guard. */
  event?: string;
}

export interface ExactHost {
  id: string;
  availability: number;
  mttfMs: number | null;
  mttrMs: number | null;
  survival: number;
}

export interface ExactService {
  id: string;
  availability: number | null;
  mttfMs: number | null;
  mttrMs: number | null;
  status: 'calculated' | 'exceeds-state-limit' | 'numerically-ill-conditioned' | 'covers-host-failures-only' | 'warm-spare';
}

export interface SimulatedHost {
  id: string;
  availability: MeanEstimate;
  energyJ: MeanEstimate;
  observedWindowEnergyJ: MeanEstimate;
  utilization?: MeanEstimate;
  /** Present only when the host does not schedule first come, first served. */
  scheduling?: Exclude<SchedulingPolicy, 'arrival'>;
  /** Starts of observed jobs taken ahead of a job admitted earlier; present with `scheduling`. */
  reordered?: number;
}

/**
 * Per-instance measurements. Counts and durations include a job when the workload request it serves arrived inside the
 * observation window, the rule the workload counters use. Occupancy and `waitingAtEnd` are measured over time instead.
 */
export interface SimulatedInstance {
  id: string;
  /** Inputs this instance admitted, matched replies included. */
  admitted: number;
  execution: ObservedDuration;
  /** Admission to service start, for jobs that started. */
  waiting: ObservedDuration;
  /** Service start until the job finished: processing plus time blocked in calls and hand-offs. */
  occupied: ObservedDuration;
  /** Per finished job: occupied minus execution, the time held in blocking calls and blocked connector writes. */
  blocked: ObservedDuration;
  /**
   * What held the blocked jobs: the callee instance of a blocking call, or the connector reference of a blocked write.
   * `n` counts the jobs held by that cause and `meanMs` their mean time held by it. Largest total first.
   */
  blockedBy: { id: string; n: number; meanMs: number }[];
  /** Fraction of the observed up time in which this instance held a job, one sample per replication. */
  occupancy: MeanEstimate;
  /** Jobs waiting (admitted, not started) at the horizon, one sample per replication. */
  waitingAtEnd: MeanEstimate;
  /** The sum of `rejectedBy`. */
  rejected: number;
  rejectedBy: { queueFull: number; hostDown: number; noHandler: number; componentDown: number };
  aborted: number;
  /** Present when the instance or its host can fail. */
  availability?: InstanceAvailability;
  /** Present when the instance answered a ping: monitoring work, kept out of the request statistics above. */
  monitoring?: { pingsAnswered: number; share: MeanEstimate };
}

/** Uptime and outages of one component occurrence. An outage counts when it begins inside the observation window. */
export interface InstanceAvailability {
  /** Share of the window in which the component served, one sample per run. */
  uptime: MeanEstimate;
  failures: number;
  /** Per closed outage, from going down to serving again. */
  repair: ObservedDuration;
  /**
   * Per closed outage, one sample each (0 when the part did not occur); the three add up to its repair time:
   * failed on an up host, host down, starting.
   */
  detect: ObservedDuration;
  hostWait: ObservedDuration;
  startup: ObservedDuration;
  /** Outages still open at the end of a run, which have no repair time. */
  openOutages: number;
  unnecessaryRestarts: number;
  /** Serving time lost to unnecessary restarts. */
  lostServingMs: number;
}

/** What one watchdog measured about one watched component. */
export interface SimulatedWatch {
  watchdog: string;
  component: string;
  method: WatchMethod;
  /** Pings sent, or heartbeats expected. */
  checksSent: number;
  checksAnswered: number;
  checksMissed: number;
  detected: number;
  /** From a crash to the watchdog's decision. */
  detection: ObservedDuration;
  /** Suspicions of a serving component, their count and total duration. */
  wrongSuspicions: number;
  wrongSuspicionMs: number;
  unnecessaryRestarts: number;
  undetectedAtEnd: number;
  /** The detection bounds computed from the design (`detectionBounds`). */
  expected: { minMs: number; maxMs: number };
}

export interface SimulatedWatchdog {
  id: string;
  messagesPerSecond: MeanEstimate;
  bytesPerSecond: MeanEstimate;
  /** The link whose capacity the watchdog's messages use most, with that share. */
  busiestLink: { id: string; share: number } | null;
  watches: SimulatedWatch[];
}

/** A replicated component and its copies: the share of the window in which at least one copy served. */
export interface SimulatedPool {
  members: string[];
  anyServing: MeanEstimate;
  /** Present when a member is a warm spare: takeovers, the gap each left, and suspicions no spare could answer. */
  spares?: { takeovers: number; gap: ObservedDuration; missed: number };
}

/** The first run's availability, as intervals per component that can fail and per watchdog, with watchdog decisions. */
export interface AvailabilityTimeline {
  horizonMs: number;
  rows: {
    id: string;
    role: 'component' | 'watchdog';
    intervals: { state: 'serving' | 'failed' | 'starting' | 'host-down' | 'standby'; fromMs: number; toMs: number }[];
  }[];
  /** `takeover`: `component` is the warm spare that took over after `watchdog` suspected a member on duty. */
  marks: { timeMs: number; watchdog: string; component: string; kind: 'restart' | 'unnecessary-restart' | 'suspect' | 'takeover' }[];
  /** Intervals and marks beyond the budget of 400 per row and 400 marks. */
  omitted: number;
  /** The hosts' outages at a set time inside the horizon; absent when no host has one. */
  outages?: { host: string; fromMs: number; toMs: number }[];
  /** The components' crashes at a set time inside the horizon; absent when no component has one. */
  crashes?: { component: string; fromMs: number; toMs: number }[];

}

/**
 * The first run's flow inside a window from its start (analyzeArchitecture's `flow` option): each hand-off a connection
 * carried, when it was sent, and each item a component took, when it was admitted and when its service started and ended.
 */
export interface RunFlow {
  windowMs: number;
  items: { connection: string; sentMs: number }[];
  services: { instance: string; admittedMs: number; startMs: number; endMs: number }[];
  /** Whether records were left out for want of room. */
  truncated: boolean;
}

/** The first run's waiting places over time (analyzeArchitecture's `queueDepth` option). */
export interface QueueDepth {
  /** Where the buckets start (the observation window's start) and how long each is. */
  fromMs: number;
  bucketMs: number;
  places: {
    /** A component occurrence, or a named connector's reference. */
    id: string;
    kind: 'component' | 'connector';
    /** Its waiting places: a component's waiting capacity, or the connector's buffer capacity. */
    capacity: number;
    maxDepth: number;
    /** When it first reached its deepest. */
    maxAtMs: number;
    /** When it first refused or dropped an item for want of room; null when it never did. */
    firstLossMs: number | null;
    /** The deepest it got in each bucket. */
    series: number[];
  }[];
}

/** One named connector occurrence, identified by its scoped reference. Items count by the request's arrival in the window. */
export interface SimulatedConnector {
  id: string;
  /** Items a receiving attachment admitted (call–return: requests and matched replies). */
  delivered: number;
  /** Items the connector lost: dropped when full, refused by the receiver, timed out, or unavailable. */
  dropped: number;
  /** Offer until delivery, for the buffered kinds (pipe, message queue, competing-consumer queue). */
  transit?: ObservedDuration;
}

export interface ObservedLatencyBin {
  minMs: number;
  maxMs: number;
  count: number;
}

export interface SimulatedObservation {
  id: string;
  output: string;
  resolvedOutput?: string;
  deadlineMs: number;
  requestClasses?: string[];
  /** The milestone's event type filter: only emissions of this type, or a subtype, were observed. */
  event?: string;
  offered: number;
  applicable: number;
  observed: number;
  duplicates: number;
  /** Applicable requests with at least their full deadline window before the horizon. */
  eligible: number;
  onTime: number;
  late: number;
  missing: number;
  censored: number;
  earlyObservations: number;
  deadlineProbability: MeanEstimate;
  latency: ObservedDuration;
  latencyDistribution: ObservedLatencyBin[];
  /** The longest time between two successive first observations inside the window, worst over the runs. */
  longestGap: { ms: number; fromMs: number } | null;
}

export interface SimulatedWorkload {
  id: string;
  arrivals: number;
  observed: number;
  unobserved: number;
  duplicates: number;
  eligible: number;
  onTime: number;
  rightCensored: number;
  deadlineProbability: MeanEstimate;
  latency: ObservedDuration;
  /** Mean latency of each run's completed requests that arrived inside the observation window, one sample per run that completed one; absent when none did. */
  meanLatency?: MeanEstimate;
  availability: MeanEstimate;
  mttfMs: MeanEstimate;
  firstFailures: number;
  censoredFirstFailures: number;
  mttrMs: number | null;
  repairs: number;
  censoredRepairs: number;
  throughputPerSecond?: MeanEstimate;
  /** The longest time between two successive completions inside the window, worst over the runs, and when it began. */
  longestGap?: { ms: number; fromMs: number } | null;
  offeredPerSecond?: MeanEstimate;
  completionRateFraction?: MeanEstimate;
  missionReliability?: MeanEstimate;
  rejected?: number;
  /** Requests whose last work ended before they completed: rejected, dropped, aborted, failed, or consumed without output. */
  lost: number;
  /** Requests not completed with work still in the system at the horizon, summed over replications. */
  pending: number;
  successful?: number;
  successfulEligible?: number;
  successfulOnTime?: number;
  successfulDeadlineProbability?: MeanEstimate;
  observations?: SimulatedObservation[];
  scenarioDeadlines?: SimulatedObservation[];
  /** One row per arriving event type, in mix order; present when the workload's mix has two or more types. */
  byEvent?: SimulatedEventType[];
  /**
   * With a completion type: requests that ended without completing after emitting only excluded types at the completion
   * output, each counted under the first excluded type it emitted there. Descending by count, then by name; absent when none.
   */
  excludedCompletions?: { event: string; requests: number }[];
  assertions?: {
    output: string;
    count: number;
    withinMs: number | null;
    observed: number;
    evaluated: number;
    passed: number;
    failed: number;
    censored: number;
  }[];
}

/** A workload's results for the requests that arrived as one event type of its mix. */
export interface SimulatedEventType {
  event: string;
  arrivals: number;
  observed: number;
  lost: number;
  pending: number;
  eligible: number;
  onTime: number;
  deadlineProbability: MeanEstimate;
  latency: ObservedDuration;
}

export interface TraceEntry {
  timeMs: number;
  event: string;
  subject: string;
  request: string | null;
  detail: string;
  invocation?: string | null;
  parentInvocation?: string | null;
  definition?: string;
  status?: 'completed' | 'rejected' | 'aborted' | 'failed';
  routing?: RoutingDecisionEvidence;
  observations?: { id: string; duplicate: boolean }[];
}

/** A recorded handoff or terminal emission belonging to one original workload arrival. */
export interface ExecutionMessage {
  timeMs: number;
  /** Originating emission, before any connector or network wait, when there was a transfer. */
  sentAtMs?: number;
  kind: 'arrival' | 'async' | 'call' | 'return' | 'output';
  /** Null denotes the workload source or an emission without an attached receiver. */
  from: string | null;
  to: string | null;
  event: string;
  /** The message's event type, when it differs from `event`, the type of the port it left. */
  sentAs?: string;
  connection?: string;
  blocking?: boolean;
  invocation: string;
  parentInvocation: string | null;
}

export interface ExecutionSample {
  workloadId: string;
  request: string;
  replication: number;
  startedAtMs: number;
  messages: ExecutionMessage[];
  /** This sample has more messages than were retained. */
  truncated: boolean;
  failedAssertions?: { index: number; observed: number }[];
}

export interface ExecutionSequences {
  samples: ExecutionSample[];
  /** At least one offered request was outside the sequence sample budget. */
  truncated: boolean;
  participants: Record<string, { reference: string; type: string; host: string }>;
}

export interface AnalysisResult {
  experiment: Experiment;
  /** True when any replication drew a random number. Without draws every replication repeats the first, and estimates are exact. */
  stochastic: boolean;
  exact: { handlers: ExactHandler[]; hosts: ExactHost[]; services?: ExactService[] };
  simulated: {
    sampling: 'deterministic' | 'stochastic';
    energyJ: MeanEstimate;
    observedWindowEnergyJ: MeanEstimate;
    hosts: SimulatedHost[];
    instances: SimulatedInstance[];
    connectors: SimulatedConnector[];
    workloads: SimulatedWorkload[];
    network?: SimulatedNetwork;
    rejectedDispatches?: number;
    watchdogs?: SimulatedWatchdog[];
    pools?: SimulatedPool[];
  };
  trace: TraceEntry[];
  traceTruncated: boolean;
  /** A bounded set of actual executions with replica and workload attribution. */
  executionSequences: ExecutionSequences;
  processedEvents: number;
  styles?: StyleDiagnostic[];
  /** The first run's availability over time, when a component or its host can fail or a watchdog runs. */
  availabilityTimeline?: AvailabilityTimeline;
  queueDepth?: QueueDepth;
  flow?: RunFlow;
  /** The network links' outages at a set time inside the horizon; absent when no link has one. */
  linkOutages?: { link: string; fromMs: number; toMs: number }[];
  /** Offered but unobserved outputs with no structural path even with all devices up. */
  unreachableOutputs?: { workloadId: string; milestoneId?: string }[];
}
