/**
 * A host's scheduling policy: which waiting job a free lane takes next. The choice is made only when a lane is free;
 * a running job is never interrupted. First come, first served takes the oldest admitted job. The other policies rank
 * a reply resuming its caller first, then monitoring work (pings), then by the policy's own key, and break ties by
 * admission order.
 */
import type { SchedulingPolicy } from './contracts.ts';
import type { Ticks } from './simulation-time.ts';

/** What the policies read of a waiting job. */
export type Waiting = {
  /** Admission order on the run: lower was admitted earlier. */
  order: number;
  /** A reply resuming its caller. */
  continuation: boolean;
  /** Monitoring work, which belongs to no workload. */
  system: boolean;
  /** The workload's priority, 0 to 9; higher goes first. */
  priority: number;
  /** The request's absolute completion deadline; earlier goes first. */
  deadline: Ticks;
};

const first = (flag: boolean): number => (flag ? 0 : 1);

/** Negative when `a` goes first. Total order; ties by `order`. */
export function compareWaiting(policy: Exclude<SchedulingPolicy, 'arrival'>, a: Waiting, b: Waiting): number {
  return first(a.continuation) - first(b.continuation)
    || first(a.system) - first(b.system)
    || (policy === 'priority' ? b.priority - a.priority : a.deadline - b.deadline)
    || a.order - b.order;
}

/** Index in `queue` of the job the instance offers next; 0 under 'arrival'. */
export function offeredIndex(policy: SchedulingPolicy, queue: readonly Waiting[]): number {
  if (policy === 'arrival') return 0;
  let best = 0;
  for (let index = 1; index < queue.length; index += 1) {
    if (compareWaiting(policy, queue[index], queue[best]) < 0) best = index;
  }
  return best;
}
