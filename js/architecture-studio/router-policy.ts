export type RoutingPredicate = 'eligible' | 'admissible' | 'known-queue' | 'positive-weight';

export type RoutingScore =
  | { field: 'queueLength' | 'load' | 'weight' }
  | { field: 'outstanding'; ledger: string };

export type RoutingStep =
  | { op: 'filter'; field: RoutingPredicate }
  | { op: 'rotate'; cursor: string }
  | { op: 'minimize'; by: RoutingScore }
  | { op: 'first' }
  | { op: 'random'; weight?: 'weight' };

export type RoutingOfferAction =
  | { op: 'advance'; cursor: string }
  | { op: 'reserve'; ledger: string };

export type RoutingTerminalAction = { op: 'release'; ledger: string };

export interface RouterDefinition {
  version: 1;
  steps: readonly RoutingStep[];
  onChoose?: readonly RoutingOfferAction[];
  onSettle?: readonly RoutingTerminalAction[];
}

export interface RoutingTelemetry {
  kind: 'blind' | 'live' | 'sampled';
  periodMs?: number;
  delayMs?: number;
  maxAgeMs?: number;
  terminalDelayMs?: number;
}

export interface RoutingAttachment {
  output: string;
  policy: string | RouterDefinition;
  telemetry?: RoutingTelemetry;
  weights?: Record<string, number>;
}

export interface RoutingTarget {
  id: string;
  eligible: boolean;
  queueLength: number | null;
  weight: number;
  admissible?: boolean;
  load?: number | null;
  observation?: {
    kind: 'blind' | 'live' | 'sampled' | 'expired' | 'unavailable' | 'standing-by';
    measuredAtMs?: number;
    ageMs?: number;
  };
}

type EndpointSample = { count: number; endpoints: string[] };
type ScoreSample = { id: string; value: number | null };

export type RoutingStepEvidence =
  | { op: 'filter'; field: RoutingPredicate; result: EndpointSample }
  | { op: 'rotate'; cursor: string; previous: string | null; result: EndpointSample }
  | { op: 'minimize'; by: RoutingScore; evaluatedCount: number; scores: ScoreSample[]; result: EndpointSample }
  | { op: 'first'; order: EndpointSample }
  | { op: 'random'; order: EndpointSample; draw: number | null; weighted: boolean };

export interface RoutingDecisionEvidence {
  selected: string | null;
  candidateCount: number;
  candidates: RoutingTarget[];
  selectedCandidate: RoutingTarget | null;
  steps: RoutingStepEvidence[];
}

export interface RoutingRuntime {
  choose(targets: readonly RoutingTarget[], attemptId: string, random: () => number,
    explain?: (evidence: RoutingDecisionEvidence) => void): RoutingTarget | undefined;
  settle(attemptId: string): void;
  reset(): void;
}

function immutable<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(immutable);
    Object.freeze(value);
  }
  return value;
}

export const routingLibrary = immutable({
  'round-robin': {
    version: 1,
    steps: [{ op: 'rotate', cursor: 'last' }, { op: 'filter', field: 'eligible' }, { op: 'first' }],
    onChoose: [{ op: 'advance', cursor: 'last' }],
  },
  'uniform-random': {
    version: 1,
    steps: [{ op: 'filter', field: 'eligible' }, { op: 'random' }],
  },
  'weighted-random': {
    version: 1,
    steps: [{ op: 'filter', field: 'eligible' }, { op: 'filter', field: 'positive-weight' }, { op: 'random', weight: 'weight' }],
  },
  'least-outstanding': {
    version: 1,
    steps: [{ op: 'filter', field: 'eligible' }, { op: 'minimize', by: { field: 'outstanding', ledger: 'offers' } }, { op: 'first' }],
    onChoose: [{ op: 'reserve', ledger: 'offers' }],
    onSettle: [{ op: 'release', ledger: 'offers' }],
  },
  'least-reported-queue': {
    version: 1,
    steps: [{ op: 'filter', field: 'eligible' }, { op: 'minimize', by: { field: 'queueLength' } }, { op: 'first' }],
  },
  'capacity-aware': {
    version: 1,
    steps: [{ op: 'filter', field: 'admissible' }, { op: 'minimize', by: { field: 'load' } }, { op: 'first' }],
  },
} as const satisfies Record<string, RouterDefinition>);

export const legacyDispatchDefinition: RouterDefinition = routingLibrary['capacity-aware'];
export const legacyDispatchTelemetry: RoutingTelemetry = immutable({ kind: 'live' });

/** Resolve a library reference to the same editable program shape as an inline definition. */
export function resolveRoutingPolicy(policy: string | RouterDefinition = legacyDispatchDefinition): RouterDefinition {
  const definition = typeof policy === 'string' && Object.hasOwn(routingLibrary, policy)
    ? routingLibrary[policy as keyof typeof routingLibrary]
    : policy;
  if (typeof definition === 'string') throw new Error(`Unknown routing policy ${definition}.`);
  return JSON.parse(JSON.stringify(definition)) as RouterDefinition;
}

export function resolveRoutingTelemetry(telemetry: RoutingTelemetry = { kind: 'blind' }): RoutingTelemetry {
  return { ...telemetry };
}

interface OfferLedger {
  attempts: Map<string, string>;
  counts: Map<string, number>;
}

function reserve(ledger: OfferLedger, attemptId: string, workerId: string): void {
  if (ledger.attempts.has(attemptId)) return;
  ledger.attempts.set(attemptId, workerId);
  ledger.counts.set(workerId, (ledger.counts.get(workerId) ?? 0) + 1);
}

function release(ledger: OfferLedger, attemptId: string): void {
  const workerId = ledger.attempts.get(attemptId);
  if (workerId === undefined) return;
  ledger.attempts.delete(attemptId);
  const previous = ledger.counts.get(workerId)!;
  if (previous > 1) ledger.counts.set(workerId, previous - 1);
  else ledger.counts.delete(workerId);
}

const predicates: Record<RoutingPredicate, (target: RoutingTarget) => boolean> = {
  eligible: target => target.eligible,
  admissible: target => target.admissible === true,
  'known-queue': target => target.queueLength !== null,
  'positive-weight': target => target.weight > 0,
};

const EVIDENCE_LIMIT = 8;

function endpointSample(candidates: readonly RoutingTarget[]): EndpointSample {
  return { count: candidates.length, endpoints: candidates.slice(0, EVIDENCE_LIMIT).map(target => target.id) };
}

function rotate(candidates: readonly RoutingTarget[], pool: readonly RoutingTarget[], last: string | undefined) {
  const pivot = pool.findIndex(target => target.id === last);
  if (pivot < 0) return candidates;
  const available = new Set(candidates);
  return [...pool.slice(pivot + 1), ...pool.slice(0, pivot + 1)].filter(target => available.has(target));
}

function minimize(candidates: readonly RoutingTarget[], score: (target: RoutingTarget) => number) {
  let lowest = Infinity;
  const winners: RoutingTarget[] = [];
  for (const target of candidates) {
    const value = score(target);
    if (value < lowest) {
      lowest = value;
      winners.length = 0;
    }
    if (value === lowest) winners.push(target);
  }
  return winners;
}

function draw(candidates: readonly RoutingTarget[], weighted: boolean, value: number) {
  if (!weighted) return candidates[Math.floor(value * candidates.length)];
  const total = candidates.reduce((mass, target) => mass + target.weight, 0);
  const sample = value * total;
  let boundary = 0;
  for (const target of candidates) {
    boundary += target.weight;
    if (sample < boundary) return target;
  }
  return candidates[candidates.length - 1];
}

/** One controller occurrence. Callers supply one snapshot and a draw in [0,1). */
export function createRoutingRuntime(definition: RouterDefinition): RoutingRuntime {
  const cursors = new Map<string, string>();
  const ledgers = new Map<string, OfferLedger>();

  function score(metric: RoutingScore, target: RoutingTarget): number {
    if (metric.field === 'outstanding') return ledgers.get(metric.ledger)?.counts.get(target.id) ?? 0;
    return target[metric.field] ?? Infinity;
  }

  function select(
    pool: readonly RoutingTarget[], random: () => number, evidence?: RoutingStepEvidence[],
  ): RoutingTarget | undefined {
    let candidates = pool;
    for (const step of definition.steps) {
      if (!candidates.length) return undefined;
      switch (step.op) {
        case 'filter':
          candidates = candidates.filter(predicates[step.field]);
          evidence?.push({ ...step, result: endpointSample(candidates) });
          break;
        case 'rotate': {
          const previous = cursors.get(step.cursor);
          candidates = rotate(candidates, pool, previous);
          evidence?.push({ ...step, previous: previous ?? null, result: endpointSample(candidates) });
          break;
        }
        case 'minimize': {
          const scores: ScoreSample[] = [];
          const evaluatedCount = candidates.length;
          candidates = minimize(candidates, target => {
            const value = score(step.by, target);
            if (evidence && scores.length < EVIDENCE_LIMIT) scores.push({ id: target.id, value: Number.isFinite(value) ? value : null });
            return value;
          });
          evidence?.push({ ...step, evaluatedCount, scores, result: endpointSample(candidates) });
          break;
        }
        case 'first':
          evidence?.push({ ...step, order: endpointSample(candidates) });
          return candidates[0];
        case 'random': {
          const weighted = step.weight === 'weight';
          const drawable = weighted ? candidates.filter(predicates['positive-weight']) : candidates;
          const value = drawable.length ? random() : null;
          evidence?.push({ op: step.op, order: endpointSample(drawable), draw: value, weighted });
          return value === null ? undefined : draw(drawable, weighted, value);
        }
      }
    }
    return undefined;
  }

  return {
    choose(targets, attemptId, random, explain) {
      const steps: RoutingStepEvidence[] | undefined = explain ? [] : undefined;
      const chosen = select(targets, random, steps);
      if (steps && explain) {
        explain({
          selected: chosen?.id ?? null, candidateCount: targets.length, candidates: targets.slice(0, EVIDENCE_LIMIT),
          selectedCandidate: chosen ?? null, steps,
        });
      }
      if (!chosen) return undefined;
      for (const action of definition.onChoose ?? []) {
        if (action.op === 'advance') cursors.set(action.cursor, chosen.id);
        else {
          const ledger = ledgers.get(action.ledger) ?? { attempts: new Map(), counts: new Map() };
          reserve(ledger, attemptId, chosen.id);
          ledgers.set(action.ledger, ledger);
        }
      }
      return chosen;
    },
    settle(attemptId) {
      for (const action of definition.onSettle ?? []) {
        const ledger = ledgers.get(action.ledger);
        if (ledger) release(ledger, attemptId);
      }
    },
    reset() {
      cursors.clear();
      ledgers.clear();
    },
  };
}
