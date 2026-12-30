import { archAt, around, bayAt, cleft, eye, fanAt, hoop, meets, mouthAt, opened, pierAt, well } from './hall-measures.mjs';

// What is made of bronze in the hall: the fans that carry the vault, the ring around the clear floor, the hoops with their scale and their teeth, and the piers. It is the style of the builders: rings in rings, twenty-four
// spokes, a pearl in the middle, fine teeth, as on the hubs of their shell around the star. What repeats is described once and placed many times. There are three kinds of pieces:
//   tubes { path, thick, closed, open, engraved }: the places of the axis, the radius, one number or one for each place, how much one sees of what is around it, and whether marks are cut into it
//   balls { at, size, pearl }: of bronze, or a pearl
//   bands { rows:[[place, ...], ...], looks, along, across, sort }: flat strips between two lines of places, which way they look, how far along and across each place is, and what is engraved: a SCALE or a NUMBER
// They are drawn in this order: the strips, the tubes and the balls, each in the order of its list, and what stands before another comes after it.

const round = 2*Math.PI, spread = (many, of) => Array.from({ length:many }, (_, i) => of(i, i/many)), steps = (many, of) => spread(many+1, i => of(i/many));
const plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], unit = v => v.map(x => x/Math.hypot(...v)), mixed = (a, b, share) => a.map((v, i) => v+(b[i]-v)*share);

const together = (...parts) => ({ tubes:parts.flatMap(({ tubes = [] }) => tubes), balls:parts.flatMap(({ balls = [] }) => balls), bands:parts.flatMap(({ bands = [] }) => bands) });
const ring = (far, height, thick, many, more) => ({ path:spread(many, (_, share) => around(far, share*round, height)), thick, closed:true, ...more });

/** A round hub: rings in rings, spokes between them, beads on its rim, and a pearl in the middle. It looks OUT and is SIZE metres from its middle to its rim. */
function hub(middle, out_, size, fine = 48) {
  const out = unit(out_), side = unit(cross([0, 1, 0], out)), up = cross(out, side);
  const on = (far, angle, before) => plus(plus(plus(middle, side, size*far*Math.cos(angle)), up, size*far*Math.sin(angle)), out, size*before);
  const rings = [[1, .075, 0], [.84, .026, .05], [.72, .026, .08], [.60, .060, .10], [.42, .022, .13], [.30, .050, .16]].map(([far, thick, before]) => ({ path:spread(fine, (_, share) => on(far, share*round, before)), thick:thick*size, closed:true }));
  const spokes = spread(24, (_, share) => ({ path:[on(.60, share*round, .10), on(.79, share*round, .055), on(.98, share*round, .01)], thick:[.026*size, .013*size, .022*size] }));
  const beads = fine > 24 ? spread(24, (_, share) => ({ at:on(.92, (share+1/48)*round, .035), size:.028*size })) : [];
  return { tubes:[...rings, ...spokes], balls:[{ at:plus(middle, out, .20*size), size:.22*size, pearl:true }, ...beads] };
}
/** A sleeve around a tube at one of its places: a short thicker piece with rounded ends. */
const sleeve = (at, way, long, thick) => ({ path:[-.5, -.36, .36, .5].map(share => plus(at, way, share*long)), thick:[.72, 1, 1, .72].map(v => v*thick) });

// --- The vault -------------------------------------------------------------------------------------------------------------------
/** Where hoops go around the vault, as shares of the way up a fan, and which of them are large. */
const hoopShares = [.12, .26, .40, .53, .65, .75, .83, .90, .96], large = [.26, .53, .75, .90];
const bump = (x, wide) => Math.exp(-((x/wide)**2));
/**
 * One rib of a fan, grown like a branch: it comes out of the shafts of the pier under the hub, is thickest where it leaves them, swells a little wherever a hoop crosses it, bends a little out of true, and gets thin towards the
 * ring. OPENS says how far it leaves the middle of the fan, from -1 to 1, which is the middle of the next bay.
 */
function rib(opens, thick, to = .986) {
  const own = opens*7.3+thick*40, sway = share => Math.sin(Math.PI*share/to)*(.075*Math.sin(9*share+own)+.035*Math.sin(23*share+2*own));
  const at = share => { const [far, height] = fanAt(share); return around(far, pierAt(0)+opens*opened(share)+(opens*.30*bump(share, .07)+sway(share))/far, height+.6*sway(share+.13)); };
  const wide = share => thick*(1.12-.58*share+.85*bump(share, .085)+hoopShares.reduce((sum, crossed) => sum+.38*bump(share-crossed, .010), 0)), places = steps(110, share => to*share);
  // Far under the hub it is still inside the shafts of the pier. It comes out of them little by little, passes behind the hub and leaves them over it.
  const root = [[-3.4, .02, .10, .40], [-2.5, .05, .17, .60], [-1.7, .10, .24, .85], [-.95, .16, .28, 1.10], [-.35, .20, .30, 1.40]].map(([height, out, aside, much]) => ({ place:around(well.radius-.40-out, pierAt(0)+opens*aside/well.radius, well.top+height), thick:thick*much }));
  return { tubes:[{ path:[...root.map(({ place }) => place), ...places.map(at)], thick:[...root.map(({ thick:much }) => much), ...places.map(wide)] }], balls:to > .9 ? [{ at:at(to), size:wide(to)*1.75 }] : [] };
}
/** One of the twelve fans: thirteen ribs that open like the fan of a hand, the middle one with a second one under it, and a hub where they begin. */
export function fan() {
  const many = 6, ribs = spread(2*many, i => i-many).map(j => rib(j/many, j === 0 ? .15 : j%2 === 0 ? .075 : .042)), middle = steps(48, share => { const [far, height] = fanAt(.986*share); return around(far, pierAt(0), height); });
  const under = middle.map(place => plus(plus(place, unit([place[0], 0, place[2]]), -.34), [0, 1, 0], -.30)), struts = spread(23, i => 2*i+2).map(i => ({ path:[middle[i], under[i]], thick:.022 }));
  // The outermost rib of one side is also that of the next fan, once both have met.
  return together(...ribs, rib(1, .075, .73), { tubes:[{ path:under, thick:.055 }, ...struts], balls:struts.map(({ path }) => ({ at:path[1], size:.075 })) }, hub(around(well.radius-1, pierAt(0), well.top-.35), around(-1, pierAt(0), -.25), 1.05, 72));
}
/** What goes around the whole vault: hoops, close together towards the middle, with fine teeth and pearls, and the ring around the clear floor, rings in rings. */
export function vault() {
  const at = share => fanAt(share), hoops = hoopShares.flatMap(share => { const [far, height] = at(share); return [ring(far-.06, height-.10, large.includes(share) ? .085 : .045, 192), ring(far-.30, height-.22, .030, 192)]; });
  const teeth = large.flatMap(share => { const [far, height] = at(share); return spread(288, (_, part) => ({ path:[around(far-.30, part*round, height-.22), around(far-.06, part*round, height-.10)], thick:[.009, .015] })); });
  const pearls = [[.40, .15], [.75, .11]].flatMap(([share, size]) => { const [far, height] = at(share); return spread(24, (_, part) => ({ at:around(far-.42, part*round, height-.34), size, pearl:true })); });
  const rings = [[0, -1.62, .20], [-.32, -1.42, .035], [-.46, -1.28, .035], [-.58, -1.12, .035], [-.68, -.95, .035], [-.76, -.75, .06], [.32, -1.75, .08]].map(([off, height, thick]) => ring(eye.ring+off, height, thick, 192, { engraved:thick > .1 }));
  const comb = spread(144, (_, part) => ({ path:[around(eye.ring-.10, part*round, -1.52), around(eye.ring-.70, part*round, -.86)], thick:.016, open:.6 })), studs = spread(144, (_, part) => ({ at:around(eye.ring-.115, (part+1/288)*round, -1.785), size:.022 }));
  return { tubes:[...teeth, ...hoops, ...comb, ...rings], balls:[...pearls, ...studs], bands:[] };
}

// --- The curtain -------------------------------------------------------------------------------------------------------------------
/** The hoop of a storey is open, so that light goes through it: a narrow band with a scale under the upper rail, from there to the lower rail and beyond it a comb of fine teeth, a thin rail on small posts over it, and a hub at every pier. From afar, not FINE, the smallest things are left out. */
export function hoopForms(fine = true) {
  // Each rail swells where it meets a pier, and is never quite even.
  const grown = share => { const toPier = Math.abs((share*well.bays)%1-.5)*round/well.bays*well.radius; return 1+.55*bump(toPier, .75)+.09*Math.sin(share*round*31)+.06*Math.sin(share*round*83+1); };
  const far = well.radius-hoop.before, many = 288, rails = [[0, -.205, .030], [0, -.058, .015], [0, hoop.rail, .040], [.06, .235, .017]].map(([off, height, thick]) => ring(far+off, height, spread(many, (_, share) => thick*grown(share)), many));
  const line = height => steps(many, share => around(far+.012, share*round, height)), along = steps(many, share => share*round*far), looks = steps(many, share => around(-1, share*round, 0));
  const band = { rows:[line(-.050), line(.050)], looks, along, across:[-.050, .050], sort:'scale' };
  const teeth = fine ? spread(1152, (i, part) => { const large = i%6 === 0; return { path:[-.058, -.205, large ? -.34 : -.285].map(height => around(far, part*round, height)), thick:large ? [.011, .012, .005] : [.007, .0075, .0035] }; }) : [];
  const posts = fine ? spread(96, (_, part) => ({ path:[around(far+.02, (part+1/192)*round, .10), around(far+.06, (part+1/192)*round, .235)], thick:.0085 })) : [], knobs = posts.map(({ path }) => ({ at:path[1], size:.027 }));
  return together({ tubes:[...teeth, ...rails, ...posts], balls:knobs, bands:[band] }, ...spread(well.bays/2, k => deadLamp(pierAt(2*k))), ...spread(well.bays, k => hub(around(well.radius-.76, pierAt(k), -.06), around(-1, pierAt(k), 0), .44, fine ? 48 : 24)));
}
/** A lamp of theirs at a pier: a ball of glass on a curved arm that comes out of the hub. It has been out for ages, and only catches the light of others. */
function deadLamp(turn) {
  const at = (before, height) => around(well.radius-before, turn, height), arm = [[.62, -.02], [.84, .20], [1.08, .42], [1.36, .52], [1.62, .45], [1.80, .26], [1.86, .10]];
  return { tubes:[{ path:arm.map(([before, height]) => at(before, height)), thick:[.050, .036, .027, .022, .019, .020, .034] }], balls:[{ at:at(1.87, .075), size:.055 }, { at:at(1.875, -.045), size:.105, pearl:true }] };
}
/** One side of the moulding along an ARCH of the first bay, archAt or mouthAt: a tube so far INSIDE of the arch and BEFORE the curtain. */
function moulding(arch, side, inside, before, thick) {
  return { path:steps(36, share => {
    const at = share*meets, [aside, high] = arch(at), [a, b] = [arch(Math.max(0, at-.004)), arch(Math.min(meets, at+.004))], along = unit([(b[0]-a[0])*well.radius, b[1]-a[1]]);
    return around(well.radius-before, side*Math.max(0, aside-inside*along[1]/well.radius), high+inside*along[0]);
  }), thick:steps(36, share => thick*(.82+.55*bump(share, .10)+.40*bump(share-1, .06)+.10*Math.sin(17*share+side))) };
}
/** What closes a curtain at the top: the mouldings along its pointed arch and along that of the cleft, which grow out of the hubs and the posts, a slender post between their points, and a boss with a pearl on each point. */
export function archForms() {
  const point = ([aside, high], before) => around(well.radius-before, aside, high), [top, mouth] = [archAt(meets), mouthAt(meets)], into = around(-1, 0, 0);
  const lines = [-1, 1].flatMap(side => [[mouthAt, -.10, .05, .018], [mouthAt, 0, .07, .045], [archAt, .34, .05, .018], [archAt, .20, .07, .032], [archAt, 0, .12, .085]].map(([arch, ...how]) => moulding(arch, side, ...how)));
  return together({ tubes:[{ path:[point(mouth, .05), point(top, .05)], thick:.020 }, ...lines] }, hub(point([0, mouth[1]+.05], .10), into, .21, 24), hub(point([0, top[1]-.12], .16), into, .36, 24));
}
/** One storey of a pier: a bundle of slender shafts, bound together like reeds. */
export function pierForms() {
  const turn = pierAt(0), out = around(1, turn, 0), aside = around(1, turn+round/4, 0), at = (off, side, height) => plus(plus([0, height, 0], out, well.radius+off), aside, side), { storey } = well;
  // They swell at the collars, where the storeys meet, and are slender between them.
  const upright = (off, side, thick, open) => ({ path:steps(10, share => at(off+.016*Math.sin(round*share+9*side), side+.020*Math.sin(round*share+4*side+off*9), -share*storey)), thick:steps(10, share => thick*(.90+.32*bump(Math.min(share, 1-share), .13))), open });
  const shafts = [[.10, .50, .028, .4], [.10, -.50, .028, .4], [-.02, .40, .045, .5], [-.02, -.40, .045, .5], [-.18, .245, .078, .7], [-.18, -.245, .078, .7], [-.42, 0, .15, 1]].map(args => upright(...args));
  const lacing = spread(24, i => { const height = -(i+.5)*storey/24, side = i%2 ? -1 : 1; return { path:[at(-.55, 0, height), at(-.40, side*.15, height-.03), at(-.12, side*.31, height-.09)], thick:[.010, .015, .010], open:.8 }; });
  const collar = [[.12, -.56], [-.10, -.46], [-.26, -.29], [-.50, -.17], [-.60, 0], [-.50, .17], [-.26, .29], [-.10, .46], [.12, .56]], collars = [[-.05, .045], [-.135, .020], [-.20, .032]].map(([height, thick]) => ({ path:collar.map(([off, side]) => at(off, side, height)), thick }));
  return together({ tubes:[...shafts, ...lacing, ...collars] });
}
/** One storey of the two posts at the mouth of a cleft, where the curtain turns into it. */
export const cornerForms = () => together(corner(-1), corner(1));
/** The post on one SIDE of the mouth: two slender tubes, rings around them, and at each storey a plate with its number. */
function corner(side) {
  const middle = bayAt(0), ahead = around(1, middle, 0), across = around(side, middle+round/4, 0), at = (off, aside, height) => plus(plus([0, height, 0], ahead, well.radius+off), across, cleft.half+aside), { storey } = well;
  // They stand a little before both walls, so that no wall cuts into them.
  const posts = [[.090, -.016, .013], [-.034, .024, .030]].map(([off, aside, thick]) => ({ path:[0, .5, 1].map(share => at(off, aside, -share*storey)), thick })), rings_ = spread(3, i => sleeve(at(-.034, .024, -(i+.5)*storey/3), [0, -1, 0], .10, .042));
  // The plate looks into the well and is a little taller than wide.
  const looks = unit(plus(ahead, across, .55)).map(v => -v), right = unit(cross([0, 1, 0], looks)), place = (x, y) => plus(plus(at(-.066, .006, -.62), right, x), [0, 1, 0], y), half = [.036, .105];
  const plate = { rows:[-1, 1].map(y => [-1, 1].map(x => place(x*half[0], y*half[1]))), looks:[looks, looks], along:[-half[0], half[0]], across:[-half[1], half[1]], sort:'number' };
  const frame = { path:[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, y], i, all) => [[x, y], mixed([x, y], all[(i+1)%4], .5)]).map(([x, y]) => place(x*half[0], y*half[1])), thick:.006, closed:true };
  return { tubes:[...posts, ...rings_, frame], bands:[plate] };
}
