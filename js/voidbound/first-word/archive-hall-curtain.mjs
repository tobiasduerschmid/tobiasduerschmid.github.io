// The bronze that stands before the shelves of a curtain and of the clefts, laid with the kit of the hall: main stems at both ends of each bay, a ledge with a rail over every storey, arches from stem to stem, and over some of them the sign of the section. The cells behind it are those of
// archive-hall-order.mjs. As with the shelves no two bays beside each other are alike, because each has been built, changed and mended by others.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { chanceOf } from './archive-hall-order.mjs';
import { inThree } from './archive-hall-shapes.mjs';
import { nearby } from './archive-hall-walls.mjs';
import { herBay } from './glass-scenes.mjs';
import { around, bayAt, cleft, pier, plates, storeyAt, well } from './hall-measures.mjs';

const round = 2*Math.PI, up = new T.Vector3(0, 1, 0), three = place => new T.Vector3(...inThree(place)), steps = (many, of) => Array.from({ length:many+1 }, (_, i) => of(i/many, i));
/** The parts that only the curtain has, for the list of the hall. */
export const curtainParts = ['stem', 'ledge', 'sign'];

const column = plates.every*plates.toPost;
/** Along the wall from the middle of a bay: the mouth of the cleft, the thin posts in the wide bay, the stem between it and the narrow one, and the pier. */
const mouth = cleft.half+.10, middlePost = mouth+column, stemAt = mouth+2*column, end = Math.PI/well.bays*well.radius-pier.half;
/** How far before the plates the posts stand, and the arches between the main stems. */
const before = { post:.075, arch:.16, sign:.19 };
/** The main stems as shares of how the part has been modelled, across and out of the wall, and how far the ledge stands out. */
const stands = { wide:.66, deep:.56, ledge:.55 };
/** Before the plates that write with the light of the star nothing goes across: rows 18 to 36 on the curtain beside the mouth of her cleft. */
const writes = (bay, storey) => bay === herBay && storey > 0 && storey < 3;
/** What goes from stem to stem in a bay of the curtain, and how often: one wide arch, two pointed ones that share the thin post, or nothing. */
const spans = [{ often:.42, kind:'wide' }, { often:.40, kind:'two' }, { often:.18, kind:'none' }];
function spanOf(chance) { let left = chance; return (spans.find(({ often }) => (left -= often) < 0) ?? spans[0]).kind; }

/** Lays all of it, STOREYS deep, into SET, see archive-hall-set.mjs. */
export function curtainOf(set, storeys) {
  const { frameAt } = set;
  for (let bay = 0; bay < well.bays; bay++) for (const side of [-1, 1]) {
    const middle = bayAt(bay), angleAt = along => middle+side*along/well.radius, out = along => three(around(-1, angleAt(along), 0)), on = (along, height, far) => three(around(well.radius-far, angleAt(along), height));
    for (let n = 0; n < storeys; n++) {
      const high = storeyAt(n), low = high-well.storey, chance = k => chanceOf(bay, side+1, n, k);
      for (const along of [mouth, stemAt]) set.along('stem', steps(6, share => ({ ...frameAt(on(along, low+share*well.storey, 0), up, out(along)), wide:stands.wide, deep:stands.deep })), { inOne:6, whole:true, until:[4, 16] });
      set.along('post', steps(plates.rows, share => ({ ...frameAt(on(middlePost, low+share*well.storey, before.post), up, out(middlePost)), wide:1, deep:1 })), { inOne:plates.rows, whole:true, until:[4, 12] });
      // Its upper side looks up, whichever way one goes round.
      const from = side > 0 ? end : mouth, to = side > 0 ? mouth : end;
      set.along('ledge', steps(8, share => { const along = from+(to-from)*share; return { ...frameAt(on(along, high, 0), on(along+(to-from)*.01, high, 0).sub(on(along, high, 0)), out(along)), wide:1, deep:stands.ledge }; }), { inOne:4, whole:true, until:[4, 16] });
      if (!writes(bay, n)) archesOf(chance);
      function arch(line, wide) {
        const places = steps(line.length-1, (_, i) => on(line[i][0], high+line[i][1], before.arch));
        set.along('moulding', places.map((place, i) => ({ ...frameAt(place, places[Math.min(places.length-1, i+1)].clone().sub(places[Math.max(0, i-1)]), out(line[i][0])), wide, deep:wide })), { inOne:line.length-1, until:[4, 14] });
      }
      function sign(along, height, size) { set.piece('sign', frameAt(on(along, high+height-size/2, before.sign), up, out(along)), size, { until:[4, 13] }); }
      function archesOf(chance) {
        const kind = spanOf(chance(5)), wide = stemAt-mouth, half = wide/2, centre = mouth+half;
        // A flat arch: a piece of a circle that stands on the two stems, thicker than the pointed ones, with a finer one under it.
        const flat = (from, wide_, rises, foot) => { const radius = (wide_*wide_/4+rises*rises)/2/rises, opens = Math.asin(wide_/2/radius); return steps(8, share => { const a = (share*2-1)*opens; return [from+wide_/2+radius*Math.sin(a), foot+rises-radius*(1-Math.cos(a))]; }); };
        const pointed = (from, wide_, foot) => [false, true].map(turned => steps(5, share => { const a = share*Math.PI/3, x = wide_*(1-Math.cos(a)); return [from+(turned ? wide_-x : x), foot+wide_*Math.sin(a)]; }));
        if (kind === 'wide') { arch(flat(mouth, wide, .78, -1.24), .38); arch(flat(mouth+.09, wide-.18, .72, -1.30), .17); if (chance(6) < .75) sign(centre, -.50, .62); }
        if (kind === 'two') { for (const from of [mouth, middlePost]) for (const line of pointed(from, column, -1.42)) arch(line, .27); if (chance(6) < .6) sign(centre, -.62, .42); }
        arch(flat(stemAt, end-stemAt, .34, kind === 'none' ? -.72 : -1.02), .22);
      }
      // Here and there a lamp hangs at a stem. All of them have been out for ages.
      if (chance(7) < .09) set.piece('lamp', frameAt(on(stemAt, low+1.55, .22), up, out(stemAt)), .55, { until:[4, 14] });
    }
    // Both walls of a cleft: the posts with a hand for each shelf.
    const aisle = three(around(-side, middle+round/4, 0)), inCleft = (deep, height) => three(around(well.radius+deep, middle, height)).addScaledVector(aisle, -(cleft.half-before.post));
    for (let i = 0; i <= 10; i++) for (let n = 0; n < storeys; n++) {
      if (bay === herBay && i > 0 && i <= nearby.sections && nearby.storeys.includes(n)) continue;
      const low = storeyAt(n)-well.storey, wide = i ? 1 : 1.7;
      set.along('post', steps(plates.rows, share => ({ ...frameAt(inCleft(.20+i*column, low+share*well.storey), up, aisle), wide, deep:i ? 1 : 1.25 })), { inOne:plates.rows, whole:true, until:[4, 13], hides:40 });
    }
  }
}
