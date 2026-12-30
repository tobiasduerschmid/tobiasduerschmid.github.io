// What one can do with cameras: have one look at a place, keep a place at the same point of its picture, and go over from one to another. A camera is { from, look, focal }: its place in metres, the three ways to its right, up and ahead as nine numbers, and its
// lens, in units of which the picture is 900 high.
import { levelAxes, towards } from './glass-scenes.mjs';
import { cross, dot, long, mixed, plus, scaled, unit } from './glass-vectors.mjs';

const degrees = Math.PI/180, mix = (a, b, share) => a+(b-a)*share;
/** A camera at a place that looks at another place, with the horizon level. */
export const looking = (from, to, focal) => { const [heading, rises] = towards(from, to); return { from, look:levelAxes(heading, rises).flat(), focal }; };
/** Three ways that were mixed from two cameras, once more at right angles to each other. */
export function upright(look) {
  const ahead = unit(look.slice(6)), right = unit(plus(look.slice(0, 3), ahead, -dot(look.slice(0, 3), ahead)));
  return [...right, ...cross(ahead, right), ...ahead];
}
/** From one camera to another one by a SHARE. */
export const over = (one, other, share) => share <= 0 ? one : share >= 1 ? other : { from:mixed(one.from, other.from, share), look:upright([0, 3, 6].flatMap(k => mixed(one.look.slice(k, k+3), other.look.slice(k, k+3), share))), focal:one.focal*(other.focal/one.focal)**share };
/** Where a POINT is in the picture of a camera: to the right and up, in units of which the picture is 900 high. */
function seenBy({ from, look, focal }, point) {
  const way = plus(point, from, -1), away = dot(way, look.slice(6));
  return [dot(way, look.slice(0, 3))/away*focal, dot(way, look.slice(3, 6))/away*focal];
}
/** How far the horizon of a camera is tilted. */
const tiltOf = look => Math.asin(look[1]/Math.hypot(look[6], look[8]));
/** The look of a camera that shall have a POINT at a place [x, y] of its picture. */
export function holding(point, [x, y], { from, focal, tilt }) {
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  let [heading, rises] = towards(from, point), look;
  for (let i = 0; i < 9; i++) {
    const [right, up, ahead] = levelAxes(heading, rises), [atX, atY] = seenBy({ from, focal, look:look = [...plus(scaled(right, c), up, s), ...plus(scaled(up, c), right, -s), ...ahead] }, point);
    heading += (atX-x)/focal/degrees;
    rises += (atY-y)/focal/degrees;
  }
  return look;
}
/**
 * From one camera to another one by a SHARE. The first one looks at the place HERE, the other one at THERE. In every moment they get smaller or larger by the same part, so our speed grows with the distance, and in our picture they go over from their place in
 * the one to that in the other.
 */
export function around(one, other, here, there_, share) {
  if (share <= 0 || share >= 1) return share <= 0 ? one : other;
  const place = mixed(here, there_, share), a = plus(one.from, here, -1), b = plus(other.from, there_, -1), [near, away] = [a, b].map(long), [ua, ub] = [scaled(a, 1/near), scaled(b, 1/away)], turn = Math.acos(Math.min(1, Math.max(-1, dot(ua, ub)))) || 1e-6;
  const way = plus(scaled(ua, Math.sin((1-share)*turn)/Math.sin(turn)), ub, Math.sin(share*turn)/Math.sin(turn)), from = plus(place, way, near*(away/near)**share), focal = one.focal*(other.focal/one.focal)**share;
  return { from, focal, look:holding(place, mixed(seenBy(one, here), seenBy(other, there_), share), { from, focal, tilt:mix(tiltOf(one.look), tiltOf(other.look), share) }) };
}
/** A camera around a PLACE: from which ANGLE of the hall it sees it, how many degrees UNDER it, how far AWAY, where the place stands in its picture, and its lens. */
export function beside(place, [angle, under, away, x, y, focal]) {
  const level = Math.cos(under*degrees), from = plus(place, [Math.cos(angle*degrees)*level, Math.sin(under*degrees), Math.sin(angle*degrees)*level], away);
  return { from, focal, look:holding(place, [x, y], { from, focal, tilt:0 }) };
}
/** A slow wandering between -1 and 1 that never comes back to where it was: three waves, the fastest of them one and a half seconds long. OWN makes each of them another. */
const wanders = (seconds, own) => .55*Math.sin(.83*seconds+1.7*own)+.30*Math.sin(1.91*seconds+4.1*own)+.15*Math.sin(4.3*seconds+2.3*own);
/** A camera has a weight and somebody guides it, so it never stands quite still and never goes quite evenly. MUCH is how much of this one sees: at 1 it is a tenth of a degree and four millimetres. */
export function byHand({ from, look, ...lens }, seconds, much) {
  const [right, up, ahead] = [0, 3, 6].map(k => look.slice(k, k+3)), [turns, rises, leans, aside, over_] = [.10*degrees, .08*degrees, .06*degrees, .004, .004].map((most, own) => much*most*wanders(seconds, own));
  return { ...lens, from:plus(plus(from, right, aside), up, over_), look:upright([...plus(plus(right, up, leans), ahead, -turns), ...up, ...plus(plus(ahead, right, turns), up, rises)]) };
}
