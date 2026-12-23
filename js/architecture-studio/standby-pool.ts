// A replica pool with a warm spare (passive redundancy): which member takes over when a watchdog suspects one on
// duty, and what the takeovers measured. The simulator owns the side effects (stopping the replaced member, starting
// the spare); this module owns the choice and the counts.
import type { ComponentLifecycle } from './component-lifecycle.ts';
import type { SimulatedPool } from './contracts.ts';
import { milliseconds } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';
import { Samples } from './statistics.ts';

/** A pool member as the pool reads it. */
export interface InstanceRuntimeLike {
  readonly definition: { readonly id: string };
  readonly lifecycle: ComponentLifecycle;
  readonly host: { readonly up: boolean };
}

/** A pool's takeovers over all runs. Each counts when the suspicion that caused it fell inside the window. */
export class SpareMeasurements {
  takeovers = 0;
  missed = 0;
  /** From the replaced member's last moment of serving to the spare's first, per completed takeover. */
  readonly gap = new Samples({ quantiles: true });

  summary(): NonNullable<SimulatedPool['spares']> {
    return { takeovers: this.takeovers, gap: this.gap.durations(), missed: this.missed };
  }
}

/** One run of a pool with a warm spare. Members are in model order, the original first. */
export class StandbyPool {
  /** The takeovers under way, by the member that took over: since when the pool had no serving replacement. */
  private readonly pending = new Map<string, { since: Ticks; counted: boolean }>();
  /** Per member, the outage for which a missed takeover was already counted. */
  private readonly missedFor = new Map<string, string>();

  constructor(private readonly members: readonly InstanceRuntimeLike[], private readonly measured: SpareMeasurements,
    private readonly inWindow: (time: Ticks) => boolean) {}

  has(id: string): boolean {
    return this.members.some(member => member.definition.id === id);
  }

  /**
   * A watchdog suspects member `id`. If it is on duty, the first member standing by on an up host takes over and its
   * id is returned; with none, the pool counts one missed takeover for this outage and returns null.
   */
  suspected(id: string, now: Ticks): string | null {
    const member = this.members.find(candidate => candidate.definition.id === id);
    if (!member || member.lifecycle.duty === 'off') return null;
    const spare = this.members.find(candidate => candidate !== member && candidate.lifecycle.standingBy && candidate.host.up);
    const { lifecycle } = member;
    if (!spare) {
      const outage = lifecycle.servingEndedAt === null ? `serving:${lifecycle.epoch}` : `down:${lifecycle.servingEndedAt}`;
      if (this.missedFor.get(id) !== outage) {
        this.missedFor.set(id, outage);
        if (this.inWindow(now)) this.measured.missed += 1;
      }
      return null;
    }
    const counted = this.inWindow(now);
    if (counted) this.measured.takeovers += 1;
    this.pending.set(spare.definition.id, { since: lifecycle.servingEndedAt ?? now, counted });
    return spare.definition.id;
  }

  /** Member `id` began serving; if it took over, the takeover is complete and its gap is measured. */
  served(id: string, now: Ticks): void {
    const takeover = this.pending.get(id);
    if (!takeover) return;
    this.pending.delete(id);
    if (takeover.counted) this.measured.gap.add(milliseconds(now - takeover.since));
  }
}
