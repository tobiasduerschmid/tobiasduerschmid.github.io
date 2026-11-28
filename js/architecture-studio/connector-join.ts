/** Each original has its own set of received branch terminals in this receiver's uptime epoch. */
export class CorrelatedJoin<Key extends object> {
  private readonly received = new WeakMap<Key, { epoch: number; branches: Map<string, string> }>();

  constructor(private readonly required: number) {}

  receive(key: Key, epoch: number, branch: string, invocation: string) {
    let record = this.received.get(key);
    if (!record || record.epoch !== epoch) {
      record = { epoch, branches: new Map() };
      this.received.set(key, record);
    }
    if (record.branches.has(branch)) return { kind: 'duplicate' } as const;
    record.branches.set(branch, invocation);
    if (record.branches.size < this.required) return { kind: 'waiting' } as const;
    return { kind: 'complete', witnesses: Array.from(record.branches, ([port, id]) => `${port} (${id})`) } as const;
  }
}
