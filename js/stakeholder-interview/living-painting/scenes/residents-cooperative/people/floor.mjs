/**
 * The greenhouse floor as the painting shows it. Two places on it fix the camera: people of the same height
 * stand on both, and the wheels of a trolley make a right angle. Space is in metres: x to the right, y up
 * from the floor, z away from us.
 */
export const LENS = 3500;                  // painted pixels
export const CENTRE = 1920;
export const HORIZON = 1020;
export const EYE = 1.645;

/** Painted pixels, and how far away the point is. */
export const seen = ([x, y, z]) => [CENTRE + LENS * x / z, HORIZON + LENS * (EYE - y) / z, z];

/**
 * Someone or something that stands at `at` on the floor and faces `heading`, in radians to the right of straight
 * away. On a ramp the ground lies `raised` metres higher and climbs by `slope`, in radians.
 */
export function standing([x, z], heading, {raised = 0, slope = 0} = {}) {
  const ahead = [Math.sin(heading), Math.cos(heading)];
  const right = [ahead[1], -ahead[0]];
  const level = Math.cos(slope), steep = Math.sin(slope);
  return {
    heading,
    /** A point given as metres ahead, to the right, and up. */
    place(forward, side, up) {
      const along = forward * level - up * steep;
      return [x + ahead[0] * along + right[0] * side, raised + forward * steep + up * level, z + ahead[1] * along + right[1] * side];
    },
    /** The point behind a painted pixel that lies this far to the right. The answer is again ahead, right, up. */
    behind([px, py], side) {
      const slope = (px - CENTRE) / LENS;
      const forward = (slope * (z + right[1] * side) - x - right[0] * side) / (ahead[0] - slope * ahead[1]);
      const distance = z + ahead[1] * forward + right[1] * side;
      return [forward, side, EYE - (py - HORIZON) * distance / LENS];
    },
    /** The same for a point that lies this far ahead. */
    beyond([px, py], forward) {
      const slope = (px - CENTRE) / LENS;
      const side = (slope * (z + ahead[1] * forward) - x - ahead[0] * forward) / (right[0] - slope * right[1]);
      const distance = z + ahead[1] * forward + right[1] * side;
      return [forward, side, EYE - (py - HORIZON) * distance / LENS];
    },
  };
}

/**
 * A way across the floor through `places`, each {at, heading}: it leaves every one of them the way it faces.
 * Asked for a distance in metres, it answers with a place and a heading; beyond its last place it runs straight on.
 */
export function createWay(places) {
  const STEP = .02, FINE = 200;
  const dense = [places[0].at];
  places.slice(1).forEach((to, i) => {
    const from = places[i];
    const pull = Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1]);
    for (let k = 1; k <= FINE; k++) {
      const u = k / FINE, v = 1 - u;
      const weights = [v * v * (1 + 2 * u), u * v * v * pull, u * u * (3 - 2 * u), -u * u * v * pull];
      const towards = [Math.sin, Math.cos];
      dense.push([0, 1].map(axis =>
        weights[0] * from.at[axis] + weights[1] * towards[axis](from.heading) + weights[2] * to.at[axis] + weights[3] * towards[axis](to.heading)));
    }
  });
  const even = [dense[0]];
  let left = STEP;
  for (let i = 1; i < dense.length; i++) {
    let [x, z] = dense[i - 1];
    let rest = Math.hypot(dense[i][0] - x, dense[i][1] - z);
    while (rest >= left) {
      const part = left / rest;
      [x, z] = [x + (dense[i][0] - x) * part, z + (dense[i][1] - z) * part];
      even.push([x, z]);
      rest -= left;
      left = STEP;
    }
    left -= rest;
  }
  const headings = even.map((_, i) => {
    if (i === 0) return places[0].heading;
    if (i === even.length - 1) return places.at(-1).heading;
    return Math.atan2(even[i + 1][0] - even[i - 1][0], even[i + 1][1] - even[i - 1][1]);
  });
  const length = (even.length - 1) * STEP;
  const along = gone => {
    const at = Math.min(length - 1e-6, Math.max(0, gone)) / STEP;
    const i = Math.floor(at), part = at - i;
    const heading = headings[i] + (headings[i + 1] - headings[i]) * part;
    const beyond = gone - i * STEP;
    return [[even[i][0] + Math.sin(heading) * beyond, even[i][1] + Math.cos(heading) * beyond], heading];
  };
  return {along, length};
}
