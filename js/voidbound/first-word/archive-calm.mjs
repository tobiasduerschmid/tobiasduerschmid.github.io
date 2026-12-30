// Where the two are, for whoever films them. Nobody holds quite still in the gas, and a camera that went along with every small movement would tremble, so most of these places are calm ways through the middle of many. Seconds AFTER the first of these shots begins.
import { stagedAt } from './archive-staging.mjs';
import { smoothly } from './glass-curves.mjs';
import { when } from './glass-scenes.mjs';
import { plus } from './glass-vectors.mjs';
import { middleAt } from './glass-way-in.mjs';

const { dark, herFace, flies, speaks, leaves, swims, half, faces, writes, home } = when;
/** The middle of somebody's head: hers is 0, his 1. */
export const headOf = (after, n = 0) => stagedAt(after).people[n].pose.trunk.slice(6);
/**
 * The middle of some heads as one calm way from one second to another, without the small movements of the bodies: at each of its marks it is the mean of the two seconds around it. POSESAT answers the poses. It never looks past the cuts at both ends.
 */
function calmWay(from, to, posesAt) {
  let way;
  return after => (way ??= smoothly(Array.from({ length:Math.ceil(to-from)+1 }, (_, i) => {
    const heads = Array.from({ length:9 }, (_, k) => posesAt(Math.min(to, Math.max(from, from+i-1+k/4)))).flat().map(({ head:{ frame, origin }, size }) => plus(origin, frame[1], .10*size));
    return [from+i, ...[0, 1, 2].map(axis => heads.reduce((sum, place) => sum+place[axis]/heads.length, 0))];
  })))(after);
}
/** The poses of both, hers first. */
export const bothAt = after => stagedAt(after).people.map(({ pose }) => pose);
const herAt = after => bothAt(after).slice(0, 1), justBefore = .02;
/** The middle between both their heads: in the dark, in flight, in the cleft, before the writing, and on the way up. And her head over the deep. */
export const inTheDark = calmWay(dark, herFace-justBefore, bothAt), inTheFlight = calmWay(flies-3, speaks-justBefore, bothAt), inTheCleft = calmWay(swims, half-justBefore, bothAt), beforeTheWriting = calmWay(half, faces-justBefore, bothAt);
export const inTheMoonlight = calmWay(writes, home-justBefore, bothAt), herHead = calmWay(leaves, swims-justBefore, herAt);
/** Between the two, a little over their hips. Around this place we fly with them. It is one calm curve and knows nothing of their small movements. */
export const theTwo = after => plus(middleAt(after), [0, .30, 0]);
