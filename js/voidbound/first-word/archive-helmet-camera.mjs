// The answer to the Captain and the return to the light. Both views
// start at the same place behind Sophia's glass. Her gaze has a small
// amount of freedom inside it, even when the shell turns with her.
import { soft } from '../cold-plates-cameras.mjs';
import { herBay, inBay, onDescent, onReturn } from './glass-scenes.mjs';
import { cross, mixed, plus, unit } from './glass-vectors.mjs';

function steer([right, up, forward], pitch, yaw) {
  const tipped = unit(plus(forward, up, Math.tan(pitch)));
  const ahead = unit(plus(tipped, right, Math.tan(yaw)));
  return levelWithHelmet(ahead, right);
}
function levelWithHelmet(ahead, right) {
  const level = unit(cross(ahead, right));
  return [cross(level, ahead), level, ahead];
}

const neckShare = .64;
function intoTheWell(t) {
  const fall = soft(t, -.15, 1.90), wall = soft(t, 2.44, 5.66);
  return { dip:-(.24+.76*fall)*(1-.95*wall), pan:.14*fall-.77*wall, wall };
}

// Her neck takes most of the turn, starting on the end of the question.
// Ease back into the solved reaction while the Captain answers her.
export function followGlove(after, frame) {
  const { depth, reports } = onDescent;
  if (after < depth-.54 || after >= reports+.72) return frame;
  const { dip, pan } = intoTheWell(after-depth);
  const weight = neckShare*soft(after, depth-.54, depth)*(1-soft(after, reports, reports+.72));
  return steer(frame, weight*dip, weight*pan);
}

export function helmetCamera(after, { head, trunk }) {
  const [, up, forward] = head.frame;
  const from = plus(plus(trunk.slice(6), forward, .065), up, .011);
  if (after < onDescent.reports) {
    const elapsed = after-onDescent.depth;
    const { dip, pan, wall } = intoTheWell(elapsed);
    const look = steer(head.frame, (1-neckShare)*dip, (1-neckShare)*pan).flat();
    return { from, look, focal:531, focus:7, aperture:.029,
      visor:{ elapsed, turn:.029*pan, lift:wall, returnTrip:0 } };
  }

  // Follow the edge of the arch, let the first breath clear, then
  // glance along the stars before she turns back for Malik.
  const elapsed = after-onReturn.inside;
  const lift = soft(elapsed, .68, 5.18), glance = soft(elapsed, 3.33, 6.24);
  const [, , eyes] = steer(head.frame, -.28+.43*lift, .156*glance);
  // Fix her gaze on a bright part of the sky. Let the opening move
  // by parallax as they glide, even as her shoulders start to turn.
  const sky = inBay(herBay, [1.74, .1, -4.46]);
  const ahead = unit(mixed(eyes, unit(plus(sky, from, -1)), soft(elapsed, 4.01, 6.83)));
  const look = levelWithHelmet(ahead, head.frame[0]).flat();
  return { from, look, focal:586, focus:13, aperture:.025,
    visor:{ elapsed, turn:.012*Math.sin(1.09*elapsed)+.009*glance, lift, returnTrip:1 } };
}
