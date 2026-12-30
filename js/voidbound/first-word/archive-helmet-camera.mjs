// The well, the writing and the return to the light. These views
// start at the same place behind Sophia's glass. Her gaze has a small
// amount of freedom inside it, even when the shell turns with her.
import { soft } from '../cold-plates-cameras.mjs';
import { stagedBone } from './archive-suit-frames.mjs';
import { moments } from './glass-light-steps.mjs';
import { record } from './glass-measures.mjs';
import { underSign } from './glass-plate-light.mjs';
import { bones } from './glass-suit-kinds.mjs';
import { herBay, inBay, onDescent, inHand, onReturn } from './glass-scenes.mjs';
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

const inside = (centre, [, up, forward]) => plus(plus(centre, forward, .065), up, .011);
const engraving = ([, up, , centre]) => plus(centre, up, record.heading);

// First read the cut in the glass, then follow the light onto the
// palm. The eyes lead the dip of the helmet, and lead again as she
// looks back up at the writing. Aim from the eye inside the visor.
export function readGlass(head, size, frame, hand, after) {
  const { beside, shifts, inHerPalm, moves } = moments;
  // The slight tilt belongs to the helmet. She settles before he
  // asks her to hold still and straightens as the glove comes up.
  const lean = .18*soft(after, beside-1.49, beside-.26)*(1-soft(after, shifts-.33, inHerPalm-.25));
  const follows = soft(after, shifts-.36, inHerPalm-.46);
  const turns = follows*(1-soft(after, moves-.13, moves+.51));
  const glance = soft(after, inHand.receives+.18, shifts-.08)*(1-follows);
  if (!lean && !turns && !glance) return;
  const [, up, f] = head.frame;
  const eye = inside(plus(head.origin, up, .128*size), head.frame);
  const mark = engraving(frame), palm = underSign(hand);
  const first = soft(after, inHerPalm-.55, inHerPalm+.03)*(1-soft(after, inHerPalm+.18, inHerPalm+.66));
  const again = soft(after, inHerPalm+.59, inHerPalm+1.01);
  const gaze = unit(plus(mixed(mark, palm, .39+.19*(first+again)), eye, -1));
  const aim = unit(plus(mixed(f, gaze, turns), unit(plus(mark, eye, -1)), .33*glance));
  const across = unit(cross(up, aim));
  head.frame = levelWithHelmet(aim, plus(across, cross(aim, across), lean));
}

export function helmetCamera(after, { people, held }) {
  const { pose } = people[0], { head, trunk } = pose;
  const from = inside(trunk.slice(6), head.frame);
  if (after < onDescent.reports) {
    const elapsed = after-onDescent.depth;
    const { dip, pan, wall } = intoTheWell(elapsed);
    const look = steer(head.frame, (1-neckShare)*dip, (1-neckShare)*pan).flat();
    return { from, look, focal:531, focus:7, aperture:.029,
      visor:{ elapsed, turn:.029*pan, lift:wall, returnTrip:0 } };
  }

  if (after < inHand.shows) {
    // Keep the dip and clearing breath on the arrival of the light,
    // independent of how long we stay with Malik before she turns.
    const elapsed = after-moments.inHerPalm;
    const mark = engraving(held.frame);
    const palm = underSign(stagedBone(pose, bones.leftHand));
    const dip = soft(elapsed, -.59, .05)*(1-soft(elapsed, .19, .69));
    const share = .43+.11*dip+.07*soft(elapsed, .63, 1.18);
    const toward = point => unit(plus(point, from, -1));
    // Start between his helmet and the writing. Keep the
    // engraving in sight while picking up the approaching palm.
    const speaker = toward(people[1].pose.trunk.slice(6));
    const page = toward(mixed(held.frame[3], mark, .80));
    const listen = unit(mixed(speaker, page, .60));
    const compare = unit(mixed(toward(mark), toward(palm), share));
    const follow = soft(after, moments.shifts-.58, moments.shifts+.65);
    const ahead = unit(mixed(listen, compare, follow));
    const look = levelWithHelmet(ahead, head.frame[0]).flat();
    return { from, look, focal:532, focus:.396, aperture:.013,
      visor:{ elapsed:elapsed+3.37, turn:0, lift:0, returnTrip:0 } };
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
