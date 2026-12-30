import { when } from './glass-scenes.mjs';
import { plus } from './glass-vectors.mjs';
import { goingIn } from './glass-way-in.mjs';

// The way of the two up to the clear floor, with plates on their backs. What they do is told in glass-rise-steps.mjs, and glass-way-in.mjs makes bodies of it. The cut to the great picture is the
// first moment in which one sees them with the plates.

export { arrives, middle } from './glass-rise-steps.mjs';
export const leaves = when.writes;
/** The poses of the two at a TIME of the film, hers and then his. */
export const swimmingUp = time => goingIn(time);

/**
 * Six panes stand behind each other in the frame on the pack, 2 cm apart, flat against the back: this far behind the chest is their middle, and so far up from the hips, for somebody 1.75 m tall. So their
 * upper edge is at the shoulder blades, and the helmet stands free above them. The frame of the suit is built for these numbers.
 */
const behind = .390, high = .185;
/** Where archive-load.mjs has the middle of a stack in the frame that it is given: to the right, up, and back. Its plates stand side by side along the first of them. */
const inFrame = [.30, .16, .02];
/** Where the plates of somebody in this POSE are, as `loadsAt` of glass-half-hour.mjs tells it: a frame in which archive-load.mjs puts the stack on the back. */
export function stackOf({ bones, size }) {
  const [right, up, ahead, chest] = [4, 5, 6, 7].map(i => bones.slice(3*i, 3*i+3)), ways = [right, up, ahead].map(v => v.map(x => x/Math.hypot(...v))), back = ways[2].map(v => -v), axes = [back, ways[1], ways[0]], middle = plus(plus(chest, ways[1], high*size), back, behind*size);
  return { at:plus(plus(plus(middle, axes[0], -inFrame[0]), axes[1], -inFrame[1]), axes[2], inFrame[2]), axes, there:1 };
}
