// Integrate two smooth changes of speed. Solve the middle speed from
// the distance so the camera meets a cue without a jump or a frozen frame.
export function travel(seconds, span, distance, entry, exit, rise, fall) {
  const pace = (distance - .5*(entry*rise + exit*fall))/(span - .5*(rise+fall));
  const ramp = (t, width) => {
    const u = Math.max(0, Math.min(1, t/width));
    return width*u*u*u*(1-.5*u) + Math.max(0, t-width);
  };
  return entry*seconds + (pace-entry)*ramp(seconds,rise)
    + (exit-pace)*ramp(seconds-span+fall,fall);
}

// Restore the original camera clock before the final approach to the sensor.
// Both shots share this curve and the speed that gives particles their trails.
export function diveTime(elapsed, approach) {
  const arrival = 18, gained = 9.5-approach;
  return elapsed >= arrival-gained ? elapsed+gained
    : travel(elapsed,arrival-gained,arrival,1,1,1.9,3.8);
}
