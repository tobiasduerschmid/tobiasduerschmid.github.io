/** How someone who works in place moves: one act after the other, each with a beginning, an end and a pause. */

/** The way a hand, a head or a foot covers a distance: it gathers speed and gives it up again without a jolt. */
export const eased = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10));

/**
 * The value at a time, for a list of acts: [when it starts, how long it takes, the value it leads to]. Between acts
 * the value rests. The first act starts from `first`.
 */
export function acts(time, list, first = 0) {
  let value = first;
  for (const [start, takes, to] of list) {
    if (time <= start) break;
    value += (to - value) * eased(Math.min(1, (time - start) / takes));
  }
  return value;
}

/** The same for lists that name the value they start `first` from; that may be a point with several coordinates. */
export const track = (time, {first, acts: list}) => (Array.isArray(first)
  ? first.map((value, i) => acts(time, list.map(([start, takes, to]) => [start, takes, to[i]]), value))
  : acts(time, list, first));

/** One breath in and out about every four seconds, some deeper than others. Zero at time zero. */
export function breath(time) {
  const depth = .8 + .2 * Math.sin(time * .37);
  const phase = time * 1.62 + .35 * Math.sin(time * .23);
  return depth * (1 - Math.cos(phase)) / 2;
}

/** What a heavy body makes of a movement: it is late to start and slow to stop. `width` is in seconds. */
export function heavily(time, width, follow) {
  const shares = [.1, .24, .32, .24, .1];
  const parts = shares.map((share, i) => follow(time + (i - 2) * width / 2).map(value => value * share));
  return parts[0].map((_, axis) => parts.reduce((sum, part) => sum + part[axis], 0));
}
