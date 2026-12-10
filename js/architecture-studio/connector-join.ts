/** Each received branch terminal with its first invocation and that invocation's event type, in arrival order. */
type JoinRecord = { epoch: number; branches: Map<string, { invocation: string; event: string }>; closed: boolean };

export type JoinReceipt =
  | { kind: 'waiting'; opened: boolean }
  | { kind: 'duplicate' }
  | { kind: 'late' }
  | { kind: 'complete'; witnesses: string[]; events: string[] };

/**
 * An aggregator with a completeness condition: each original has its own set of received branch terminals in this
 * receiver's uptime epoch. A set closes once, either complete or expired by the connector's timeout.
 */
export class CorrelatedJoin<Key extends object> {
  private readonly received = new WeakMap<Key, JoinRecord>();

  constructor(private readonly branches: readonly string[]) {}

  receive(key: Key, epoch: number, branch: string, invocation: string, event: string): JoinReceipt {
    let record = this.received.get(key);
    const opened = !record || record.epoch !== epoch;
    if (opened) {
      record = { epoch, branches: new Map(), closed: false };
      this.received.set(key, record);
    }
    if (record!.branches.has(branch)) return { kind: 'duplicate' };
    if (record!.closed) return { kind: 'late' };
    record!.branches.set(branch, { invocation, event });
    if (record!.branches.size < this.branches.length) return { kind: 'waiting', opened };
    record!.closed = true;
    const received = Array.from(record!.branches);
    return { kind: 'complete', witnesses: received.map(([port, { invocation: id }]) => `${port} (${id})`),
      events: received.map(([, entry]) => entry.event) };
  }

  /** Close an incomplete set. Returns its missing branches, or undefined when the set already closed or was lost. */
  expire(key: Key, epoch: number): string[] | undefined {
    const record = this.received.get(key);
    if (!record || record.epoch !== epoch || record.closed) return undefined;
    record.closed = true;
    return this.branches.filter(branch => !record.branches.has(branch));
  }
}
