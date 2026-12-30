import { cameraAt } from './archive-path.mjs';
import { stagedAt } from './archive-staging.mjs';
import { said, shot } from './first-word-times.mjs';
import { farewellMoments } from './glass-farewell.mjs';
import { moments } from './glass-light-steps.mjs';
import { begins, when } from './glass-scenes.mjs';

// The moments on which the faces of Sophia and Malik hang, in seconds of the clip: what they look at and feel in archive-face-acting.mjs, what lights them in archive-face-light.mjs, and from which side one sees them in archive-face-sides.mjs.

/** The moments of the archive in seconds of the clip, by the names of glass-scenes.mjs. */
export const at = Object.fromEntries(Object.entries(when).map(([name, after]) => [name, begins+after]));
const people = ['hana', 'pilot'];
/** Whether the helmet of somebody points to the left in our picture at a second. */
export function pointsLeft(who, second) {
  const { from:eye } = cameraAt(second-begins), { head:{ origin, frame:[right] } } = stagedAt(second-begins).people[people.indexOf(who)].pose;
  // Whoever has us on their left side looks to the left for us.
  return right.reduce((sum, v, i) => sum+v*(eye[i]-origin[i]), 0) < 0;
}
/** The second between two others at which the helmet of somebody passes our lens. Until then we see one side of the face, and from then on the other. */
function passesLens(who, from, to) {
  const before = pointsLeft(who, from);
  for (let second = from; second < to; second += .02) if (pointsLeft(who, second) !== before) return second;
  return (from+to)/2;
}
/** When she turns from the wall to him, and her face goes past our lens. */
/** Her raised hand covers the whole visor at this second, if the staging has such a moment: `handCovers` in glass-scenes.mjs. */
export const behindHerHand = when.handCovers !== undefined;
export const sideTurns = behindHerHand ? at.handCovers : passesLens('hana', at.flies-.2, at.flies+1.5);
/** Beside the case, as glass-farewell.mjs has it: the last plate stands in its slot, her glove lies on the clear floor, and her hand closes as if it took something along. And when the Captain says her name. */
export const [placed, touches, closes] = [farewellMoments.placed, farewellMoments.touches, farewellMoments.closes].map(after => begins+after), named = said('Sophia. Come back');
/** Her father answers her. */
export const answered = said('Take your time');
/** When he goes over her in the dance, and she looks up. First she passes our lens and then he. */
export const overHer = passesLens('hana', at.moonlit-2.4, at.moonlit-.4), hisTurn = passesLens('pilot', at.moonlit-.7, at.moonlit+.9);
/** How long they are in the lock, when she lifts her open hand into his beam, and when he sees the dust in it. */
export const inLock = shot('17d-the-lock'), sees = said('dust is floating'), lifts = sees-.05;
/** The first gold comes, and the gold goes through the plate that she holds. */
export const stroke = at.light, page = at.half;
/** Just before it her helmet hides most of his, and meanwhile we go over to the other side of his face. */
export const struck = passesLens('pilot', page-1.8, page+.3);
/** What happens in the light of the star, by the names of glass-light-steps.mjs. Once she passes our lens there, when both turn to the shelves outside. */
export const inLight = Object.fromEntries(Object.entries(moments).map(([name, after]) => [name, begins+after]));
export const toTheWalls = passesLens('hana', inLight.sees-.1, inLight.turns+.5);
