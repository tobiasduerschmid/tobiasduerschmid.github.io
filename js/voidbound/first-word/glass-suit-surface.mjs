// The tools with which the parts of a suit are made as triangles: grids of points, rounded sections that are swept along a line, and what lies around an arm or a leg.
// Everything is for somebody 1.75 m tall, in metres.
import { sleeveFrame, sleeveRadius } from './glass-suit-sleeves.mjs';

/** A vertex is its place, its normal, its kind, its bone, how much it follows the next bone, how open it lies to the light around, and how far the cloth has moved it along a limb, outwards and around it. */
export const numbersOfAVertex = 13;
/** How long an arm and a leg are from joint to joint. */
export const limbLength = { arm:.544, leg:.827 };
export const turn = 2*Math.PI;
export const minus = (a, b) => a.map((v, i) => v-b[i]), scaled = (a, k) => a.map(v => v*k), dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], unit = a => scaled(a, 1/(Math.hypot(...a) || 1));
/** From 0 to 1 while X goes from one number to the other, softly. */
export const between = (from, to, x) => { const t = Math.min(1, Math.max(0, (x-from)/(to-from))); return t*t*(3-2*t); };

/** A smooth curve through all POINTS, each a list of numbers, at a SHARE of the way. */
export function through(points, share) {
  const x = share*(points.length-1), i = Math.min(points.length-2, Math.floor(x)), f = x-i, at = k => points[Math.min(points.length-1, Math.max(0, k))];
  return points[i].map((_, k) => {
    const [a, b, c, d] = [at(i-1)[k], at(i)[k], at(i+1)[k], at(i+2)[k]];
    return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
  });
}
export const straight = (points, share) => {
  const x = share*(points.length-1), i = Math.min(points.length-2, Math.floor(x));
  return points[i].map((v, k) => v+(x-i)*(points[i+1][k]-v));
};
/** The same stations, but every edge between two of them is broken by so many metres, so that it catches the light as a thin line and does not look like cut paper. */
export function bevelled(stations, wide = .0012) {
  return stations.flatMap((one, i) => {
    if (!i || i === stations.length-1) return [one];
    return [stations[i-1], stations[i+1]].map(other => { const far = Math.hypot(...minus(other, one)), t = Math.min(.4, wide/(far || 1)); return one.map((v, k) => v+t*(other[k]-v)); });
  });
}

export function createSurface() {
  const vertices = [], indices = [], medium = [], coarse = [], count = () => vertices.length/numbersOfAVertex;
  /** Adds the triangles between points in ROWS of so many ACROSS to a LIST, but only every so many of them, as STEP_OF tells for so many. */
  function weave(start, rows, across, stepOf, list) {
    const some = many => { const step = stepOf(many); return [...Array.from({ length:Math.ceil(many/step) }, (_, i) => step*i), many]; }, downwards = some(rows), sidewards = some(across);
    for (let i = 1; i < downwards.length; i++) for (let j = 1; j < sidewards.length; j++) {
      const [p, q] = [downwards[i-1], downwards[i]].map(row => start+row*(across+1)), [a, b] = [sidewards[j-1], sidewards[j]];
      list.push(p+a, p+b, q+b, p+a, q+b, q+a);
    }
  }
  function join(start, rows, across) {
    // All of them for a sleeve right before our eyes. A few steps away they would be smaller than a pixel, and small triangles are dear, so every second one is enough where there are many, and for a shadow every third.
    weave(start, rows, across, () => 1, indices);
    weave(start, rows, across, many => many < 40 ? 1 : 2, medium);
    weave(start, rows, across, () => 3, coarse);
  }
  /** Adds a grid of points AT(row, column), closed around its columns. The normals point away from the middle of each row. */
  function grid(rows, columns, at, surface) {
    const start = count(), points = [];
    for (let i = 0; i <= rows; i++) points.push(Array.from({ length:columns }, (_, j) => at(i/rows, j/columns)));
    const middles = points.map(row => scaled(row.reduce((sum, p) => sum.map((v, k) => v+p[k])), 1/columns));
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
      const c = j%columns, p = points[i][c], down = points[Math.max(0, i-1)], up = points[Math.min(rows, i+1)];
      let n = cross(minus(points[i][(c+1)%columns], points[i][(c+columns-1)%columns]), minus(up[c], down[c]));
      // At a closed end all points of a row are one, and the normal goes along the spine.
      if (Math.hypot(...n) < 1e-9) n = minus(middles[i], middles[i === 0 ? 1 : i-1]);
      const out = minus(p, middles[i]), along = minus(p, middles[Math.min(rows, Math.max(0, i < rows/2 ? i+1 : i-1))]);
      n = unit(n);
      if (dot(n, Math.hypot(...out) > 1e-5 ? out : along) < 0) n = scaled(n, -1);
      vertices.push(...p, ...n, ...surface(i/rows, j/columns, p), 0, 0, 0);
    }
    join(start, rows, columns);
  }
  /**
   * Sweeps a rounded section along a spine of STATIONS [x, y, z, half its width, half its height]. SIDE is the way of the width. SQUARE is 2 for an ellipse and more for a box. BEND gives how much a point follows the
   * next bone, HOLLOW how open it lies, SWELL a factor for the section at a share of the way, and KIND may depend on that share, too.
   */
  function sweep(stations, kind, bone, { side = [1, 0, 0], square = 2, columns = 20, fine = 3, curve = through, bend = () => 0, hollow = () => 1, swell = () => 1 } = {}) {
    const rows = fine*(stations.length-1), corner = angle => [Math.cos(angle), Math.sin(angle)].map(v => Math.sign(v)*Math.abs(v)**(2/square)), kindAt = typeof kind === 'function' ? kind : () => kind;
    grid(rows, columns, (u, v) => {
      const at = curve(stations, u), before = curve(stations, Math.max(0, u-.01)), after = curve(stations, Math.min(1, u+.01));
      const along = unit(minus(after.slice(0, 3), before.slice(0, 3))), right = unit(minus(side, scaled(along, dot(side, along)))), up = cross(along, right), [c, s] = corner(turn*v), k = swell(u, v);
      return [0, 1, 2].map(i => at[i]+right[i]*at[3]*c*k+up[i]*at[4]*s*k);
    }, (u, v, p) => [kindAt(u), bone, bend(p), hollow(p)]);
  }
  /**
   * Lays something on an arm or a leg: a band around it, or a patch between two angles. PLACE(row, column) gives [how far down the limb, the angle, how high over the sleeve]. The first and the second grow with the rows and the columns.
   */
  function onLimb(rows, columns, limb, leg, kind, place, open = 1) {
    const start = count(), long = leg ? limbLength.leg : limbLength.arm, tiny = 1e-3;
    const point = (u, v) => { const [s, angle, high] = place(u, v), r = sleeveRadius(s/long, leg)+high; return [s, r*Math.cos(angle), r*Math.sin(angle)]; };
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
      const u = i/rows, v = j/columns, [s, angle, high] = place(u, v), clamped = x => Math.min(1, Math.max(0, x));
      const n = unit(cross(minus(point(u, v+tiny), point(u, v-tiny)), minus(point(clamped(u+tiny), v), point(clamped(u-tiny), v)))), [c, t] = [Math.cos(angle), Math.sin(angle)];
      vertices.push(s/long, angle, 0, n[0], n[1]*c+n[2]*t, n[2]*c-n[1]*t, kind, limb, 0, open, 0, high, 0);
    }
    join(start, rows, columns);
  }
  /** The cloth of an arm or a leg as it has FALLEN, see fallenOn in glass-suit-model.mjs, on a limb that BENDS as it did then, in radians. Rests now and then, as there are many points. */
  function* sleeve([rows, columns], limb, leg, kind, fallen, bends) {
    const [upper, lower] = leg ? [.415, .412] : [.282, .262], line = [[0, 0, 0], [0, -upper, 0], [0, -upper-lower*Math.cos(bends), -lower*Math.sin(bends)], [0, 0, 1]], start = count(), at = new Float64Array(3*(rows+1)*columns), ways = [], moved = [];
    for (let i = 0; i <= rows; i++) {
      const share = i/rows, frame = sleeveFrame(line, 1, share, 0, leg), r = sleeveRadius(share, leg), row = [];
      ways.push(frame);
      moved.push(row);
      for (let j = 0; j < columns; j++) {
        const n = 3*(i*columns+j), angle = turn*j/columns, [c, s] = [Math.cos(angle), Math.sin(angle)], [a, o, t] = row[j] = fallen.at(i, j);
        for (let k = 0; k < 3; k++) at[n+k] = frame.middle[k]+(r+o)*(frame.outwards[k]*c+frame.around[k]*s)+t*(frame.around[k]*c-frame.outwards[k]*s)+a*frame.along[k];
      }
      if (i%10 === 9) yield;
    }
    const to = [0, 0, 0], down = [0, 0, 0];
    for (let i = 0; i <= rows; i++) {
      const { along, outwards, around:side } = ways[i], above = Math.max(0, i-1)*columns, below = Math.min(rows, i+1)*columns;
      for (let j = 0; j <= columns; j++) {
        const c = j%columns, left = 3*(i*columns+(c+columns-1)%columns), right = 3*(i*columns+(c+1)%columns), p = 3*(above+c), q = 3*(below+c), angle = turn*j/columns, cos = Math.cos(angle), sin = Math.sin(angle);
        for (let k = 0; k < 3; k++) {
          to[k] = at[right+k]-at[left+k];
          down[k] = at[q+k]-at[p+k];
        }
        const normal = unit(cross(to, down)), a = dot(normal, along), o = dot(normal, outwards), t = dot(normal, side);
        vertices.push(i/rows, angle, 0, a, o*cos+t*sin, t*cos-o*sin, kind, limb, 0, fallen.open(i, c), ...moved[i][c]);
      }
      if (i%10 === 9) yield;
    }
    join(start, rows, columns);
  }
  return { vertices, indices, medium, coarse, grid, sweep, onLimb, sleeve };
}
