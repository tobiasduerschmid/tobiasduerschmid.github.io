import { record } from './glass-measures.mjs';
import { glide, smoothly } from './glass-curves.mjs';
import { sizes } from './glass-dance.mjs';
import { between as mixedForms, forms } from './glass-fingers.mjs';
import { grips, rimHeight, hisHands, joined, moments, signFalls } from './glass-light-steps.mjs';
import { atItsRim, bookAt, glassPinch } from './glass-plate-hold.mjs';
import { begins, flashAt, herBay, inBay, when } from './glass-scenes.mjs';
import { onUprights } from './glass-shelves-hands.mjs';
import { posts } from './glass-shelves-steps.mjs';
import { turned } from './glass-suit-pose.mjs';
import { dot, mixed, plus, scaled, through, unit } from './glass-vectors.mjs';
import { bayAt } from './hall-measures.mjs';

// The plate in the light of the star, and all hands around it, see glass-light-steps.mjs. The light goes straight through the glass, so whatever shall have the sign on it has to lie on the line from the star through the sign. The steps say on what it falls, and from
// that follows where she has to hold the plate. All hands are where the plate is, and not the other way round.

const degrees = Math.PI/180, inHall = place => inBay(herBay, place), origin = inHall([0, 0, 0]), wayInHall = way => plus(inHall(way), origin, -1), mostly = share => Math.min(1, Math.max(0, share));
/** The way to the star at a second: over bay 11, seven degrees beside the way out of her cleft, see toStar of archive-light.mjs. */
function toStar(after) {
  const around = bayAt(herBay+6)+7*degrees, rises = flashAt(Math.max(when.half, after)).rises*degrees;
  return [Math.cos(around)*Math.cos(rises), Math.sin(rises), Math.sin(around)*Math.cos(rises)];
}
/** Nobody holds anything still: with her breath and her pulse the plate goes some millimetres to and fro and turns by a degree. */
const sways = time => [.0042*Math.sin(1.30*time+.4), .0050*Math.sin(1.62*time+1.9)+.0012*Math.sin(5.1*time), .0036*Math.sin(1.05*time+3.0)], tilts = time => [1.0*Math.sin(1.18*time+2.2)+.35*Math.sin(2.9*time), .8*Math.sin(1.44*time+.9)];
// Her wrist raises the near edge, checks the light, then rests on
// Malik's “Hold still”. Turn about the etched mark so the ray can
// stay on its target while she angles the glass towards him.
// Seconds, yaw, change in elevation and roll in degrees.
const { half } = when;
const { beside, shifts, inHerPalm, moves, onHim, sees } = moments;
const feelForLight = smoothly([
  [half-.48, 0, 0, 0], [half+.14, -1.9, 1.1, 4.9],
  [half+.79, 2.3, -2.1, -2.4], [beside-.41, .6, 1.3, -3.5],
  [beside+.31, 0, 0, -.8], [shifts-.55, 0, 0, -.6],
  [shifts+.11, 2.1, 1.4, 4.8], [inHerPalm-.33, .5, -.6, -4.8],
  [inHerPalm+.36, -.6, -.1, -8.1], [moves-.26, 0, 0, -4.1],
  [moves+.23, 0, 0, 2.6], [onHim, 0, 0, -.72],
  [sees, 0, 0, 0],
], ['first', 'last']);
function inTheStarlight(after) {
  const [x, y, z, behind, aside, rises] = signFalls(after);
  const [turns, nods] = tilts(begins+after);
  const [yaw, lift, roll] = feelForLight(Math.max(half-.48, Math.min(after, sees)));
  const [right, up, front] = turned((aside+turns+yaw)*degrees, -(rises+nods+lift)*degrees, roll*degrees).map(wayInHall);
  return { right, up, front, middle:plus(plus(plus(inHall([x, y, z]), toStar(after), behind), up, -record.heading), wayInHall(sways(begins+after))) };
}
/** One plate that goes over into another one by a SHARE. */
export function plateBetween(one, other, share) {
  const [front, up] = ['front', 'up'].map(way => unit(mixed(one[way], other[way], share))), upright = unit(plus(up, front, -dot(up, front))), right = [1, 2, 0].map((a, i) => upright[a]*front[(a+1)%3]-upright[(a+1)%3]*front[a]);
  return { right, up:upright, front, middle:mixed(one.middle, other.middle, share) };
}
const between = (one, other, share) => ({ at:mixed(one.at, other.at, share), ahead:unit(mixed(one.ahead, other.ahead, share)), back:unit(mixed(one.back, other.back, share)) });

/** Her right hand at the side of the plate, all the time, and well up on it, so that it is over his head when the plate is before him. */
function herRight(plate) {
  const { at, ahead, back } = atItsRim(1, { ...plate, middle:plus(plate.middle, plate.up, rimHeight) });
  return { at, ahead, back, share:1, closes:1, around:glassPinch };
}
// The unbroken patch of fabric between the thumb and the finger
// pads, in glove axes. Use the same point to guide both hand and eye.
const fabric = [.012, -.031, .048];
export function underSign({ origin, frame }) {
  return plus(origin, through(frame, fabric));
}

// She catches the word below her fingers, with the heel of the glove
// facing the glass. Keep the centre on the ray as she rolls her palm up.
export function palmInLight(after) {
  // Ease into and out of the moving beam. With symmetric ramps
  // the glove still travels exactly with it between the two turns.
  const from = moments.inHerPalm-.40, to = moments.moves+.17, lead = .126;
  const light = from+(to-from)*glide(after, from-lead, to+lead, 2*lead, 2*lead);
  const centre = plus(inHall(signFalls(light)), toStar(after), .027);
  // Fingers extend into the aisle. The open side of the glove faces
  // up and back towards Sophia, within sight of both her and the star.
  const glove = turned(-46*degrees, -19*degrees, -157*degrees).map(wayInHall);
  return {
    ahead:glove[2], back:glove[1], at:plus(centre, through(glove, fabric), -1),
    elbow:wayInHall([.14, -.99, -.18]),
  };
}
const corner = 50*degrees;
/** Her left hand: at the lower left corner of the plate, from below, or open in the light behind it. It waits where the sign is going to fall, carries it over to him, and only there it lets it go. */
function herLeft(after, { right, up, front, middle }) {
  const [edge, inLight] = grips.left(after).map(mostly), share = Math.min(1, edge+inLight);
  if (share <= 0) return false;
  const palm = palmInLight(after);
  // The hand comes to the lower left corner from below, so it is turned by so much from the side of the plate towards its lower edge.
  const c = Math.cos(corner), s = Math.sin(corner), outwards = plus(scaled(right, c), up, s), holds = atItsRim(-1, { right:outwards, up:plus(scaled(up, c), right, -s), front, middle:plus(middle, outwards, -.034) });
  return { ...between(palm, holds, edge/share), share, closes:share, around:mixedForms(forms.bowl, holds.form, edge/share) };
}
/** Her left hand in his right one, palm in palm, the fingers down and ahead, as two go hand in hand: under the middle between their shoulders. */
function handInHand(after, her, him) {
  const [share, closes] = joined(after).map(mostly);
  if (share <= 0) return [];
  const shoulders = [plus(her.hips, her.trunk.left), plus(him.hips, him.trunk.shoulder)], out = wayInHall([0, 0, 1]), place = plus(plus(mixed(...shoulders, .5), [0, 1, 0], -.30), out, .16), toHer = unit(plus(plus(shoulders[0], shoulders[1], -1), [0, 1, 0], .10)), fingers = unit(plus(out, [0, 1, 0], -.75));
  return [1, -1].map((side, n) => ({ at:plus(plus(place, toHer, side*.033), fingers, -.080*sizes[n]), ahead:fingers, back:scaled(toHer, side), share, opens:.4*share*(1-closes), closes }));
}
/** His right hand on the top of her pack, around behind her, where it steadies both. */
function onHerPack(after, { hips, trunk:{ chest, from } }, him) {
  const [share] = hisHands.onHerPack(after).map(mostly), place = plus(plus(hips, from), through(chest, [.020, .470, -.215]), sizes[0]), back = unit(through(chest, [0, .92, -.38])), comes = plus(place, plus(him.hips, him.trunk.shoulder), -1), ahead = unit(plus(comes, back, -dot(comes, back)));
  return share > 0 && { at:plus(place, ahead, -.090), ahead, back, share, closes:.8*share, opens:.6*(1-share), around:'edge' };
}
/** His right arm as it shows her the shelves outside: long, past her, behind her shoulder. */
function hisPointing(after, { hips, trunk }) {
  // Until he sees them that hand is on her pack.
  if (after < moments.sees) return false;
  const [share] = hisHands.points(after).map(mostly), way = wayInHall(unit([.70, .70, -.08])), over = wayInHall([-.10, .95, .20]);
  return share > 0 && { at:plus(plus(hips, trunk.shoulder), way, .59), ahead:way, back:unit(plus(over, way, -dot(over, way))), share, closes:share, opens:0, around:'point' };
}

/** The PLATE at a second, as its ways to the right, up, and out of its front, and its middle, in the hall, and what the two hold, as `swimmer` takes it, for their bodies as glass-way-in.mjs has them. */
export function handsInTheLight(after, [her, him]) {
  const [book] = grips.book(after).map(mostly), lit = inTheStarlight(after), carried = bookAt(her.trunk.chest, plus(her.hips, her.trunk.from), sizes[0]), plate = plateBetween(lit, carried, book);
  const [hers, his] = handInHand(after, her, him), left = herLeft(after, plate) || hers, pack = onHerPack(after, her, him) || his, points = hisPointing(after, him);
  return {
    plate:[plate.right, plate.up, plate.front, plate.middle],
    holds:[{ clasp:herRight(plate), ...left && { cups:left } }, { ...onUprights(after, posts, him, inHall), ...(points || pack) && { clasp:points || pack } }],
  };
}
