import { around, byHand, looking } from './archive-cameras.mjs';
import { glide, smoothly } from './glass-curves.mjs';
import { apparition, contact } from './glass-edit.mjs';
import { rackDepth } from './glass-gather.mjs';
import { stagedAt } from './archive-staging.mjs';
import { stackOf } from './glass-way-up.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { underThem } from './glass-return.mjs';
import { closerAt, herBay, inBay, onReturn, risingBeat, swimmerSeconds, when } from './glass-scenes.mjs';
import { cross, long, mixed, plus, scaled } from './glass-vectors.mjs';

// Seen from the aisle. The first shot begins with the page, then widens to
// show whose glove it is and where the glass goes. Looking down the guides
// at the end of each passage lets us count the six rims.
// Seconds, eye, aim, lens, aperture. Depth is measured from the row in use.
const placing = smoothly([
  [0, .19, -17.74, -.525, -1.023, -18.053, .026, 1645, .24],
  [.67, .313, -17.72, -.351, -1.026, -18.17, .01, 1255, .26],
  [1.43, .413, -17.71, -.27, -1.092, -18.214, 0, 1090, .28],
  [2.44, .503, -17.72, -.24, -1.10, -18.19, 0, 1165, .33],
  [3.60, .58, -17.74, -.184, -1.083, -18.225, 0, 1200, .38],
  [closerAt, .73, -17.80, -.079, -1.056, -18.24, 0, 1264, .42],
]);
const overTheFrame = smoothly([
  [closerAt, -.67, -17.10, -.30, -1.15, -18.16, 0, 886, .175],
  [7.9, -.55, -17.16, -.19, -1.195, -18.15, 0, 792, .17],
  [8.76, -.54, -17.20, -.16, -1.17, -18.15, 0, 818, .14],
  [9.55, -.571, -17.41, -.125, -.95, -18.34, 0, 1110, .12],
  [when.crosses-when.gathers, -.54, -17.70, -.165, -.89, -18.36, 0, 1370, .11],
]);
export function gatheringCamera(after) {
  const t = after-when.gathers, path = t < closerAt ? placing : overTheFrame;
  const [x, y, z, a, b, c, focal, aperture] = path(t);
  const depth = rackDepth;
  const from = inBay(herBay, [x, y, depth+z]), to = inBay(herBay, [a, b, depth+c]);
  return { ...byHand(looking(from, to, focal), after, .25), focus:long(plus(from, to, -1)), aperture };
}

const here = point => inBay(herBay, point);
function lens(from, to, focal, aperture, bank = 0) {
  const view = looking(from, to, focal);
  if (bank) {
    const [r, u, a] = [0, 3, 6].map(i => view.look.slice(i, i+3));
    const right = plus(scaled(r, Math.cos(bank)), u, Math.sin(bank));
    view.look = [...right, ...cross(a, right), ...a];
  }
  return { ...view, focus:long(plus(from, to, -1)), aperture };
}

// Continue across the six rims in exactly the same direction. As the view
// opens up a second loaded frame enters from the right, half a stroke back.
function sameEdges(after) {
  const { people:[{ pose }] } = stagedAt(after);
  const { at, axes:[back, up, right] } = stackOf(pose);
  const point = (x, y, z) => plus(plus(plus(at, right, x), up, y), back, z);
  const u = glide(after, when.crosses-.05, onReturn.inside+.08, .92, .78);
  const rim = point(-.026, .073, 0), aisle = plus(at, here([.51, .12, .12]));
  const near = lens(point(.331, .716, .176), rim, 1370, .12);
  const wide = lens(plus(at, here([.48, .70, -1.98])), aisle, 836, .19);
  // Swing in an arc of increasing radius, keeping the rim in sight.
  const view = around(near, wide, rim, aisle, u);
  return { ...view, focus:long(plus(mixed(rim, aisle, u), view.from, -1)), aperture:.12+.07*u };
}

// One descending arc. Find the two against the drop and let their
// turn bring the space between their gloves to the centre of the lens.
const acrossTheGap = smoothly([
  [.65, -.72, 3.52, 1.64, -.24, .13, -.48, 632, .12],
  [1.80, -.59, 3.81, 2.65, -.15, .12, -.32, 727, .13],
  [3.12, -.14, 2.32, 3.80, -.04, .17, -.04, 961, .19],
  [4.25, .12, 1.19, 3.14, 0, .29, .02, 1110, .24],
  [5.0, .18, .72, 2.52, .02, .35, .01, 1170, .22],
]);
const palms = smoothly([
  [4.89, -.37, .18, 1.19, -.03, .35, -.04, 1840, .29],
  [5.75, -.26, .15, 1.11, -.01, .35, -.05, 1880, .30],
  [7, -.13, .11, 1.09, -.02, .37, .03, 1870, .29],
]);
function listening(after) {
  const { people:[{ pose }] } = stagedAt(after);
  const u = soft(after, onReturn.sees-.6, onReturn.opens+.67), head = pose.trunk.slice(6);
  // Follow the glance. Leave room along the direction she looks,
  // gradually losing the shoulders and the grid behind her.
  const push = soft(after, onReturn.sees+.6, onReturn.opens+.64);
  const from = plus(head, here([.19-.46*u+.066*push, .24+.05*u-.092*push, 1.17+.23*u-.39*push]));
  const to = plus(head, here([-.126+.015*u, -.054+.033*u, .015]));
  return lens(from, to, 1570+315*u+314*push, .38);
}

// Hold the wide views almost still. The shapes turn through different
// depths of the hall while the light on the vault stays fixed.
const reaches = smoothly([
  [apparition, 7.6, -12.94, -14.39, -3.25, -8.46, -10.55, 707, -.12],
  [12.72, 7.19, -12.61, -14.75, -3.06, -8.24, -10.27, 733, -.08],
  [15.40, 6.85, -12.1, -15.16, -2.70, -8.06, -9.83, 740, -.04],
]);
// Repeat the angle of the astronauts' hands in close-up. Hold the
// place between the two sets of fingers as the light comes together.
const inTheDust = smoothly([
  [4.2, 5.20, -7.89, -13.32, .63, -7.94, -9.73, 682, -.59],
  [4.84, 4.64, -7.94, -12.88, .41, -8.04, -9.81, 832, -.65],
  [contact, 3.45, -7.89, -12.18, .07, -7.75, -9.72, 1538, -.78],
  [7.21, 3.21, -7.82, -12.01, -.15, -7.72, -9.36, 1448, -.81],
]);
const skyward = smoothly([
  [0, -11.47, -11.68, -10.92, -.40, -6.6, -8.81, 802, .12],
  [2.5, -11.14, -11.42, -10.86, -.39, -6.31, -8.35, 796, .13],
  [6.1, -10.51, -11.32, -10.36, -.31, -5.79, -7.37, 748, .14],
]);
const slippingBy = smoothly([
  [.75, 2.93, -6.01, -10.84, .63, -5.12, -7.14, 1010, .065],
  [2.35, 2.11, -5.52, -8.50, .82, -4.68, -5.11, 965, .04],
  [4.55, .92, -5.34, -6.63, 1.1, -4.45, -3.5, 930, .01],
]);
function vault([x, y, z, a, b, c, focal, bank]) {
  return lens(here([x, y, z]), here([a, b, c]), focal, .053, bank);
}

export function returnCamera(after) {
  const t = risingBeat(after);
  if (after < onReturn.inside) return sameEdges(after);
  if (after >= onReturn.together) return vault(after < onReturn.beyond ? skyward(after-when.writes) : slippingBy(after-when.goes));
  if (after >= onReturn.answers) return vault(inTheDust(swimmerSeconds(after)));
  if (after >= onReturn.opens) return vault(reaches(t));
  if (after >= onReturn.sees) return listening(after);
  const path = after < onReturn.hands ? acrossTheGap : palms;
  const [x, y, z, a, b, c, focal, aperture] = path(t), middle = underThem(after);
  const point = delta => here(plus(middle, delta));
  return lens(point([x, y, z]), point([a, b, c]), focal, aperture, -.08*(1-soft(t, .65, 4.89)));
}
