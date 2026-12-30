import { when } from './glass-scenes.mjs';
import { carrier } from './glass-measures.mjs';
import { long, plus, scaled, unit } from './glass-vectors.mjs';
import { goingIn } from './glass-way-in.mjs';

// The way of the two up to the clear floor, with plates on their backs. What they do is told in glass-rise-steps.mjs, and glass-way-in.mjs makes bodies of it. The cut to the great picture is the
// point at which the long swim to the window begins.

export { arrives, middle } from './glass-rise-steps.mjs';
export const leaves = when.writes;
/** The poses of the two at a TIME of the film, hers and then his. */
export const swimmingUp = time => goingIn(time);

/**
 * Six panes stand behind each other in the frame on the pack, 2 cm apart, flat against the back: this far behind the chest is their middle, and so far up from the hips, for somebody 1.75 m tall. So their
 * upper edge is at the shoulder blades, and the helmet stands free above them. The frame of the suit is built for these numbers.
 */
export const mounting = { behind:.295, high:.185 };
/** The same origin on the chest for the close view of each transfer and for the
 * single mesh used farther away. The panes themselves never scale with the suit. */
export function stackOf({ bones, size }) {
  const [right, up, ahead, chest] = [4, 5, 6, 7].map(i => bones.slice(3*i, 3*i+3));
  const back = scaled(unit(ahead), -1);
  return { at:plus(plus(chest, unit(up), mounting.high*size), back, mounting.behind*long(ahead)+.095), axes:[back, unit(up), unit(right)] };
}

export const slotOffset = n => (n-(carrier.capacity-1)/2)*carrier.spacing;
export function inCarrier({ at, axes:[back, up, right] }, n) {
  return [right, up, scaled(back, -1), plus(at, back, slotOffset(n))];
}
