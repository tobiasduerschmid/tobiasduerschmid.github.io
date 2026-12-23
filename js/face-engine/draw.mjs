// Chance that repeats: the same number always draws the same value, so a
// replay or a jump in time shows the same person.

export const fract = x => x-Math.floor(x);

/** A value from 0 to 1 for a number. */
export const hash = n => fract(Math.sin(n*12.9898)*43758.5453);
