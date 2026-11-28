export interface CapacityDemand {
  id: string;
  parallelism: number;
  visits: number;
  demandMs: number;
}

/** Necessary throughput bound for the supplied visits and occupancy, before queueing or failures. */
export function capacityBounds(demands: readonly CapacityDemand[]) {
  const ids = new Set<string>();
  const resources = demands.map(({ id, parallelism, visits, demandMs }) => {
    if (!id || ids.has(id) || !Number.isSafeInteger(parallelism) || parallelism < 1
      || !Number.isFinite(visits) || visits < 0 || !Number.isFinite(demandMs) || demandMs < 0) {
      throw new Error('Use distinct resource identifiers, positive parallelism, and finite nonnegative visits and demand.');
    }
    ids.add(id);
    const occupancyMs = demandMs * visits;
    const upperPerSecond = occupancyMs > 0 ? parallelism * 1000 / occupancyMs : null;
    if (!Number.isFinite(occupancyMs) || (upperPerSecond !== null && !Number.isFinite(upperPerSecond))) {
      throw new Error(`The assumed demand for ${id} exceeds the supported numerical range.`);
    }
    return { id, occupancyMs, upperPerSecond };
  });
  const upper = Math.min(Infinity, ...resources.map(resource => resource.upperPerSecond ?? Infinity));
  const limiting = resources.filter(resource => resource.upperPerSecond === upper).map(resource => resource.id);
  return { resources, upperPerSecond: Number.isFinite(upper) ? upper : null, limiting };
}
