// The shell of the star as a building: a geodesic ball of girders with rows of small mirrors in its frames, and close over it six great circles of braced arches. Where they meet stands a rose window. Inside, under each of these arches, a deep vaulting rib runs along the shell, and under each window hangs a boss, ring in ring. All of it keeps to one ball: from every side its outline is a circle, but for the little masts.
//
// The frame: the star in the middle, the shell with the radius 1. +Y is a pole: there five frames meet, five great arches stand around them, and the star fits exactly between these. The rails on which the
// mirrors turn run from pole to pole, as the lines of a dome do. So whoever looks from near one of the poles sees the open mirrors from their edges, and they hide nothing. +Z leads to a rose window at the
// height of the arches around the pole.
//
// Every kind of part exists once, as a template, and is put to its places by the graphics card: 60 arches, 30 rose windows, 480 girders and 132 hubs. A corner of a template has thirteen numbers: AT, the middle
// of its bar there, OFF, how far the corner stands from it, its normal, its material, half the width of its bar, on which side of its face it is, and how much of the light its neighbours keep from it. So a bar can be kept as wide as a pixel, see cathedral-shaders.mjs.

export const starSize = 80/158;
const TAU = 2*Math.PI;
export const plus = (a, b, k = 1) => [a[0]+k*b[0], a[1]+k*b[1], a[2]+k*b[2]], scaled = (a, k) => [a[0]*k, a[1]*k, a[2]*k], dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], unit = v => scaled(v, 1/Math.hypot(...v));
const mixed = (a, b, t) => a+(b-a)*t, mix = (a, b, t) => plus(scaled(a, 1-t), b, t), far = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]), without = (v, n) => unit(plus(v, n, -dot(v, n)));

// ---- The figure -------------------------------------------------------------------------------------------------------------
const corners = (() => { const lat = Math.atan(.5), ring = (y, from) => Array.from({ length:5 }, (_, k) => { const a = from+TAU*k/5; return [Math.cos(lat)*Math.sin(a), y*Math.sin(lat), Math.cos(lat)*Math.cos(a)]; }); return [[0, 1, 0], ...ring(1, 0), ...ring(-1, TAU/10), [0, -1, 0]]; })();
const beside = (a, b) => Math.abs(dot(corners[a], corners[b])-1/Math.sqrt(5)) < 1e-6;
/** So often a side of the twenty faces is divided into girders, and a girder into mirrors. */
export const divided = 4, rows = 14;
/** The middle of the mirrors lies so far from the star. */
export const level = .9965;
const arc = Math.acos(1/Math.sqrt(5)), on = (A, B, C, i, j) => { const w = [i, j, divided-i-j].map(k => Math.sin(arc*k/divided)); return unit([0, 1, 2].map(k => A[k]*w[0]+B[k]*w[1]+C[k]*w[2])); };
/**
 * In a quarter of the frames two sides lie equally well for the rails. Rounding must not choose between them, for it is not the same in every browser. So one is given here: in these frames it is the later one of the two,
 * and in all others the first.
 */
const railsOnLater = new Set([3, 9, 19, 29, 31, 35, 47, 57, 73, 85, 88, 97, 106, 121, 157, 159, 185, 198, 201, 221, 257, 265, 277, 278, 281, 296, 310]), equally = 1e-9;
/** HUBS, places on the ball; GIRDERS, [hub, hub]; FRAMES, { corners, middle }, the first corner across from the rails. */
export const { hubs, girders, frames } = (() => {
  const hubs = [], index = new Map(), found = new Map(), frames = [];
  const hub = p => { const key = p.map(v => Math.round(v*2e4)+0).join(); if (!index.has(key)) { index.set(key, hubs.length); hubs.push(p); } return index.get(key); };
  function frame(list) {
    for (let k=0; k<3; k++) { const pair = [list[k], list[(k+1)%3]].sort((a, b) => a-b); found.set(pair.join(), pair); }
    const places = list.map(i => hubs[i]), middle = unit(plus(plus(places[0], places[1]), places[2])), towards = without([0, 1, 0], middle), runs = k => Math.abs(dot(unit(plus(places[(k+2)%3], places[(k+1)%3], -1)), towards));
    const all = [0, 1, 2].map(runs), best = Math.max(...all), equal = [0, 1, 2].filter(k => all[k] > best-equally), k = equal[railsOnLater.has(frames.length) ? equal.length-1 : 0];
    frames.push({ corners:[0, 1, 2].map(i => places[(i+k)%3]), middle });
  }
  for (let a=0; a<12; a++) for (let b=a+1; b<12; b++) for (let c=b+1; c<12; c++) if (beside(a, b) && beside(b, c) && beside(a, c)) {
    const [A, B, C] = (dot(cross(corners[a], corners[b]), corners[c]) > 0 ? [a, b, c] : [a, c, b]).map(i => corners[i]), at = (i, j) => hub(on(A, B, C, i, j));
    for (let i=0; i<divided; i++) for (let j=0; j<divided-i; j++) { frame([at(i, j), at(i+1, j), at(i, j+1)]); if (j < divided-i-1) frame([at(i+1, j+1), at(i, j+1), at(i+1, j)]); }
  }
  return { hubs, girders:[...found.values()], frames };
})();
/** Where the great circles meet, and their arcs, [rose, rose]. */
export const roses = corners.flatMap((a, i) => corners.slice(i+1).flatMap((b, k) => beside(i, i+1+k) ? [unit(plus(a, b))] : []));
export const arcs = roses.flatMap((a, i) => roses.slice(i+1).flatMap((b, k) => Math.abs(dot(a, b)-Math.cos(Math.PI/5)) < 1e-6 ? [[i, i+1+k]] : []));
/** The ways across the planes of the six great circles: each leads to one of the twelve corners. */
export const ribWays = corners.filter((c, i) => corners.findIndex(d => dot(c, d) < -.999) > i);
/** The part of a frame that mirrors fill: its three corners, a little inside of its girders. */
const free = .078;
export const field = ({ corners:c }) => { const at = c.map(p => scaled(p, level)), middle = scaled(plus(plus(at[0], at[1]), at[2]), 1/3); return at.map(p => mix(p, middle, free)); };

// ---- Templates --------------------------------------------------------------------------------------------------------------
/** Materials: dark burnished bronze, a lighter one for what carries, polished gold for edges, and what is brightest in the light of the star. */
const metals = { dark:0, body:1, gold:2, bright:3 };
export const cornerSize = 13;
/**
 * What a bar is there for. One that comes IN with the fineness 1 or 2 is as thin as nothing when a part changes to that fineness, and grows from there, so that nobody sees the change. A WEB is a plain sheet that stands
 * for the braces from afar, and goes as they come.
 */
const codeOf = (metal, { from = 0, web = false } = {}) => metal+4*(web ? 3 : from);
function template(fineness) {
  const all = [], put = (at, off, n, code, half, across, shade) => all.push(...at, ...off, ...n, code, half, across, shade);
  /**
   * A bar along PATH: one flawless curve, because each point has one cross-section for the pieces on both sides. Its section is W wide and H high (halves), and its long edges are cut off, a thin line of
   * polished gold. UPS says which way is up at each point, or else that is away from the star. WIDER(k) says how much stouter it is at a point, from 0 to 1, and SHADE(k) how
   * dark. A brace that MEETS other bars at its ends lies in their shade there.
   */
  function bar(path, w, h, { metal = metals.body, cut = 0, wider = () => 1, shade = () => 0, meets = false, ups, ...when } = {}) {
    if (meets && fineness > 1 && path.length === 2) { const [a, b] = path; path = [0, .16, .84, 1].map(k => mix(a, b, k)); if (ups) ups = [ups[0], ups[0], ups[1], ups[1]]; shade = k => k === 0 || k === 1 ? .72 : 0; }
    else if (meets) shade = () => .22;
    const n = path.length, sections = path.map((p, i) => {
      const f = unit(plus(path[Math.min(n-1, i+1)], path[Math.max(0, i-1)], -1)), up = without(ups?.[i] ?? unit(p), f), side = cross(up, f), k = wider(i/(n-1)), c = cut*Math.min(w, h);
      const outline = cut ? [[w, -h+c], [w, h-c], [w-c, h], [-w+c, h], [-w, h-c], [-w, -h+c], [-w+c, -h], [w-c, -h]] : [[w, -h], [w, h], [-w, h], [-w, -h]], u = [side, up, scaled(side, -1), scaled(up, -1)];
      return { p, shade:shade(i/(n-1)), off:outline.map(([x, y]) => plus(scaled(side, x*k), up, y*k)), normal:m => cut ? m%2 ? unit(plus(u[m>>1], u[((m>>1)+1)%4])) : u[m>>1] : u[m] };
    }), count = sections[0].off.length, half = Math.min(w, h);
    for (let i=0; i+1<n; i++) for (let k=0; k<count; k++) { const a = sections[i], b = sections[i+1], l = (k+1)%count, m = codeOf(cut && k%2 ? metals.gold : metal, when); for (const [s, j] of [[a, k], [b, k], [b, l], [a, k], [b, l], [a, l]]) put(s.p, s.off[j], s.normal(k), m, half, j === k ? -1 : 1, s.shade); }
  }
  /** Something round about UP at P: a PROFILE of [radius, height, metal], each piece with SIDES faces that look smooth. */
  function turned(p, up, one, profile, sides) {
    const two = cross(one, up), way = k => { const a = TAU*k/sides; return plus(scaled(one, Math.cos(a)), two, Math.sin(a)); };
    for (let i=0; i+1<profile.length; i++) {
      const [r, z, metal] = profile[i], [s, y] = profile[i+1], dr = s-r, dz = y-z, long = Math.hypot(dr, dz) || 1, normal = w => unit(plus(scaled(w, dz/long), up, -dr/long)), at = (w, R, Z) => plus(plus(p, w, R), up, Z);
      for (let k=0; k<sides; k++) { const a = way(k), b = way(k+1); for (const [w, R, Z] of [[a, r, z], [b, r, z], [b, s, y], [a, r, z], [b, s, y], [a, s, y]]) put(at(w, R, Z), [0, 0, 0], normal(w), metal, 1, R === r && Z === z ? -1 : 1, 0); }
    }
  }
  /** A ring around UP at P with the radius R: its SECTION is a list of [beside, up, metal], and it is a bar as well, so it never gets thinner than a pixel. */
  function ring(p, up, one, r, section, sides, when) {
    const two = cross(one, up), way = k => { const a = TAU*k/sides; return plus(scaled(one, Math.cos(a)), two, Math.sin(a)); }, half = Math.min(...[0, 1].map(k => Math.max(...section.map(s => s[k]))));
    for (let i=0; i+1<section.length; i++) {
      const [x, z, metal] = section[i], [y, w] = section[i+1], long = Math.hypot(y-x, w-z), normal = v => unit(plus(scaled(v, (w-z)/long), up, -(y-x)/long));
      for (let k=0; k<sides; k++) { const a = way(k), b = way(k+1); for (const [v, X, Z, across] of [[a, x, z, -1], [b, x, z, -1], [b, y, w, 1], [a, x, z, -1], [b, y, w, 1], [a, y, w, 1]]) put(plus(p, v, r), plus(scaled(v, X), up, Z), normal(v), codeOf(metal, when), half, across, 0); }
    }
  }
  /** One corner of a face that somebody else has worked out. */
  const face = (at, off, n, metal, half, across) => put(at, off, n, metal, half, across, 0);
  return { bar, turned, ring, face, done:() => outward(all) };
}
/** Gives each triangle the turn that belongs to its normal, for the card to leave out what shows us its back. */
function outward(all) {
  const out = new Float32Array(all), n = cornerSize, at = i => [0, 1, 2].map(k => out[i*n+k]+out[i*n+3+k]);
  for (let i=0; i<out.length/n; i+=3) { const [a, b, c] = [at(i), at(i+1), at(i+2)], own = out.subarray(i*n+6, i*n+9); if (dot(cross(plus(b, a, -1), plus(c, a, -1)), own) < 0) { const kept = out.slice((i+1)*n, (i+2)*n); out.copyWithin((i+1)*n, (i+2)*n, (i+3)*n); out.set(kept, (i+2)*n); } }
  return out;
}

// The proportion of everything: a great arch, a girder and a fine brace. How far the arches rise, and from where.
const great = .0056, middle = .0020, fine = .00080, high = 1.0222, low = 1.0106, tall = .0030, roseRadius = .078, mast = .024;
const half = Math.PI/10, ends = half-Math.asin(roseRadius/high)+.004;
/** A place of an arch: X from -1 to 1 along it, Z beside its plane, R from the star. Its middle stands over +Y. */
const inArch = (x, z, r) => [r*Math.sin(ends*x), r*Math.cos(ends*x), z];
const wideAt = x => .0225+.0065*Math.abs(x)**3;
/** N pieces from -1 to 1 that get smaller towards both ends. */
const rhythm = (n, k) => .62*Math.sin(Math.PI/2*(2*k/n-1))+.38*(2*k/n-1);
/** A bow from A to C that rises by LIFT, in N pieces. */
const bow = (a, c, lift, n) => { const b = plus(scaled(plus(a, c), .5), unit(plus(a, c)), lift); return Array.from({ length:n+1 }, (_, k) => { const u = k/n; return plus(plus(scaled(a, (1-u)**2), b, 2*u*(1-u)), c, u*u); }); };

// The way in which an arc of the great circles lies: its axes along it, up and out of its plane, to the side where five of them stand around a corner.
const nearest = up => corners.reduce((a, b) => dot(b, up) > dot(a, up) ? b : a);
const archAxes = ([i, j]) => { const up = unit(plus(roses[i], roses[j])), side = without(nearest(up), up); return [cross(up, side), up, side]; };
/** On which hubs of the shell an arch rests, in its own frame: the place, where along the arch, and on which side. */
const rests = (() => { const axes = archAxes(arcs[0]); return hubs.map(h => axes.map(axis => dot(h, axis))).flatMap(h => { const aside = Math.abs(Math.asin(h[2])), t = Math.atan2(h[0], h[1])/half; return aside > .06 && aside < .20 && Math.abs(t) < .40 ? [[h, .9*t*half/ends, Math.sign(h[2])]] : []; }); })();
/** FINENESS: 2 from close by, 1 usually, 0 from afar. */
function archShape(fineness) {
  const t = template(fineness), steps = [28, 36, 64][fineness], bays = 24, cut = .30, slim = { cut:fineness > 1 ? .3 : 0, metal:metals.dark, meets:true, from:1 }, flat = [[0, 0, 1], [0, 0, 1]], X = Array.from({ length:steps+1 }, (_, k) => rhythm(steps, k));
  for (const s of [-1, 1]) {
    t.bar(X.map(x => inArch(x, s*wideAt(x), high)), great*.72, tall, { cut });
    t.bar(X.map(x => inArch(x, s*(wideAt(x)+.0012), low)), great*.76, tall, { cut });
  }
  if (fineness < 2) for (const r of [low, high]) t.bar(X.map(x => inArch(x, 0, r)), wideAt(0)*.96, fine*.5, { metal:metals.dark, web:true });
  const at = Array.from({ length:bays+1 }, (_, k) => rhythm(bays, k)), P = (k, s, up) => inArch(at[k], s*wideAt(at[k]), up ? high : low);
  if (fineness) for (let k=1; k<bays; k++) {
    for (const s of [-1, 1]) t.bar([P(k, s, false), P(k, s, true)], fine*1.15, fine*1.5, { ...slim, ups:flat });
    t.bar([P(k, -1, true), P(k, 1, true)], fine*1.2, fine*1.2, slim);
    if (fineness > 1) t.bar([P(k, -1, false), P(k, 1, false)], fine*1.2, fine*1.2, { ...slim, from:2 });
    // Across the outer side runs a lattice, and on each flank one diagonal in each bay, all leaning towards the middle.
    if (k < bays-1) for (const s of [-1, 1]) t.bar([P(k, s, true), P(k+1, -s, true)], fine*1.1, fine*1.1, slim);
    if (k < bays-1) for (const s of [-1, 1]) { const left = k < bays/2; t.bar([P(k, s, !left), P(k+1, s, left)], fine*.9, fine*1.1, { ...slim, ups:flat }); }
  }
  // The flying buttresses.
  for (const [foot, x, s] of rests) {
    const n = [12, 14, 24][fineness], one = bow(inArch(x, s*(wideAt(x)+.003), low), scaled(foot, 1.006), .004, n), two = bow(inArch(x, s*(wideAt(x)+.002), high-.001), scaled(foot, 1.012), .005, n);
    t.bar(one, middle*.85, middle*1.5, { cut, wider:u => 1.35-1.4*u*(1-u) });
    if (fineness) { t.bar(two, middle*.7, middle, { cut, from:1 }); for (let k=2; k<n-1; k+=2) t.bar([one[k], two[k]], fine*.8, fine*.9, { metal:metals.dark, ups:flat, from:1, meets:true }); }
  }
  return t.done();
}

const roseAxes = i => { const up = roses[i], one = without(nearest(up), up); return [one, up, cross(one, up)]; };
/** The hubs near a rose window that no great arch leads to: the way there, and the place. */
const fans = (() => { const axes = roseAxes(0), up = axes[1], ways = arcs.filter(pair => pair.includes(0)).map(([a, b]) => without(roses[a === 0 ? b : a], up)), mine = v => axes.map(axis => dot(v, axis)); return hubs.flatMap(h => { const d = far(h, up); if (d < .05 || d > .36) return []; const way = without(h, up); return ways.some(v => dot(v, way) > .75) ? [] : [{ way:mine(way), foot:mine(h) }]; }); })();
/** A rose window stands on +Y, and +X leads to the nearest corner where five frames meet. */
function roseShape(fineness) {
  const t = template(fineness), R = roseRadius, up = [0, 1, 0], one = [1, 0, 0], N = [48, 72, 144][fineness], cut = .3, K = 12, on_ = (a, r, h) => [r*Math.cos(a), h, r*Math.sin(a)], flat = n => Array.from({ length:n }, () => up);
  /** A ring with a moulded section, polished where its inner edge meets the light. */
  const ring = (r, h, w, d, inner = metals.gold, when = {}) => t.ring([0, h, 0], up, one, r, [[-w, -d*.6, metals.dark], [-w*.6, -d, metals.dark], [w*.6, -d, metals.body], [w, -d*.6, metals.body], [w, d*.6, metals.gold], [w*.6, d, metals.body], [-w*.6, d, inner], [-w, d*.6, inner], [-w, -d*.6, inner]], N, when);
  ring(R, high-.0005, great*.80, great*.56, metals.bright);
  ring(R, high-.0105, great*.62, great*.36);
  for (let k=0; k<48; k++) { const a = TAU*(k+.5)/48; if (fineness) t.bar([on_(a, R, high-.0105), on_(a, R, high)], fine*1.1, fine*1.6, { metal:metals.dark, from:1, meets:true, ups:[on_(a, 1, 0), on_(a, 1, 0)] }); }
  ring(R*.70, high-.002, middle*.75, middle*1.8);
  ring(R*.42, high-.001, middle*1.15, middle*2.4, metals.bright);
  ring(R*1.05, 1.0070, middle*1.9, middle*1.4, metals.bright);
  if (fineness) { ring(R*.16, high, middle*.9, middle*1.8, metals.bright, { from:1 }); ring(R*.86, high-.002, fine, middle*1.2, metals.gold, { from:1 }); }
  for (let k=0; k<K; k++) {
    // Twelve ribs run out from the inner ring, fork, and meet their neighbours in pointed arches at the outer one.
    const a = TAU*k/K, h = high-.002, n = [1, 8, 14][fineness], m = [4, 6, 10][fineness], b = a+TAU/(2*K);
    t.bar([on_(a, R*.17, h), on_(a, R*.42, h)], fine, middle*1.1, { ups:flat(2), meets:true });
    if (fineness < 2) t.bar([on_(a, R*.44, h), on_(a, R*.97, h)], fine*1.05, middle*1.1, { web:true, metal:metals.body, ups:flat(2) });
    if (fineness) for (const s of [-1, 1]) t.bar(Array.from({ length:n+1 }, (_, q) => { const x = q/n; return on_(a+s*TAU/(2*K)*Math.sin(Math.PI/2*x)**1.5, R*(.44+.53*x), h); }), fine*1.05, middle*1.1, { cut:fineness > 1 ? .3 : 0, from:1, shade:x => .6*Math.max(0, 1-7*Math.min(x, 1-x)), ups:flat(n+1) });
    // The drum under it: slender columns down to the shell, drawn in like a waist.
    t.bar(Array.from({ length:m+1 }, (_, q) => { const x = q/m; return on_(b, R*(1+.05*x-.075*Math.sin(Math.PI*x)), high-.009+(1.0070-high+.009)*x); }), fine*1.25, fine*1.6, { ups:Array.from({ length:m+1 }, () => on_(b, 1, 0)) });
  }
  // Between the great arches two finer ones go down to the hubs that are left.
  for (const { way, foot } of fans) t.bar(bow(plus(scaled(way, R+.003), up, high-.006), scaled(foot, 1.010), .006, [6, 12, 22][fineness]), middle, middle*1.7, { cut, wider:u => 1.25-.9*u*(1-u) });
  // A short mast with a light.
  t.turned([0, high, 0], up, one, [[.0060, -.004, metals.body], [.0060, .003, metals.gold], [.0042, .005, metals.body], [.0022, .008, metals.body], [.0015, .0150, metals.gold], [.0019, .0154, metals.gold], [.0019, .0165, metals.body], [.0010, .0175, metals.body], [.0004, mast, metals.gold], [0, mast, metals.gold]], [6, 12, 20][fineness]);
  return t.done();
}

// The vault inside. It begins under the mirrors, so far that they can turn over it.
const vault = .962, bossRadius = .088, ribEnds = half-Math.asin(bossRadius/vault)+.004, ribDeep = x => .045+.046*Math.abs(x)**2.4;
/** The innermost place of the ribs and bosses, and how far from the middle of a rose window a boss reaches, for a camera that flies below them. */
export const inmost = { rib:vault-ribDeep(0), ribAtBoss:vault-ribDeep(1), boss:vault-.128, bossRadius };
// One half of the section of a rib, from its back at the wall to its edge: how wide it is there, how deep, as a share, and what it is made of from there on. The dark part is the calm flank between two mouldings.
const ribSection = [[0, 0, 1], [.0200, 0, 1], [.0200, .09, 2], [.0186, .11, 1], [.0140, .17, 1], [.0140, .21, 2], [.0126, .23, 0], [.0098, .68, 2], [.0118, .70, 1], [.0130, .76, 2], [.0118, .82, 1], [.0080, .88, 1], [.0074, .95, 2], [.0070, .965, 1], [.0052, 1, 1], [.0030, .990, 1], [0, .990, 1]];
/** A rib lies under an arch, in the same frame. */
function ribShape(fineness) {
  const t = template(fineness), steps = [18, 36, 72][fineness], X = Array.from({ length:steps+1 }, (_, k) => rhythm(steps, k)), rib = (x, z, r) => [r*Math.sin(ribEnds*x), r*Math.cos(ribEnds*x), z], section = [...ribSection, ...ribSection.slice(1, -1).reverse().map(([w, u], i, all) => [-w, u, (all[i+1] ?? ribSection[0])[2]]), ribSection[0]];
  for (let i=0; i<steps; i++) for (let k=0; k+1<section.length; k++) {
    const at = (x, [w, u]) => rib(x, w, vault-u*ribDeep(x)), a = section[k], b = section[k+1], metal = k < ribSection.length-1 ? a[2] : section[section.length-2-k][2];
    const p = [at(X[i], a), at(X[i+1], a), at(X[i+1], b), at(X[i], b)], heart = x => rib(x, 0, vault-.5*ribDeep(x)); let n = unit(cross(plus(p[1], p[0], -1), plus(p[3], p[0], -1)));
    if (dot(n, plus(scaled(plus(p[0], p[2]), .5), heart(.5*(X[i]+X[i+1])), -1)) < 0) n = scaled(n, -1);
    for (const [j, across] of [[0, -1], [1, -1], [2, 1], [0, -1], [2, 1], [3, 1]]) { const h = heart(X[j === 1 || j === 2 ? i+1 : i]); t.face(h, plus(p[j], h, -1), n, metal, .012, across); }
  }
  // It is tied to the hubs of the shell, and through them to the arch outside.
  for (const [foot, x, s] of rests) t.bar(bow(rib(x*ends/ribEnds, s*.012, vault-.012), scaled(foot, .992), -.004, [4, 8, 14][fineness]), middle*1.1, middle*1.8, { cut:.3, wider:u => 1.5-1.8*u*(1-u) });
  return t.done();
}
/** A boss hangs under a rose window, in the same frame: three rings, each deeper than the one around it, and ribs between them. The light goes through it to the window. */
function bossShape(fineness) {
  const t = template(fineness), up = [0, 1, 0], one = [1, 0, 0], N = [36, 72, 144][fineness], { gold:g, body:a, dark:d } = metals;
  const ring = (r, w, from, to) => { const h = .5*(from-to), m = .5*(from+to); t.ring([0, m, 0], up, one, r, [[-w, -h*.90, g], [-w*.7, -h, a], [-w*.35, -h*.985, a], [w*.35, -h*.985, a], [w*.7, -h, g], [w, -h*.90, a], [w*.80, -h*.72, g], [w*1.15, -h*.62, a], [w*1.15, -h*.50, g], [w*.80, -h*.42, d], [w*.80, h*.70, a], [w*1.2, h*.80, a], [w*1.2, h, a], [-w*1.2, h, a], [-w*1.2, h*.80, a], [-w*.80, h*.70, d], [-w*.80, -h*.42, g], [-w*1.15, -h*.50, a], [-w*1.15, -h*.62, g], [-w*.80, -h*.72, a], [-w, -h*.90, a]], N); };
  ring(bossRadius, .0070, vault+.004, vault-.104); ring(.0500, .0052, vault-.030, vault-.118); ring(.0190, .0040, vault-.056, vault-.128);
  for (let k=0; k<12; k++) {
    const c = TAU*k/12, on_ = (r, h) => [r*Math.cos(c), h, r*Math.sin(c)], n = [3, 8, 16][fineness], line = (r0, h0, r1, h1) => Array.from({ length:n+1 }, (_, i) => { const u = i/n; return on_(mixed(r0, r1, u), mixed(h0, h1, u)+.016*Math.sin(Math.PI*u)); });
    t.bar(line(bossRadius, vault-.050, .0500, vault-.070), middle*.9, .0062, { cut:.3 });
    if (k%2 === 0) t.bar(line(.0500, vault-.086, .0190, vault-.100), middle*.8, .0050, { cut:.3 });
  }
  return t.done();
}

/** So high over its line lie the lower and the upper bars of a girder. The lower ones are straight, along the mirrors. The upper ones bend with the ball, see `boneVertex`, so that the outline is round. */
export const girderLow = .0006, girderTop = .0046;
/** A girder of the shell, from x = 0 to 1 along it. Across it lengths are true: y to the side and z up. The girders are not all equally long, but nearly, so what is thin along them is made for the USUAL one. */
function girderShape(fineness) {
  const all = [], usual = .29, w = .0052, low = girderLow, top = girderTop, bays = 11, from = .045;
  function bar([x0, y0, z0], [x1, y1, z1], a, b, { metal = metals.dark, across = [0, 1, 0], up = [0, 0, 1], cut = 0, meets = false, shades = meets ? [.22, .22] : [0, 0], ...when } = {}) {
    if (meets && fineness > 1) { const at = k => [mixed(x0, x1, k), mixed(y0, y1, k), mixed(z0, z1, k)]; for (const [k, l, s] of [[0, .18, [.72, 0]], [.18, .82, [0, 0]], [.82, 1, [0, .72]]]) bar(at(k), at(l), a, b, { metal, across, up, cut, shades:s, ...when }); return; }
    const h = Math.min(a, b), k = cut*h, list = cut ? [[a, -b+k], [a, b-k], [a-k, b], [-a+k, b], [-a, b-k], [-a, -b+k], [-a+k, -b], [a-k, -b]] : [[a, -b], [a, b], [-a, b], [-a, -b]], u = [across, up, scaled(across, -1), scaled(up, -1)], n = list.length, off = list.map(([p, q]) => plus(scaled(across, p), up, q));
    for (let i=0; i<n; i++) { const m = cut ? i>>1 : i, slant = cut && i%2, j = (i+1)%n, normal = slant ? unit(plus(u[m], u[(m+1)%4])) : u[m]; for (const [e, o] of [[0, i], [1, i], [1, j], [0, i], [1, j], [0, j]]) all.push(...e ? [x1, y1, z1] : [x0, y0, z0], off[o][0]/usual, off[o][1], off[o][2], ...normal, codeOf(slant ? metals.gold : metal, when), h, o === i ? -1 : 1, shades[e]); }
  }
  for (const y of [-w, w]) for (const z of [low, top]) for (let k=0, n = z === low ? 1 : 12; k<n; k++) bar([mixed(from*.4, 1-from*.4, k/n), y, z], [mixed(from*.4, 1-from*.4, (k+1)/n), y, z], middle*.62, middle*.72, { metal:metals.body, cut:fineness > 1 || z === top ? .30 : 0 });
  if (fineness < 2) for (let k=0; k<12; k++) for (const z of [low, top]) if (z === top || !k) bar([z === top ? mixed(from*.4, 1-from*.4, k/12) : from*.4, 0, z], [z === top ? mixed(from*.4, 1-from*.4, (k+1)/12) : 1-from*.4, 0, z], w*.9, fine*.4, { web:true });
  if (!fineness) return outward(all);
  const at = k => .5+.5*(1-2*from)*rhythm(bays, k), post = { across:[1, 0, 0], up:[0, 1, 0], from:1, meets:true }, slant = { across:[0, 0, 1], up:[0, 1, 0], from:1, meets:true };
  for (let k=0; k<=bays; k++) {
    const x = at(k), next = at(k+1), up = k < bays/2;
    for (const y of [-w, w]) bar([x, y, low], [x, y, top], fine*.8, fine*.8, post);
    for (const z of [low, top]) bar([x, -w, z], [x, w, z], fine*.8, fine*.8, { across:[1, 0, 0], from:1, meets:true });
    if (k === bays) break;
    for (const y of [-w, w]) { bar([x, y, up ? low : top], [next, y, up ? top : low], fine*.7, fine*.7, slant); if (fineness > 1) bar([x, y, up ? top : low], [next, y, up ? low : top], fine*.5, fine*.5, { ...slant, from:2 }); }
    bar([x, up ? -w : w, top], [next, up ? w : -w, top], fine*.7, fine*.7, { from:1, meets:true });
  }
  return outward(all);
}
/** A hub of the shell, on +Y: turned like the boss of a vault, for the girders to flow into. */
function hubShape(fineness) {
  const t = template(fineness), s = .0128, a = metals.body, g = metals.gold, d = metals.dark;
  t.turned([0, 1, 0], [0, 1, 0], [1, 0, 0], [[0, -.0075, d], [s*.55, -.0070, d], [s*.96, -.0030, g], [s, -.0022, a], [s, .0052, g], [s*.95, .0060, a], [s*.72, .0072, g], [s*.68, .0075, d], [s*.60, .0066, d], [s*.40, .0066, g], [s*.36, .0074, a], [s*.20, .0084, a], [0, .0087, a]], [14, 26, 52][fineness]);
  return t.done();
}
/** Under the mirrors by so much run the rails on which they turn: when they are shut, they hide them. */
const railDeep = .00046;
/**
 * The rails of a frame, in the frame of its side on the rails: x from -.5 to .5 along that side, y from 0 there to 1 at the corner across, z up. Each row of mirrors has two, one through the middles of those that point to that
 * corner and one through the middles of the others, from girder to girder. Every mirror sits on its rail with two bearings. From afar there are none.
 */
function railShape(fineness) {
  const all = [], side = .272, high = .236, u = [[0, 1, 0], [0, 0, 1], [0, -1, 0], [0, 0, -1]], wide = 1/(1-free);
  function bar(x0, x1, y, z, w, h, metal, from) {
    const off = [[w, -h], [w, h], [-w, h], [-w, -h]];
    for (let i=0; i<4; i++) { const j = (i+1)%4; for (const [x, o] of [[x0, i], [x1, i], [x1, j], [x0, i], [x1, j], [x0, j]]) all.push(x, y, z, 0, off[o][0]/high, off[o][1], ...u[i], codeOf(metal, { from }), Math.min(w, h), o === i ? -1 : 1, 0); }
  }
  if (fineness) for (let row=0; row<rows; row++) for (const down of [0, 1]) {
    const many = rows-row-down; if (down && !many) continue;
    const y = (row+(1+down)/3)/rows, half_ = .5*wide*(1-((y-1/3)/wide+1/3));
    bar(-half_, half_, y, -railDeep, .00022, .00022, metals.body, 1);
    if (fineness > 1) for (let k=0; k<many; k++) for (const s of [-1, 1]) { const x = (k+.5-many/2)/rows+s*.2/rows; bar(x-.0030, x+.0030, y, -railDeep*.80, .00040, .00030, metals.gold, 2); }
  }
  return outward(all);
}
/** Builds all templates, piece by piece: { arch:[from afar, usual, from close by], … }. */
export function* templates() {
  const made = {};
  for (const [name, shape] of Object.entries({ arch:archShape, rose:roseShape, girder:girderShape, hub:hubShape, rib:ribShape, boss:bossShape, rail:railShape })) { made[name] = []; for (const fineness of [0, 1, 2]) { made[name].push(shape(fineness)); yield; } }
  return made;
}

/** Where all parts stand: { arch:[{ place, middle, reach }], … }. PLACE is twelve numbers: where it begins, and its three axes. */
export const parts = (() => {
  const rigid = (axes, middle, reach) => ({ place:[0, 0, 0, ...axes.flat()], middle, reach });
  return {
    arch:arcs.map(pair => { const axes = archAxes(pair); return rigid(axes, scaled(axes[1], 1.01), .36); }),
    rose:roses.map((up, i) => rigid(roseAxes(i), scaled(up, 1.01), .32)),
    rib:arcs.map(pair => { const axes = archAxes(pair); return rigid(axes, scaled(axes[1], .92), .30); }),
    boss:roses.map((up, i) => rigid(roseAxes(i), scaled(up, .90), .12)),
    girder:girders.map(([a, b]) => { const p = hubs[a], along = plus(hubs[b], p, -1), f = unit(along), up = without(plus(p, hubs[b]), f); return { ends:[p, hubs[b]], place:[...p, ...along, ...cross(up, f), ...up], middle:plus(p, along, .5), reach:.5*Math.hypot(...along)+.02 }; }),
    rail:frames.map(frame => { const [a, b, c] = field(frame), foot = scaled(plus(b, c), .5), x = plus(c, b, -1), y = plus(a, foot, -1), up = unit(cross(x, y)), out = dot(up, a) < 0 ? scaled(up, -1) : up, heart = plus(foot, y, 1/3); return { place:[...foot, ...x, ...y, ...out], middle:heart, reach:.19 }; }),
    // Under the rose windows there are none.
    hub:hubs.filter(h => !roses.some(r => far(r, h) < .02)).map(up => { const one = without(Math.abs(up[1]) < .9 ? [0, 1, 0] : [1, 0, 0], up); return rigid([one, up, cross(one, up)], up, .02); }),
  };
})();
const lampsEach = 17;
/** For cathedral-stretch.mjs: half the angle between two rose windows, how far of that an arch reaches, and how many lamps it has. */
export const archEnds = { half, ends, lamps:2*lampsEach };
/** The small lights: place, strength. In even rows along the great arches, and one on each mast. */
export const lights = new Float32Array([
  ...arcs.flatMap(pair => { const [a, u, s] = archAxes(pair); return Array.from({ length:lampsEach }, (_, k) => .94*(k/8-1)).flatMap(x => [-1, 1].flatMap(side => { const [p, q, r] = inArch(x, side*wideAt(x), high+tall+.0006); return [...plus(plus(scaled(a, p), u, q), s, r), 1]; })); }),
  ...roses.flatMap(up => [...scaled(up, high+mast+.0012), 1.5]),
]);
/** All mirrors: tip, and the two ends of the side on the rail, as they lie when shut, and a number between 0 and 1 of its own. They are counted frame by frame. */
export const mirrors = (() => {
  const out = new Float32Array(frames.length*rows*rows*10); let o = 0, seed = 7;
  const own = () => { seed = seed+0x6D2B79F5 | 0; let t = Math.imul(seed^seed>>>15, 1|seed); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  for (const frame of frames) {
    let [A, B, C] = field(frame);
    // All rails run the same way, so all mirrors turn the same way.
    if (dot(plus(C, B, -1), [0, 1, 0]) < 0) [B, C] = [C, B];
    const P = (i, j) => plus(plus(scaled(A, i/rows), C, j/rows), B, 1-(i+j)/rows), put = list => { for (const p of list) { out.set(p, o); o += 3; } out[o++] = own(); };
    for (let i=0; i<rows; i++) for (let j=0; j<rows-i; j++) { put([P(i+1, j), P(i, j), P(i, j+1)]); if (j < rows-i-1) put([P(i, j+1), P(i+1, j), P(i+1, j+1)]); }
  }
  return out;
})();
