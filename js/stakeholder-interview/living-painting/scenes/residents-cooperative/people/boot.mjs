import {cross, dot, grid, minus, smoothstep, unit} from '../../../solid.mjs';
import {EYE, seen} from './floor.mjs';
import {FOOT} from './gait.mjs';

/**
 * The walkers' boots as solids, so that a rising heel shows its sole and a turning walker its heels. The leather is
 * painted on the boot of the woman at the board, which we see from its side; the sole is the near walker's own.
 */

// Rings from the sole upwards: height in metres, the row it has in the painting, and where the boot begins and ends there.
const RINGS = [
  [0, 1700, 3170, 3245], [.006, 1698, 3167.5, 3252], [.018, 1694, 3167, 3257], [.034, 1688, 3168.5, 3263], [.052, 1681, 3169.5, 3264],
  [.068, 1675, 3170.5, 3259], [.078, 1671, 3171, 3250], [.088, 1667, 3172, 3238], [.105, 1660, 3173, 3231], [.13, 1650, 3174.5, 3225],
  [.155, 1640, 3176, 3222], [.185, 1629, 3176.5, 3223], [.21, 1618, 3178, 3223], [.24, 1610, 3181, 3221], [.3, 1608, 3193, 3211],
];
const HEEL = 3167, TIP = 3264;                      // painted columns of the heel and the tip of the boot
const LENGTH = [-.075, .205], MIDDLE = .065;
const AROUND = 20;
const SOLE = {heel: [1163, 1545], tip: [1178, 1604], half: 15};      // where the near walker's sole was painted
const SHIN = .41;                                   // metres from the ankle to the knee
const SHAFT = [.085, .16];                          // between these heights the boot gives way to the ankle

const along = column => LENGTH[0] + (LENGTH[1] - LENGTH[0]) * (column - HEEL) / (TIP - HEEL);
const sideways = share => Math.sign(share) * Math.abs(share) ** .75;

/** Half the width of the boot: a foot below, a round shaft above. */
function halfWidth(forward, up, depth) {
  const foot = .036 + .014 * smoothstep(-.02, .12, forward);
  return foot + (Math.min(.052, depth * .92) - foot) * smoothstep(.06, .15, up);
}

/** Points in metres from the ankle's place on the ground: ahead, to the right, up. And the painted pixel each one wears. */
function shape() {
  const {points, triangles} = grid(AROUND, RINGS.length - 1, (u, v) => {
    const [up, row, back, front] = RINGS[Math.round(v * (RINGS.length - 1))];
    const angle = 2 * Math.PI * u;
    const share = (1 - Math.cos(angle)) / 2;        // 0 at the heel, 1 at the toes
    const [from, to] = [along(back), along(front)];
    const forward = from + (to - from) * share;
    // Leather runs around the heel and the shin: it does not end where the painter saw the edge.
    const round = 1 - Math.abs(1 - 2 * u);
    const column = back + 2.5 + (front - back - 5) * (.5 * share + .5 * round);
    return {point: [forward, sideways(Math.sin(angle)) * halfWidth(forward, up, (to - from) / 2), up], pixel: [column, row]};
  });
  // The sole closes the ring at the bottom. It reaches a little over the edge, where it fades, so the edge is smooth.
  const first = points.length;
  const [heel, tip] = [SOLE.heel, SOLE.tip];
  const addSole = ([forward, side], edge) => {
    const share = (forward - LENGTH[0]) / (LENGTH[1] - LENGTH[0]);
    points.push({point: [forward, side, 0], pixel: [heel[0] + (tip[0] - heel[0]) * share + side / .05 * SOLE.half, heel[1] + (tip[1] - heel[1]) * share], sole: true, edge});
  };
  for (let i = 0; i <= AROUND; i++) {
    const [forward, side] = points[i].point;
    addSole([MIDDLE + (forward - MIDDLE) * 1.03, side * 1.05], true);
    addSole([MIDDLE + (forward - MIDDLE) * .9, 0], false);
  }
  for (let i = 0; i < AROUND; i++) {
    const [rim, spine, nextRim, nextSpine] = [0, 1, 2, 3].map(k => first + 2 * i + k);
    triangles.push(rim, spine, nextRim, spine, nextSpine, nextRim);
  }
  return {points, triangles};
}

/** Outward directions at the points of the shape. Rounded at the sole, so that its edge has no corner. */
function outwards(points) {
  const at = (ring, i) => points[ring * (AROUND + 1) + ((i % AROUND) + AROUND) % AROUND].point;
  return points.map(({sole}, index) => {
    if (sole) return [0, 0, -1];
    const ring = Math.floor(index / (AROUND + 1)), i = index % (AROUND + 1);
    const [above, below] = [Math.min(RINGS.length - 1, ring + 1), Math.max(0, ring - 1)];
    const out = unit(cross(minus(at(ring, i + 1), at(ring, i - 1)), minus(at(above, i), at(below, i))));
    const [, side] = at(ring, i);
    const outer = side * out[1] < 0 || (Math.abs(side) < 1e-4 && out[0] * (i === 0 || i === AROUND ? -1 : 1) < 0) ? out.map(value => -value) : out;
    return ring === 0 ? unit([outer[0], outer[1], -.8]) : outer;
  });
}

const LIGHT = unit([.35, 1, .3]);                   // from the roof, and a little from the sun beyond the wall

/** One boot. `light` is what this walker's boots have of the painted brightness. */
export function createBoot(cutouts, light) {
  const {points, triangles} = shape();
  const normals = outwards(points);
  const piece = cutouts.add({points: points.map(({pixel}) => pixel), triangles});
  const look = {solid: true, light};
  return {
    look, piece,
    /**
     * `foot` is how it has rolled on the ground it `stands` on; the shaft points at the knee. `shift` moves ankle and
     * knee in the picture, by painted pixels, to where the painter saw them; the sole stays on the ground.
     */
    move({stands, pitch, toes, ankle: [ankleAlong, ankleUp], ground}, {ankle, knee}, shift) {
      const origin = stands.place(ankleAlong, 0, ankleUp);
      const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(axis => minus(stands.place(...axis), stands.place(0, 0, 0)));
      const rolled = angle => {
        const c = Math.cos(angle), s = Math.sin(angle);
        return ([forward, side, up]) => axes[0].map((_, i) => (forward * c + up * s) * axes[0][i] + side * axes[1][i] + (up * c - forward * s) * axes[2][i]);
      };
      const foot = rolled(pitch), front = rolled(pitch - toes);
      const shin = unit(minus(knee, ankle));
      const shinAhead = unit(cross(axes[1], shin).map((value, i, all) => value * Math.sign(dot(all, axes[0]))));
      const shaft = ([forward, side, up]) => shin.map((_, i) => forward * shinAhead[i] + side * axes[1][i] + up * shin[i]);
      const ball = [FOOT.ball, 0, 0];
      const ballAt = foot(minus(ball, [0, 0, FOOT.ankle]));

      points.forEach(({point, edge}, i) => {
        const ofShaft = smoothstep(...SHAFT, point[2]), ofToes = smoothstep(FOOT.ball - .03, FOOT.ball + .03, point[0]) * (1 - ofShaft);
        const fromAnkle = minus(point, [0, 0, FOOT.ankle]);
        const held = foot(fromAnkle), bent = front(minus(point, ball)), leg = shaft(fromAnkle);
        const place = origin.map((value, k) => value + held[k] * (1 - ofShaft - ofToes) + (bent[k] + ballAt[k]) * ofToes + leg[k] * ofShaft);
        const normal = [foot(normals[i]), front(normals[i]), shaft(normals[i])];
        const out = unit([0, 1, 2].map(k => normal[0][k] * (1 - ofShaft - ofToes) + normal[1][k] * ofToes + normal[2][k] * ofShaft));
        const facing = edge ? 0 : -dot(out, unit(minus(place, [0, EYE, 0])));
        const [x, y, distance] = seen(place);
        const [dx, dy] = [0, 1].map(k => point[2] < FOOT.ankle
          ? shift.ankle[k] * point[2] / FOOT.ankle
          : shift.ankle[k] + (shift.knee[k] - shift.ankle[k]) * (point[2] - FOOT.ankle) / SHIN);
        piece.put(i, x + dx, y + dy, distance, ground, {tone: .8 + .32 * Math.max(0, dot(out, LIGHT)), facing});
      });
    },
  };
}
