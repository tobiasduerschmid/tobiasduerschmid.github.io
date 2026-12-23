import {add, cross, minus, unit} from './solid.mjs';

/**
 * Round parts, made the way a lathe makes them: a profile spun about an axis. Every rim comes out a true ellipse
 * and every tube straight, whatever way the part is turned. Positions are painting pixels, with z towards the viewer.
 */

/** Two directions square to an axis, the second one turned towards the viewer. */
export function across(axis) {
  const side = unit(cross([0, 0, 1], axis));
  return [side, cross(axis, side)];
}

/** Round the corners of a profile, so light can run over an edge. */
function rounded(profile, radius) {
  return profile.flatMap((point, i) => {
    if (i === 0 || i === profile.length - 1) return [point];
    const [before, after] = [profile[i - 1], profile[i + 1]].map(other => {
      const length = Math.hypot(other[0] - point[0], other[1] - point[1]);
      const t = Math.min(radius, length * .45) / length;
      return [point[0] + (other[0] - point[0]) * t, point[1] + (other[1] - point[1]) * t];
    });
    return [0, .25, .5, .75, 1].map(t => [0, 1].map(k =>
      (1 - t) ** 2 * before[k] + 2 * t * (1 - t) * point[k] + t * t * after[k]));
  });
}

/**
 * Spin a profile of [height, radius] pairs about an axis. Triangles are drawn in the order given, so a profile runs
 * from the end farthest from us to the nearest. `inward` marks one that starts inside a socket and ends outside it.
 * Each point carries its place on the unwrapped surface: once around, and how far along the profile.
 */
export function turned(name, {origin, axis, sides = across(axis)}, corners, {round = 2.5, steps = 72, inward = false} = {}) {
  const profile = rounded(corners, round);
  const lengths = [0];
  for (let i = 1; i < profile.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  }
  // The slope of the surface at each corner: along the axis, and away from it.
  const slopes = profile.map((_, i) => {
    const [a, b] = [profile[Math.max(0, i - 1)], profile[Math.min(profile.length - 1, i + 1)]];
    const slope = unit([a[1] - b[1], b[0] - a[0], 0]);
    return inward ? slope.map(value => -value) : slope;
  });
  const points = [];
  const triangles = [];
  profile.forEach(([height, radius], row) => {
    for (let step = 0; step <= steps; step++) {
      const angle = step / steps * 2 * Math.PI;
      const out = add([0, 0, 0], [Math.cos(angle), sides[0]], [Math.sin(angle), sides[1]]);
      const [x, y, z] = add(origin, [height, axis], [radius, out]);
      const normal = unit(add([0, 0, 0], [slopes[row][0], axis], [slopes[row][1], out]));
      points.push({x, y, z, normal, face: [step / steps, lengths[row] / lengths.at(-1)]});
      if (row === profile.length - 1 || step === steps) continue;
      const a = row * (steps + 1) + step;
      const next = a + steps + 1;
      triangles.push(a, a + 1, next, a + 1, next + 1, next);
    }
  });
  return {name, points, triangles, length: lengths.at(-1)};
}

/** A round part between two points. `profile(length)` gives its corners; a plain bar needs only its radius. */
export function between(name, from, to, profile, options) {
  const way = minus(to, from);
  const length = Math.hypot(...way);
  const corners = typeof profile === 'function' ? profile(length) : [[0, profile], [length, profile]];
  return turned(name, {origin: from, axis: unit(way)}, corners, {steps: 24, ...options});
}
