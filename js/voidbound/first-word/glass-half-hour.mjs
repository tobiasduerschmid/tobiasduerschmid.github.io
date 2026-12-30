// What the two do in the hall while half an hour goes by: they bring twelve plates from her shelf up to the clear floor. With the bar of the music that lets the whole hall shine they push off from the shelf, and from then on they are on one long way, see
// glass-way-up.mjs. How she takes the first plate is told in glass-shelf.mjs. Seconds after the first of these shots begins.
import { soft } from '../cold-plates-cameras.mjs';
import { begins, comesBack, flashAt, when } from './glass-scenes.mjs';
import { arrives, leaves, stackOf, swimmingUp } from './glass-way-up.mjs';

export { comesBack, flashAt };

const mixed = (a, b, share) => a.map((v, i) => v+(b[i]-v)*share);
/** From `leavesShelf` on glass-shelf.mjs hands them over. From `above` on they are at the case on the clear floor, when we have gone through the glass in the black. And from `packs` on, long before we see it, they lay plates into the case. */
export const leavesShelf = leaves, above = arrives, packs = when.there-4.57;
/** Where their lamps stand and point beside the case, hers first, see glass-visit.mjs. In the black before that they come there, so that nobody sees that these are other places. */
const besideTheCase = [{ at:[.26, .04, .10], aim:[-.91, -.39, -.14] }, { at:[-.22, .78, -.62], aim:[-.86, -.23, .46] }];
/** The two after the shelf, hers and his, each with its lamp. */
export function inTheHall(time) {
  const share = soft(time-begins, above-.75, above);
  return swimmingUp(time).map((pose, n) => ({ ...pose, lamp:{ ...pose.lamp, at:mixed(pose.lamp.at, besideTheCase[n].at, share), aim:mixed(pose.lamp.aim, besideTheCase[n].aim, share) } }));
}
/** What two people in these POSES carry, hers and his: where it hangs, the ways to the right, up and ahead of the body, and HOW MUCH of it is there, 0 or 1. */
export const loadsAt = (after, poses) => poses.map(pose => ({ ...stackOf(pose), there:after >= when.crosses && after < above ? 1 : 0 }));
