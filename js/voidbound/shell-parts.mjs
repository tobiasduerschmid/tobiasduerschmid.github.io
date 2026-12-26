import { girth, materials, mesh } from './shell-grid.mjs';

// What the shell close by is built of. The vanes are divided into triangles as the shell
// itself is, over and over, down to the cells on them.

// The size of a vane near the equator, which sets the slant of its edges.
const wide = .314, high = .195;
const slant = Math.hypot(wide/2, high), lean = [wide/2/slant, high/slant];
const upright = [0,0,1], along = [1,0,0], down = [0,1,0];
// A fixed series of numbers from 0 to 1: every visit sees the same shell.
function dice(seed) {
  let state = seed;
  return () => { state = (state*16807)%2147483647; return state/2147483647; };
}

/** How much of the width that the edge of the film leaves free its frame fills. */
const frameShare = .3;
/** The first and the last part of the way from the hinge to the tip that is covered. */
export const covered = [.05, .965];
const inset = .017;
const halfAt = v => .5*(1-v)-inset;

// RIBS are the beams of its net as bars. A mirror that draws its net itself does without them. BARE leaves out its outer side too, with all that stands there.
// FLOOR leaves out its side towards the star instead, and what stands on its outer side.
function vane(divisions, fine, ribs = true, bare = false, floor = false) {
  const { cells, back, frame, rail, steel, pipe, rim } = materials;
  const { quad, bar, tube, ramBar, done } = mesh(), steps = fine ? 10 : 4, thin = .0001;
  const [top, tip] = covered, at = (x, v) => [x, v, 0];
  for (let i=0; i<steps; i++) {
    const [a, b] = [i, i+1].map(k => top+(tip-top)*k/steps), [p, q] = [halfAt(a), halfAt(b)];
    if (!bare) quad([[at(-p,a),[0,0,thin]], [at(p,a),[0,0,thin]], [at(q,b),[0,0,thin]], [at(-q,b),[0,0,thin]]], upright, cells);
    if (!floor) quad([[at(-p,a),[0,0,-thin]], [at(-q,b),[0,0,-thin]], [at(q,b),[0,0,-thin]], [at(p,a),[0,0,-thin]]], [0,0,-1], back);
  }
  // Ribs along the three sides of the triangle. The more of them it halves, the heavier a rib.
  if (ribs) for (let k=1; k<divisions; k++) {
    const weight = k%(divisions/2) === 0 ? 1 : k%(divisions/4) === 0 ? .62 : .36, share = k/divisions;
    const thick = .00036*weight, half = .0006*weight, front = .00012*weight+thin, middle = [0,0,front-thick];
    const from = share+.0, line = (x0, v0, x1, v1, way, across) => bar([at(x0,v0),middle], [at(x1,v1),middle], across, upright, half, thick,
      frame, { steps:way ? fine ? 6 : 3 : 1 });
    line(-halfAt(from), from, halfAt(from), from, 0, down);
    const end = 1-share-inset;
    line(share-.5+.5*top, top, share-.5+.5*end, end, 1, [lean[1],-lean[0],0]);
    line(.5-share-.5*top, top, .5-share-.5*end, end, 1, [lean[1],lean[0],0]);
  }
  // The machined edge all around. From the side it is hardly thicker than the film.
  const girder = { steps, caps:true }, deep = [0,0,0];
  bar([at(-halfAt(top),top),deep], [at(halfAt(top),top),deep], down, upright, .0019*frameShare, .00025, rim, { caps:true });
  for (const s of [-1,1]) bar([at(s*halfAt(top),top),deep], [at(s*halfAt(tip),tip),deep], [lean[1],s*lean[0],0], upright, .0017*frameShare, .00025, rim, girder);
  bar([at(-.024,tip-.012),deep], [at(.024,tip-.012),deep], down, upright, .0012, .0004, rim, { caps:true });
  // Rams stand on the pylons of the truss and push the vane.
  for (const x of ramsAt) for (const beside of divisions > 4 ? bank : [0]) {
    ramBar(x, beside, 0, .56, .0011, frame, fine ? 12 : 5);
    ramBar(x, beside, .5, 1, .0006, steel, fine ? 12 : 5);
  }
  if (!fine) return done();

  // Arms from the hinge to the vane, and the barrels that they turn on.
  for (let i=0; i<11; i++) {
    const x = -.4+.08*i;
    bar([at(x,0),[0,0,0]], [at(x,top+.012),[0,0,0]], along, upright, .0011, .0017, frame);
    tube([at(x,0),[-.0052,0,0]], [at(x,0),[.0052,0,0]], down, upright, .0027, i%2 ? steel : frame, { sides:14, caps:true });
    // Feet of the arms on the vane.
    bar([at(x,top+.004),[0,0,.0012]], [at(x,top+.03),[0,0,.0012]], along, upright, .0021, .0013, frame, { caps:true });
  }
  for (const x of ramsAt) {
    bar([at(x,rams.hold-.025),[0,0,.0012]], [at(x,rams.hold+.02),[0,0,.0012]], along, upright, .0048, .0011, frame, { caps:true });
    tube([at(x,rams.hold),[-.0046,0,rams.lift]], [at(x,rams.hold),[.0046,0,rams.lift]], down, upright, .0011, steel, { sides:14, caps:true });
  }
  if (bare || floor) return done();
  // Machines, as large as cities, crowd along the hinge and beside the heavy ribs.
  const roll = dice(20011);
  function block(x, v, w, l, h, material = frame) {
    bar([at(x,v),[0,-l,h*.5]], [at(x,v),[0,l,h*.5]], along, upright, w, h*.5, material, { caps:true, below:false });
  }
  for (let row=0; row<7; row++) {
    const v = top+.016+.0085*row+(row > 3 ? .012 : 0);
    for (let x=-halfAt(v)+.03; x<halfAt(v)-.03;) {
      const w = .0002+.0008*roll()**3, crowd = Math.sin(x*41+row)*Math.sin(x*17.3+2.1*row);
      if (roll() < .35+.5*crowd) block(x+w/wide, v+.003*(roll()-.5), w, .0002+.0003*roll(), .0003+.0011*roll()**4, roll() > .85 ? steel : frame);
      x += (2*w+.0003+.0016*roll()**2)/wide;
    }
  }
  for (let i=0; i<260; i++) {
    const v = .13+.78*roll(), spot = Math.floor(roll()*3), beside = (.0017+.0007*roll())*(roll() < .5 ? -1 : 1);
    const [x, y] = spot === 0 ? [(2*roll()-1)*(halfAt(.5)-.01), .5+beside/high] : [(spot === 1 ? 1 : -1)*(.5*v+beside/wide), v];
    if (Math.abs(x) > halfAt(y)-.012) continue;
    const size = .00018+.0004*roll()**2;
    block(x, y, size*(.6+roll()), size*(.6+2.4*roll()), .0005+.0008*roll()**2);
  }
  // Conduits, in bundles, and the rail on which something once went around the edge.
  for (let i=0; i<4; i++) {
    const v = top+.085+.0052*i, r = [.00042,.0003,.0003,.0002][i];
    tube([at(-halfAt(v)+.02,v),[0,0,.0014]], [at(halfAt(v)-.02,v),[0,0,.0014]], down, upright, r, pipe, { sides:7 });
  }
  for (const s of [-1,1]) for (let i=0; i<3; i++) {
    const off = s*(.0019+.0008*i);
    for (let k=0; k<8; k++) {
      const [a, b] = [k, k+1].map(n => .14+(.5-inset-.15)*n/8);
      tube([at(s*.5*a,a),[off,0,.0016]], [at(s*.5*b,b),[off,0,.0016]], [lean[1],s*lean[0],0], upright, .00026, pipe, { sides:6 });
    }
  }
  for (const s of [-1,1]) for (const [lift, r] of [[.0042,.00016],[.0033,.00011]]) for (let k=0; k<steps; k++) {
    const [a, b] = [k, k+1].map(n => top+(tip-top)*n/steps);
    bar([at(s*halfAt(a),a),[0,0,lift]], [at(s*halfAt(b),b),[0,0,lift]], [lean[1],s*lean[0],0], upright, r, r, rail);
  }
  for (const s of [-1,1]) for (let k=0; k<56; k++) {
    const v = top+.01+(tip-top-.03)*k/55;
    bar([at(s*halfAt(v),v),[0,0,.0016]], [at(s*halfAt(v),v),[0,0,.0043]], along, down, .00013, .00013, rail);
  }
  return done();
}

/** A truss from t = 0 to 1, bent along the shell. A ridge also carries the pylons of the rams and, below it, the straight axis of its vanes. */
/** A girder between two nodes from which no plates hang is only so wide, compared with the others. */
export const slim = .62;
/** Four bars along a girder that reaches G to each side of its middle, and the webs between them in so many BAYS. Returns where the four are. */
function lattice(bar, g, { bent, bays, chord, web }) {
  const { frame, rim } = materials, at = t => [t,0,0], side = [0,1,0], start = .03, end = .97, corner = [[-g,-g],[g,-g],[g,g],[-g,g]];
  for (const [y, z] of corner) bar([at(0),[0,y,z]], [at(1),[0,y,z]], side, upright, chord, chord, z > 0 ? frame : rim, { steps:bent });
  for (let i=0; i<bays; i++) {
    const a = start+(end-start)*i/bays, b = start+(end-start)*(i+1)/bays;
    for (let k=0; k<4; k++) {
      const p = corner[k], q = corner[(k+1)%4], flat = p[1] === q[1], across = flat ? side : upright, up = flat ? upright : side;
      bar([at(a),[0,...p]], [at(a),[0,...q]], along, up, web*1.3, web, frame);
      const [from, to] = (i+k)%2 ? [p, q] : [q, p];
      bar([at(a),[0,...from]], [at(b),[0,...to]], across, up, web, web*.8, frame);
    }
  }
  return corner;
}
/** A girder from farther away that has the outline of the one from close by: as wide, and with the beam that carries the plates and the pylons of their rams. */
function farGirder(ridge) {
  const { frame, rim } = materials, { bar, done } = mesh(), g = ridge ? girth : slim*girth, at = t => [t,0,0], side = [0,1,0], axis = t => [t,1,0];
  lattice(bar, g, { bent:5, bays:20, chord:ridge ? .0008 : .0007, web:.00036 });
  if (!ridge) return done();
  bar([axis(.03),[0,0,0]], [axis(.97),[0,0,0]], side, upright, .0011, .0016, rim);
  for (let i=0; i<=24; i+=2) for (const s of [-1,1]) bar([at(.04+.92*i/24),[0,s*g,-g]], [axis(.04+.92*i/24),[0,s*.0010,.0012]], along, side, .0004, .0004, frame);
  for (const x of ramsAt) for (const s of [-1,1]) for (const e of [-1,1]) bar([at(.5+x),[e*.0062,s*g,g]], [at(.5+x),[e*.0014,s*.0009,rams.height]], along, side, .0005, .0005, frame);
  return done();
}
function truss(fine, ridge) {
  const { frame, steel, pipe, rim } = materials, { bar, tube, done } = mesh();
  const g = ridge || !fine ? girth : slim*girth, at = t => [t,0,0], side = [0,1,0], start = .03, end = .97, bent = fine ? 14 : 5, bays = fine ? ridge ? 52 : 42 : 20;
  const corner = lattice(bar, g, { bent, bays, chord:fine ? .00062 : .0009, web:fine ? .00026 : .0004 });
  if (!fine) return done();
  const roll = dice(ridge ? 977 : 4513), long = { steps:bent };
  // Pipes and a walkway inside, plates where the bars meet, and here and there a machine house.
  for (const [y, z, r] of [[-.43,-.2,.16],[.1,-.33,.11],[.4,-.24,.14]].map(place => place.map(v => v*g))) for (let i=0; i<bent; i++) {
    tube([at(i/bent),[0,y,z]], [at((i+1)/bent),[0,y,z]], side, upright, r, pipe, { sides:7 });
  }
  for (const y of [-.0009,.0009]) bar([at(0),[0,y,g+.0009]], [at(1),[0,y,g+.0009]], side, upright, .00013, .00016, steel, long);
  for (let i=0; i<=bays; i+=ridge ? 4 : 3) for (const [y, z] of corner) {
    const t = start+(end-start)*i/bays;
    bar([at(t),[-.0011,y,z]], [at(t),[.0011,y,z]], side, upright, .21*g, .21*g, frame, { caps:true });
  }
  for (let i=0; i<60; i++) {
    const t = .06+.88*roll(), s = roll() < .5 ? -1 : 1, l = .0004+.0022*roll()**3, h = .0003+.0009*roll()**2;
    bar([at(t),[-l,s*g*(.3+.7*roll()),g+h]], [at(t),[l,s*g*(.3+.7*roll()),g+h]], side, upright, .0004+.0007*roll(), h, roll() > .8 ? steel : frame, { caps:true });
  }
  if (!ridge) return done();
  // The axis of the vanes is straight. It hangs below the bend of the truss.
  const axis = t => [t,1,0];
  bar([axis(.03),[0,0,0]], [axis(.97),[0,0,0]], side, upright, .0011, .0016, rim);
  for (let i=0; i<=24; i++) {
    const t = .04+.92*i/24;
    for (const s of [-1,1]) bar([at(t),[0,s*g,-g]], [axis(t),[0,s*.0010,.0012]], along, side, i%4 ? .00022 : .0005, i%4 ? .00022 : .0005, frame);
  }
  // A pylon for each bank of rams.
  for (const x of ramsAt) {
    const t = .5+x, head = rams.height;
    for (const s of [-1,1]) for (const e of [-1,1]) bar([at(t),[e*.0062,s*g,g]], [at(t),[e*.0014,s*.0009,head]], along, side, .00045, .00045, frame);
    for (const k of [.33,.62]) {
      const y = g*(1-k)+.0009*k, e = .0062*(1-k)+.0014*k, z = g+(head-g)*k;
      for (const s of [-1,1]) bar([at(t),[-e,s*y,z]], [at(t),[e,s*y,z]], side, upright, .0003, .0003, frame);
      for (const s of [-1,1]) bar([at(t),[s*e,-y,z]], [at(t),[s*e,y,z]], along, upright, .0003, .0003, frame);
    }
    tube([at(t),[-.0044,0,head]], [at(t),[.0044,0,head]], side, upright, .0013, steel, { sides:14, caps:true });
    bar([at(t),[-.0022,0,head+.0016]], [at(t),[.0022,0,head+.0016]], side, upright, .0009, .0006, frame, { caps:true });
    bar([at(t),[0,0,head+.002]], [at(t),[0,0,head+.0060]], along, side, .00010, .00010, steel);
  }
  return done();
}

const ramsAt = [-.25,.25];
// Each bank has three rams side by side.
const bank = [-.0030,0,.0030];
/** Where the rams stand: how high over the middle of the truss, and where they take hold of the vane. */
export const rams = { height:.0125, hold:.2, lift:.0026 };

function hub(fine) {
  const { frame, steel, pipe, rim } = materials, { bar, tube, done } = mesh(), o = [0,0,0];
  const ring = (z0, z1, r, material, end = r) => tube([o,[0,0,z0]], [o,[0,0,z1]], along, down, r, material, { sides:fine ? 40 : 12, caps:true, end });
  ring(-.0095, .0052, .0098, frame);
  ring(.0052, .0066, .0104, rim);
  ring(.0066, .0088, .0080, frame, .0066);
  if (!fine) return done();
  ring(.0088, .0098, .0052, steel);
  ring(.0098, .0125, .0030, frame, .0022);
  bar([o,[0,0,.0125]], [o,[0,0,.0225]], along, down, .00022, .00022, steel);
  for (let i=0; i<24; i++) {
    const u = 2*Math.PI*i/24, way = [Math.cos(u), Math.sin(u), 0], across = [-way[1], way[0], 0];
    const r = i%4 ? .0091 : .0096, h = i%4 ? .0009 : .0018;
    bar([o,[way[0]*(r-.0008),way[1]*(r-.0008),.0066+h]], [o,[way[0]*(r+.0010),way[1]*(r+.0010),.0066+h]], across, upright, i%4 ? .0004 : .0011, h, i%4 ? steel : frame, { caps:true });
    tube([o,[way[0]*.0099,way[1]*.0099,-.009]], [o,[way[0]*.0099,way[1]*.0099,.005]], across, way, .0004, pipe, { sides:6 });
  }
  return done();
}

/** The ring around the opening at a pole, a round gallery with frames and machines. Its lengths are those of `poleRing` in planet.mjs. */
function collar() {
  const { frame, steel, pipe, rim } = materials, { bar, done } = mesh(), o = [0,1,0], sides = 72, roll = dice(3307);
  const at = (turn, r, z) => [o, [Math.cos(turn)*r, Math.sin(turn)*r, z]];
  const [inner, outer, low, high] = [.322, .368, -.016, .020];
  const run = (r, z, wide, thick, material) => {
    for (let i=0; i<sides; i++) {
      const [a, b] = [i, i+1].map(k => 2*Math.PI*k/sides), m = (a+b)/2;
      bar(at(a, r, z), at(b, r, z), [Math.cos(m),Math.sin(m),0], upright, wide, thick, material);
    }
  };
  // A deck between two girders, a rail on either side and the pipes that run around it.
  run((inner+outer)/2, .002, (outer-inner)/2-.002, .0035, frame);
  for (const r of [inner, outer]) { run(r, low, .0026, .0026, rim); run(r, high, .0022, .0022, rim); }
  for (const r of [.334, .3375, .3525]) run(r, .0072, .0009, .0009, pipe);
  for (let i=0; i<sides*2; i++) {
    const turn = Math.PI*i/sides, way = [Math.cos(turn),Math.sin(turn),0], along_ = [-way[1],way[0],0], next = turn+Math.PI/sides;
    for (const r of [inner, outer]) bar(at(turn, r, i%2 ? low : high), at(next, r, i%2 ? high : low), way, upright, .0008, .0008, frame);
    if (i%2 === 0) for (const z of [low, high]) bar(at(turn, inner, z), at(turn, outer, z), along_, upright, i%12 ? .0008 : .0024, .0010, frame);
    const r = inner+.010+(outer-inner-.020)*roll(), size = .0012+.0030*roll()**2;
    if (roll() < .6) bar(at(turn, r-size, .007), at(turn, r+size, .007), along_, upright, size*(.5+roll()), .0015+.004*roll()**2, roll() > .8 ? steel : frame, { caps:true });
  }
  return done();
}

const shapes = new Map();
const makers = {
  vane:() => vane(8, true), middleVane:() => vane(8, false), farVane:() => vane(4, false),
  mirror:() => vane(8, true, false), nearMirror:() => vane(8, true, false, true), floorMirror:() => vane(8, true, false, false, true), farMirror:() => vane(4, false, false), ridge:() => truss(true, true), strut:() => truss(true, false),
  farTruss:() => truss(false, false), farRidge:() => farGirder(true), farStrut:() => farGirder(false), hub:() => hub(true), farHub:() => hub(false), collar,
};
/** The shapes NAMES, one step each, so that nobody waits for all of them at once. Each is built only once. */
export function *buildShapes(names) {
  for (const name of names) if (!shapes.has(name)) {
    shapes.set(name, makers[name]());
    yield;
  }
  return Object.fromEntries(names.map(name => [name, shapes.get(name)]));
}
