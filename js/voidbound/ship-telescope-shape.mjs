import { stationAt } from './ship-telescope-path.mjs';
import { secondAt, sleeves, tub } from './ship-telescope-sizes.mjs';
import { bearingFittings, tubeFittings } from './telescope-fittings.mjs';

// The large telescope of the Stargazer and the piece of hull around it, as triangles. One length is 2.25 metres: the main mirror is
// 8 of them wide, 18 metres. The parts: the hull, which stands still, the fork, which turns on a round track, the
// tube, which tips between its arms, and two sleeves that slide out of the tube. Each part has a frame of its own: x to the side, y up, z the way it looks.
export const parts = { hull:0, fork:1, tube:2, first:3, second:4 };
export const kinds = { brass:0, steel:1, gold:2, black:3, bright:4, rubber:5, amber:6, blue:7, plate:8, mirror:9 };
/** Numbers for each corner: the place, the way it faces, then the kind, a number of chance and the part. */
export const stride = 9;
/** The main mirror: hexagons so wide from side to side, with their middles on this lattice. Its middle one is left out. */
/** The small lamps for those who work here: the part they are fixed to, the place, how strong, and how warm. */
export const lamps = [[1, -5.95, 2.35, -2.32, .22, 1], [1, -5.95, 4.35, -1.86, .20, 1], [1, 5.95, 3.2, -2.12, .22, 1],
  [1, -3.6, 1.30, -4.9, .9, 1], [1, .2, 1.30, -6.0, .5, 1], [1, 3.9, 1.30, -4.9, .9, 1], [1, -6.75, 1.2, .6, .35, 0], [1, -3.4, 1.30, 4.9, .9, 1], [1, 3.4, 1.30, 4.9, .9, 1]];
export const hexagon = 8/7, mirrorAt = -1.9, focus = 17;

const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x/l); }, minus = (a, b) => a.map((v, i) => v-b[i]), plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], turn = 2*Math.PI, person = 1/2.25;
const chances = seed => () => { seed = seed+0x6D2B79F5|0; let t = Math.imul(seed^seed>>>15, 1|seed); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };

export function buildTelescope(fine = 1) {
  const out = [], chance = chances(7);
  let part = 0, shift = p => p;
  const corner = (p, n, kind, own) => out.push(...shift(p), ...n, kind, own, part);
  const four = (a, b, c, d, n, kind, own) => { const [na, nb, nc, nd] = Array.isArray(n[0]) ? n : [n, n, n, n]; corner(a, na, kind, own); corner(b, nb, kind, own); corner(c, nc, kind, own); corner(a, na, kind, own); corner(c, nc, kind, own); corner(d, nd, kind, own); };

  /** A block with worn edges. AXES are its own x, y and z. WARP bends its corners, for blocks that get thinner. */
  function block(middle, half, kind, { axes = [[1,0,0],[0,1,0],[0,0,1]], edge = .02, warp = p => p, own = chance() } = {}) {
    const e = Math.min(edge, .45*Math.min(...half));
    const at = (s, a) => { const q = warp(s.map((v, i) => v*(half[i]-(i === a ? 0 : e)))); return [0, 1, 2].map(i => middle[i]+q[0]*axes[0][i]+q[1]*axes[1][i]+q[2]*axes[2][i]); };
    const facing = (s, a) => axes[a].map(v => v*s[a]);
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const b = (a+1)%3, c = (a+2)%3, make = (p, q) => { const v = [0, 0, 0]; v[a] = s; v[b] = p; v[c] = q; return v; };
      const [p, q, r, t] = [make(-1, -1), make(1, -1), make(1, 1), make(-1, 1)];
      // The true way it faces, also where the block is bent.
      const P = at(p, a), Q = at(q, a), R = at(t, a), n = unit(cross(minus(Q, P), minus(R, P))), f = facing(p, a), way = n[0]*f[0]+n[1]*f[1]+n[2]*f[2] < 0 ? n.map(v => -v) : n;
      four(P, Q, at(r, a), R, way, kind, own);
      for (const z of [-1, 1]) { const u = [0, 0, 0], v = [0, 0, 0]; u[a] = s; u[b] = z; u[c] = -1; v[a] = s; v[b] = z; v[c] = 1; four(at(u, a), at(v, a), at(v, b), at(u, b), [facing(u, a), facing(v, a), facing(v, b), facing(u, b)], kind, own); }
    }
  }
  /** Two ways across a line. */
  const beside = way => { const a = unit(cross(way, Math.abs(way[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); return [a, cross(way, a)]; };
  /** A round bar along points, with closed ends. */
  function bar(points, radius, kind, sides = 12, own = chance()) {
    const n = Math.max(5, Math.round(sides*fine)), rings = points.map((p, i) => ({ p, way:unit(minus(points[Math.min(points.length-1, i+1)], points[Math.max(0, i-1)])) }));
    let [a] = beside(rings[0].way);
    const round = rings.map(({ p, way }) => { a = unit(plus(a, way, -(a[0]*way[0]+a[1]*way[1]+a[2]*way[2]))); const b = cross(way, a); return Array.from({ length:n+1 }, (_, k) => { const t = k/n*turn, w = plus(a.map(v => v*Math.cos(t)), b, Math.sin(t)); return [plus(p, w, radius), w]; }); });
    for (let i = 0; i+1 < round.length; i++) for (let k = 0; k < n; k++) { const [p, q, r, s] = [round[i][k], round[i][k+1], round[i+1][k+1], round[i+1][k]]; four(p[0], q[0], r[0], s[0], [p[1], q[1], r[1], s[1]], kind, own); }
    for (const [i, s] of [[0, -1], [rings.length-1, 1]]) for (let k = 0; k < n; k++) { const w = rings[i].way.map(v => v*s); corner(rings[i].p, w, kind, own); corner(round[i][k][0], w, kind, own); corner(round[i][k+1][0], w, kind, own); }
  }
  /** Something turned on a lathe around a line: pairs of a radius and a place on the line. Each stretch is flat. FROM and TO cut a piece out. */
  function turned(middle, way, profile, kind, { sides = 96, from = 0, to = 1, own = chance() } = {}) {
    const [a, b] = beside(way), n = sides <= 8 ? sides : Math.max(8, Math.round(sides*fine)), at = (r, z, t) => plus(plus(plus(middle, a, r*Math.cos(t)), b, r*Math.sin(t)), way, z);
    for (let i = 0; i+1 < profile.length; i++) {
      const [[r, z], [s, w]] = [profile[i], profile[i+1]], l = Math.hypot(s-r, w-z) || 1, nr = (w-z)/l, nz = (r-s)/l;
      for (let k = 0; k < n; k++) { const t = (from+(to-from)*k/n)*turn, u = (from+(to-from)*(k+1)/n)*turn, f = v => plus(plus(a.map(x => x*nr*Math.cos(v)), b, nr*Math.sin(v)), way, nz); four(at(r, z, t), at(r, z, u), at(s, w, u), at(s, w, t), [f(t), f(u), f(u), f(t)], kind, own); }
    }
  }
  /** Bolts on a circle. */
  function bolts(middle, way, radius, count, size, kind = kinds.bright) {
    const [a, b] = beside(way); for (let k = 0; k < count; k++) { const t = (k+.5)/count*turn, p = plus(plus(middle, a, radius*Math.cos(t)), b, radius*Math.sin(t)); turned(p, way, [[size, 0], [size, size*.8], [0, size]], kind, { sides:6 }); }
  }
  const { brass, steel, gold, black, bright, rubber, amber, blue, plate, mirror } = kinds;
  const Z = [0, 0, 1], X = [1, 0, 0], Y = [0, 1, 0], onRing = (r, t, z) => [r*Math.cos(t), r*Math.sin(t), z];

  // ---- The tube. Its middle is where the two bearings hold it.
  part = parts.tube;
  const { back, mouth, wide } = tub, dish = r => mirrorAt+r*r/(4*focus), round = 240;
  // The main mirror: 36 hexagons with a thin coat of gold, each a little apart from the next.
  const places = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.abs(i+j) <= 3 && (i || j)) places.push([hexagon*(i+j/2), hexagon*j*Math.sqrt(3)/2]);
  for (const [x, y] of places) {
    const n = unit([-x/(2*focus), -y/(2*focus), 1]), a0 = unit(minus(X, n.map(v => v*n[0]))), b0 = cross(n, a0), middle = [x, y, dish(Math.hypot(x, y))], own = chance();
    const rim = (size, deep) => Array.from({ length:7 }, (_, k) => { const t = (k+.5)/6*turn; return plus(plus(plus(middle, a0, size*Math.cos(t)), b0, size*Math.sin(t)), n, -deep); });
    const R = (hexagon/2-.022)/Math.cos(Math.PI/6), front = rim(R-.012, 0), edge = rim(R, .012), low = rim(R, .10);
    for (let k = 0; k < 6; k++) { const t = (k+1)/6*turn, side = plus(a0.map(v => v*Math.cos(t)), b0, Math.sin(t)); corner(middle, n, gold, own); corner(front[k], n, gold, own); corner(front[k+1], n, gold, own); four(front[k], front[k+1], edge[k+1], edge[k], unit(plus(side, n)), gold, own); four(edge[k], edge[k+1], low[k+1], low[k], side, black, own); }
  }
  turned([0, 0, mirrorAt-.14], Z, [[0, 0], [4.2, .28]], black, { sides:96 });
  turned([0, 0, mirrorAt-.1], Z, [[.50, 0], [.50, .95], [.40, 1.5], [.36, 1.5], [.36, 0]], black, { sides:64 }); turned([0, 0, mirrorAt+1.36], Z, [[.405, 0], [.415, .02], [.405, .05]], bright, { sides:64 });
  // The tube itself: twelve smooth plates between two strong rings, dark inside.
  turned([0, 0, 0], Z, [[wide-.16, mouth], [wide-.16, back]], black, { sides:round });
  for (let k = 0; k < 12; k++) { const a = (k+.004)/12, b = (k+.996)/12; turned([0, 0, 0], Z, [[wide-.03, back+.55], [wide, back+.58], [wide, -.95], [wide-.03, -.92]], plate, { sides:40, from:a, to:b }); turned([0, 0, 0], Z, [[wide-.03, .92], [wide, .95], [wide, mouth-.42], [wide-.03, mouth-.39]], plate, { sides:40, from:a, to:b }); }
  turned([0, 0, 0], Z, [[wide-.04, back+.5], [wide-.04, mouth-.3]], black, { sides:round });
  turned([0, 0, 0], Z, [[wide-.04, -.94], [wide+.16, -.90], [wide+.20, -.84], [wide+.20, -.60], [wide+.12, -.54], [wide+.12, .54], [wide+.20, .60], [wide+.20, .84], [wide+.16, .90], [wide-.04, .94]], steel, { sides:round });
  for (let k = 0; k < 24; k++) { const t = (k+.5)/24*turn, w = onRing(1, t, 0), v = [-w[1], w[0], 0]; block(plus([0, 0, 0], w, wide+.15), [.04, .05, .50], steel, { axes:[w, v, Z], edge:.012 }); for (const z of [-.72, .72]) turned(plus([0, 0, z], w, wide+.20), w, [[.035, 0], [.035, .022], [0, .026]], bright, { sides:6 }); }
  turned([0, 0, mouth], Z, [[wide-.03, -.40], [wide+.10, -.36], [wide+.14, -.30], [wide+.14, -.04], [wide+.10, .01], [wide-.20, .01], [wide-.20, -.40]], steel, { sides:round });
  turned([0, 0, mouth], Z, [[wide+.02, .014], [wide+.06, .035], [wide-.10, .035], [wide-.14, .014]], brass, { sides:round });
  for (const s of [-1, 1]) { turned([s*4.7, 0, 0], [s, 0, 0], [[1.45, 0], [1.45, .22], [1.38, .28], [.95, .28], [.95, .62], [0, .62]], bright, { sides:72 }); bolts([s*4.98, 0, 0], [s, 0, 0], 1.18, 28, .036); }
  // The closed back: a flat cone with ribs, and the room with the instruments behind it.
  turned([0, 0, back], Z, [[wide-.03, .56], [wide+.10, .52], [wide+.14, .46], [wide+.14, .10], [wide+.06, .0], [wide-.12, -.06], [2.02, -.92], [1.72, -.98]], steel, { sides:round });
  turned([0, 0, back], Z, [[wide+.145, .24], [wide+.165, .25], [wide+.165, .31], [wide+.145, .32]], brass, { sides:round });
  for (let k = 0; k < 12; k++) { const t = (k+.5)/12*turn, w = onRing(1, t, 0), v = [-w[1], w[0], 0], down = unit(plus(w.map(q => q*2.60), Z, .86)); block(plus([0, 0, back-.52], w, 3.30), [1.34, .045, .11], steel, { axes:[down, v, cross(down, v)], edge:.012 }); }
  turned([0, 0, back-.9], [0, 0, -1], [[1.78, -.1], [1.78, .10], [1.70, .16], [1.52, .16], [1.52, 1.10], [1.44, 1.20], [.92, 1.20], [.92, 1.75], [.84, 1.83], [0, 1.83]], steel, { sides:120 });
  bolts([0, 0, back-1.06], [0, 0, -1], 1.62, 32, .026); turned([0, 0, back-1.62], Z, [[1.525, -.05], [1.545, -.04], [1.545, .04], [1.525, .05]], brass, { sides:120 });
  for (let k = 0; k < 4; k++) { const t = k/4*turn+.5, w = onRing(1, t, 0), v = [-w[1], w[0], 0]; block(plus([0, 0, back-1.55], w, 1.66), [.17, .30, .32], k%2 ? plate : steel, { axes:[w, v, Z], edge:.02 }); for (const o of [-.06, .06]) bar([plus(plus([0, 0, back-1.35], w, 1.8), v, o), plus(plus([0, 0, back-1.15], w, 2.1), v, o), plus(plus([0, 0, back-.80], w, 2.8), v, o), plus(plus([0, 0, back-.18], w, 4.62), v, o)], .024, rubber, 8); }
  for (const t of [.9, 2.2]) turned(onRing(.62, t, back-2.73), [0, 0, -1], [[.03, 0], [.03, .02], [0, .02]], t < 1 ? amber : blue, { sides:12 });
  // Handles for people in suits, along the tube.
  for (const t of [2.55, 3.05, 3.55]) for (const z of [-2.2, -1.5, 1.4]) bar([onRing(wide, t, z-.12), onRing(wide+.08, t, z-.11), onRing(wide+.08, t, z+.11), onRing(wide, t, z+.12)], .011, bright, 6);
  // The second mirror on four thin blades.
  for (let k = 0; k < 4; k++) { const t = (k+.5)/4*turn, w = onRing(1, t, 0), a = plus([0, 0, mouth-.5], w, 4.34), b = plus([0, 0, secondAt+.35], w, .52), way = unit(minus(b, a)), l = Math.hypot(...minus(b, a)), v = [-w[1], w[0], 0]; block(a.map((q, i) => (q+b[i])/2), [l/2, .035, .11], steel, { axes:[way, v, cross(way, v)], edge:.012 }); block(plus([0, 0, mouth-.5], w, 4.02), [.20, .26, .20], steel, { axes:[w, v, Z], edge:.04 }); bolts(plus([0, 0, mouth-.29], w, 4.02), Z, .13, 4, .022); }
  // They end in a strong ring that is part of the wall of the tube.
  turned([0, 0, mouth-.5], Z, [[wide-.18, -.16], [3.92, -.16], [3.88, -.12], [3.88, .12], [3.92, .16], [wide-.18, .16]], steel, { sides:round });
  turned([0, 0, secondAt], Z, [[0, 0], [.50, 0]], mirror, { sides:72 }); turned([0, 0, secondAt], Z, [[.50, .02], [.50, -.03], [.55, -.03], [.59, .03], [.59, .55], [.50, .66], [.30, .72], [0, .72]], steel, { sides:72 }); turned([0, 0, secondAt], Z, [[.592, .08], [.605, .09], [.605, .14], [.592, .15]], brass, { sides:72 });

  // ---- The light shade: two sleeves that come out of the tube one after the other, like an old spyglass.
  for (const [k, on] of [[0, parts.first], [1, parts.second]]) {
    part = on; const r = sleeves.wide[k], { from, to } = sleeves;
    turned([0, 0, 0], Z, [[r-.05, from], [r-.05, to]], black, { sides:round });
    for (let q = 0; q < 12; q++) turned([0, 0, 0], Z, [[r-.01, from+.02], [r, from+.04], [r, to-.32], [r-.01, to-.30]], plate, { sides:40, from:(q+.003)/12, to:(q+.997)/12 });
    turned([0, 0, 0], Z, [[r-.012, from], [r-.012, to]], black, { sides:round });
    turned([0, 0, 0], Z, [[r-.01, to-.30], [r+.05, to-.27], [r+.07, to-.22], [r+.07, to-.03], [r+.04, to], [r-.06, to], [r-.06, to-.30]], steel, { sides:round });
    turned([0, 0, 0], Z, [[r+.02, to+.003], [r, to+.022], [r-.04, to+.022], [r-.06, to+.003]], brass, { sides:round });
    // Rails that guide it, and rings inside that swallow stray light.
    for (let q = 0; q < 6; q++) { const t = (q+.5)/6*turn, w = onRing(1, t, 0); block(plus([0, 0, (from+to)/2-.15], w, r+.02), [.025, .06, (to-from)/2-.2], bright, { axes:[w, [-w[1], w[0], 0], Z], edge:.008 }); }
    for (let q = 0; q < 7; q++) turned([0, 0, from+.4+.75*q], Z, [[r-.05, 0], [r-.17, .010], [r-.05, .02]], black, { sides:round });
  }

  // ---- The fork. It stands on a turntable.
  part = parts.fork;
  const high = stationAt.high;
  turned([0, 0, 0], Y, [[6.55, .42], [6.62, .48], [6.62, .86], [6.55, .92], [0, .92]], steel, { sides:200 });
  for (let k = 0; k < 20; k++) { const t = (k+.5)/20*turn, r = [Math.cos(t), 0, Math.sin(t)]; block(plus([0, .67, 0], r, 6.57), [.05, .15, 1.0], plate, { axes:[r, Y, [-r[2], 0, r[0]]], edge:.012 }); }
  for (let k = 0; k < 24; k++) { const t = (k+.5)/24*turn, r = [Math.cos(t), 0, Math.sin(t)], s = [-r[2], 0, r[0]]; block(plus([0, .30, 0], r, 6.30), [.30, .18, .26], steel, { axes:[r, Y, s], edge:.02 }); turned(plus([0, .23, 0], r, 6.50), r, [[.17, -.1], [.17, .16], [.05, .16], [0, .17]], bright, { sides:28 }); }
  for (const s of [-1, 1]) {
    // Each arm is a hollow box that gets slimmer towards its bearing, with plates on it and ribs between them.
    const thin = ([x, y, z]) => [x, y, z*(1-.52*(y+2.35)/4.7)];
    block([s*5.95, 3.25, 0], [.42, 2.35, 2.0], steel, { warp:thin, edge:.04 });
    const across = y => 2.0*(1-.52*(y-.9)/4.7);
    for (const o of [-1, 1]) for (let row = 0; row < 2; row++) for (let col = 1; col < 2; col++) {
      const y = 2.02+2.15*row, h = 1.06, side = z => ([x, v, q]) => { const wide = across(y+v)*.96, mid = (col-1)*2/3*wide; return [x, v, mid+q*wide*.94]; };
      block([s*5.95+o*.435, y, 0], [.02, h, 1], plate, { edge:.010, warp:side() });
    }
    for (const z of [-1, 1]) for (let row = 0; row < 3; row++) { const y = 1.65+1.46*row, d = across(y); block([s*5.95, y, z*d], [.34, .70, .022], plate, { edge:.014, axes:[X, unit([0, 1, -z*.22]), unit([0, z*.22, 1])] }); }
    // Doors with a frame, hinges and a handle, conduits in clamps, and a rib along each edge.
    for (const o of [-1, 1]) {
      const w = s*5.95+o*.458;
      for (const [y, z, h, d] of [[1.72, .35, .42, .24], [3.62, -.05, .36, .30], [2.75, -.55, .20, .20]]) {
        block([w, y, z], [.012, h, d], steel, { edge:.006 }); block([w+o*.012, y, z], [.010, h-.03, d-.03], plate, { edge:.008 });
        for (const v of [-.6, .6]) bar([[w+o*.025, y+v*h-.04, z+d-.015], [w+o*.025, y+v*h+.04, z+d-.015]], .013, bright, 8);
        bar([[w+o*.02, y-.05, z-d+.07], [w+o*.045, y-.045, z-d+.07], [w+o*.045, y+.045, z-d+.07], [w+o*.02, y+.05, z-d+.07]], .008, bright, 6);
      }
      for (const [z, q] of [[.62, .034], [.72, .022], [.80, .022]]) { bar([[w+o*.03, .95, z*1.45], [w+o*.03, 2.6, z*1.12], [w+o*.03, 5.0, z*.72]], q, q > .03 ? steel : rubber, 10); }
      for (let k = 0; k < 9; k++) { const y = 1.2+.45*k, z = y < 2.6 ? 1.45-(y-.95)*.2 : 1.12-(y-2.6)*.1667; block([w+o*.03, y, .71*z], [.035, .022, .15*z], bright, { edge:.006 }); }
      for (const z of [-1, 1]) bar([[s*5.95+o*.42, .95, z*across(.95)], [s*5.95+o*.42, 5.55, z*across(5.55)]], .024, steel, 8);
    }
    // The bearing: a housing with a cap and bolts, on the outside the motor that tips the tube.
    turned([s*5.42, high, 0], [s, 0, 0], [[.98, 0], [1.42, 0], [1.50, .08], [1.50, .92], [1.42, 1.0], [1.12, 1.0], [1.12, 1.14], [1.02, 1.22], [.45, 1.22], [.45, 1.62], [.38, 1.7], [0, 1.7]], steel, { sides:120 });
    turned([s*5.42, high, 0], [s, 0, 0], [[1.125, 1.02], [1.16, 1.02], [1.16, 1.10], [1.125, 1.13]], brass, { sides:120 }); turned([s*5.42, high, 0], [s, 0, 0], [[1.40, -.004], [1.02, -.004], [.99, .03]], brass, { sides:120 }); turned([s*5.42, high, 0], [s, 0, 0], [[.462, 1.30], [.475, 1.31], [.475, 1.50], [.462, 1.51]], brass, { sides:64 });
    bolts([s*6.42, high, 0], [s, 0, 0], 1.27, 32, .034); bolts([s*5.42, high, 0], [-s, 0, 0], 1.2, 32, .034); turned([s*5.42, high, 0], [s, 0, 0], [[1.50, .30], [1.54, .30], [1.54, .70], [1.50, .70]], steel, { sides:96 });
    block([s*6.62, high-1.45, .55], [.26, .42, .34], steel, { edge:.03 }); turned([s*6.62, high-1.45, .2], [0, 0, -1], [[.24, 0], [.24, .7], [.19, .76], [0, .76]], bright, { sides:32 });
    for (const [z, k] of [[-1.1, amber], [1.1, blue]]) turned([s*6.40, 5.2, z*.75], [s, 0, 0], [[.03, 0], [.03, .02], [0, .02]], k, { sides:12 });
    for (const z of [-1.55, -.5, .5, 1.55]) for (const o of [-1, 1]) block([s*5.95+o*.62, 1.28, z], [.24, .38, .03], steel, { edge:.01, warp:([x, y, q]) => [o*x > 0 && y > 0 ? -o*.22 : x, y, q] });
    // A ladder for people goes up the back of the arm, inside a cage of hoops: someone has to grease the bearing.
    const lean = unit([0, 1, .225]), foot = [s*5.95, .95, -2.13], step = .30*person, count = Math.floor(4.75/step);
    for (const x of [-.24, .24]) bar([plus(foot, [x*person, 0, 0]), plus(plus(foot, [x*person, 0, 0]), lean, 4.9)], .030*person, bright, 7);
    for (let k = 1; k < count; k++) { const p = plus(foot, lean, step*k); bar([plus(p, [-.24*person, 0, 0]), plus(p, [.24*person, 0, 0])], .018*person, bright, 5); }
    for (let k = 0; k < 9; k++) { const p = plus(foot, lean, 1.0+.46*k); bar(Array.from({ length:9 }, (_, i) => { const t = i/8*Math.PI; return plus(p, [-.40*person*Math.cos(t), 0, -.72*person*Math.sin(t)]); }), .017*person, bright, 5); }
    for (const t of [.25, .5, .75]) bar([plus(plus(foot, lean, 1), [-.40*person*Math.cos(t*Math.PI), 0, -.72*person*Math.sin(t*Math.PI)]), plus(plus(foot, lean, 4.68), [-.40*person*Math.cos(t*Math.PI), 0, -.72*person*Math.sin(t*Math.PI)])], .014*person, bright, 5);
    // Cables hang in a loop from the arm to the tube, long enough for every angle.
    for (let k = 0; k < 6; k++) bar(Array.from({ length:19 }, (_, i) => { const t = i/18; return [s*(5.5-.55*t)-.035*k*s, 5.0-.4*t-(1.5+.10*k)*4*t*(1-t)*.62, -1.35-.07*k+.45*t]; }), k%3 ? .022 : .032, k%2 ? rubber : steel, 8);
  }
  // Between the arms a cross beam, cabinets, and a gangway with a rail for people.
  block([0, 1.25, 1.2], [5.5, .30, .35], steel, { edge:.03 }); block([0, 1.25, -1.3], [5.5, .26, .30], steel, { edge:.03 });
  for (let k = 0; k < 5; k++) block([-4.0+2*k, 1.26, -1.615], [.98, .20, .018], plate, { edge:.012 });
  // Two pumps press oil under the bearings: a motor, a tank, and pipes that run to the arms.
  for (const s of [-1, 1]) {
    const x = s*2.9, z = -2.75, y = .92;
    block([x, y+.05, z], [.85, .05, .42], steel, { edge:.015 }); turned([x-s*.55, y+.36, z], [s, 0, 0], [[0, -.02], [.20, 0], [.24, .04], [.24, .62], [.20, .66], [0, .66]], steel, { sides:40 }); for (let k = 0; k < 12; k++) turned([x-s*.48+s*.045*k, y+.36, z], [s, 0, 0], [[.24, 0], [.265, .004], [.265, .014], [.24, .018]], bright, { sides:40 });
    turned([x+s*.50, y+.10, z], Y, [[.23, 0], [.23, .52], [.19, .60], [.06, .64], [.06, .70], [0, .70]], plate, { sides:40 }); turned([x+s*.50, y+.44, z], Y, [[.235, 0], [.245, .01], [.245, .04], [.235, .05]], bright, { sides:40 });
    bar([[x+s*.15, y+.36, z], [x+s*.28, y+.36, z]], .07, bright, 14); bar([[x+s*.50, y+.75, z], [x+s*.50, y+.86, z], [x+s*.60, y+.92, z], [x+s*1.6, y+.92, z+.2], [x+s*2.2, y+.92, z+.55], [x+s*2.62, y+.92, z+.75]], .035, steel, 10); bar([[x+s*.62, y+.20, z-.1], [x+s*1.1, y+.12, z-.05], [x+s*2.0, y+.12, z+.3], [x+s*2.7, y+.14, z+.7]], .028, rubber, 8);
    turned([x+s*.50, y+.52, z-.235], [0, 0, -1], [[.05, 0], [.05, .02], [.042, .024], [0, .024]], bright, { sides:20 });
  }
  const rail = (r, posts, from, to, y) => { const at = (t, h) => [r*Math.cos(t), y+h, r*Math.sin(t)]; for (const h of [1.1, .75, .4]) bar(Array.from({ length:posts*2+1 }, (_, k) => at(from+(to-from)*k/posts/2, h*person)), (h > 1 ? .030 : .018)*person, bright, 6); for (let k = 0; k <= posts; k++) bar([at(from+(to-from)*k/posts, 0), at(from+(to-from)*k/posts, 1.1*person)], .024*person, bright, 6); };
  rail(6.42, 26, Math.PI*1.13, Math.PI*1.87, .92); rail(6.42, 26, Math.PI*.13, Math.PI*.87, .92);

  // The working lamps themselves: a little hood over a bright glass.
  for (const [on, x, y, z, , warm] of lamps) { part = on; const to = Y; turned([x, y, z], to, [[.035, -.02], [.035, .012], [0, .014]], warm ? amber : blue, { sides:14 }); turned([x, y, z], to, [[.040, -.05], [.058, -.02], [.058, .035]], black, { sides:14 }); bar([plus([x, y, z], to, -.05), plus([x, y, z], to, -.35)], .010, bright, 6); }

  // ---- The hull. It falls away on all sides, because a ship is round.
  part = parts.hull;
  const [tx, , tz] = stationAt.place, fall = (x, z) => { const d = Math.max(0, Math.hypot(x-tx, .8*(z-tz))-11); return .0030*d*d+.000009*d*d*d; };
  const here = ([x, y, z]) => [x+tx, y, z+tz], move = ([x, y, z]) => [x, y-fall(x, z), z];
  shift = p => move(here(p));
  // The track: two rails on sleepers in a round trench, with a rim around it.
  turned([0, 0, 0], Y, [[5.9, .02], [7.3, .02]], black, { sides:200 });
  for (const r of [6.36, 6.82]) turned([0, 0, 0], Y, [[r-.06, .05], [r-.06, .10], [r-.02, .11], [r-.02, .17], [r-.05, .18], [r-.05, .23], [r+.05, .23], [r+.05, .18], [r+.02, .17], [r+.02, .11], [r+.06, .10], [r+.06, .05]], bright, { sides:220 });
  for (let k = 0; k < 144; k++) { const t = k/144*turn, r = [Math.cos(t), 0, Math.sin(t)]; block(plus([0, .035, 0], r, 6.6), [.55, .03, .07], steel, { axes:[r, Y, [-r[2], 0, r[0]]], edge:.01 }); }
  turned([0, 0, 0], Y, [[7.26, .02], [7.26, .34], [7.34, .42], [8.05, .42], [8.15, .32], [8.15, -.2]], plate, { sides:220 }); turned([0, 0, 0], Y, [[7.98, .425], [8.06, .425], [8.12, .37]], brass, { sides:220 });
  bolts([0, .42, 0], Y, 7.55, 48, .026);
  rail(7.85, 70, -Math.PI*.62, Math.PI*.36, .42); rail(7.85, 36, Math.PI*.44, Math.PI*.98, .42);
  shift = move;
  // The plates: a field cut again and again, no two alike, with a little step between them.
  const free = (x, z, w, d) => Math.hypot(Math.max(Math.abs(x-tx)-w, 0), Math.max(Math.abs(z-tz)-d, 0)) > 8.10;
  const lay = (x0, z0, x1, z1, deep) => {
    const w = x1-x0, d = z1-z0, x = (x0+x1)/2, z = (z0+z1)/2, near = Math.hypot(x-tx, z-tz) < 26, calm = Math.sin(.21*x+1.1)+Math.sin(.17*z+.09*x+.4) > .25, most = calm ? 9 : near ? 4.4 : z < 95 ? 7.5 : 15;
    if (deep > 0 && (w > most || d > most*1.25 || (Math.max(w, d) > most*.5 && chance() < .35))) { if (w*1.35 > d) { const c = x0+w*(.32+.36*chance()); lay(x0, z0, c, z1, deep-1); lay(c, z0, x1, z1, deep-1); } else { const c = z0+d*(.32+.36*chance()); lay(x0, z0, x1, c, deep-1); lay(x0, c, x1, z1, deep-1); } return; }
    if (!free(x, z, w/2, d/2)) { if (Math.max(w, d) > .3 && Math.hypot(x-tx, z-tz)+Math.hypot(w, d)/2 > 8.1) (w > d ? [[x0, z0, x, z1], [x, z0, x1, z1]] : [[x0, z0, x1, z], [x0, z, x1, z1]]).forEach(c => lay(...c, 0)); return; }
    const y = -.12+.022*chance(), pick = chance();
    block([x, y-.2, z], [w/2-.010, .2, d/2-.010], pick < .8 ? plate : steel, { edge:.006 });
    // Whole stretches of the hull are smooth. Elsewhere on most plates lies thicker armour in one or two pieces with cut corners, and between them runs a channel with pipes.
    if (Math.min(w, d) > 1.5 && Math.hypot(x-tx, z-tz) < 75 && !calm && chance() < .74) {
      const long = w > d, half = Math.max(w, d)/2, broad = Math.min(w, d)/2, split = (.35+.3*chance())*2*half-half, tall = .05+.09*chance(), put = (from, to, u, v, kind) => {
        const m = (from+to)/2, l = (to-from)/2-.07, q = ([a, b, c]) => { const e = 1-Math.max(0, (Math.abs(long ? a : c)/l-.55))*.30; return long ? [a, b, c*e] : [a*e, b, c]; };
        if (l > .2) block(long ? [x+m, y+tall/2, z+u] : [x+u, y+tall/2, z+m], long ? [l, tall/2+.02, v] : [v, tall/2+.02, l], kind, { edge:.022, warp:q });
      };
      const channel = .16+.10*chance(), aside = (chance()-.5)*broad*.7; put(-half, split, aside-channel-(broad+aside-channel)/2, (broad+aside-channel)/2-.06, plate); put(-half, split, aside+channel+(broad-aside-channel)/2, (broad-aside-channel)/2-.06, plate); if (chance() < .7) put(split, half, 0, broad*.86, plate);
      for (const [o, r] of [[-.07, .035], [.0, .05], [.08, .026]]) bar(long ? [[x-half+.05, y+r+.01, z+aside+o], [x+split-.05, y+r+.01, z+aside+o]] : [[x+aside+o, y+r+.01, z-half+.05], [x+aside+o, y+r+.01, z+split-.05]], r, r > .04 ? steel : r > .03 ? brass : rubber, 7);
      if (chance() < .55) { const at = (split-half)/2, o = [long ? x+at : x+aside, y+.09, long ? z+aside : z+at]; block(o, [.17, .10, .17], bright, { edge:.03 }); }
      return;
    }
    // Here and there a hatch, a vent, a box or a drum.
    const what = chance()*1.7, room = Math.min(1.6, w, d); if (room < .5 || z > 90 || calm && chance() < .6) return;
    if (what < .22) { block([x, y+.006, z], [room*.30, .012, room*.22], steel, { edge:.006 }); for (const o of [-1, 1]) turned([x+o*room*.2, y+.018, z], Y, [[.030, 0], [.030, .012], [0, .014]], bright, { sides:12 }); }
    else if (what < .34) for (let k = 0; k < 7; k++) block([x, y+.004, z+(k-3)*room*.05], [room*.22, .010, room*.014], steel, { edge:.003, axes:[X, unit([0, 1, .4]), unit([0, -.4, 1])] });
    else if (what < .48) { turned([x, y, z], Y, [[.17, 0], [.17, .014], [.14, .020], [0, .020]], bright, { sides:36 }); bolts([x, y+.012, z], Y, .155, 8, .010); }
    else if (what < .60) bar([[x-.12, y, z], [x-.12, y+.07, z], [x-.09, y+.085, z], [x+.09, y+.085, z], [x+.12, y+.07, z], [x+.12, y, z]], .011, bright, 6);
    else if (what < .68) turned([x, y+.004, z], Y, [[.022, 0], [.022, .012], [0, .012]], amber, { sides:12 });
  };
  for (let i = 0; i < 12; i++) for (let j = 0; j < 10; j++) lay(-44+12*i, 6+15*j, -32+12*i, 21+15*j, 6);
  // Pipes run along the keel, held by clamps.
  for (const [x, r, k] of [[-7.6, .10, steel], [-7.33, .06, steel], [-7.1, .10, steel], [15.0, .14, steel], [15.4, .10, steel]]) { bar(Array.from({ length:26 }, (_, i) => [x, r+.03, 7+3.6*i]), r, k, 14); for (let i = 0; i < 24; i++) block([x, r+.01, 8+2.6*i], [r*1.3, r+.035, .035], steel, { edge:.012 }); }
  // Beyond, the ship goes on: low houses with windows, a mast, and the two arches of her drive.
  // Each is built in two steps with worn, slanted shoulders, bands of ribs, pipes in clamps and a rail on the roof. A deck where people work has a short row of round ports.
  const house = (x, z, w, h, d, ports) => {
    const slant = q => ([a, b, c]) => [a*(1-q*(b+h)/(2*h)), b, c*(1-q*(b+h)/(2*h))];
    block([x, .25, z], [w+.5, .45, d+.5], steel, { edge:.12 }); block([x, h, z], [w, h, d], plate, { edge:.14, warp:slant(.14) }); block([x+w*.12, 2*h+.42, z+d*.1], [w*.56, .46, d*.6], plate, { edge:.12 });
    const front = z-d-.02, ribs = Math.round(w/.55);
    for (let k = 0; k <= ribs; k++) { const at = -w+2*w*k/ribs; block([x+at*.96, h*.92, front+.02+d*.07], [.05, h*.86, .10], steel, { edge:.02, axes:[X, unit([0, 1, d*.07/h]), unit([0, -d*.07/h, 1])] }); }
    for (const [y, r] of [[.72, .09], [.98, .055], [1.16, .055]]) if (y < 2*h-.3) { bar([[x-w*.97, y, front-.10], [x+w*.97, y, front-.10]], r, y < .9 ? steel : brass, 10); for (let k = 0; k <= ribs; k += 2) block([x-w*.96+1.92*w*k/ribs, y, front-.08], [.05, r+.05, r+.06], bright, { edge:.012 }); }
    for (let k = 0; k < ports; k++) { const at = [x+(k-(ports-1)/2)*.62, 2*h*.80, front+d*.115]; turned(at, [0, 0, -1], [[.20, -.05], [.20, .05], [.15, .07], [.13, .03]], bright, { sides:24 }); turned(at, [0, 0, -1], [[.135, .035], [0, .035]], amber, { sides:24 }); }
    for (const u of [-1, 1]) { bar([[x-w*.8, 2*h+.42, z+u*d*.8], [x+w*.8, 2*h+.42, z+u*d*.8]], .02, bright, 6); for (let k = 0; k < 9; k++) bar([[x-w*.8+w*.2*k, 2*h-.02, z+u*d*.8], [x-w*.8+w*.2*k, 2*h+.42, z+u*d*.8]], .016, bright, 5); }
    for (let k = 0; k < 4; k++) { const at = [x-w*.62+w*.22*k, 2*h, z-d*.3]; turned(at, Y, [[.16, 0], [.16, .30+.2*chance()], [.22, .5], [.22, .58], [0, .60]], steel, { sides:16 }); }
  };
  house(21.5, 44, 3.6, 1.3, 4, 0); house(26, 57, 4.4, 2.2, 6, 5); house(19, 66, 2.4, 1.0, 4, 0); house(-15, 74, 3.0, .8, 5, 3); house(34, 48, 4, 1.4, 5, 4);
  // A path for people in suits, with a rail on both sides, from the telescope to the lock in the hull, and what they need along it.
  for (const side of [-1, 1]) { const at = (k, h) => [-1.2-.62*k, h, tz+3.2+side*.55+.16*k]; for (const h of [.49, .27]) bar(Array.from({ length:19 }, (_, k) => at(k, h)), .013, bright, 6); for (let k = 0; k < 19; k++) bar([at(k, -.1), at(k, .49)], .012, bright, 6); }
  for (let k = 0; k < 36; k++) block([-1.2-.31*k, .03, tz+3.2+.08*k], [.11, .02, .50], steel, { edge:.006 });
  block([-13.4, .5, tz+6.3], [1.0, .62, 1.0], plate, { edge:.12, warp:([a, b, c]) => [a*(1-.12*(b+.62)), b, c*(1-.12*(b+.62))] }); turned([-12.42, .52, tz+6.3], X, [[.46, -.1], [.46, .10], [.38, .13], [.34, .08], [0, .08]], bright, { sides:36 }); turned([-12.42, 1.02, tz+6.3], X, [[.06, .04], [0, .06]], amber, { sides:14 });
  // Boxes and tanks around the track, joined to it by cables.
  for (let k = 0; k < 13; k++) {
    const t = (k+.35+.3*chance())/13*turn, far = 9.3+2.6*chance(), x = tx+far*Math.cos(t), z = tz+far*Math.sin(t), r = [Math.cos(t), 0, Math.sin(t)], side = [-r[2], 0, r[0]];
    if (k%3 === 0) { for (const o of [-.34, .34]) turned(plus(plus([x, .22, z], side, o), r, -.45), r, [[0, -.02], [.20, .02], [.26, .10], [.26, .80], [.20, .88], [0, .92]], plate, { sides:28 }); block([x, .06, z], [.75, .10, .72], steel, { axes:[r, Y, side], edge:.02 }); }
    else { block([x, .22, z], [.34+.3*chance(), .24+.12*chance(), .42+.3*chance()], k%3 === 1 ? plate : steel, { axes:[r, Y, side], edge:.05 }); block(plus([x, .32, z], r, -.55), [.20, .14, .20], bright, { axes:[r, Y, side], edge:.03 }); }
    for (const o of [-.10, .10]) bar([plus(plus([x, .12, z], r, -.5), side, o), plus(plus([tx, .10, tz], r, (far+8.4)/2), side, o*2.4), plus(plus([tx, .30, tz], r, 8.12), side, o)], .035, o > 0 ? rubber : steel, 8);
  }
  shift = p => p;
  bar([[26, 1, 56], [26, 12.5, 56]], .12, steel, 10); bar([[24.6, 9.6, 56], [27.4, 9.6, 56]], .04, bright, 8); bar([[25.1, 11, 56], [26.9, 11, 56]], .035, bright, 8); turned([26, 12.5, 56], Y, [[.05, 0], [.05, .12], [0, .12]], amber, { sides:10 });
  // Each arch stands with both legs in a heavy socket on the hull, which lies lower on the side.
  for (const z of [96, 122]) for (const s of [-1, 1]) {
    const x = 48+25*s, ground = -fall(x, z), high = -9-ground, up = Math.max(1, Math.ceil(high/2));
    for (let k = 0; k < up; k++) { const h = high/up/2, y = ground+h*(2*k+1); block([x, y, z], [1.15, h*.985, 1.9], steel, { edge:.08 }); block([x+1.2*s, y, z], [.09, h, 1.7], brass, { edge:.04 }); block([x, y, z-1.95], [.75, h*.84, .06], plate, { edge:.04 }); }
    block([x, ground+.6, z], [2.6, 1.5, 3.3], plate, { edge:.35, warp:([a, b, c]) => [a*(1-.12*(b+1.5)), b, c*(1-.12*(b+1.5))] }); for (const u of [-1, 1]) block([x, ground+1.9, z+u*2.3], [1.5, .9, .22], steel, { edge:.06 });
  }
  for (const z of [96, 122]) for (let k = 0; k < 40; k++) { const r = 25, t = (k+.5)/40*Math.PI, w = [Math.cos(t), Math.sin(t), 0], s = [-w[1], w[0], 0], a = r*Math.PI/80; block(plus([48, -9, z], w, r), [1.15, a*.985, 1.9], steel, { axes:[w, s, Z], edge:.08 }); block(plus([48, -9, z], w, r+1.2), [.09, a, 1.7], brass, { axes:[w, s, Z], edge:.04 }); block(plus([48, -9, z-1.95], w, r), [.75, a*.84, .06], plate, { axes:[w, s, Z], edge:.04 }); }
  // Add the service hardware last. The seeded finish of every existing
  // plate stays the same in the two editions of the instrument.
  if (fine > 1) {
    shift = p => p;
    const tools = { turned, block, bar, bolts };
    part = parts.tube;
    tubeFittings(tools,kinds);
    part = parts.fork;
    bearingFittings(tools,kinds);
  }
  return new Float32Array(out);
}

/** The same as the graphics card reads it, PACKED numbers for each corner: the place as floats, how it faces and its kind as signed bytes, chance and part as bytes. */
export const packed = 20;
export function packedTelescope(fineness) {
  const numbers = buildTelescope(fineness), n = numbers.length/stride, data = new ArrayBuffer(packed*n), place = new Float32Array(data), small = new Int8Array(data), plain = new Uint8Array(data);
  for (let i = 0; i < n; i++) { const k = i*stride; for (let a = 0; a < 3; a++) { place[5*i+a] = numbers[k+a]; small[packed*i+12+a] = Math.round(127*numbers[k+3+a]); } small[packed*i+15] = numbers[k+6]; plain[packed*i+16] = 255*numbers[k+7]; plain[packed*i+17] = numbers[k+8]; }
  return data;
}
