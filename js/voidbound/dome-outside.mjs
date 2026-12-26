import { cross, dot, frames, level, plus, scaled, unit } from './cathedral-shape.mjs';
import { corner, inShell, intoShell, mirrorLong, placeInShell, placeOverPlain, plain, sky, wayOverPlain } from './dome-places.mjs';
import { wayInNet } from './net-places.mjs';
import { gentle } from './gentle-light.mjs';
import { shutOver, skiesAt } from './two-skies-path.mjs';

// The flight outside the shell of cathedral-shape.mjs, by the clock of the film: the dive between five great arches down to one of its frames, low over that plain behind the probe, up again between the arches, the
// ball that counts under us, and at last the flight to the probe. Up to there the camera is that of two-skies-path.mjs.

const degrees = Math.PI/180, mix = (a, b, k) => a+(b-a)*k, clamp = x => Math.min(1, Math.max(0, x)), ease = (from, to, t) => { const u = clamp((t-from)/(to-from)); return u*u*u*(u*(6*u-15)+10); };
/** From 0 to 1 at one pace, which comes and goes softly, each in this SHARE of the time. */
const evenly = (from, to, share, t) => { const soft = share*(to-from); return (ease2(from, from+soft, t)-ease2(to-soft, to, t))/(to-from-soft); };
/** The way that something has gone at a pace that rises from 0 to 1 between two moments. */
const ease2 = (from, to, t) => { const long = to-from, u = (t-from)/long; return u <= 0 ? 0 : u >= 1 ? long/2+t-to : long*(u**4*(u*(u-3)+2.5)); };
/** A direction between two others. */
const between = (a, b, k) => { const angle = Math.acos(Math.min(1, dot(a, b))); return angle < 1e-6 ? a : unit(plus(scaled(a, Math.sin((1-k)*angle)), b, Math.sin(k*angle))); };

// --- The flight to the probe -----------------------------------------------------------------------------------------------
// One sure move, towards her light. She grows by the same share in every moment, as if a lens came nearer, but we really come: so the mirrors behind her hold whole pictures, and she moves before them.
const comes = { from:84.7, to:89.1 };
// In the end she stands over the frame in which she has been before us since the count. So far from us, and the mirrors from us.
const near = { probe:.0190, mirrors:.052 }, goal = { frame:92, turns:.3, tilt:32*degrees, place:[-26, -84] };
const ends = (() => {
  const [a, b, c] = frames[goal.frame].corners, n = unit(cross(plus(b, a, -1), plus(c, a, -1))), up = scaled(n, Math.sign(dot(n, a))), middle = scaled(up, level*dot(a, up)), rail = unit(plus(c, b, -1));
  const line = unit(plus(middle, inShell(skiesAt(comes.from)).eye, -1)), along = plus(scaled(up, -Math.cos(goal.tilt)), rail, -Math.sin(goal.tilt)), way = between(line, along, goal.turns);
  return { way, at:plus(middle, way, near.probe-near.mirrors) };
})();
/** Where she is. As she crosses the ball she comes to her last place. */
const herPlace = t => { const flies = placeInShell(skiesAt(t).probe.at), k = ease(80.6, 84.9, t); return flies.map((v, i) => mix(v, ends.at[i], k)); };
/** The camera's axes, so that WAY stands at the place [x, y up] of the picture, from the axis of a lens FOCAL, and the picture is as upright as UP says. */
function sees(way, [x, y], focal, up) {
  let ahead = way;
  for (let i=0; i<16; i++) { const right = unit(cross(up, ahead)), high = cross(ahead, right); ahead = unit(plus(plus(scaled(way, Math.hypot(1, x/focal, y/focal)), right, -x/focal), high, -y/focal)); }
  const right = unit(cross(up, ahead));
  return [right, cross(ahead, right), ahead];
}
function flown(t, { eye, look, focal }, at) {
  const k = evenly(comes.from, comes.to, .36, t); if (!k) return { eye, look };
  const to = plus(at, eye, -1), far = Math.hypot(...to), z = dot(to, look[2]), place = [0, 1].map(i => focal*dot(to, look[i])/z);
  // While we hold we go slowly on around her, so that one sees how far below her the mirrors are.
  const drifts = 1.5*degrees*(t-comes.to+2.2)*ease(comes.to-2.2, comes.to, t), last = plus(scaled(ends.way, Math.cos(drifts)), unit(cross(ends.way, look[1])), Math.sin(drifts)), way = between(scaled(to, 1/far), last, k);
  return { eye:plus(at, way, -far*(near.probe*(1-.012*Math.max(0, t-comes.to))/far)**k), look:sees(way, place.map((v, i) => mix(v, goal.place[i], k)), focal, look[1]) };
}

// --- The lens ---------------------------------------------------------------------------------------------------------------
// A ball beside the middle of the picture is drawn out by a short lens. So whenever we see all of it we stand farther away, with a longer one, and it is as large as before: when we come from the ship, and while it counts.
const longer = t => 1+.914*(1-ease(67.8, 69.7, t))+1.0*counting(t), counting = t => ease(80, 82, t)*(1-ease(84.5, 87.4, t));
// While it counts the ball stands here in the picture, from the axis of the lens, and so much smaller than the flight of two-skies-path.mjs shows it: nearly all of it is seen.
const jewel = { at:[-30, -190], size:.74 };
/** The view through the lens of this moment. */
function throughLens({ eye, look }, focal, t) {
  const far = Math.hypot(...eye), times = longer(t), k = counting(t); if (times < 1.0001 || far < 1.0001) return { eye, look, focal };
  // And we stand right over the corner, for only from there one sees the round star free between the five great circles, as in the window of the bridge.
  const to = scaled(eye, -1), z = dot(to, look[2]), place = [0, 1].map(i => mix(focal*dot(to, look[i])/z, jewel.at[i], k)), over = between(scaled(eye, 1/far), corner, Math.max(1-ease(67.8, 69.5, t), k)), stands = scaled(over, Math.sqrt(1+(times/mix(1, jewel.size, k))**2*(far*far-1)));
  return { eye:stands, look:sees(scaled(over, -1), place, focal*times, look[1]), focal:focal*times };
}

// --- The mirrors -------------------------------------------------------------------------------------------------------------
/** How far the mirrors are shut. At rest they do not always stand wide open: low over the plain and before the probe they lean so that their inner sides show us the star, and their outer sides the night. */
export function shutAt(t) {
  const rests = t < 78.8 ? t < 70 ? 0 : .28 : t < 84.6 ? 0 : .30;
  return mix(rests, 1, shutOver(t));
}
// --- The wide field ----------------------------------------------------------------------------------------------------------
// Low over it the frame of the plain is so many times as wide as all others, and the arches stand small at its horizon. It widens when only mirrors are in the picture, and narrows in the dark as we rise: so a great arch
// comes up from the horizon and passes us.
const widest = 4, field = { from:[70.25, 71.3], to:[78.7, 80.3] };
// All mirrors of the field show the star as from the place on the plain under us. So together they show one round star, only cut by the gaps.
const below = (() => { const { eye } = inShell(skiesAt(74)); return plus(eye, plain.middle, plain.high-dot(eye, plain.middle)); })();
const grown = t => ease(...field.from, t)*(1-ease(...field.to, t)), wideAt = t => widest**grown(t);
/**
 * Whenever one can make out a gap between the shut mirrors, the light of the star shines through it. How strongly depends on how WIDE a mirror stands in the picture, in units of it: from afar the ball is black, and as we
 * come nearer a web of light grows in its frames. On the plain it swells a little until they open. Where its
 * lines run fast through the picture it is weaker, or it would flicker.
 */
const runs = t => Math.max(...[[68.9, 69.7, 71.3, 72.6], [78, 78.4, 79.8, 80.6], [85.9, 86.6, 88, 88.5]].map(([a, b, c, d]) => ease(a, b, t)*(1-ease(c, d, t))));
const webAt = (t, wide) => (2.5+.9*ease(71.5, 75.2, t))*(1-.72*runs(t))*ease(Math.log(13), Math.log(190), Math.log(wide));

/**
 * Low over the plain its rows run aslant to our way. If they ran straight across it, the openings between the mirrors would lie evenly to both sides of the star's middle, and together look like a face.
 * So everything else, we, the probe and the sky, is turned over the plain, around the place under us, while it is dark. In radians.
 */
const aslant = t => 34*degrees*ease(69.8, 71.6, t)*(1-ease(78.9, 81, t));
/** Turns a way around the upright of the plain. */
const turnedBy = angle => { const c = Math.cos(angle), s = Math.sin(angle), n = plain.middle; return v => plus(plus(scaled(v, c), cross(n, v), s), n, dot(n, v)*(1-c)); };
const skyTurned = turn => { const rows = [0, 1, 2].map(k => turn([sky[k], sky[3+k], sky[6+k]])); return [0, 1, 2].flatMap(i => rows.map(row => row[i])); };
/** What cathedral.mjs draws, and HER for probe-over.mjs. */
export function outsideAt(t) {
  const { probe, focal:short, middle } = skiesAt(t), camera = throughLens(inShell(skiesAt(t)), short, t), { focal } = camera, turn = turnedBy(aslant(t)), her = probe && herPlace(t), flies = probe ? flown(t, camera, her) : camera, turnPlace = p => plus(below, turn(plus(p, below, -1))), eye = turnPlace(flies.eye), look = flies.look.map(turn), at = her && turnPlace(her), shut = shutAt(t);
  // While we fall through the dark the arches stand out against more light of the night.
  const falls = ease(67.75, 68.3, t)*(1-ease(69.6, 70.8, t));
  // While the plates turn, the star's image runs over the plain, and all that is fine on it would flicker. So then one sees only the large bright and dark places, and the fine ones come in as it rests.
  const over = ease(75, 75.3, t)*(1-ease(76.25, 77, t))+ease(78.05, 78.36, t)*(1-ease(78.7, 78.9, t)), ball = ease(80.6, 80.9, t)*(1-ease(81.95, 82.3, t)), last = ease(88, 88.2, t)*(1-ease(89, 90, t)), travels = over+ball+.7*last;
  // With reduced flicker the star stays even and dimmer as long as mirrors turn before it.
  const calmed = gentle() ? Math.max(ease(74.7, 75.1, t)*(1-ease(78.9, 79.6, t)), Math.min(1, ball+last)) : 0;
  const low = ease(69, 70, t)*(1-ease(79, 80.6, t))+ease(87, 88, t), breaks = ease(88.4, 89.1, t)*(1-.6*ease(89.2, 90.4, t));
  const overPlain = axes => axes.map(wayOverPlain);
  return {
    eye, look, focal, middle, shut, sky:skyTurned(turn),
    // Near mirrors show the star themselves, so nothing is laid over them.
    flash:mix(1, .3, counting(t))*(1-low)*(1-ball), starGain:mix(mix(.74, .52, low), .62, travels)*mix(1, .5, calmed), patches:0, grain:(1.15-.37*over-.45*ball-.35*last)*mix(1, .35, calmed), glowing:.09+.08*breaks, hems:1+2*ease(87.8, 88.4, t), nights:mix(1, 1.15, low)+.65*counting(t)*ease(84.4, 85, t)+.75*falls, skyIn:.8-.5*counting(t)*ease(84.4, 84.8, t), cool:1.8+2.6*falls+11*counting(t)*shut, glows:mix(.5, 0, shutOver(t)), ember:mix(mix(1.6, .4, low), .12, ease(85.6, 86.8, t))*(1-.62*falls)*(1+3.5*counting(t)*shut),
    seams:ease(.93, 1, shut)*webAt(t, focal*mirrorLong/Math.max(.004, Math.hypot(...eye)-.986)),
    ...low > 0 && t < 81 && { stretch:{ at:plain.middle, frame:plain.frame, by:wideAt(t), flat:8**grown(t), tall:3**grown(t), omits:{ arches:[15, 26, 27], roses:[10] }, oneStar:below } },
    her:probe && { eye:placeOverPlain(eye), look:overPlain(look), focal, middle, probe:{ ...probe, at:placeOverPlain(at), axes:overPlain(probe.axes.map(v => turn(intoShell(wayInNet(v))))) },
      // From afar she is a point of light, and no mirror shows her.
      inShell:at, reach:t > 70.4 && t < 79.8 || t > 87.4 ? .0046*probe.size : 0 },
  };
}
