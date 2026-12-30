// Where each part of the kit stands in the hall: hall-measures.mjs says how large the hall is, and this which girder, rib or hoop runs along which line. Places are those of hall-measures.mjs until `three` mirrors them for three.js.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { inThree } from './archive-hall-shapes.mjs';
import { herBay } from './glass-scenes.mjs';
import { chanceOf } from './archive-hall-order.mjs';
import { archAt, around, bayAt, cleft, eye, fanAt, hoop, meets, mouthAt, opened, pierAt, plates, storeyAt, well, window_ } from './hall-measures.mjs';

const round = 2*Math.PI, up = new T.Vector3(0, 1, 0), three = place => new T.Vector3(...inThree(place)), mix = (a, b, share) => a+(b-a)*share, smooth = (x, from, to) => { const t = Math.min(1, Math.max(0, (x-from)/(to-from))); return t*t*(3-2*t); };
const steps = (many, of) => Array.from({ length:many+1 }, (_, i) => of(i/many, i)), bays = Array.from({ length:well.bays }, (_, bay) => bay);
/** The way from the wall to the middle of the hall, for whoever stands at an ANGLE. */
const inwards = angle => three(around(-1, angle, 0));
/** All around the axis: what holds for bay 0, `at`, turned by a share of the whole round. The way on is that along the ring. */
function onRing(at, share) {
  const turn = new T.Quaternion().setFromAxisAngle(up, share*round), [place, out] = [at.place, at.out].map(v => v.clone().applyQuaternion(turn));
  return { place, out, ahead:new T.Vector3(place.z, 0, -place.x) };
}

// --- The vault -------------------------------------------------------------------------------------------------------------------
/**
 * A place on the fan of a BAY: at a SHARE of the way up from the pier to the ring, and OPENS from -1 to 1 aside, as far as the middle of the next bay. BEFORE is how far it stands out of the fan into the room.
 * With it come the way up ALONG the fan, OUT of it into the room, and how far it is from the AXIS of the hall.
 */
export function onFan(bay, share, opens, before = 0) {
  const at = one => { const [far, height] = fanAt(one); return around(far, pierAt(bay)+opens*opened(share), height); }, e = .002, low = Math.max(0, share-e), high = Math.min(1, share+e), place = three(at(share)), along = three(at(high)).sub(three(at(low))).normalize();
  const out = new T.Vector3().crossVectors(along, three(around(1, pierAt(bay)+opens*opened(share)+round/4, 0))).normalize();
  if (out.dot(new T.Vector3(0, -14, 0).sub(place)) < 0) out.negate();
  return { place:place.addScaledVector(out, before), along, out, axis:fanAt(share)[0] };
}
/**
 * The ribs of a fan, from the strongest to the weakest: where they OPEN, which PART they are, and how wide and deep they are at the foot and at the ring. They are as different as the branches of a tree, because each carries something else: the middle one the
 * weight of the vault, the next ones the hoops, and the thin ones only the fields between them.
 */
const ribs = [
  { opens:0, part:'girder', wide:[1.45, .72], deep:[1.30, .66], before:[.44, .26] },
  ...[-.5, .5].map(opens => ({ opens, part:'rib', wide:[1.30, .72], deep:[1.25, .75], before:[.13, .08] })),
  ...[-1, 1].map(opens => ({ opens, part:'rib', wide:[1.05, .62], deep:[1.05, .70], before:[.10, .07] })),
  ...[-.75, -.25, .25, .75].map(opens => ({ opens, part:'sash', wide:[1.70, 1.05], deep:[1.70, 1.25], before:[.030, .025] })),
];
/** Where two fans have met, they share their outermost rib. All of them end in the ring of the eye, and the fields between them a little before it. */
const together = .73, top = .994, topOfFields = .984;
/** Near the pier there is no room for all of them, so there they are slender and stand close together. */
const wideAt = (rib, share) => mix(...rib.wide, share)*mix(.42, 1, smooth(share, .02, .24));
/** The hoops that go round over the ribs, by the share of the way up: two of them are girders like the middle ribs, two are strong, and the others slender. */
const hoops = [[.12, .75], [.26, 1.5], [.40, .75], [.53, 'girder'], [.65, .75], [.75, 1.4], [.83, .70], [.90, 'girder'], [.96, .70]];
const hoopBefore = share => mix(.10, .06, share), hoopDeep = share => mix(1, .75, share);

/** So many shares between FROM and TO that a bay of a part, which is LONG and as much smaller as it is WIDE, always fits between two of them. */
function cuts(at, long, wide, from, to) {
  const many = 400, run = [0], places = steps(many, share => at(mix(from, to, share)).place);
  for (let i = 1; i <= many; i++) run.push(run[i-1]+places[i].distanceTo(places[i-1])/long/wide(mix(from, to, (i-.5)/many)));
  const parts = Math.max(1, Math.round(run[many]));
  return steps(parts, share => { const want = run[many]*share, i = Math.min(many, Math.max(1, run.findIndex(v => v >= want-1e-9))); return mix(from, to, (i-1+(want-run[i-1])/Math.max(run[i]-run[i-1], 1e-9))/many); });
}

/** The vault: twelve fans of ribs, the hoops that go round over them, a clamp or a hub wherever a hoop crosses a rib, and the fields of enamel between them. */
export function vaultOf(set, kit) {
  const { frameAt } = set, longOf = part => kit.parts[part].long;
  for (const bay of bays) {
    for (const rib of ribs) {
      if (rib.opens === -1) continue;
      for (const [opens, to] of rib.opens === 1 ? [[1, top], [-1, together]] : [[rib.opens, top]]) {
        // Of the finest bars some have broken off, each at another height.
        const at = share => onFan(bay, share, opens, mix(...rib.before, share)), wide = share => wideAt(rib, share), own = chanceOf(bay, rib.opens*4, 1), ends = rib.part === 'sash' && own < .30 ? mix(.45, .93, own/.30) : to;
        set.along(rib.part, cuts(at, longOf(rib.part), wide, .004, ends).map(share => { const { place, along, out } = at(share); return { ...frameAt(place, along, out), wide:wide(share), deep:mix(...rib.deep, share) }; }), { until:rib.part === 'girder' ? [8, 30] : rib.wide[0] > 1 ? [7, 20] : [6, 14] });
      }
    }
    for (const [share, size] of hoops) {
      // The strong middle rib carries the hoops inside of its lattice. Where a girder or a strong hoop crosses it, there is a hub.
      if (size === 'girder' || size > 1) { const { place, along, out } = onFan(bay, share, 0, size === 'girder' ? .47-.12*share : mix(...ribs[0].before, share)+.015); set.piece('hub', frameAt(place, along, out), size === 'girder' ? .34 : .19, { until:[6, 26] }); }
      if (size !== 'girder') for (const rib of ribs) if (rib.part !== 'girder' && !(rib.opens === -1 && share > together)) {
        const large = wideAt(rib, share)*(size > 1 ? 1.2 : 1)*(rib.part === 'sash' ? .42 : 1), { place, along, out } = onFan(bay, share, rib.opens, mix(...rib.before, share));
        if (large > .34) set.piece('sleeve', frameAt(place.addScaledVector(along, -longOf('sleeve')*large/2), along, out), [large, large, large*hoopDeep(share)], { until:[6, 16], hides:50 });
      }
    }
  }
  for (const [share, size] of hoops) {
    const part = size === 'girder' ? 'girder' : 'purlin', wide = size === 'girder' ? mix(1.15, .75, share) : size, deep = size === 'girder' ? .80 : size*hoopDeep(share), { axis } = onFan(0, share, 0), many = 12*Math.round(round*axis/longOf(part)/wide/12);
    const at = onFan(0, share, 0, hoopBefore(share)+(size === 'girder' ? .40*deep : 0));
    set.along(part, steps(many, turned => { const { place, out, ahead } = onRing(at, turned); return { ...frameAt(place, ahead, out), wide, deep }; }), { inOne:6, until:size === 'girder' ? [8, 30] : [6, size > 1 ? 20 : 15] });
  }
  for (let bay = 0; bay < well.bays; bay++) for (let i = 1; i < lines.length; i++) for (let k = 1; k < rows.length; k++) {
    const { gone, long, chance } = historyOf(bay, i, k);
    if (gone) continue;
    const ends = [rows[k-1], rows[k-1+long]].map(share => { const { place, along, out } = onFan(bay, share, (lines[i-1]+lines[i])/2, fields.back); return { ...frameAt(place, along, out), wide:gapAt(i, share), deep:1 }; });
    if (ends[0].wide > fields.least) set.field('coffer', ...ends, { chance, until:[0, 26] });
  }
  cablesOf(set, kit);
  spandrelsOf(set, kit);
}
/** Where the great word will stand on the vault, see archive-word-patches.mjs: nothing has fallen out there, and nothing hangs before it. */
export const wordStands = new T.Sphere(new T.Vector3(-9.25, -2.9, -7.45), 7.2);
/**
 * What has happened to a field of the vault in all that time. Neighbours have mostly the same history: here a group has gone dull, there one was mended with bronze, another lies in soot, and one was cleaned last. Some have fallen out, a few together, and some were closed with one sheet as LONG as
 * two. CHANCE says it to the material, see archive-hall-bronze.mjs: dull below .10, bronze above .93, and between them from dark to bright.
 */
function historyOf(bay, i, k) {
  const group = chanceOf(bay, i >> 1, k >> 2, 3), own = chanceOf(bay, i, k, 5), age = group < .15 ? .05 : group < .24 ? .965 : group < .56 ? .16 : group < .84 ? .50 : .88, pair = n => k < rows.length-1 && n%2 === 1 && chanceOf(bay, i, n, 7) < .13;
  const whole = wordStands.containsPoint(onFan(bay, rows[k], (lines[i-1]+lines[i])/2).place);
  return { gone:!whole && (fallen.some(([b, at, row, wide]) => b === bay && Math.abs(i-at)+.6*Math.abs(k-row) < wide) || own > .975) || pair(k-1), long:pair(k) ? 2 : 1, chance:own < .22 ? Math.min(.92, .12+3.6*own) : Math.min(1, Math.max(0, age+(own-.6)*.05)) };
}
/** Where several fields together have fallen out: in which bay, around which line and row, and how far. */
const fallen = [[1, 3, 9, 1.7], [3, 6, 12, 1.3], [5, 2, 7, 1.5], [6, 5, 13, 2.1], [8, 4, 10, 1.4], [9, 7, 6, 1.6], [11, 3, 14, 1.8]];
/** Cables that somebody has strung from rib to rib and never taken down again: from where on a fan to where on another, and how far they hang through. */
function cablesOf(set, kit) {
  const { frameAt } = set, { long } = kit.parts.cable, down = new T.Vector3(0, -1, 0);
  for (const [from, to, hangs] of [[[0, .86, .5], [2, .70, -.5], 1.3], [[2, .92, 0], [3, .55, .5], .9], [[7, .90, -.5], [9, .80, .5], 1.6], [[10, .60, .5], [11, .91, 0], .7]]) {
    const [a, b] = [from, to].map(at => onFan(...at, .34).place), at = share => a.clone().lerp(b, share).addScaledVector(down, hangs*4*share*(1-share));
    set.along('cable', steps(Math.round(a.distanceTo(b)/long/2), share => ({ ...frameAt(at(share), at(share+.01).sub(at(share-.01)), down), wide:1.7, deep:1.7 })), { inOne:12, until:[2, 5], hides:34 });
  }
}
/**
 * Between two fans the vault goes on level to the wall, over the pointed arch of the curtain: at each SHARE of the way up a straight line, from the outermost rib of the fan of a BAY on one SIDE of it to the wall, so far from the AXIS of the hall. Its ribs are finer than those of the fans,
 * and they stand square to each other.
 */
function onSpandrel(bay, side, share, axisAt, before = 0) {
  const at = one => three(around(axisAt(one), pierAt(bay)+side*opened(one), fanAt(one)[1])), e = .003, place = at(share), along = at(share+e).sub(at(share-e)).normalize(), out = new T.Vector3().crossVectors(along, three(around(1, pierAt(bay)+side*opened(share), 0))).normalize();
  if (out.dot(new T.Vector3(0, -14, 0).sub(place)) < 0) out.negate();
  return { place:place.addScaledVector(out, before), along, out };
}
const spandrel = { rows:[.012, .05, .09, .13, .20, .27, .335, .40, .465, .53, .59, .65, .712], lines:[20.94, 19.55, 18.15, 16.75, 15.35, 13.95], fields:.32 };
function spandrelsOf(set, kit) {
  const { frameAt } = set, { rib } = kit.parts, laid = (frames, wide, deep) => set.along('rib', frames.map(({ place, along, out }) => ({ ...frameAt(place, along, out), wide, deep })), { until:[5, 12] });
  for (const bay of bays) for (const side of [-1, 1]) {
    const inner = share => fanAt(share)[0]+.04;
    // Across, from the fan to the wall.
    for (const share of spandrel.rows.slice(1)) {
      const [from, to] = [inner(share), spandrel.lines[0]], ways = Math.max(1, Math.round((to-from)/rib.long/.8));
      laid(steps(ways, s => { const one = onSpandrel(bay, side, share, () => mix(from, to, s), .04), across = three(around(1, pierAt(bay)+side*opened(share), 0)); return { ...one, along:across }; }), .40, .45);
    }
    for (const [i, axis] of spandrel.lines.entries()) {
      if (i) { const first = steps(60, s => mix(.05, meets, s)).find(share => inner(share) < axis); laid(steps(Math.round((meets-first)*34), s => onSpandrel(bay, side, mix(first, meets-.004, s), () => axis, .03)), .34, .40); }
      for (let k = 1; k < spandrel.rows.length; k++) {
        const innermost = share => Math.max(spandrel.lines[i+1] ?? 0, inner(share)), wide = share => axis-innermost(share), ends = [spandrel.rows[k-1], spandrel.rows[k]].map(share => ({ ...onSpandrel(bay, side, share, one => (axis+innermost(one))/2, fields.back), wide:wide(share)-.012 }));
        if (Math.min(...ends.map(end => end.wide)) > spandrel.fields) set.field('coffer', ...ends.map(({ place, along, out, wide }) => ({ ...frameAt(place, along, out), wide, deep:1 })), { until:[0, 24] });
      }
    }
  }
  // Where the vaults of two neighbours meet, over the middle of a bay, a stronger rib goes from the point of the fans to the wall.
  for (const bay of bays) { const [far, height] = fanAt(meets), [a, b] = [far-.15, well.radius-.05].map(axis => three(around(axis, bayAt(bay), height))), along = b.clone().sub(a), out = new T.Vector3(0, -1, 0); laid(steps(Math.round(along.length()/rib.long/.9), s => ({ place:a.clone().lerp(b, s).addScaledVector(out, .10), along, out })), .95, .95); }
}
/** The fields between the ribs: how far behind the ribs they begin, how deep their panel lies, how wide its frame is, and how wide a field is at LEAST. Between two hoops there are two rows of them. */
const fields = { back:-.040, panel:-.224, frame:.165, least:.20 }, lines = ribs.map(({ opens }) => opens).sort((a, b) => a-b);
const rows = [.19, ...hoops.slice(1).flatMap(([share], i, all) => [share, mix(share, all[i+1]?.[0] ?? topOfFields, .5)]), topOfFields];
const gapAt = (i, share) => (lines[i]-lines[i-1])*opened(share)*fanAt(share)[0]-.012;

/** Where a star of the vault sits that stands over the place [x, z] of the plan: on the panel of a field, as { place, look }, or nowhere, if a rib or a frame is there. */
export function onField([x, z]) {
  const far = Math.hypot(x, z), every = round/well.bays, turned = Math.atan2(z, x)/every+well.bays, bay = Math.floor(turned)%well.bays;
  let [low, high] = [0, 1];
  for (let i = 0; i < 24; i++) { const share = (low+high)/2; if (fanAt(share)[0] > far) low = share; else high = share; }
  const share = (low+high)/2, opens = (turned%1-.5)*every/opened(share), i = lines.findIndex(line => line > opens), k = rows.findIndex(row => row > share);
  if (i < 1 || k < 1 || Math.abs(opens) > 1) return;
  const wide = gapAt(i, share), long = onFan(bay, rows[k], opens).place.distanceTo(onFan(bay, rows[k-1], opens).place), aside = Math.abs(opens-(lines[i-1]+lines[i])/2)/(lines[i]-lines[i-1])*wide, on = (share-rows[k-1])/(rows[k]-rows[k-1])*long;
  if (historyOf(bay, i, k).gone || wide < fields.least || aside > wide/2-fields.frame || Math.min(on, long-on) < fields.frame) return;
  const { place, out } = onFan(bay, share, opens, fields.back+fields.panel);
  return { place, look:out };
}

// --- The eye -------------------------------------------------------------------------------------------------------------------
/** The ring that carries the clear floor stands so high, its bays go round it, and so far from the axis its collar begins, in which the floor lies. */
const ring = { height:-1.2, bays:36, collar:4.215 }, floor = -.105;
/** The four round pieces between the square of the clear floor and the ring: at which angles from their middle a bar goes from the one to the other, and how far out the bar across them lies, between 0 and 1. */
const lunette = { bars:[-39, -28, -17, -5.7, 5.7, 17, 28, 39].map(a => a*Math.PI/180), across:.52 };
const onLunette = (side, angle, share, height = floor) => { const r = mix(window_.half/Math.cos(angle), ring.collar, share), a = side*round/4+angle; return new T.Vector3(r*Math.cos(a), height, r*Math.sin(a)); };
/** The panes of these four pieces, as corners of triangles, and for each corner which PANE it belongs to: the angle of its middle, half its width as an angle, and from where to where it reaches from the clear floor, 0, to the ring, 1. They lie in the feet of their bars, a little lower than the rock around the window. */
export function lunettePanes() {
  const places = [], panes = [], borders = [-Math.PI/4*.999, ...lunette.bars, Math.PI/4*.999];
  for (let side = 0; side < 4; side++) for (let i = 1; i < borders.length; i++) for (const [from, to] of [[0, lunette.across], [lunette.across, 1]]) {
    const middle = mix(borders[i-1], borders[i], .5);
    // Two pieces for each, because the ring is round.
    for (const [a, b] of [[borders[i-1], middle], [middle, borders[i]]]) for (const [angle, share] of [[a, from], [b, from], [b, to], [a, from], [b, to], [a, to]]) {
      places.push(...onLunette(side, angle, share));
      panes.push(side*round/4+middle, (borders[i]-borders[i-1])/2, from, to);
    }
  }
  return { places, panes };
}
/** What else the shader of these panes wants to know: how far the clear floor and the collar of the ring are from the axis. */
export const aroundPanes = { square:window_.half, collar:ring.collar };
/** The ring around the clear floor, the bars that carry it, and four round pieces of small panes that fill what is left between the square and the ring. */
export function eyeOf(set, kit) {
  const { frameAt } = set, down = new T.Vector3(0, -1, 0), { half, pane } = window_, at = { place:new T.Vector3(eye.ring, ring.height, 0), out:down }, plain = { wide:1, deep:1 };
  set.along('eye', steps(ring.bays, share => { const { place, out, ahead } = onRing(at, share); return { ...frameAt(place, ahead, out), ...plain }; }), { inOne:3, until:[7, 41] });
  const straight = (part, a, b, wide, deep, before = 0, until = [6, 20]) => { const ahead = b.clone().sub(a), many = Math.max(1, Math.round(ahead.length()/kit.parts[part].long/Math.max(wide, .8))); set.along(part, steps(many, share => ({ ...frameAt(a.clone().lerp(b, share).addScaledVector(down, before), ahead, down), wide, deep })), { until }); };
  const on = (x, z) => new T.Vector3(x, floor, z);
  // The frame of the square, the bars that carry the nine panes, and finer ones that cut each of them in four.
  for (const [offs, part, wide, deep, before] of [[[-half, half], 'rib', 1.25, 1.0, .20], [[-pane, pane], 'rib', .95, .9, .165], [[-2*pane, 0, 2*pane], 'sash', .9, .9, .055]]) for (const off of offs) { straight(part, on(off, -half), on(off, half), wide, deep, before); straight(part, on(-half, off), on(half, off), wide, deep, before-.004); }
  for (const x of [-pane, pane]) for (const z of [-pane, pane]) set.piece('hub', frameAt(on(x, z).addScaledVector(down, .172), new T.Vector3(1, 0, 0), down), .125, { until:[5, 18] });
  for (let side = 0; side < 4; side++) {
    for (const [n, angle] of lunette.bars.entries()) straight(n%2 ? 'sash' : 'rib', onLunette(side, angle, 0), onLunette(side, angle, 1), n%2 ? 1 : .62, n%2 ? 1 : .62, n%2 ? .06 : .10);
    const across = [-Math.PI/4, ...lunette.bars, Math.PI/4].map(angle => onLunette(side, angle, lunette.across));
    for (let i = 1; i < across.length; i++) straight('sash', across[i-1], across[i], .85, .85, .055);
  }
}

// --- The walls -------------------------------------------------------------------------------------------------------------------
/** Twelve piers, STOREYS deep: six bays of a pier in each, a collar where two storeys meet, and two grips between them. Where a hoop crosses a pier there is a hub, and under every second fan a lamp. */
export function piersOf(set, storeys) {
  const { frameAt } = set, front = well.radius-.57, bayOf = well.storey/6;
  for (const bay of bays) {
    const angle = pierAt(bay), out = inwards(angle), at = (far, height) => three(around(far, angle, height)), plain = { wide:1, deep:1 };
    for (let n = 0; n < storeys; n++) {
      const high = storeyAt(n);
      set.along('pier', steps(6, (_, i) => ({ ...frameAt(at(front, high-i*bayOf), new T.Vector3(0, -1, 0), out), ...plain })), { inOne:3, until:[5, 24] });
      if (n) set.piece('collar', frameAt(at(front, high-.10), up, out), 1, { until:[6, 24], hides:70 });
      for (const share of [1/3, 2/3]) set.piece('grip', frameAt(at(front, high-share*well.storey-.05), up, out), 1, { until:[6, 14], hides:34 });
      if (n%2) set.piece('hub', frameAt(at(well.radius-.80, high-.06), up, out), .44, { until:[6, 26] });
      if (n%2 && bay%2 === 0) set.piece('lamp', frameAt(at(well.radius-.80+.10, high+.16), up, out), .82, { until:[5, 16], hides:45 });
    }
    set.piece('hub', frameAt(at(well.radius-1.02, well.top-.35), up, inwards(angle).add(new T.Vector3(0, -.25, 0))), 1.05, { until:[9, 34] });
  }
}
/** The hoops that go round the well at every second storey. */
export function hoopsOf(set, storeys) {
  const at = { place:new T.Vector3(well.radius-hoop.before, 0, 0), out:new T.Vector3(-1, 0, 0) };
  for (let n = hoop.first; n < storeys; n += hoop.storeys) set.along('hoop', steps(288, share => { const { place, out, ahead } = onRing(at, share); return { ...set.frameAt(place.setY(storeyAt(n)), ahead, out), wide:1, deep:1 }; }), { inOne:8, until:[6, 20] });
}
/** What closes each curtain at the top: a moulding along its pointed arch and one along that of its cleft, each with a hub on its point. */
export function archesOf(set, kit) {
  for (const bay of bays) for (const [arch, wide, before] of [[archAt, 1.05, .045], [mouthAt, .58, .040]]) {
    const at = (side, share) => { const [aside, high] = arch(share*meets); return three(around(well.radius-before, bayAt(bay)+side*aside, high)); }, middle = three(around(well.radius, bayAt(bay), arch(0)[1]));
    for (const side of [-1, 1]) {
      const long = kit.parts.moulding.long*wide*1.1, line = share => ({ place:at(side, share) }), shares = cuts(line, long, () => 1, 0, 1), way = share => at(side, Math.min(1, share+.004)).sub(at(side, Math.max(0, share-.004)));
      const frames = shares.map(share => ({ place:at(side, share), ahead:way(share), out:inwards(bayAt(bay)+side*arch(share*meets)[0]) }));
      // The opening lies on the side to which x goes.
      const half = frames[frames.length >> 1], turned = new T.Vector3().crossVectors(half.ahead, half.out).dot(middle.clone().sub(half.place)) < 0;
      if (turned) { frames.reverse(); for (const { ahead } of frames) ahead.negate(); }
      set.along('moulding', frames.map(({ place, ahead, out }) => ({ ...set.frameAt(place, ahead, out), wide, deep:wide })), { until:[6, 24] });
    }
    const [, high] = arch(meets), size = arch === archAt ? .36 : .21;
    set.piece('hub', set.frameAt(three(around(well.radius-.10, bayAt(bay), high-(arch === archAt ? .16 : -.02))), up, inwards(bayAt(bay))), size, { until:[7, 26] });
  }
}
/** What one sees behind the arches: in each cleft, one behind the other, galleries like the hoops go across it at every second storey. */
export function galleriesOf(set, storeys) {
  for (const bay of bays) for (let n = hoop.first; n < storeys; n += hoop.storeys) for (const deep of [.62, 4.9, 9.3]) {
    const middle = three(around(well.radius+deep, bayAt(bay), storeyAt(n))), across = three(around(1, bayAt(bay)+round/4, 0));
    set.along('hoop', steps(7, share => ({ ...set.frameAt(middle.clone().addScaledVector(across, (share-.5)*2*(cleft.half-.09)), across, inwards(bayAt(bay))), wide:1, deep:1 })), { inOne:7, until:[5, 17], hides:52 });
  }
}
/** Over each cleft lies a pointed vault, the arch of its mouth again and again into the depth, with fields between, and in it hangs a lamp that has long been out. */
export function cleftVaultsOf(set, kit) {
  const { frameAt } = set, span = plates.every*plates.toPost, sides = 3, chainLong = kit.parts.chain.long;
  for (const bay of bays) {
    const angle = bayAt(bay), into = three(around(1, angle, 0)), aside = three(around(1, angle+round/4, 0)), inner = steps(8, share => { const [x, y] = mouthAt(share*meets); return [x*well.radius, y]; });
    // A place on the arch, on one side of its middle, so deep in the rock, and the way that the arch goes there.
    const onArch = (side, share, deep, before = 0) => {
      const at = s => { const k = Math.min(7.999, Math.max(0, s*8)), i = Math.floor(k), [a, b] = [inner[i], inner[i+1]]; return [mix(a[0], b[0], k-i), mix(a[1], b[1], k-i)]; }, [x, y] = at(share), [x0, y0] = at(share-.03), [x1, y1] = at(share+.03), long = Math.hypot(x1-x0, y1-y0), way = [(x1-x0)/long, (y1-y0)/long];
      const out = aside.clone().multiplyScalar(-side*way[1]).addScaledVector(up, way[0]);
      if (out.y > 0) out.negate();
      return { place:into.clone().multiplyScalar(well.radius+deep).addScaledVector(aside, side*x).setY(y).addScaledVector(out, before), way:aside.clone().multiplyScalar(side*way[0]).addScaledVector(up, way[1]), out };
    };
    for (const side of [-1, 1]) {
      for (let k = 1; k <= 11; k++) set.along('moulding', steps(8, share => { const { place, way, out } = onArch(side, share, k*span-.62, .06); return { ...frameAt(place, way, out), wide:.46, deep:.70 }; }), { inOne:8, until:[4, 14], hides:60 });
      for (let k = 0; k < 11; k++) for (let i = 0; i < sides; i++) { const share = (i+.5)/sides, wide = onArch(side, i/sides, 0).place.distanceTo(onArch(side, (i+1)/sides, 0).place)-.02; set.field('coffer', ...[k, k+1].map(n => { const { place, out } = onArch(side, share, n*span-.62, .01); return { ...frameAt(place, into, out), wide, deep:.8 }; }), { until:[0, 18], hides:60 }); }
    }
    if (bay === herBay) continue;
    const [, high] = inner[8], deep = [3.15, 8.2, 5.7][bay%3], hangs = 1.3+.7*((bay*.618)%1), at = into.clone().multiplyScalar(well.radius+deep).setY(high-.05), down = new T.Vector3(0, -1, 0);
    set.along('chain', steps(Math.round(hangs/chainLong), share => ({ ...frameAt(at.clone().addScaledVector(down, share*hangs), down, into), wide:1, deep:1 })), { inOne:30, until:[5, 12], hides:40 });
    set.piece('lantern', frameAt(at.clone().addScaledVector(down, hangs), down, into), 1, { until:[6, 18], hides:60 });
  }
}
/** What was left behind by those who worked here. Never more than one such thing is in a picture. */
export function tracesOf(set, kit) {
  const { frameAt } = set, down = new T.Vector3(0, -1, 0), hanging = (part, at, long, out, more) => set.along(part, steps(Math.round(long/kit.parts[part].long), share => ({ ...frameAt(at.clone().addScaledVector(down, share*long), down, out), wide:1, deep:1 })), { inOne:40, ...more });
  // A crate for plates that hangs from a gallery in her cleft, before the window at its end.
  const cleftOut = inwards(bayAt(herBay)), hook = three(around(well.radius+9.3, bayAt(herBay), storeyAt(1)-.10)).addScaledVector(three(around(1, bayAt(herBay)+round/4, 0)), -.42);
  hanging('chain', hook, 2.4, cleftOut, { until:[6, 14] });
  set.piece('basket', frameAt(hook.clone().addScaledVector(down, 2.4), down, cleftOut.clone().applyAxisAngle(up, .5)), 1, { until:[8, 24] });
  // A plumb line from the vault, with which somebody has measured whether the well is upright.
  const { place } = onFan(2, .53, 0, .30);
  hanging('cable', place, 5.76, new T.Vector3(1, 0, 0), { until:[6, 14], hides:26 });
  set.piece('weight', frameAt(place.clone().addScaledVector(down, 5.76), down, new T.Vector3(1, 0, 0)), 1.5, { until:[6, 16], hides:26 });
  // Marks that somebody has scratched into the ring under the clear floor.
  const a = ringMarks, at = three(around(eye.ring+.13, a, ring.height-.5835)), along = three(around(1, a+round/4, 0));
  set.piece('tally', frameAt(at, three(around(1, a, 0)), down), 1.35, { until:[9, 16], hides:12 });
}
const ringMarks = 3.40;
