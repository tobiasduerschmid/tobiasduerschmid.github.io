// The writing in the plates, as points of light. All of it is numbers: the twelve digits that clip 3 has shown on the stones, a dot with a hand that points to one of twelve hours (reading-digits.mjs).
// Here a laser has put them into the glass, dot by dot along each stroke.
import { sequence } from './sea.mjs';

/** So many points make one digit. */
export const pointsOfSign = 24;
const hours = 12, inDot = 9;

/** The places of the points of a digit, as far apart as in drawDigit: a round dot, and the hand that leaves it. */
function digit(hour) {
  const turn = hour*Math.PI/6, out = [];
  for (let i = 0; i < inDot; i++) { const r = .165*Math.sqrt((i+.5)/inDot), a = i*2.39996; out.push(r*Math.sin(a), r*Math.cos(a)); }
  for (let i = inDot; i < pointsOfSign; i++) { const r = .20+.62*(i-inDot+.5)/(pointsOfSign-inDot); out.push(r*Math.sin(turn), r*Math.cos(turn)); }
  // Every second point comes first, so that half of them still make the whole digit.
  const places = Array.from({ length:pointsOfSign }, (_, i) => i), order = [...places.filter(i => i%2 === 0), ...places.filter(i => i%2)];
  // The centre of light stays fixed even when a smaller device draws fewer points.
  let x = 0, y = 0;
  for (const i of places) { x += out[2*i]; y += out[2*i+1]; }
  return order.flatMap(i => [out[2*i], out[2*i+1], x/pointsOfSign, y/pointsOfSign]);
}
/** Row by row the points of the twelve digits. */
export const signTable = () => ({ rows:hours, values:new Float32Array(Array.from({ length:hours }, (_, hour) => digit(hour)).flat()) });

/** Digits in a row: a number of them from X to the right, one every STEP. Four numbers for each: its middle, its size, and which one it is. */
export const numberAt = (hoursOf, x, y, step, size) => hoursOf.flatMap((hour, i) => [x+i*step, y, size, hour]);

/**
 * One page of numbers. They stand in groups of four, as in the corners of the stones' pictures, and the groups in columns. Blocks of lines follow each other; some columns end early, some places are empty, now and then
 * a line has only its first number. It fills the rectangle [x0, y0, x1, y1] in metres, except for HOLES of the same kind; HIGH is the height of a line.
 */
export function pageOfSigns(seed, [x0, y0, x1, y1], high, holes = []) {
  const random = sequence(seed), out = [], step = .62*high, group = 5.1*step, columns = Math.max(1, Math.floor((x1-x0+1.1*step)/group)), size = .36*high;
  const free = (x, y) => !holes.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);
  let left = 0, ends = [], head = false;
  for (let y = y1-high/2, line = 0; y > y0+.3*high; y -= high, line++) {
    if (left-- <= 0) {
      // A new block: how long it is, and how far down each of its columns goes.
      left = 3+Math.floor(9*random());
      ends = Array.from({ length:columns }, () => random() < .07 ? 0 : random() < .22 ? Math.floor(left*random()) : left+1);
      head = true;
      if (line) continue;
    }
    for (let column = 0; column < columns; column++) {
      const skip = head ? column > 0 && random() < .7 : ends[column]-- <= 0 || random() < .05, many = random() < .06 ? 1+Math.floor(3*random()) : 4;
      for (let i = 0; i < 4; i++) { const hour = Math.floor(hours*random()), x = x0+step/2+column*group+i*step; if (!skip && i < many && free(x, y)) out.push(x, y, size, hour); }
    }
    head = false;
  }
  return new Float32Array(out);
}
