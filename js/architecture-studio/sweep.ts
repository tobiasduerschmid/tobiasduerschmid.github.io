import type { AnalysisOptions, AnalysisResult, ArchitectureModel, MeanEstimate } from './contracts.ts';
import { planTactic } from './design-rules.ts';

const MAX_CELLS = 80;

export interface SweepSpecification {
  workloadId: string;
  replicaCounts: number[];
  offeredRates: number[];
  schedule?: 'poisson' | 'periodic';
  scale?: { instanceId: string; ingressConnectionId: string; hosts: string[]; requireDistinctHosts?: boolean };
  policies?: string[];
  experiment?: AnalysisOptions;
  targets?: { minimumOnTimeFraction?: number; maximumP95Ms?: number; minimumCompletionRateFraction?: number };
}

export interface SweepRow {
  replicas: number;
  requestsPerSecond: number;
  policy: string | null;
  offeredPerSecond: number | null;
  throughputPerSecond: number | null;
  onTimeFraction: number | null;
  p95Ms: number | null;
  p95Evidence?: 'deterministic' | 'observed-only';
  energyJ: number | null;
  observedWindowEnergyJ: number | null;
  rejections: number | null;
  resources: { id: string; utilization: number | null }[];
  status: 'meets-targets' | 'misses-targets' | 'unresolved' | 'no-targets';
  sampling?: 'deterministic' | 'stochastic';
  unresolvedReasons?: string[];
  error?: string;
}

type Analyze = (model: ArchitectureModel, options?: AnalysisOptions) => AnalysisResult;

function countReplicas(model: ArchitectureModel, scale: SweepSpecification['scale']): number {
  if (!scale) return 1;
  const template = model.instances.find(instance => instance.id === scale.instanceId);
  const ingress = model.connections.find(connection => connection.id === scale.ingressConnectionId);
  const message = 'Choose a single-delivery ingress to the replica template or a dispatch pool of the same component type and input.';
  if (!template || !ingress) throw new Error(message);

  const [target, input] = ingress.to.split('.');
  const group = model.connections.filter(connection => connection.from === ingress.from);
  const compatibleTargets = new Set(model.instances.filter(instance => instance.type === template.type).map(instance => `${instance.id}.${input}`));
  if (target !== template.id || (ingress.mode !== 'dispatch' && group.length !== 1)
    || group.some(connection => !compatibleTargets.has(connection.to))) throw new Error(message);
  return group.length;
}

function validateSweep(model: ArchitectureModel, sweep: SweepSpecification) {
  if (!model.workloads.some(workload => workload.id === sweep.workloadId)) throw new Error('Choose a workload to vary.');
  const replicas = [...new Set(sweep.replicaCounts)];
  const rates = [...new Set(sweep.offeredRates)];
  const policies = sweep.policies?.length ? [...new Set(sweep.policies)] : [null];
  if (!replicas.length || replicas.some(count => !Number.isSafeInteger(count) || count < 1 || count > 64)) {
    throw new Error('Enter replica counts between 1 and 64.');
  }
  if (!rates.length || rates.some(rate => !Number.isFinite(rate) || rate <= 0)) {
    throw new Error('Enter positive finite offered rates in requests per second.');
  }
  if (replicas.length * rates.length * policies.length > MAX_CELLS) {
    throw new Error(`Use up to ${MAX_CELLS} experiment cells in one sweep.`);
  }
  if ((replicas.some(count => count > 1) || policies[0] !== null) && !sweep.scale) {
    throw new Error('Specify the replica template and its ingress connector to vary replicas or routing.');
  }
  const existingReplicas = countReplicas(model, sweep.scale);
  if (Math.min(...replicas) < existingReplicas) {
    throw new Error(`The selected ingress already has ${existingReplicas} replicas. Sweeps add replicas. To test a smaller pool, remove replicas in a separate design.`);
  }
  if (sweep.scale && Math.max(...replicas) - existingReplicas > sweep.scale.hosts.length) {
    throw new Error('Supply one host for each additional replica in the largest configuration.');
  }
  const { minimumOnTimeFraction, maximumP95Ms, minimumCompletionRateFraction } = sweep.targets ?? {};
  for (const target of [minimumOnTimeFraction, minimumCompletionRateFraction]) {
    if (target !== undefined && (!Number.isFinite(target) || target < 0 || target > 1)) {
      throw new Error('Fraction targets must be between zero and one.');
    }
  }
  if (maximumP95Ms !== undefined && (!Number.isFinite(maximumP95Ms) || maximumP95Ms < 0)) {
    throw new Error('The latency target must be finite and nonnegative.');
  }
  return { replicas, rates, policies, existingReplicas };
}

function uniqueId(base: string, existing: Iterable<string>): string {
  const used = new Set(existing);
  const prefix = base.slice(0, 32);
  let index = 1;
  while (used.has(`${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}

function scaleModel(model: ArchitectureModel, scale: SweepSpecification['scale'], additional: number): ArchitectureModel {
  if (!scale || additional === 0) return model;
  const ids = model.instances.map(instance => instance.id);
  const replicas = scale.hosts.slice(0, additional).map(host => {
    const id = uniqueId(scale.instanceId, ids);
    ids.push(id);
    return { id, host };
  });
  return planTactic(model, {
    id: 'replicate-and-distribute', instanceId: scale.instanceId, ingressConnectionId: scale.ingressConnectionId,
    replicas, requireDistinctHosts: scale.requireDistinctHosts,
  }).after;
}

function selectPolicy(model: ArchitectureModel, sourceId: string, policy: string): ArchitectureModel {
  const ingress = model.connections.find(connection => connection.id === sourceId);
  if (!ingress) throw new Error('The selected ingress connector is missing.');
  const [actorId, output] = ingress.from.split('.');
  const actor = model.instances.find(instance => instance.id === actorId)!;
  const original = model.types.find(type => type.id === actor.type)!;
  const previous = original.routes?.find(route => route.output === output);
  const typeId = uniqueId(`${original.id}-sweep`, model.types.map(type => type.id));
  const type = {
    ...original, id: typeId,
    routes: [...(original.routes ?? []).filter(route => route.output !== output), { ...previous, output, policy }],
  };
  return {
    ...model, types: [...model.types, type],
    instances: model.instances.map(instance => instance.id === actorId ? { ...instance, type: typeId } : instance),
    connections: model.connections.map(connection => connection.from === ingress.from ? { ...connection, mode: 'dispatch' } : connection),
  };
}

type TargetEvidence = {
  label: string;
  point: number | null;
  minimum: number;
  interval?: MeanEstimate;
  uncertainty?: string;
};

function compare(evidence: TargetEvidence, sampling: SweepRow['sampling']): 'met' | 'missed' | string {
  const { point, minimum, interval, label, uncertainty } = evidence;
  if (point === null) return `${label} has no eligible observations.`;
  if (sampling === 'deterministic') return point < minimum ? 'missed' : 'met';
  if (interval?.low == null || interval.high == null) {
    return uncertainty ?? `${label} has no supported interval across the replications.`;
  }
  if (interval.high < minimum) return 'missed';
  if (interval.low >= minimum) return 'met';
  return `${label} has a replication interval that crosses the target.`;
}

function classify(row: SweepRow, workload: AnalysisResult['simulated']['workloads'][number], targets: SweepSpecification['targets']): Pick<SweepRow, 'status' | 'unresolvedReasons'> {
  const comparisons: TargetEvidence[] = [];
  if (targets?.minimumOnTimeFraction !== undefined) {
    comparisons.push({ label: 'On-time completion fraction', point: row.onTimeFraction, minimum: targets.minimumOnTimeFraction,
      interval: workload.successfulDeadlineProbability ?? workload.deadlineProbability });
  }
  if (targets?.maximumP95Ms !== undefined) {
    comparisons.push({ label: '95th percentile', point: row.p95Ms === null ? null : -row.p95Ms, minimum: -targets.maximumP95Ms,
      uncertainty: 'The observed 95th percentile has no supported population bound.' });
  }
  if (targets?.minimumCompletionRateFraction !== undefined) {
    const ratio = workload.completionRateFraction;
    comparisons.push({ label: 'Completion rate fraction', point: ratio?.mean ?? null,
      minimum: targets.minimumCompletionRateFraction, interval: ratio });
  }
  if (!comparisons.length) return { status: 'no-targets' };
  const outcomes = comparisons.map(evidence => compare(evidence, row.sampling));
  if (outcomes.includes('missed')) return { status: 'misses-targets' };
  const unresolvedReasons = outcomes.filter(outcome => outcome !== 'met');
  return unresolvedReasons.length ? { status: 'unresolved', unresolvedReasons } : { status: 'meets-targets' };
}

function measure(model: ArchitectureModel, sweep: SweepSpecification, settings: Pick<SweepRow, 'replicas' | 'requestsPerSecond' | 'policy'>, analyze: Analyze): SweepRow {
  try {
    const experiment = { ...model.experiment, ...sweep.experiment };
    const workloads = model.workloads.map(workload => workload.id === sweep.workloadId ? {
      ...workload, schedule: sweep.schedule ?? 'poisson', intervalMs: 1000 / settings.requestsPerSecond,
      untilMs: experiment.observationEndMs ?? experiment.horizonMs,
    } as const : workload);
    const { simulated } = analyze({ ...model, workloads, experiment });
    const workload = simulated.workloads.find(source => source.id === sweep.workloadId)!;
    const row: SweepRow = {
      ...settings, offeredPerSecond: workload.offeredPerSecond?.mean ?? null,
      throughputPerSecond: workload.throughputPerSecond?.mean ?? null,
      onTimeFraction: (workload.successfulDeadlineProbability ?? workload.deadlineProbability).mean,
      sampling: simulated.sampling, p95Evidence: simulated.sampling === 'deterministic' ? 'deterministic' : 'observed-only',
      p95Ms: workload.latency.p95Ms ?? null, energyJ: simulated.energyJ.mean,
      observedWindowEnergyJ: simulated.observedWindowEnergyJ.mean,
      rejections: workload.rejected ?? null,
      resources: simulated.hosts.map(host => ({ id: host.id, utilization: host.utilization?.mean ?? null })),
      status: 'unresolved',
    };
    return { ...row, ...classify(row, workload, sweep.targets) };
  } catch (error) {
    return { ...settings, offeredPerSecond: null, throughputPerSecond: null, onTimeFraction: null,
      p95Ms: null, energyJ: null, observedWindowEnergyJ: null, rejections: null, resources: [], status: 'unresolved',
      error: error instanceof Error ? error.message : 'The experiment could not finish.' };
  }
}

/** Evaluate fixed designs with common workload/host streams; the envelope describes the measured grid. */
export function runSweep(model: ArchitectureModel, sweep: SweepSpecification, analyze: Analyze) {
  const { replicas, rates, policies, existingReplicas } = validateSweep(model, sweep);
  const rows: SweepRow[] = [];
  for (const count of replicas) {
    const scaled = scaleModel(model, sweep.scale, count - existingReplicas);
    for (const policy of policies) {
      const candidate = policy ? selectPolicy(scaled, sweep.scale!.ingressConnectionId, policy) : scaled;
      for (const requestsPerSecond of rates) {
        rows.push(measure(candidate, sweep, { replicas: count, requestsPerSecond, policy }, analyze));
      }
    }
  }
  const envelope = replicas.flatMap(count => policies.map(policy => {
    const matching = rows.filter(row => row.replicas === count && row.policy === policy && row.status === 'meets-targets');
    return { replicas: count, policy, largestObservedRate: matching.length ? Math.max(...matching.map(row => row.requestsPerSecond)) : null };
  }));
  return { workloadId: sweep.workloadId, experiment: { ...model.experiment, ...sweep.experiment }, rows, envelope };
}
