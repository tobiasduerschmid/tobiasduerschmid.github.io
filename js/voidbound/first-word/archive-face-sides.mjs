import { soft } from '../cold-plates-cameras.mjs';
import { at, behindHerHand, hisTurn, inLock, overHer, page, pointsLeft, sideTurns, struck, toTheWalls } from './archive-face-moments.mjs';

// A portrait shows somebody from 27 degrees beside the way they look, and mirrored from the other side. Which of the two one sees is decided here, and when somebody changes it.

/**
 * On which side of their face we see somebody, as rows of [from which second, whether the portrait is mirrored]. In the lock he stands to her right and looks at her. In flight she turns to him, who comes from the left in our picture. He goes over her, and
 * from then on he is on the right, and looks back at her. Between the shelves both look to the right. She stays so in the light of the star, with the plate and with him, until both turn to the walls outside. Every other picture begins with a cut, and there it is the side to which the helmet points, seen from our lens.
 */
const sides = {
  hana:[[-Infinity, false], [sideTurns, true], [overHer, false], [at.swims, false], [toTheWalls, true]],
  pilot:[[-Infinity, false], [inLock.from, true], [inLock.to, false], [hisTurn, true], [at.swims, false], [struck, true]],
};
const cuts = [at.leaves, at.swims, at.faces, at.writes, at.goes, at.home, at.end];
const chosen = new Map();
/** Whether the portrait is mirrored. In a picture for which there is no row above nobody changes sides, so its middle decides. */
function mirroredAt(who, time) {
  const n = cuts.findLastIndex(second => time >= second), [since, mirrored] = sides[who].findLast(([second]) => time >= second), key = who+n;
  if (n < 0 || since >= cuts[n]) return mirrored;
  if (!chosen.has(key)) chosen.set(key, pointsLeft(who, (cuts[n]+(cuts[n+1] ?? cuts[n]+2))/2));
  return chosen.get(key);
}
/**
 * Whoever turns past our lens has in the glass, for a moment, the brightest thing that is behind us: the burning wall, or the window. Its mirror image wanders across, blinds us, and is gone. Meanwhile we see the other side of the face. For each such turn the second in its middle, how
 * long all of it takes, and which way the image goes: 1 to the right in our picture.
 */
const passes = { hana:[[sideTurns, 1.15, 1], [overHer, .95, -1], [toTheWalls, .46, 1]], pilot:[[hisTurn, 1.10, 1]] };
/** Half as long as that takes, in seconds. */
const dissolves = .10;
/** From which side somebody is shown at a second, and what BLINDS us then: how far across the helmet the image is, 0 in its middle, how strong, and whether it is the star itself, as from the second stroke on between the shelves. */
export function sideOf(who, time) {
  const [second, lasts, way] = passes[who].find(([second, lasts]) => Math.abs(time-second) < lasts/2) ?? [time-1, 2, 1], share = (time-second)/lasts;
  // Behind the image of the wall one painting goes over into the other: how much there is of the next one, 0 to 1.
  // At the turn from the wall to him nothing of that is seen: her hand is before the glass, or the image is so strong that it hides the change.
  const atOnce = who === 'hana' && second === sideTurns, change = atOnce ? undefined : passes[who].find(([middle]) => Math.abs(time-middle) < dissolves), next = change ? (time-change[0]+dissolves)/(2*dissolves) : undefined;
  // The light of the one side goes over into that of the other a little more slowly than the painting itself.
  const near = passes[who].find(([middle]) => Math.abs(time-middle) < .45), turned = near && { from:mirroredAt(who, near[0]-.45), share:soft(time, near[0]-.45, near[0]+.45) };
  return { next, turned, mirrored:change ? mirroredAt(who, change[0]-dissolves) : mirroredAt(who, time), blinds:{ across:2.5*way*share, strong:atOnce && behindHerHand ? 0 : Math.min(1, 1.25*Math.cos(Math.PI*share)**2), star:+(time >= page), hides:+atOnce } };
}
