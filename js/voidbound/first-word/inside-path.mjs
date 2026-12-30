import { curve, looking, mixed, soft, towards } from './library-cameras.mjs';
import { back, middleOf, onBack } from './library-valley-places.mjs';
import { said } from './first-word-times.mjs';

// The way into the glass of the third monolith behind the wall and out of it again. We go to the stone, sink through its surface like a swimmer, and turn while we do, until its sheets of digits lie under
// us like storeys, and the surface with the swimmer over us. There we glide. Then we turn back, and rise backwards through the surface until the small pictures stand before us.
// Places are given as [along, up, into]: from the middle of the monolith to the right, from its foot upwards, and from its surface into the glass, in kilometres.

const degrees = Math.PI/180, dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
/** A place of the glass in the crater. */
const inCrater = ([along, up, into]) => { const [x, y, z] = onBack(middleOf(2)+along, up); return [x+into, y, z]; };
/** How a camera is turned, as four numbers, so that one can go evenly from one turn to another. ROWS are its ways right, up and back. */
function turnOf(rows) {
  const [a, b, c, d, e, f, g, h, i] = rows, all = [[1+a+e+i, f-h, g-c, b-d], [f-h, 1+a-e-i, b+d, g+c], [g-c, b+d, 1-a+e-i, f+h], [b-d, g+c, f+h, 1-a-e+i]], best = all.reduce((x, y, n) => y[n] > x[0] ? [y[n], y] : x, [-1])[1];
  return best.map(v => v/Math.hypot(...best));
}
/** Between two of them, on the shortest way and evenly. */
function between(p, q, way) {
  const cos = dot(p, q), to = cos < 0 ? q.map(v => -v) : q, angle = Math.acos(Math.min(1, Math.abs(cos)));
  return angle < 1e-5 ? p : p.map((v, i) => (Math.sin((1-way)*angle)*v+Math.sin(way*angle)*to[i])/Math.sin(angle));
}
const rowsOf = ([w, x, y, z]) => [1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y), 2*(x*y-w*z), 1-2*(x*x+z*z), 2*(y*z+w*x), 2*(x*z+w*y), 2*(y*z-w*x), 1-2*(x*x+y*y)];

/** So the camera lies between the storeys: the lines of digits run to one point on the right, and the depth is under us. ACROSS says how far it looks away from the lines, DOWN how far into the depth, or if it is less than 0 up to the surface, in degrees. */
function lying(across, down) {
  const a = across*degrees, d = down*degrees, [sinA, cosA, sinD, cosD] = [Math.sin(a), Math.cos(a), Math.sin(d), Math.cos(d)], ahead = [sinD, sinA*cosD, cosA*cosD], up = [-cosD, sinA*sinD, cosA*sinD];
  const right = [ahead[1]*up[2]-ahead[2]*up[1], ahead[2]*up[0]-ahead[0]*up[2], ahead[0]*up[1]-ahead[1]*up[0]];
  return turnOf([...right, ...up, ...ahead.map(v => -v)]);
}

let way;
function marks({ from, to }) {
  const glass = said('The inside is glass'), list = said('Then there has to be'), corners = said('The corners!');
  return {
    from:from.second, until:to.second,
    // Where we are.
    place:curve([
      [from.second, ...from.place], [glass-1.55, -.133, .497, -1.135], [glass-.80, -.136, .502, -.69], [glass-.25, -.141, .505, -.37], [glass+.35, -.151, .504, -.092], [glass+1.05, -.170, .495, .002],
      // Under the surface we sink on, until the swimmer lies over us and before us, and then we glide under her.
      [glass+1.9, -.215, .462, .062], [glass+2.7, -.268, .420, .122], [glass+3.6, -.290, .402, .149], [list-1.6, -.212, .470, .155], [list, -.168, .512, .154],
      [list+.9, -.112, .610, .142], [list+1.7, -.052, .765, .102], [list+2.5, -.004, .960, .042], [list+2.95, .006, 1.062, .002], [list+3.4, .002, 1.150, -.125], [list+4.0, -.016, 1.240, -.390], [to.second, ...to.place],
    ]),
    lies:time => soft(time, glass-1.2, glass+3.9)-soft(time, list-.3, corners-.05),
    // Inside we see more to both sides, as one does in a hall.
    wide:time => soft(time, glass-.6, glass+3)-soft(time, list-.1, corners-.2),
    surfaces:glass, rests:[glass+3, list],
  };
}
/** The camera between two rigs of the reading path, FROM the one before the dark stone TO the one before the small pictures: each has a `second`, a `place`, a `heading`, how far it `rises`, and the `focal` length. SWAY is how the hand moves. */
export function insideCamera(time, from, to, sway) {
  way ??= marks({ from, to });
  const place = way.place(time), on = soft(time, from.second, to.second), face = looking([0, 0, 0], towards(mixed(from.heading, to.heading, on)+sway[0], mixed(from.rises, to.rises, on)+sway[1]), 1).look;
  const float = Math.min(1, Math.max(0, (time-way.surfaces)/(way.rests[1]-way.surfaces))), look = rowsOf(between(turnOf(face), lying(mixed(36, 30, float), mixed(-9.5, -7, float)), way.lies(time)));
  return { eye:inCrater(place), inGlass:place, look, focal:mixed(from.focal, 790, way.wide(time)) };
}
/** How deep an EYE is in the glass. Outside it is less than 0. */
export const depthOf = eye => eye[0]-back.x;
