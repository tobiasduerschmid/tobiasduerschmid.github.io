// The two bodies at the shelf. Times are on the same clock as the
// handoffs. Use the contacts as cues, leaving each joint its own timing.
import { soft } from '../cold-plates-cameras.mjs';
import { closeAfter } from './glass-retainer.mjs';
import { smoothly } from './glass-curves.mjs';
import { both } from './glass-dance.mjs';
import { begins, herBay, inBay } from './glass-scenes.mjs';
import { turned } from './glass-suit-pose.mjs';
import { swimmer } from './glass-swim.mjs';
import { inFrame, mixed, plus } from './glass-vectors.mjs';

const here = p => inBay(herBay, p);
const upright = turned(0).map(here);

// Malik eases back towards the shelf as the empty frame fills. The
// right hand sculls once to check his drift, then opens for the turn.
// Metres from the working row, yaw, roll, right arm and head angles.
const brace = smoothly([
  [0, -.966, -.495, .389, -.034, .018, .05, -.67, .14],
  [1.31, -.985, -.483, .387, -.012, -.023, .22, -.92, -.06],
  [2.79, -.998, -.487, .38, .018, -.031, .13, -.65, -.09],
  [4.82, -1.011, -.49, .39, -.035, .008, -.22, -.42, .18],
  [6.56, -.984, -.485, .408, -.026, .032, -.37, -.57, .26],
  [8.48, -.996, -.499, .414, .022, .015, -.17, -.81, .13],
  [9.78, -.906, -.498, .393, .005, .004, .10, -.94, -.13],
  [10.55, -.859, -.493, .389, -.003, -.003, .16, -.67, .04],
]);

export function receive(time, transfers, bench) {
  const after = time-begins, t = after-transfers[0].from;
  const [x, y, z, yaw, bank, arm, look, nod] = brace(t);
  // Each slot takes a little of the incoming momentum. The first
  // plate is a surprise, after that he knows when to brace.
  const settle = transfers.reduce((sum, { to, slot }) => sum+(slot ? .007 : .014)*
    soft(after, to-.13, to+.18)*(1-soft(after, to+.18, to+.95)), 0);
  const pose = swimmer({
    who:both[1], at:plus(bench, here([x, y-settle, z])), frame:turned(yaw, 0, bank).map(here),
    arms:[-.46+.38*arm, arm], legs:[.44-.46*arm, .19+.5*arm],
    head:[look, nod], holds:{ belt:true, opens:[.16, .27+arm*.48] }, arches:0, alive:.35,
  }, time);
  pose.retainer = closeAfter(after-transfers.at(-1).to);
  return pose;
}

// Hips carry on drifting while the near shoulder turns back. She
// settles against the rail after the first pull, then moves in a little
// to reach the two furthest edges. Metres, yaw and shoulder twist.
const drift = smoothly([
  [0, -1.073, -.304, -.481, -.315, -.10],
  [.89, -1.045, -.338, -.458, -.286, .055],
  [1.88, -1.158, -.319, -.525, -.438, -.174],
  [2.76, -1.074, -.328, -.473, -.335, .038],
  [3.59, -1.159, -.315, -.506, -.381, -.142],
  [4.36, -1.093, -.337, -.441, -.36, .036],
  [5.17, -1.182, -.305, -.479, -.42, -.162],
  [6.11, -1.059, -.326, -.453, -.315, .066],
  [6.97, -1.161, -.300, -.420, -.428, -.182],
  [7.76, -1.079, -.340, -.429, -.352, .054],
  [8.51, -1.193, -.316, -.408, -.443, -.167],
  [9.55, -1.029, -.365, -.405, -.246, .074],
  [10.5, -.97, -.36, -.442, -.162, -.04],
]);

// The eyes lead. Watch the first catch, glance between the next
// two, then linger on the last slot to see the strap close.
const watch = smoothly([
  [0, -.083, -.309], [.76, .191, -.555], [1.05, .083, -.574],
  [1.69, -.390, -.298], [1.91, -.34, -.300], [2.5, .06, -.448],
  [2.91, .036, -.46], [3.34, -.234, -.318], [3.82, -.074, -.39],
  [4.25, .073, -.557], [4.98, -.366, -.298], [5.2, -.35, -.27],
  [5.89, .134, -.565], [6.14, .103, -.525], [6.65, -.22, -.348],
  [7.35, .024, -.528], [7.71, -.087, -.53], [8.25, -.433, -.269],
  [8.65, -.273, -.346], [9.26, .211, -.575], [9.86, .166, -.619],
  [10.48, .248, -.41],
]);

export function load(time, transfers, bench, hand) {
  const t = time-begins-transfers[0].from;
  const [x, lift] = inFrame(upright, plus(hand.at, bench, -1));
  const reach = Math.min(1, Math.max(0, (-x-.70)/.70));
  const arc = 4*reach*(1-reach);
  const [side, level, depth, yaw, turns] = drift(t);
  const [look, nod] = watch(t);
  const shifts = soft(t, .74, 9.12);
  const pole = [.367-.712*reach-.096*arc+1.97*lift, -1+.232*reach, -.798+.662*reach+.123*arc-.865*lift];
  // As the hand turns palm down she raises her elbow to follow.
  const elbow = mixed(pole, [1.44, -.96, -.31], hand.pressing ?? 0);
  // The free hand braces against the bronze stem until the last catch.
  const off = soft(t, 9.52, 10.67);
  const cups = {
    at:plus(bench, here([-1.4153+.077*off, -.174-.038*off, -.333-.106*off])),
    ahead:here([-.33, .012-.16*off, .95]), back:here([-.35, .92, .12]),
    share:1, opens:.72, closes:.41-.20*off, around:'rim', pole:[-.28, -.95, -.58],
  };
  return swimmer({
    who:both[0], at:plus(bench, here([side, level, depth])), frame:turned(yaw, .05, -.045).map(here),
    turns, tips:.2*turns, arches:.026, head:[look-yaw-turns, nod],
    arms:[-.53, .04], legs:[.67-.29*shifts, .26+.31*shifts],
    holds:{ belt:true, cups, clasp:{ ...hand, pole:elbow } }, alive:.36,
  }, time);
}
