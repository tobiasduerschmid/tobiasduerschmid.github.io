import { smoothly } from './glass-curves.mjs';
import { said } from './first-word-times.mjs';
import { begins, when } from './glass-scenes.mjs';

// Along the shelves, out of the dark cleft towards us, as somebody has it who looks out of her cleft: to the right, up, and ahead. On both sides a rail runs along the shelves, made for other hands.
// She pulls herself along it, pull after pull, and glides between the pulls. He kicks once and glides along the other side, takes hold of an upright there and pushes off from it, over to her. She
// lets go of the rail, because there are no stairs, and sees what that means: one long stroke with both arms carries her on, as the builders did it. Her left hand stops her at her shelf and finds the
// edge of a plate, see glass-shelf.mjs. What they do when the light of the star comes is told in glass-light-steps.mjs.
//
// In the form of glass-dance.mjs. What the hands hold is told by `pulls`, `posts` and `strokes`, and glass-shelves-hands.mjs makes hands of it.

const { swims, atShelf, glove, half, knows, spreads, answers, faces, writes } = when, noStairs = said('There aren')-begins, swam = said('swam in here')-begins;

/** Her left hand on the rail: FROM a second TO a second it holds on at a place so far AHEAD. Between two long pulls she glides for a second, and the hand goes on ahead, open. The arms of the rail are at -21.1 and every 1.26 m behind that. */
export const pulls = [
    { from:swims-.4, to:swims+.28, ahead:-26.40 }, { from:swims+1.24, to:swims+2.06, ahead:-25.08 }, { from:swims+3.16, to:swims+4.15, ahead:-23.47 },

];
/** Where he holds on to uprights: with the right hand, SIDE 1, on the other side of the cleft, and then with the left one behind her shelf; so HIGH and so far AHEAD. */
export const posts = [{ side:1, from:swims+3.95, to:swims+5.40, high:-17.86, ahead:-24.88 }, { side:-1, from:swims+9.95, to:half+.42, high:-17.86, ahead:-22.36 }];
/** Her stroke, see `strokes_` in glass-swim.mjs: with wings, as the builders swam, and so that no arm comes before her face. The pull is on the word "swam". Then her left arm goes to the shelf, see glass-shelf.mjs. */
export const strokes = { sophia:{ kind:'wings', told:smoothly([
  [swam-1.60, 0, 0], [swam-1.05, 1, .05], [swam-.62, 1, .85], [swam-.35, 1, 1.55], [swam-.12, 1, 2.45], [swam+.18, 1, 3.5], [swam+.55, .95, 4.7], [swam+.95, .5, 5], [swam+1.5, 0, 5],
], ['first', 'last']) } };



export const places = {
  sophia:smoothly([
    [swims-.3, -.905, -18.045, -26.84], [swims+.28, -.90, -18.045, -26.43], [swims+.76, -.90, -18.04, -26.05], [swims+1.24, -.905, -18.045, -25.72], [swims+1.65, -.90, -18.04, -25.44], [swims+2.06, -.905, -18.045, -25.08],
    [swims+2.60, -.90, -18.04, -24.62], [swims+3.16, -.905, -18.045, -24.18], [swims+3.65, -.90, -18.05, -23.84], [swims+4.15, -.90, -18.055, -23.47], [noStairs+.45, -.905, -18.075, -23.06], [noStairs+1.3, -.895, -18.11, -22.75],
    [swam-.25, -.885, -18.14, -22.55], [swam+.15, -.87, -18.17, -22.35], [swam+.60, -.845, -18.22, -22.08], [swam+1.10, -.815, -18.31, -21.86], [glove+.05, -.795, -18.37, -21.77], [glove+.8, -.79, -18.43, -21.70],
    [half, .16, -18.50, -21.75],
  ], ['first']),
  malik:smoothly([
    [swims-.3, 0.42, -18.05, -29.02], [swims+.55, 0.25, -18.08, -28.77], [swims+1.05, 0.20, -18.08, -28.38], [swims+1.95, 0.21, -18.06, -27.48], [swims+2.95, 0.23, -18.05, -26.62], [swims+3.75, 0.33, -18.06, -25.95],
    [swims+4.35, 0.51, -18.08, -25.47], [swims+4.85, 0.61, -18.10, -25.14], [swims+5.40, .55, -18.12, -24.72], [swims+6.2, .12, -18.17, -24.14], [swims+7.05, -.24, -18.42, -23.60], [swims+7.6, -.46, -18.70, -23.28], [swims+8.15, -.64, -18.90, -23.02],
    [swims+8.75, -.78, -18.93, -22.80], [swims+9.3, -.85, -18.74, -22.64], [swims+9.8, -.86, -18.52, -22.54], [half+.2, -.82, -18.42, -22.48], [half+1.7, -.62, -18.41, -22.30],
  ], ['first']),
};
/** With each pull the shoulder that has reached ahead comes back, the body rolls a little to the other side, and it rises when it is pulled. */
export const attitudes = {
  sophia:smoothly([
    [swims-.3, 1, 58, 3, 3, 8], [swims+.30, 3, 54, 5, -9, 12], [swims+.72, 1, 60, 0, 2, 8], [swims+1.20, 0, 55, -4, 13, 6], [swims+1.66, 2, 60, 1, 1, 9], [swims+2.08, 4, 55, 5, -11, 13], [swims+2.60, 1, 60, 1, 1, 9],
    [swims+3.12, 0, 53, -4, 12, 6], [swims+3.62, 2, 57, 1, 0, 9], [swims+4.12, 4, 51, 4, -8, 11], [noStairs+.55, 10, 45, 2, 2, 4], [noStairs+1.25, 5, 46, -3, 4, 1], [swam-.35, 1, 53, -1, 1, 3], [swam+.15, 1, 60, 0, 0, 13],
    [swam+.60, 1, 60, 1, -1, 16], [swam+.95, -2, 48, 0, -2, 9], [glove, -5, 25, -3, -3, 4], [glove+.7, 3, 9, 0, -1, 4], [half, 4, 4, 0, 0, 3],
  ], ['first']),
  malik:smoothly([
    [swims-.3, -12, 46, -2, -4, 3], [swims+.45, -17, 44, 3, -6, -2], [swims+1.0, -14, 38, 5, -9, 5], [swims+1.6, -19, 46, 1, -6, 10], [swims+2.3, -22, 54, -4, -3, 12], [swims+3.0, -19, 52, 2, -5, 8], [swims+3.6, -14, 47, 3, -7, 5], [swims+4.2, -9, 41, 6, -9, -2],
    [swims+4.8, -14, 38, 2, -4, -6], [swims+5.3, -30, 48, -5, 3, 8], [swims+6.1, -36, 58, -4, 2, 13], [swims+7.1, -30, 66, 3, -3, 4], [swims+7.8, -20, 60, 2, 5, 6], [swims+8.5, -10, 40, -5, 6, 14], [swims+9.2, -5, 20, -2, 4, 10],
    [half+1, 8, 11, 2, 8, 5],
  ], ['first']),
};
/** What the arms do besides, and the legs, which trail behind her and come forward whenever something stops her. He kicks once with both. */
export const limbs = {
  sophia:smoothly([
    [swims-.3, 0, -.80, 1.15, 1.05], [swims+.72, 0, -.92, 1.35, 1.10], [swims+1.24, 0, -.60, .85, .60], [swims+2.06, 0, -.70, 1.20, 1.45], [swims+2.62, 0, -.95, 1.45, 1.20], [swims+3.16, 0, -.55, .80, 1.0],
    [swims+4.1, -.30, -.85, 1.35, 1.2], [noStairs+.6, .20, -.15, .55, .85], [noStairs+1.2, .35, .10, .10, .35], [swam-.55, .30, .20, -.70, -.55], [swam-.25, .2, .1, -.40, -.50], [swam+.15, 0, -.2, 1.0, .95],
    [swam+.80, -.4, -.7, 1.35, 1.25], [glove, -.1, -.75, .7, .45], [glove+1, 0, -.1, .5, .8], [half, -.1, -.4, .35, .15],
  ], ['first']),
  malik:smoothly([
    [swims-.3, .05, .20, .75, .95], [swims+.35, .30, .45, .30, .60], [swims+.95, .10, .30, .75, .35], [swims+1.6, -.30, 0, .45, .85], [swims+2.2, -.55, -.35, .95, .60], [swims+2.9, -.20, -.60, .60, 1.05],
    [swims+3.5, .10, -.10, 1.0, .70], [swims+4.3, .15, 0, .20, .50], [swims+4.75, .45, 0, -.55, -.35], [swims+5.15, .60, 0, -.40, -.60], [swims+5.5, .10, -.40, .85, .95], [swims+6.3, -.75, -.85, 1.35, 1.2],
    [swims+7.2, -.30, -.60, 1.0, 1.3], [swims+7.9, -.70, -.90, 1.25, .70], [swims+8.6, -.35, -.75, .55, 1.20], [swims+9.2, -.45, -.50, .95, .60], [swims+9.8, .05, .10, .45, .75], [half+1, .10, .5, .5, .3],
  ], ['first']),
};
/**
 * How the lamps are turned in the clips on their straps, as the chest has it: to the right, up and ahead. Along the shelves each shines half on the plates beside the one who wears it. At her shelf
 * hers looks after her glove. Before the plate comes to her chest she folds it up along the strap.
 */
export const lampsOnStraps = {
  sophia:smoothly([
    [swims, -.72, .58, .38], [swims+4, -.68, .60, .42], [swam, -.62, .60, .50], [glove, -.66, .22, .72], [half-.4, -.60, .30, .74], [half+1, -.40, .75, .52],
  ], ['first', 'last']),
  malik:smoothly([
    [swims, -.30, .62, .72], [swims+2, -.26, .66, .70], [swims+4.4, -.30, .62, .72], [swims+6.2, .10, .72, .68], [atShelf+1.4, -.35, .62, .70], [half, -.30, .78, .55],
  ], ['first', 'last']),
};
/** She looks along the plates and ahead, then down into the cleft and across, where stairs would be, and at him with her eyes. He looks at his next hold, and then at her. */
export const heads = {
  sophia:smoothly([
    [swims-.3, 2, 18], [swims+1.2, 24.6, 14], [swims+2.3, 31, 17], [swims+3.5, 23.6, 15], [noStairs-.1, 4, 6], [noStairs+.65, 12, -6], [noStairs+1.35, 2, 8], [swam-.3, 6, 16], [swam+.4, 8, 20], [swam+.95, 2, 16], [glove, -6, 6],
    [glove+1.2, -8, 0], [half, 0, 0],
  ], ['first', 'last']),
  malik:smoothly([
    [swims-.3, -8, 14], [swims+.6, -13, 12], [swims+1.5, -6, 18], [swims+2.4, -10, 21], [swims+3.3, -8, 16], [swims+4.0, -6, 11], [swims+4.6, -5, 8], [swims+5.3, 6, 16], [swims+6.3, 16, 20], [swims+7.3, 14, 14], [swims+8.3, 8, 6], [swims+8.8, 9, 3], [swims+9.4, 36, -1],
    [half+.2, 32, -4],
  ], ['first', 'last']),
};
