// A single passage at the shelf. The marked plate enters Malik's carrier
// first, keeps the same rim on the way up, and goes into the case last.
import { soft } from '../cold-plates-cameras.mjs';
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
  release:when.gathers+from+.804*(to-from), to:when.gathers+to,
}));
export const rackDepth = mouth-.605;
const rackX = -.83;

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
const guided = t => soft(t, .60, 1);
function onTheWay({ id, from, to }, after, target) {
  if (after >= to) return target;
  const first = id === taken.n;
  const source = first ? [...upright, here([-1.10, row+.042, rackDepth-.045])] : waiting[id];
  if (after <= from) return source;
  const t = (after-from)/(to-from), clear = soft(t, first ? 0 : .30, .72);
  const across = soft(t, 0, .732), down = guided(t);
  const [right, up, , end] = target, above = plus(end, up, aboveFrame);
  const raised = mixed(source[3], above, across);
  // Hold the depth of the groove until the trailing edge clears the comb.
  // With no such constraint a diagonal pull grazes the next plate.
  const forward = inFrame(upright, plus(above, source[3], -1))[2];
  const path = plus(raised, upright[2], forward*(clear-across));
  const sway = Math.sin(Math.PI*clear);
  const x = unit(plus(mixed(source[0], right, clear), upright[2], (first ? .18 : .27+.077*(id%3))*sway));
  const z = unit(cross(x, mixed(source[1], up, clear)));
  return [x, cross(z, x), z, mixed(path, end, down)];
}

// The guide takes the last few centimetres of travel. The grip opens
// while the fingers are above the preceding pane, never between panes.
function handAt(after, group, panes) {
  const grip = pane => ({ ...gripGlass(pane, 1, .102), share:1, opens:.9, closes:1 });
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
  const braking = .034, coast = braking*(1-Math.exp(-(after-last.release)/(braking*span)));
  const lift = aboveFrame*(guided((after-last.from)/span)-guided(tGrip+coast));
  const hand = grip([right, up, normal, plus(centre, up, lift)]);
  // Clear the edge sideways before bringing the open hand back. On
  // approach align with the groove before pinching the next plate.
  const out = soft(after, last.release, last.release+.135);
  if (!active) {
    const free = soft(after, last.release+.115, last.to+.35);
    return { ...hand, closes:1-soft(after, last.release, last.release+.12), relax:free,
      at:plus(plus(hand.at, upright[0], .062*out), here([-.02, .092, -.165]), free) };
  }
  const next = grip(panes[active.id]), t = (after-last.release)/(active.from-last.release);
  const share = soft(t, .125, .84), back = Math.sin(Math.PI*share);
  const open = out*(1-soft(t, .84, .98));
  return {
    ...hand, at:plus(mixed(hand.at, next.at, share), here([.062*open, .127*back, -.115*back])),
    ahead:unit(mixed(hand.ahead, next.ahead, share)), back:unit(mixed(hand.back, next.back, share)),
    relax:soft(t, .06, .39)*(1-soft(t, .63, .88)),
    closes:1-soft(t, 0, .13)+soft(t, .825, .99),
  };
}

function loading(after, hand, follow, focus) {
  const time = begins+after, sway = Math.sin(time*1.55);
  // Follow the hand a little with the shoulder, keeping the elbow bent at both ends.
  const [x, y, z] = inFrame(upright, follow), depth = rackDepth;
  // As the hand crosses to the far comb, turn the shoulder and give the
  // elbow room in front of the chest. The nearer wrist leads the hips.
  const reach = Math.min(1, Math.max(0, (-x-.518)/.883)), along = z-depth+.10;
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
  receiver.unfastened = 1-soft(after, seated+.18, seated+.45);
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
  const behind = offset(-.18), ahead = offset(.18);
  const follow = mixed(hand.at, mixed(behind, ahead, .5), .58);
  const focus = mixed(follow, ahead, .38);
  const picker = loading(after, hand, follow, focus);
  return { panes, two:[picker, receiver] };
}
