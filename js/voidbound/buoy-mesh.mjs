import { chance, cross, dot, plus, unit } from './antenna-mesh.mjs';

// The tools that the survey buoy and her arm are built with. Every corner has its own
// direction, so round things are round, and every edge is taken off a little, because it is
// the edges that catch the light. The shader turns a surface towards the eye, so nothing here
// has to mind on which side of a face the corners run clockwise.

const tau = 2*Math.PI;
const times = (a, k) => [a[0]*k, a[1]*k, a[2]*k];
const lerp = (a, b, t) => a+(b-a)*t;

/** Of each corner: its place, the way it faces, two coordinates along the surface in its own lengths, how much sky it sees, and its finish. */
export const stride = 10;

/** Two directions across AXIS, and AXIS itself with the length 1. */
export function across(axis) {
  const out = unit(axis), right = unit(cross(Math.abs(out[1]) > .9 ? [0,0,1] : [0,1,0], out));
  return { right, up:cross(out, right), out };
}

/** The outline of a rectangle with round corners, as points with the way out. */
export function roundedRect(width, height, radius, steps = 5) {
  const points = [];
  for (const [i, [x, y]] of [[1,1],[-1,1],[-1,-1],[1,-1]].entries()) for (let k=0; k<=steps; k++) {
    const a = (i+k/steps)*tau/4, c = Math.cos(a), s = Math.sin(a);
    points.push([x*(width/2-radius)+radius*c, y*(height/2-radius)+radius*s, c, s]);
  }
  return points;
}

// Rings of [radius, height, way out, way up, finish], joined where the finish stays the same. A radius of 0 is a point.
function turnedOnce(rings, sides) {
  const corners = [], faces = [];
  for (const [i, [r, z, nr, nz, kind, hexagon]] of rings.entries()) {
    for (let j=0; j<sides; j++) {
      const a = j*tau/sides, c = Math.cos(a), s = Math.sin(a), wide = hexagon ? r*Math.cos(tau/12)/Math.cos(a%(tau/6)-tau/12) : r;
      corners.push([wide*c, wide*s, z, nr*c, nr*s, nz, kind]);
    }
    if (!i || rings[i-1][4] !== kind) continue;
    for (let j=0; j<sides; j++) {
      const a = i*sides+j, b = i*sides+(j+1)%sides;
      faces.push(a, b, b-sides, a, b-sides, a-sides);
    }
  }
  return { corners, faces };
}
const made = new Map();
const once = (name, make) => { if (!made.has(name)) made.set(name, make()); return made.get(name); };
const rivetOf = kind => once(`rivet ${kind}`, () => turnedOnce([[1,0,1,.2,kind],[.8,.4,.75,.66,kind],[.001,.66,0,1,kind]], 8));
const collarOf = (kind, bore) => once(`collar ${kind} ${bore}`, () => turnedOnce([[bore,-.57,0,-1,kind], [.92,-.57,0,-1,kind], [1,-.49,1,0,kind], [1,.49,1,0,kind],
  [.92,.57,0,1,kind], [bore,.57,0,1,kind]], 18));
const screwOf = ({ head, washer, dark }, plain) => once(`screw ${head} ${plain}`, () => turnedOnce([
  ...plain ? [] : [[1.55,0,1,0,washer], [1.55,.12,1,0,washer], [1.49,.18,0,1,washer], [1,.18,0,1,washer]],
  [1,0,1,0,head], [1,.8,1,0,head], [.86,.95,0,1,head], [.52,.95,0,1,head,true],
  [.52,.95,-1,0,dark,true], [.52,.45,-1,0,dark,true], [.001,.45,0,1,dark]], plain ? 12 : 18));

export function meshwork() {
  let corners = new Float32Array(23 << 17), used = 0, fine = false, sky = () => 1;
  // What is only seen from close by is kept apart, see detail().
  const lists = [false, true].map(() => ({ faces:new Uint32Array(20 << 15), count:0 }));

  function room(more) {
    if (used+more <= corners.length) return;
    const larger = new Float32Array(2*corners.length);
    larger.set(corners);
    corners = larger;
  }
  function corner(at, facing, s, t, kind) {
    room(stride);
    corners[used] = at[0]; corners[used+1] = at[1]; corners[used+2] = at[2];
    corners[used+3] = facing[0]; corners[used+4] = facing[1]; corners[used+5] = facing[2];
    corners[used+6] = s; corners[used+7] = t; corners[used+8] = sky(at); corners[used+9] = kind;
    used += stride;
    return used/stride-1;
  }
  function triangle(a, b, c) {
    const list = lists[+fine];
    if (list.count+3 > list.faces.length) { const more = new Uint32Array(2*list.faces.length); more.set(list.faces); list.faces = more; }
    list.faces[list.count++] = a; list.faces[list.count++] = b; list.faces[list.count++] = c;
  }
  const quad = (a, b, c, d) => { triangle(a, b, c); triangle(a, c, d); };

  /** Builds something that is left out while it is smaller than a pixel. */
  function detail(build) {
    const before = fine;
    fine = true;
    build();
    fine = before;
  }
  /** What BUILD makes sees as much of the sky, from 0 to 1, as SEEN says of a place. */
  function shaded(seen, build) {
    const before = sky;
    sky = typeof seen === 'function' ? seen : () => seen;
    build();
    sky = before;
  }

  /** A flat face around its corners in order. */
  function face(points, kind, facing) {
    const n = facing ?? unit(cross(plus(points[1], points[0], -1), plus(points[2], points[0], -1)));
    const [i, j] = Math.abs(n[0]) > .63 ? [2,1] : Math.abs(n[1]) > .63 ? [0,2] : [0,1];
    const all = points.map(at => corner(at, n, at[i], at[j], kind));
    for (let k=2; k<all.length; k++) triangle(all[0], all[k-1], all[k]);
  }

  /** A block with its edges rounded off. The AXES are its half lengths as vectors. */
  function block(at, axes, kind, bevel = .3) {
    const ways = axes.map(unit), half = axes.map(v => Math.hypot(...v)), cut = Math.min(bevel, .45*Math.min(...half));
    const spot = signs => signs.reduce((sum, k, i) => plus(sum, ways[i], k), at);
    // The corner of the face that looks along AXIS, by the signs of all three.
    const place = (axis, signs) => spot(signs.map((sign, i) => sign*(half[i]-(i === axis ? 0 : cut))));
    for (let axis=0; axis<3; axis++) for (const sign of [-1,1]) {
      const [b, c] = [(axis+1)%3, (axis+2)%3];
      face([[-1,-1],[1,-1],[1,1],[-1,1]].map(([p, q]) => { const signs = []; signs[axis] = sign; signs[b] = p; signs[c] = q; return place(axis, signs);
        }), kind, times(ways[axis], sign));
      // The edge between this face and the next one, along the third axis.
      for (const other of [-1,1]) {
        const ends = [-1,1].map(end => { const signs = []; signs[axis] = sign; signs[b] = other; signs[c] = end; return signs; });
        const [p, q] = ends.map((signs, i) => corner(place(axis, signs), times(ways[axis], sign), (i*2-1)*half[c], 0, kind));
        const [r, s] = ends.map((signs, i) => corner(place(b, signs), times(ways[b], other), (i*2-1)*half[c], cut, kind));
        quad(p, q, s, r);
      }
    }
    for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) {
      const signs = [x,y,z];
      triangle(...[0,1,2].map(axis => corner(place(axis, signs), times(ways[axis], signs[axis]), 0, 0, kind)));
    }
  }
  const box = (x, y, z, width, height, length, kind, bevel) =>
    block([x,y,z], [[width/2,0,0],[0,height/2,0],[0,0,length/2]], kind, bevel);
  /** A beam from A to B, as wide and as high as given. */
  function beam(a, b, width, height, kind, up = [0,1,0], bevel = .4) {
    const along = plus(b, a, -1), side = unit(cross(up, along)), over = unit(cross(along, side));
    block(times(plus(a, b), .5), [times(side, width/2), times(over, height/2), times(along, .5)], kind, bevel);
  }

  /**
   * A turned part around AXIS. The PROFILE lists [along the axis, radius, finish of the stretch
   * that ends here]. Corners are rounded by ROUND, or, if it is SMOOTH, there are none.
   * FLAT lists finishes without a grain that follows the tool, on what lies across the axis.
   */
  function lathe(origin, axis, profile, { sides = 48, round = .25, smooth = false, from = 0, to = tau, flat = [] } = {}) {
    const { right, up, out } = across(axis), stretch = [], widest = Math.max(...profile.map(p => p[1]));
    for (let i=1; i<profile.length; i++) {
      const [z, r] = profile[i-1], [zz, rr, kind] = profile[i], long = Math.hypot(zz-z, rr-r) || 1e-6;
      stretch.push({ kind, long, dz:(zz-z)/long, dr:(rr-r)/long });
    }
    // Rows of [along, radius, the way out in the plane of the profile, finish, length so far].
    const rows = [];
    let t = 0;
    for (const [i, { kind, long, dz, dr }] of stretch.entries()) {
      const before = stretch[i-1], after = stretch[i+1], [z, r] = profile[i], [zz, rr] = profile[i+1];
      const bends = other => other && dz*other.dz+dr*other.dr < .995;
      const cut = other => !smooth && bends(other) ? Math.min(round, .45*long, .45*other.long) : 0;
      const normal = other => smooth && other ? [dz+other.dz, -dr-other.dr] : [dz, -dr];
      const a = cut(before), b = cut(after);
      const flush = flat.includes(kind) && Math.abs(dr) > Math.abs(dz);
      // Where a smooth stretch goes on, its first row is there already.
      if (!smooth || !before || before.kind !== kind) rows.push([z+dz*a, r+dr*a, ...normal(before), kind, t+a, flush]);
      rows.push([zz-dz*b, rr-dr*b, ...normal(after), kind, t+long-b, flush]);
      if (b) {
        const mid = [zz, rr], p = [zz-dz*b, rr-dr*b], q = [zz+after.dz*b, rr+after.dr*b];
        for (let k=0; k<=2; k++) {
          const u = k/2, at = j => (1-u)*(1-u)*p[j]+2*u*(1-u)*mid[j]+u*u*q[j];
          rows.push([at(0), at(1), lerp(dz, after.dz, u), -lerp(dr, after.dr, u), Math.min(kind, after.kind), t+long+b*(2*u-1), false]);
        }
      }
      t += long;
    }
    const place = [0,0,0], facing = [0,0,0];
    const first = used/stride, angles = Array.from({ length:sides+1 }, (_, j) => { const a = from+(to-from)*j/sides; return [Math.cos(a), Math.sin(a), a*widest]; });
    for (const [z, r, nr, nz, kind, along, flush] of rows) {
      const long = Math.hypot(nr, nz) || 1;
      for (const [c, s, around] of angles) {
        for (let k=0; k<3; k++) {
          const way = right[k]*c+up[k]*s;
          place[k] = origin[k]+out[k]*z+way*r;
          facing[k] = way*nr/long+out[k]*nz/long;
        }
        corner(place, facing, flush ? r*c : around, flush ? r*s : along, kind);
      }
    }
    for (let i=0; i+1<rows.length; i++) {
      if (Math.abs(rows[i][0]-rows[i+1][0])+Math.abs(rows[i][1]-rows[i+1][1]) < 1e-5) continue;
      if (rows[i][4] !== rows[i+1][4]) continue;
      for (let j=0; j<sides; j++) {
        const a = first+i*(sides+1)+j, b = a+sides+1;
        quad(a, a+1, b+1, b);
      }
    }
  }

  /** A smooth surface over ROWS by COLUMNS corners. SPOT gives the place of one of them, and its two coordinates. */
  function sheet(rows, columns, spot, kind) {
    const all = [];
    for (let i=0; i<rows; i++) for (let j=0; j<columns; j++) all.push(spot(i, j));
    const at = (i, j) => all[Math.max(0, Math.min(rows-1, i))*columns+Math.max(0, Math.min(columns-1, j))][0], first = used/stride;
    for (let i=0; i<rows; i++) for (let j=0; j<columns; j++) {
      const [place, s, t] = all[i*columns+j];
      corner(place, unit(cross(plus(at(i+1, j), at(i-1, j), -1), plus(at(i, j+1), at(i, j-1), -1))), s, t, kind);
    }
    for (let i=0; i+1<rows; i++) for (let j=0; j+1<columns; j++) {
      const a = first+i*columns+j;
      quad(a, a+1, a+columns+1, a+columns);
    }
  }

  /** A box in a blanket that is a little too large for it: soft edges, and bulges between them. */
  function pouch(x, y, z, width, height, length, kind, { round = 1.3, puff = .7, seed = 1 } = {}) {
    const half = [width/2, height/2, length/2], middle = [x,y,z];
    // Close rows at the edges, wide ones between them.
    const marks = [0,.022,.055,.13,.25,.41,.59,.75,.87,.945,.978,1];
    const waves = Array.from({ length:5 }, (_, i) => [0,1,2].map(k => (chance(seed*9+i*3+k)-.5)*(.5+.22*i)));
    const buckle = p => waves.reduce((sum, way, i) => sum+Math.sin(dot(way, p)*2+i*1.9)*(.34/(1+.5*i)), 0);
    for (let axis=0; axis<3; axis++) for (const sign of [-1,1]) {
      const [b, c] = [(axis+1)%3, (axis+2)%3];
      sheet(marks.length, marks.length, (i, j) => {
        const p = [];
        p[axis] = sign*half[axis]; p[b] = (2*marks[i]-1)*half[b]; p[c] = (2*marks[j]-1)*half[c];
        const inner = p.map((v, k) => Math.max(round-half[k], Math.min(half[k]-round, v))), out = unit(plus(p, inner, -1));
        const free = 16*marks[i]*(1-marks[i])*marks[j]*(1-marks[j]);
        const place = plus(plus(inner, out, round), out, free**.6*puff*(.55+buckle(p)));
        return [plus(place, middle), axis === 0 ? p[2] : p[0], axis === 1 ? p[2] : p[1]];
      }, kind);
    }
  }

  /** A round tube along a WAY of points. */
  function tube(way, radius, kind, sides = 12) {
    let side, t = 0;
    const first = used/stride;
    for (const [i, at] of way.entries()) {
      const along = unit(plus(way[Math.min(way.length-1, i+1)], way[Math.max(0, i-1)], -1));
      side ??= across(along).right;
      side = unit(plus(side, along, -dot(side, along)));
      const over = cross(along, side);
      if (i) t += Math.hypot(...plus(at, way[i-1], -1));
      for (let j=0; j<=sides; j++) {
        const a = j*tau/sides, out = plus(times(side, Math.cos(a)), over, Math.sin(a));
        corner(plus(at, out, radius), out, a*radius, t, kind);
      }
    }
    for (let i=0; i+1<way.length; i++) for (let j=0; j<sides; j++) {
      const a = first+i*(sides+1)+j, b = a+sides+1;
      quad(a, a+1, b+1, b);
    }
    // Its ends are closed, a little rounded.
    for (const [i, sign] of [[0, -1], [way.length-1, 1]]) {
      const beside = way[i-sign], along = unit(plus(way[i], beside, -1)), ring = first+i*(sides+1);
      const tip = corner(plus(way[i], along, .25*radius), along, 0, t, kind);
      const rim = Array.from({ length:sides+1 }, (_, j) => {
        const k = (ring+j)*stride, out = [corners[k+3], corners[k+4], corners[k+5]];
        return corner([corners[k], corners[k+1], corners[k+2]], unit(plus(out, along, 1.6)), 0, t, kind);
      });
      for (let j=0; j<sides; j++) triangle(rim[j], rim[j+1], tip);
    }
  }

  /**
   * A plate of any convex OUTLINE, that lies with its middle at AT and rises by DEEP along OUT.
   * SPAN are the lengths by which the coordinates on its front are divided. Its back is open unless it is CLOSED.
   */
  function plate(outline, { at, right, up, out }, deep, kind, { bevel = .3, span = [1,1], front = kind, closed = false } = {}) {
    const cut = Math.min(bevel, .8*Math.abs(deep)), spot = ([x, y, nx, ny], back, z) => plus(plus(plus(at, right, x-nx*back), up, y-ny*back), out, z);
    const rows = [[0,0,1,0], [0,deep-cut,1,0], [cut*.3,deep-cut*.3,.7,.7], [cut,deep,0,1]], n = outline.length;
    const rings = rows.map(([back, z, side, over]) => {
      let s = 0;
      return Array.from({ length:n+1 }, (_, i) => {
        const p = outline[i%n], last = outline[(i+n-1)%n];
        if (i) s += Math.hypot(p[0]-last[0], p[1]-last[1]);
        return corner(spot(p, back, z), unit(plus(plus(times(right, p[2]*side), up, p[3]*side), out, over)), s, z, kind);
      });
    });
    for (let k=0; k+1<rings.length; k++) for (let i=0; i<n; i++) quad(rings[k][i], rings[k][i+1], rings[k+1][i+1], rings[k+1][i]);
    if (closed) face(outline.map(p => spot(p, 0, 0)), kind, times(out, -1));
    const middle = corner(plus(at, out, deep), out, 0, 0, front);
    const rim = outline.map(p => corner(spot(p, cut, deep), out, (p[0]-p[2]*cut)/span[0], (p[1]-p[3]*cut)/span[1], front));
    for (let i=0; i<n; i++) triangle(rim[i], rim[(i+1)%n], middle);
  }

  // Small things that come in hundreds are made once and then set down wherever they belong.
  function stamp({ corners:own, faces }, at, axis, size, turn = 0) {
    const { right:x, up:y, out:z } = across(axis), c = Math.cos(turn), s = Math.sin(turn), first = used/stride;
    const i = plus(times(x, c), y, s), j = plus(times(y, c), x, -s);
    const place = [0,0,0], facing = [0,0,0];
    for (let n=0; n<own.length; n++) {
      const p = own[n];
      for (let k=0; k<3; k++) {
        place[k] = at[k]+size*(i[k]*p[0]+j[k]*p[1]+z[k]*p[2]);
        facing[k] = i[k]*p[3]+j[k]*p[4]+z[k]*p[5];
      }
      corner(place, facing, p[0]*size, p[1]*size, p[6]);
    }
    for (let k=0; k<faces.length; k+=3) triangle(first+faces[k], first+faces[k+1], first+faces[k+2]);
  }
  /** A screw with a round head on a washer, and a hexagon in it for the key. PLAIN is one without the washer, for the small ones. */
  const screw = (at, axis, size, finishes, turn, plain = size < .55) => stamp(screwOf(finishes, plain), at, axis, size, turn);
  const rivet = (at, axis, size, kind) => stamp(rivetOf(kind), at, axis, size);
  /** A ring around a rod. BORE is the share of its radius that the rod takes. */
  const collar = (at, axis, size, kind, bore = .6) => stamp(collarOf(kind, bore), at, axis, size);

  /** How many corners, large faces and small faces there are so far. */
  const mark = () => [used, ...lists.map(({ count }) => count)];
  /** Sets down once more, X and Y further along, what was built between two marks. */
  function repeat(from, to, x, y = 0) {
    const shift = (used-from[0])/stride;
    room(to[0]-from[0]);
    corners.copyWithin(used, from[0], to[0]);
    for (const end = used+to[0]-from[0]; used < end; used += stride) {
      corners[used] += x;
      corners[used+1] += y;
    }
    for (const [k, list] of lists.entries()) {
      fine = k === 1;
      for (let i=from[k+1]; i<to[k+1]; i+=3) triangle(list.faces[i]+shift, list.faces[i+1]+shift, list.faces[i+2]+shift);
    }
    fine = false;
  }

  return { corner, quad, face, block, box, beam, lathe, sheet, pouch, tube, plate, screw, rivet, collar, detail, shaded, mark, repeat,
    finish:() => ({ corners:corners.subarray(0, used), faces:lists.map(({ faces, count }) => faces.subarray(0, count)) }) };
}
