/**
 * A count meeting its unit on the board: "1 tick", "2 ticks", "1 watt". Every place a number of ticks or watts is
 * written (Kite's lines filled from a script, the criterion's sentence and cells, the strip's bracket, the decision
 * record) says it through `counted`, so one tick is never "1 ticks".
 */
const PLURALS = Object.freeze({ tick: 'ticks', watt: 'watts' });
const SINGULARS = Object.freeze(Object.fromEntries(Object.entries(PLURALS).map(([one, many]) => [many, one])));

/** `count` and its unit, singular for exactly one. */
export const counted = (count, unit) => `${count} ${Number(count) === 1 ? unit : PLURALS[unit]}`;

/** The singular of a plural unit this module knows ("ticks" → "tick"), or undefined. */
export const singularOf = plural => SINGULARS[plural];
