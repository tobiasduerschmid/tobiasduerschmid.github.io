// The longest gap between completions: the longest time between two successive completions inside the observation
// window, the worst over the runs, with the time it began. A scenario such as "no gap between updates exceeds 200 ms"
// reads it directly; latency cannot show it, because a request that is turned away has no latency.
import { milliseconds } from './simulation-time.ts';
import type { Ticks } from './simulation-time.ts';

export type CompletionGap = { ms: number; fromMs: number } | null;

export class CompletionGaps {
  private longest: { gap: Ticks; from: Ticks } | null = null;

  /** One run's completion times inside the window, in any order. */
  addRun(times: readonly Ticks[]): void {
    const sorted = [...times].sort((first, second) => first - second);
    for (let index = 1; index < sorted.length; index += 1) {
      const gap = sorted[index] - sorted[index - 1];
      if (!this.longest || gap > this.longest.gap) this.longest = { gap, from: sorted[index - 1] };
    }
  }

  summary(): CompletionGap {
    return this.longest && { ms: milliseconds(this.longest.gap), fromMs: milliseconds(this.longest.from) };
  }
}
