import { chance, eddy, windAt } from './hill-wind.mjs';
import { headPoint, placed, stanceAt, trunkPoint } from './hill-stance.mjs';

// The locks of her ponytail in the wind. Each lock is a chain that cannot
// stretch, held by the tie, pulled down by its weight and carried along by
// the air. A simulation remembers, but a film must show the same picture
// wherever one seeks. Wind and weight wipe out within seconds how a lock
// once started. So time is cut into stretches. Each has a simulation of its
// own that starts early enough, and one passes into the next.

// A pixel of the painting is 2.2 mm of a girl of ten.
const gravity = 4460;
const gale = 2900;              // speed of the air at a wind of 1
export const joints = 14;       // points of a lock, the first in the tie
const links = joints-1, size = joints*3;
const stepsPerSecond = 120, stepsPerAir = 2, dt = 1/stepsPerSecond;
// The first stretch holds the whole shot.
const stretch = 12, firstStretch = -2, warmUp = 3.5, early = 3, passage = .5;

const mix = (a,b,t) => a+(b-a)*t;
const clamp = x => Math.max(0,Math.min(1,x));
const smooth = (from,to,x) => { const u = clamp((x-from)/(to-from)); return u*u*(3-2*u); };
const normal = v => { const n = Math.hypot(...v); return v.map(c => c/n); };
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

// The tie, and the way her hair leaves it.
export const tieAt = [1049.6,292];
const tie = placed(tieAt,26);
export const leaves = normal([.69,.69,.20]);
const across = normal(cross(leaves,[0,0,1]));
const deep = cross(leaves,across);
const thickness = 3.5;          // radius of the hair in the tie

// A few thick locks carry the weight and hang. Thin ones stream and flutter.
// AIR is how hard the wind pulls at a lock for its weight.
const drawAir = kind => 1.75*Math.exp(1.05*kind**1.5+1.75*Math.max(0,kind-.86)*7);

export function plantLocks(count) {
  return Array.from({ length:count },(_,n) => {
    const vary = k => chance(n,100+k);
    const angle = n*2.39996+.6*vary(0), radius = Math.sqrt((n+.5)/count);
    const u = radius*Math.cos(angle), v = radius*Math.sin(angle);
    const outward = across.map((a,k) => u*a+v*deep[k]);
    // Hair from the upper side of the tie is the first that the wind lifts.
    const kind = clamp(.62*vary(1)+.44*(.5-.5*u)), light = drawAir(kind);
    // The very lightest is a wisp. It lies with the others until a gust
    // takes it, and falls back in a curve.
    const wisp = light > 6, air = wisp ? 3.1 : light;
    return {
      root:outward.map(c => thickness*c), aim:normal(leaves.map((a,k) => a+.22*outward[k])),
      seat:[u,v], air, length:mix(100,144,vary(3)),
      // From here on a lock is thin, stands clear of the others and gives way.
      parts:wisp ? .5 : mix(mix(.68,.52,clamp((air-1.9)/1.6)),.94,vary(6)),
      // Its natural shape: a wave, and an end that curls, mostly upwards.
      wave:wisp ? .55 : mix(.18,.50,vary(7)), turns:mix(.9,1.6,vary(8)), phase:6.2832*vary(9),
      curl:mix(-.22,.55,vary(4)), curlDeep:.3*(vary(5)-.5),
      weight:wisp ? .05 : .24+3.2*vary(10)**3.4*mix(1.25,.2,kind), wisp,
    };
  });
}

// What the hair cannot enter: head, neck, hood, back and right arm, as
// ellipsoids. The head turns on the neck, the others move with the trunk.
export const solids = [
  { middle:[1018,270], depth:0, radii:[43,41,43], head:true },
  { middle:[1011,318], depth:2, radii:[38,22,36] },
  { middle:[1008,352], depth:6, radii:[60,35,46] },
  { middle:[1050,392], depth:2, radii:[40,38,42] },
  { middle:[1079,424], depth:-2, radii:[21,60,26] },
].map(solid => ({ ...solid, place:placed(solid.middle,solid.depth) }));

// Where the tie is and how it is turned, as three columns.
function tiePose(stance) {
  const held = point => headPoint(point,tieAt[1],stance), root = held(tie);
  const columns = [0,1,2].map(k => held(tie.map((c,i) => c+(i === k))).map((c,i) => c-root[i]));
  return { root,columns };
}

// Her head and body keep the wind off. Out to the right of them it blows
// freely, so a lock that hangs steeply near the tie flies at its end.
function exposure(x, y) {
  const edge = mix(tie[0]-4,238,smooth(-160,-92,y));
  return .12+1.14*smooth(edge+4,edge+88,x);
}

// The air around the ponytail on a coarse grid. Eddies are larger than its
// cells. They drift off to the right more slowly than the wind itself.
const cell = 30, columns = 7, rows = 9, west = tie[0]-20, north = tie[1]-70;
const open = Float64Array.from({ length:columns*rows },(_,i) => exposure(west+i%columns*cell,north+(i/columns|0)*cell));
function stirAir(time, field) {
  for (let i = 0; i < columns; i++) {
    const x = i*cell, wind = gale*(.28+.26*windAt(time-x/1700)), wide = time-x/620, near = time-x/230;
    for (let j = 0; j < rows; j++) {
      const y = j*cell, o = (j*columns+i)*3, free = open[j*columns+i];
      const speed = wind*free, unrest = speed*(1.25-.45*free)+120;
      field[o] = speed+unrest*(.24*eddy(.95*wide,y/90,1)+.24*eddy(2.7*near,y/44,2));
      field[o+1] = -(.13*free-.02)*speed+unrest*(.24*eddy(1.1*wide,y/95+7,3)+.38*eddy(2.9*near,y/40,4));
      field[o+2] = .12*speed+unrest*(.26*eddy(.9*wide,y/85+3,5)+.32*eddy(2.6*near,y/42,6));
    }
  }
}
function feelAir(field, places, felt) {
  for (let o = 0; o < places.length; o += 3) {
    const u = Math.max(0,Math.min(columns-1.001,(places[o]-west)/cell)), v = Math.max(0,Math.min(rows-1.001,(places[o+1]-north)/cell));
    const i = u|0, j = v|0, s = u-i, t = v-j, a = (j*columns+i)*3, b = a+columns*3;
    const p = (1-s)*(1-t), q = s*(1-t), r = (1-s)*t, w = s*t;
    for (let k = 0; k < 3; k++) felt[o+k] = p*field[a+k]+q*field[a+3+k]+r*field[b+k]+w*field[b+3+k];
  }
}

// One simulation from the step FIRST onwards.
function simulation(locks, first) {
  const count = locks.length;
  const now = new Float64Array(count*size), before = new Float64Array(count*size), speed = new Float64Array(count*size);
  const felt = new Float64Array(count*size), field = new Float64Array(columns*rows*3);
  const link = Float64Array.from(locks,({ length }) => length/links);
  // Per lock: its place in the tie and the way it leaves.
  const roots = new Float64Array(count*3), aims = new Float64Array(count*3);
  const seats = Float64Array.from(locks.flatMap(({ root }) => root)), ways = Float64Array.from(locks.flatMap(({ aim }) => aim));
  // Per joint: how hard the air pulls at it, and how far the lock bends there
  // by itself, upwards and towards the viewer.
  const grips = new Float64Array(count*joints), bendUp = new Float64Array(count*joints), bendDeep = new Float64Array(count*joints);
  locks.forEach(({ air,parts,wave,turns,phase,curl,curlDeep },n) => {
    for (let j = 0; j < joints; j++) {
      const t = j/links, i = n*joints+j, end = smooth(.5,1,t);
      grips[i] = air*(.8+6.4*smooth(parts-.16,parts+.38,t)**1.4);
      bendUp[i] = wave*Math.sin(6.2832*turns*t+phase)+curl*end;
      bendDeep[i] = .6*wave*Math.sin(5.1*turns*t+2.3*phase)+curlDeep*end;
    }
  });
  // Near the tie the locks lie against each other as one body.
  const heavy = locks.reduce((sum,{ weight }) => sum+weight,0), shares = Float64Array.from(locks,({ weight }) => weight/heavy);
  const middle = new Float64Array(joints*3);
  const bond = new Float64Array(count*joints);
  locks.forEach(({ parts },n) => {
    for (let j = 0; j < joints; j++) bond[n*joints+j] = 260*(1-smooth(parts-.22,parts+.14,j/links))+(parts > .1 ? 16*(1-j/links) : 0);
  });
  const girth = Float64Array.from({ length:joints },(_,j) => mix(thickness,13,smooth(0,.45,j/links)));
  const walls = new Float64Array(solids.length*6);
  let step = first;

  function takePose() {
    const stance = stanceAt(step*dt), { root,columns:[a,b,c] } = tiePose(stance);
    for (let k = 0; k < 3; k++) {
      const p = root[k], x = a[k], y = b[k], z = c[k];
      for (let o = 0; o < count*3; o += 3) {
        roots[o+k] = p+seats[o]*x+seats[o+1]*y+seats[o+2]*z;
        aims[o+k] = ways[o]*x+ways[o+1]*y+ways[o+2]*z;
      }
    }
    solids.forEach(({ place,middle,radii,head },i) => {
      const at = head ? headPoint(place,middle[1],stance) : trunkPoint(place,middle[1],stance);
      for (let k = 0; k < 3; k++) {
        walls[i*6+k] = at[k];
        walls[i*6+3+k] = 1/(radii[k]+skin);
      }
    });
  }

  function start() {
    takePose();
    for (let n = 0; n < count; n++) {
      let p = roots.slice(n*3,n*3+3), way = aims.slice(n*3,n*3+3);
      for (let j = 0; j < joints; j++) {
        now.set(p,n*size+j*3);
        way = normal([way[0],way[1]+.05,way[2]]);
        p = p.map((c,k) => c+way[k]*link[n]);
      }
    }
    before.set(now);
  }

  function findMiddle() {
    middle.fill(0);
    for (let n = 0; n < count; n++) for (let o = 0; o < size; o++) middle[o] += now[n*size+o]*shares[n];
  }

  // Where a lock lies across the body of the ponytail.
  const spread = Float64Array.from(locks.flatMap(({ seat }) => seat));
  const [acrossX,acrossY,acrossZ] = across, [deepX,deepY,deepZ] = deep;
  function fly(n) {
    const base = n*size, unit = 1/link[n], u = spread[2*n], v = spread[2*n+1];
    let px = now[base], py = now[base+1], pz = now[base+2];
    for (let j = 1; j < joints; j++) {
      const o = base+j*3, x = now[o], y = now[o+1], z = now[o+2], grip = grips[n*joints+j];
      const tx = (x-px)*unit, ty = (y-py)*unit, tz = (z-pz)*unit;
      const rx = felt[o]-speed[o], ry = felt[o+1]-speed[o+1], rz = felt[o+2]-speed[o+2];
      // The air slips along a lock more easily than across it.
      const slip = -.62*grip*(rx*tx+ry*ty+rz*tz), share = dt*dt/(1+dt*grip);
      before[o] = px = x; before[o+1] = py = y; before[o+2] = pz = z;
      const m = j*3, hold = bond[n*joints+j], wide = girth[j];
      now[o] = x+speed[o]*dt+share*(grip*rx+slip*tx+hold*(middle[m]+wide*(u*acrossX+v*deepX)-x));
      now[o+1] = y+speed[o+1]*dt+share*(gravity+grip*ry+slip*ty+hold*(middle[m+1]+wide*(u*acrossY+v*deepY)-y));
      now[o+2] = z+speed[o+2]*dt+share*(grip*rz+slip*tz+hold*(middle[m+2]+wide*(u*acrossZ+v*deepZ)-z));
    }
  }

  const stiffness = Float64Array.from({ length:joints },(_,j) => mix(.34,.30,j/links));
  function hold(n) {
    const base = n*size, l = link[n];
    for (let k = 0; k < 3; k++) {
      const at = roots[n*3+k], aim = l*aims[n*3+k];
      now[base+k] = before[base+k] = at;
      now[base+3+k] = mix(now[base+3+k],at+aim,.5);
      now[base+6+k] = mix(now[base+6+k],now[base+3+k]+aim,.06);
    }
    for (let j = 1, o = base+3; j < links; j++, o += 3) {
      // Up is across the lock in the picture, as it hangs now.
      const wx = now[o+3]-now[o-3], wy = now[o+4]-now[o-2], turn = l*bendUp[n*joints+j]/Math.sqrt(wx*wx+wy*wy+1e-6);
      const s = stiffness[j];
      const ex = s*(now[o-3]-2*now[o]+now[o+3]-turn*wy), ey = s*(now[o-2]-2*now[o+1]+now[o+4]+turn*wx);
      const ez = s*(now[o-1]-2*now[o+2]+now[o+5]-l*bendDeep[n*joints+j]);
      if (j > 1) { now[o-3] -= .5*ex; now[o-2] -= .5*ey; now[o-1] -= .5*ez; }
      now[o] += ex; now[o+1] += ey; now[o+2] += ez;
      now[o+3] -= .5*ex; now[o+4] -= .5*ey; now[o+5] -= .5*ez;
    }
  }

  // Straight out along the normal of the nearest surface. Cloth and hair
  // hold on to it.
  const rub = new Uint8Array(count*joints);
  function keepOut(n) {
    let touched = false;
    for (let w = 0; w < walls.length; w += 6) {
      const ax = walls[w], ay = walls[w+1], az = walls[w+2], bx = walls[w+3], by = walls[w+4], bz = walls[w+5];
      for (let j = 2, o = n*size+6; j < joints; j++, o += 3) {
        const u = (now[o]-ax)*bx, v = (now[o+1]-ay)*by, s = (now[o+2]-az)*bz, inside = u*u+v*v+s*s;
        if (inside >= 1) continue;
        const nx = u*bx, ny = v*by, nz = s*bz, way = .5*(1-inside)/(nx*nx+ny*ny+nz*nz);
        now[o] += way*nx; now[o+1] += way*ny; now[o+2] += way*nz;
        rub[n*joints+j] = 1;
        touched = true;
      }
    }
    return touched;
  }

  // Bring every link of a lock back to its length at once. The unknowns are
  // the pulls in the links, each tied only to its two neighbours.
  const wayX = new Float64Array(joints), wayY = new Float64Array(joints), wayZ = new Float64Array(joints);
  const diagonal = new Float64Array(joints), beside = new Float64Array(joints), pull = new Float64Array(joints);
  function keepLength(n) {
    const base = n*size, l = link[n];
    for (let j = 0, o = base; j < links; j++, o += 3) {
      const x = now[o+3]-now[o], y = now[o+4]-now[o+1], z = now[o+5]-now[o+2], d = Math.sqrt(x*x+y*y+z*z), unit = 1/d;
      wayX[j] = x*unit; wayY[j] = y*unit; wayZ[j] = z*unit;
      diagonal[j] = 1;
      pull[j] = d-l;
      if (j) {
        const corner = -(wayX[j-1]*wayX[j]+wayY[j-1]*wayY[j]+wayZ[j-1]*wayZ[j]), share = corner/diagonal[j-1];
        beside[j-1] = corner;
        diagonal[j] = 2-share*corner;
        pull[j] -= share*pull[j-1];
      }
    }
    pull[links] = 0;
    beside[links-1] = 0;
    for (let j = links-1; j >= 0; j--) pull[j] = (pull[j]-beside[j]*pull[j+1])/diagonal[j];
    for (let j = 1, o = base+3; j < joints; j++, o += 3) {
      const here = pull[j-1], next = pull[j];
      now[o] += next*wayX[j]-here*wayX[j-1];
      now[o+1] += next*wayY[j]-here*wayY[j-1];
      now[o+2] += next*wayZ[j]-here*wayZ[j-1];
    }
  }

  // What is left of the error goes to the free end.
  function settle(n) {
    const base = n*size, l = link[n];
    for (let j = 1, o = base+3; j < joints; j++, o += 3) {
      const x = now[o]-now[o-3], y = now[o+1]-now[o-2], z = now[o+2]-now[o-1], part = l/Math.sqrt(x*x+y*y+z*z);
      now[o] = now[o-3]+part*x; now[o+1] = now[o-2]+part*y; now[o+2] = now[o-1]+part*z;
      const keeps = (rub[n*joints+j] ? .7 : .985)*stepsPerSecond;
      speed[o] = keeps*(now[o]-before[o]); speed[o+1] = keeps*(now[o+1]-before[o+1]); speed[o+2] = keeps*(now[o+2]-before[o+2]);
      rub[n*joints+j] = 0;
    }
  }

  function advance() {
    if ((step-first)%stepsPerAir === 0) {
      takePose();
      stirAir(step*dt,field);
      feelAir(field,now,felt);
      findMiddle();
    }
    for (let n = 0; n < count; n++) {
      fly(n);
      hold(n);
      keepLength(n);
      if (keepOut(n)) keepLength(n);
      settle(n);
    }
    step++;
  }

  start();
  return {
    get step() { return step; },
    // The locks between two steps, as places from the tie.
    reach(goal) { while (step < goal) advance(); },
    at(time, into) {
      const goal = Math.floor(time*stepsPerSecond)+1;
      this.reach(goal);
      const u = time*stepsPerSecond-(goal-1);
      const [x,y,z] = tiePose(stanceAt(time)).root;
      for (let o = 0; o < now.length; o += 3) {
        into[o] = mix(before[o],now[o],u)-x;
        into[o+1] = mix(before[o+1],now[o+1],u)-y;
        into[o+2] = mix(before[o+2],now[o+2],u)-z;
      }
    },
  };
}
const skin = 3;

// Answers where every joint of every lock is at a time, as x, y, z from the
// tie, always in the same array.
export function createPonytail(locks) {
  const runs = new Map();
  const shown = new Float64Array(locks.length*size), leaving = new Float64Array(shown.length);

  function runAt(n, time) {
    let run = runs.get(n);
    // Going back within a stretch means to start it again.
    if (!run || run.step > Math.floor(time*stepsPerSecond)+1) {
      run = simulation(locks,Math.round((firstStretch+n*stretch-warmUp)*stepsPerSecond));
      runs.set(n,run);
    }
    return run;
  }

  return time => {
    const n = Math.floor((time-firstStretch)/stretch), since = time-firstStretch-n*stretch;
    for (const key of runs.keys()) if (key < n-1 || key > n+1) runs.delete(key);
    runAt(n,time).at(time,shown);
    // Work out the start of the next stretch bit by bit while this one ends.
    const left = stretch-since;
    if (left < early) runAt(n+1,time).reach(Math.floor((firstStretch+(n+1)*stretch-left*warmUp/early)*stepsPerSecond));
    if (since < passage) {
      runAt(n-1,time).at(time,leaving);
      blend(shown,leaving,1-smooth(0,passage,since),locks);
    }
    return shown;
  };
}

// Mix the directions of the links, not the places, so no lock gets shorter.
export function blend(into, other, share, locks) {
  locks.forEach(({ length },n) => {
    const l = length/links;
    let p = [0,1,2].map(k => into[n*size+k]), q = p;
    for (let j = 1; j < joints; j++) {
      const o = n*size+j*3;
      const old = [0,1,2].map(k => into[o+k]);
      const way = normal(old.map((c,k) => mix(c-p[k],other[o+k]-other[o-3+k],share)));
      q = q.map((c,k) => c+l*way[k]);
      for (let k = 0; k < 3; k++) into[o+k] = q[k];
      p = old;
    }
  });
}
