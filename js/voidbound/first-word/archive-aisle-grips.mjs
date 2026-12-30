// The rail, the open sweep and the transition onto the marked edge.
// Offsets are in the cleft's frame. The left hand is under load
// during the pull, then the wrist leads the elbow on the recovery.
import { soft } from '../cold-plates-cameras.mjs';
import { turnGlove } from './archive-suit-frames.mjs';
import { bend, pin, wristAt } from './archive-grip.mjs';
import { glide, smoothly } from './glass-curves.mjs';
import { forms } from './glass-fingers.mjs';
import { gripGlass } from './glass-plate-hold.mjs';
import { herBay, inBay, when } from './glass-scenes.mjs';
import { inShelf } from './glass-shelf.mjs';
import { posts, pulls } from './glass-shelves-steps.mjs';
import { cross, mixed, plus, unit } from './glass-vectors.mjs';

const here = v => inBay(herBay, v);

// The bronze is slightly bowed. Each point lies on its centreline
// where the thumb passes under it. Calibrated for the padded glove.
const rail = [
  here([-1.41656, -17.58878, pulls[0].ahead]),
  here([-1.41818, -17.59124, pulls[1].ahead]),
  here([-1.42024, -17.58745, pulls[2].ahead]),
];
const railGrip = [
  [17.7, 17.4, 12.1, -1.5], [-11.8, 27.9, 24, -3.8],
  [13.3, 42.5, 29.9, -.2], [25.4, 43.4, 28, 1.4], [22.9, 37.2, 23, 1.3],
];
const along = here([-.59635, .40225, .69466]), back = here([.55919, .82904, 0]);
const atRail = at => plus(plus(at, along, -.0893), back, .04581);
const pullPole = here([0, -.45, -1]);
const strokes = [[.086, 1.25], [1.68, 3.25]];

function pull(t, arm, fingers) {
  const stroke = t < strokes[1][0] ? 0 : 1;
  const [start, finish] = strokes[stroke];
  const across = glide((t-start)/(finish-start), 0, 1, .362, .334);
  const lift = soft(t, start, start+.245)*(1-soft(t, finish-.26, finish));
  const opens = soft(t, start-.053, start+.155)*(1-soft(t, finish-.19, finish+.033));
  const free = soft(t, start+.066, start+.353)*(1-soft(t, finish-.35, finish-.063));
  const arc = 4*across*(1-across);
  const point = atRail(mixed(rail[stroke], rail[stroke+1], across));
  arm.arm[3] = pullPole;
  const at = plus(plus(point, back, .071*lift), here([.027, -.034, 0]), arc);
  pin(arm, fingers, { at, ahead:along, back, around:railGrip }, 1, 1, 1, 1.28*free);
  bend(fingers, forms.open, .90*opens);
}

// As the third pull ends, carry the hand clear of the bronze. Follow
// the row down once, arrive just outside the edge and turn the thumb in.
const lowerEdge = gripGlass([[1, 0, 0], [0, -1, 0], [0, 0, 1], inShelf].map(here), 1, .120);
const release = 3.94;
// Seconds from the cut, wrist x, y and z from the marked row, elbow direction.
const sweep = smoothly([
  [release, -1.3414, .533, -2.065, 0, -.45, -1],
  [4.25, -1.238, .56, -1.95, 0, -.37, -1],
  [4.66, -1.21, .413, -1.53, -.49, -.56, -.83],
  [5.14, -1.26, .268, -1.028, -.61, -.41, -.74],
  [5.72, -1.132, .286, -.62, -.84, -.36, -.40],
  [6.20, -1.178, .192, -.451, -.92, .11, -.38],
  [6.72, -1.271, .127, -.411, -.89, .41, -.31],
  [7.11, -1.254, .058, -.388, -.87, .35, -.41],
  [7.44, -1.235, -.015, -.251, -.82, .25, -.38],
  [7.78, -1.282, -.067, -.094, -.74, .41, -.41],
  [8, -1.339, -.069, -.09, -.74, .53, -.37],
], ['first', 'last']);
function approach(t, arm, fingers) {
  const [x, y, z, ...pole] = sweep(t);
  const out = soft(t, release+.055, release+.425);
  const reach = soft(t, 6.87, 8.0);
  const stick = soft(t, release, release+.14);
  const end = here([x, inShelf[1]+y, inShelf[2]+z]);
  const settle = soft(t, when.glove-when.swims-.69, when.glove-when.swims-.07);
  const lift = soft(t, release, release+.237)*(1-soft(t, release+.24, release+.60));
  arm.arm[3] = mixed(here(pole), arm.arm[3], settle);
  wristAt(arm, plus(mixed(atRail(rail[2]), end, stick), back, .041*lift));
  const [, elbow, wrist] = arm.arm;
  const fore = unit(plus(wrist, elbow, -1));
  const way = unit(mixed(along, fore, out));
  const ahead = unit(mixed(way, lowerEdge.ahead, reach));
  const neutral = unit(cross(plus(elbow, arm.arm[0], -1), fore));
  const open = mixed(back, neutral, .52*out);
  const knuckles = mixed(open, lowerEdge.back, reach);
  const right = unit(cross(knuckles, ahead));
  arm.hand.frame = [right, cross(ahead, right), ahead];
  bend(fingers, railGrip, 1-settle);
  bend(fingers, forms.open, .90*soft(t, release, release+.155)*(1-settle));
  bend(fingers, forms.loose, .67*soft(t, 4.95, 6.04)*(1-soft(t, 6.30, 7.72)));
}

export function atRailOrShelf(after, arm, fingers) {
  const t = after-when.swims;
  if (t < 0 || after > when.glove) return;
  if (t <= release) pull(t, arm, fingers);
  else approach(t, arm, fingers);
}

// Malik turns his palm outward first. Three fingertips bear against
// the upright, which sits too close to the glass to wrap a fist around.
const post = posts[0];
const brace = {
  at:here([1.32287, post.high-.00077, post.ahead-.10184]),
  back:here([-.6487, .5111, .5639]), ahead:here([.7168, .1615, .6783]),
  around:[
    [1, 5, 5, 5], [-3, 16.7, 8.9, 3], [-5.9, 11.84, 7.38, 2.03],
    [-4.45, 19.75, 10.91, -2.9], [-3.17, 23, 13, -5],
  ],
};
export function atPost(after, arm, fingers) {
  const t = after-post.from;
  const turn = soft(t, -1.04, .34)*(1-soft(t, 1.09, 2.11));
  if (!turn) return;
  const hold = glide(t, -.35, .375, .303, .33)*(1-glide(t, .89, 1.72, .292, .28));
  const touch = soft(t, -.46, .37)*(1-soft(t, .98, 1.62));
  const free = 4*hold*(1-hold);
  const { hand } = arm;
  wristAt(arm, plus(mixed(hand.origin, brace.at, hold), here([-.066, .017, 0]), free));
  const fore = unit(plus(arm.arm[2], arm.arm[1], -1));
  const toward = mixed(hand.frame[2], brace.ahead, touch);
  // Keep the glove square for the push. Relax the wrist only
  // after the fingers have cleared the bronze.
  const push = soft(t, .73, 1.04)*(1-soft(t, 1.08, 1.54));
  const ahead = unit(mixed(toward, fore, .64*free*(1-push)));
  hand.frame = turnGlove(hand.frame, brace, ahead, turn);
  bend(fingers, brace.around, soft(t, -.74, .27)*(1-soft(t, 1.12, 1.83)));
}
