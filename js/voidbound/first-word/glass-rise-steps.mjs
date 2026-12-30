import { smoothly } from './glass-curves.mjs';
import { asWeSee, inTurn, strokesAt } from './glass-dance.mjs';
import { when } from './glass-scenes.mjs';
import { plus } from './glass-vectors.mjs';

// Up again. Each carries six panes on the back. In the great picture they come up before the sign that is written on the vault, dark and small, stop, hang side by side and look at it. Then they swim on to the window. When the music drops and the gold is gone, we go up with them through the
// moonlight. They turn their backs to us, so that the light of the window falls through the panes, and swim: a stroke, a kick, and a long glide, never in time with each other. At last she lets the
// last glide carry her up to the clear floor, and her right hand comes to lie on it from below, where it will lie on it from above. In the form of glass-dance.mjs, in metres of the hall.

const { writes, goes, there } = when;
/** When they are right under the clear floor. From then on others tell what they do. */
export const arrives = there-.75;

/**
 * The middle between their hips: up before the bend of the sign, there they hang, and then with long strokes to the window. For the way up they have let a little gas into their suits, as divers do, so
 * it carries them, and with the strokes they come to nearly a metre a second.
 */
const looksAt = writes+1.2, leavesIt = writes+2.2;
export const middle = smoothly([
  [writes-.3, -12.19, -9.50, 6.21], [writes+.4, -11.71, -8.90, 6.27], [looksAt, -11.41, -8.48, 6.29], [writes+2, -11.29, -8.37, 6.27], [leavesIt, -11.15, -8.33, 6.15], [writes+3.2, -10.30, -7.69, 5.59], [writes+4.2, -8.88, -6.73, 4.61],
  [goes, -7.51, -5.73, 3.72], [goes+.8, -6.45, -5.01, 3.03], [goes+1.8, -5.32, -4.21, 2.22], [goes+2.8, -4.36, -3.63, 1.46], [goes+3.7, -3.66, -3.33, 0.78],
  [goes+4.6, -3.11, -3.20, .15], [goes+5.5, -2.51, -2.59, -.19], [goes+6.4, -1.98, -1.91, -.48], [goes+7.2, -1.60, -1.42, -.68], [arrives, -1.39, -1.17, -.79],
], ['first', 'last']);
/** Where we look while we see them: to the right of the hall's z, and up, in degrees. */
const views = [[writes, 19, 51], [writes+2, 19, 51], [writes+3, 20, 49], [goes-.8, 30, 35], [goes, 32, 31], [goes+1, 35, 28], [goes+2, 39, 25], [goes+3, 41, 25], [goes+4, 39, 30], [goes+5, 33, 39], [goes+6, 25, 48], [goes+7, 17, 56], [arrives, 10, 61]];
/**
 * Where she is seen from that middle in our picture, to the right, up and towards us, and he is on the other side of it: she always to our left, higher and farther away, so that one sees both backs.
 */
const beside = smoothly(asWeSee(views, [
  [writes, -.46, .16, -.10], [looksAt, -.47, .08, -.05], [leavesIt, -.47, .11, -.05], [goes-.6, -.50, .32, -.24], [goes+1.3, -.55, .36, -.34], [goes+2.3, -.66, .28, -.30], [goes+3.5, -.52, .40, -.36], [goes+4.6, -.62, .27, -.28], [goes+6, -.58, .28, -.24],
  [arrives, -.62, .23, -.18],
]), ['first', 'last']);
export const places = { sophia:after => plus(middle(after), beside(after)), malik:after => plus(middle(after), beside(after), -1) };
/**
 * The way through the trunk to the head, along the way that they swim, and the way that the chest faces: away from us, so that we see the panes on the back. With each stroke the body rolls a little.
 * Under the clear floor they come upright and
 * turn to each other.
 */
export const ways = {
  sophia:smoothly(asWeSee(views, [
    [writes-.3, .45, .80, -.40, -.20, -.45, -.87], [writes+.5, .25, .93, -.27, -.10, -.30, -.95], [looksAt+.2, .05, .99, -.10, -.05, -.10, -.99], [writes+2, -.03, .99, -.12, .12, -.08, -.99], [leavesIt+.35, .50, .84, -.10, .05, -.20, -.98],
    [goes-1.2, .86, .46, .14, .02, -.45, -.89], [goes, .92, .32, .16, -.12, -.52, -.84], [goes+1.1, .94, .26, .10, -.06, -.34, -.94], [goes+2.2, .94, .24, -.06, -.16, -.55, -.82], [goes+3.4, .90, .30, -.22, -.24, -.38, -.89], [goes+4.5, .66, .48, -.57, -.50, -.22, -.84],
    [goes+5.7, .66, .46, -.60, -.32, -.42, -.85], [goes+6.4, .44, .56, -.70, .12, -.80, -.56], [goes+7.05, .14, .58, -.80, .80, -.44, -.18], [goes+7.6, .05, .57, -.82, .95, -.20, -.08],
    [arrives, .04, .56, -.83, .96, -.14, -.04],
  ]), ['first']),
  malik:smoothly(asWeSee(views, [
    [writes-.3, .52, .74, -.42, -.35, -.30, -.89], [writes+.8, .30, .92, -.25, -.22, -.18, -.96], [looksAt+.6, .12, .99, -.04, -.46, -.06, -.88], [writes+2.35, .06, .99, -.10, -.52, -.08, -.85], [leavesIt+.8, .48, .86, -.08, -.10, -.12, -.99],
    [goes-.8, .84, .50, .10, -.18, -.40, -.90], [goes+.5, .90, .40, .10, -.24, -.36, -.90], [goes+1.7, .92, .34, .04, -.10, -.50, -.86], [goes+3, .90, .34, -.16, -.30, -.30, -.90], [goes+4.5, .74, .36, -.57, -.42, -.36, -.83], [goes+5.7, .66, .44, -.61, -.55, -.12, -.83],
    [goes+6.5, .56, .50, -.66, -.62, -.14, -.74], [goes+7.2, .26, .60, -.76, -.88, -.16, -.40], [arrives, .02, .60, -.80, -.97, -.10, -.12],
  ]), ['first']),
};
export const bends = {
  sophia:smoothly([[writes, 0, 8], [goes-.7, 2, 12], [goes+.7, -2, 6], [goes+2.1, 2, 14], [goes+3.5, -2, 6], [goes+5.1, 2, 14], [goes+6.3, -1, 7], [goes+6.9, 0, 4], [arrives, -3, 9]], ['first']),
  malik:smoothly([[writes, 0, 7], [goes-.8, -2, 6], [goes+.7, 2, 13], [goes+2.2, -3, 6], [goes+3.8, 3, 14], [goes+5.3, -2, 6], [goes+7, 0, 1], [arrives, 2, 4]], ['first']),
};
/** The strokes, see glass-swim.mjs: hers and his never fall together. */
const herStrokes = [leavesIt+1.35, goes+1.05, goes+3.7], hisStrokes = [leavesIt+1.8, goes+1.9, goes+4.5], slowly = 1.28;
/** One stroke each brings them before the sign. Then their arms are free, until they leave it. */
const comes = (at, others) => inTurn({ until:at+2.22, kind:'swim', told:strokesAt([at]) }, { kind:'swim', told:strokesAt(others, slowly) });
export const strokes = { sophia:comes(writes-.6, herStrokes), malik:comes(writes-.2, hisStrokes) };
/** Before each stroke both legs come forward, with it they kick, and then they trail behind, one a little lower than the other. */
const kicks = (seconds, before, after) => smoothly([...before, ...seconds.flatMap((at, n) => [[at-.60, 0, 0, .15+.1*(n%2), .30-.1*(n%2)], [at+.22, 0, 0, 1.40, 1.25], [at+1, 0, 0, 1.05+.2*(n%2), 1.25-.2*(n%2)]]), ...after], ['first']);
export const limbs = {
  sophia:kicks(herStrokes, [[writes-.6, 0, 0, 1.3, 1.1], [writes+.6, -.2, -.3, .75, 1.05], [writes+1.4, .25, .40, .20, .50], [writes+2, .35, .20, .48, .22]], [[goes+7.1, .30, .40, .55, .85], [arrives, .55, 0, .40, .75]]),
  malik:kicks(hisStrokes, [[writes-.6, 0, 0, 1.0, 1.3], [writes+.9, -.3, -.2, 1.05, .70], [writes+1.6, .20, 1.05, .50, .20], [writes+2.3, .30, 1.25, .18, .46]], [[goes+6.2, -.60, -.55, .90, 1.10], [goes+7, .50, .35, .10, .35], [arrives, .85, .60, .45, .15]]),
};
/** They lift their heads as far as a helmet goes, and look where they swim, up to the window. */
export const heads = {
  sophia:smoothly([[writes, 2, 28], [writes+1.4, -3, 34], [writes+2.5, 4, 33], [goes-.6, 2, 24], [goes+.4, 0, 30], [goes+1.4, 6, 34], [goes+2.6, -4, 40], [goes+4, 5, 36], [goes+5.4, -3, 41], [goes+6.6, 4, 42], [arrives, 11, 40]], ['first', 'last']),
  malik:smoothly([[writes, -2, 26], [writes+1.7, 4, 33], [writes+2.9, -8, 30], [goes-.2, 2, 24], [goes+.8, 3, 32], [goes+1.9, -6, 33], [goes+3.2, -13, 36], [goes+4.4, 2, 40], [goes+5.8, -4, 38], [goes+7, -15, 36], [arrives, -19, 34]], ['first', 'last']),
};
/**
 * Her right palm on the clear floor from below: where it lies, in the middle of the hand, the way of the fingers, and FROM when on. The two have turned to each other, so it lies between them. It is
 * the pane on which her glove will lie from above, see glass-farewell.mjs.
 */
export const palm = { at:[-1.60, -.118, -.90], fingers:[1, .06, -.10], from:arrives-.30 };
