import { archEnds, cross, dot, field, frames, level, lights, parts, plus, rows, scaled, unit } from './cathedral-shape.mjs';

// The shell drawn wide around one place, for a flight low over a plain. AT is that place, as a way from the star, FRAME the one we fly over, and BY how many times as wide everything lies around it. (`oneStar`, a place from which all these mirrors see the star, is read by cathedral.mjs itself.) The ways along
// the ground grow, but bars, windows and lamps stay as thick and as high as they are, and the mirrors as large.
//
// What lies near AT is put on a larger ball that touches the shell there. Its radius is BY times BY: then a frame that is BY times as wide bulges as much as before, so its mirrors keep their plane. What lies on the
// far side of the star stays where it is.

/** A girder that is drawn out is put together from so many pieces at most. */
export const piecesMost = 9;
const near = 1.75, around = ([x, y, z], k, a) => { const c = Math.cos(a), s = Math.sin(a), d = 1-c; return [[c+k[0]*k[0]*d, k[0]*k[1]*d-k[2]*s, k[0]*k[2]*d+k[1]*s], [k[1]*k[0]*d+k[2]*s, c+k[1]*k[1]*d, k[1]*k[2]*d-k[0]*s], [k[2]*k[0]*d-k[1]*s, k[2]*k[1]*d+k[0]*s, c+k[2]*k[2]*d]].map(([p, q, r]) => p*x+q*y+r*z); };
const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, dot(a, b))));

/** { layouts, lights, fields, stays }: the skeleton in two parts for `skeleton` of cathedral.mjs, each with its ball, the lamps, the lattices of mirrors in the frames near by, and which frames stay as they are. */
export function stretched({ at, frame:plain, by, flat = 1, tall = 1, omits = {} }) {
  // FLAT makes the ball larger still for all but the plain itself. It is moved so that it goes on meeting the corners of the plain, which then lie less deep under its top.
  const large = by*by*flat, spread = Math.max(...frames[plain].corners.map(c => angle(c, at)))*by, sinks = R => R*(1-Math.cos(spread/R)), middle = scaled(at, 1-large-sinks(by*by)+sinks(large));
  /** Where a way P from the star comes to lie, and TURN, which turns ways there as the ground is turned. */
  function seat(p) {
    const a = angle(p, at), axis = cross(at, p), long = Math.hypot(...axis), k = long > 1e-9 ? scaled(axis, 1/long) : [1, 0, 0], turn = v => around(v, k, a*by/large-a), up = turn(p);
    return { up, turn, on:plus(middle, up, large) };
  }
  const isNear = p => angle(unit(p), at) < near, rigid = (one, high = 1) => { const p = one.place, up = unit([p[6], p[7], p[8]]), { up:u, turn, on } = seat(up); return { place:[...plus(on, u, -high), ...[3, 6, 9].flatMap(o => scaled(turn(p.slice(o, o+3)), high))], middle:plus(on, u, .01*high), reach:one.reach*high }; };
  // Those that are left out, by their numbers in `parts`.
  const without_ = (name, numbers = []) => new Set(numbers.map(i => parts[name][i])), noArch = without_('arch', omits.arches), noRose = without_('rose', omits.roses);
  const those = Object.fromEntries(Object.entries(parts).map(([name, list]) => [name, list.filter(one => isNear(one.middle))])), stay = Object.fromEntries(Object.entries(parts).map(([name, list]) => [name, list.filter(one => !isNear(one.middle))]));
  // An arch keeps its ends at the rose windows, which do not grow.
  const longer = (archEnds.half*by-(archEnds.half-archEnds.ends)*tall)/archEnds.ends;
  const arch = those.arch.filter(one => !noArch.has(one)).map(one => {
    const p = one.place, { up, turn, on } = seat(unit(p.slice(6, 9))), along = turn(p.slice(3, 6));
    const spots = [-1, -.5, 0, .5, 1].map(x => { const t = x*archEnds.ends*longer/large; return plus(plus(middle, up, (large+.016)*Math.cos(t)), along, (large+.016)*Math.sin(t)); });
    return { place:[...middle, ...along, ...up, ...scaled(turn(p.slice(9, 12)), tall)], middle:plus(on, up, .016*tall), reach:archEnds.ends*longer+.05, spots };
  });
  const pieces = Math.min(piecesMost, Math.max(1, Math.round(by*.7))), girder = those.girder.flatMap(({ ends:[a, b] }) => {
    const p = seat(a).on, q = seat(b).on, along = plus(q, p, -1), f = unit(along), up = (v => unit(plus(v, f, -dot(v, f))))(plus(scaled(plus(p, q), .5), middle, -1)), side = cross(up, f);
    // A piece ends a little before its own ends, where a hub would be. Within the girder the pieces reach into each other instead.
    const over = .022;
    return Array.from({ length:pieces }, (_, k) => ({ k0:(k-(k ? over : 0))/pieces, k1:(k+1+(k < pieces-1 ? over : 0))/pieces, k })).map(({ k0, k1, k }) => ({ place:[...plus(p, along, k0), ...scaled(along, k1-k0), ...side, ...up], middle:plus(p, along, (k+.5)/pieces), reach:.5*Math.hypot(...along)/pieces+.03 }));
  });
  const layouts = [{ parts:{ arch, girder, rose:those.rose.filter(one => !noRose.has(one)).map(one => rigid(one, tall)), hub:those.hub.map(one => rigid(one)) }, ball:[...middle, large], bow:[longer/large, large-1, tall], hides:false }, { parts:stay, ball:[0, 0, 0, 1], bow:[1, 0, 1], hides:true }];

  const lamps = new Float32Array(lights);
  for (let i=0; i<lights.length/4; i++) {
    const p = Array.from(lights.subarray(4*i, 4*i+3)), high = Math.hypot(...p), k = Math.floor(i/archEnds.lamps);
    if (k < parts.arch.length) {
      const it = parts.arch[k].place, up = unit(it.slice(6, 9));
      if (!isNear(up)) continue;
      if (noArch.has(parts.arch[k])) { lamps[4*i+3] = 0; continue; }
      const [x, y, z] = [3, 6, 9].map(o => dot(p, it.slice(o, o+3))), { turn } = seat(up), t = Math.atan2(x, y)*longer/large, r = large+(Math.hypot(x, y)-1)*tall;
      lamps.set(plus(plus(plus(middle, turn(it.slice(3, 6)), r*Math.sin(t)), turn(up), r*Math.cos(t)), turn(it.slice(9, 12)), z*tall), 4*i);
    } else if (isNear(unit(p))) { const { up, on } = seat(unit(p)); lamps.set(plus(on, up, (high-1)*tall), 4*i); if (noRose.has(parts.rose[i-archEnds.lamps*parts.arch.length])) lamps[4*i+3] = 0; }
  }

  // The mirrors: in the frames around the plain as large as ever, only more of them. Farther out they are as many as before, and larger; there nobody can tell them apart.
  const its = frames[plain], touches = f => f.corners.some(c => its.corners.some(d => dot(c, d) > .99999)), fields = [], stays = frames.map(({ middle:m }) => !isNear(m));
  frames.forEach((f, number) => {
    if (stays[number]) return;
    let [A, B, C] = field(f), order = f.corners;
    if (dot(plus(C, B, -1), [0, 1, 0]) < 0) { [B, C] = [C, B]; order = [order[0], order[2], order[1]]; }
    const onGround = order.map(c => { const { up, on } = seat(c); return plus(on, up, level-1); }), own = number === plain, small = own || touches(f);
    const flatAxes = (a, b, c) => { const along = unit(plus(c, b, -1)); let out = unit(cross(along, plus(a, b, -1))); if (dot(out, f.middle) < 0) out = scaled(out, -1); return { along, out, side:cross(out, along) }; };
    const old = flatAxes(A, B, C), now = own ? old : flatAxes(...onGround), heart = scaled(plus(plus(...onGround.slice(0, 2)), onGround[2]), 1/3);
    const drop = p => own ? plus(p, now.out, -dot(plus(p, B, -1), now.out)) : p, corners = onGround.map(drop), inset = small ? .0065 : .0065*by, share = small ? 1/rows : by/rows;
    const step = v => plus(scaled(now.along, dot(v, old.along)*share), now.side, dot(v, old.side)*share), u = step(plus(C, B, -1)), v = step(plus(A, B, -1));
    const bounds = corners.map((p, k) => { const q = corners[(k+1)%3], r = corners[(k+2)%3], f_ = unit(plus(q, p, -1)); let n = cross(now.out, f_); if (dot(n, plus(r, p, -1)) < 0) n = scaled(n, -1); return [...n, -dot(n, p)-inset]; });
    const from = own ? B : plus(plus(corners[1], now.along, inset*1.75), now.side, inset);
    // Which numbers in the lattice the frame covers.
    const uu = dot(u, u), vv = dot(v, v), uv = dot(u, v), det = uu*vv-uv*uv, numbers = p => { const d = plus(p, from, -1), a = dot(d, v), b = dot(d, u); return [(a*uu-b*uv)/det, (b*vv-a*uv)/det]; }, all = corners.map(numbers);
    const [i0, i1, j0, j1] = [Math.floor(Math.min(...all.map(n => n[0]))), Math.ceil(Math.max(...all.map(n => n[0]))), Math.floor(Math.min(...all.map(n => n[1]))), Math.ceil(Math.max(...all.map(n => n[1])))];
    fields.push({ number, own, small, corners, heart, reach:Math.max(...corners.map(p => Math.hypot(...plus(p, heart, -1)))), out:now.out, along:now.along, side:now.side, from, u, v, bounds, numbers, i0, j0, ni:i1-i0, nj:j1-j0, inside:p => bounds.every(n => dot(n, p)+n[3] > -1e-7) });
  });
  return { layouts, lights:lamps, fields, stays, ball:layouts[0].ball };
}
