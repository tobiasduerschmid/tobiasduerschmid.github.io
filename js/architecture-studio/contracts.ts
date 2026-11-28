import type { AssemblyDefinition, AssemblyOccurrence } from './assembly.ts';
import type { RoutingAttachment, RoutingDecisionEvidence } from './router.ts';
import type { ConnectorInstance, ConnectorType } from './named-connectors.ts';
import type { StyleClaim, StyleDiagnostic } from './design-rules.ts';
import type { TacticApplication } from './tactic-applications.ts';
import type { NetworkLink, SimulatedNetwork } from './network.ts';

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
}

export interface Handler {
  input: string;
  outcomes: Outcome[];
  state?: string;
  requestClass?: string;
}

export interface ComponentType {
  id: string;
  inputs: Port[];
  outputs: Port[];
  handlers: Handler[];
  states?: string[];
  initialState?: string;
  routes?: RoutingAttachment[];
}

export interface ComponentInstance {
  id: string;
  type: string;
  host: string;
  queue: number;
  streamId?: string;
}

export interface Host {
  id: string;
  slots: number;
  mttfMs: number | null;
  mttrMs: number | null;
  idleW: number;
  activeW: number;
  downW: number;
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
  requestClass?: string;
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
  networkLinks?: NetworkLink[];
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

export interface ModelIssue {
  path: string;
  message: string;
  /** Authored occurrence path and shared behavior responsible for a receiving port. */
  missingHandler?: { endpoint: string; typeId: string; portId: string; event: string };
  connectorRole?: string;
  networkRoute?: { fromHost: string; toHost: string };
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
  status: 'calculated' | 'exceeds-state-limit' | 'numerically-ill-conditioned';
}

export interface SimulatedHost {
  id: string;
  availability: MeanEstimate;
  energyJ: MeanEstimate;
  observedWindowEnergyJ: MeanEstimate;
  utilization?: MeanEstimate;
}

export interface SimulatedInstance {
  id: string;
  execution: ObservedDuration;
  rejected: number;
  aborted: number;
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
  availability: MeanEstimate;
  mttfMs: MeanEstimate;
  firstFailures: number;
  censoredFirstFailures: number;
  mttrMs: number | null;
  repairs: number;
  censoredRepairs: number;
  throughputPerSecond?: MeanEstimate;
  offeredPerSecond?: MeanEstimate;
  completionRateFraction?: MeanEstimate;
  missionReliability?: MeanEstimate;
  rejected?: number;
  successful?: number;
  successfulEligible?: number;
  successfulOnTime?: number;
  successfulDeadlineProbability?: MeanEstimate;
  observations?: SimulatedObservation[];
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

export interface TraceEntry {
  timeMs: number;
  event: string;
  subject: string;
  request: string | null;
  detail: string;
  invocation?: string | null;
  parentInvocation?: string | null;
  definition?: string;
  status?: 'completed' | 'rejected' | 'aborted';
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
  exact: { handlers: ExactHandler[]; hosts: ExactHost[]; services?: ExactService[] };
  simulated: {
    sampling: 'deterministic' | 'stochastic';
    energyJ: MeanEstimate;
    observedWindowEnergyJ: MeanEstimate;
    hosts: SimulatedHost[];
    instances: SimulatedInstance[];
    workloads: SimulatedWorkload[];
    network?: SimulatedNetwork;
    rejectedDispatches?: number;
  };
  trace: TraceEntry[];
  traceTruncated: boolean;
  /** A bounded set of actual executions with replica and workload attribution. */
  executionSequences: ExecutionSequences;
  processedEvents: number;
  styles?: StyleDiagnostic[];
  /** Offered but unobserved outputs with no structural path even with all devices up. */
  unreachableOutputs?: { workloadId: string; milestoneId?: string }[];
}
