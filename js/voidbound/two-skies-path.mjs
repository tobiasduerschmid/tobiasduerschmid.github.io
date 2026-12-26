import { countAt, phrases } from './cold-plates-clock.mjs';
import { one, placeOnNet, star, wayOnNet } from './net-places.mjs';
import { focal } from './two-skies-heavens.mjs';
import { horizon, tilt } from './two-skies-shaders.mjs';

// The flight over the mirrors, by the clock of the film: a dive from the whole ball to its net, low over it behind the probe, then up and out while we look down, until the whole ball lies
// under us with the star in it. There it counts, while the probe crosses it as a small light. Then we fly to her, see dome-outside.mjs.
// One shot without a stop. Lengths and directions are those of net-places.mjs.

const clamp = x => Math.min(1, Math.max(0, x)), mix = (a, b, k) => a+(b-a)*k;
const ease = (from, to, t) => { const u = clamp((t-from)/(to-from)); return u*u*u*(u*(6*u-15)+10); };
// The way covered by something whose pace rises like `ease` from FROM to TO.
const eased = (from, to, t) => { const u = clamp((t-from)/(to-from)); return (to-from)*(u**6-3*u**5+2.5*u**4)+Math.max(0, t-to); };
/** From 0 to 1 at one pace, which comes and goes softly, each in this SHARE of the time. */
const evenly = (from, to, share, t) => { const soft = share*(to-from); return (eased(from, from+soft, t)-eased(to-soft, to, t))/(to-from-soft); };
const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), scaled = (a, k) => a.map(v => v*k), dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** Two axes at right angles, turned by ANGLE from the first to the second. */
const turned = (a, b, angle) => [plus(scaled(a, Math.cos(angle)), b, Math.sin(angle)), plus(scaled(b, Math.cos(angle)), a, -Math.sin(angle))];

// --- Low over the net --------------------------------------------------------------------------------------------------
/** The moment that was drawn first and set the look, and where we are then. */
const first = { time:75, at:[1.46, 1, 12.2] };
const pace = .748, glides = t => first.at[2]+pace*(t-first.time);

// --- The dive ------------------------------------------------------------------------------------------------------------
// Straight down first, then the camera levels out like an aeroplane, and at LEVEL it is on its later way.
const dives = phrases.shell, level = 73.9, down = 88*Math.PI/180;
const pitchAt = t => down*(1-evenly(68.7, 72.1, .36, t));
/** How fast everything grows, as a share a second. The same for the shell from afar and for its plate from near. */
const rushing = (t, most) => most*ease(dives-.15, dives+2.2, t)*(1-ease(69, 72.4, t))+pace*ease(71.4, level, t), tick = 1/600;
/** Back from the end of the dive to its beginning: the height, and how far along the net. */
function falling(most) {
  const way = [[1, glides(level)]];
  for (let t=level; t>dives; t-=tick) {
    const [y, z] = way.at(-1), m = t-tick/2, runs = rushing(m, most)*tick, p = pitchAt(m);
    way.push([y*Math.exp(runs*Math.sin(p)), z-runs*y*Math.cos(p)]);
  }
  return way;
}
// At the cut the ball stands as large in the picture as the ship sees it. The fall has just the pace for that.
const atCut = { radius:405.5, middle:[819, 416.8] }, highAtCut = (Math.hypot(1, focal/atCut.radius)-1)/one;
const most = (() => { let [a, b] = [.5, 6]; for (let i=0; i<40; i++) { const m = (a+b)/2; if (falling(m).at(-1)[0] < highAtCut) a = m; else b = m; } return a; })(), rushes = t => rushing(t, most);
// And forth, how much larger everything gets.
const fall = falling(most), growth = [1];
for (let t=dives; t<level; t+=tick) growth.push(growth.at(-1)*Math.exp(rushes(t+tick/2)*tick));
const between = (list, at) => { const i = Math.min(list.length-2, Math.max(0, Math.floor(at))), k = clamp(at-i); return Array.isArray(list[0]) ? list[i].map((v, j) => mix(v, list[i+1][j], k)) : mix(list[i], list[i+1], k); };
/** How much larger than at the cut the shell stands before us, and how fast that grows. */
export const nearerAt = t => ({ times:between(growth, (t-dives)/tick), rate:rushes(t) });

// --- Up and out ----------------------------------------------------------------------------------------------------------
/** The camera's right, up and ahead when it looks DOWN so far from the way ahead over the plate, and is turned to the RIGHT. */
function looking(down_, right_) {
  const [ahead, up] = turned([0, 0, 1], [0, 1, 0], -down_), [forth, right] = turned(ahead, [1, 0, 0], right_);
  return [right, up, forth];
}
/**
 * How strongly the ball is curved for an eye so HIGH over it, see net-flight.mjs. Low over the net it is rolled out: there one looks over dozens of rows to a horizon that is nearly straight.
 * As we rise it takes its own shape, and as we fall it loses it.
 */
const flattest = 1/36, bendAt = high => flattest**(1-ease(Math.log(2.2), Math.log(75), Math.log(Math.max(.01, high))));
/** How far under the level the horizon lies for an eye so HIGH. */
const dipAt = high => Math.acos(1/(1+high*one*bendAt(high)));
// We rise straight up, and the lens sinks with the horizon, so that this stays where it is in the picture while the plain under it bends into a ball. First we grow away from the net by the same share
// in every moment, and from then on we rise at one pace.
const rises = { from:78.42, to:82.2, share:3.2, end:.86/one };
const heights = (() => {
  const climb = pace_ => { const all = [first.at[1]]; for (let t=rises.from; t<rises.to; t+=tick) { const h = all.at(-1), m = t+tick/2; all.push(h+tick*ease(rises.from, rises.from+1.1, m)*(1-ease(rises.to-1.5, rises.to, m))*((rises.share*h)**-3+pace_**-3)**(-1/3)); } return all; };
  let [a, b] = [5, 200];
  for (let i=0; i<40; i++) { const m = (a+b)/2; if (climb(m).at(-1) < rises.end) a = m; else b = m; }
  return climb(a);
})();
// Meanwhile we turn towards the Milky Way, which goes on under the level there.
const turnsTo = 12*Math.PI/180;
const heightAt = t => t <= rises.from ? first.at[1] : between(heights, (t-rises.from)/tick);
// Once we are there we glide on around the star, and a little away from it.
const glide = { from:80.8, to:83, turns:.032, rises:.010 };

// How far we have glided. It comes to rest as we set out towards the probe, see dome-outside.mjs.
const glided = [0];
for (let t=glide.from; t<92; t+=tick) glided.push(glided.at(-1)+tick*ease(glide.from, glide.to, t+tick/2)*(1-ease(84.2, 86, t+tick/2)));

function cameraAt(t) {
  if (t < level) {
    const [height, z] = between(fall, (level-t)/tick);
    return { eye:[first.at[0], height, z], axes:looking(pitchAt(t), 0) };
  }
  const high = heightAt(t), eye = [first.at[0], high, glides(t)-pace*eased(78.6, 80.4, t)], axes = looking(dipAt(high)-dipAt(first.at[1]), turnsTo*ease(78.6, 82.4, t)), later = t > glide.from ? between(glided, (t-glide.from)/tick) : 0;
  if (!later) return { eye, axes };
  // Around the star, over our own right, so that its edge stays where it is in the picture.
  const right = axes[0], around = v => { const along = scaled(right, dot(v, right)), aside = plus(v, along, -1); return plus(along, plus(scaled(aside, Math.cos(glide.turns*later)), cross(right, aside), Math.sin(glide.turns*later))); };
  return { eye:plus(star, around(plus(eye, star, -1)), 1+glide.rises*later), axes:axes.map(around) };
}

// --- When the net is shut ------------------------------------------------------------------------------------------------
/**
 * We travel in the dark, and the light breaks out when we rest. Whenever the camera moves fast all plates are shut, and the net is one dark mirror with hair-fine lines on it. So nothing in the picture can flicker, and all of
 * it is sharp. Each time it opens it does so in one moment everywhere, slowly and with weight: on the strongest accent of the music, towards the probe; over the whole ball just before it counts; and behind the probe at the
 * end. In between it closes on Sophia's word "close". Nothing of this belongs to the star's count, but after its fifth dim the ball stays shut. Each pair says when the plates close and when they open, each from when to when.
 */
export const darkness = [[[67.74, 67.9], [75.12, 76.55]], [[78.4, 78.66], [80.95, 81.88]], [[84.31, 84.46], [88.2, 89.5]]];
/** How far the plates are shut in these scenes, 0 to 1. */
export const shutOver = t => Math.max(countAt(t), ...darkness.map(([shuts, opens]) => ease(...shuts, t)*(1-ease(...opens, t))));

// --- The probe -----------------------------------------------------------------------------------------------------------
// Low over the mirrors she flies near before us, and one sees every part of her. When we rise she falls back over them to a point of light, by the same share in every moment.
const near = 5.3, far = 118, falls = [78.45, 81.4], seemsAt = t => near*(far/near)**evenly(...falls, .4, t);
// There she is farther away than she seems, and so much larger: then her image lies clear in the mirrors below her, and not far under the picture.
const largeAt = t => 1+11*(1-ease(...falls, t)), followsAt = t => seemsAt(t)*largeAt(t);
// From the axis of the lens, in the picture's units, y up: where she stands in the end.
const goal = [-144.4, -386.6], crosses = [79.2, 86.6];
const wayTo = ([x, y], { axes }) => plus(plus(axes[2], axes[0], x/focal), axes[1], y/focal);
/** Where she stands in the picture. */
function crossesAt(t) {
  const leads = [150, 62+170*ease(78.6, 80.8, t)], k = evenly(...crosses, .42, t);
  return leads.map((v, i) => mix(v, goal[i], k));
}
/** How much of the light in the gaps between the shut mirrors reaches her from below. */
export const webUnder = t => ease(70.6, 75, t)*(1-ease(75.6, 76.6, t));
function probeAt(t, camera, place) {
  // While we dive she flies on her way below, whatever we do. From then on she leads us.
  const free = t < level, follows = followsAt(t), [x, y] = place.map(v => v*follows/focal);
  return {
    at:free ? [first.at[0]+x, first.at[1]+y, glides(t)+follows] : plus(camera.eye, wayTo(place, camera), follows), axes:free ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : camera.axes,
    // While the net is shut no light comes up to her. When it opens it reaches her from below.
    size:largeAt(t), lit:t < 80 ? Math.max(1-shutOver(t), .75*webUnder(t)) : t < 84.5 ? 1 : 1-ease(84.5, 85.2, t), before:ease(88.4, 89.3, t), fromBelow:Math.max(ease(75.4, 76.7, t)*(1-ease(78.4, 78.66, t)), .55*webUnder(t)),
    turned:.032*(t-73)*(1-ease(77, 81, t))+.40*ease(77, 81, t)+.20*ease(85, 88.6, t), engines:1-.75*ease(87.4, 89.6, t)-.5*(1-ease(...falls, t)), pose:10.5+Math.max(0, t-85)*(1-Math.exp(-Math.max(0, t-85))),
  };
}
// Over the plain the horizon stands higher in the picture, so that all of her image is seen under it.
const highOver = t => 76*ease(70.6, 72.6, t)*(1-ease(78.5, 80.4, t));
const rolled = [Math.cos(tilt), Math.sin(tilt)], horizonAt = [0, 450-horizon];
// Where the axis of the lens meets the picture: at the cut the ball stands where the ship sees it, and over the net the horizon is as high as that of the plain in the first pictures.
const middleAtCut = (() => { const { eye, axes } = cameraAt(dives), to = plus(star, eye, -1), z = dot(to, axes[2]); return [atCut.middle[0]-800-focal*dot(to, axes[0])/z, 450-atCut.middle[1]-focal*dot(to, axes[1])/z]; })();
/** Where the ball stands in the picture while we fall, x and y from the upper left, and its radius. */
export function ballAt(t) {
  const { eye, look:[right, up, ahead], focal:lens, middle } = skiesAt(t), to = plus(star, eye, -1), z = dot(to, ahead), away = Math.hypot(...to)*one;
  return [800+middle[0]+lens*dot(to, right)/z, 450-middle[1]-lens*dot(to, up)/z, away > 1.0001 ? lens/Math.sqrt(away*away-1) : 1e4];
}
/** The movement of this moment for net-flight.mjs: the camera, how far the plates are shut, and the probe. How bright everything is then says net-mood.mjs. */
export function skiesAt(t) {
  const camera = cameraAt(t), { eye } = camera, place = crossesAt(t), probe = probeAt(t, camera, place), [right, up, ahead] = camera.axes, look = [plus(scaled(right, rolled[0]), up, rolled[1]), plus(scaled(up, rolled[0]), right, -rolled[1]), ahead];
  const high = Math.hypot(...plus(eye, star, -1))-1/one, settles = ease(dives+.4, 71.2, t);
  return {
    eye:placeOnNet(eye), look:look.map(wayOnNet), focal, middle:middleAtCut.map((v, i) => mix(v, horizonAt[i], settles)+(i ? highOver(t) : 0)), bend:bendAt(high), shut:shutOver(t), closest:Math.min(6, Math.max(.2, .1*eye[1])),
    probe:t > dives+1 ? { ...probe, at:placeOnNet(probe.at), axes:probe.axes.map(wayOnNet) } : undefined,
  };
}
