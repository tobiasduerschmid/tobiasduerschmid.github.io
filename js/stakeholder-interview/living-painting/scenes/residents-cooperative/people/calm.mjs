/** How someone who works in place moves: one act after the other, each with a beginning, an end and a pause. */

const eased = t => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * The value at a time, for a list of acts: [when it starts, how long it takes, the value it leads to]. Between acts
 * the value rests. The first act starts from zero.
 */
export function acts(time, list) {
  let value = 0;
  for (const [start, takes, to] of list) {
    if (time <= start) break;
    value += (to - value) * eased(Math.min(1, (time - start) / takes));
  }
  return value;
}

/** One breath in and out about every four seconds, some deeper than others. Zero at time zero. */
export function breath(time) {
  const depth = .8 + .2 * Math.sin(time * .37);
  const phase = time * 1.62 + .35 * Math.sin(time * .23);
  return depth * (1 - Math.cos(phase)) / 2;
}
