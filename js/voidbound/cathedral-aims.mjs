import { cross, dot, frames, mirrors, plus, rows, scaled, unit } from './cathedral-shape.mjs';
import { floats, moonAfter } from './light-hall-places.mjs';

// Seven mirrors lean another way than all others: they throw the light of the star at a moon. They are the same ones in the star's own shell and in the model of it in the hall.
//
// A mirror turns only around its axle, so it can throw light only into the plane that stands upright on the axle. Two frames of the shell have rails that run exactly alike and lie in one plane with the star: the
// model hangs in the hall so that the moon goes around in this plane.
const high = 169, low = 101, each = rows*rows;
const read = i => { const at = k => Array.from(mirrors.subarray(10*i+3*k, 10*i+3*k+3)), [tip, one, two] = [at(0), at(1), at(2)], middle = scaled(plus(plus(tip, one), two), 1/3), along = unit(plus(two, one, -1)); let out = unit(cross(along, plus(tip, scaled(plus(one, two), .5), -1))); if (dot(out, middle) < 0) out = scaled(out, -1); return { which:i, tip, one, two, middle, along, out, side:cross(out, along) }; };
const inHall = floats.shell.at, moon = counts => scaled(plus(moonAfter(counts), inHall, -1), 1/floats.shell.radius);

/** How the shell of the model hangs in the hall: the three axes of cathedral-shape.mjs there. */
export const hangs = (() => {
  // Its rail points across the plane of the moon's way, its upper frame to the upper right, and the lower one down.
  const across = unit(cross(moon(0), moon(6))), rail = read(high*each).along, up = unit(frames[high].middle), towards = [.78, .62, -.05], q = unit(plus(towards, across, -dot(towards, across)));
  const by = turn => { const mine = [up, scaled(rail, turn), cross(up, scaled(rail, turn))], its = [q, across, cross(q, across)]; return v => [0, 1, 2].map(k => its.reduce((sum, axis, i) => sum+axis[k]*dot(v, mine[i]), 0)); };
  const into = [1, -1].map(by).reduce((a, b) => b(frames[low].middle)[1] < a(frames[low].middle)[1] ? b : a);
  return [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(into);
})();
export const intoShell = v => hangs.map(axis => dot(axis, v)), intoHall = v => [0, 1, 2].map(k => hangs[0][k]*v[0]+hangs[1][k]*v[1]+hangs[2][k]*v[2]);

/** One mirror by its number, with its axle ALONG, the way OUT and the way from the axle to the side as it lies when shut. */
export const mirror = read;
/** How far a mirror has to turn around its axle to throw the light of the star to a PLACE, in radii of the shell. */
export function leanTo({ middle, along, out, side }, place) {
  const aside = cross(along, plus(unit(plus(place, middle, -1)), unit(middle), -1)), turn = Math.atan2(dot(aside, out), dot(aside, side));
  return turn < 0 ? turn+Math.PI : turn;
}
/** How far beside the place its light gets, in radians. */
export const misses = ({ middle, along }, place) => 2*Math.asin(Math.min(1, Math.abs(dot(along, unit(plus(unit(plus(place, middle, -1)), unit(middle), -1))))));
/** The seven, from above: four in the upper frame, one under the other, and three in the lower one. In each second row the one that can follow the moon best. */
export const seven = [[high, 4], [low, 3]].flatMap(([frame, many]) => {
  const all = Array.from({ length:each }, (_, i) => read(frame*each+i)), worst = one => Math.max(...[0, 1, 2, 3, 4, 5, 6].map(i => misses(one, intoShell(moon(i))))), aside = one => dot(one.middle, one.side), from = Math.min(...all.map(aside)), wide = Math.max(...all.map(aside))-from;
  return Array.from({ length:many }, (_, k) => { const wants = from+wide*(.03+.86*k/(many-1)); return all.filter(one => Math.abs(aside(one)-wants) < wide*.07).reduce((a, b) => worst(b) < worst(a) ? b : a); });
});
/** Where they lean after so many COUNTS of the star, for `aims` of cathedral.mjs. Between two counts the number may run on softly. */
export const aimsAfter = counts => { const place = intoShell(moon(counts)); return seven.map(one => [one.which, leanTo(one, place)]); };
