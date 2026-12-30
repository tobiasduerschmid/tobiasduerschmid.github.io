// How a record comes out of the clear floor and goes into the padded case: the way of the plate, where both hands hold it, and how many are packed. Metres and radians, as in glass-measures.mjs.
import { soft } from '../cold-plates-cameras.mjs';
import { caseAt, firstRecord, lastRecord, record } from './glass-measures.mjs';
import { smoothly } from './glass-path.mjs';

const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), unit = a => a.map(v => v/Math.hypot(...a));
/** The case has so many slots, one `every` so many metres, and stands turned by so much. The records in it stand on its padding, `low` over the ground. */
export const slots = { many:12, every:.034, turned:-45*Math.PI/180, low:.030 };
const [c, s] = [Math.cos(slots.turned), Math.sin(slots.turned)];
/** The case as a frame: along the row of slots, up, and across it, and the middle of its bottom. */
export const caseFrame = [[c, 0, s], [0, 1, 0], [-s, 0, c], [caseAt[0], 0, caseAt[1]]];
/** Where the middle of the record in slot N is. The slot next to whoever kneels before it is filled last. */
export const inSlot = n => { const [x, , z] = plus(caseFrame[3], caseFrame[0], ((slots.many-1)/2-n)*slots.every); return [x, slots.low+record.tall/2, z]; };

/** Where the record for slot N lies in the clear floor. The last one lies next to the case, and the others are out of frames beside it. */
const inFloor = n => [lastRecord[0]-(n === slots.many-1 ? 0 : firstRecord.step), lastRecord[1]];
/** Its way, for shares of the time that it takes: where the middle of the plate is, how flat it lies, and how far it has turned to the slots, both from 0 to 1. */
const wayTo = ([fromX, fromZ], [x, y, z]) => smoothly([
  // It comes free slowly, stands up, turns to the case, and sinks into its slot.
  [0, fromX, -.01, fromZ, 1, 0], [.10, fromX, -.009, fromZ, 1, 0], [.20, fromX, .010, fromZ, .97, 0], [.31, fromX+.01, .075, fromZ-.02, .72, 0], [.44, fromX+.04, .225, fromZ-.05, .18, .06], [.55, fromX+.12, .33, fromZ-.05, 0, .30],
  [.70, x-.02, .400, z+.01, 0, .92], [.80, x, .37, z, 0, 1], [.93, x, y+.030, z, 0, 1], [1, x, y, z, 0, 1],
], ['first', 'last']);
const ways = Array.from({ length:slots.many }, (_, n) => wayTo(inFloor(n), inSlot(n)));

/** The plate that goes into slot N, at a SHARE of its way, as a frame: across it, up in it, out of its back, and its middle. */
function plateAt(n, share) {
  const [x, y, z, flat, turns] = ways[n](Math.min(1, Math.max(0, share))), lies = flat*Math.PI/2, way = turns*slots.turned, [cl, sl, cw, sw] = [Math.cos(lies), Math.sin(lies), Math.cos(way), Math.sin(way)];
  // Whoever lifts it kneels behind it. So the far edge comes up first, and then the plate turns to the slots.
  return [[cw, 0, -sw], [sw*sl, cl, cw*sl], [sw*cl, -sl, cw*cl], [x, y, z]];
}
/** How far the middle of a palm is from the wrist. */
export const palmAt = .095;
/** The hand on the left with SIDE 1 at the edge of the PLATE, as nine numbers: its place, the way of its fingers and the way of its back. A pane is carried between two palms, with the fingers ahead beside its edges, and when it stands in its slot they let go. */
function handAt([across, up, , middle], side, lets) {
  const ahead = unit([across[2], -.38, -across[0]]), edge = plus(plus(middle, across, side*(record.tall/2+.030+.05*lets)), up, .085+.10*lets);
  return [...plus(edge, ahead, -palmAt), ...ahead, ...across.map(v => v*side)];
}
/** What whoever lifts the plate for slot N does at a SHARE of its way: how far bowed, how far turned to the case, where the eyes are, and both hands. */
function workAt(n, share) {
  const plate = plateAt(n, share), [x, y, z] = plate[3];
  // The head stays up: only the eyes go down to the plate.
  return [1.36-.66*soft(share, .12, .55)+.16*soft(share, .74, 1), soft(share, .34, .74), x+.32, .5*y+.26, z-.62, ...[1, -1].flatMap(side => handAt(plate, side, soft(share, 1.04, 1.40)))];
}
/**
 * Everything about the packing at a second, for LIFTS [begins, lasts, slot]: where each record is as a frame, `records`, the slot of the one that `moves`, how far the light of the lamp has run along its edges as `glint`,
 * and what whoever lifts them does: { bow, far, eyes, hands }. After each plate the hands go back for the next one.
 */
export function packing(lifts, after) {
  const k = Math.max(0, lifts.findLastIndex(([begins]) => after >= begins)), [begins, lasts, moves] = lifts[k], share = (after-begins)/lasts, next = lifts[k+1];
  const back = next ? soft(after, begins+1.02*lasts, next[0]) : 0, now = workAt(moves, share), then = next ? workAt(next[2], 0) : now, work = now.map((v, i) => v+(then[i]-v)*back), hand = from => [0, 3, 6].map(i => work.slice(from+i, from+i+3));
  return {
    records:Array.from({ length:slots.many }, (_, n) => n < moves ? standing(n) : plateAt(n, n === moves ? share : 0)), moves, share, glint:-.34+.68*Math.min(1, Math.max(0, (share-.46)/.26)),
    bow:work[0], far:work[1], eyes:work.slice(2, 5), hands:[5, 14].map(from => { const [at, ahead, back] = hand(from); return { at, ahead, back }; }),
  };
}
const standing = n => plateAt(n, 1);
