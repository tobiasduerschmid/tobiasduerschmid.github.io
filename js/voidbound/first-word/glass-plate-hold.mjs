import { record } from './glass-measures.mjs';
import { cross, plus, scaled, through, unit } from './glass-vectors.mjs';

// How a glove holds a plate at its side: the hand points through beside it, the knuckles lie outside the edge, the finger pads press on the front of the glass and the thumb on its back.
// tools/gloves/grip.mjs has bent the glove until its pads touch and nothing goes into the glass.

/**
 * All of it from the edge on the front of the glass, for a hand on the side to which the plate's right goes: outwards, up, and out of the front. The ways of the fingers and of the back of the hand,
 * and where the wrist is, in metres for somebody of her size; and how far over the middle of the edge the left and the right hand hold it.
 */
const hold = { ahead:unit([-.17, .42, .89]), back:[.98, .07, .16], wrist:[.054, -.031, -.095], high:[-.045, -.020] };
/** The bends of the fingers, as glass-fingers.mjs has them. No two hands hold alike. */
const forms = [[[17, 2, 1, -4], [-9, 49, 26, -1], [-6, 67, 37, 0], [-8, 66, 36, 1], [6, 40, 23, 1]], [[19, 0, 0, -5], [-10, 50, 27, 0], [-6, 68, 37, 0], [-9, 67, 37, 0], [5, 39, 22, 0]]];
/** From the middle of a plate to the edge on its front at which hand N holds it: outwards, up, and out of the front. */
const toEdge = n => [record.tall/2, hold.high[n], record.thick/2];

/** The hand on one SIDE of a plate, 1 where its way to the right goes, as `pinch` of glass-swim.mjs takes it. The plate has the ways RIGHT, UP and FRONT and its MIDDLE. */
export function atItsRim(side, { right, up, front, middle }) {
  const n = side > 0 ? 1 : 0, way = ([outwards, over, before]) => plus(plus(scaled(right, side*outwards), up, over), front, before);
  return { at:plus(middle, way(plus(toEdge(n), hold.wrist))), ahead:unit(way(hold.ahead)), back:unit(way(hold.back)), form:forms[n] };
}
// Fingertips fitted to the nine-millimetre pane. The larger glove reaches
// farther around the edge, so move its wrist back by the same proportion.
export const glassPinch = [[19, 0, 0, -18], [-11.5, 50, 27, 0], [0, 67.5, 37, 0], [-3, 66.5, 37, 0], [4.5, 39, 22, 0]];
export function gripGlass([right, up, front, middle], relativeSize, height) {
  const hand = atItsRim(1, { right, up, front, middle:plus(middle, up, height) });
  const edge = plus(plus(middle, right, record.tall/2), up, height+hold.high[1]);
  const at = plus(edge, plus(hand.at, edge, -1), relativeSize);
  return { at, ahead:hand.ahead, back:hand.back, around:glassPinch };
}

/** Where the middle of a plate is that somebody presses to the chest like a book, as the chest has it: to the right, up and ahead, for somebody 1.75 m tall. */
const likeABook = [-.035, .215, .205];
/** The plate of somebody of that SIZE who carries it like a book, for the frame of the CHEST and the place where it begins. */
export const bookAt = (chest, from, size) => ({ right:chest[0], up:chest[1], front:chest[2], middle:plus(from, through(chest, likeABook), size) });
/** And the right hand that holds it, as `clasp` of glass-swim.mjs takes it. */
export function asABook(chest, from, size) {
  const { at, ahead, back, form } = atItsRim(1, bookAt(chest, from, size));
  return { at, ahead, back, share:1, closes:1, around:form };
}

// Invert the calibrated pinch to recover the orientation of the
// glass from the solved glove, including while she turns away.
const beside = unit(cross(hold.back, hold.ahead));
const own = [beside, cross(hold.ahead, beside), hold.ahead];
export function glassAxes(glove) {
  return [0, 1, 2].map(k => through(glove, own.map(axis => axis[k])));
}

export function plateAtGrip({ frame, origin:wrist }, height) {
  const [right, up, front] = glassAxes(frame);
  const [outwards, high, before] = plus(toEdge(1), hold.wrist);
  return [right, up, front, plus(plus(plus(wrist, right, -outwards), up, -high-height), front, -before)];
}

export function plateInRightHand({ bones }, height = 0) {
  const [aside, over, along, origin] = [16, 17, 18, 19].map(i => bones.slice(3*i, 3*i+3));
  return plateAtGrip({ frame:[aside, over, along].map(unit), origin }, height);
}

