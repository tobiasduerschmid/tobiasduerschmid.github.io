// A single passage at the shelf. The marked plate enters Malik's carrier
// first, keeps the same rim on the way up, and goes into the case last.
import { soft } from '../cold-plates-cameras.mjs';
import { glide } from './glass-curves.mjs';
import { carrier, record, slots } from './glass-measures.mjs';
import { both } from './glass-dance.mjs';
import { gripGlass } from './glass-plate-hold.mjs';
import { begins, herBay, inBay, when } from './glass-scenes.mjs';
import { taken } from './glass-shelf.mjs';
import { turned } from './glass-suit-pose.mjs';
import { swimmer } from './glass-swim.mjs';
import { cross, inFrame, mixed, plus, unit } from './glass-vectors.mjs';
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
const rhythms = [[.00, 1.14], [1.94, 2.80], [3.55, 4.45], [5.21, 6.20], [6.94, 7.81], [8.56, 9.66]];
export const transfers = rhythms.map(([from, to], n) => ({
  ...cargo[n], loader:0, from:when.gathers+from,
  release:when.gathers+from+.755*(to-from), to:when.gathers+to,
}));
export const rackDepth = mouth-.605;
const rackX = -.870;

/** The one who steadies the frame drifts with the other. The frame is part of
 * the chest, so all the plates in it follow even the small roll of a breath. */
function receiving(time) {
  const after = time-begins, group = transfers;
  // The catches push the carrier down a little. The wearer steadies with
  // a slow sculling motion, then looks back over the shoulder at the latch.
  const settle = group.reduce((sum, { to }) =>
    sum+soft(after, to-.12, to+.17)*(1-soft(after, to+.17, to+.92)), 0);
  const glance = soft(after, group.at(-1).from, group.at(-1).to+.18);
  const drift = Math.sin(1.36*time), scull = Math.sin(.98*time);
  const at = here([rackX+.012*drift, row-.50+.009*Math.cos(1.55*time)-.012*settle, rackDepth+.39]);
  return swimmer({
    who:both[1], at, frame:upright, arms:[-.38+.12*drift, -.04+.30*scull+.15*settle], legs:[.36+.24*drift, .22-.13*scull],
    head:[-.54+.17*Math.cos(.92*time)-.44*glance, .29+.13*drift-.46*glance], holds:{ belt:true }, arches:0, alive:.43,
  }, time);
}

// A rigid pane leaves the shelf straight, catches a little light as it turns,
// then straightens over its own slot before it descends between the guides.
const aboveFrame = .36;
const guided = t => glide(t, .588, 1, .194, .160);
function onTheWay({ id, from, to }, after, target) {
  if (after >= to) return target;
  const first = id === taken.n;
  const source = first ? [...upright, here([-1.013, row+.034, rackDepth+.027])] : waiting[id];
  if (after <= from) return source;
  const t = (after-from)/(to-from), clear = glide(t, first ? 0 : .27, .687, .154, .191);
  const across = glide(t, 0, .706, .224, .224), down = guided(t);
  const [right, up, , end] = target, above = plus(end, up, aboveFrame);
  const raised = mixed(source[3], above, across);
  // Hold the depth of the groove until the trailing edge clears the comb.
  // With no such constraint a diagonal pull grazes the next plate.
  const forward = inFrame(upright, plus(above, source[3], -1))[2];
  const path = plus(raised, upright[2], forward*(clear-across));
  const sway = Math.sin(Math.PI*clear);
  const x = unit(plus(mixed(source[0], right, clear), upright[2], (first ? .136 : .117+.026*(id%3))*sway));
  const z = unit(cross(x, mixed(source[1], up, clear)));
  return [x, cross(z, x), z, mixed(path, end, down)];
}

// The guide takes the last few centimetres of travel. The grip opens
// while the fingers are above the preceding pane, never between panes.
function handAt(after, group, panes) {
  const grip = pane => ({ ...gripGlass(pane, 1, .102), share:1, opens:.245, closes:1, fixed:true });
  const active = group.find(one => after <= one.release);
  if (active && after >= active.from) return grip(panes[active.id]);
  const last = group.findLast(one => one.release < after);
  if (!last) {
    const hand = grip(panes[active.id]), reaches = soft(after, active.from-.18, active.from-.024);
    return { ...hand, at:plus(hand.at, upright[0], .062*(1-reaches)), closes:soft(after, active.from-.095, active.from) };
  }
  const [right, up, normal, centre] = panes[last.id];
  // Carry the glove's velocity into the release while the pane slides home.
  const span = last.to-last.from, tGrip = (last.release-last.from)/span;
  // Continue down at the same speed at the instant the fingers let go.
  // Ease to rest over a fraction of the insertion, matching speed
  // at both ends. The guides finish seating the plate.
  const t = (after-last.from)/span, brake = .142;
  const u = Math.min(1, (t-tGrip)/brake);
  const coast = brake*(u-u**3+.5*u**4);
  const lift = aboveFrame*(guided(t)-guided(tGrip+coast));
  const hand = grip([right, up, normal, plus(centre, up, lift)]);
  // Clear the edge sideways before bringing the open hand back. On
  // approach align with the groove before pinching the next plate.
  const out = glide(after, last.release, last.release+.211, .090, .106);
  // freeFingers already eases each knuckle at a different time.
  const opening = clamp((after-last.release)/.233);
  if (!active) {
    const free = soft(after, last.release+.085, last.to+.47);
    return { ...hand, closes:1-opening, relax:.74*free,
      at:plus(plus(hand.at, upright[0], .071*out), here([-.059, .067, -.179]), free) };
  }
  const next = grip(panes[active.id]), back = (after-last.release)/(active.from-last.release);
  const share = glide(back, .061, .921, .343, .330), arc = Math.sin(Math.PI*share);
  const open = out*(1-glide(after, active.from-.236, active.from-.006, .11, .118));
  return {
    ...hand, at:plus(mixed(hand.at, next.at, share), here([.071*open, .065*arc, -.072*arc])),
    ahead:unit(mixed(hand.ahead, next.ahead, share)), back:unit(mixed(hand.back, next.back, share)),
    relax:.65*soft(back, .06, .46)*(1-soft(back, .53, .86)),
    closes:1-opening+clamp(1+(after-active.from+.008)/.232),
  };
}

function loading(after, hand, follow, focus) {
  const time = begins+after, sway = Math.sin(time*1.55);
  // Follow the hand a little with the shoulder, keeping the elbow bent at both ends.
  const [x, y, z] = inFrame(upright, follow), depth = rackDepth;
  // As the hand crosses to the far comb, turn the shoulder and give the
  // elbow room in front of the chest. The nearer wrist leads the hips.
  const reach = clamp((-x-.518)/.883), along = z-depth+.10;
  // Rise back through the middle of the draw. Without this arc the pane
  // comes too close to the chest for a gloved wrist to keep its grip.
  const across = 4*reach*(1-reach), lift = y-row;
  const hips = [
    -1.04+.239*(x+1.01)-.058*reach-.071*across+.03*lift,
    row-.413+.029*reach+.080*across+.432*lift,
    depth-.341+.24*along-reach*(.131-.67*along)-.054*across+.189*lift,
  ];
  const pole = [.367-.504*reach+.162*across+1.97*lift, -1+.232*reach, -.798+.662*reach+.123*across-.865*lift];
  const cups = {
    at:here([-1.365, row-.32+.034*sway, depth-.146]), ahead:here([-.30, -.47, .81]), back:here([-.43, .90, .44]),
    share:1, opens:.8, closes:.45, around:'rim', pole:[-.25, -.98, -.72],
  };
  return swimmer({
    who:both[0], at:here(hips), frame:turned(-.26-.215*reach, .05, -.05).map(here), gaze:plus(focus, upright[2], .215),
    arms:[-.53+.14*sway, .04], legs:[.57+.23*sway, .28-.18*sway], holds:{ belt:true, cups, clasp:{ ...hand, pole } }, alive:.38,
  }, time);
}

/** Exactly one frame per pane at any time, including when the film is scrubbed
 * backwards. There is no second set of meshes hidden in a full backpack. */
export function gatheringAt(after) {
  const group = transfers;
  const receiver = receiving(begins+after), rack = stackOf(receiver);
  const seated = group.at(-1).to;
  // The strap has separate eased phases for rising, crossing and
  // closing. A linear clock gives each phase the full time it needs.
  receiver.unfastened = 1-clamp((after-seated-.023)/.493);
  const positions = t => {
    const frames = waiting.slice();
    for (const one of group) frames[one.id] = onTheWay(one, t, inCarrier(rack, one.slot));
    return frames;
  };
  const panes = positions(after), hand = handAt(after, group, panes);
  // Sample the path on both sides of this instant. The helmet anticipates
  // the turn and the heavier suit follows its average, without any history
  // that would make backward seeks or shutter samples change the pose.
  const offset = dt => handAt(after+dt, group, positions(after+dt)).at;
  // A symmetric five-tap average softens the shoulder turn without a
  // delay at the ends of the stroke. The eyes lead the next reach.
  const ahead = offset(.134), further = offset(.268);
  const near = mixed(offset(-.134), ahead, .5), far = mixed(offset(-.268), further, .5);
  const follow = mixed(mixed(hand.at, near, .54), far, .16);
  const focus = mixed(follow, mixed(ahead, further, .42), .41);
  const picker = loading(after, hand, follow, focus);
  return { panes, two:[picker, receiver] };
}
