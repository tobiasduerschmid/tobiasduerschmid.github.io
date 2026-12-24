import { glide } from './holo-cues.mjs';
import { herPlace } from './holo-model.mjs';

// The camera before the pilot's console. It stands in the space of the bridge, where the
// hologram turns slowly around its middle. Lengths on the film are parts of its height.

export const filmWide = 16/9;
const lens = 1.5, mix = (a, b, share) => a+(b-a)*share, blend = (a, b, share) => a.map((v, i) => mix(v, b[i], share));
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], minus = (a, b) => a.map((v, i) => v-b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = v => { const l = Math.hypot(...v); return v.map(x => x/l); };
/** V turned around the upright axis. */
const turned = ([x, y, z], a) => [x*Math.cos(a)+z*Math.sin(a), y, z*Math.cos(a)-x*Math.sin(a)];

/** Where the golden point stands on the film at the cut: the next shot has the bridge of the ship there. */
const last = [.44*filmWide, .52];
// Where the hologram hangs, how far away, and the lens: for a wide window, and for one that
// shows only the middle of the film.
const wide = { middle:[.735,.360], away:3.6, lens }, upright = { middle:[.885,.47], away:3.6, lens:1.10 };

// How near the camera comes to the ship.
const close = 0.765;
function pose(seconds, { middle, away, lens:focal }) {
  // Equal steps make the picture larger by equal shares, and bring the ship to its place on
  // the film at an even speed too.
  const near = glide(seconds), closer = (close/away)**near, turn = 1-(1-near)*closer, spin = .13-.022*seconds;
  const target = blend([0,-.05,0], turned(herPlace, spin), turn);
  const up = mix(.345, .5, near), aside = mix(-.03, .06, near);
  const back = [Math.cos(up)*Math.sin(aside), Math.sin(up), Math.cos(up)*Math.cos(aside)];
  const eye = target.map((v, i) => v+away*closer*back[i]), forward = back.map(v => -v), right = unit(cross(forward, [0,1,0]));
  return { eye, right, up:cross(right, forward), forward, spin, middle:blend(middle, last, near), lens:focal };
}

// The part of the plate that the first picture shows, in units of a plate 1672 wide.
const crop = { left:16, top:334, high:405 };
/** The part of the bridge that is copied: the camera sees no more of it than this. In the same units. */
export const region = { left:0, top:120, wide:900, high:640, plate:[1672,941] };
// How far behind the lens the window and the console are.
const planes = { console:4.55, outside:26 };

// The way from the film to the copied part of the bridge, for a flat picture at DISTANCE
// that the first camera saw straight on.
function wayTo(now, first, distance) {
  const moved = minus(now.eye, first.eye), rest = distance-dot(moved, first.forward);
  const columns = [[1,0,0],[0,1,0],[0,0,1]].map(([x, y, one]) => {
    const way = now.right.map((v, i) => v*(x-now.middle[0]*one)/now.lens-now.up[i]*(y-now.middle[1]*one)/now.lens+now.forward[i]*one);
    const depth = dot(way, first.forward);
    const across = dot(moved, first.right)*depth+dot(way, first.right)*rest, high = dot(moved, first.up)*depth+dot(way, first.up)*rest;
    const film = [first.middle[0]*depth+first.lens*across/distance, first.middle[1]*depth-first.lens*high/distance];
    // From the film to the plate, and to the part of it, which counts from below.
    const plate = [crop.left*depth+crop.high*film[0], crop.top*depth+crop.high*film[1]];
    return [(plate[0]-region.left*depth)/region.wide, ((region.top+region.high)*depth-plate[1])/region.high, depth];
  });
  return new Float32Array(columns.flat());
}

// The projector sits in the edge of the console, between its two screens.
const lampOnFilm = [.738,.597];
function lampFrom({ eye, right, up, forward, middle, lens:focal }) {
  const away = planes.console, x = (lampOnFilm[0]-middle[0])/focal*away, y = -(lampOnFilm[1]-middle[1])/focal*away;
  return eye.map((v, i) => v+right[i]*x+up[i]*y+forward[i]*away);
}

/** Whether a window stands upright, and shows only the middle of the film. SEEN is the share of its width that shows. */
export const isUpright = seen => seen < .8;
/** What the shaders need to know. SEEN is the share of the film's width that the window shows. */
export function cameraAt(seconds, seen) {
  const layout = isUpright(seen) ? upright : wide, now = pose(seconds, layout), first = pose(0, layout);
  const inside = v => turned(v, -now.spin), axes = [now.right, now.up, now.forward].map(inside);
  return {
    eye:inside(now.eye), axes, look:new Float32Array([0,1,2].flatMap(i => axes.map(v => v[i]))),
    gate:[...now.middle, now.lens, filmWide], lamp:inside(lampFrom(first)),
    toConsole:wayTo(now, first, planes.console), toWindow:wayTo(now, first, planes.outside),
  };
}
/** Where a place in the space of the hologram stands on the film. */
export function onFilm({ eye, axes, gate }, point) {
  const [x, y, z] = axes.map(axis => dot(axis, minus(point, eye)));
  return [gate[0]+gate[2]*x/z, gate[1]-gate[2]*y/z];
}
