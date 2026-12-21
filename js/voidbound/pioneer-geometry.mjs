// The Pioneer before the crossing. +X is the bow, +Y is dorsal, +Z is starboard.
// All dimensions are in hundredths of the ship's length, including lamp anchors.
const tau = 2 * Math.PI;
const iron = 0, ceramic = 1, bronze = 2, graphite = 3, cabin = 4, plasma = 5, solar = 6;
const nozzle = -50;
const wheelhouses = [[-35, 6.3, 2.7], [1, 5.6, 7.1]];

export function pioneerMesh() {
  const faces = [];
  const lights = [];
  let seed = 878;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;

  function quad(a, b, c, d, finish, value = 1) {
    for (const point of [a, b, c, a, c, d]) faces.push(...point, finish, value);
  }

  // Sweep a section through a complete revolution or a single armor tile.
  // Each profile point gives the axial position, radius and finish of the next face.
  function sweep(frame, profile, start = 0, end = tau, count = 32, value = 1) {
    const section = angle => profile.map(([x, radius]) => frame(x, radius, angle));
    let previous = section(start);
    for (let i = 1; i <= count; i++) {
      const next = section(start + (end - start) * i / count);
      for (let j = 1; j < profile.length; j++) {
        quad(previous[j - 1], previous[j], next[j], next[j - 1], profile[j - 1][2], value);
      }
      previous = next;
    }
  }

  const hull = (x, r, a) => [x, r * Math.sin(a), -r * Math.cos(a)];
  function tile(frame, x, end, r, outer, a, b, finish, value = 1) {
    quad(frame(x, r, a), frame(end, outer, a), frame(end, outer, b), frame(x, r, b), finish, value);
  }

  // Bundled feed lines running along a curved section of the ship.
  function umbilical(x, end, angle, r, height, finish) {
    const hose = (u, width, a) => {
      const radius = r + height * (u - x) / (end - x);
      return hull(u, radius + width * Math.sin(a), angle + width * Math.cos(a) / radius);
    };
    const w = .071 + random() * .078;
    sweep(hose, [[x, .01, graphite], [x + .38, w, finish], [end - .46, w, iron], [end, .01]], 0, tau, 5);
    for (let u = x + .6; u < end - .87; u += 2.7) {
      sweep(hose, [[u, w * 1.33, iron], [u + .12, w * 1.33]], 0, tau, 5);
    }
  }

  // A small crew. Warm light is confined to the galleries and airlocks.
  // Between them are unlit service bays with exposed cabling.
  function gallery(aft, bow, radius, mid) {
    const length = bow - aft;
    const high = Math.sin(mid) > 0;
    const lit = high ? [-42,-28,-14,18].includes(aft) : [-28,3,31].includes(aft);
    const start = aft + length * (.06 + random() * .43);
    const end = start + length * (.14 + random() * .32);
    const r = radius(aft);
    for (const offset of [-.12,.11]) {
      tile(hull, aft, bow, r + .21, radius(bow) + .21, mid + offset, mid + offset + .026, iron);
    }
    if (aft < 31 && Math.cos(mid) > 0) {
      const finish = lit ? iron : bronze;
      umbilical(aft, lit ? start : bow, mid - .055, r + .31, radius(lit ? start : bow) - r, finish);
      if (!lit) umbilical(aft, bow, mid + .043, r + .31, radius(bow) - r, iron);
    }
    if (!lit) return;
    const spacing = .32 + random() * .18;
    for (let x = start; x < end; x += spacing) {
      const width = spacing * (.38 + .41 * random());
      const y = radius(x) + .12;
      const value = .5 + .79 * random();
      if (high && random() < .64) tile(hull, x, x + width, y, y, mid + .027, mid + .056, cabin, .61 * value);
      tile(hull, x, x + width, y, y, mid - .041, mid - .01, cabin, value);
      if (Math.cos(mid) > 0 && value > 1.08) lights.push(...hull(x, y, mid), .16);
    }
  }

  // Stagger the seams and rake their ends. Some narrow panels are removed
  // altogether around the engine and heat exchangers.
  function armor(aft, bow, rearRadius, frontRadius, sections) {
    const slope = (frontRadius - rearRadius) / (bow - aft);
    const radius = x => rearRadius + slope * (x - aft);
    sweep(hull, [[aft, rearRadius, graphite], [bow, frontRadius]], 0, tau, 32);
    const span = (bow - aft) / sections;
    const strip = tau / 16;
    for (let row = 0; row < 16; row++) {
      const mid = row * strip;
      if (row % 8 === 1 || row % 8 === 7) {
        gallery(aft, bow, radius, mid);
        continue;
      }
      const rake = random() < .55 ? .07 : (random() - .5) * 4;
      const frame = (x, r, a) => hull(x + rake * (a - mid), r, a);
      let edge = aft;
      for (let step = 0; step < sections; step++) {
        const x = edge + .03;
        edge = step + 1 === sections ? bow : aft + (step + .68 + .65 * random()) * span;
        if (random() < .08 && row !== 4) continue;
        const end = edge - .02;
        const depth = .26 + .35 * random();
        const r = radius(x) + depth;
        const outer = radius(end) + depth;
        const finish = row === 0 || row === 8 || random() < .24 ? iron : ceramic;
        const value = .84 + .24 * random();
        const a = mid - .5 * strip + .008;
        const b = mid + .5 * strip - .009;
        sweep(frame, [[x, r - .62, graphite], [x, r - .065, iron], [x + .08, r, finish],
          [end - .12, outer, ceramic], [end, outer - .09, graphite], [end, outer - .68]], a, b, 3, value);
        if (random() > .58) {
          const stop = x + (end - x) * (.35 + random() * .48);
          tile(frame, x + .3, stop, r + .052 + .3 * slope, r + .052 + (stop - x) * slope, a + .04, a + .087, graphite);
        }
      }
    }
  }

  function drive(x) {
    lights.push(x, 0, 0, 1);
    // Recessed combustion chamber, induction rings, ceramic throat and
    // segmented magnetic vanes inside an armored outer nozzle.
    sweep(hull, [[x + 1, 0, plasma], [x + 1, 2.1, iron], [x + .37, 2.76, plasma],
      [x + .32, 2.88, graphite], [x, 3.6, iron], [x - .14, 3.76, iron],
      [x - .14, 4.19, graphite], [x + .11, 4.36, graphite], [-48.94, 4.43, bronze],
      [-48.71, 4.49, iron], [-48.6, 4.67, graphite], [-46.3, 4.67, iron],
      [-46, 5.02, graphite], [-43, 5.02, iron], [-42, 6.17]], 0, tau, 48);
    for (let j = 0; j < 40; j++) {
      const a = j * tau / 40;
      tile(hull, x + .57, x - .047, 2.65, 3.65, a, a + .041, iron);
      sweep(hull, [[x - .18, 3.8, iron], [x - .18, 4.16, iron], [x, 4.46, graphite],
        [-48.64, 4.65]], a, a + .136, 1, .6 + .53 * random());
      if (j % 2) continue;
      sweep(hull, [[-48.55, 4.62, iron], [-48.12, 4.99, iron], [-47.3, 5.02, bronze],
        [-47.14, 5.04, graphite], [-46.45, 5.07, iron], [-45.89, 4.92]], a, a + .232, 2, .8 + .42 * random());
      for (const offset of [.04,.11,.18]) {
        tile(hull, -46.77, -46.47, 5.12, 5.16, a + offset, a + offset + .034, cabin, .42 + .38 * random());
      }
      const end = -40 + 1.1 * random();
      if (j % 6 === 0) {
        for (const delta of [0,.078,.144]) umbilical(-47, end, a + delta, 5.21, .89, delta ? iron : bronze);
      } else {
        const skirt = (u, r, angle) => hull(u + (angle - a) * 2.4, r, angle);
        sweep(skirt, [[-45.59, 4.97, iron], [-45.43, 5.85, iron], [-44.71, 6.24, j % 8 ? ceramic : iron],
          [end, 6.53, iron], [end + .26, 6.28]], a, a + .31, 2, .79 + .24 * random());
      }
    }
  }

  // The observation pod sits ahead of the reactor on an open lattice.
  // Four boxed trusses protect a pressurised transfer tunnel down the axis.
  function instrumentSpine() {
    sweep(hull, [[2,5.92,iron],[4,3.7,bronze],[4.6,3.7,iron],[5,1.62,graphite],
      [18,1.62,iron],[18.4,3.62,bronze],[19,3.62,iron],[21,5.1]], 0,tau,16);
    for (let i=0;i<4;i++) {
      const a = (i+.5)*tau/4;
      const rail = (x,r,t) => hull(x,3.48+r*Math.sin(t),a+r*Math.cos(t)/3.48);
      sweep(rail,[[3,.49,ceramic],[20,.49]],0,tau,8);
      umbilical(4,19,a+.39,1.72,0,bronze);
      for (let j=0;j<5;j++) {
        const x = 4+3*j;
        const brace = (u,r,t) => {
          const f = (u-x)/3;
          const [ax,ay,az] = hull(u,3.48,a);
          const [,by,bz] = hull(u,3.48,a+tau/4);
          const w = j%2 ? 1-f : f;
          return [ax,ay+(by-ay)*w+r*Math.sin(t),az+(bz-az)*w+r*Math.cos(t)];
        };
        sweep(brace,[[x,.22,iron],[x+3,.22]],0,tau,6);
        sweep(rail,[[x,.52,bronze],[x+.36,.52]],0,tau,8);
      }
    }
  }

  // A faceted pressure cabin with wraparound windows, an insulated
  // sensor hood and a set of three forward-looking telescopes.
  function observationPod() {
    sweep(hull,[[20,4.8,graphite],[23,5.13,iron],[26,7.88,graphite],
      [39,7.88,iron],[43,6.33,ceramic],[45,4.86,graphite],[45,0]],0,tau,16);
    for (let i=0;i<16;i++) {
      const a=i*tau/16, b=a+tau/16;
      sweep(hull,[[20,4.71,ceramic],[23,5.3,iron],[26,8.18,bronze],
        [27.25,8.18,ceramic],[32,8.41,iron],[32.5,7.84]],a+.009,b-.009,1,1.1);
      sweep(hull,[[34,7.81,ceramic],[34.46,8.48,ceramic],[39,8.48,iron],
        [43,6.85,bronze],[44,6.14,ceramic],[45.28,4.89,iron],[45.28,4.53]],
        a+.009,b-.009,1,1.07);
      sweep(hull,[[31.95,8.37,iron],[34.4,8.39]],a-.03,a+.03,1);
      for (let j=0;j<4;j++) {
        const start=a+.052+.076*j;
        tile(hull,32.42,33.75,7.99,7.99,start,start+.059,
          i%4===3 ? graphite : cabin,.48+random()*.49);
      }
      for (const x of [28.2,35.8,36.3,36.8]) {
        tile(hull,x,x+.21,8.42,8.54,a+.067,b-.067,graphite);
      }
      if (i%4===0) lights.push(...hull(34.6,8.5,a),.23);
    }
    for (let i=0;i<3;i++) {
      const [,y,z] = hull(0,2.55,i*tau/3+tau/4);
      const scope = (x,r,a) => [x,y+r*Math.sin(a),z-r*Math.cos(a)];
      sweep(scope,[[44.9,2.02,iron],[46,2.06,ceramic],[48.82,1.94,bronze],
        [49,1.96,iron],[49,1.58,graphite],[46,1.46,graphite],[46,0]],0,tau,16);
      for (const x of [46.1,46.7,47.3]) {
        sweep(scope,[[x,1.87,iron],[x+.14,2.19,iron],[x+.25,1.93]],0,tau,16);
      }
    }
  }

  // Two mirrored pairs straddle the docking hatch. The spars splay
  // outward equally so the gap stays open as the camera moves aft.
  function solarWing(up, fore) {
    const rows = 4;
    const pitch = 3;
    const tip = 10 + rows*pitch;
    const frame = (x,s,d) => [-18 + fore*(8.1 + .1*(s-10) + x), up*s, d];
    const spar = (s,r,t) => frame(r*Math.cos(t),s,r*Math.sin(t));
    sweep(spar,[[5,1.1,iron],[7.4,1.55,bronze],[8.43,1.55,graphite],
      [8.75,.72,iron],[12,.72,graphite],[tip,.4,iron],[tip+.71,.28]],0,tau,12);
    function strip(x0,x1,s0,s1,depth,material,tone=1) {
      quad(frame(x0,s0,depth),frame(x1,s0,depth),frame(x1,s1,depth),
        frame(x0,s1,depth),material,tone);
    }
    for (const x of [-6.7,0,6.7]) {
      const edge = (s,r,t) => frame(x+r*Math.cos(t),s,r*Math.sin(t));
      sweep(edge,[[10,.22,ceramic],[tip-.32,.22,bronze],[tip+.27,.24]],0,tau,6);
    }
    for (let row=0;row<=rows;row++) {
      const s=10+row*pitch;
      const rib = (x,r,t) => frame(x,s+r*Math.sin(t),r*Math.cos(t));
      sweep(rib,[[-6.86,.16,bronze],[-6.32,.17,iron],[6.31,.17,bronze],[6.86,.16]],0,tau,6);
      if (row===rows) break;
      for (const sign of [-1,1]) {
        for (let j=0;j<4;j++) {
          const x=sign*(.65+1.47*j)-(sign<0 ? 1.425 : 0);
          strip(x,x+1.425,s+.16,s+pitch-.16,0,solar,.79+.24*random());
          strip(x+.695,x+.73,s+.16,s+pitch-.16,-.025,bronze);
        }
      }
    }
    lights.push(...frame(6.74,tip,0),.25);
  }


  function bridge([x, y, height]) {
    const up = (h, r, a) => [x + r * Math.sin(a), y + h, -r * .69 * Math.cos(a)];
    const deck = x === 1 ? 1.28 : .42;
    const level = y + deck;
    if (x !== 1) {
      const tower = (u, r, a) => [u, level - .88 + r * Math.sin(a), -r * 1.17 * Math.cos(a)];
      sweep(tower, [[x - 5, .32, iron], [x - 3.1, 1.87, graphite], [x + 1.49, 1.87, iron],
        [x + 3.28, .3]], 0, Math.PI, 9);
      sweep(tower, [[x - 3.3, 1.45, iron], [x - 2.92, 2.13, iron], [x + 2.65, 2.13, bronze],
        [x + 2.65, 1.12]], .84, 2.31, 4);
      for (let i = -2; i <= 1; i += .46) {
        tile(tower, x + i, x + i + .34, 1.97, 1.97, .39, .47, cabin, random() + .24);
      }
    } else {
      sweep(up, [[-1.43, 4.23, iron], [deck - .1, 2.4, graphite], [deck + .25, 3.7, bronze],
        [deck + .4, 3.82, graphite], [deck + 1.04, 3.96, ceramic], [deck + 1.23, 3.63, ceramic],
        [deck + 1.44, 1.28, iron], [deck + 1.75, .96, graphite], [deck + 1.75, 0]], 0, tau, 18);
      for (let i = 0; i < 30; i++) {
        const a = i * tau / 30;
        tile(up, deck + .54, deck + .7, 3.96, 4.07, a, a + .17, cabin, .29 + random() * .58);
      }
    }
    for (const offset of height > 4 ? [-1.71, 0, .99] : [0]) {
      const mast = (h, r, a) => [x + offset + .16 * h + r * Math.sin(a), y + h, -r * Math.cos(a)];
      const tip = height * (offset === 0 ? 1 : offset < 0 ? .72 : .57);
      sweep(mast, [[deck + .83, .43, iron], [tip - .97, .26, graphite], [tip - .82, .27, bronze],
        [tip - .59, .11, iron], [tip, .054]], 0, tau, 6);
      if (!offset && height > 4) {
        const crossbar = (u, r, a) => [x + u, y + height - 1.37 + r * Math.sin(a), -r * Math.cos(a)];
        sweep(crossbar, [[-1.21, .07, bronze], [.64, .23, iron], [2.43, .068]], 0, tau, 5);
        for (const dx of [-1.11,-.77,.28,1.42,2.07]) {
          const whip = (h, r, a) => [x + dx + r * Math.sin(a), y + height + h, -r * Math.cos(a)];
          sweep(whip, [[-1.42, .067, iron], [-.46 - .67 * random(), .03]], 0, tau, 4);
        }
      }
    }
    if (height > 4) lights.push(x + .16 * height, y + height, 0, .32);
  }

  // Recessed thermal radiators and the outriggers shielding their coolant runs.
  function radiator(x, r, span, a) {
    const rack = (u, depth, angle) => hull(x + u + (angle - a) * 3.4, r + depth, angle);
    sweep(rack, [[0, -.62, iron], [.54, .6, graphite], [span, .6, iron], [span + 1, -.76]], a, a + .46, 3);
    for (let i = 1; i < span - .25; i += .54) {
      sweep(rack, [[i, .5, iron], [i, .84, ceramic], [i + .12, .8, graphite], [i + .14, .56]], a + .08, a + .36, 2);
    }
    for (const edge of [a - .04, a + .36]) {
      sweep(rack, [[-1.3, -.43, iron], [.3, .89, iron], [span + .3, .89, bronze], [span + 1.65, -.43]], edge, edge + .14, 1);
    }
  }

  // Hardened field generators on each flank feed the same central engine.
  // The smaller service tubes are visible under the removable cowling.
  function nacelle(side) {
    const shell = (x, r, a) => [x, -1.42 + r * Math.sin(a), side * (6.09 + r * Math.cos(a))];
    sweep(shell, [[-45.2, 0, graphite], [-45.2, .93, iron], [-44.7, 1.19, graphite], [-43, 1.22, iron],
      [-42.57, 1.57, graphite], [-35, 1.63, graphite], [-31, 1.38, iron], [-26, 1.28, graphite], [-22, .18]], 0, tau, 16);
    for (let i = 0; i < 14; i++) {
      const a = tau * i / 14;
      const forward = -32.1 + random() * 2.6;
      const start = -42.3 + random() * .48;
      sweep(shell, [[start, 1.46, iron], [start + .46, 1.82, i % 4 ? ceramic : iron],
        [-38.4, 1.92, graphite], [-38.18, 1.84, iron], [forward, 1.91, iron], [forward + .22, 1.52]],
        a, a + .41, 2, .88);
      tile(shell, -44.7, -43.56, 1.27, 1.27, a, a + .13, iron);
      tile(shell, -44.43, -44.16, 1.31, 1.31, a + .18, a + .36, cabin, .6);
    }
    for (const offset of [-.71, -.46, -.26, -.08, .08,.32,.62]) {
      const tube = (u, r, a) => [u, -1.42 + 1.93 * offset + r * Math.sin(a),
        side * (7.82 - (u + 32) * .062 - offset * offset + r * Math.cos(a))];
      sweep(tube, [[-33, .068, iron], [-30, .117, offset > .1 ? bronze : iron], [-26, .123, iron],
        [-25.81, .165, graphite], [-24.7, .085]], 0, tau, 5);
    }
    sweep(shell, [[-27.1, 1.26, bronze], [-26.4, 1.63, ceramic], [-23.82, 1.55, iron],
      [-20.79, .19]], -.61, 1.6, 8);
  }

  function keel(x, length, r, slope) {
    const rail = (u, w, a) => [u, -r - (u - x) * slope + w * Math.cos(a), w * Math.sin(a)];
    sweep(rail, [[x - 1.42, .21, iron], [x + .32, .85, graphite], [x + length, .72, iron],
      [x + length + 1.67, .092]], 0, tau, 6);
    for (const end of [x + 2, x + 6, x + length - 1]) {
      sweep(rail, [[end - .44, .74, graphite], [end - .11, 1.07, iron], [end + .33, 1.08, graphite],
        [end + .47, .62]], 0, tau, 6);
    }
  }

  // The stern and airlocks remain accessible behind the sensor pod.
  armor(-42, -28, 5.94, 6.43, 3);
  armor(-28, -14, 6.43, 6.29, 4);
  armor(-14, 3, 6.29, 5.84, 5);
  instrumentSpine();
  observationPod();
  for (const up of [-1, 1]) for (const fore of [-1, 1]) solarWing(up, fore);

  for (const side of [-1, 1]) {
    // A recessed circular docking hatch, with its own illuminated alignment target.
    const hatch = (z, r, a) => [-18 + r * Math.cos(a), r * Math.sin(a), side * z];
    sweep(hatch, [[7, 0, graphite], [7, .89, iron], [7.19, 1, graphite], [7.12, 1.38, iron],
      [7.32, 1.56, bronze], [7.32, 1.67, iron], [6.28, 2.45]]);
    for (let i = 0; i < 18; i++) {
      const a = i * tau / 18;
      tile(hatch, 7.28, 7.28, 1.02, 1.24, a, a + .24, i % 3 ? graphite : cabin, .71);
      tile(hatch, 7.37, 7.42, 1.4, 1.68, a, a + .11, iron);
    }
    if (side < 0) lights.push(-18.5, 1, -7.35, .19);
  }
  for (const roll of [0, Math.PI]) {
    radiator(-33, 6.55, 6.3, roll + .59);
    radiator(-13, 6.59, 8.4, roll - .47);
    radiator(-25, 6.75, 3, roll - .77);
    for (const [x, radius, length] of [[-42, 6.62, 11], [-32, 6.85, 9], [-15, 6.8, 7]]) {
      sweep(hull, [[x - 1, radius - .71, iron], [x + .6, radius + .68, ceramic], [x + length, radius + .17, iron],
        [x + length + 1, radius - 1]], roll - .14, roll + .24, 2);
      tile(hull, x + 1, x + length - .3, radius + .74, radius + .33, roll + .05, roll + .14, graphite);
      for (const delta of [0, .046]) {
        umbilical(x + .82, x + length - .14, roll + .08 + delta, radius + .83, -.46, delta ? graphite : bronze);
      }
    }
  }
  for (const side of [-1, 1]) nacelle(side);
  keel(-42, 16, 6.56, .029);
  keel(-16, 13, 6.83, -.036);
  drive(nozzle);
  wheelhouses.forEach(bridge);
  return { faces: new Float32Array(faces), lights: new Float32Array(lights) };
}
