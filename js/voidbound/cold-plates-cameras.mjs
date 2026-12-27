import { countAt, phrases, shutAt } from './cold-plates-clock.mjs';
import { into } from './frames.mjs';
import { viewFrom } from './orbit-camera.mjs';
import { inSky, lowerBy, raised, wayToStar, worldLies, worldRadius } from './orbit-view.mjs';
import { nightSunk } from './star-rise.mjs';

// The cameras of "Cold plates" that look at space with the game's engine, by the clock of the clip. A place in the picture is
// given in a frame of 1600 x 900 from the upper left. The small light of this clip always comes back to the same place: the
// Sun in the Captain's window, and in the end the light on the moon.
export const lightStands = [402, 153];

const clamp = x => Math.min(1, Math.max(0, x)), degrees = Math.PI/180;
/** From 0 to 1 with a soft start and a soft end: neither speed nor its change jumps. */
export const soft = (time, from, to) => { const t = clamp((time-from)/(to-from)); return t*t*t*(t*(6*t-15)+10); };
const dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0), unit = v => v.map(x => x/Math.hypot(...v));

/** The camera at FROM that has the direction WAY at the place [x, y] of its picture. */
export function aimed(from, way, [x, y], { focal = 1260, roll = 0 } = {}) {
  const wanted = unit([x-800, 450-y, focal]), goal = unit(way);
  let azimuth = Math.atan2(goal[0], goal[2]), rise = Math.asin(goal[1]);
  const at = (a, r) => viewFrom(from, [from[0]+Math.sin(a)*Math.cos(r), from[1]+Math.sin(r), from[2]+Math.cos(a)*Math.cos(r)], { focal, roll });
  for (let i = 0; i < 12; i++) {
    const seen = into(at(azimuth, rise).look, goal);
    // The picture is turned by ROLL, so the step has to be turned as well.
    const dx = seen[0]-wanted[0], dy = seen[1]-wanted[1], c = Math.cos(roll), s = Math.sin(roll);
    azimuth += (c*dx-s*dy)/Math.max(.2, Math.cos(rise));
    rise += s*dx+c*dy;
  }
  return at(azimuth, rise);
}
const ship = { raised, star:wayToStar(raised) }, fromSky = way => inSky(way, -raised);
/** The sky as the window of the bridge shows it. */
const wholeSky = { from:[0, 9000, 0], look:[1, 0, 0, ...[[0, 1, 0], [0, 0, 1]].flatMap(fromSky)], focal:1260 };

// Home stands low over the edge of the green world, far to the left of the star.
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))), discOf = Math.asin(worldRadius);
const homeAzimuth = -136*degrees, homeAt = rise => [Math.sin(homeAzimuth)*Math.cos(rise), Math.sin(rise), Math.cos(homeAzimuth)*Math.cos(rise)];
let edge = -.6;
for (let i = 0; i < 60; i++) edge += .5*(discOf-angle(homeAt(edge), worldLies));
const home = homeAt(edge+1.2*degrees);

/** The whole shell from outside. We stand far enough away to see all of it, and draw back slowly. */
export function wholeShell(time) {
  const s = time-phrases.shell, view = aimed([0, 9000, 0], ship.star, [800+70*soft(s, 0, 20), 430], { focal:4300*Math.exp(-.34*soft(s, 0, 20)-.55*soft(s, -9, 11)), roll:-.10 });
  return { scene:'shell', seconds:30+s, view:{ ...view, ...ship, home, homeShines:0, moonShows:0 } };
}

/** The sky in the Captain's window by night, as film/cold-plates-window.webp was made from it. The painter of the window adds the Sun. */
export const captainsWindow = time => ({ scene:'shell', seconds:40+.2*time, view:{ ...wholeSky, ...ship, homeShines:0, moonShows:0, sunk:nightSunk } });

/** The green world in the window. After the two hours of waiting she has gone on along her orbit: its edge lies lower, and the storm has wandered to the left. */
export const worldAt = time => time < phrases.waits ? {} : { left:lowerBy(.0058), wandered:[-2.0, 2.6] };
// First we stand near the one lit console, with the green world over it, and then we go back until the whole bridge lies before us. Both views are given as the painting
// of the bridge laid SIZE times as large, so that the place AT of it stands at TO. The console is 8.5 units of the room away, the chair 5.6.
const goesBack = [phrases.dawn-1, phrases.dawn+1], nearTheConsole = 1.2, consoleFar = 8.5, eyeOverPainting = [800, 492.8], ofPainting = 1672/1600;
const laid = (size, at, to) => ({ size, off:at.map((v, i) => to[i]-size*v) });
/** The part of the painting that we see, and how much nearer than its painter we stand. */
export function fromHerConsole(time) {
  const near = laid(1.45-.07*soft(time-phrases.console, 0, 9), [250, 640], [350, 670]), whole = laid(1.06-.06*soft(time-phrases.dawn, -5, 8), [980, 260], [980, 260]), back = soft(time, ...goesBack);
  // Around the one place that both views have at the same place of the picture, and by the same factor in the same time.
  const size = near.size*(whole.size/near.size)**back, share = (near.size-size)/(near.size-whole.size), closer = nearTheConsole*(1-back), grows = consoleFar/(consoleFar-closer);
  // From nearer everything is larger. We take that back for the console, so that only what is nearer than it shows it.
  const off = near.off.map((v, i) => v+(whole.off[i]-v)*share+size/grows*eyeOverPainting[i]*(grows-1));
  return { at:closer ? [0, 0, closer] : undefined, cut:[-off[0], -off[1], 1600].map(v => v*grows/size*ofPainting) };
}

/** The bridge under way. The green world is gone from the window. */
export const underWay = time => ({ scene:'bridge', seconds:74.3+.6*(time-phrases.architect), window:{ left:[0, 4, 3], calm:false } });
// While the order is given we go on over the empty chair of the Captain towards the ringed planet in the window. The part of the painting
// of the bridge that fills the picture, as left, top and width in its pixels.
const beforeTheOrder = [120, 0, 1540], afterTheOrder = [212, 30, 1180];
export function towardsThePlanet(time) {
  // Let the move crest with the swell, then coast through “Slow is fine”.
  const drift = (time-phrases.order)/(phrases.setsOut-phrases.order);
  const way = .45*drift+.55*soft(time, phrases.order, 2*phrases.push-phrases.order);
  const wide = beforeTheOrder[2]*(afterTheOrder[2]/beforeTheOrder[2])**way, share = (beforeTheOrder[2]-wide)/(beforeTheOrder[2]-afterTheOrder[2]);
  return [0, 1].map(i => beforeTheOrder[i]+(afterTheOrder[i]-beforeTheOrder[i])*share).concat(wide);
}
/** How much of the star's light reaches everything around it, 1 between the dims. In the deepest dim it is a tenth, for the sea, the ring and the hall alike. */
export const starlightAt = time => 1-.9*shutAt(time);
/** The star for the engine: how far its plates are shut, and how far its light has fallen. The engine counts in tones of the screen, which are a root of the light, and at 1 it takes half of them. */
export const lightAt = time => ({ plates:countAt(time), light:2*(1-starlightAt(time)**(1/2.2)) });
