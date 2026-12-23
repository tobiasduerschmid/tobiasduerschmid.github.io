import {grid, smoothstep} from '../../../solid.mjs';
import {groundAt} from './airlock.mjs';
import {seen, standing} from './floor.mjs';

const CELL = 24;                           // painted pixels; fine enough for a straight line to stay straight in space

/** Where the bar of the handle is, for a painted pixel on it: ahead, right and up. */
export function onHandle(painted, {end}, pixel) {
  return painted.beyond(pixel, painted.behind([end[0], pixel[1]], end[1])[0]);
}

/**
 * The upright planes a painted part lies on, in the trolley's own space. `side` is a plane along its side, so many
 * metres to the right. `end` is a plane across it, through a painted column of that side: [column, metres].
 * A part with both turns the corner there.
 */
function onPlanes(painted, {pixels: [left, top, right, bottom], side, end}) {
  const across = ([x, y]) => painted.beyond([x, y], painted.behind([end[0], y], end[1])[0]);
  const along = pixel => painted.behind(pixel, side);
  const flat = (from, to, place) => {
    const area = grid(Math.ceil((to - from) / CELL), Math.ceil((bottom - top) / CELL), (u, v) => [from + (to - from) * u, top + (bottom - top) * v]);
    return {triangles: area.triangles, points: area.points.map(pixel => ({pixel, place: place(pixel)}))};
  };
  if (!end) return [flat(left, right, along)];
  if (side === undefined) return [flat(left, right, across)];
  return [flat(left, end[0], across), flat(end[0], right, along)];
}

/** A loaded trolley: painted parts on planes in space, listed from back to front. `at` is the middle of its
 * painted rear axle. A part that `wears` cloth changes into it as the walker's arms uncover it. The end of
 * one that `narrows` was painted too broad, and shrinks to that share while she steps in front of it. */
export function createTrolley(cutouts, {at, heading, parts}) {
  const painted = standing(at, heading);
  const pieces = parts.flatMap(({look, wears, narrows = 1, ...part}) => onPlanes(painted, part).map(({points, triangles}) =>
    ({look, wears, narrows, edge: part.side, points, piece: cutouts.add({points: points.map(({pixel}) => pixel), triangles})})));
  return {
    /** `gone` is how many metres it has rolled. */
    move(stance, gone) {
      const settled = smoothstep(.05, 1.2, gone);
      for (const part of pieces) {
        const {points, piece, narrows, edge} = part;
        const breadth = 1 + (narrows - 1) * settled;
        const columns = [];
        points.forEach(({place: [forward, side, up]}, i) => {
          const [x, y, z] = stance.place(forward, breadth === 1 ? side : edge + (side - edge) * breadth, up);
          const [column, row, distance] = seen([x, y, z]);
          columns.push(column);
          piece.put(i, column, row, distance, groundAt([x, z]));
        });
        // A part is painted on one side only. Once we would see its back, it is hidden behind the rest.
        part.shows = columns.at(-1) > columns[0];
      }
    },
    draw(gone, options) {
      const worn = smoothstep(.1, .7, gone);
      for (const {look, wears, piece, shows} of pieces) {
        if (shows) cutouts.draw(piece, {...look, ...options, ...(wears && {dressed: worn})});
      }
    },
  };
}
