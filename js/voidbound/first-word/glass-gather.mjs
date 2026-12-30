// A single passage at the shelf. The marked plate enters Malik's carrier
// first, keeps the same rim on the way up, and goes into the case last.
import { soft } from '../cold-plates-cameras.mjs';
import { glide } from './glass-curves.mjs';
import { carrier, record, slots } from './glass-measures.mjs';
import { receive, load } from './glass-loading.mjs';
import { fasten } from './glass-retainer.mjs';
import { gripGlass } from './glass-plate-hold.mjs';
import { begins, herBay, inBay, when } from './glass-scenes.mjs';
import { taken } from './glass-shelf.mjs';
import { turned } from './glass-suit-pose.mjs';
import { cross, inFrame, mixed, plus, through, unit } from './glass-vectors.mjs';
import { inCarrier, stackOf } from './glass-way-up.mjs';
import { cleft, plates, well } from './hall-measures.mjs';

const { capacity } = carrier;
const clamp = t => Math.min(1, Math.max(0, t));
const here = p => inBay(herBay, p);
const upright = turned(0).map(here);
const row = well.top-(taken.row+1)*plates.row+plates.board+record.tall/2;
const mouth = -well.radius-.1;
// Each group is between two stems of bronze. The free edge projects just past the rail.
export const shelfPitch = plates.every*plates.toPost/26;
const depths = [14, 13, 12, 11, 10, 24, 23, 22, 21, 20, 19].map(n => (n+.5)*shelfPitch);
export const reserved = along => Math.abs(along-(taken.inRow+.5)*plates.every) < .030 ||
  depths.some(depth => Math.abs(along-depth) < 1.01*shelfPitch);
export const waiting = depths.map(depth => [...upright, here([-cleft.half-.108, row, mouth-depth])]);

// The inventory includes the elapsed time across the match cut. Only
// Sophia's six transfers have screen time, hand poses and audible catches.
export const cargo = Array.from({ length:slots.many }, (_, n) => ({
  id:(n+taken.n)%slots.many, wearer:1-Math.floor(n/capacity), slot:n%capacity,
}));
export const marked = cargo.find(({ id }) => id === taken.n);
// Keep the catches on the recorded clicks. She checks the marked pane,
// gets quicker, then takes more care with the last narrow gap. The wrist
// changes height on the rim and the free corner trails it out of the comb.
// Start, seat, fraction over the slot, grip height (m), yaw, tilt (degrees).
const handling = [
  [0, 1.14, .54, .114, 15, -7],
  [1.88, 2.80, .605, .092, 6, -4],
  [3.355, 4.45, .572, .104, 9, -6],
  [5.23, 6.20, .61, .089, 4, -4],
  [6.825, 7.81, .585, .101, 4, -2],
  [8.555, 9.66, .545, .108, 11, -7],
];
// She can follow the glass farther into a slot with a high pinch.
// Let go on the straight part of the glide and coast clear of the lip.
const aboveFrame = .387;
const startDown = .112, accelerate = .216, slow = .172;
const guided = (t, over) => glide(t, over-startDown, 1, accelerate, slow);
function letGo(over, height) {
  const run = over-startDown+accelerate/2;
  const remaining = .219-1.37*(height-.089);
  const travel = (aboveFrame-remaining)/aboveFrame;
  return run+travel*(1-slow/2-run);
}
export const transfers = handling.map(([from, to, over, height, yaw, tilt], n) => ({
  ...cargo[n], loader:0, from:when.gathers+from, to:when.gathers+to, over, height, yaw, tilt,
  release:when.gathers+from+letGo(over, height)*(to-from),
}));
export const rackDepth = mouth-.605;
const bench = here([0, row, rackDepth]);
const markedStart = plus(bench, here([-1.142, .035, .049]));

/** The trailing edge stays in its groove for the first 26 cm. Once out,
 * let the leading corner lift, roll the pane level and start descending
 * while there is still room to turn above the carrier. */
function onTheWay({ id, from, to, over, yaw, tilt }, after, target) {
  if (after >= to) return target;
  const first = id === taken.n;
  if (!first && after <= from) return waiting[id];
  const start = first ? markedStart : waiting[id][3];
  const t = Math.max(0, (after-from)/(to-from)), down = guided(t, over);
  const across = glide(t, 0, over, .164, .199);
  const clear = first ? across : glide(t, .248, over+.018, .142, .158);
  const [right, up, , end] = target, above = plus(end, up, aboveFrame);
  const [x, y, z] = inFrame(upright, plus(above, start, -1));
  const lift = first ? across : .25*soft(t, 0, .305)+.75*soft(t, .212, over-.008);
  const arc = first ? 1-across : 4*clear*(1-clear);
  const path = plus(start, here([x*across, y*lift+.008*arc, z*clear]));
  const angle = arc*Math.PI/180;
  const axes = turned(-yaw*angle, 0, tilt*angle).map(here);
  const side = unit(mixed(axes[0], right, clear)), high = mixed(axes[1], up, clear);
  const normal = unit(cross(side, high));
  return [side, cross(normal, side), normal, mixed(path, end, down)];
}

// The guide takes the glass once the bottom edge is engaged. Open
// the grip while the fingers are still above the preceding pane.
function handAt(after, panes, rack, retainer) {
  const grip = (pane, { height }) => ({ ...gripGlass(pane, 1, height), share:1, opens:.245, closes:1, fixed:true });
  const active = transfers.find(one => after <= one.release);
  if (active && after >= active.from) return grip(panes[active.id], active);
  const last = transfers.findLast(one => one.release < after);
  if (!last) return grip(panes[active.id], active);
  const [right, up, normal, centre] = panes[last.id];
  const span = last.to-last.from, tGrip = (last.release-last.from)/span;
  // Continue down at the same speed at the instant the fingers let go.
  // Ease to rest over a fraction of the insertion, matching speed
  // at both ends. The guides finish seating the plate.
  const t = (after-last.from)/span, brake = .151;
  const u = Math.min(1, (t-tGrip)/brake);
  const coast = brake*(u-u**3+.5*u**4);
  const lift = aboveFrame*(guided(t, last.over)-guided(tGrip+coast, last.over));
  const hand = grip([right, up, normal, plus(centre, up, lift)], last);
  // Clear the edge sideways before bringing the open hand back. On
  // approach align with the groove before pinching the next plate.
  const elapsed = after-last.release;
  const out = glide(elapsed, 0, .207, .093, .101);
  const opening = clamp(elapsed/.252);
  // The padded little finger clears last on the way out and
  // touches first on the way back. Roll slightly onto the thumb.
  const closing = active ? clamp(1+(after-active.from+.006)/.227) : 0;
  const closes = 1-opening+closing;
  const pad = .00108*Math.sin(Math.PI*closes)**2;
  if (!active) {
    return fasten({ ...hand, closes, at:plus(hand.at, normal, pad) },
      rack, retainer, after-last.to, .044*glide(elapsed, 0, .147, .074, .067));
  }
  // Float the empty glove back closer to the ribs. Unroll the palm
  // early, returning thumb first, then feel for the lip before pulling.
  const next = grip(panes[active.id], active), back = elapsed/(active.from-last.release);
  const share = glide(back, .073, .914, .348, .325);
  const arc = 4*share*(1-share), rotate = soft(back, .042, .807);
  const open = out*(1-glide(after, active.from-.251, active.from-.004, .115, .121));
  const liftBack = .032+1.48*(last.height-.088);
  const fold = turned(.19*arc, (.12+liftBack)*arc, -(.12+2.4*liftBack)*arc);
  const toHand = axis => unit(through(upright, through(fold, inFrame(upright, axis))));
  return {
    ...hand, at:plus(mixed(hand.at, next.at, share), here([.073*open, liftBack*arc, pad-(.019+.38*liftBack)*arc])),
    ahead:toHand(mixed(hand.ahead, next.ahead, rotate)), back:toHand(mixed(hand.back, next.back, rotate)),
    relax:.63*soft(back, .06, .42)*(1-soft(back, .49, .86)),
    closes,
  };
}

/** Exactly one frame per pane at any time, including when the film is scrubbed
 * backwards. There is no second set of meshes hidden in a full backpack. */
export function gatheringAt(after) {
  const receiver = receive(begins+after, transfers, bench), rack = stackOf(receiver);
  const panes = waiting.slice();
  for (const one of transfers) panes[one.id] = onTheWay(one, after, inCarrier(rack, one.slot));
  const picker = load(begins+after, transfers, bench, handAt(after, panes, rack, receiver.retainer));
  return { panes, two:[picker, receiver] };
}
