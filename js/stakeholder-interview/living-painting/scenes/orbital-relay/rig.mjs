import {drift} from '../../motion.mjs';
import {add, apply, createViewpoint, cross, dot, grid, minus, rotation, smoothstep, unit} from '../../solid.mjs';
import {FACING, LONG, NEAR, RIM} from './model.mjs';

/**
 * How the relay is put together and how it moves. Painted parts keep their painted pixels and get a depth; the solar
 * arrays are flat boxes on their booms. At time zero everything stands exactly where it was painted. From there the
 * arrays follow the sun, the dish tracks its target, the small antenna nods, and the craft sways.
 */

// The lens that fits the painted horizon of Mars: 50 degrees across.
export const LENS = 4117.45;
export const view = createViewpoint([1920, 1080], LENS);
// The boom that carries both arrays recedes to the right.
const boomDepth = x => -.508 * (x - 1900);

const box = (left, top, right, bottom, columns, rows, place) => grid(columns, rows, (u, v) => {
  const x = left + (right - left) * u;
  const y = top + (bottom - top) * v;
  return {x, y, ...place(x, y)};
});

const PANEL_THICKNESS = 14;
// A panel's face is a little larger than the panel, so its edge can be drawn smoothly.
const PANEL_REACH = 1.03;

/**
 * An array: its yoke in painted pixels, and two panels. The panels are true rectangles, fitted to the painted corners
 * within about four pixels. `axis` runs along the boom, away from the craft; `width` lies across it. Panels are given
 * by where they begin and end along the boom, and by their two edges. `turn` is the way round that keeps both arrays
 * facing the same sun, since their booms point in opposite directions.
 */
function solarArray(joint, {hinge, axis, width, area, bearing, panels, edges, turn}) {
  const pivot = view.lift(...hinge, boomDepth(hinge[0]));
  const across = unit(cross(axis, width));
  const normal = across[2] > 0 ? across : across.map(value => -value);
  const depth = view.depthOnPlane(pivot, normal);
  const alongBoom = (x, y) => dot(minus(view.lift(x, y, depth(x, y)), pivot), axis);
  const array = {joint, pivot, axis, normal, turn};
  const seen = (space, rest) => {
    const [x, y] = view.look(space);
    return {x, y, z: space[2], ...rest};
  };
  const place = (along, down, back = 0) => add(pivot, [along, axis], [down, width], [-back, normal]);

  function face([from, to]) {
    return {name: 'panel', ...array, ...grid(8, 8, (u, v) => {
      const [x, y] = [u, v].map(t => (t - .5) * PANEL_REACH + .5);
      return seen(place(from + (to - from) * x, edges[0] + (edges[1] - edges[0]) * y), {face: [x, y]});
    })};
  }
  /** The two sides of the box that we can see: the lower one, and the end that is turned towards us. */
  function sides([from, to]) {
    const end = axis[2] > 0 ? to : from;
    const outwards = axis.map(value => value * Math.sign(axis[2]));
    return [
      {name: 'side-below', ...array, ...grid(8, 1, (u, v) =>
        seen(place(from + (to - from) * u, edges[1], v * PANEL_THICKNESS), {normal: width, face: [u, v]}))},
      {name: 'side-end', ...array, ...grid(8, 1, (u, v) =>
        seen(place(end, edges[0] + (edges[1] - edges[0]) * u, v * PANEL_THICKNESS), {normal: outwards, face: [u, v]}))},
    ];
  }
  return [
    {name: 'yoke', ...array, ...box(...area, 24, 12, (x, y) =>
      ({z: depth(x, y), hold: smoothstep(bearing[0], bearing[1], alongBoom(x, y))}))},
    ...panels.flatMap(panel => [...sides(panel), face(panel)]),
  ];
}

/** Which way an array's surface faces once it has turned this far with the sun. */
export const facing = ({axis, normal, turn}, sun) => apply(rotation(axis, turn * sun), normal);

/** A ribbon of painting along a line of points. */
function ribbon(line, reach, steps, across, depthAt) {
  const lengths = [0];
  for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = lengths.at(-1);
  return grid(across, steps, (u, v) => {
    const at = v * total;
    const i = Math.max(1, lengths.findIndex(length => length >= at - 1e-6));
    const t = (at - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    const [a, b] = [line[i - 1], line[i]];
    const direction = unit([b[0] - a[0], b[1] - a[1], 0]);
    const side = (u * 2 - 1) * reach;
    const x = a[0] + (b[0] - a[0]) * t - direction[1] * side;
    const y = a[1] + (b[1] - a[1]) * t + direction[0] * side;
    return {x, y, ...depthAt(v)};
  });
}

const CABLE = [[1972, 190], [1954, 216], [1939, 254], [1932, 288], [1924, 383], [1926, 450], [1934, 507], [1945, 555], [1957, 602], [1971, 650],
  [1988, 697], [2009, 742], [2038, 781], [2071, 811], [2104, 836], [2147, 862], [2199, 885], [2252, 904], [2300, 918], [2332, 925]];

/** The glow painted around the dish. It stands in the plane of the rim, from just inside it outwards. */
const rimGlow = grid(72, 4, (u, v) => {
  const angle = u * 2 * Math.PI;
  const out = RIM.radius * (.93 + .5 * v);
  const [x, y, z] = RIM.centre.map((value, i) => value + out * (Math.cos(angle) * LONG[i] + Math.sin(angle) * NEAR[i]));
  return {x, y, z};
});

/** Painted parts and solar panels, from back to front. The dish and the lower antenna are in model.mjs. */
export function createCraftParts() {
  const hump = (x, y) => 70 * Math.exp(-(((x - 1780) / 260) ** 2) - ((y - 850) / 300) ** 2);
  const feedDepth = x => RIM.centre[2] + (x - 2320) * FACING[2] / FACING[0];
  return [
    ...solarArray('left', {
      hinge: [1290, 791], axis: [-.593, -.0737, .8018], width: [.3422, .8783, .3338],
      area: [196, 336, 1366, 1016], bearing: [-48, 4], panels: [[41, 502], [540, 1004]], edges: [-193, 180], turn: -1,
    }),
    ...solarArray('right', {
      hinge: [2655, 981], axis: [.8813, .1205, -.4569], width: [.1426, .8541, .5002],
      area: [2588, 764, 3450, 1312], bearing: [-26, 14], panels: [[36, 505], [541, 1025]], edges: [-220, 213], turn: 1,
    }),
    {name: 'body', ...box(1250, 352, 2700, 1260, 14, 9, (x, y) => ({z: boomDepth(x) * .8 + hump(x, y)}))},
    {name: 'cable', joint: 'dish', ...ribbon(CABLE, 66, 26, 2, v => ({z: 380 - 500 * v, hold: 1 - smoothstep(.3, .92, v)}))},
    {name: 'rimGlow', joint: 'dish', ...rimGlow},
    {name: 'feedGlow', joint: 'dish', ...box(2360, 330, 2620, 620, 4, 4, x => ({z: feedDepth(x)}))},
  ];
}

/** One slow slew after another, each easing in and out like a geared drive. The first leaves the painted pose. */
function slews(time, targets, travel, rest) {
  const step = travel + rest;
  const number = Math.floor(time / step);
  const target = i => targets[i % targets.length];
  const t = Math.min(1, (time - number * step) / travel);
  const eased = t * t * t * (t * (t * 6 - 15) + 10);
  const from = number === 0 ? 0 : target(number - 1);
  return from + (target(number) - from) * eased;
}

const DEGREE = Math.PI / 180;
/** Time as the slow motions feel it: they gather speed over the first moments instead of starting with a jerk. */
const begun = time => time - 1.1 * (1 - Math.exp(-time / 1.1));
const sway = (time, seconds, size) => size * Math.sin(2 * Math.PI * begun(time) / seconds);

/** Every joint's angle in radians, and the craft's drift in pixels. All are zero at time zero, the painted pose. */
export function relayPose(time) {
  return {
    // The sun moves one way, and so do the arrays; once they have caught up they only creep.
    sun: .36 * DEGREE * begun(drift(time, {steady: 26, settle: 9})) + sway(time, 61, .7 * DEGREE),
    open: slews(time, [8.5, 1.5, 6, -2], 6.5, 1.6) * DEGREE,
    swing: slews(time, [3, -2, 2.5, -1], 7.2, .9) * DEGREE,
    antenna: sway(time, 13, 3.5 * DEGREE),
    yaw: sway(time, 41, 1.7 * DEGREE), pitch: sway(time, 29, 1 * DEGREE), roll: sway(time, 53, .8 * DEGREE),
    drift: [sway(time, 47, 9), sway(time, 31, 7)],
  };
}
