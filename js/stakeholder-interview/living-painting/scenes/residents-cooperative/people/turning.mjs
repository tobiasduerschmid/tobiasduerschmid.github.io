/** Directions of a frame as quaternions, so that a joint can turn from one position to another the short way. */

/** The turn that brings the room's directions to these: [ahead, right, up]. */
export function turnOf([ahead, right, up]) {
  const [a, b, c, d, e, f, g, h, i] = [right[0], up[0], ahead[0], right[1], up[1], ahead[1], right[2], up[2], ahead[2]];
  const trace = a + e + i;
  let turn;
  if (trace > 0) turn = [h - f, c - g, d - b, trace + 1];
  else if (a > e && a > i) turn = [1 + a - e - i, b + d, c + g, h - f];
  else if (e > i) turn = [b + d, 1 + e - a - i, f + h, c - g];
  else turn = [c + g, f + h, 1 + i - a - e, d - b];
  const length = Math.hypot(...turn);
  return turn.map(value => value / length);
}

/** One turn after the other: first `b`, then `a`. */
export const after = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
];
const back = ([x, y, z, w]) => [-x, -y, -z, w];

/** How `b` is turned against `a`. */
export const against = (a, b) => after(back(a), b);

/** Part of the way from one turn to another. */
export function between(a, b, share) {
  let cosine = a.reduce((sum, value, i) => sum + value * b[i], 0);
  const to = cosine < 0 ? b.map(value => -value) : b;
  cosine = Math.min(1, Math.abs(cosine));
  const angle = Math.acos(cosine);
  if (angle < 1e-4) return a;
  const [from, until] = [Math.sin((1 - share) * angle), Math.sin(share * angle)].map(value => value / Math.sin(angle));
  return a.map((value, i) => value * from + to[i] * until);
}

/** The directions [ahead, right, up] after a turn. */
export function directionsOf([x, y, z, w]) {
  return [
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
  ];
}
