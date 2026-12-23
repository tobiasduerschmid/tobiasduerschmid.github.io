import type { ArchitectureModel, ExactService, Host } from './contracts.ts';
import { compileReachability } from './reachability.ts';
import type { ResolvedConnector } from './named-connectors.ts';
import type { PhysicalNetwork } from './network.ts';

const MAX_FAULT_DOMAINS = 6;
type Transition = { to: number; rate: number };
type HostState = { stationary: number; transitions: Transition[] };

function hostStates(hosts: Host[]): HostState[] {
  const rates = hosts.map(host => ({ failure: 1 / host.mttfMs!, repair: 1 / host.mttrMs! }));
  return Array.from({ length: 2 ** hosts.length }, (_, mask) => {
    let stationary = 1;
    const transitions = rates.map(({ failure, repair }, bit) => {
      const up = (mask & (1 << bit)) !== 0;
      stationary *= (up ? repair : failure) / (failure + repair);
      return { to: mask ^ (1 << bit), rate: up ? failure : repair };
    });
    return { stationary, transitions };
  });
}

/** Gaussian elimination with scaled rows and partial pivoting for the finite passage-time system. */
function solve(rows: number[][]): number[] | null {
  const size = rows.length;
  for (let column = 0; column < size; column += 1) {
    let best = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[best][column])) best = row;
    }
    [rows[column], rows[best]] = [rows[best], rows[column]];
    const pivot = rows[column][column];
    if (!Number.isFinite(pivot) || Math.abs(pivot) <= Number.EPSILON * size) return null;
    for (let entry = column; entry <= size; entry += 1) rows[column][entry] /= pivot;
    for (let row = column + 1; row < size; row += 1) {
      const factor = rows[row][column];
      for (let entry = column; entry <= size; entry += 1) rows[row][entry] -= factor * rows[column][entry];
    }
  }
  const solution = new Array<number>(size);
  for (let row = size - 1; row >= 0; row -= 1) {
    let value = rows[row][size];
    for (let column = row + 1; column < size; column += 1) value -= rows[row][column] * solution[column];
    if (!Number.isFinite(value) || value < 0) return null;
    solution[row] = value;
  }
  return solution;
}

function passageTimes(states: HostState[], from: number[]): Map<number, number> | null {
  const indices = new Map(from.map((state, index) => [state, index]));
  const rows = from.map((state, index) => {
    const row = new Array<number>(from.length + 1).fill(0);
    row[index] = 1;
    const transitions = states[state].transitions;
    const total = transitions.reduce((rate, next) => rate + next.rate, 0);
    row[from.length] = 1 / total;
    for (const next of transitions) {
      const other = indices.get(next.to);
      if (other !== undefined) row[other] -= next.rate / total;
    }
    return row;
  });
  const values = solve(rows);
  return values && new Map(from.map((state, index) => [state, values[index]]));
}

function steadyOutageDuration(states: HostState[], ready: number[], repair: Map<number, number>): number | null {
  let entryRate = 0;
  let weightedDuration = 0;
  for (const source of ready) {
    for (const transition of states[source].transitions) {
      const duration = repair.get(transition.to);
      if (duration === undefined) continue;
      const flux = states[source].stationary * transition.rate;
      entryRate += flux;
      weightedDuration += flux * duration;
    }
  }
  const mean = weightedDuration / entryRate;
  return Number.isFinite(mean) ? mean : null;
}

/**
 * Closed-form finite-state host laws for structural readiness, with independent exponential hosts. A workload whose
 * readiness depends on a component that can crash has no such law: its status is `covers-host-failures-only`.
 */
export function analyzeServiceLaws(model: ArchitectureModel, connectors: readonly ResolvedConnector[], network: PhysicalNetwork): ExactService[] {
  const faultable = model.hosts.filter(host => host.mttfMs !== null);
  const absent = { availability: null, mttfMs: null, mttrMs: null };
  if (faultable.length > MAX_FAULT_DOMAINS) {
    return model.workloads.map(({ id }) => ({ id, ...absent, status: 'exceeds-state-limit' }));
  }
  const bits = new Map(faultable.map(({ id }, bit) => [id, bit]));
  const reachable = compileReachability(model, connectors, network);
  const states = hostStates(faultable);
  const crashable = new Set(model.instances.flatMap(({ id, mttfMs }) => typeof mttfMs === 'number' ? [id] : []));
  const withoutCrashable = (instance: string) => !crashable.has(instance);
  // The input ports of every warm spare. A workload whose arrivals can reach one depends on a takeover, which no exact
  // law covers.
  const types = new Map(model.types.map(type => [type.id, type]));
  const spareInputs = model.instances.flatMap(instance => instance.standby
    ? (types.get(instance.type)?.inputs ?? []).map(port => `${instance.id}.${port.id}`) : []);
  const allUp = () => true;
  return model.workloads.map(({ id, target, completion, requestClass }): ExactService => {
    if (spareInputs.some(input => reachable(target, input, allUp, requestClass))) {
      return { id, ...absent, status: 'warm-spare' };
    }
    const ready: number[] = [];
    const down: number[] = [];
    // Readiness is monotone in the serving components, so it depends on some crash exactly when it changes with all of them down.
    let dependsOnCrashes = false;
    for (const mask of states.keys()) {
      const up = (host: string) => {
        const bit = bits.get(host);
        return bit === undefined || (mask & (1 << bit)) !== 0;
      };
      const isReady = reachable(target, completion, up, requestClass);
      if (crashable.size && isReady !== reachable(target, completion, up, requestClass, withoutCrashable)) dependsOnCrashes = true;
      (isReady ? ready : down).push(mask);
    }
    if (dependsOnCrashes) return { id, ...absent, status: 'covers-host-failures-only' };
    if (!down.length || !ready.length) {
      return { id, ...absent, availability: down.length ? 0 : 1, status: 'calculated' };
    }
    const availability = Math.min(1, ready.reduce((sum, mask) => sum + states[mask].stationary, 0));
    const firstLoss = passageTimes(states, ready);
    const restore = passageTimes(states, down);
    const mttfMs = firstLoss?.get(states.length - 1) ?? null;
    const mttrMs = restore && steadyOutageDuration(states, ready, restore);
    const status = mttfMs === null || mttrMs === null ? 'numerically-ill-conditioned' : 'calculated';
    return { id, availability, mttfMs, mttrMs, status };
  });
}
