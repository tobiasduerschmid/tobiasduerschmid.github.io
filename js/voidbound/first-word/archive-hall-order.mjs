// The order of the library: which shelves stand where on its walls. A wall is divided into columns between posts and into storeys, and each storey of a column into cells of different height: rows for plates of the usual size, for large and for small ones, a cabinet with a
// door, a place where one plate is shown, stacks, an empty shelf. It is worked out once, for the shaders that draw the cells (archive-hall-cells.mjs) as a small picture and for the bronze that stands before them (archive-hall-curtain.mjs) as numbers.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { herBay } from './glass-scenes.mjs';
import { plates, well } from './hall-measures.mjs';

/** The heights of all cells are multiples of a unit; a storey has so many of them. A column is as wide as the plates between two posts. */
export const unit = plates.row/3, inStorey = Math.round(well.storey/unit), columnWide = plates.every*plates.toPost;
/** What stands in a cell. The shader knows them by these numbers. */
export const kinds = { plates:0, empty:1, door:2, shown:3, lying:4, cloth:5, few:6 };
/** The four walls of a bay in the numbers of the walls (0 and 1 the sides of the cleft, 2 and 3 the curtain beside it): how many columns each has, how many come before it in the picture, and where its first one begins along the shelf. The curtain that ends at the pier has its narrow column there. */
export const walls = [{ columns:12, before:0, from:0 }, { columns:12, before:12, from:0 }, { columns:3, before:24, from:-.42 }, { columns:3, before:27, from:0 }];
const inBay = 30;
/** The shelves of the first storeys go on up into the arches, so many storeys. */
export const above = 2;

const { plates:P, empty, door, shown, lying, cloth, few } = kinds, usual = Array(12).fill([3, P]), row = [3, P], small = [2, P], tall = [4, P], large = [6, P];
/** How a storey of a column can be divided, from its upper end down: [units, kind]. The usual one is the most frequent, and what is rare tells something. */
const divisions = [
  { often:5, cells:usual },
  { often:4, cells:[row, row, row, tall, tall, tall, row, row, row, large] },
  { often:4, cells:[row, small, small, small, row, row, row, row, large, large, row] },
  { often:3, cells:[row, row, tall, tall, tall, row, row, row, row, [6, door]] },
  { often:3, cells:[row, row, row, row, large, row, row, small, small, small, row, row] },
  { often:2, cells:[row, row, row, row, row, row, [9, shown], row, row, row] },
  { often:2, cells:[row, row, [3, lying], row, row, tall, tall, tall, row, row, [3, lying]] },
  { often:1.4, cells:[row, row, [6, door], [6, door], row, row, row, row, row, row] },
  { often:1, cells:[row, row, row, large, large, [6, empty], row, row, row] },
  { often:.5, cells:[row, row, row, row, [6, cloth], row, row, row, row, large] },
];
/** What stands in the quiet fields: whole storeys where little is left, or where everything is shut away. Dense and quiet places take turns, so that a wall has an order that one can see from the other side of the hall. */
const quiet = [
  { often:3, cells:[[3, few], [3, empty], [3, few], [6, few], [6, empty], [3, few], [3, few], [3, empty], [6, few]] },
  { often:2.5, cells:[[6, door], [6, door], [6, door], [3, few], [3, few], [6, door], [6, door]] },
  { often:2, cells:[[3, few], [6, empty], [6, few], [6, shown], [3, few], [6, few], [6, door]] },
  { often:1.5, cells:[row, [3, few], [9, shown], [9, shown], [3, few], [3, few], [6, door]] },
];
/** A number from 0 to 1 by chance, for up to four whole numbers. */
export function chanceOf(...numbers) {
  let h = 2166136261;
  for (const n of numbers) { h = Math.imul(h^(n+4096), 16777619); h ^= h >>> 13; h = Math.imul(h, 2246822519); h ^= h >>> 16; }
  return (h >>> 0)/4294967296;
}
function chosen(chance, from) {
  let left = chance*from.reduce((sum, { often }) => sum+often, 0);
  return from.find(({ often }) => (left -= often) < 0) ?? from[0];
}
/** Where all shelves are of the usual height: beside the shelf at which she takes her plate, because that one is a real thing of its own with rows for the usual plates, and on the curtain beside its mouth, whose plates write with the light of the star. */
const isUsual = (bay, wall, column, storey) => bay === herBay && storey >= 0 && storey < 4 && (wall > 1 || column < 9);
/** The cells of a COLUMN in a STOREY, from its upper end down. Neighbours often have the same boards, because the same hands have built them. */
export function cellsOf(bay, wall, column, storey) {
  if (isUsual(bay, wall, column, storey)) return usual;
  const pair = column >> 1, together = chanceOf(bay*4+wall, pair, storey, 1) < .55;
  // A quiet field takes a storey from post to post, and in a cleft four columns. We fall past the bays beside hers so near that empty shelves would fill the picture.
  const field = wall > 1 ? 0 : column >> 2;
  if (chanceOf(bay*4+wall, field, storey, 4) < (Math.abs(bay-herBay) < 2 && storey < 6 ? .04 : .22)) return chosen(chanceOf(bay*4+wall, wall > 1 ? field : pair, storey, 5), quiet).cells;
  return chosen(chanceOf(bay*4+wall, together ? pair+100 : column, storey, 2), divisions).cells;
}
/** The order as a picture for the shaders. A point is a unit of a column: how many units it is over the board of its cell, how many units the cell is high, what stands in it, and how old it is. */
export function orderPicture(storeys) {
  const wide = inBay*well.bays, high = (above+storeys)*inStorey, numbers = new Uint8Array(4*wide*high);
  for (let bay = 0; bay < well.bays; bay++) for (const [wall, { columns, before }] of walls.entries()) for (let column = 0; column < columns; column++) for (let storey = -above; storey < storeys; storey++) {
    let line = (storey+above)*inStorey;
    cellsOf(bay, wall, column, storey).forEach(([units, kind], n) => {
      const age = Math.floor(256*chanceOf(bay*4+wall, column*16+n, storey, 3));
      for (let i = units-1; i >= 0; i--) numbers.set([i, units, kind, age], 4*(line++*wide+bay*inBay+before+column));
    });
  }
  const picture = new T.DataTexture(numbers, wide, high);
  picture.needsUpdate = true;
  return picture;
}
