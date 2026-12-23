/**
 * Seconds of drift for something that moves one way through a painting of finite size, such as clouds or the ground
 * below an orbit. It runs at full speed for as long as a shot lasts. For someone who lingers it eases to a halt,
 * so it never runs out of painting and never jumps back.
 */
export function drift(time, {steady = 45, settle = 25} = {}) {
  const late = Math.max(0, time - steady);
  return Math.min(time, steady) + settle * (1 - Math.exp(-late / settle));
}
