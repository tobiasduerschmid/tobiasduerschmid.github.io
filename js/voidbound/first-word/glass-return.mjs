// Their way out of the cleft. The carving they read on the monolith was of
// two swimmers. The one in front stopped and turned round for the other.
import { soft } from '../cold-plates-cameras.mjs';
import { smoothly } from './glass-curves.mjs';
import { both, sizes } from './glass-dance.mjs';
import { glideAt } from './glass-glide.mjs';
import { larger, smaller, strokeTime } from './glass-swimmers.mjs';
import { begins, herBay, inBay, onReturn, risingBeat, swimmerSeconds } from './glass-scenes.mjs';
import { turned } from './glass-suit-pose.mjs';
import { swimmer } from './glass-swim.mjs';
import { held, strokesOnTheWayUp } from './glass-rising-arms.mjs';
import { cross, dot, inFrame, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';

const here = p => inBay(herBay, p), rad = Math.PI/180;
const duration = risingBeat(onReturn.beyond);
// Beats from the mouth of the cleft. Hips in her bay, yaw, pitch and bank.
// The final places and tangents meet the wide shot under the vault.
const paths = [
  smoothly([
    [-5.12, -.54, -19.33, -24.90, -4, 3, 1],
    [-4.32, -.53, -19.30, -24.60, 2, 14, -4],
    [-3.20, -.45, -19.14, -23.77, 4, 24, -8],
    [-1.74, -.49, -18.90, -22.46, -2, 19, -3],
    [-.64, -.57, -18.56, -21.32, 4, 9, -6],
    [0, -.60, -18.14, -20.58, 12, 11, -9],
    [1.32, -.58, -16.80, -19.22, 14, 25, -14],
    [2.62, -.54, -15.50, -18.24, 39, 21, -8],
    [3.65, -.60, -15.01, -17.92, 62, 3, 8],
    [4.6, -.48, -14.74, -17.54, 59, -2, 4],
    [5.4, -.484, -14.46, -17.24, 49, 3, -3],
    [6.52, -.484, -13.89, -16.93, 34, 6, -9],
    [7.44, -.40, -12.96, -16.48, 13, 12, -12],
    [8.46, -.30, -12.01, -15.89, -14, 30, -14],
    [9.70, -.17, -11.45, -15.42, -26, 26, -8],
    [11.16, .04, -10.98, -14.97, -32, 14, -3],
    [12.92, .29, -10.44, -14.72, -21, 13, -8],
    [14.46, .55, -9.76, -14.42, -12, 10, -12],
    [15.40, .70, -9.12, -14.23, -6, 3, -7],
    [16.5, .86, -8.54, -13.85, -18, 5, 3],
    [17.36, .74, -8.36, -13.51, -26, 9, 6],
    [18.44, .58, -7.75, -12.56, -33, 19, 13],
    [19.66, .43, -6.29, -10.45, -48, 17, 38],
    [20.63, .48, -5.24, -8.62, -72, 9, 61],
    [duration, .56, -4.69, -7.59, -96, 5, 76],
  ]),
  smoothly([
    [-5.12, .57, -19.46, -25.58, -8, 6, 5],
    [-4.30, .60, -19.42, -25.41, -13, 12, 8],
    [-3.13, .65, -19.37, -24.68, -11, 32, 10],
    [-1.68, .53, -19.15, -23.04, -5, 44, 7],
    [-.63, .41, -18.91, -21.90, 6, 35, 4],
    [0, .45, -18.67, -21.14, 18, 32, 10],
    [1.3, .71, -17.91, -20.41, -1, 43, 4],
    [2.7, .91, -16.97, -19.28, -16, 23, 7],
    [3.8, .93, -15.99, -18.16, -36, 9, 6],
    [4.8, .76, -15.23, -17.53, -48, 4, 4],
    [5.46, .745, -14.78, -17.20, -44, 2, 1],
    [6.52, .807, -14.09, -16.83, -32, 9, 5],
    [7.45, .90, -13.24, -16.30, -13, 21, 12],
    [8.55, 1.08, -12.21, -15.53, -17, 38, 15],
    [9.62, 1.08, -11.69, -14.87, -25, 31, 16],
    [11.22, 1.02, -11.48, -14.17, -37, 12, 8],
    [12.96, .71, -11.11, -13.62, -34, 11, 1],
    [14.48, .10, -10.49, -13.21, -17, 6, -8],
    [15.40, -.32, -9.95, -13.03, -8, 4, -14],
    [16.60, -.59, -9.39, -12.64, 10, 4, -11],
    [17.39, -.65, -9.16, -12.20, 4, 10, -4],
    [18.58, -.61, -8.35, -11.05, -14, 21, 13],
    [19.65, -.23, -7.01, -9.34, -43, 19, 42],
    [20.64, .50, -6.05, -7.55, -77, 3, 55],
    [duration, .84, -5.50, -6.40, -96, -6, 62],
  ]),
];
export const beats = [[-3.68, .65, 3.04, 8.12, 13.65], [-2.95, 1.04, 3.66, 8.57, 12.9]];
const kicks = [
  smoothly([[-5.3, .22, .51], [-4.19, -.45, .12], [-3.28, .77, -.19], [-2.17, .38, .89], [-1.1, .72, .29], [0, .1, -.4], [1, 1, .82], [2.6, .74, 1.12], [3.8, -.49, .54], [5.3, .28, -.81], [6.6, .82, -.19], [7.5, .97, .53], [8.8, -.36, 1.05], [10.2, .19, .55], [11.72, .83, .42], [13.43, .86, -.13], [14.41, .32, .54], [15.4, 1.08, .53], [16.7, .58, -.10], [17.9, -.21, .78], [18.8, .54, 1.11], [19.85, .92, .41], [duration, .74, .83]]),
  smoothly([[-5.3, .61, .25], [-4.26, .75, -.15], [-3.13, -.38, .62], [-2.21, .57, .49], [-1.1, .24, -.16], [0, .7, .26], [.65, -.3, .18], [1.55, 1, .89], [3.22, -.4, .2], [4.38, .97, -.20], [5.7, .05, .8], [7, -.62, .94], [8.1, .56, -.38], [9.22, .6, 1], [10.37, .32, .61], [12.14, .21, .90], [13.4, -.32, .37], [14.40, .63, .25], [15.4, .75, 1.06], [16.4, .91, .26], [17.52, .14, -.11], [18.68, -.21, .89], [19.72, .69, .37], [duration, 1.05, 1.18]]),
];

// The wrists turn together as he catches up. Offset from the midpoint
// between their hips, slope and depth of the fingers, roll of her palm.
// These marks put the grip within both of their bent arms.
const joining = smoothly([
  [3.90, -.170, .406, -.101, -.56, .10, 31],
  [4.55, -.083, .389, -.107, -.47, .11, 34],
  [5.10, -.020, .361, -.095, -.39, .09, 30],
  [5.50, -.004, .346, -.064, -.36, .13, 33],
  [5.95, .000, .346, -.040, -.32, .15, 37],
  [6.30, -.004, .353, -.015, -.31, .17, 44],
  [6.72, -.012, .362, .015, -.32, .14, 61],
  [7.10, -.018, .386, .051, -.32, .11, 79],
  [7.50, -.036, .422, .133, -.31, .19, 93],
  [8.08, -.055, .498, .222, -.24, .28, 97],
]);

/** Their hands share a single point between the two suits. Her hand waits
 * open for his. He closes his first, and is last to let go. */
function offered(t, n, centre) {
  const [x, y, z, rise, depth, roll] = joining(t);
  const middle = plus(centre, [x, y, z]);
  const ahead = here(unit([1, rise, depth])), up = [0, 1, 0];
  const top = unit(plus(up, ahead, -dot(up, ahead)));
  const back = plus(scaled(top, Math.cos(rad*roll)), cross(ahead, top), Math.sin(rad*roll));
  const frame = [cross(back, ahead), back, ahead], fromHer = v => through(frame, v);
  const ready = n ? soft(t, 4.08, 5.18) : soft(t, 3.86, 5.04);
  const closes = soft(t, 5.11, n ? 5.42 : 5.59)*(1-soft(t, 6.77+.11*n, 7.28));
  const share = ready*(1-soft(t, 7.04+.06*n, 7.86+.22*n));
  // Peel the pads apart before the wrists roll back into the next
  // stroke. Move along the fingers as well as out of the opposite palm.
  const loose = .062*(1-soft(t, 4.64, 5.31))+.009*(1-soft(t, 5.30, 5.49));
  const open = soft(t, 6.84, 7.36), away = soft(t, 7.07, 7.61);
  // His little finger passes the outside of her thumb before either
  // can curl. On the way out it has to clear the same seam again.
  const clear = 1-soft(t, 5.32, 5.45)+soft(t, 6.85, 7.01);
  const grip = plus(fromHer(held.off), frame[0], -.008*clear);
  const from = plus(plus(grip, back, -loose-.079*open), ahead, .190*away);
  return {
    at:plus(here(middle), from, (n ? .5 : -.5)*sizes[0]),
    ahead:n ? fromHer(held.ahead) : ahead, back:n ? fromHer(held.back) : back,
    share, closes, opens:1.24, around:n ? held.his : held.hers,
  };
}

export function returningAt(after) {
  const t = risingBeat(after), poses = paths.map((path, n) => path(t+glideAt(after, n).lead)), [her, him] = poses;
  const centre = scaled(plus(her, him), .5);
  return both.map((who, n) => {
    const [x, y, z, yaw, pitch, bank] = poses[n];
    // His shoulders turn to her first. She looks up a fraction ahead
    // of him, still holding on until he has seen the light as well.
    const looks = soft(t, n ? 2.22 : 1.4, 3.60)*(1-soft(t, n ? 6.48 : 6.07, n ? 7.90 : 7.68));
    const turns = (paths[n](t+.23)[3]-yaw)*rad + (n ? -.18 : .095)*looks;
    const hand = offered(Math.min(8.08, Math.max(3.9, t)), n, centre);
    const turn = soft(t, 3.95, 5.90);
    const face = [n ? -.70-.09*turn : .40+.29*turn, n ? .51-.29*turn : -.50+.25*turn];
    const wake = soft(t, 7.6, 9.6)*(1-soft(t, 13.48, duration));
    const ahead = 1-soft(t, -1, .82);
    const head = [face[0]*looks+.26*wake,
      face[1]*looks+(.65+.16*Math.cos(t)+.20*wake+.13*ahead)*(1-looks)];
    if (!n && t < 1.42) {
      // Her head rises before she turns. On the way through the arch
      // we travel at eye height in the same frame as her helmet.
      const peer = soft(t, -4.8, -3.33)*(1-soft(t, .35, 1.42));
      head[0] += (.10+.11*Math.sin(1.46*t))*peer;
      head[1] += (.41+.46*soft(t, -2.92, -.06)-head[1])*peer;
    }
    const frame = turned(yaw*rad, pitch*rad, bank*rad).map(here);
    const watching = soft(t, 9.68+.33*n, 11.43+.41*n);
    if (watching) {
      const age = strokeTime(swimmerSeconds(after));
      const meeting = soft(age, 3.13, 5.90)*(1-soft(age, 6.7, 8.77));
      const light = mixed(larger(age), smaller(age), .44*meeting+.21*n);
      const to = unit(plus(here(light), here([x,y,z]), -1));
      const [a,b,c] = inFrame(frame, to);
      head[0] += watching*(Math.max(-.78, Math.min(.78, Math.atan2(a,c)-turns))-head[0]);
      head[1] += watching*(Math.max(-.57, Math.min(.86, Math.asin(b)-.07))-head[1]);
    }
    const legs = [0, 1].map(side => [kicks[n](t)[side], kicks[n](t-.20)[side]]);
    return swimmer({
      who, at:here([x, y, z]), frame,
      turns, head, legs, arches:.07, alive:.6,
      holds:{ belt:true, sweeps:strokesOnTheWayUp(t, n), [n ? 'cups' : 'clasp']:hand },
    }, begins+after);
  });
}

export const underThem = after => {
  const [a, b] = paths.map(path => path(risingBeat(after)));
  return scaled(plus(a, b), .5);
};
