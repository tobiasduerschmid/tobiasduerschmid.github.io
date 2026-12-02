/**
 * Simulation time is counted in whole nanoseconds ("ticks"). Model durations and random draws enter the engine through
 * `ticks`, and results leave it through `milliseconds`, so sums of durations are exact and equal times compare equal.
 * Validation caps the horizon at 8e9 ms (model.mjs), where a nanosecond count is still an exact integer in a double.
 */
export type Ticks = number;

const ticksPerMillisecond = 1_000_000;

export function ticks(ms: number): Ticks {
  return Math.round(ms * ticksPerMillisecond);
}

export function milliseconds(time: Ticks): number {
  return time / ticksPerMillisecond;
}
