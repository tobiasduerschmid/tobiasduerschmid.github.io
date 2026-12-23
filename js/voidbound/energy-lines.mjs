import {
  tau, mix, skin, frames, shaded, strokeEdges,
  iron, steel, brass, carbon, ceramic, energy, energyWall, warmth, warmthWall,
} from './wanderer-mesh.mjs';

// The lines that carry the power of the engines along the flank to the jump
// drive. The engines feed two lines. They meet in a first node, run on as three
// that enclose two hatches, and meet again before they go to the arches.
// Narrow lines branch off for the machines on the way.
// Each place is given along the keel and across the flank, from its upper (0)
// to its lower edge (1).
const [upper, lower] = [.62,1.15];
const [firstNode, lastNode] = [[553,.5],[745,.5]];
const lines = [
  { start:0, path:[[504,.1],[528,.1],[543,.4],firstNode] },
  { start:0, path:[[504,.9],[528,.9],[543,.6],firstNode] },
  { start:66, path:[firstNode,[567,.12],[722,.12],lastNode] },
  { start:66, path:[firstNode,lastNode] },
  { start:66, path:[firstNode,[567,.9],[722,.9],lastNode] },
  { start:112, path:[[597,.5],[604,.7],[652,.7]], narrow:true },
  { start:264, path:[lastNode,[764,.5],[776,.78],[790,.78]] },
  { start:360, path:[[852,.8],[896,.8]], narrow:true },
];
// The second node swells half a period after the first.
const nodes = [{ at:firstNode, way:62, offset:0 },{ at:lastNode, way:262, offset:.75 }];
/** Way from the engines to the feet of the fore arch, in hull units. */
const wholeWay = 410;

// Hull units for each radian around the ship.
const girth = 62;
const across = share => girth*mix(upper,lower,share);
const place = ([x,w],lift,side) => skin(x,side*w/girth,lift);
const deck = 4.6;

/** Splits a line where the hull bends, so that it lies flat on the plates. */
function follow(path) {
  const points = [path[0]];
  path.slice(1).forEach((end,i) => {
    const from = path[i], length = Math.hypot(end[0]-from[0],end[1]-from[1]);
    const shares = [1,...frames.map(([x]) => (x-from[0])/(end[0]-from[0])),
      ...Array.from({ length:Math.floor(length/18) },(_,k) => (k+1)*18/length)];
    for (const share of [...new Set(shares)].filter(s => s > 0 && s <= 1).sort((a,b) => a-b)) {
      points.push([mix(from[0],end[0],share),mix(from[1],end[1],share)]);
    }
  });
  return points;
}

/** Lays a line with the given cross section along a path: bands from the middle outwards, the same on both hands. */
function lay({ quad }, { start, path }, bands, side) {
  const points = follow(path);
  const ways = points.reduce((sum,p,i) => i ? [...sum,sum[i-1]+Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1])] : [start],[]);
  for (const [finish,[inner,low,edge],[outer,high,far]] of bands) {
    const a = strokeEdges(points,2*inner), b = strokeEdges(points,2*outer);
    for (const hand of [0,1]) {
      const corner = (rail,j,lift,share) => [...place(rail[j][hand],lift,side),ways[j],hand ? share : -share];
      for (let i=1; i<points.length; i++) {
        quad(finish,corner(a,i-1,low,edge),corner(a,i,low,edge),corner(b,i,high,far),corner(b,i-1,high,far));
      }
    }
  }
}

function channel(mesh, { start, path, narrow }, offset, side) {
  const { casting } = mesh, wide = narrow ? .62 : 1;
  // Half of the floor, the wall, the rail on top of it and its outer side.
  lay(mesh,{ start, path:path.map(([x,share]) => [x,across(share)]) },[
    [shaded(energy,offset),[0,deck+.5,0],[1.5*wide,deck+.5,1]],
    [shaded(energyWall,offset),[1.5*wide,deck+.5,1],[1.8*wide,deck+2.5,.35]],
    [steel,[1.8*wide,deck+2.5,0],[2.7*wide,deck+2.3,0]],
    [iron,[2.7*wide,deck+2.3,0],[3.5*wide,deck-.4,0]],
  ],side);
  // Clamps hold the line down. The current passes below them.
  path.slice(1).forEach((end,i) => {
    const from = path[i], [a,b] = [[from[0],across(from[1])],[end[0],across(end[1])]];
    const length = Math.hypot(b[0]-a[0],b[1]-a[1]), count = Math.floor((length-8)/30);
    const [ax,aw] = [(b[0]-a[0])/length,(b[1]-a[1])/length];
    for (let k=1; k<=count; k++) {
      const s = length*k/(count+1);
      casting(k%3 ? iron : brass,(u,v,h) => {
        const [along,over] = [s+mix(-1.2,1.2,u),wide*mix(-3.9,3.9,v)];
        return place([a[0]+along*ax-over*aw,a[1]+along*aw+over*ax],deck+1.6+h,side);
      },1.6,.12);
    }
  });
}

// Light that shines out from inside through gaps in the hull. Blue is the power
// of the engines, from the stern to the arches. Gold is the life on board, from
// the bow to the hangar. Places are along the keel and around the ship.
// Only a few, where the hull would otherwise stay dark. LIFT is how high the
// plates around a seam stand.
const seams = [
  { finish:energy, wall:energyWall, lift:9, paths:[[[604,2.09],[660,2.09],[668,2.0],[708,2.0]]] },
  { finish:energy, wall:energyWall, lift:4, paths:[[[806,.95],[806,1.15]],[[840,.95],[840,1.15]],[[914,.95],[914,1.15]],[[948,.95],[948,1.15]]] },
  // Sills of the hangar and of the cabin decks.
  { finish:warmth, wall:warmthWall, lift:9.5, paths:[[[757,1.79],[812,1.79]],[[828,1.79],[874,1.79],[880,1.84],[910,1.84]],[[930,1.79],[984,1.79]]] },
  { finish:warmth, wall:warmthWall, lift:7.5, paths:[[[1000,1.70],[1054,1.70]],[[1066,1.70],[1118,1.70]]] },
];
function seam(mesh, path, { finish, wall, lift }, offset, side) {
  // The source lies deep and reaches under both lips, so their edges cut it
  // differently from every side.
  lay(mesh,{ start:path[0][0]-480, path:path.map(([x,angle]) => [x,girth*angle]) },[
    [shaded(finish,offset),[0,lift-2,0],[2.1,lift-2,1]],
    [shaded(wall,offset),[2.1,lift-2,1],[1.15,lift+.2,.55]],
    [steel,[1.15,lift+.2,0],[2.1,lift+.6,0]],
    [iron,[2.1,lift+.6,0],[4,.2,0]],
  ],side);
}

function node({ sweep, quad }, { at:[x,share], way, offset }, side) {
  const w = across(share);
  const ring = (radius,lift,extra = []) => a => [...place([x+radius*Math.cos(a),w+radius*Math.sin(a)],deck+lift,side),...extra];
  const band = (finish,inner,outer,sides = 24) => sweep(finish,sides,a => [inner(a),outer(a)]);
  band(iron,ring(9,-.4),ring(8.4,3));
  band(steel,ring(8.4,3),ring(6.4,3.6));
  band(shaded(energyWall,offset),ring(6.4,3.6,[way,.3]),ring(5.8,1,[way,1]));
  band(shaded(energy,offset),ring(5.8,1,[way,.8]),ring(4.4,1,[way,.1]));
  band(brass,ring(4.4,1),ring(4.1,4.4));
  band(carbon,ring(4.1,4.4),ring(1.9,5));
  band(shaded(energy,offset),ring(1.9,5,[way,.2]),ring(0,5,[way,0]));
  for (let i=0; i<8; i++) {
    const [a,b] = [i*tau/8+.2,i*tau/8+.42];
    quad(brass,ring(8.7,3.4)(a),ring(5.6,4.3)(a),ring(5.6,4.3)(b),ring(8.7,3.4)(b));
  }
}

export function energyLines(mesh) {
  for (const side of [1,-1]) {
    const band = (from,to) => side > 0 ? { low:mix(upper,lower,from), high:mix(upper,lower,to) }
      : { low:-mix(upper,lower,to), high:-mix(upper,lower,from) };
    const plates = [[504,562],[564,640],[642,703],[705,776]];
    plates.forEach(([from,to],i) => mesh.panel(shaded(ceramic,.03+.05*(i%2)),{ from,to,...band(-.04,1.04),level:.3,rise:deck-.3,
      aft: i ? undefined : [.2,.14], fore: i === plates.length-1 ? [.1,.1] : undefined }));
    // A fairing covers the end of the cable race.
    mesh.panel(shaded(ceramic,.3),{ from:736,to:786,low:side > 0 ? 1.13 : -1.235,high:side > 0 ? 1.235 : -1.13,level:3,rise:11,rake:-6*side,
      fore:[.2,.4],aft:[.2,.4] });
    // The hatches that the lines make room for.
    for (const [from,to,a,b] of [[592,650,.23,.38],[672,712,.61,.79]]) {
      mesh.panel(shaded(ceramic,.5),{ from,to,...band(a,b),level:deck-.2,rise:2.2,bevel:.7,fore:[.1,.22],aft:[.1,.22] });
      for (const x of [from+5,to-8]) mesh.panel(steel,{ from:x,to:x+3,...band(a+.05,a+.08),level:deck+1.9,rise:.8,bevel:.3 });
    }
    lines.forEach((line,i) => channel(mesh,line,(i*.37)%1,side));
    for (const hub of nodes) node(mesh,hub,side);
    for (const look of seams) look.paths.forEach((path,i) => seam(mesh,path,look,(i*.37+.2)%1,side));
  }
}

// Needs takeoff, phase, time, amount and driveClock.
// WAY is the distance from the engines along the lines, OFFSET the share of a
// period by which a line runs behind its neighbours.
export const energyLight = `
const float wholeWay = ${wholeWay}.;
vec3 lineCurrent(float way, float offset) {
  float clock = phase == 0. || amount < .5 ? takeoff.clock : time;
  // One second to rise, four to fade: a swell that travels, not a flash.
  float since = fract((26.*clock-way)/160.+offset);
  float swell = smoothstep(0.,.17,since)*exp2(-4.6*since)*(1.-smoothstep(.8,1.,since));
  float engines = amount < .5 || phase == 0. ? takeoff.engines : 1.;
  // The start of the engines wakes the lines from aft to fore.
  float awake = mix(.035,1.,smoothstep(0.,.3,1.3*engines-way/wholeWay));
  float gold = phase == 2. ? smoothstep(0.,.18,1.18*lineFeed(time)-way/wholeWay) : 0.;
  vec3 tint = mix(vec3(.10,.55,1.),vec3(1.,.62,.18),gold);
  return tint*awake*(.30+1.05*swell)*(1.+.5*gold);
}

// Lamps in the cabins and corridors behind the seams. Some are dimmer. They
// drift a little, as light does that people walk through.
vec3 cabinLight(float way, float offset) {
  float drift = .88+.12*sin(way*.031+.7*time+6.283*offset);
  return vec3(1.,.56,.17)*drift*mix(.55,1.15,offset);
}

// The bright thread on the floor of a channel, seen through one pixel. SIDE is
// -1 and 1 at the walls. Far away it widens and pales, so it never sparkles.
vec3 energyThread(vec3 current, float side, float footprint) {
  float width = sqrt(.055+.36*footprint*footprint);
  float thread = .235/width*exp2(-side*side/(width*width));
  return current*(1.25*thread+.16)+vec3(.9)*dot(current,vec3(.3))*thread;
}`;
