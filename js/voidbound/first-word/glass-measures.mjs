// The glass archive under the empty place of the library, in metres. The middle of its clear floor is 0, x is to the right,
// y up and z ahead, down the avenue between the monoliths.

/** The records are plates of glass, all of one size: so `tall` and wide, and so `thick`. */
export const record = { tall:.30, thick:.018, heading:.0945 };
/** The padded case takes the contents of two carriers. The clear part of a pane
 * is thinner than the space allowed for the ground rim and its padding. */
export const carrier = { capacity:6, spacing:.020, glass:.009 };
// Only the attachment follows the size of a suit. The guides extend
// another 95 mm to the centre of the stack, on either astronaut.
export const mounting = { behind:.295, high:.185, depth:.095 };
// The catch slides towards the wearer, in metres from the stack.
export const rail = { from:-.084, to:.069, high:.164 };
/** The records in the case stand on padding, `low` over the ground. */
export const slots = { many:2*carrier.capacity, every:.034, turned:-45*Math.PI/180, low:.030 };
/** They stand on edge on shelves: one `every` so many metres, on a `board`, and a `row` is as high as a record, its board and the space over it. A post stands every `bay`. */
export const shelves = { every:.105, row:.42, board:.022, bay:3.15 };
/** The shaft: half its width, and its depth. Six rows line its walls. */
export const shaft = { half:3, deep:120 };
/**
 * Then it opens into the hall. That is built like the crossing of a cathedral, again and again: streets as wide as the shaft, `street` from their middle to the shelves, and between them square towers, one every `block`. A walkway of
 * that width runs around the towers for every `storey` of twelve rows.
 */
export const hall = { begins:2.622, street:3, block:12, storey:5.04, walkway:.55 };
/** Records lie in the clear floor itself, in rows, so many metres from middle to middle. The first of them is where her lamp stands still: its middle, and half its width. To its left two places in the row are of plain glass. */
export const firstRecord = { at:[.225, .10], half:record.tall/2, step:.345 };
/** They take twelve records out of the floor: the places from the first to the last, counted from the first record to the right and ahead. The last one that they take lies at `lastRecord`, and beside it on the floor stands the padded case. */
export const taken = { from:[-8, -1], to:[-6, 2] }, lastRecord = [firstRecord.at[0]-6*firstRecord.step, firstRecord.at[1]-firstRecord.step], caseAt = [-1.395, -.150];
/** The clear floor is made of nine panes. `bar` is half the width of the bars between them, `rim` the width of the dark stone around them, and `thick` how thick floor and stone are. */
export const floor = { bar:.014, rim:.42, thick:.09 };
/** The part of the ground around it where people have walked: its middle and half its width. */
export const trodden = { middle:[1.6, 2.2], half:7 };

/** A number for GLSL. */
export const real = x => Number(x).toFixed(5);
/** Numbers for GLSL as a vector. */
export const vector = v => `vec${v.length}(${v.map(real).join(',')})`;
