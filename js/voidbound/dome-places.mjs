import { cross, dot, frames, level, plus, scaled, unit } from './cathedral-shape.mjs';
import { one, placeInNet, wayInNet, wayOnNet } from './net-places.mjs';

// How the shell of cathedral-shape.mjs lies under the flight of two-skies-path.mjs: which of its frames is the plain, and which way it is turned there.
//
// The plain is a frame with its tip at a corner where five frames meet, and we look from the tip to the side across from it. Beyond that a great arch spans the horizon, with a rose window at each end, and as we rise
// we go up between the five arches around the corner and touch none. The rails of its mirrors run across our way. So when they open, their inner sides lean towards us and show us the star, which they could not if
// they stood along our way.

const without = (v, n) => unit(plus(v, n, -dot(v, n)));
/** So long a mirror is, in radii of the shell. */
export const mirrorLong = 1.107/56;
// So many mirrors before the middle of the frame we are over the plain, and at which place of the flight that is.
const before = 5.2, there = [2.45, 10.48];
const [up, ahead] = [placeInNet([there[0], 0, there[1]]), wayInNet(wayOnNet([0, 0, 1]))], middle = unit(plus(unit(up), ahead, before*mirrorLong));
/** The corner where five frames and five great circles stand around the star. */
export const corner = [0, Math.sin(Math.atan(.5)), Math.cos(Math.atan(.5))];
/** The frame, and the way in it from its tip to the side across. */
export const plain = (() => {
  // The corner beside the pole that lies over +Z. The rails lie nearly along the far side of two of its five frames. Of these it is the one whose mirrors show us their inner sides.
  const touches = ({ corners }) => corners.some(c => dot(c, corner) > .99999), toPole = without([0, 1, 0], corner);
  const all = frames.filter(touches).map(frame => { const way = without(frame.middle, corner), side = dot(cross(corner, toPole), way); return { frame, way, side, across:Math.abs(dot(way, toPole)) }; });
  const { frame } = all.filter(({ side }) => side < 0).reduce((a, b) => Math.abs(b.across-.309) < Math.abs(a.across-.309) ? b : a), normal = unit(cross(plus(frame.corners[1], frame.corners[0], -1), plus(frame.corners[2], frame.corners[0], -1)));
  const out = dot(normal, frame.middle) < 0 ? scaled(normal, -1) : normal;
  return { frame:frames.indexOf(frame), middle:out, way:without(scaled(corner, -1), out), high:level*dot(frame.corners[0], out) };
})();
const its = [middle, without(ahead, middle)], mine = [plain.middle, plain.way]; its.push(cross(...its)); mine.push(cross(...mine));
/** A direction of the net of net-places.mjs as one of the cathedral. */
export const intoShell = v => its.reduce((sum, axis, i) => plus(sum, mine[i], dot(axis, v)), [0, 0, 0]);
/** The sky of the clip for `sky` of cathedral.mjs. It is laid along the coordinates of net-places.mjs. */
export const sky = (() => { const [r, u, a] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => intoShell(wayInNet(wayOnNet(v)))); return [0, 1, 2].flatMap(i => [r[i], u[i], a[i]]); })();
// Low over the plain we are so much lower than the flight says, because a frame is flat and lies lower in its middle than the ball it belongs to.
const lower = .0044;
/** The camera of the flight, { eye, look }, in the cathedral. */
export function inShell({ eye, look }) {
  const place = placeInNet(eye), high = Math.hypot(...place)-1;
  return { eye:intoShell(scaled(place, 1-lower*Math.exp(-high/.03)/(1+high))), look:look.map(v => intoShell(wayInNet(v))) };
}
/** A place of the flight in the cathedral. */
export const placeInShell = place => inShell({ eye:place, look:[] }).eye;
// The plain with its own axes, for the probe and her image: X to the right, Y up from the mirrors, Z ahead, in the lengths of net-places.mjs.
const onPlain = scaled(plain.middle, plain.high), axes = [cross(plain.middle, plain.way), plain.middle, plain.way];
export const wayOverPlain = v => axes.map(axis => dot(axis, v)), placeOverPlain = p => wayOverPlain(plus(p, onPlain, -1)).map(v => v/one);
