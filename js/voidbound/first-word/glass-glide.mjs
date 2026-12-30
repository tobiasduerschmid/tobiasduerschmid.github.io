// The packs give them a little momentum at the start of a glide. Both
// nozzles open together. The outward components cancel. Their long strokes
// and kicks still do almost all of the work.
import { soft } from '../cold-plates-cameras.mjs';
import { riseAt, when } from './glass-scenes.mjs';

// Start, duration in seconds and angle back from the soles of the boots.
// Keep the pairs out of phase, as the swimmers themselves are.
export const puffs = [
  [
    [when.flies+.28, .36, 67],
    [when.leaves+.46, .46, 52],
    [when.swims+1.41, .34, 34],
    [when.crosses+.48, .48, 63],
    [riseAt(-.52), .41, 24],
    [riseAt(6.29), .37, 22],
    [when.writes+2.28, .49, 25],
    [when.goes+3.51, .30, 17],
  ],
  [
    [when.flies+1.66, .34, 47],
    [when.leaves+3.15, .39, 30],
    [when.swims+.39, .36, 35],
    [when.crosses+1.09, .47, 61],
    [riseAt(1.94), .39, 28],
    [riseAt(6.70), .34, 21],
    [when.writes+2.93, .43, 18],
    [when.goes+1.35, .33, 18],
  ],
];

export function glideAt(after, who) {
  const puff = puffs[who].find(([start, span]) => after >= start-.58 && after < start+span+1.72);
  if (!puff) return { open:0, age:0, span:0, angle:24, lead:0 };
  const [start, span, angle] = puff, age = after-start;
  const turn = soft(age, -.58, -.05)*(1-soft(age, span+.32, span+1.06));
  const open = soft(age, 0, .12)*(1-soft(age, span-.15, span));
  // Advance a little way along the existing course. It takes longer to
  // settle back into the stroke than to build speed. Position, velocity
  // and acceleration match the rest of the course at either end.
  const lead = .046*soft(age, 0, span+.31)*(1-soft(age, span+.28, span+1.72));
  return { age, span, angle:24+(angle-24)*turn, open, lead };
}
