// The tools that the parts of the torn antenna are built with. Unlike the workshop of
// rescue-geometry.mjs they give every corner its own direction, so that round things are
// round: a close-up fills a large screen with a few of them.

const tau = 2*Math.PI;
export const plus = (a, b, k = 1) => [a[0]+k*b[0], a[1]+k*b[1], a[2]+k*b[2]];
export const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const unit = v => { const length = Math.hypot(...v) || 1; return [v[0]/length, v[1]/length, v[2]/length]; };
/** The same number between 0 and 1 for the same K, but no pattern from one K to the next. */
export const chance = k => { const x = Math.sin(k*127.1+3.7)*43758.5453; return x-Math.floor(x); };
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const between = (a, b, x) => { const t = clamp((x-a)/(b-a)); return t*t*(3-2*t); };
export const mix = (a, b, t) => a+(b-a)*t;

/** What a surface is made of. The shader of antenna-stump.mjs has a finish for each. */
export const kinds = { painted:0, primer:1, comb:2, torn:3, machined:4, bolt:5, enamel:6, rubber:7, copper:8, foil:9, red:10, white:11, blue:12, yellow:13, dark:14 };

// Of each corner: its place, the way that it faces, two coordinates along the surface, how far
// it is from the tear (or, of a cable, how freely it moves), how much sky it sees, and its kind.
export const stride = 11;

const level = [0,1,0];

export function meshwork() {
  let corners = new Float32Array(3 << 20), faces = new Uint32Array(5 << 18), used = 0, count = 0;
  function room() {
    if (used+stride > corners.length) { const more = new Float32Array(2*corners.length); more.set(corners); corners = more; }
    if (count+6 > faces.length) { const more = new Uint32Array(2*faces.length); more.set(faces); faces = more; }
  }
  function corner(at, facing, s, t, tear, open, kind) {
    room();
    corners[used] = at[0]; corners[used+1] = at[1]; corners[used+2] = at[2];
    corners[used+3] = facing[0]; corners[used+4] = facing[1]; corners[used+5] = facing[2];
    corners[used+6] = s; corners[used+7] = t; corners[used+8] = tear; corners[used+9] = open; corners[used+10] = kind;
    used += stride;
    return used/stride-1;
  }
  function triangle(a, b, c) {
    room();
    faces[count++] = a; faces[count++] = b; faces[count++] = c;
  }

  /**
   * A smooth surface over ROWS by COLUMNS corners. SPOT gives { at, s, t, tear, open } of one of them,
   * and what it leaves out is 0, or 1 for the sky. A closed surface joins its last column to the first.
   * THIN lists the columns that are enough from its ROW on: slivers finer than a few pixels only cost time.
   */
  function surface(rows, columns, kind, spot, { closed = false, flip = false, thin } = {}) {
    // All places first, because the way that a corner faces depends on its neighbours.
    const first = used/stride;
    for (let i=0; i<rows; i++) for (let j=0; j<columns; j++) {
      const { at, s = 0, t = 0, tear = 0, open = 1 } = spot(i, j);
      corner(at, level, s, t, tear, open, kind);
    }
    const place = (i, j) => (first+i*columns+j)*stride;
    for (let i=0; i<rows; i++) for (let j=0; j<columns; j++) {
      const next = closed ? (j+1)%columns : Math.min(columns-1, j+1), last = closed ? (j+columns-1)%columns : Math.max(0, j-1);
      const [a, b, c, d] = [place(Math.min(rows-1, i+1), j), place(Math.max(0, i-1), j), place(i, next), place(i, last)], own = place(i, j)+3;
      const ax = corners[a]-corners[b], ay = corners[a+1]-corners[b+1], az = corners[a+2]-corners[b+2];
      const bx = corners[c]-corners[d], by = corners[c+1]-corners[d+1], bz = corners[c+2]-corners[d+2];
      const x = ay*bz-az*by, y = az*bx-ax*bz, z = ax*by-ay*bx, long = (Math.sqrt(x*x+y*y+z*z) || 1)*(flip ? -1 : 1);
      corners[own] = x/long; corners[own+1] = y/long; corners[own+2] = z/long;
    }
    const at = (i, j) => first+i*columns+j%columns, face = (a, b, c) => flip ? triangle(a, c, b) : triangle(a, b, c);
    const fine = thin ? thin.row : rows-1;
    for (let i=0; i<fine; i++) for (let j=0; j<(closed ? columns : columns-1); j++) {
      face(at(i, j), at(i+1, j), at(i, j+1));
      face(at(i, j+1), at(i+1, j), at(i+1, j+1));
    }
    if (!thin) return;
    for (const [k, from] of thin.columns.entries()) {
      const to = thin.columns[k+1] ?? thin.columns[0]+columns;
      // One row takes the many columns over into the few.
      for (let j=from; j<to; j++) face(at(fine, j), at(fine+1, from), at(fine, j+1));
      face(at(fine, to), at(fine+1, from), at(fine+1, to));
      for (let i=fine+1; i<rows-1; i++) {
        face(at(i, from), at(i+1, from), at(i, to));
        face(at(i, to), at(i+1, from), at(i+1, to));
      }
    }
  }

  /** A flat face with sharp edges, its corners in order around it. */
  function flat(points, kind, open = 1) {
    const facing = unit(cross(plus(points[1], points[0], -1), plus(points[2], points[0], -1)));
    const s = unit(plus(points[1], points[0], -1)), t = cross(facing, s);
    const all = points.map(at => corner(at, facing, dot(at, s), dot(at, t), 9, open, kind));
    for (let i=2; i<all.length; i++) triangle(all[0], all[i-1], all[i]);
  }

  // Directions across a way that turn with it and never spin about it.
  function frames(way) {
    let side;
    return way.map((at, i) => {
      const along = unit(plus(way[Math.min(way.length-1, i+1)], way[Math.max(0, i-1)], -1));
      side ??= cross(along, Math.abs(along[1]) > .9 ? [1,0,0] : [0,1,0]);
      side = unit(plus(side, along, -dot(side, along)));
      return { at, along, side, over:cross(along, side) };
    });
  }

  /**
   * A round tube along a WAY of points. RADIUS is a number, or a function of the share of the way.
   * RAGGED lets it end in teeth that long. FREE says of a cable how freely a point moves, by its share.
   */
  function tube(way, radius, kind, { sides = 14, ragged = 0, open = 1, torn = ragged > 0, free, seed = 0, cap = false } = {}) {
    const wide = typeof radius === 'function' ? radius : () => radius, rows = frames(way), lengths = [0];
    for (let i=1; i<way.length; i++) lengths.push(lengths[i-1]+Math.hypot(...plus(way[i], way[i-1], -1)));
    const end = rows.length-1;
    surface(rows.length, sides+1, kind, (i, j) => {
      const { at, along, side, over } = rows[i], a = (j%sides)*tau/sides, share = i/end, r = wide(share);
      const tooth = i === end ? ragged*chance(seed+(j%sides)*7.3) : 0;
      const spot = plus(plus(plus(at, side, r*Math.cos(a)), over, r*Math.sin(a)), along, tooth);
      return { at:spot, s:j/sides, t:lengths[i]+tooth, tear:free ? free(share) : torn ? lengths[end]-lengths[i] : 9, open };
    }, { flip:true });
    if (cap) for (const [i, turn] of [[0, -1], [end, 1]]) {
      const { at, side, over } = rows[i], r = wide(i/end);
      flat(Array.from({ length:sides }, (_, j) => plus(plus(at, side, r*Math.cos(turn*j*tau/sides)), over, r*Math.sin(turn*j*tau/sides))), kind, open);
    }
  }

  /** A turned part. The PROFILE lists [along the axis, radius, kind]. A corner stays sharp where it bends much. */
  function lathe(origin, axis, profile, { sides = 48, open = 1 } = {}) {
    const [{ side, over }] = frames([origin, plus(origin, axis)]);
    for (let k=1; k<profile.length; k++) {
      const pair = [profile[k-1], profile[k]], kind = profile[k][2] ?? profile[0][2];
      const [dz, dr] = [pair[1][0]-pair[0][0], pair[1][1]-pair[0][1]], long = Math.hypot(dz, dr) || 1;
      const first = used/stride;
      for (const [z, r] of pair) for (let j=0; j<=sides; j++) {
        const a = j*tau/sides, out = plus([0,0,0].map((_, i) => side[i]*Math.cos(a)), over, Math.sin(a));
        corner(plus(plus(origin, axis, z), out, r), unit(plus(out.map(v => v*dz/long), axis, -dr/long)), j/sides*6, z+r, 9, open, kind);
      }
      for (let j=0; j<sides; j++) {
        const a = first+j, c = a+sides+1;
        triangle(a, a+1, c); triangle(a+1, c+1, c);
      }
    }
  }

  /** A bolt with a hexagonal head on its washer. */
  function bolt(at, axis, size, turn = 0) {
    lathe(at, axis, [[0,1.5*size,kinds.machined],[.22*size,1.5*size,kinds.machined],[.22*size,.9*size,kinds.machined]], { sides:14 });
    const [{ side, over }] = frames([at, plus(at, axis)]);
    const ring = (r, z) => Array.from({ length:6 }, (_, j) => { const a = turn+j*tau/6; return plus(plus(plus(at, side, r*size*Math.cos(a)), over, r*size*Math.sin(a)),
      axis, z*size); });
    const foot = ring(1, .2), edge = ring(1, .85), top = ring(.82, 1);
    for (let j=0; j<6; j++) {
      const n = (j+1)%6;
      flat([foot[j], foot[n], edge[n], edge[j]], kinds.bolt);
      flat([edge[j], edge[n], top[n], top[j]], kinds.bolt);
    }
    flat(top, kinds.bolt);
  }

  /** A block with its edges taken off. The AXES are its half lengths as vectors, right-handed. */
  function block(at, axes, kind, bevel = .08, open = 1) {
    const [a, b, c] = axes, spot = (x, y, z) => plus(plus(plus(at, a, x), b, y), c, z);
    const less = axes.map(v => 1-bevel/Math.hypot(...v)), signs = [-1, 1];
    const order = (points, out) => dot(cross(plus(points[1], points[0], -1), plus(points[2], points[0], -1)), out) > 0 ? points : points.reverse();
    const from = points => { const middle = points.reduce((sum, p) => plus(sum, p, 1/points.length), [0,0,0]); return plus(middle, at, -1); };
    const face = points => { const out = from(points); flat(order([...points], out), kind, open); };
    const [x, y, z] = less;
    for (const s of signs) {
      face([[-x,-y],[x,-y],[x,y],[-x,y]].map(([u, v]) => spot(u, v, s)));
      face([[-x,-z],[x,-z],[x,z],[-x,z]].map(([u, v]) => spot(u, s, v)));
      face([[-y,-z],[y,-z],[y,z],[-y,z]].map(([u, v]) => spot(s, u, v)));
      for (const q of signs) {
        face([spot(-x,s*y,q), spot(x,s*y,q), spot(x,s,q*z), spot(-x,s,q*z)]);
        face([spot(s*x,-y,q), spot(s*x,y,q), spot(s,y,q*z), spot(s,-y,q*z)]);
        face([spot(s*x,q,-z), spot(s*x,q,z), spot(s,q*y,z), spot(s,q*y,-z)]);
        for (const o of signs) face([spot(s*x,q*y,o), spot(s*x,q,o*z), spot(s,q*y,o*z)]);
      }
    }
  }

  return { surface, flat, tube, lathe, bolt, block, frames, size:() => count,
    finish:() => ({ corners:corners.subarray(0, used), faces:faces.subarray(0, count) }) };
}

/** A smooth way through a few marks. */
export function curve(marks, steps = 10) {
  const at = i => marks[clamp(i, 0, marks.length-1)], way = [];
  for (let i=0; i<marks.length-1; i++) for (let k=0; k<steps; k++) {
    const t = k/steps, [a, b, c, d] = [at(i-1), at(i), at(i+1), at(i+2)];
    way.push(b.map((v, j) => .5*(2*v+(c[j]-a[j])*t+(2*a[j]-5*v+4*c[j]-d[j])*t*t+(3*v-a[j]-3*c[j]+d[j])*t*t*t)));
  }
  return [...way, marks.at(-1)];
}
