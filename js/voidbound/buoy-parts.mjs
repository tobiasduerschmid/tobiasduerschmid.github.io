import { chance, cross, curve } from './antenna-mesh.mjs';
import { roundedRect } from './buoy-mesh.mjs';
import * as deckFinish from './rescue-geometry.mjs';

// The survey buoy and the arm that puts her into space, as rigid parts. Each part
// has its own frame, see buoy-motion.mjs. Lengths are those of the buoy, whose hub
// is 100 across. Her two cameras look along -z and her dish along +z, so one points
// at the star while the other points at the ship.

/** What only this set is made of. The numbers below 16 are the finishes of rescue-geometry.mjs. */
export const finish = {
  optical:16, infrared:17, lettering:18, livery:20, note:21,
  enamel:22, foil:23, metal:24, black:25, rubber:26, bright:27, orange:28, graphite:29, cells:30, reflector:31,
  titanium:32, sleeve:33, marking:34, print:35, engraved:36, knurled:37, amberLens:38, lampGlass:39, cloth:40,
};
const { optical, infrared, lettering, livery, note, enamel, foil, metal, black, rubber, bright, orange, graphite, cells, reflector,
  titanium, sleeve, marking, print, engraved, knurled, amberLens, lampGlass, cloth } = finish;
const { hazard } = deckFinish;

/** Where the note stands on the lid: its middle, and how wide and high it is. */
export const noteAt = [-3,15], noteSize = [56,11.2];

const tau = 2*Math.PI;
const aft = [0,0,1], fore = [0,0,-1], origin = [0,0,0];
const screws = { head:bright, washer:metal, dark:black };
const toFront = at => ({ at, right:[1,0,0], up:[0,1,0], out:fore });
const toBack = at => ({ at, right:[1,0,0], up:[0,1,0], out:aft });
const around = (count, build, first = 0) => { for (let i=0; i<count; i++) { const a = first+i*tau/count; build(Math.cos(a), Math.sin(a), i, a); } };

/** What stands on the stickers, in the picture of buoy-finish.mjs: column, row, and how many columns and rows. */
export const stickers = {
  cover:[0,0,3,2], serial:[3,0,3,2], nozzle:[0,2,3,1], grapple:[3,2,3,1], j1:[0,3,1,1], j2:[1,3,1,1], j3:[2,3,1,1], star:[3,3,1,1],
};
/** A sticker on a flat face that looks along OUT, WIDE in all. Its coordinates lie in the grid of all stickers, 6 by 4, each cell twice as wide as high. */
function sticker(shop, name, { at, up, out }, wide) {
  const [column, row, columns, rows] = stickers[name], right = cross(out, up), high = wide*rows/columns/2;
  const spot = (x, y) => at.map((v, k) => v+right[k]*x*wide+up[k]*y*high+out[k]*.05);
  shop.detail(() => shop.quad(...[[0,0],[1,0],[1,1],[0,1]].map(([u, v]) => shop.corner(spot(u-.5, v-.5), out, column+u*columns, row+(1-v)*rows, print))));
}

/** Where the lenses sit in the frame of the buoy. The first one sees light, the second one heat. */
export const lenses = [[-17,-61,-47], [17,-61,-47]];
export const lensRadius = 10.4;

// The two cameras under the hub, each in a blanket of its own.
function cameras(shop) {
  const { pouch, lathe, box, plate, screw, tube, detail, shaded } = shop;
  const [[x, y], [other]] = lenses, from = shop.mark();
  // The hub stands over them and takes the light from their tops.
  shaded(([, height]) => .35+.65*Math.min(1, Math.max(0, (-46-height)/14)), () => {
    pouch(x, y+2, -19, 28, 30, 36, foil, { seed:3 });
    box(x, y+19, -20, 22, 8, 26, graphite, .6);
    // The blanket ends at a milled flange, which carries the barrel.
    plate(roundedRect(28.4, 30.4, 3.4, 6), toFront([x, y+2, -37]), 2.2, metal, { bevel:.45 });
    detail(() => {
      for (const [dx, dy] of [[-11.9,14.9],[11.9,14.9],[-11.9,-10.9],[11.9,-10.9]]) screw([x+dx, y+dy, -39.2], fore, 1.05, screws, dx);
      for (const dx of [-11.9,11.9]) screw([x+dx, y+2, -39.2], fore, .6, screws, dx);
      // The tape that closes the blanket.
      for (const z of [-7,-30]) for (const side of [-1,1]) box(x+side*14.3, y+2, z, .5, 27, 1.5, metal, .1);
    });
  });
  // A barrel with a deep rim, so the glass lies in its shade.
  lathe([x,y,0], aft, [[-39,14.9], [-40.6,14.9,metal], [-40.6,14.1,metal], [-42.4,14.1,black], [-42.4,14.5,knurled], [-46.2,14.5,knurled],
    [-46.2,14.0,black], [-47.0,14.0,black], [-47.0,14.3,black], [-49.9,14.5,black], [-51,13.7,bright]], { sides:92, round:.16 });
  lathe([x,y,0], aft, [[-51,13.7], [-51,12.1,engraved]], { sides:92 });
  shaded(([, , z]) => .25+.6*Math.min(1, Math.max(0, (-46.5-z)/4.5)), () => lathe([x,y,0], aft, [[-51,12.1], [-50.4,11.9,black], [-50.4,11.65,black], [-49.6,11.65,black],
    [-49.6,11.4,black], [-48.8,11.4,black], [-48.8,11.15,black], [-47.4,11.1,black], [-47.4,lensRadius+.1,bright], [-46.6,lensRadius,black]], { sides:92, round:.08 }));
  // Its name stands on a plate below the lens.
  plate(roundedRect(31.4, 8.4, 1.1, 4), toFront([x, y-18.9, -47.7]), 1.6, metal, { bevel:.35 });
  plate(roundedRect(30, 7.2, .7, 4), toFront([x, y-18.9, -49.3]), .7, lettering, { bevel:.12 });
  detail(() => { for (const dx of [-14.1,14.1]) for (const dy of [-2.7,2.7]) screw([x+dx, y-18.9+dy, -50], fore, .3, screws, dx+dy); });
  for (const side of [-1,1]) box(x+side*11, y-16.6, -43, 1.6, 6, 9.4, metal, .3);
  // The second camera has the same body. Only its glass and its colours are others.
  shop.repeat(from, shop.mark(), other-x);
  for (const [i, [x, y]] of lenses.entries()) {
    lathe([x,y,0], aft, [[-46.3,14.12], [-46.9,14.12,i ? orange : bright]], { sides:92 });
    const glass = i ? infrared : optical;
    lathe([x,y,0], aft, [[-46.9,lensRadius], [-47.6,lensRadius*.8,glass], [-48.3,lensRadius*.5,glass], [-48.6,0,glass]], { sides:92, smooth:true });
    // The harness goes up into the hub.
    const s = i ? 1 : -1;
    for (const k of [0,1,2]) tube(curve([[x+s*(4+2.3*k),y+12,-6],[x+s*(4.6+2.3*k),y+14.5,1.5],[x+s*(5.4+2.2*k),y+17.4,7],[x+s*(5+2*k),y+22,14]],
      8), .85, k === 1 ? cloth : sleeve, 10);
    detail(() => box(x+s*6.8, y+15.4, 3.4, 8, 1, 2.6, metal, .2));
  }
  // The lid turns on this rod.
  tube([[-35,-86.2,-44],[35,-86.2,-44]], .9, bright, 16);
  for (const x of [-35,-1,1,35]) lathe([x,-86.2,-44], [1,0,0], [[-1.2,0], [-1.2,1.7,metal], [1.2,1.7,metal], [1.2,0,metal]], { sides:24 });
}

// Four thrusters beside the dish. Their jets go past its rim.
export const nozzles = [[-52,-52], [52,-52], [52,52], [-52,52]].map(([x, y]) => [x, y, 31]);
function thruster(shop, x, y) {
  shop.lathe([x,y,0], aft, [[3.2,0], [3.2,2.2,metal], [4.4,2.4,metal], [4.4,5.1,graphite], [14,5.4,graphite], [14,6.1,metal], [15.6,6.1,metal], [15.6,4.6,black],
    [17.4,4.1,bright]], { sides:64, round:.3 });
  // A bell that widens like a flower, blue and straw-coloured from the heat.
  const bell = Array.from({ length:10 }, (_, i) => [17.4+13.4*i/9, 3.9+3.7*(i/9)**.62, titanium]);
  shop.lathe([x,y,0], aft, bell, { sides:64, smooth:true });
  shop.lathe([x,y,0], aft, [[30.8,7.6], [31.3,7.5,bright], [31.1,7.2,bright]], { sides:64, round:.1 });
  shop.shaded(.4, () => shop.lathe([x,y,0], aft, [[31.1,7.2], [27,6.6,graphite], [22,4.4,graphite], [20,2.2,graphite], [20,0,deckFinish.drive]], { sides:48, smooth:true }));
  shop.detail(() => {
    around(6, (c, s) => shop.screw([x+3.9*c, y+3.9*s, 4.4], fore, .42, screws, 0));
    around(12, (c, s) => shop.rivet([x+5.35*c, y+5.35*s, 9], [c,s,0], .3, bright));
  });
}
function thrusters(shop) {
  const [[x0, y0]] = nozzles, from = shop.mark();
  thruster(shop, x0, y0);
  const to = shop.mark();
  for (const [x, y] of nozzles) {
    if (x !== x0 || y !== y0) shop.repeat(from, to, x-x0, y-y0);
    shop.detail(() => {
      const out = [x/73.5,y/73.5,0];
      sticker(shop, 'nozzle', { at:[x+out[0]*5.42, y+out[1]*5.42, 11.6], up:aft, out }, 5);
    });
    shop.beam([x*.64,y*.64,8], [x*.95,y*.95,9], 5, 5.6, graphite, aft, .9);
    shop.tube([[x*.62,y*.62,18],[x*.95,y*.95,12.4]], 1.1, bright, 14);
    // The line for the fuel.
    shop.tube(curve([[x*.68+2,y*.68,3],[x*.8+3,y*.8,1],[x*.94+1.5,y*.94,-.4],[x,y,1.2],[x,y,3.6]], 8), .62, bright, 10);
  }
}

// The far end of the hub: a round hatch with a grip for the arm, and ribs around it.
function hatch(shop) {
  const { lathe, box, screw, tube, detail, shaded, beam } = shop, z = -79;
  // The ring that all is screwed to.
  lathe(origin, aft, [[z,44], [z-2.2,43.4,enamel], [z-2.2,38,enamel], [z-.4,37.6,metal]], { sides:128, round:.35, flat:[enamel] });
  shaded(([x, y]) => .32+.3*Math.min(1, Math.max(0, Math.abs(Math.hypot(x, y)-31)/7)), () => {
    lathe(origin, aft, [[z+1.6,38], [z+1.6,24,graphite]], { sides:96, flat:[graphite] });
    // The harness lies in the well around the hatch.
    for (const [r, thick, kind] of [[34.6,.95,sleeve],[32.5,.8,cloth],[30.8,.95,sleeve],[28.8,.6,bright]]) {
      const way = Array.from({ length:97 }, (_, i) => { const a = i*tau/96, off = .35*Math.sin(7*a+r);
        return [(r+off)*Math.cos(a), (r+off)*Math.sin(a), z+.9+.3*Math.sin(5*a+2*r)]; });
      tube(way, thick, kind, 10);
    }
  });
  lathe(origin, aft, [[z+1,25.2], [z-3.4,25,metal], [z-4,24.4,metal], [z-4,18,enamel], [z-3.2,17.7,rubber], [z-3.2,16.9,rubber]], { sides:128, round:.3, flat:[enamel] });
  // Under the grip a disc of foil, with folds of its own.
  shop.sheet(16, 73, (i, j) => {
    const r = 16.9*(1-i/15), a = j*tau/72, x = r*Math.cos(a), y = r*Math.sin(a);
    const puff = Math.sin(Math.PI*Math.min(1, (16.9-r)/12)*.5)*.9+.25*Math.sin(.9*x+.4*y)*Math.sin(.7*y-.5*x)*Math.min(1, (16.9-r)/3);
    return [[x,y,z-3.2-puff], x, y];
  }, foil);
  around(12, (c, s, i) => {
    beam([25*c,25*s,z-1.2], [38.4*c,38.4*s,z-1.2], i%3 ? 2.2 : 5, 2.4, i%3 ? metal : orange, aft, .45);
    detail(() => {
      screw([40.7*c,40.7*s,z-2.2], fore, .95, screws, i);
      for (const off of i%3 ? [0] : [-1.3,1.3]) for (const r of [27,36.2]) screw([r*c-off*s, r*s+off*c, z-2.4], fore, .42, screws, i);
    });
  }, tau/24);
  detail(() => {
    around(36, (c, s, i) => { if (i%3) screw([40.7*c,40.7*s,z-2.2], fore, .38, screws, i); });
    around(24, (c, s, i) => screw([21.6*c,21.6*s,z-4], fore, .5, screws, i), tau/48);
  });
  lathe(origin, aft, [[z-3.4,6.2], [z-4.6,6.2,metal], [z-4.6,4.6,metal], [z-7,3.4,metal], [z-11,2.2,metal], [z-12.2,2.4,bright], [z-13,3.3,bright], [z-14.2,3.3,bright],
    [z-14.2,2.0,bright], [z-12.6,1.6,black], [z-12.6,0,black]],
    { sides:64, round:.22 });
  detail(() => around(8, (c, s) => screw([5.4*c,5.4*s,z-4.6], fore, .3, screws, 0)));
  for (const x of [-11,11]) {
    tube(curve([[x,-7.4,z-3.6],[x,-7.2,z-5.2],[x,-5.8,z-6.3],[x,0,z-6.4],[x,5.8,z-6.3],[x,7.2,z-5.2],[x,7.4,z-3.6]], 6), .95, orange, 14);
    for (const y of [-7.4,7.4]) lathe([x,y,z-3.6], fore, [[0,1.9], [.7,1.9,metal], [.7,.9,metal]], { sides:24, round:.12 });
  }
  sticker(shop, 'grapple', toFront([0,-13.2,z-4.4]), 9);
}

// The dish. Its rim is open, and behind it stand the ribs that hold it.
const bowl = Array.from({ length:12 }, (_, i) => { const r = 14+45*i/11; return [45+(r/59)**2*19-1.05, r, reflector]; });
function dish(shop) {
  const { lathe, corner, quad, beam } = shop;
  lathe(origin, aft, bowl, { sides:128, smooth:true, flat:[reflector] });
  lathe(origin, aft, [[45,14.6], [46.2,14.4,metal], [46.2,11,metal], [45.6,10.6,metal], [45.6,5,enamel], [47,4.6,metal], [47,2.4,metal], [46,2.2,black], [46,0,black]],
    { sides:96, round:.25, flat:[enamel] });
  shop.detail(() => around(16, (c, s) => shop.screw([12.7*c,12.7*s,46.2], aft, .5, screws)));
  lathe(origin, aft, [[bowl.at(-1)[0],59], [64.2,60.2,bright], [63.6,61.1,orange], [62,61.1,orange], [61.2,60,metal]], { sides:128, round:.3 });
  // The back, one skin over the ribs.
  lathe(origin, aft, [[40,14], ...bowl.slice(1).map(([z, r]) => [z-2.6*(1-(r/62)**6), r, enamel])], { sides:128, smooth:true, flat:[enamel] });
  around(24, (c, s) => {
    const at = (r, z, w) => [r*c-w*s, r*s+w*c, z], n = [0,0,1];
    // On the side of the dish a seam between two panels, behind it a rib.
    for (let i=1; i<bowl.length; i++) {
      const [z, r] = bowl[i-1], [zz, rr] = bowl[i];
      quad(...[at(r, z+.12, -.22), at(rr, zz+.12, -.22), at(rr, zz+.12, .22), at(r, z+.12, .22)].map(p => corner(p, n, 0, 0, metal)));
    }
    beam(at(15,38.8,0), at(38,48.2,0), 1, 2.4, metal, aft, .2);
    beam(at(38,48.2,0), at(58,59.2,0), 1, 1.8, metal, aft, .2);
  });
  around(3, (c, s) => {
    shop.tube([[57*c,57*s,62.6],[8.4*c,8.4*s,90]], .95, graphite, 14);
    lathe([57*c,57*s,62], [-c*.87,-s*.87,.49], [[0,1.9], [2.6,1.7,metal], [2.6,.9,metal]], { sides:24 });
  });
  lathe(origin, aft, [[88,0], [88,8.6,metal], [90,9,metal], [92,9,foil], [96,5.4,foil], [96,5.4,metal], [97.2,5.4,metal], [97.2,4.4,black], [100.6,4.4,black],
    [100.6,3.4,bright], [101.4,3.1,enamel], [102.6,2,enamel], [103,0,enamel]],
    { sides:64, round:.35 });
}

// The foil around the hub. Twelve rods hold it down, and it bulges between them.
function blanket(shop) {
  const from = -66.4, to = -16.4, marks = [0,.03,.07,.13,.21,.31,.42,.5,.58,.69,.79,.87,.93,.97,1], half = tau/24;
  for (let k=0; k<12; k++) shop.sheet(marks.length, marks.length, (i, j) => {
    const v = 2*marks[i]-1, u = 2*marks[j]-1, a = (k+.5)*tau/12+u*half, z = from+(to-from)*marks[i];
    const slack = (1-u*u)**.7*(1-v*v)**.55, wave = Math.sin(z*.21+k*2.1+3*u)*Math.sin(3.1*u+k)+.6*Math.sin(z*.43-4*u+k*1.3);
    const r = 47.1+slack*(1.7+.5*wave);
    // No two of its lengths are cut from the same place of the roll.
    return [[r*Math.cos(a), r*Math.sin(a), z], 48*a+31*chance(k), z+57*chance(k+.5)];
  }, foil);
}

function mast(shop) {
  const { box, lathe, tube, detail, screw, rivet } = shop, up = [0,1,0], at = [0,0,-19];
  box(0, 54, -19, 20, 22, 21, enamel, 1);
  detail(() => {
    for (const x of [-7.6,7.6]) for (const y of [47,62]) for (const side of [-1,1]) screw([x, y, -19+side*10.5], [0,0,side], .6, screws, x);
    for (let i=0; i<5; i++) box(-3+1.5*i, 55, -29.6, .55, 8, .5, black, .1);
  });
  sticker(shop, 'j3', toBack([0,54,-8.5]), 7);
  lathe(at, up, [[65,4.6], [66.4,4.6,metal], [66.4,2.6,metal], [69,2.3,graphite], [93,2,graphite], [118,1.7,graphite]], { sides:32 });
  for (const y of [73.5,96.5,116.4]) lathe(at, up, [[y,1.9], [y,3.5,metal], [y+3.2,3.5,metal], [y+3.2,1.9,metal]], { sides:32, round:.4 });
  tube(curve([[3,64.5,-22],[2.6,69,-21],[1.8,74,-20.8],[2.4,85,-20.9],[1.7,97,-20.7],[2.2,108,-20.7],[1.5,117,-20.4]], 8), .5, sleeve, 8);
  // A rod with an antenna at each end.
  tube([[-14,112,-19],[14,112,-19]], 1.15, orange, 16);
  for (const side of [-1,1]) {
    lathe([side*14,112,-19], [side,0,0], [[0,1.5], [1.8,1.5,metal], [2.2,.5,metal]], { sides:20 });
    lathe([side*12.6,112,-19], up, [[0,.45], [7.5,.28,bright], [7.7,0,bright]], { sides:12 });
  }
  // The lamp: a small round glass in a cage of two hoops.
  lathe(at, up, [[118,1.7], [118.6,3.4,metal], [120.2,3.4,metal], [120.6,2.9,black]], { sides:40, round:.25 });
  lathe(at, up, Array.from({ length:12 }, (_, i) => { const a = i/11*tau/4; return [121.6+3.1*Math.sin(a), 2.55*Math.cos(a), lampGlass]; }), { sides:40, smooth:true });
  lathe(at, up, [[120.4,2.55], [121.6,2.55,lampGlass]], { sides:40 });
  for (const turn of [0,1]) {
    const hoop = Array.from({ length:17 }, (_, i) => { const a = i/16*tau/2, side = 3.1*Math.cos(a);
      return [turn ? side : 0, 120.4+(i && i < 16 ? .9 : 0)+4*Math.sin(a), -19+(turn ? 0 : side)]; });
    detail(() => tube(hoop, .16, bright, 8));
  }
  // Two star trackers beside it, each with a hood.
  for (const side of [-1,1]) {
    const x = side*24;
    box(x, 39, -12, 13, 10, 22, enamel, .9);
    lathe([x,39,0], fore, [[23,3.6], [28,4.4,black], [28,3.9,black], [23.4,3,black], [23.4,0,black]], { sides:40, round:.15 });
    lathe([x,39,-1], aft, [[0,2.3], [1.1,2.3,metal], [1.1,1.7,metal], [1.5,1.5,amberLens], [2.3,.9,amberLens], [2.6,0,amberLens]], { sides:28, round:.1 });
    detail(() => { for (const z of [-20,-4]) for (const y of [36,42]) rivet([x+side*6.5,y,z], [side,0,0], .42, bright); });
    sticker(shop, 'star', { at:[x+side*6.5,39,-12], up, out:[side,0,0] }, 8);
  }
}

// The booms that carry the wings.
function booms(shop) {
  const { box, tube, detail, screw } = shop;
  for (const side of [-1,1]) {
    box(side*76, 0, -35, 65, 9.6, 10.6, graphite, 1.1);
    for (const x of [55,61,78,85]) {
      box(side*x, 0, -35, 3.4, 16.4, 17.4, metal, .7);
      detail(() => { for (const y of [-6.4,6.4]) for (const z of [-6.9,6.9]) for (const end of [-1,1]) screw([side*x+end*1.7, y, -35+z], [end,0,0], .5, screws, y); });
    }
    for (const [y, z, kind] of [[2.6,-40.9,sleeve],[.6,-41,cloth],[-1.5,-40.9,sleeve]]) tube(curve([[side*46,y*.6,-37],[side*50,y,z],[side*70,y,z-.3],[side*88,y,z],[side*96,y*1.5,-39]], 8), .85, kind, 10);
    detail(() => { for (const x of [69.5,94]) box(side*x, .5, -41.2, 1.2, 7, 1.8, bright, .2); });
  }
}

function shell(shop) {
  const { lathe, rivet, collar, tube, detail } = shop;
  // From the chamfer at the hatch to the ring before the dish.
  lathe(origin, aft, [[-79,37], [-79,44,metal], [-74,50,metal], [-73,50,metal], [-73,49.7,rubber], [-72.6,49.7,rubber], [-72.6,50,enamel], [-68,50,enamel],
    [-66.2,48.6,metal], [-66.2,46.6,metal]], { sides:128, round:.45 });
  lathe(origin, aft, [[-16.6,46.6], [-16.6,49,metal], [-15,51,metal], [-10.6,51,metal], [-10.6,51.2,orange], [-8.8,51.2,orange], [-8,50.4,orange], [-8,47,metal]],
    { sides:128, round:.4 });
  lathe(origin, aft, [[-8,46.8], [22.6,46.8,enamel], [22.6,48,metal], [27.4,48,metal], [28.4,46.8,metal], [28.4,33,graphite], [32,24,graphite], [32,22.6,metal],
    [44,22.6,foil], [44,14,metal]], { sides:128, round:.4, flat:[graphite] });
  blanket(shop);
  around(12, (c, s, i, a) => {
    tube([[48.4*c,48.4*s,-67],[48.4*c,48.4*s,-16]], 1.15, bright, 14);
    detail(() => {
      for (const z of [-63,-52,-41.5,-31,-20]) collar([48.4*c,48.4*s,z], aft, 1.75, metal);
      // The seam between two plates of the shell, with its rivets.
      shop.box(46.9*c, 46.9*s, 7.5, Math.abs(c) > .5 ? .5 : .5, .5, 29, metal, .1);
      for (let z=-5; z<21; z+=3.6) for (const off of [-.034,.034]) rivet([46.8*Math.cos(a+off),46.8*Math.sin(a+off),z], [c,s,0], .36, bright);
      const b = a+tau/24;
      if (i%3 === 1) sticker(shop, i%2 ? 'j2' : 'j1', { at:[46.95*Math.cos(b),46.95*Math.sin(b),16], up:aft, out:[Math.cos(b),Math.sin(b),0] }, 6);
    });
    lathe([42*c,42*s,0], aft, [[28.2,2], [30,2,metal], [30.6,1.2,metal], [30.6,0,bright]], { sides:20 });
  });
  detail(() => {
    // The rivets of the chamfer look the way it slants.
    around(48, (c, s) => rivet([47*c,47*s,-76.5], [c*.64,s*.64,-.77], .5, bright), tau/96);
    around(48, (c, s) => rivet([50*c,50*s,-70.3], [c,s,0], .42, bright), tau/96);
    around(36, (c, s, i) => shop.screw([51*c,51*s,-12.8], [c,s,0], .55, screws, i), tau/72);
  });
}
// The hub is made in pieces, so that no step takes long.
const hub = [shell, hatch, dish, mast, booms, cameras, thrusters];

// One of the three leaves of a solar wing, counted from the hub.
function leaf(shop, side, i) {
  const { box, lathe, screw, rivet, detail, tube } = shop, x = side*(134+i*86);
  box(x, 0, -35, 83, 135, 5, metal, .55);
  // Both sides carry cells: the one that she turns to the star, and the other for the
  // light that planets throw back. Only the leaf that lies outside while the wings are
  // folded bears her name instead.
  const named = side < 0 && i === 2;
  box(x, 0, -32, 79, 131, 1, cells, .15);
  box(x, 0, -38, 81, 133, 1, named ? livery : cells, .15);
  box(x, 0, -31.4, 1.6, 132, .8, metal, .2);
  for (const y of [-44,0,44]) box(x, y, -31.4, 80, 1.3, .8, metal, .2);
  for (const y of named ? [-65,65] : [-65.6,-22,22,65.6]) box(x, y, -38.9, 81, named ? 1.6 : 1.3, 1.2, metal, .25);
  for (const off of [-39.6,39.6]) box(x+off, 0, -38.9, 1.7, 132.4, 1.2, metal, .25);
  detail(() => {
    for (const off of [-39.6,39.6]) for (let y=-62; y<=62; y+=6.2) rivet([x+off,y,-39.5], fore, .42, bright);
    for (const end of [-1,1]) for (let y=-60; y<=60; y+=8) rivet([x+end*41.5,y,-35], [end,0,0], .5, bright);
  });
  // The hinges: a barrel between two lugs, and the cable from leaf to leaf.
  for (const y of [-56,56]) {
    const at = [x-side*42, y, -35];
    lathe(at, [0,1,0], [[-4.5,0], [-4.5,2.6,bright], [-3.9,3.9,metal], [-1.6,3.9,metal], [-1.6,3.5,orange], [1.6,3.5,orange], [1.6,3.9,metal], [3.9,3.9,metal],
      [4.5,2.6,bright], [4.5,0,bright]], { sides:40, round:.2 });
    for (const end of [-1,1]) box(at[0]+side*3.6, y+end*2.8, -35, 7, 2, 6.2, metal, .4);
    detail(() => { for (const end of [-1,1]) for (const z of [-1.7,1.7]) screw([at[0]+side*5.4, y+end*3.8, -35+z], [0,end,0], .5, screws, z); });
  }
  tube([[x-side*41.8,-49,-35],[x-side*42.6,-20,-35],[x-side*42.2,10,-35],[x-side*41.8,49,-35]], .7, sleeve, 8);
}

/** The hinge of the lid in the frame of the buoy. Its own frame starts there, and shut it stands upright. */
export const lidHinge = [0,-86.2,-53.4];
function lid(shop) {
  const { plate, box, screw, rivet, tube, detail, lathe, corner, quad } = shop;
  plate(roundedRect(72, 43, 2.6, 7), toBack([0,22,-1.1]), 2.2, enamel, { bevel:.35, closed:true });
  // Outside a blanket against the dust, held down by three straps.
  shop.pouch(0, 22, -1.3, 62, 25, 2.2, foil, { round:.9, puff:1, seed:8 });
  for (const x of [-22,0,22]) box(x, 22, -3.3, 2.6, 26, .9, metal, .3);
  for (const x of [-35,35]) box(x, 22, .9, 2, 42.4, 3.4, metal, .45);
  box(0, 42.6, .9, 70, 1.9, 3.4, orange, .45);
  // The seal that lies around the lenses when she is shut.
  const seal = roundedRect(62.5, 34.6, 3, 7).map(([x, y]) => [x, y+21.8, 1.35]);
  tube([...seal, seal[0], seal[1]], .52, rubber, 10);
  const [x, y] = noteAt, [w, h] = noteSize.map(v => v/2);
  quad(...[[-w,-h],[w,-h],[w,h],[-w,h]].map(([u, v]) => corner([x+u,y+v,1.14], aft, x+u, y+v-22, note)));
  // They stand upright for whoever looks down on the open lid.
  sticker(shop, 'cover', { at:[20.5,32.6,1.1], up:[0,-1,0], out:aft }, 15);
  sticker(shop, 'serial', { at:[-21.5,32.8,1.1], up:[0,-1,0], out:aft }, 13.5);
  detail(() => {
    for (const x of [-35,35]) for (let y=5; y<41; y+=5.8) screw([x,y,2.6], aft, .5, screws, y);
    for (let i=0; i<12; i++) rivet([-30.3+5.51*i,41,1.1], aft, .4, bright);
    for (let i=0; i<12; i++) rivet([-30.3+5.51*i,2.4,1.1], aft, .4, bright);
    for (const side of [-1,1]) {
      // The plates in which the latches catch.
      plate(roundedRect(5, 2.4, .6, 4), toBack([side*13,41,1.1]), .5, metal, { bevel:.15 });
      for (const off of [-1.6,1.6]) screw([side*13+off,41,1.6], aft, .3, screws, off);
    }
  });
  for (const x of [-27,27]) lathe([x,0,0], [1,0,0], [[-5,0], [-5,1.5,metal], [5,1.5,metal], [5,0,metal]], { sides:28, round:.2 });
  for (const y of [5.4,38.6]) quad(...[[-30,-1.6],[30,-1.6],[30,1.6],[-30,1.6]].map(([u, v]) => corner([u,y+v,-1.16], fore, u, y+v, hazard)));
}

// Half of the grip around the hub, on the side SIDE. It opens on a hinge below her.
export const gripHinge = 15; // from the middle, below the hub
export const gripBelow = -61;
function grip(shop, side) {
  const from = -1.25, to = .42;
  // The angle runs up on both sides.
  const at = (r, a, z) => [side*r*Math.cos(a), r*Math.sin(a), z], turn = a => side > 0 ? a : tau/2-a;
  const [start, end] = side > 0 ? [turn(from), turn(to)] : [turn(to), turn(from)];
  for (const z of [-3,15]) {
    shop.lathe([0,0,z], aft, [[0,52], [0,59,graphite], [7,59,graphite], [7,52,graphite]], { sides:64, from:start, to:end, round:.5 });
    shop.lathe([0,0,z], aft, [[7,52], [7,51.3,rubber], [0,51.3,rubber], [0,52,rubber]], { sides:64, from:start, to:end, round:.3 });
    // Orange clamps where the two rails are tied together.
    for (let i=0; i<12; i+=3) {
      const a = from+(to-from)*(i+.5)/12;
      shop.beam(at(51.9, a, z+3.5), at(59.5, a, z+3.5), 5.6, 7.8, orange, aft, .6);
      shop.detail(() => { for (const off of [-1.6,1.6]) for (const face of [-1,1]) shop.screw(at(55.7, a+off/55.7, z+3.5+face*3.9), [0,0,face], .6, screws, off); });
    }
  }
  for (let i=1; i<12; i+=2) shop.tube([at(56, from+(to-from)*i/12, 2), at(56, from+(to-from)*(i+1)/12, 17)], 1.2, bright, 14);
  // A pad at the end, a lamp on the way, and the lever to the hinge.
  shop.beam(at(54, to, -4), at(54, to, 23), 8, 5, rubber, [0,1,0], .8);
  shop.box(side*61.2, 4, 10, 3, 6.4, 8.4, black, .5);
  shop.plate(roundedRect(6.4, 4.4, 1.2), { at:[side*62.6,4,10], right:aft, up:[0,1,0], out:[side,0,0] }, .5, black, { bevel:.2, front:amberLens, span:[3.2,2.2] });
  shop.beam(at(56, from, 10), [side*gripHinge,gripBelow,10], 15, 7, graphite, aft, .7);
}

/** Where the arm holds the middle of the buoy: above the deck, and this far from its post. */
export const reach = 146, height = 118;

// The arm in its own frame: the post is at the origin and the buoy hangs over +z.
function arm(shop) {
  const { box, beam, lathe, plate, screw, rivet, detail, tube } = shop;
  beam([0,25,-26], [0,25,reach-6], 30, 9, graphite, [0,1,0], .6);
  beam([0,32,-18], [0,32,reach-26], 15, 6, enamel, [0,1,0], .7);
  for (const side of [-1,1]) {
    beam([side*16,25,-24], [side*16,25,reach-14], 3, 13, orange, [0,1,0], .55);
    tube([[side*8,38,4],[side*8,31,reach-34]], 1.1, bright, 14);
    detail(() => { for (let z=-20; z<reach-16; z+=6.33) for (const y of [20.2,29.8]) rivet([side*17.5,y,z], [side,0,0], .42, bright); });
  }
  for (let z=6; z<reach-26; z+=19) box(0, 30.4, z, 33, 2.6, 2.6, metal, .4);
  for (const side of [-1,1]) for (let z=10; z<reach-20; z+=19) {
    // A lamp with round ends in a frame.
    const frame = { right:aft, up:[0,1,0], out:[side,0,0] };
    plate(roundedRect(8.2, 4, 1.7), { at:[side*17.4,26.4,z], ...frame }, .8, black, { bevel:.25 });
    plate(roundedRect(6.2, 2.3, 1.1), { at:[side*18.1,26.4,z], ...frame }, .35, black, { bevel:.1, front:amberLens, span:[3.1,1.15] });
  }
  box(0, 31, -20, 38, 21, 20, graphite, 1.2);
  detail(() => { for (const x of [-16,16]) for (const y of [23.5,38.5]) for (const z of [-27,-13]) screw([Math.sign(x)*19,y,z], [Math.sign(x),0,0], .8, screws, z); });
  box(0, 31, -31, 26, 12, 3, hazard, .3);
  lathe([0,31,0], aft, [[-32,5], [-36,4.4,metal], [-37,3.4,metal], [-37,0,black]], { sides:40, round:.4 });
}

// The saddle at the end of the arm. It stands in the frame of the buoy, because the
// grip has to fit her.
function saddle(shop) {
  const foot = 30-height, { beam, lathe, box, detail, screw, tube } = shop;
  beam([0,foot,10], [0,gripBelow-2,10], 24, 17, graphite, aft, .9);
  for (const side of [-1,1]) {
    beam([side*13,foot,10], [side*17,gripBelow-3,10], 4, 21, enamel, aft, .7);
    lathe([side*gripHinge,gripBelow,0], aft, [[-2,0], [-2,2.2,bright], [-1.4,5.6,metal], [0,5.8,metal], [20,5.8,graphite], [21.4,5.6,metal], [22,2.2,bright],
      [22,0,bright]], { sides:48, round:.3 });
    detail(() => {
      around(6, (c, s) => { for (const [z, way] of [[-1.7,fore],[21.7,aft]]) screw([side*gripHinge+4.1*c, gripBelow+4.1*s, z], way, .42, screws, 0); });
      for (const y of [-81,-70]) for (const z of [3,17]) screw([side*(16.4+(y+88)*.16),y,z], [side,-.16,0], .7, screws, z);
    });
    tube(curve([[side*7,foot+4,-.5],[side*8,-79,1],[side*6.4,-71,.6],[side*9,gripBelow-4,1]], 8), .8, side > 0 ? sleeve : cloth, 10);
  }
  box(0, foot+1, 10, 44, 7, 34, enamel, .9);
  box(0, gripBelow-1, 10, 26, 6, 19, orange, .7);
  // The spring that pushes her off.
  tube(Array.from({ length:97 }, (_, i) => { const a = i/16*tau; return [3*Math.cos(a), gripBelow+5+3*Math.sin(a), 4.4+11.2*i/96]; }), .42, bright, 8);
}

/** Where the post of the arm stands on the deck. */
export const post = [-104,0,186];
function turntable(shop) {
  const { lathe, screw, detail, tube } = shop, up = [0,1,0];
  lathe(origin, up, [[0,36], [5.4,36,graphite], [6.4,34.6,metal], [6.4,33.4,metal], [6.8,33,hazard], [6.8,27,hazard], [6.8,26,metal], [14.6,26,enamel], [15.4,24,metal],
    [20,22,black], [20,0,graphite]],
    { sides:128, round:.4, flat:[hazard,graphite] });
  detail(() => {
    around(20, (c, s, i) => screw([30.2*c,6.8,30.2*s], up, i%2 ? .8 : 1.3, screws, i));
    around(40, (c, s) => shop.rivet([36*c,2.8,36*s], [c,0,s], .5, bright));
  });
  // The hoses that turn with it end at the deck.
  for (const k of [0,1]) tube(curve([[24+2*k,13,-9-3*k],[29+2*k,12,-11-3*k],[35+2*k,7,-13-3*k],[42+2*k,1.6,-17-3*k],[57,1.7,-24.5-3*k]], 8), 1, k ? cloth : sleeve, 12);
  shop.plate(roundedRect(15, 11, 2), { at:[62,0,-26], right:[1,0,0], up:aft, out:up }, 3.4, graphite, { bevel:.6 });
  detail(() => { for (const x of [-5.6,5.6]) for (const z of [-3.6,3.6]) screw([62+x,3.4,-26+z], up, .7, screws, x); });
}

/** The deck of the pods, moved so that its outer end lies this far out. */
export const deckEnd = 238, deckShift = deckEnd+237;

// The mouth of the hangar: two posts and a beam with lamps, behind which the deck
// runs into the ship.
function portal(shop) {
  const { steel, ceramic, seal, chrome, amber, white } = deckFinish, { box, beam } = shop, z = -92;
  for (const side of [-1,1]) {
    const x = 8+side*158;
    box(x, 96, z, 34, 212, 46, steel);
    box(x-side*15, 96, z+12, 5, 212, 30, ceramic);
    box(x-side*18, 96, z+27, 2.4, 206, 3, hazard);
    for (let y=16; y<196; y+=23) {
      box(x-side*18.4, y, z+6, 1.6, 11, 5, amber);
      box(x-side*8, y+9, z+24, 18, 3, 3, chrome);
    }
    beam([x-side*10,150,z+4], [x-side*62,199,z+4], 9, 12, orange, aft);
    box(x-side*3, -4, z, 52, 16, 60, seal);
  }
  box(8, 207, z, 350, 26, 50, steel);
  box(8, 193, z+14, 300, 4, 20, ceramic);
  for (let i=-5; i<=5; i++) box(8+27*i, 190, z+16, 14, 1.8, 6, i%2 ? amber : white);
}

// The deck comes from the hangar of the pods. What lies flat on it is paint here.
function deck(shop) {
  const flat = deckFinish.rescueDeck(), { ceramic, chrome, orange:painted } = deckFinish;
  for (let i=0; i<flat.length; i+=12) {
    const points = [0,4,8].map(k => [flat[i+k], flat[i+k+1], flat[i+k+2]+deckShift]), kind = flat[i+3];
    const lies = Math.max(...points.map(p => p[1])) < .34;
    shop.face(points, lies && (kind === ceramic || kind === chrome) ? marking : kind === painted ? orange : kind);
  }
  portal(shop);
}

/** The pieces that everything is made of, as the name of a part and a function that builds some of it in a workshop. Those of a part follow each other. */
export function launchSet() {
  const pieces = [['deck', deck], ['turntable', turntable], ['arm', arm], ['saddle', saddle], ['left', shop => grip(shop, -1)], ['right', shop => grip(shop, 1)],
    ...hub.map(build => ['hub', build]), ['lid', lid]];
  // The leaves of a wing are the same but for their place, and but for the one with her name.
  for (const side of [-1,1]) {
    let from, to;
    for (let i=0; i<3; i++) pieces.push([`leaf${side > 0 ? 'R' : 'L'}${i}`, shop => {
      if (i && (side > 0 || i < 2)) return shop.repeat(from, to, side*i*86);
      from = shop.mark();
      leaf(shop, side, i);
      to = shop.mark();
    }]);
  }
  return pieces;
}
