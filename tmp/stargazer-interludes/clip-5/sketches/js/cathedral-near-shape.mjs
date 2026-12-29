// What the shell of the star is made of when one comes near: the second and the third size of its structure. The first size, every line and every place, is that of cathedral-shape.mjs and is only taken from there.
//
// The great chords are rows of plates on a core, with collars where the bays meet and two tracks on top. Every brace is laced from two flats. Between them run cables, a main and a gallery with a rail, and each of the known
// lamps has a housing. The rose windows get an arcade under their ring, tracery, stays, a gallery and berths. Girders get gussets, a walk, cables and the drives of the mirrors. Here and there a machine rests.
// Numbers that are free follow twelve, for its builders have six fingers.
//
// Each shape exists in two degrees, 3 for a film that runs live and 4 for a master. A corner has 17 numbers: the 13 of cathedral-shape.mjs, then PIECE, LIT, and its place U, V on the skin of its part.
//   metal   see `metals`: the first four are those of cathedral-shape.mjs
//   PIECE   a kind and, behind the point, a number of its own, so that no two parts that stand on the same shape are alike:
//           1 a plate: each of another age, a few new, a few missing   2 a fitting, some missing   3 a lamp, some dark   4 a makeshift stay, seldom there   0 nothing of that
//   LIT     how much light of the lamps falls there
import { archEnds, arcs, cross, dot, girderLow, girderTop, hubs, parts, plus, roses, scaled, unit } from '/js/voidbound/cathedral-shape.mjs';

export const nearSize = 17;
export const metals = { dark:0, body:1, gold:2, bright:3, glass:4, cable:5, steel:6 };
/** What comes in with the near shapes grows from nothing, and what it stands for shrinks away meanwhile, so that nobody sees the change. */
const comes = 4, goes = 5;
const TAU = 2*Math.PI, mixed = (a, b, t) => a+(b-a)*t, mix = (a, b, t) => plus(scaled(a, 1-t), b, t), without = (v, n) => unit(plus(v, n, -dot(v, n)));
function dice(seed) { return () => { seed = seed+0x6D2B79F5 | 0; let t = Math.imul(seed^seed>>>15, 1|seed); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

/** The proportions of cathedral-shape.mjs. */
const great = .0056, middle = .0020, fine = .00080, high = 1.0222, low = 1.0106, tall = .0030, roseRadius = .078, mast = .024;
const { ends } = archEnds, wideAt = x => .0225+.0065*Math.abs(x)**3, rhythm = (n, k) => .62*Math.sin(Math.PI/2*(2*k/n-1))+.38*(2*k/n-1);

/** Corners and triangles, as many as come. */
function sheet() {
  let own = new Float32Array(nearSize << 14), order = new Uint32Array(1 << 15), n = 0, m = 0;
  const put = (x, y, z, a, b, c, i, j, k, code, half, across, shade, piece, u, v) => {
    if ((n+1)*nearSize > own.length) { const more = new Float32Array(own.length*2); more.set(own); own = more; }
    own.set([x, y, z, a, b, c, i, j, k, code, half, across, shade, piece, 0, u, v], n*nearSize);
    return n++;
  };
  const tri = (a, b, c) => { if (m+3 > order.length) { const more = new Uint32Array(order.length*2); more.set(order); order = more; } order[m++] = a; order[m++] = b; order[m++] = c; };
  const place = i => [0, 1, 2].map(k => own[i*nearSize+k]+own[i*nearSize+3+k]);
  /** Whether three corners turn the way that belongs to the normal of the first one. */
  function turnsRight(a, b, c) { const p = place(a), out = cross(plus(place(b), p, -1), plus(place(c), p, -1)), o = a*nearSize+6; return out[0]*own[o]+out[1]*own[o+1]+out[2]*own[o+2] >= 0; }
  /** A face with any number of corners, all in one plane or nearly. */
  function face(...ring) { const right = turnsRight(ring[0], ring[1], ring[2]); for (let i=1; i+1<ring.length; i++) if (right) tri(ring[0], ring[i], ring[i+1]); else tri(ring[0], ring[i+1], ring[i]); }
  /** Lets lamps shine on what is there: LAMPS, places in the frame of the part, and NEAR(place), the numbers of those that count at a place. */
  function light(lamps, near, wide, strong = 1) {
    for (let i=0; i<n; i++) {
      const o = i*nearSize, p = [own[o]+own[o+3], own[o+1]+own[o+4], own[o+2]+own[o+5]]; let sum = 0;
      for (const k of near(p)) { const l = lamps[k]; if (!l) continue; const x = l[0]-p[0], y = l[1]-p[1], z = l[2]-p[2], far = x*x+y*y+z*z, long = Math.sqrt(far)+1e-9, faces = (x*own[o+6]+y*own[o+7]+z*own[o+8])/long; sum += Math.max(0, .15+.85*faces)*wide*wide/(far+wide*wide*.35); }
      own[o+14] = Math.min(4, sum*strong);
    }
  }
  return { put, face, light, get count() { return m/3; }, done:() => ({ own:own.slice(0, n*nearSize), order:order.slice(0, m) }) };
}

/** The tools that all shapes are made with. */
function tools(seed) {
  const s = sheet(), roll = dice(seed);
  const code = (metal, kind = 0) => metal+8*kind;
  /** A new number for a piece of a KIND, see above. */
  const piece = kind => kind+.001+.998*roll();
  /**
   * A straight piece from P to Q whose cross-section is OUTLINE, [side, up] around it. UP says which way is up. METAL may be a list, one for each face. A piece with a HALF is a bar, never drawn thinner than a pixel.
   * With CAPS it is closed at its ends.
   */
  function prism(p, q, up_, outline, { metal = metals.body, half = 1, caps = false, shade = 0, shades, kind, piece:own = 0, u = 0, v = 0 } = {}) {
    const way = plus(q, p, -1), long = Math.hypot(...way), f = scaled(way, 1/long), up = without(up_, f), side = cross(up, f), at = ([x, y]) => plus(scaled(side, x), up, y), count = outline.length, off = outline.map(at), [s0, s1] = shades ?? [shade, shade];
    let run = v;
    for (let i=0; i<count; i++) {
      const j = (i+1)%count, a = off[i], b = off[j], flat = plus(b, a, -1), wide = Math.hypot(...flat); if (wide < 1e-9) continue;
      const n = unit(cross(flat, f)), c = code(Array.isArray(metal) ? metal[i%metal.length] : metal, kind);
      s.face(s.put(...p, ...a, ...n, c, half, -1, s0, own, u, run), s.put(...q, ...a, ...n, c, half, -1, s1, own, u+long, run), s.put(...q, ...b, ...n, c, half, 1, s1, own, u+long, run+wide), s.put(...p, ...b, ...n, c, half, 1, s0, own, u, run+wide));
      run += wide;
    }
    if (caps) for (const [end, turn] of [[p, -1], [q, 1]]) {
      const n = scaled(f, turn), c = code(Array.isArray(metal) ? metal[0] : metal, kind), ring = off.map((o, i) => s.put(...end, ...o, ...n, c, half, 0, s0, own, u+outline[i][0], v+outline[i][1]));
      s.face(...ring);
    }
  }
  const box = (w, h) => [[w, -h], [w, h], [-w, h], [-w, -h]], cut = (w, h, c) => [[w, -h+c], [w, h-c], [w-c, h], [-w+c, h], [-w, h-c], [-w, -h+c], [-w+c, -h], [w-c, -h]];
  /** A thin straight bar, W by H, halves. */
  const bar = (p, q, up, w, h, own = {}) => prism(p, q, up, box(w, h), { half:Math.min(w, h), metal:metals.dark, ...own });
  /** A round line along PATH. */
  function tube(path, r, sides, { metal = metals.cable, kind, shade = 0, piece:own = 0, ups } = {}) {
    let last, long = 0; const c = code(metal, kind);
    path.forEach((p, i) => {
      const f = unit(plus(path[Math.min(path.length-1, i+1)], path[Math.max(0, i-1)], -1)), up = without(ups?.[i] ?? unit(p), f), side = cross(up, f); if (i) long += Math.hypot(...plus(p, path[i-1], -1));
      const ring = Array.from({ length:sides+1 }, (_, k) => { const a = TAU*k/sides, n = plus(scaled(side, Math.cos(a)), up, Math.sin(a)); return s.put(...p, ...scaled(n, r), ...n, c, r, k%2 ? 1 : -1, shade, own, long, a*r); });
      if (last) for (let k=0; k<sides; k++) s.face(last[k], ring[k], ring[k+1], last[k+1]);
      last = ring;
    });
  }
  /** Something round about UP at P: a PROFILE of [radius, height, metal]. */
  function turned(p, up, one, profile, sides, { kind, piece:own = 0, shade = 0, from = 0, to = 1 } = {}) {
    const two = cross(one, up), way = k => { const a = TAU*(from+(to-from)*k/sides); return plus(scaled(one, Math.cos(a)), two, Math.sin(a)); }; let v = 0;
    for (let i=0; i+1<profile.length; i++) {
      const [r, z, metal = metals.body] = profile[i], [t, y] = profile[i+1], dr = t-r, dz = y-z, long = Math.hypot(dr, dz) || 1, c = code(metal, kind); let last;
      for (let k=0; k<=sides; k++) {
        const w = way(k), n = unit(plus(scaled(w, dz/long), up, -dr/long)), u = TAU*(from+(to-from)*k/sides)*Math.max(r, t), now = [s.put(...plus(plus(p, w, r), up, z), 0, 0, 0, ...n, c, 1, -1, shade, own, u, v), s.put(...plus(plus(p, w, t), up, y), 0, 0, 0, ...n, c, 1, 1, shade, own, u, v+long)];
        if (last) s.face(last[0], now[0], now[1], last[1]);
        last = now;
      }
      v += long;
    }
  }
  /** A flat plate with the corners in OUTLINE, places, that is THICK and looks along N. */
  function plate(outline, n, thick, { metal = metals.body, rim = metals.gold, kind, piece:own = 0, shade = 0 } = {}) {
    const middle = scaled(outline.reduce((a, b) => plus(a, b)), 1/outline.length), top = outline.map(p => plus(p, n, thick)), one = unit(plus(outline[1], outline[0], -1)), two = cross(n, one), uv = p => { const d = plus(p, middle, -1); return [dot(d, one), dot(d, two)]; };
    for (const [ring, side] of [[top, 1], [outline, -1]]) {
      const heart = s.put(...plus(middle, n, side > 0 ? thick : 0), 0, 0, 0, ...scaled(n, side), code(metal, kind), 1, 0, shade, own, 0, 0), all = ring.map(p => s.put(...p, 0, 0, 0, ...scaled(n, side), code(metal, kind), 1, 1, shade, own, ...uv(p)));
      all.forEach((a, i) => s.face(a, all[(i+1)%all.length], heart));
    }
    outline.forEach((p, i) => { const q = outline[(i+1)%outline.length], out = without(plus(scaled(plus(p, q), .5), middle, -1), unit(plus(q, p, -1))), n_ = without(out, n), c = code(rim, kind); s.face(...[[p, 0], [q, 0], [q, 1], [p, 1]].map(([a, t]) => s.put(...plus(a, n, t*thick), 0, 0, 0, ...n_, c, 1, t*2-1, shade, own, 0, t*thick))); });
  }
  /**
   * A brace that was laced from two flats, as on old bridges: from P to Q, its flats GAP apart along SIDE, with N ties between them that go to and fro.
   */
  function laced(p, q, side_, gap, w, h, n, own = {}) {
    const f = unit(plus(q, p, -1)), side = without(side_, f), up = cross(f, side), at = (t, x) => plus(mix(p, q, t), side, x*gap);
    for (const x of [-1, 1]) bar(at(0, x), at(1, x), up, w, h, { shades:[.45, .45], ...own });
    for (let k=0; k<n; k++) { const x = k%2 ? 1 : -1; bar(at((k+.35)/n, x), at((k+.65)/n+.35/n, -x), up, w*.72, h*.60, { shade:.25, ...own }); }
  }
  /** A line that hangs a little between P and Q. DOWN is where it falls to. */
  const hangs = (p, q, down, deep, n) => Array.from({ length:n+1 }, (_, k) => { const t = k/n; return plus(mix(p, q, t), down, deep*4*t*(1-t)); });
  /** A lamp in its housing on P: a foot, three stays and a hood over the glass. The light itself is drawn by the painter. */
  function lamp(p, up, one, size, kind, rich) {
    const own = piece(3), sides = rich ? 12 : 8, two = cross(one, up);
    turned(p, up, one, [[size*1.05, 0, metals.gold], [size*1.05, size*.22, metals.body], [size*.55, size*.40, metals.glass], [size*.42, size*.95, metals.glass], [size*.10, size*1.15, metals.glass]], sides, { kind, piece:own });
    for (let k=0; k<3; k++) { const a = TAU*k/3, w = plus(scaled(one, Math.cos(a)), two, Math.sin(a)); bar(plus(plus(p, w, size*.86), up, size*.2), plus(plus(p, w, size*.70), up, size*1.42), w, size*.09, size*.09, { metal:metals.gold, kind }); }
    turned(plus(p, up, size*1.40), up, one, [[size*.95, -size*.10, metals.gold], [size*.95, 0, metals.body], [size*.25, size*.32, metals.gold], [0, size*.36, metals.gold]], sides, { kind });
  }
  return { s, roll, piece, prism, box, cut, bar, tube, turned, plate, laced, hangs, lamp };
}

/** The three axes of the first part of a kind, as cathedral-shape.mjs has laid them. */
const axesOf = name => [3, 6, 9].map(o => parts[name][0].place.slice(o, o+3));
/** On which hubs an arch rests, as in cathedral-shape.mjs. */
const rests = (() => { const axes = axesOf('arch'), half = archEnds.half; return hubs.map(h => axes.map(axis => dot(h, axis))).flatMap(h => { const aside = Math.abs(Math.asin(h[2])), t = Math.atan2(h[0], h[1])/half; return aside > .06 && aside < .20 && Math.abs(t) < .40 ? [[h, .9*t*half/ends, Math.sign(h[2])]] : []; }); })();
const bow = (a, c, lift, n) => { const b = plus(scaled(plus(a, c), .5), unit(plus(a, c)), lift); return Array.from({ length:n+1 }, (_, k) => { const u = k/n; return plus(plus(scaled(a, (1-u)**2), b, 2*u*(1-u)), c, u*u); }); };

function *arch(rich) {
  const { s, roll, piece, prism, box, cut, bar, tube, turned, plate, laced, hangs, lamp } = tools(rich ? 4021 : 4021), bays = 24, plates = 72, { dark, body, gold, cable, steel } = metals;
  /** A place: X from -1 to 1 along the arch, Z beside its plane, R from the star. */
  const at = (x, z, r) => [r*Math.sin(ends*x), r*Math.cos(ends*x), z], up = x => [Math.sin(ends*x), Math.cos(ends*x), 0], across = [0, 0, 1];
  const chords = [[1, high, great*.72, 0], [-1, high, great*.72, 0], [1, low, great*.76, .0012], [-1, low, great*.76, .0012]], X = k => rhythm(bays, k), line = (side, r, more) => x => at(x, side*(wideAt(x)+more), r);
  // The four chords: a dark core, and on it one plate behind the other, each cut off at its edges and none exactly like the next.
  for (const [side, r, w, more] of chords) {
    const on = line(side, r, more), top = r === high;
    for (let k=0; k<36; k++) prism(on(rhythm(36, k)), on(rhythm(36, k+1)), up(0), box(w-.00055, tall-.00055), { metal:dark, shade:.55 });
    for (let k=0; k<plates; k++) {
      const a = -1+2*k/plates, b = -1+2*(k+1)/plates, gap = .0006, dw = .00016*(roll()-.5), dh = .00020*(roll()-.3), own = piece(1), c = .0009;
      prism(on(mixed(a, b, gap/.0065*.5)), on(mixed(a, b, 1-gap/.0065*.5)), up(0), cut(w+dw, tall+dh, c), { metal:[body, gold], piece:own, caps:rich, u:a*ends, v:0 });
      if (!top) continue;
      // Hatches, boxes and vents on top of some plates, twelve bolts along others.
      const here = mixed(a, b, .5), kind = roll(), y = tall+dh;
      if (kind < .22) prism(at(here-.0035, side*wideAt(here)-w*.42, r+y), at(here+.0035, side*wideAt(here)-w*.42, r+y), up(here), [[.0011, 0], [.0011, .0005], [.0008, .0008], [-.0008, .0008], [-.0011, .0005], [-.0011, 0]], { metal:[dark, body, steel, body, dark, dark], caps:true, kind:comes, piece:piece(2) });
      else if (kind < .36) turned(at(here, side*wideAt(here)+(roll()-.5)*.002, r+y), up(here), across, [[.0013, -.0001, steel], [.0013, .0003, body], [.0010, .0005, steel], [.0008, .00035, dark], [0, .00035, dark]], rich ? 24 : 12, { kind:comes, piece:piece(2) });
      else if (kind < .50) for (let j=0; j<4; j++) { const x = mixed(a, b, .26+.16*j); prism(at(x, side*wideAt(x)-w*.55, r+y), at(x, side*wideAt(x)+w*.55, r+y), up(x), [[.0004, 0], [.0002, .0006], [-.0002, .0006], [-.0004, 0]], { metal:[dark, steel, dark, dark], kind:comes }); }
      if (rich) for (const z of [-.80, .80]) for (let j=0; j<6; j++) { const x = mixed(a, b, .14+.72*j/5); turned(at(x, side*wideAt(x)+z*w, r+y-.0003), up(x), across, [[.00026, 0, steel], [.00020, .00042, body], [0, .00050, body]], 5, { kind:comes }); }
    }
    // Collars where the bays meet.
    for (let k=1; k<bays; k++) { const x = X(k), half = .00125, dx = half/(r*ends); prism(on(x-dx), on(x+dx), up(x), cut(w+.00050, tall+.00050, .0010), { metal:top ? [steel, body] : [body, gold], caps:true, kind:comes, shade:.05 }); }
    if (top) {
      // Two tracks for whatever travels on the arch, on sleepers.
      for (const z of [-.00195, .00195]) for (let k=0; k<48; k++) { const a = -1+2*k/48, b = a+2/48; prism(at(a, side*wideAt(a)+z, r+tall+.00065), at(b, side*wideAt(b)+z, r+tall+.00065), up(a), box(.00020, .00022), { metal:steel, half:.00020, kind:comes }); }
      for (let k=0; k<(rich ? 288 : 72); k++) { const x = -1+2*(k+.5)/(rich ? 288 : 72); bar(at(x, side*wideAt(x)-.0027, r+tall+.00035), at(x, side*wideAt(x)+.0027, r+tall+.00035), up(x), .00018, .00014, { kind:comes, shade:.2 }); }
    }
    yield;
  }
  // Seen from a little farther, before the laced braces have come, the plain ones stand here.
  const P = (k, side, over) => at(X(k), side*(wideAt(X(k))+(over ? 0 : .0012)), over ? high : low), flat = [0, 0, 1];
  for (let k=1; k<bays; k++) {
    const x = X(k), u = up(x), ties = rich ? 14 : 7;
    for (const side of [-1, 1]) {
      // Posts on both flanks, a ladder each, with a gusset at their head and foot.
      laced(P(k, side, false), P(k, side, true), cross(u, across), .00105, .00030, .00042, rich ? 8 : 5, { metal:dark });
      for (const [r, turn] of [[high-tall, -1], [low+tall, 1]]) { const z = side*(wideAt(x)+(r > 1.015 ? .0008 : .0020)), e = .0042/ends, n = [0, 0, side]; plate([at(x-e, z, r), at(x+e, z, r), at(x+e*.35, z, r+turn*.0030), at(x-e*.35, z, r+turn*.0030)], n, .00034, { kind:comes, metal:dark, rim:steel, piece:piece(2) }); }
    }
    // Beams across, above and below.
    laced(P(k, -1, true), P(k, 1, true), u, .00080, .00030, .00030, rich ? 24 : 12, { metal:dark });
    bar(P(k, -1, false), P(k, 1, false), u, fine*.9, fine*1.1, { metal:dark, shade:.3 });
    if (k === bays-1) break;
    const x1 = X(k+1), heart = at((x+x1)/2, 0, high);
    for (const side of [-1, 1]) {
      laced(P(k, side, true), P(k+1, -side, true), cross(up((x+x1)/2), unit(plus(P(k+1, -side, true), P(k, side, true), -1))), .00092, .00030, .00040, ties*2, { metal:dark });
      // On each flank a brace leans towards the middle, and a thin rod crosses it.
      const leans = k < bays/2; bar(P(k, side, !leans), P(k+1, side, leans), flat, fine*.62, fine*.80, { metal:dark, shades:[.4, .4] }); bar(P(k, side, leans), P(k+1, side, !leans), flat, fine*.22, fine*.22, { metal:steel, shade:.15, kind:comes });
      // A stay that somebody has put in later, in a few bays only.
      bar(at(mixed(x, x1, .12), side*(wideAt(x)-.003), high-.001), at(mixed(x, x1, .84), -side*(wideAt(x)-.010), high-.001), u, .00030, .00030, { metal:body, kind:comes, piece:piece(4) });
    }
    // A plate with six sides where the braces cross, and gussets at the chords.
    const e = .0030, u_ = up((x+x1)/2), f = cross(u_, across);
    plate(Array.from({ length:6 }, (_, j) => plus(plus(heart, f, e*Math.cos(TAU*j/6)), across, e*Math.sin(TAU*j/6))).map(p => plus(p, u_, .0004)), u_, .00045, { kind:comes, metal:steel, rim:dark, piece:piece(1) });
    if (rich) for (let j=0; j<6; j++) turned(plus(plus(plus(heart, u_, .0008), f, e*.62*Math.cos(TAU*(j+.5)/6)), across, e*.62*Math.sin(TAU*(j+.5)/6)), u_, across, [[.00030, 0, steel], [.00022, .0004, body], [0, .00046, body]], 6, { kind:comes });
    if (k%6 === 0) yield;
  }
  // Cables between the posts, in bundles, each hanging a little differently, held by clamps.
  const lines = 3, pieces = rich ? 8 : 4;
  for (const side of [-1, 1]) for (let j=0; j<lines; j++) {
    const r0 = high-.0038-.0008*j, z0 = -.0034-.0007*(j%2), path = [];
    for (let k=0; k<bays; k++) { const p = at(X(k), side*(wideAt(X(k))+z0), r0), q = at(X(k+1), side*(wideAt(X(k+1))+z0), r0); path.push(...hangs(p, q, scaled(up(X(k+.5)), -1), .0006+.0013*roll(), pieces).slice(0, k === bays-1 ? undefined : -1)); }
    tube(path, [.00036, .00026, .00030][j%3], rich ? 7 : 4, { metal:j%3 === 1 ? steel : cable, kind:comes, shade:.2 });
  }
  for (const side of [-1, 1]) for (let k=1; k<bays; k++) { const x = X(k), z = side*(wideAt(x)-.0038); bar(at(x, z, high-.0030), at(x, z, high-.0064), across, .00060, .00040, { metal:steel, half:.00040, caps:true, kind:comes, piece:piece(2) }); }
  yield;
  // One bundle more goes its own way, from flank to flank, and lies on the lower beams.
  for (let j=0; j<4; j++) { const path = Array.from({ length:(rich ? 144 : 72)+1 }, (_, k, n = rich ? 144 : 72) => { const x = -1+2*k/n; return at(x, wideAt(x)*.55*Math.sin(x*5.2+.6)+.0009*(j%2)+.0004*Math.sin(x*31+j*2), low+.0012+.0008*(j >> 1)+.0005*Math.sin(x*47+j)); }); tube(path, [.00042, .00026, .00030, .00024][j], rich ? 7 : 4, { metal:j === 1 ? steel : cable, kind:comes, shade:.25 }); }
  // A gallery on the outer flank of each side: a walk on brackets, posts, and a rail that hands have polished.
  for (const side of [-1, 1]) {
    const z = (x, o) => side*(wideAt(x)+great*.72+o), r = high-.0006, posts = rich ? 288 : 96;
    for (let k=0; k<48; k++) { const a = -1+2*k/48, b = a+2/48; prism(at(a, z(a, .00115), r), at(b, z(b, .00115), r), up(a), box(.00105, .00016), { metal:dark, half:.00016, kind:comes, u:a*ends }); for (const [h, w] of [[.00150, .00013], [.00085, .00009]]) prism(at(a, z(a, .0021), r+h), at(b, z(b, .0021), r+h), up(a), box(w, w), { metal:steel, half:w, kind:comes, piece:rich ? piece(2) : 0 }); }
    for (let k=0; k<=posts; k++) { const x = -.985+1.97*k/posts; bar(at(x, z(x, .0021), r), at(x, z(x, .0021), r+.0015), across, .00009, .00009, { metal:steel, kind:comes }); }
    for (let k=0; k<72; k++) { const x = -1+2*(k+.5)/72; bar(at(x, z(x, -.0001), r-.0017), at(x, z(x, .0019), r-.0001), up(x), .00016, .00020, { metal:dark, kind:comes }); }
    yield;
  }
  // The lamps that were always there, in their housings, and what they shine on.
  const lamps = Array.from({ length:17 }, (_, k) => .94*(k/8-1)).flatMap(x => [-1, 1].map(side => at(x, side*wideAt(x), high+tall)));
  lamps.forEach((p, i) => lamp(p, up(.94*((i >> 1)/8-1)), across, .00105, comes, rich));
  // The flying buttresses.
  for (const [foot, x, side] of rests) {
    const n = 24, one = bow(at(x, side*(wideAt(x)+.003), low), scaled(foot, 1.006), .004, n), two = bow(at(x, side*(wideAt(x)+.002), high-.001), scaled(foot, 1.012), .005, n), stout = u => 1.35-1.4*u*(1-u);
    for (let k=0; k<n; k++) { const own = piece(1), w = stout((k+.5)/n), gap = .06; prism(mix(one[k], one[k+1], gap), mix(one[k], one[k+1], 1-gap), up(x), cut(middle*.85*w, middle*1.5*w, .0004), { metal:[body, gold], piece:own }); prism(mix(two[k], two[k+1], gap), mix(two[k], two[k+1], 1-gap), up(x), cut(middle*.7*w, middle*w, .0003), { metal:[body, gold], piece:own }); }
    tube(one, middle*.7, 5, { metal:dark, shade:.5 }); tube(two, middle*.5, 5, { metal:dark, shade:.5 });
    for (let k=1; k<n; k++) { bar(one[k], two[k], across, fine*.5, fine*.6, { shade:.3 }); if (k < n-1) bar(k%2 ? one[k] : two[k], k%2 ? two[k+1] : one[k+1], across, fine*.36, fine*.44, { kind:comes, shade:.3 }); }
    tube(hangs(one[0], one[n], up(x), .0032, 24).map(p => plus(p, across, side*.0014)), .00026, rich ? 6 : 4, { kind:comes });
  }
  s.light(lamps.map(p => { const l = Math.hypot(p[0], p[1]); return [p[0]*(l+.0008)/l, p[1]*(l+.0008)/l, p[2]]; }), p => { const k = Math.round((Math.atan2(p[0], p[1])/ends/.94+1)*8)*2+(p[2] > 0 ? 1 : 0); return [k, k-2, k+2]; }, .0026, .60);
  return s.done();
}

/** The ways of the great arches from a rose window, as angles around it, and of the finer ones between them with their feet. */
const { ways, fans } = (() => {
  const axes = axesOf('rose'), up = axes[1], ways = arcs.filter(pair => pair.includes(0)).map(([a, b]) => without(roses[a === 0 ? b : a], up)), mine = v => axes.map(axis => dot(v, axis)), far = (a, b) => Math.hypot(...plus(a, b, -1));
  return { ways:ways.map(v => { const [x, , z] = mine(v); return Math.atan2(z, x); }), fans:hubs.flatMap(h => { const d = far(h, up); if (d < .05 || d > .36) return []; const way = without(h, up); return ways.some(v => dot(v, way) > .75) ? [] : [{ way:mine(way), foot:mine(h) }]; }) };
})();

/** Whether nothing leaves a rose window at the angle A. */
const isFree = a => [...ways.map(w => [w, .40]), ...fans.map(({ way:[x, , z] }) => [Math.atan2(z, x), .20])].every(([w, room]) => Math.abs(Math.atan2(Math.sin(a-w), Math.cos(a-w))) > room);

function *rose(rich) {
  const { s, roll, piece, prism, box, cut, bar, tube, turned, plate, laced, hangs, lamp } = tools(7207), { dark, body, gold, bright, cable, steel } = metals, R = roseRadius, up = [0, 1, 0], one = [1, 0, 0], N = 144, K = 12;
  const on = (a, r, h) => [r*Math.cos(a), h, r*Math.sin(a)], out = a => on(a, 1, 0), free = isFree;
  /** A ring with a moulded section, polished where its inner edge meets the light. */
  function ring(r, h, w, d, inner = gold, n = N) { turned([0, h, 0], up, one, [[r-w, -d*.6, dark], [r-w*.6, -d, dark], [r+w*.6, -d, body], [r+w, -d*.6, body], [r+w, d*.6, gold], [r+w*.6, d, body], [r-w*.6, d, inner], [r-w, d*.6, inner], [r-w, -d*.6, inner]], n); }
  const W = great*.80, D = great*.56, top = high-.0005;
  ring(R, top, W-.00035, D-.00035, bright);
  ring(R, high-.0105, great*.62, great*.36);
  ring(R*.70, high-.002, middle*.75, middle*1.8);
  ring(R*.42, high-.001, middle*1.15, middle*2.4, bright);
  ring(R*1.05, 1.0070, middle*1.9, middle*1.4, bright);
  ring(R*.16, high, middle*.9, middle*1.8, bright, 72);
  ring(R*.86, high-.002, fine, middle*1.2);
  yield;
  // The great ring is clad in 48 plates. Its inner edge stays one clean line of gold.
  for (let k=0; k<48; k++) {
    const g = .06, own = piece(1), d = .00014*roll(), profile = [[R-W*.42, D-.0001, gold], [R-W*.42, D+d, body], [R+W*.62, D+d, body], [R+W+d, D*.62, dark], [R+W+d, -D*.62, body], [R+W*.62, -D-d, body], [R+W*.1, -D-d, body]];
    turned([0, top, 0], up, one, profile, rich ? 6 : 3, { piece:own, from:(k+g)/48, to:(k+1-g)/48 });
    const a = TAU*(k+.5)/48, y = top+D+d, kind = roll();
    if (kind < .30) prism(on(a-.030, R+.0007, y), on(a+.030, R+.0007, y), up, [[.0010, 0], [.0010, .0005], [.0007, .0008], [-.0007, .0008], [-.0010, .0005], [-.0010, 0]], { metal:[dark, body, steel, body, dark, dark], caps:true, kind:comes, piece:piece(2) });
    else if (kind < .55) for (let j=-2; j<3; j++) prism(on(a+j*.017, R-.0008, y), on(a+j*.017, R+.0024, y), up, [[.0004, 0], [.0002, .0006], [-.0002, .0006], [-.0004, 0]], { metal:[dark, steel, dark, dark], kind:comes });
    if (rich) for (const r of [R-W*.28, R+W*.50]) for (let j=0; j<6; j++) turned(on(a+(j-2.5)*.0195, r, y-.0003), up, one, [[.00026, 0, steel], [.00020, .00042, body], [0, .0005, body]], 5, { kind:comes });
  }
  yield;
  // An arcade between the great ring and the one below it: 48 posts, a pointed arch in each bay, and a rod across.
  for (let k=0; k<48; k++) {
    const a = TAU*(k+.5)/48, b = a+TAU/48, h0 = high-.0105+great*.36, h1 = top-D, m = (a+b)/2, spring = mixed(h0, h1, .42);
    laced(on(a, R, h0), on(a, R, h1), cross(up, out(a)), .00085, .00028, .00060, rich ? 7 : 4, { metal:dark });
    for (const [from, to] of [[a, m], [b, m]]) { const arc = Array.from({ length:(rich ? 7 : 4) }, (_, q, n = rich ? 6 : 3) => { const x = q/n; return on(mixed(from, to, x), R+.0012, mixed(spring, h1-.0002, Math.sin(Math.PI/2*x)**.75)); }); for (let q=0; q+1<arc.length; q++) bar(arc[q], arc[q+1], out(m), .00026, .00042, { metal:body, kind:comes }); }
    bar(on(a, R-.0016, h0), on(b, R-.0016, h1), out(m), .00018, .00018, { metal:steel, kind:comes, shade:.2 }); bar(on(b, R-.0016, h0), on(a, R-.0016, h1), out(m), .00018, .00018, { metal:steel, kind:comes, shade:.2 });
  }
  yield;
  // Collars and bolts on the inner rings.
  for (const [r, h, w, d, n] of [[R*.70, high-.002, middle*.75, middle*1.8, 24], [R*.42, high-.001, middle*1.15, middle*2.4, 24], [R*1.05, 1.0070, middle*1.9, middle*1.4, 48]]) for (let k=0; k<n; k++) { const a = TAU*(k+.5)/n; prism(on(a-.0008/r, r, h), on(a+.0008/r, r, h), up, cut(w+.00035, d+.00035, .0004), { metal:[body, gold], caps:true, kind:comes, piece:piece(2) }); }
  for (let k=0; k<K; k++) {
    const a = TAU*k/K, h = high-.002, n = rich ? 14 : 10, m = rich ? 12 : 8, b = a+TAU/(2*K), flat = Array.from({ length:n+1 }, () => up);
    // The twelve ribs, as they are: from the inner ring out, where they fork and meet their neighbours in pointed arches.
    prism(on(a, R*.17, h), on(a, R*.42, h), up, box(fine, middle*1.1), { half:fine, metal:body, shades:[.5, .3] });
    for (const side of [-1, 1]) {
      const path = Array.from({ length:n+1 }, (_, q) => { const x = q/n; return on(a+side*TAU/(2*K)*Math.sin(Math.PI/2*x)**1.5, R*(.44+.53*x), h); });
      for (let q=0; q<n; q++) prism(path[q], path[q+1], up, cut(fine*1.05, middle*1.1, .0003), { half:fine, metal:[body, gold], shades:[q ? 0 : .6, q === n-1 ? .6 : 0] });
      // Finer tracery in each light: a smaller arch, and an eye over it.
      const small = Array.from({ length:n+1 }, (_, q) => { const x = q/n; return on(a+side*TAU/(2*K)*(.55+.42*Math.sin(Math.PI/2*x)**2), R*(.72+.125*x), h+.0004); }); for (let q=0; q<n; q++) bar(small[q], small[q+1], up, .00030, .0011, { metal:body, kind:comes });
      tube(hangs(on(a+side*.03, R*.44, h+.0022), on(a+side*.21, R*.955, h+.0016), up, -.0008, 10), .00020, rich ? 6 : 4, { metal:steel, kind:comes });
    }
    // The eyes: twelve rings with six lights each.
    const eye = on(b, R*.785, h), r = .0060; turned(eye, up, one, [[r-.0006, -.0014, dark], [r+.0006, -.0014, body], [r+.0006, .0012, gold], [r-.0006, .0012, gold], [r-.0006, -.0014, gold]], rich ? 36 : 18, { kind:comes });
    for (let j=0; j<6; j++) { const w = TAU*j/6+b; bar(plus(eye, on(w, .0014, 0)), plus(eye, on(w, r, 0)), up, .00026, .0009, { metal:body, kind:comes }); } turned(eye, up, one, [[.0016, -.0009, dark], [.0016, .0009, gold], [.0010, .0012, gold], [.0008, .0006, dark], [0, .0006, dark]], 12, { kind:comes });
    // Stays from the hub to the ring, in pairs that cross, as in a wheel.
    for (const side of [-1, 1]) tube([on(a+side*.02, R*.17, high+.0036), on(a+side*.16, R*.945, high+.0010)], .00016, 4, { metal:steel, kind:comes, ups:[up, up] });
    // The drum under it: slender columns, drawn in like a waist, each of two staves.
    for (const side of [-1, 1]) { const path = Array.from({ length:m+1 }, (_, q) => { const x = q/m; return on(b+side*.0115, R*(1+.05*x-.075*Math.sin(Math.PI*x)), high-.009+(1.0070-high+.009)*x); }); for (let q=0; q<m; q++) bar(path[q], path[q+1], out(b), fine*.62, fine*1.3, { metal:body, shades:[q ? 0 : .5, q === m-1 ? .5 : 0] }); }
    for (let q=1; q<m; q++) { const x = q/m, r_ = R*(1+.05*x-.075*Math.sin(Math.PI*x)), y = high-.009+(1.0070-high+.009)*x; bar(on(b-.0115, r_, y), on(b+.0115, r_, y), up, .00030, .00034, { kind:comes }); }
    yield;
  }
  // A gallery runs around the window outside, with 24 small lamps under its rail.
  const walk = high-.0021, outer = R+W, posts = rich ? 288 : 144, lamps = [];
  turned([0, walk, 0], up, one, [[outer, -.0002, dark], [outer+.0024, -.0002, steel], [outer+.0024, .0002, dark], [outer, .0002, dark]], N, { kind:comes });
  for (const [h, w] of [[.0017, .00015], [.0010, .00010]]) turned([0, walk+h, 0], up, one, [[outer+.0023-w, -w, steel], [outer+.0023+w, -w, steel], [outer+.0023+w, w, steel], [outer+.0023-w, w, steel], [outer+.0023-w, -w, steel]], N, { kind:comes });
  for (let k=0; k<posts; k++) { const a = TAU*(k+.5)/posts; bar(on(a, outer+.0023, walk), on(a, outer+.0023, walk+.0017), out(a), .00010, .00010, { metal:steel, kind:comes }); }
  for (let k=0; k<48; k++) { const a = TAU*k/48; bar(on(a, outer-.0002, walk-.0022), on(a, outer+.0021, walk-.0001), up, .00018, .00024, { kind:comes }); }
  for (let k=0; k<24; k++) { const a = TAU*(k+.5)/24, p = on(a, outer+.0022, walk+.0017); lamps.push(on(a, outer+.0019, walk+.0015)); turned(p, up, one, [[.00055, -.0001, gold], [.00042, .0005, metals.glass], [.0001, .0007, gold]], 8, { kind:comes, piece:piece(3) }); }
  yield;
  // Twelve berths stand out between the arches, for the machines that keep all this going.
  for (let k=0; k<K; k++) {
    const a = TAU*(k+.5)/K; if (!free(a)) continue;
    const side = cross(up, out(a)), h = high-.0066, r0 = R+great*.5, r1 = R+.0185;
    for (const x of [-1, 1]) { laced(plus(on(a, r0, h), side, x*.0021), plus(on(a, r1, h), side, x*.0021), up, .00070, .00026, .00030, rich ? 12 : 6, { metal:body, kind:comes }); bar(plus(on(a, R+.002, 1.0070), side, x*.0014), plus(on(a, r1-.004, h-.0006), side, x*.0021), side, .00034, .00034, { kind:comes }); }
    for (let j=0; j<6; j++) { const r = mixed(r0, r1, (j+.5)/6); bar(plus(on(a, r, h+.0007), side, -.0024), plus(on(a, r, h+.0007), side, .0024), up, .00036, .00016, { metal:steel, kind:comes }); }
    const p = on(a, r1-.0004, h+.0010); lamps.push(on(a, r1-.0008, h+.0020)); turned(p, up, one, [[.00060, 0, gold], [.00048, .0006, metals.glass], [.0001, .0009, gold]], 8, { kind:comes, piece:piece(3) });
  }
  // Between the great arches finer ones go down to the hubs that are left.
  for (const { way, foot } of fans) {
    const n = 22, path = bow(plus(scaled(way, R+.003), up, high-.006), scaled(foot, 1.010), .006, n), stout = u => 1.25-.9*u*(1-u);
    tube(path, middle*.7, 5, { metal:dark, shade:.5 });
    for (let k=0; k<n; k++) prism(mix(path[k], path[k+1], .05), mix(path[k], path[k+1], .95), up, cut(middle*stout((k+.5)/n), middle*1.7*stout((k+.5)/n), .0004), { metal:[body, gold], piece:piece(1) });
    const side = unit(cross(up, way)); for (const x of [-1, 1]) tube(path.map((p, k) => plus(plus(p, side, x*.0028), up, -.0010*Math.sin(Math.PI*k/n*6)**2)), .00026, rich ? 6 : 4, { kind:comes });
  }
  // The mast: a foot, three rings, stays, and the light at its tip.
  turned([0, high, 0], up, one, [[.0060, -.004, body], [.0060, .003, gold], [.0042, .005, body], [.0022, .008, body], [.0015, .0150, gold], [.0019, .0154, gold], [.0019, .0165, body], [.0010, .0175, body], [.0004, mast, gold], [0, mast, gold]], rich ? 36 : 20);
  for (let k=0; k<K; k++) { const a = TAU*(k+.5)/K; bar(on(a, .0058, high+.0030), on(a, .0021, high+.0078), out(a), .00030, .00060, { metal:gold, kind:comes }); if (k%2) tube([on(a, .0014, high+.0160), on(a, R*.16, high+.0036)], .00013, 4, { metal:steel, kind:comes, ups:[one, one] }); }
  for (const [h, r] of [[.0105, .0024], [.0128, .0021]]) turned([0, high+h, 0], up, one, [[r-.0004, -.0001, gold], [r, -.0001, gold], [r, .0002, gold], [r-.0004, .0002, gold], [r-.0004, -.0001, gold]], 24, { kind:comes });
  s.light(lamps, p => { const a = Math.atan2(p[2], p[0])/TAU, k = Math.round(a*24-.5); return [...[-1, 0, 1].map(d => ((k+d)%24+24)%24), ...Array.from({ length:Math.max(0, lamps.length-24) }, (_, j) => 24+j)]; }, .0030, .5);
  return s.done();
}

/** A girder from x = 0 to 1. Its lengths across are true, and what is thin along it is made for the usual one, see cathedral-shape.mjs. */
function *girder(rich) {
  const { s, roll, piece, prism, box, cut, bar, tube, turned, plate, laced, hangs } = tools(911), { dark, body, gold, cable, steel } = metals, L = .29, w = .0052, lo = girderLow, hi = girderTop, bays = 12, from = .045, up = [0, 0, 1], side = [0, 1, 0], along = [1, 0, 0];
  // It is built L long and squeezed to 1 at the end.
  const x = k => L*(.5+.5*(1-2*from)*(.62*Math.sin(Math.PI/2*(2*k/bays-1))+.38*(2*k/bays-1))), P = (k, y, z) => [x(k), y*w, z ? hi : lo];
  for (const y of [-1, 1]) for (const z of [0, 1]) {
    const a = L*from*.4, long = L*(1-from*.8), many = 24, W = middle*.62, H = middle*.72;
    for (let k=0; k<12; k++) prism([a+long*k/12, y*w, z ? hi : lo], [a+long*(k+1)/12, y*w, z ? hi : lo], up, box(W-.00028, H-.00028), { metal:dark, half:.0008, shade:.5 });
    for (let k=0; k<many; k++) prism([a+long*(k+.035)/many, y*w, z ? hi : lo], [a+long*(k+.965)/many, y*w, z ? hi : lo], up, cut(W, H, .00034), { metal:[body, gold], half:W, piece:piece(1), caps:rich, u:long*k/many });
    for (let k=0; k<=bays; k++) prism([x(k)-.0009, y*w, z ? hi : lo], [x(k)+.0009, y*w, z ? hi : lo], up, cut(W+.00036, H+.00036, .0004), { metal:[body, gold], half:W, caps:true, kind:comes });
  }
  yield;
  for (let k=0; k<=bays; k++) {
    const lift = k < bays/2;
    for (const y of [-1, 1]) laced(P(k, y, 0), P(k, y, 1), along, .00052, .00020, .00026, rich ? 5 : 3, { metal:dark });
    for (const z of [0, 1]) bar(P(k, -1, z), P(k, 1, z), up, fine*.62, fine*.72, { shades:[.5, .5] });
    if (k === bays) break;
    for (const y of [-1, 1]) {
      // One stout brace on each flank, as before, a rod against it, and a small one that halves the longer half.
      laced(P(k, y, +!lift), P(k+1, y, +lift), up, .00040, .00020, .00030, rich ? 14 : 8, { metal:dark });
      bar(P(k, y, +lift), P(k+1, y, +!lift), side, .00020, .00020, { metal:steel, kind:comes });
      bar([(x(k)+x(k+1))/2, y*w, lo], [(x(k)+x(k+1))/2, y*w, (lo+hi)/2], side, .00026, .00026, { kind:comes });
      for (const z of [0, 1]) { const h = z ? hi-.0013 : lo+.0013, e = .0023; plate([[x(k)-e, y*(w+.0006), h], [x(k)+e, y*(w+.0006), h], [x(k)+e*.4, y*(w+.0006), h+(z ? -.0011 : .0011)], [x(k)-e*.4, y*(w+.0006), h+(z ? -.0011 : .0011)]], [0, y, 0], .00022, { metal:steel, kind:comes, piece:piece(2) }); }
    }
    // The top is a lattice of crossed flats with a small plate at each crossing.
    bar(P(k, lift ? -1 : 1, 1), P(k+1, lift ? 1 : -1, 1), up, .00052, .00030, { metal:dark, shades:[.45, .45] });
    bar(P(k, lift ? 1 : -1, 1), P(k+1, lift ? -1 : 1, 1), up, .00018, .00018, { metal:steel, kind:comes });
    bar([mixed(x(k), x(k+1), .1), w*.7, hi-.0004], [mixed(x(k), x(k+1), .9), -w*.1, hi-.0004], up, .00022, .00022, { metal:body, kind:comes, piece:piece(4) });
  }
  yield;
  // Beside one of the flanks run the lines that lead power and orders to the mirrors.
  const begins = x(0), length = x(bays)-x(0);
  for (let j=0; j<3; j++) { const y = -.0042+.00065*j, path = []; for (let k=0; k<bays; k++) path.push(...hangs([x(k), y, hi-.0008], [x(k+1), y, hi-.0008], [0, 0, -1], .0002+.0007*roll(), 4).slice(0, k === bays-1 ? undefined : -1)); tube(path, [.00024, .00017, .00020][j%3], rich ? 6 : 4, { metal:j%3 === 1 ? steel : cable, kind:comes, ups:path.map(() => up) }); }
  // The drives of the mirrors: a box where each rail comes in, with a round head on every other one.
  for (const y of [-1, 1]) for (let k=0; k<28; k++) {
    const a = begins+length*(k+.5)/28, out = y*(w+.00135);
    prism([a-.00125, out, lo-.0002], [a+.00125, out, lo-.0002], up, cut(.00060, .00068, .00020), { metal:[k%2 ? steel : body, gold], caps:true, kind:comes, piece:piece(1), half:.0006 });
    if (rich || k%2) turned([a, out+y*.0006, lo-.0002], [0, y, 0], along, [[.00042, 0, gold], [.00042, .00030, gold], [.00022, .00042, dark], [0, .00042, dark]], rich ? 12 : 6, { kind:comes });
  }
  const { own, order } = s.done();
  // Now it is as long as the frame of a girder wants it.
  for (let i=0; i<own.length; i+=nearSize) { own[i] /= L; own[i+3] /= L; }
  return { own, order };
}

function *hub(rich) {
  const { s, piece, prism, box, cut, bar, tube, turned, plate, lamp } = tools(313), { dark, body, gold, steel } = metals, S = .0128, up = [0, 1, 0], one = [1, 0, 0], on = (a, r, h) => [r*Math.cos(a), 1+h, r*Math.sin(a)], sides = rich ? 72 : 52;
  turned([0, 1, 0], up, one, [[0, -.0075, dark], [S*.55, -.0070, dark], [S*.96, -.0030, gold], [S, -.0022, body], [S, .0052, gold], [S*.95, .0060, body], [S*.72, .0072, gold], [S*.68, .0075, dark], [S*.60, .0066, dark], [S*.40, .0066, gold], [S*.36, .0074, body], [S*.20, .0084, body], [0, .0087, body]], sides);
  for (let k=0; k<12; k++) {
    const a = TAU*(k+.5)/12, g = .05;
    // Its drum is clad in twelve plates, its step carries twelve ribs and as many bolts.
    turned([0, 1, 0], up, one, [[S-.0002, -.0017, gold], [S+.00034, -.0015, body], [S+.00034, .0045, gold], [S-.0002, .0047, gold]], rich ? 6 : 3, { piece:piece(1), from:(k+g)/12, to:(k+1-g)/12, kind:comes });
    bar(on(a, S*.40, .0069), on(a, S*.60, .0069), up, .00034, .00050, { metal:gold, kind:comes });
    turned(on(a, S*.82, .0066), up, one, [[.00060, 0, body], [.00060, .0005, gold], [.00034, .0007, gold], [0, .0007, gold]], 6, { kind:comes });
    prism(on(a, S*.70, .0073), on(a, S*.92, .0062), up, box(.00026, .00040), { metal:body, half:.00026, kind:comes });
    if (rich) for (let j=0; j<4; j++) turned(on(a+(j-1.5)*.10, S+.0002, .0030), on(a+(j-1.5)*.10, 1, -1), up, [[.00022, 0, gold], [.00016, .0003, gold], [0, .00036, gold]], 5, { kind:comes });
    // Below, where it is hot, it has grooves instead of one flat face.
    prism(on(a, S*.30, -.00725), on(a, S*.86, -.0046), up, box(.0005, .0004), { metal:body, half:.0004, kind:comes });
  }
  for (const r of [.34, .52, .70]) { const h = r < .55 ? -.0073+.0006*(r-.34)/.2 : -.0060; turned([0, 1, 0], up, one, [[S*r-.0003, h-.0006, gold], [S*r+.0003, h-.0006, gold], [S*r+.0003, h+.0004, body], [S*r-.0003, h+.0004, body], [S*r-.0003, h-.0006, gold]], rich ? 48 : 24, { kind:comes }); }
  lamp(on(0, 0, .0086), up, one, .00090, comes, rich);
  bar(on(.6, S*.5, .0066), on(.6, S*.5, .0135), one, .00016, .00016, { metal:gold, kind:comes });
  s.light([[0, 1.0098, 0]], () => [0], .0036, .8);
  yield;
  return s.done();
}

/**
 * A machine at rest: the solar weaver of clip 4 with its six limbs folded, a drum of foil under it and one small amber lamp, .0052 long. It lies on y = 0 and looks along x. The size of the shell is seen by it.
 */
function *machine(rich) {
  const { s, prism, bar, tube, turned, piece } = tools(1201), { dark, body, gold, steel, glass } = metals, up = [0, 1, 0], one = [1, 0, 0], sides = rich ? 30 : 14, k_ = .0021;
  turned([0, .0007, 0], up, one, [[k_*.60, 0, dark], [k_*.95, k_*.22, gold], [k_, k_*.34, body], [k_*.90, k_*.62, gold], [k_*.62, k_*.86, steel], [k_*.40, k_*.92, gold], [k_*.34, k_*.86, dark], [0, k_*.84, dark]], sides);
  turned([0, .0002, 0], up, one, [[k_*.52, 0, gold], [k_*.52, .0006, steel], [k_*.30, .0006, dark]], sides);
  for (let k=0; k<6; k++) {
    // A limb goes out to its knee and comes back to its foot beside the body.
    const a = TAU*(k+.5)/6, b = a+.42, p = [k_*.86*Math.cos(a), .0007+k_*.5, k_*.86*Math.sin(a)], knee = [k_*1.62*Math.cos(b), .0007+k_*.95, k_*1.62*Math.sin(b)], foot = [k_*1.18*Math.cos(b+.55), .0001, k_*1.18*Math.sin(b+.55)];
    tube([p, knee], .00022, rich ? 7 : 5, { metal:body }); tube([knee, foot], .00016, rich ? 7 : 5, { metal:steel }); turned(knee, up, one, [[.00030, -.0002, gold], [.00030, .0002, gold], [0, .0003, gold]], 7);
    prism([k_*.70*Math.cos(a), .0007+k_*.72, k_*.70*Math.sin(a)], [k_*1.04*Math.cos(a), .0007+k_*.44, k_*1.04*Math.sin(a)], up, [[.00055, 0], [.00030, .0002], [-.00030, .0002], [-.00055, 0]], { metal:[body, gold, body, dark], caps:true });
  }
  turned([k_*.1, .0007+k_*.88, 0], up, one, [[.00042, 0, gold], [.00034, .0003, glass], [.0001, .0005, glass]], 8, { piece:3.5 });
  for (const z of [-1, 1]) prism([-k_*.9, .0007+k_*.55, z*k_*.35], [-k_*1.9, .0007+k_*.75, z*k_*.55], up, [[.0006, 0], [.0005, .0001], [-.0005, .0001], [-.0006, 0]], { metal:[gold, steel, gold, dark], caps:true });
  s.light([[k_*.1, .0007+k_*1.15, 0]], () => [0], .0011, .9);
  yield;
  return s.done();
}

/** Where machines rest: on the tracks of the arches, in the berths of the rose windows, here and there on a girder. As the places in cathedral-shape.mjs. */
export const machines = (() => {
  const roll = dice(60), out = [], add = (p, x, up) => out.push({ place:[...p, ...x, ...up, ...cross(x, up)], middle:p, reach:.004 });
  parts.arch.forEach(({ place:p }, i) => {
    const [along, up, side] = [p.slice(3, 6), p.slice(6, 9), p.slice(9, 12)], many = [1, 2, 1, 3][i%4];
    for (let k=0; k<many; k++) { const x = -.86+1.72*roll(), t = ends*x, z = (roll() < .5 ? -1 : 1)*wideAt(x), u = plus(scaled(along, Math.sin(t)), up, Math.cos(t)), f = plus(scaled(along, Math.cos(t)), up, -Math.sin(t)); add(plus(scaled(u, high+tall+.0008), side, z), scaled(f, roll() < .5 ? -1 : 1), u); }
  });
  parts.rose.forEach(({ place:p }) => {
    const [x, up, z] = [p.slice(3, 6), p.slice(6, 9), p.slice(9, 12)];
    for (let k=0; k<12; k++) { const a = TAU*(k+.5)/12; if (roll() > .5 || !isFree(a)) continue; const out_ = plus(scaled(x, Math.cos(a)), z, Math.sin(a)); add(plus(scaled(out_, roseRadius+.0125), up, high-.0066+.0009), out_, up); }
  });
  parts.girder.forEach(({ place:p, ends:[a, b] }) => { if (roll() > .16) return; const along = unit(p.slice(3, 6)), up = p.slice(9, 12), t = .2+.6*roll(), at = plus(a, plus(b, a, -1), t), rises = plus(scaled(at, 1/Math.hypot(...at)), at, -1); add(plus(plus(at, rises), up, girderTop+middle*.72+.0002), along, unit(at)); });
  return out;
})();

/** Builds the near shapes, piece by piece: { arch, rose, girder, hub, machine }, each { own, order }. MASTER asks for the finest. */
export function* nearShapes(master) {
  const made = {};
  for (const [name, shape] of Object.entries({ arch, rose, girder, hub, machine })) { made[name] = yield* shape(master); yield; }
  return made;
}
