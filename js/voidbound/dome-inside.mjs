import { countAt } from './cold-plates-clock.mjs';
import { mirror } from './cathedral-aims.mjs';
import { arcs, cross, dot, mirrors, plus, roses, scaled, unit } from './cathedral-shape.mjs';
import { mirrorLong, sky } from './dome-places.mjs';

// The flight inside the shell of cathedral-shape.mjs, by the clock of the film: one shot without a stop. First we are low over one of the mirrors. It stands on edge towards the star, so the star stands half over its
// edge, and the other half is its mirror image. Then we go past its edge, where nearly nothing is left of it, and roll until it stands upright: the star on its one face, the night on the other. At last we look up
// to where all ribs of the dome meet, with the star as the fire on its floor. The flight outside is in two-skies-path.mjs.

/** When this shot begins and ends. */
export const inside = { from:35.65, to:67.24 };
const degrees = Math.PI/180, mixed = (a, b, k) => a.map((v, i) => v+(b[i]-v)*k), sum = (at, ...parts) => parts.reduce((all, [v, k]) => plus(all, v, k), at);
/** From 0 to 1, and it neither starts nor stops with a jerk. */
const eased = (from, to, t) => { const u = Math.min(1, Math.max(0, (t-from)/(to-from))); return u**4*(35-84*u+70*u*u-20*u**3); };
/** The same at one pace, which only comes and goes softly: as slow as it can be. */
const even = (from, to, t) => { const soft = .36*(to-from), gone = (a, b) => { const u = (t-a)/(b-a); return u <= 0 ? 0 : u >= 1 ? (b-a)/2+t-b : (b-a)*(u**6-3*u**5+2.5*u**4); }; return (gone(from, from+soft)-gone(to-soft, to))/(to-from-soft); };
// The vault under which we end: one of the ribs that run under the great circles, from a rose window on. ALONG counts degrees on it from that window, and ASIDE is out of its plane.
const vault = (() => { const [a, b] = arcs[30], [from, to] = 1 > 0 ? [roses[a], roses[b]] : [roses[b], roses[a]], beside = scaled(unit(cross(from, to)), -1), onward = unit(plus(to, from, -dot(to, from))); return { from, onward, beside }; })();
const under = (along, r, aside) => { const a = along*degrees; return plus(scaled(plus(scaled(vault.from, Math.cos(a)), vault.onward, Math.sin(a)), r), vault.beside, aside); };
// The mirror: near this place, one whose side on the rail looks to the star, so that its edge lies right across the picture.
const wanted = under(8, 1, .085);
const its = (() => {
  let which = 0, best = 9;
  for (let i=0; i<mirrors.length/10; i++) {
    const tip = mirrors.subarray(10*i, 10*i+3), one = mirrors.subarray(10*i+3, 10*i+6), two = mirrors.subarray(10*i+6, 10*i+9), far = Math.hypot(...wanted.map((v, k) => v-(tip[k]+one[k]+two[k])/3));
    if (far > Math.min(best, .06)) continue;
    // As it stands open, its tip points away from the star.
    const { side } = mirror(i); if (dot(side, plus([...tip], [...one], -1)) < 0) continue;
    best = far; which = i;
  }
  const { middle, along, out, side } = mirror(which), rail = dot(along, vault.onward) < 0 ? scaled(along, -1) : along;
  return { which, middle, rail, into:scaled(out, -1), over:side };
})();
// Around it there are none, so that it stands alone before the star. Only at first one sees those that lie in one plane with it, to its left and right.
const lonely = 4.6, around = Array.from({ length:mirrors.length/10 }, (_, i) => i).filter(i => i !== its.which && Math.hypot(...plus(mirror(i).middle, its.middle, -1)) < lonely*mirrorLong);
const inRow = around.filter(i => { const to = plus(mirror(i).middle, its.middle, -1); return Math.abs(dot(to, its.over)) < .12*mirrorLong && Math.abs(dot(to, its.into)) < .12*mirrorLong; }), others = around.filter(i => !inRow.includes(i));
/** A curve through POINTS, [time, numbers], as smooth as a bent ruler: nothing in it jumps, neither pace nor turn. */
function bentThrough(points) {
  const n = points.length, bends = points.map(([, v]) => v.map(() => 0)), h = points.slice(1).map(([t], i) => t-points[i][0]);
  points[0][1].forEach((_, c) => {
    // How strongly it is bent at each point, by the usual equations of such a curve, solved from the first to the last and back.
    const y = points.map(([, v]) => v[c]), up = [0], right = [0];
    for (let i=1; i<n-1; i++) {
      const below = 2*(h[i-1]+h[i])-h[i-1]*up[i-1];
      up[i] = h[i]/below;
      right[i] = (6*((y[i+1]-y[i])/h[i]-(y[i]-y[i-1])/h[i-1])-h[i-1]*right[i-1])/below;
    }
    for (let i=n-2; i>0; i--) bends[i][c] = right[i]-up[i]*bends[i+1][c];
  });
  return time => {
    let i = 0;
    while (i < n-2 && time > points[i+1][0]) i++;
    const [[from, a], [to, b]] = [points[i], points[i+1]], wide = to-from, k = (time-from)/wide, q = 1-k;
    return a.map((v, c) => q*v+k*b[c]+((q**3-q)*bends[i][c]+(k**3-k)*bends[i+1][c])*wide*wide/6);
  };
}

/** A place under the vault as `flight` counts. */
const beneath = place => [its.rail, its.over, its.into].map(axis => dot(axis, plus(place, its.middle, -1))/mirrorLong);
/** Where we are, in lengths of the mirror from its middle: along its rail, over its face, and in towards the star. */
const flight = bentThrough([
  [35.65, [0, .36, -.36]], [39.2, [0, .20, -.21]], [43.2, [0, .034, -.01]], [46.6, [0, .021, .055]], [50.6, [0, .019, .10]],
  // "But look at them from the side." Up from it, and around the end of its rail.
  [52.6, [.03, .06, .08]], [54.6, [.10, .15, -.03]], [56.6, [.18, .235, -.16]], [58.4, [.245, .180, -.255]], [60.2, [.215, .14, -.29]], [61.5, [.17, .10, -.27]], [63, [.62, .06, .10]],
  // And in between its neighbours, to where the ribs of the dome rise over us.
  [65.1, beneath(under(9.5, .925, .062))], [67.7, beneath(under(16, .876, .038))], [69.2, beneath(under(18.6, .872, .037))],
]);
/** Our mirror leans a little while we go around it. So the star stands on its one side and the night on the other. */
const leans = time => 90*degrees-35*degrees*even(50.8, 58.4, time)-43*degrees*even(58.7, 61.2, time);
/** Our mirror seen from its edge: a hair-fine line that burns. Its two ends in the picture, x and y from the middle, y up, and how near we are to that moment, 0 to 1. */
function edgeOf(eye, look, focal, turn) {
  const { middle, along, out, side } = mirror(its.which), way = plus(scaled(side, Math.cos(turn)), out, Math.sin(turn)), corners = [0, 3, 6].map(o => { const v = plus([...mirrors.subarray(10*its.which+o, 10*its.which+o+3)], middle, -1); return plus(plus(plus(middle, along, dot(v, along)*.985), way, dot(v, side)*.985), eye, -1); });
  // Its outline, as far as it lies before us.
  const outline = [0, 1, 2].flatMap(k => Array.from({ length:24 }, (_, i) => mixed(corners[k], corners[(k+1)%3], i/24))).flatMap(p => { const z = dot(p, look[2]), at = [focal*dot(p, look[0])/z, focal*dot(p, look[1])/z]; return z > .03*mirrorLong && Math.abs(at[0]) < 900 && Math.abs(at[1]) < 560 ? [at] : []; });
  if (outline.length < 2) return;
  const high = outline.reduce((a, b) => b[1] > a[1] ? b : a), low = outline.reduce((a, b) => b[1] < a[1] ? b : a), long = Math.hypot(high[0]-low[0], high[1]-low[1]);
  const wide = Math.max(...outline.map(p => Math.abs((high[0]-low[0])*(p[1]-low[1])-(high[1]-low[1])*(p[0]-low[0]))/Math.max(1, long))), strong = Math.exp(-((wide/15)**2));
  return strong > .01 ? { from:low, to:high, strong } : undefined;
}
// In here the star is the only lamp: our eye is set for what it lights, not for itself.
const look = { exposure:1.25, starGain:.42, nights:.8, flash:.12, shimmer:.4, glows:.4 };
export function insideAt(time) {
  const [along, flies, into] = flight(time);
  // For a good second we stay in the plane of our mirror and pass it as slowly as we can: it is a hair-fine line.
  const stays = eased(56.7, 57.9, time)*(1-eased(58.9, 60, time)), inPlane = -into/Math.tan(leans(time))+.006*(58.4-time), over = flies+(inPlane-flies)*stays;
  const eye = sum(its.middle, [its.rail, along*mirrorLong], [its.over, over*mirrorLong], [its.into, into*mirrorLong]);
  // The way to the star, and across it the one over the mirror and the one along the rib. We roll from this one to that one, and then look up.
  const star = scaled(unit(eye), -1), across = v => unit(plus(v, star, -dot(v, star))), high = across(vault.onward), level = across(its.over), quarter = Math.acos(dot(level, high));
  const rolls = quarter*even(50.6, 61.6, time), up = plus(scaled(level, Math.sin(quarter-rolls)), high, Math.sin(rolls));
  // Beside the edge we look along it.
  const beside = 24*degrees*even(52.8, 58.4, time)*(1-even(61, 66, time)), looksUp = 63*degrees*even(59.3, 69.4, time);
  let ahead = unit(plus(plus(scaled(star, Math.cos(looksUp)), high, Math.sin(looksUp)), level, -Math.tan(beside))), above = unit(plus(up, ahead, -dot(up, ahead)));
  // At first we look down on it a little.
  const down = 11*degrees*(1-even(36, 43.6, time)); if (down > 0) { const a = ahead, b = above; ahead = plus(scaled(a, Math.cos(down)), b, -Math.sin(down)); above = plus(scaled(b, Math.cos(down)), a, Math.sin(down)); }
  const right = cross(above, ahead), focal = 540+50*even(51, 60, time), view = [right, above, ahead];
  return { eye, look:view, focal, edge:edgeOf(eye, view, focal, leans(time)), shut:countAt(time), closest:.00006, sky, hides:time < 50 ? others : around, aim:[its.which, leans(time)], ...look,
    // Fine dust between us and the mirror as long as we hardly move, and a wide cloud of it that we fly through at the end.
    dust:[[.75*mirrorLong, 1-eased(60.6, 62.6, time)], [9*mirrorLong, .30+.70*eased(60, 63, time)]],
    // While we move, the spots of the star would run through the picture like flashes.
    ribs:1-.24*eased(61.6, 62.8, time)*(1-eased(65, 66.8, time)), grain:1-.52*eased(49.6, 51.6, time)+.20*eased(65.4, 67, time) };
}
