import { soft } from '../cold-plates-cameras.mjs';
import { sizes } from './glass-dance.mjs';
import { aroundBar } from './glass-grips.mjs';
import { posts, pulls } from './glass-shelves-steps.mjs';
import { plus, through } from './glass-vectors.mjs';

// The hands of the two along the shelves: hers on the rail, and his on the uprights. Places and ways as somebody has them who looks out of her cleft; INHALL makes places of the hall of them.

/** The middle of the rail at her side, and how far the uprights are from the middle of the cleft, see `holds` in archive-shelf.mjs. */
const rail = { aside:-1.418, high:-17.59 }, uprights = 1.512;
/** Between two pulls the hand goes a little away from the rail. */
const lifts = .045;
/** Of a list of holds the one that lasts at a second or comes next, and the one before it. */
function around(holds, after) {
  const n = holds.findIndex(({ to }) => after <= to), next = holds[n < 0 ? holds.length-1 : n], last = holds[n-1];
  return { next, last, on:last ? soft(after, last.to, next.from) : 1 };
}
/** How far a hand is closed that HOLDS from a second to another one. */
const closed = (after, { from, to }) => soft(after, from-.32, from+.07)*(1-soft(after, to-.05, to+.32));
/** The hand of N on a SIDE around a bar at a PLACE that goes ALONG a way, for that BODY. Its elbow hangs outwards and down. */
function gripping(n, side, { hips, frame, trunk }, place, along, share, closes) {
  const shoulder = plus(hips, side < 0 ? trunk.left : trunk.shoulder), pole = through(frame, [.72*side, -.62, -.42]);
  return { ...aroundBar(side, sizes[n], place, along, shoulder, pole), share, closes, opens:.7*(1-closes), around:'bar' };
}
/** How far an arm has gone to a hold and not yet left it. */
const reached = (after, { from, to }) => soft(after, from-.7, from)*(1-soft(after, to, to+.7));

/** The hands of him with that BODY on the uprights of a LIST, as `cups` and `clasp`. */
export function onUprights(after, list, body, inHall) {
  const up = plus(inHall([0, 1, 0]), inHall([0, 0, 0]), -1), holds = {};
  for (const post of list) {
    const share = reached(after, post);
    if (share > 0) holds[post.side < 0 ? 'cups' : 'clasp'] = gripping(1, post.side, body, inHall([post.side*uprights, post.high, post.ahead]), up, share, closed(after, post));
  }
  return holds;
}
/** What both hold AFTER so many seconds, for `swimmer`: hers and his. BODIES are theirs, with hips and trunk in the hall. */
export function alongTheShelves(after, bodies, inHall) {
  const origin = inHall([0, 0, 0]), wayInHall = way => plus(inHall(way), origin, -1);
  
    const held = {}, his = {}, pull = around(pulls, after), pulling = 1-soft(after, pulls.at(-1).to, pulls.at(-1).to+.9), slid = pull.last ? pull.last.ahead+(pull.next.ahead-pull.last.ahead)*pull.on : pull.next.ahead;
  if (pulling > 0) held.cups = gripping(0, -1, bodies[0], inHall([rail.aside+lifts*Math.sin(Math.PI*(pull.last ? pull.on : 1)), rail.high, slid]), wayInHall([0, 0, 1]), pulling, Math.max(...pulls.map(one => closed(after, one))));
  
    Object.assign(his, onUprights(after, posts, bodies[1], inHall));

  return [held, his];
}
