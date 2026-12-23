import type { AnalysisResult, ArchitectureModel, ComponentInstance, Connection, ModelIssue, TraceEntry } from './contracts.ts';
import { validateFlatModel } from './event-validation.ts';
import { validateRouting } from './router-validation.ts';
import { isWatchedAttachment } from './watch.ts';

/** A new replica and its host; `standby: true` makes it a warm spare that stands by until it takes over. */
export interface ReplicaPlacement { id: string; host: string; standby?: boolean }
type ExecutionPlacement = ReplicaPlacement & { streamId?: string };

export type TacticRequest =
  | { id: 'replicate-and-distribute'; instanceId: string; ingressConnectionId: string; replicas: readonly ReplicaPlacement[]; requireDistinctHosts?: boolean }
  | { id: 'increase-waiting-capacity'; instanceId: string; capacity: number }
  | { id: 'decouple-blocking'; connectionId: string; delayMs: number; capacity: number; workloadId: string; branchCompletion: string; branchDeadlineMs: number };

type TacticId = TacticRequest['id'];
type Arguments = {
  instanceId?: string;
  ingressConnectionId?: string;
  replicas?: readonly ExecutionPlacement[];
  requireDistinctHosts?: boolean;
  connectionId?: string;
  capacity?: number;
  delayMs?: number;
  workloadId?: string;
  branchCompletion?: string;
  branchDeadlineMs?: number;
};
type LinkParameter = 'ingressConnectionId' | 'connectionId';
type InstanceReference = { named: 'instanceId' } | { receiverOf: LinkParameter };

type Predicate =
  | { kind: 'instance-exists'; instance: InstanceReference }
  | { kind: 'point-bindings-only'; instance: InstanceReference }
  | { kind: 'compatible-replica-ingress'; instance: InstanceReference; ingress: LinkParameter }
  | { kind: 'valid-replica-placement'; ingress: LinkParameter; placements: 'replicas'; distinctByDefault: true }
  | { kind: 'no-self-binding'; instance: InstanceReference }
  | { kind: 'watched-template'; instance: InstanceReference; placements: 'replicas' }
  | { kind: 'valid-capacity'; instance: InstanceReference; amount: 'capacity'; increaseOnly?: boolean }
  | { kind: 'blocking-branch'; link: LinkParameter }
  | { kind: 'observation-exists'; workload: 'workloadId'; output: 'branchCompletion'; deadline: 'branchDeadlineMs' };

type Operation =
  | { kind: 'copy-instances'; source: InstanceReference; placements: 'replicas' }
  | { kind: 'copy-outgoing-bindings'; source: InstanceReference; placements: 'replicas' }
  | { kind: 'copy-monitoring-attachments'; source: InstanceReference; placements: 'replicas' }
  | { kind: 'set-dispatch-mode'; ingress: LinkParameter }
  | { kind: 'copy-dispatch-bindings'; ingress: LinkParameter; placements: 'replicas' }
  | { kind: 'set-waiting-capacity'; instance: InstanceReference; value: 'capacity' }
  | { kind: 'replace-connection-mode'; link: LinkParameter; mode: Connection['mode']; delay: 'delayMs' };

type Comparison = 'report' | 'at-least-before' | 'at-most-before' | 'every-eligible';
type Observation = { kind: 'workload'; workloadId: string; output: string; withinMs: number };

export type TacticConsequence = {
  metric: 'dispatch-attempts' | 'rejections' | 'mean-queue-wait-ms' | 'mean-energy-j' | 'p95-latency-ms' | 'deadline-fraction' | 'branch-completions';
  comparison: Comparison;
  evidence: 'replications' | 'first-trace';
  workloadId?: string;
  instanceId?: string;
  destinations?: string[];
  observation?: Observation;
};

type ConsequenceRule = Omit<TacticConsequence, 'workloadId' | 'instanceId' | 'destinations' | 'observation'> & {
  scope?: 'workloads' | 'named-instance' | 'selected-workload' | 'replica-ingress' | 'observed-branch';
};

export interface TacticDefinition {
  id: TacticId;
  label: string;
  applicability: readonly Predicate[];
  operations: readonly Operation[];
  consequences: readonly ConsequenceRule[];
}

const template = { named: 'instanceId' } as const;
const receiver = { receiverOf: 'connectionId' } as const;

export const tacticDefinitions: Readonly<Record<TacticId, TacticDefinition>> = {
  'replicate-and-distribute': {
    id: 'replicate-and-distribute', label: 'Replicate and distribute',
    applicability: [
      { kind: 'instance-exists', instance: template },
      { kind: 'point-bindings-only', instance: template },
      { kind: 'compatible-replica-ingress', instance: template, ingress: 'ingressConnectionId' },
      { kind: 'valid-replica-placement', ingress: 'ingressConnectionId', placements: 'replicas', distinctByDefault: true },
      { kind: 'no-self-binding', instance: template },
      { kind: 'watched-template', instance: template, placements: 'replicas' },
    ],
    operations: [
      { kind: 'copy-instances', source: template, placements: 'replicas' },
      { kind: 'copy-outgoing-bindings', source: template, placements: 'replicas' },
      { kind: 'copy-monitoring-attachments', source: template, placements: 'replicas' },
      { kind: 'set-dispatch-mode', ingress: 'ingressConnectionId' },
      { kind: 'copy-dispatch-bindings', ingress: 'ingressConnectionId', placements: 'replicas' },
    ],
    consequences: [
      { metric: 'dispatch-attempts', comparison: 'report', evidence: 'first-trace', scope: 'replica-ingress' },
      { metric: 'deadline-fraction', comparison: 'at-least-before', evidence: 'replications', scope: 'workloads' },
      { metric: 'p95-latency-ms', comparison: 'report', evidence: 'replications', scope: 'workloads' },
      { metric: 'mean-energy-j', comparison: 'report', evidence: 'replications' },
    ],
  },
  'increase-waiting-capacity': {
    id: 'increase-waiting-capacity', label: 'Increase waiting capacity',
    applicability: [
      { kind: 'instance-exists', instance: template },
      { kind: 'valid-capacity', instance: template, amount: 'capacity', increaseOnly: true },
    ],
    operations: [{ kind: 'set-waiting-capacity', instance: template, value: 'capacity' }],
    consequences: [
      { metric: 'rejections', comparison: 'at-most-before', evidence: 'replications', scope: 'named-instance' },
      { metric: 'mean-queue-wait-ms', comparison: 'report', evidence: 'first-trace', scope: 'named-instance' },
      { metric: 'p95-latency-ms', comparison: 'report', evidence: 'replications', scope: 'workloads' },
      { metric: 'deadline-fraction', comparison: 'report', evidence: 'replications', scope: 'workloads' },
    ],
  },
  'decouple-blocking': {
    id: 'decouple-blocking', label: 'Decouple a blocking branch',
    applicability: [
      { kind: 'blocking-branch', link: 'connectionId' },
      { kind: 'valid-capacity', instance: receiver, amount: 'capacity' },
      { kind: 'observation-exists', workload: 'workloadId', output: 'branchCompletion', deadline: 'branchDeadlineMs' },
    ],
    operations: [
      { kind: 'replace-connection-mode', link: 'connectionId', mode: 'queue', delay: 'delayMs' },
      { kind: 'set-waiting-capacity', instance: receiver, value: 'capacity' },
    ],
    consequences: [
      { metric: 'deadline-fraction', comparison: 'at-least-before', evidence: 'replications', scope: 'selected-workload' },
      { metric: 'branch-completions', comparison: 'every-eligible', evidence: 'first-trace', scope: 'observed-branch' },
    ],
  },
};

export type TacticEdit = {
  kind: 'add' | 'replace';
  collection: 'instances' | 'connections' | 'types' | 'connectorInstances';
  id: string;
  field?: string;
  before?: unknown;
  after: unknown;
  copiedFrom?: { sourceId: string; replicaId: string };
};

export interface TacticPlan {
  readonly id: TacticId;
  readonly before: ArchitectureModel;
  readonly after: ArchitectureModel;
  readonly edits: readonly TacticEdit[];
  readonly consequences: readonly TacticConsequence[];
}

export class TacticApplicationError extends Error {
  readonly issues: readonly ModelIssue[];

  constructor(issues: readonly ModelIssue[]) {
    super(`${issues[0].path}: ${issues[0].message}`);
    this.name = 'TacticApplicationError';
    this.issues = issues;
  }
}

function instanceOwner(address: string): string {
  return address.split('.')[0];
}

function renameOwner(address: string, newOwner: string): string {
  return `${newOwner}.${address.split('.')[1]}`;
}

function findConnection(model: ArchitectureModel, args: Arguments, parameter: LinkParameter): Connection | undefined {
  return model.connections.find(link => link.id === args[parameter]);
}

function findInstance(model: ArchitectureModel, args: Arguments, reference: InstanceReference): ComponentInstance | undefined {
  const id = 'named' in reference ? args[reference.named] : findConnection(model, args, reference.receiverOf)?.to.split('.')[0];
  return model.instances.find(instance => instance.id === id);
}

function replicaPool(model: ArchitectureModel, ingress: Connection) {
  const routes = model.connections.filter(link => link.from === ingress.from);
  const instances = new Map(model.instances.map(instance => [instance.id, instance]));
  return { routes, participants: routes.map(link => instances.get(instanceOwner(link.to))!) };
}

function validatePlacements(
  model: ArchitectureModel, ingress: Connection, placements: Arguments['replicas'], distinct: boolean,
): ModelIssue | undefined {
  const { participants } = replicaPool(model, ingress);
  const hosts = new Set(model.hosts.map(host => host.id));
  const allocated = new Set(participants.map(instance => instance.host));
  if (!Array.isArray(placements) || placements.length === 0) {
    return { path: 'replicas', message: 'Name at least one new replica and its existing host.' };
  }
  if (distinct && allocated.size !== participants.length) {
    return { path: 'replicas', message: 'The existing pool already shares a physical host.' };
  }
  const names = new Set(model.instances.map(instance => instance.id));
  for (const placement of placements) {
    if (!placement || typeof placement.id !== 'string' || names.has(placement.id) || !hosts.has(placement.host)) {
      return { path: 'replicas', message: 'Each replica needs an unused identifier and an existing host.' };
    }
    if (distinct && allocated.has(placement.host)) {
      return { path: 'replicas', message: `Host ${placement.host} already carries a replica. Choose a distinct host or allow co-location explicitly.` };
    }
    names.add(placement.id);
    allocated.add(placement.host);
  }

}

function outputExists(model: ArchitectureModel, address: string | undefined): boolean {
  if (typeof address !== 'string') return false;
  const [id, port, extra] = address.split('.');
  const type = model.instances.find(instance => instance.id === id)?.type;
  return extra === undefined && !!model.types.find(item => item.id === type)?.outputs.some(output => output.id === port);
}

function checkPredicate(model: ArchitectureModel, args: Arguments, predicate: Predicate,
  namedBindings: ReadonlyMap<string, string>): ModelIssue | undefined {
  switch (predicate.kind) {
    case 'point-bindings-only': {
      const instance = findInstance(model, args, predicate.instance);
      const connector = instance && namedBindings.get(instance.id);
      if (connector) return { path: 'instanceId',
        message: `The named connector ${connector} attaches to this instance. This tactic copies point bindings. Place and attach replicas explicitly for this protocol.` };
      break;
    }
    case 'instance-exists':
      if (!findInstance(model, args, predicate.instance)) return { path: 'instanceId', message: 'Choose an existing instance.' };
      break;
    case 'compatible-replica-ingress': {
      const instance = findInstance(model, args, predicate.instance);
      const ingress = findConnection(model, args, predicate.ingress);
      if (!ingress || !instance) return { path: predicate.ingress, message: 'Choose an existing incoming connection to the template instance.' };
      const { participants, routes } = replicaPool(model, ingress);
      if (instanceOwner(ingress.to) !== instance.id || participants.some(item => item.type !== instance.type)
        || routes.some(link => link.to.split('.')[1] !== ingress.to.split('.')[1])
        || participants.some(item => item.id === instanceOwner(ingress.from))
        || (ingress.mode !== 'dispatch' && routes.length !== 1)) {
        return { path: predicate.ingress, message: 'Choose a direct single-delivery ingress from outside the pool to the template input.' };
      }
      break;
    }
    case 'valid-replica-placement': {
      const ingress = findConnection(model, args, predicate.ingress);
      if (ingress) return validatePlacements(model, ingress, args[predicate.placements], args.requireDistinctHosts ?? predicate.distinctByDefault);
      break;
    }
    case 'no-self-binding': {
      const id = findInstance(model, args, predicate.instance)?.id;
      if (id && model.connections.some(link => instanceOwner(link.from) === id && instanceOwner(link.to) === id)) {
        return { path: 'instanceId', message: 'The template has a self-connection. Bind that feedback explicitly before replicating.' };
      }
      break;
    }
    case 'watched-template': {
      const source = findInstance(model, args, predicate.instance);
      const wantsSpare = args[predicate.placements]?.some(replica => replica.standby === true);
      if (source && wantsSpare && watchedAttachments(model, source.id).length === 0) {
        return { path: 'instanceId',
          message: 'A warm spare takes over when a watchdog suspects the replica it stands in for. Watch the component with a watchdog first.' };
      }
      break;
    }
    case 'valid-capacity': {
      const instance = findInstance(model, args, predicate.instance);
      if (!instance) return { path: 'capacity', message: 'Choose an existing receiver for the waiting queue.' };
      const amount = args[predicate.amount];
      const minimum = predicate.increaseOnly ? instance.queue + 1 : 0;
      if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < minimum || amount > 10000) {
        return { path: predicate.amount, message: `Enter a whole number from ${minimum} to 10000 for waiting capacity.` };
      }
      break;
    }
    case 'blocking-branch': {
      const link = findConnection(model, args, predicate.link);
      if (link?.mode !== 'call' || instanceOwner(link.from) === instanceOwner(link.to)) {
        return { path: predicate.link, message: 'Choose a blocking call to a separate consumer.' };
      }
      break;
    }
    case 'observation-exists': {
      const workload = model.workloads.find(item => item.id === args[predicate.workload]);
      if (!workload) return { path: predicate.workload, message: 'Choose the workload that records the original obligation.' };
      const output = args[predicate.output];
      if (output === workload.completion || !outputExists(model, output)) {
        return { path: predicate.output, message: 'Choose a valid branch output different from the original completion output.' };
      }
      const deadline = args[predicate.deadline];
      if (typeof deadline !== 'number' || !Number.isFinite(deadline) || deadline <= 0) {
        return { path: predicate.deadline, message: 'Enter a positive, finite branch deadline in milliseconds.' };
      }
      break;
    }
  }
}

export function snapshot<T>(value: T): T {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) snapshot(child);
  return Object.freeze(value);
}

export function copyModel(model: ArchitectureModel): ArchitectureModel {
  return JSON.parse(JSON.stringify(model));
}

function uniqueConnectionId(model: ArchitectureModel, original: string, replica: string): string {
  const used = new Set(model.connections.map(link => link.id));
  const stem = `${original}-${replica}`;
  let id = stem.slice(0, 40);
  for (let i = 2; used.has(id); i += 1) {
    const suffix = `-${i}`;
    id = `${stem.slice(0, 40 - suffix.length)}${suffix}`;
  }
  return id;
}

function addConnection(model: ArchitectureModel, edits: TacticEdit[], copied: Connection, replica: ReplicaPlacement, endpoint: 'from' | 'to'): Connection {
  const id = uniqueConnectionId(model, copied.id, replica.id);
  const link = { ...copied, id, [endpoint]: renameOwner(copied[endpoint], replica.id) };
  model.connections.push(link);
  edits.push({ kind: 'add', collection: 'connections', id, after: link, copiedFrom: { sourceId: copied.id, replicaId: replica.id } });
  return link;
}

function carryDispatchWeights(model: ArchitectureModel, edits: TacticEdit[], original: Connection, copies: Connection[]): void {
  const from = model.instances.find(instance => instance.id === instanceOwner(original.from));
  const type = model.types.find(item => item.id === from?.type);
  const routing = type?.routes?.find(route => route.output === original.from.split('.')[1]);
  const weights = routing?.weights;
  if (!type || !routing || !weights || !Object.hasOwn(weights, original.to)) return;
  routing.weights = { ...weights, ...Object.fromEntries(copies.map(link => [link.to, weights[original.to]])) };
  edits.push({ kind: 'replace', collection: 'types', id: type.id, field: 'routing weights', before: weights, after: routing.weights });
}

/** The document's monitoring connectors that watch `instanceId`, each with the instance's watched attachments. */
function watchedAttachments(model: ArchitectureModel, instanceId: string) {
  const connectorTypes = new Map((model.connectorTypes ?? []).map(type => [type.id, type]));
  return (model.connectorInstances ?? []).flatMap(connector => {
    const type = connectorTypes.get(connector.type);
    const roles = new Map(type?.roles.map(role => [role.id, role]));
    const watched = connector.attachments.filter(binding => {
      const role = roles.get(binding.role);
      return instanceOwner(binding.endpoint) === instanceId && role !== undefined && isWatchedAttachment(type!.kind, role);
    });
    return watched.length ? [{ connector, watched }] : [];
  });
}

/**
 * Give each replica the attachments the source has as a watched component of a monitoring connector, so the same
 * watchdogs watch every copy. Only the document's own connector instances are edited; a design with saved tactics
 * gives the generated copies of a watched member their attachments when it expands its connectors.
 */
function copyMonitoringAttachments(model: ArchitectureModel, edits: TacticEdit[], source: ComponentInstance, replicas: readonly ReplicaPlacement[]): void {
  for (const { connector, watched } of watchedAttachments(model, source.id)) {
    const before = connector.attachments;
    connector.attachments = [...before,
      ...replicas.flatMap(replica => watched.map(binding => ({ ...binding, endpoint: renameOwner(binding.endpoint, replica.id) })))];
    edits.push({ kind: 'replace', collection: 'connectorInstances', id: connector.id, field: 'attachments', before, after: connector.attachments });
  }
}

function applyOperation(model: ArchitectureModel, args: Arguments, operation: Operation, edits: TacticEdit[]): void {
  switch (operation.kind) {
    case 'copy-instances': {
      const source = findInstance(model, args, operation.source)!;
      const streams = new Set(model.instances.map(instance => instance.streamId ?? instance.id));
      for (const replica of args[operation.placements]!) {
        const preferredStream = replica.streamId ?? replica.id;
        let streamId = preferredStream;
        for (let suffix = 2; streams.has(streamId); suffix += 1) streamId = `replica/${preferredStream}/${suffix}`;
        streams.add(streamId);
        const instance = { ...source, id: replica.id, host: replica.host, streamId, ...(replica.standby === true && { standby: true as const }) };
        model.instances.push(instance);
        edits.push({ kind: 'add', collection: 'instances', id: instance.id, after: instance, copiedFrom: { sourceId: source.id, replicaId: replica.id } });
      }
      break;
    }
    case 'copy-outgoing-bindings': {
      const source = findInstance(model, args, operation.source)!;
      const outgoing = model.connections.filter(link => instanceOwner(link.from) === source.id);
      for (const replica of args[operation.placements]!) {
        for (const link of outgoing) addConnection(model, edits, link, replica, 'from');
      }
      break;
    }
    case 'copy-monitoring-attachments':
      copyMonitoringAttachments(model, edits, findInstance(model, args, operation.source)!, args[operation.placements]!);
      break;
    case 'set-dispatch-mode': {
      const ingress = findConnection(model, args, operation.ingress)!;
      if (ingress.mode !== 'dispatch') {
        edits.push({ kind: 'replace', collection: 'connections', id: ingress.id, field: 'mode', before: ingress.mode, after: 'dispatch' });
        ingress.mode = 'dispatch';
      }
      break;
    }
    case 'copy-dispatch-bindings': {
      const ingress = findConnection(model, args, operation.ingress)!;
      const copies = args[operation.placements]!.map(replica => addConnection(model, edits, ingress, replica, 'to'));
      carryDispatchWeights(model, edits, ingress, copies);
      break;
    }
    case 'set-waiting-capacity': {
      const instance = findInstance(model, args, operation.instance)!;
      const value = args[operation.value]!;
      if (instance.queue === value) break;
      edits.push({ kind: 'replace', collection: 'instances', id: instance.id, field: 'queue', before: instance.queue, after: value });
      instance.queue = value;
      break;
    }
    case 'replace-connection-mode': {
      const link = findConnection(model, args, operation.link)!;
      const delay = args[operation.delay]!;
      edits.push({ kind: 'replace', collection: 'connections', id: link.id, field: 'mode', before: link.mode, after: operation.mode });
      if (link.delayMs !== delay) edits.push({ kind: 'replace', collection: 'connections', id: link.id, field: 'delayMs', before: link.delayMs, after: delay });
      link.mode = operation.mode;
      link.delayMs = delay;
      break;
    }
  }
}

function materializeConsequences(model: ArchitectureModel, args: Arguments, definition: TacticDefinition): TacticConsequence[] {
  return definition.consequences.flatMap(({ scope, ...consequence }): TacticConsequence[] => {
    switch (scope) {
      case 'workloads': return model.workloads.map(workload => ({ ...consequence, workloadId: workload.id }));
      case 'named-instance': return [{ ...consequence, instanceId: args.instanceId }];
      case 'selected-workload': return [{ ...consequence, workloadId: args.workloadId }];
      case 'replica-ingress': {
        const ingress = findConnection(model, args, 'ingressConnectionId')!;
        return [{ ...consequence, destinations: args.replicas!.map(replica => renameOwner(ingress.to, replica.id)) }];
      }
      case 'observed-branch': return [{
        ...consequence,
        observation: { kind: 'workload', workloadId: args.workloadId!, output: args.branchCompletion!, withinMs: args.branchDeadlineMs! },
      }];
      default: return [consequence];
    }
  });
}

/** Interpret an inspectable tactic definition on a clone and validate the resulting design. */
export function planTactic(model: ArchitectureModel, request: TacticRequest, namedBindings: ReadonlyMap<string, string> = new Map()): TacticPlan {
  if (!request || typeof request.id !== 'string' || !Object.hasOwn(tacticDefinitions, request.id)) {
    throw new TacticApplicationError([{ path: 'id', message: 'Choose a known tactic.' }]);
  }
  const initialIssues = [...validateFlatModel(model), ...validateRouting(model)];
  if (initialIssues.length) throw new TacticApplicationError(initialIssues);
  const definition = tacticDefinitions[request.id];
  const issues = definition.applicability.flatMap(predicate => checkPredicate(model, request, predicate, namedBindings) ?? []);
  if (issues.length) throw new TacticApplicationError(issues);

  const after = copyModel(model);
  const edits: TacticEdit[] = [];
  for (const operation of definition.operations) applyOperation(after, request, operation, edits);
  const postconditions = [...validateFlatModel(after), ...validateRouting(after)];
  if (postconditions.length) throw new TacticApplicationError(postconditions);
  return snapshot({ id: request.id, before: copyModel(model), after, edits, consequences: materializeConsequences(model, request, definition) });
}

export interface ConsequenceEvidence {
  definition: TacticConsequence;
  before: number | null;
  after: number | null;
  eligibleBefore?: number;
  eligibleAfter?: number;
  status: 'observed' | 'met' | 'unmet' | 'unavailable';
}

function branchEvidence(result: AnalysisResult, observation: Observation): { value: number | null; eligible?: number } {
  if (result.traceTruncated) return { value: null };
  const arrivals = new Map<string, number>();
  const emissions = new Map<string, number>();
  for (const entry of result.trace) {
    if (entry.request === null) continue;
    if (entry.event === 'Arrival' && (entry.definition === observation.workloadId || entry.detail === `Workload ${observation.workloadId}`)) {
      const start = result.experiment.observationStartMs ?? 0;
      const end = result.experiment.observationEndMs ?? result.experiment.horizonMs;
      if (entry.timeMs >= start && entry.timeMs < end && entry.timeMs + observation.withinMs <= result.experiment.horizonMs) {
        arrivals.set(entry.request, entry.timeMs);
      }
    } else if (entry.event === 'Output' && entry.subject === observation.output) {
      const start = arrivals.get(entry.request);
      if (start !== undefined && entry.timeMs - start <= observation.withinMs) {
        emissions.set(entry.request, (emissions.get(entry.request) ?? 0) + 1);
      }
    }
  }
  const eligible = arrivals.size;
  const value = [...emissions.values()].filter(count => count === 1).length;
  return { value: eligible ? value : null, eligible };
}

function recordedWaiting(result: AnalysisResult, instanceId: string | undefined): number | null {
  if (result.traceTruncated) return null;
  const admitted = new Map<string, number[]>();
  const waitTimes: number[] = [];
  for (const entry of result.trace) {
    if (instanceOwner(entry.subject) !== instanceId) continue;
    const key = entry.invocation ?? `${entry.request}:${entry.subject}`;
    if (entry.event === 'Admitted') {
      const times = admitted.get(key) ?? [];
      times.push(entry.timeMs);
      admitted.set(key, times);
    } else if (entry.event === 'Service starts' || entry.event === 'Aborted') {
      const start = admitted.get(key)?.shift();
      if (start !== undefined && entry.event === 'Service starts') waitTimes.push(entry.timeMs - start);
    }
  }
  return waitTimes.length ? waitTimes.reduce((total, value) => total + value, 0) / waitTimes.length : null;
}

function matchingDispatch(entry: TraceEntry, observation: TacticConsequence): boolean {
  return entry.event === 'Dispatched' && (observation.destinations?.includes(entry.subject) ?? false);
}

function measuredConsequence(result: AnalysisResult, definition: TacticConsequence): { value: number | null; eligible?: number } {
  const workload = result.simulated.workloads.find(item => item.id === definition.workloadId);
  switch (definition.metric) {
    case 'dispatch-attempts': return { value: result.traceTruncated ? null : result.trace.filter(entry => matchingDispatch(entry, definition)).length };
    case 'mean-queue-wait-ms': return { value: recordedWaiting(result, definition.instanceId) };
    case 'rejections': return { value: result.simulated.instances.find(item => item.id === definition.instanceId)?.rejected ?? null };
    case 'mean-energy-j': return { value: result.simulated.energyJ.mean };
    case 'p95-latency-ms': return { value: workload?.latency.p95Ms ?? null };
    case 'deadline-fraction': return { value: (workload?.successfulDeadlineProbability ?? workload?.deadlineProbability)?.mean ?? null };
    case 'branch-completions': return definition.observation ? branchEvidence(result, definition.observation) : { value: null };
  }
}

function assessment(comparison: Comparison, before: number | null, after: number | null, eligible: number | undefined): ConsequenceEvidence['status'] {
  if (before === null || after === null) return 'unavailable';
  switch (comparison) {
    case 'report': return 'observed';
    case 'at-least-before': return after >= before ? 'met' : 'unmet';
    case 'at-most-before': return after <= before ? 'met' : 'unmet';
    case 'every-eligible': return after === eligible ? 'met' : 'unmet';
  }
}

/** Hypotheses apply to matched experiments. A truncated display trace cannot prove a trace obligation. */
export function evaluateTacticConsequences(plan: TacticPlan, before: AnalysisResult, after: AnalysisResult): ConsequenceEvidence[] {
  const matched = before.experiment.horizonMs === after.experiment.horizonMs && before.experiment.seed === after.experiment.seed
    && before.experiment.replications === after.experiment.replications
    && before.experiment.observationStartMs === after.experiment.observationStartMs
    && before.experiment.observationEndMs === after.experiment.observationEndMs;
  return plan.consequences.map(definition => {
    const start = measuredConsequence(before, definition);
    const finish = measuredConsequence(after, definition);
    return {
      definition,
      before: start.value,
      after: finish.value,
      eligibleBefore: start.eligible,
      eligibleAfter: finish.eligible,
      status: matched ? assessment(definition.comparison, start.value, finish.value, finish.eligible) : 'unavailable',
    };
  });
}
