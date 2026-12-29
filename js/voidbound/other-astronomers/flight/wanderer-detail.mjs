import {
  tau, mix, skin, unit, shaded, frames,
  iron, steel, brass, silver, cavity, carbon, weathered, lamp, windows,
  ceramic, foil, tempered,
} from './wanderer-mesh.mjs';
import { nozzles as engines, bellScale } from '../../wanderer-fit.mjs';

// What one finds on her when she passes close by: rows of small windows, hatches, ladders and rails for
// people, aerials and pipes in their recesses.
// Detail stands in groups, and between the groups her large plates stay calm.
const luck = n => Math.abs(Math.sin(n*12.9898+4.1)*43758.5453)%1;

/** A strip of small windows on a plate, one unit of the light for each pane, with a sill and a lintel. */
function windowLine({ quad, plate }, from, to, angle, side, lift, pane = 1.7, high = .021) {
  const a = side*angle, b = side*(angle+high), stops = [from, ...frames.map(([x]) => x).filter(x => x > from && x < to), to], seed = Math.floor(from*3.7+angle*91);
  stops.slice(1).forEach((end, i) => {
    const start = stops[i], u = seed+(start-from)/pane, v = seed+(end-from)/pane;
    quad(windows, [...skin(start, a, lift), u, 1], [...skin(end, a, lift), v, 1], [...skin(end, b, lift), v, 0], [...skin(start, b, lift), u, 0]);
  });
  const [low, top] = side > 0 ? [angle-.012, angle-.003] : [-(angle-.003), -(angle-.012)], [under, over] = side > 0 ? [angle+high+.003, angle+high+.011] : [-(angle+high+.011), -(angle+high+.003)];
  plate(steel, from-1.5, to+1.5, low, top, lift-.4, 1.1);
  plate(iron, from-1.5, to+1.5, under, over, lift-.4, .9);
}

/** Decks where people live, as long broken rows. */
function portholes(mesh) {
  for (const side of [1, -1]) {
    for (const [from, to, angle, lift, pane] of [
      [791, 812, .845, 7.0], [815, 833, .845, 7.0], [917, 938, .845, 7.0], [944, 965, .845, 7.0], [971, 1007, .845, 7.0], [917, 931, .795, 7.0], [979, 1003, .795, 7.0],
      [753, 781, 2.255, 5.9], [786, 814, 2.255, 5.9], [823, 846, 2.255, 5.9], [853, 881, 2.255, 5.9], [892, 938, 2.255, 5.9], [948, 976, 2.255, 5.9], [981, 1001, 2.255, 5.9],
      [765, 781, 2.315, 5.9], [823, 838, 2.315, 5.9], [901, 922, 2.315, 5.9], [1127, 1168, 1.035, 4.8, 1.5], [1134, 1156, .965, 4.8, 1.5], [1146, 1192, 1.62, 4.1, 1.5],
    ]) windowLine(mesh, from, to, angle, side, lift, pane);
  }
}

/** A round hatch for a boat: a collar, a ring of latches and a door of six leaves. */
function hatch({ lathe, casting, quad }, x, angle, lift, size, lit) {
  const at = skin(x, angle, lift), out = unit(skin(x, angle, lift+10).map((v, i) => v-at[i]));
  lathe(at, out, [[-4,1.34*size],[.4,1.34*size,iron],[1.4,1.26*size,steel],[1.4,1.10*size,shaded(ceramic,.45)],[2.3,1.06*size,steel],[2.3,.94*size,brass],[.6,.90*size,cavity],[.6,.80*size,iron],[1.1,.78*size,steel],[1.1,.10*size,shaded(ceramic,.28)],[1.7,.09*size,brass],[1.7,0,brass]], 40);
  const across = unit([out[1]*1-out[2]*0, -out[0], 0]), up = [out[1]*across[2]-out[2]*across[1], out[2]*across[0]-out[0]*across[2], out[0]*across[1]-out[1]*across[0]];
  const point = (r, a, h) => at.map((v, i) => v+out[i]*h+r*(Math.cos(a)*across[i]+Math.sin(a)*up[i]));
  for (let i = 0; i < 6; i++) {
    const a = i*tau/6+.2;
    casting(steel, (u, v, h) => point(mix(.10, .78, u)*size, a+mix(-.02, .02, v)/mix(.2, 1, u), 1.1+h), .5, .1);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i+.5)*tau/12;
    casting(i%3 ? iron : brass, (u, v, h) => point(mix(1.00, 1.22, u)*size, a+mix(-.07, .07, v), 1.6+h), 1.7, .16, steel);
    if (lit && i%3 === 1) quad(lamp, point(1.12*size, a+.16, 1.7), point(1.18*size, a+.16, 1.7), point(1.18*size, a+.24, 1.7), point(1.12*size, a+.24, 1.7));
  }
}
function hatches(mesh) {
  hatch(mesh, 1127, 1.40, 3, 4.6, true);
  for (const side of [1, -1]) { hatch(mesh, 725, side*2.42, 8, 7.5, false); hatch(mesh, 1022, side*2.0, 3, 6, true); }
}

/** Rails, ladders and lamp posts on the upper deck. They say how large everything else is. */
function walkways({ pipe, quad, casting, plate }) {
  for (const side of [1, -1]) {
    for (const [from, to, angle, lift] of [[792, 834, .47, 7.2], [916, 1006, .47, 7.2], [508, 596, .36, 6.2]]) {
      const rail = [], low = [];
      for (let x = from; x <= to; x += 6) { rail.push(skin(x, side*angle, lift+4.2)); low.push(skin(x, side*angle, lift+2.2)); pipe(steel, .16, [skin(x, side*angle, lift-.6), skin(x, side*angle, lift+4.2)], 3); }
      pipe(silver, .20, rail, 4); pipe(steel, .13, low, 3);
    }
    // Ladders down the flank.
    for (const [x, from, to, lift] of [[789.5, .96, 1.16, 6], [967, .95, 1.16, 6], [1118, .5, .78, 5]]) {
      for (const dx of [-.9, .9]) pipe(steel, .16, [skin(x+dx, side*from, lift), skin(x+dx, side*to, lift)], 3);
      for (let k = 0; k < 9; k++) { const a = side*mix(from, to, (k+.5)/9); pipe(steel, .11, [skin(x-.9, a, lift), skin(x+.9, a, lift)], 3); }
    }
    // Small lamps along the edge of the deck.
    for (let x = 796; x < 1004; x += 26) if (x < 834 || x > 918) { const at = skin(x, side*.955, 6.6); quad(lamp, at, skin(x+1.1, side*.955, 6.6), skin(x+1.1, side*.965, 6.6), skin(x, side*.965, 6.6)); }
  }
  // Boxes and winches in three groups on the spine.
  for (const [x0, count] of [[806, 5], [890, 4], [1022, 4]]) for (let i = 0; i < count; i++) {
    const x = x0+i*7.5, wide = mix(.05, .13, luck(x));
    plate(i%2 ? iron : weathered, x, x+mix(3, 6, luck(x+3)), -wide, wide*mix(.4, 1, luck(x+7)), 1, mix(2.5, 6, luck(x+1)), 0, steel);
    if (i%2) casting(brass, (u, v, h) => skin(x+1+1.6*u, mix(-.02, .02, v), 7+h), .8, .1);
  }
}

/** Aerials: whips in pairs, a rake of short ones, and radomes. */
function aerials({ pipe, lathe, casting }) {
  const whip = (x, angle, lift, long, lean = 0) => {
    const foot = skin(x, angle, lift), tip = skin(x-lean, angle, lift+long);
    lathe(foot, tip.map((v, i) => v-foot[i]), [[-1,0],[-1,1.1,iron],[1.2,.9,brass],[1.6,.34,steel],[long*.55,.24,silver],[long,.07,silver]], 6);
  };
  for (const side of [1, -1]) {
    whip(1140, side*.42, 4, 30, 9); whip(1146, side*.46, 4, 21, 7); whip(1186, side*.34, 2, 24, 8);
    whip(1010, side*2.66, 4, 26, 12); whip(1016, side*2.72, 4, 18, 9); whip(818, side*2.72, 4, 30, 14);
    for (let i = 0; i < 6; i++) whip(1052+i*3.4, side*2.52, 3, 7+2.5*Math.sin(i*1.4+1), 2);
  }
  for (const [x, angle, size] of [[1160, 0, 4.2], [900, .20, 3.4], [902, -.24, 2.6], [1064, 2.9, 4.4]]) {
    const at = skin(x, angle, 1), out = skin(x, angle, 11).map((v, i) => v-at[i]);
    lathe(at, out, [[0,size*1.15],[2,size*1.1,iron],[2.2,size,brass],...[0,1,2,3,4,5].map(k => [2.2+size*Math.sin(k*.3142), Math.max(0, size*Math.cos(k*.3142)), shaded(ceramic,.85)])], 20);
  }
  // A frame of loops, for the waves that are longer than she is wide.
  for (const side of [1, -1]) for (let i = 0; i < 4; i++) {
    const x = 1084+i*11;
    pipe(steel, .28, [skin(x, side*2.36, 3), skin(x, side*2.36, 11), skin(x+7, side*2.36, 11), skin(x+7, side*2.36, 3)], 4);
  }
  casting(iron, (u, v, h) => skin(mix(1082, 1126, u), mix(2.30, 2.42, v), 3+h), 1.2, .04, steel);
}

/** Pipes in the recesses on her side, in bundles with clamps. They carry what the tanks at the stern hold to the bow. */
function pipework({ conduit, plate, lathe }) {
  for (const side of [1, -1]) {
    for (const [from, to, angle, lift, ids] of [
      [1000, 1118, 1.80, 1.4, [steel, brass, iron]], [748, 1000, 2.165, 1.5, [iron, steel, steel, brass]], [1128, 1206, 2.05, .8, [steel, iron]],
    ]) {
      const inside = frames.map(([x]) => x).filter(x => x > from+6 && x < to-6);
      ids.forEach((id, i) => { const a = side*(angle+i*.021); conduit(id, i%2 ? .62 : .84, [[from, a, -.6], [from+4, a, lift], ...inside.map(x => [x, a, lift]), [to-4, a, lift], [to, a, -.6]]); });
      const [low, high] = side > 0 ? [angle-.02, angle+ids.length*.021] : [-(angle+ids.length*.021), -(angle-.02)];
      for (let x = from+11; x < to-8; x += 19) plate(iron, x, x+1.6, low, high, lift-1.2, 2.3, 0, steel);
    }
  }
  // Spheres of helium under the shoulder of the drive.
  for (const side of [1, -1]) for (let i = 0; i < 3; i++) {
    const at = skin(1100+i*9.4, side*1.92, 1), out = skin(1100+i*9.4, side*1.92, 11).map((v, k) => v-at[k]);
    lathe(at, out, [0,1,2,3,4,5].map(k => [3.6*Math.sin(k*.3142), Math.max(0, 3.6*Math.cos(k*.3142)), i%2 ? shaded(foil,.4) : silver]), 14);
  }
}

function engineCare({ pipe, casting }) {
  engines.forEach(([x, y, z], n) => {
    const at = (dx, r, a) => [x+dx, y-bellScale*r*Math.cos(a), z+bellScale*r*Math.sin(a)];
    for (let j = 0; j < 30; j++) {
      const a = (j+.5)*tau/30;
      if (j%5 < 3) casting(j%5 === 1 ? shaded(tempered,.35) : steel, (u, v, h) => at(mix(66, 84, u), 37.4+h, a+mix(-.012, .012, v)), 2.6, .06, iron);
      if (j%6 === 5) pipe(j%12 === 5 ? brass : steel, .55, [at(20, 30.6, a), at(26, 33.6, a), at(44, 34.6, a), at(56, 36.8, a+.03), at(86, 38.6, a+.03), at(96, 37, a+.03)], 5);
    }
    for (let j = 0; j < 8; j++) { const a = j*tau/8+.2+n; pipe(silver, .3, [at(-5, 28.8, a), at(2, 31.2, a), at(16, 31.6, a), at(22, 29, a)], 4); }
  });
}

/** The design for buildShip of wanderer-geometry.mjs with all of this. Her lights are small lamps and rooms behind glass. */
export const closeDesign = {
  // Two rows of tall panes, each with its own room behind it.
  bayWindows({ quad, plate }, start, end) {
    for (const [low, seed] of [[1.340, start*3], [1.383, start*5]]) {
      quad(windows, [...skin(start, low, 7.2), seed, 1], [...skin(end-1, low, 7.2), seed+(end-1-start)/2.3, 1],
        [...skin(end-1, low+.034, 7.2), seed+(end-1-start)/2.3, 0], [...skin(start, low+.034, 7.2), seed, 0]);
    }
    plate(steel, start-1, end, 1.3755, 1.3815, 6.6, 1.1);
  },
  portDoor: [[8,10.6,cavity],[5,10.2,iron],[5.6,9.4,steel],[5.2,7.6,lamp],[5.9,7.3,brass],[5.9,2.2,shaded(ceramic,.3)],[6.6,1.9,brass],[6.6,0,steel]],
  portLight({ sweep, casting }, port, i, a) {
    if (i%2 === 0) sweep(lamp, 4, t => [port([8.3,10.9], t), port([8.3,12.5], t)], a+.06, a+.42);
    casting(iron, (u, v, h) => port([5.6+h, mix(2.4, 7.2, u)], a+mix(-.03, .03, v)/mix(.35, 1, u)), .7, .08, steel);
  },
  cableRace: [[carbon,-5.4,5.4,10.3],[steel,-4.4,-2.6,11.0],[steel,-1.8,0,11.2],[shaded(ceramic,.25),.8,4.4,10.9],[brass,-8,-5.6,10.7],[brass,5.6,8,10.7]],
  saddleLight: [[steel,1.318,1.362,3.6],[lamp,1.337,1.342,4]],
  bowStrip({ plate }, x, side, lift) {
    for (let k = 0; k < 8; k++) plate(k%4 === 1 ? brass : steel, x+13+k*6.1, x+17.4+k*6.1, .785*side, .843*side, lift-1.2, 1.2, 1);
  },
  fittings(mesh) {
    for (const add of [portholes, hatches, walkways, aerials, pipework, engineCare]) add(mesh);
  },
};
