import { centre, closeUpStart, guideStar, wideFocal } from './discovery.mjs';

// Where young Sophia looks. A star is so far away that a line of sight to it
// ends at its place in the picture, from wherever one looks. So the line from
// her eye along her gaze has to meet the star on the screen.

const ease = (from,to,t) => { const u = Math.max(0,Math.min(1,(t-from)/(to-from))); return u*u*(3-2*u); };

// A point of the set as the wide camera shows it, in pixels of the painting.
// The shaders say the same in discovery.mjs, see expose().
export function seenAt([x,y,z], story) {
  const advance = .17*ease(-1,closeUpStart+1,story)+.042*ease(closeUpStart-1.1,closeUpStart+.36,story);
  const w = 1-z/wideFocal-advance, track = .465-ease(-1,closeUpStart+1.64,story);
  return [(x+183*track)/w+centre[0],(y+140*advance-26*track-44)/w+centre[1]];
}

// On the painted head: her eye, hidden behind the cheek, and two points of the
// outline that show how far her face leans back.
export const eye = [984,263], forehead = [992,249], cheek = [977,281];
// The forehead of a child recedes. With a level gaze the line from the cheek
// to it leans back this far.
const levelLean = .12;

const lean = ([x,y], [u,v]) => Math.atan2(x-u,v-y);

/** How far her head points above the horizontal line in the picture, in
    radians. PLACE puts a point of the head into the set. */
export const headAims = (place, story) =>
  lean(seenAt(place(forehead),story),seenAt(place(cheek),story))-levelLean;
/** How far the star stands above her eye in the picture, in radians. */
export function starStands(place, story) {
  const [x,y] = seenAt(place(eye),story);
  return Math.atan2(y-guideStar[1],x-guideStar[0]);
}
