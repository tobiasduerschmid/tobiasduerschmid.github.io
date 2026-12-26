// Mara's hair where the painting leaves off: a loosely tied bun of curls, and more of them down the back of her head. Each lock is a bundle
// of hairs that winds around a line. Places are in units of her portrait, y down and z towards us from the depth of the painted hair there.

/** Always the same numbers between 0 and 1, so that her hair is the same in every picture. */
function dice(seed) {
  let state = seed;
  return () => { state = (state+0x6D2B79F5)|0; let t = Math.imul(state^state>>>15, 1|state); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
}
const add = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), long = v => Math.hypot(...v), unit = v => { const l = long(v) || 1; return v.map(x => x/l); };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const ease = t => t*t*(3-2*t);

const bun = { middle:[180, 80, -16], wide:62, high:58 };
// The outline of the back of her head, from under the bun down to the collar, and over the top to her temple.
const back = [[158, 124], [160, 150], [156, 185], [149, 222], [144, 262], [142, 300], [141, 335], [150, 366], [166, 392], [181, 416], [197, 442], [210, 462]];
const crown = [[232, 44], [262, 33], [300, 22], [340, 14], [378, 17], [416, 26], [450, 42], [480, 66], [506, 96], [526, 130]];

/**
 * One lock around the line PATH, a function of 0 to 1. It COMES out of the hair under it over that share of its length. COIL is how far the hairs wind away from it and TURNS how often. The bundle is THICK, and
 * STRAYS says how far single hairs leave it. OUTER is how much light gets through it, 0 inside and 1 at the rim, by the place.
 */
function lock(random, path, { hairs, coil, turns, thick, strays = .25, outer, width = .62, parts = 30, swing = 0, comes = .08 }) {
  // No curl winds evenly.
  const wavers = between => .9*Math.sin(5.1*between+phase)+.5*Math.sin(11*between+2*phase);
  const phase = 6.283*random(), hand = random() < .5 ? -1 : 1, frames = [];
  let side = [0, 0, 1];
  for (let k = 0; k <= parts; k++) {
    const t = k/parts, at = path(t), along = unit(add(path(Math.min(1, t+.01)), path(Math.max(0, t-.01)), -1));
    // Carried along the line, so that the winding does not twist by itself.
    side = unit(add(side, along, -side.reduce((sum, v, i) => sum+v*along[i], 0)));
    frames.push({ t, at, side, up:cross(along, side) });
  }
  return Array.from({ length:hairs }, () => {
    const a = 6.283*random(), r = Math.sqrt(random()), own = [r*Math.cos(a), r*Math.sin(a)], lags = .9*(random()-.5), wide = .82+.36*random(), stray = strays*(random()-.5), ends = .82+.18*random();
    return { width:width*(.75+.5*random()), swing, tone:.75+.5*random(), points:frames.map(({ t:whole, at, side:s, up }) => {
      const t = whole*ends, i = Math.min(parts, Math.round(t*parts)), place = frames[i], angle = hand*6.283*turns*t+phase+lags+wavers(t);
      // A lock leaves the hair flat and ends in a point.
      const opens = ease(Math.min(1, t/.16)), closes = 1-.75*ease(Math.max(0, (t-.72)/.28)), far = coil*wide*opens*(1-.35*t)*(1+.28*Math.sin(7*t+phase)), bundle = thick*closes;
      const x = far*Math.cos(angle)+bundle*own[0]+stray*30*t*t, y = far*Math.sin(angle)+bundle*own[1];
      const f = (t*parts)-Math.floor(t*parts), next = frames[Math.min(parts, Math.floor(t*parts)+1)], here = frames[Math.floor(t*parts)], line = here.at.map((v, j) => v+(next.at[j]-v)*f);
      const point = add(add(line, place.side, x), place.up, y);
      return [...point, outer(point), ease(Math.min(1, t/(comes*(.5+wide-.82+.3))))*(1-ease(Math.max(0, (t-.8)/.2)))];
    }) };
  });
}

const alongLine = line => { const steps = line.slice(1).map((p, i) => long(add(p, line[i], -1))), all = steps.reduce((a, b) => a+b); return t => { let left = t*all, i = 0; while (i < steps.length-1 && left > steps[i]) left -= steps[i++]; const f = left/steps[i]; return line[i].map((v, j) => v+(line[i+1][j]-v)*f); }; };

/** All the hairs that are drawn over her painting, those behind first. */
export function marasCurls() {
  const random = dice(41), between = (a, b) => a+(b-a)*random(), all = [];
  // Tied by hand, so it is no ball.
  const uneven = a => 1+.07*Math.sin(2*a+.6)+.06*Math.sin(3*a+2.2)+.035*Math.sin(5*a);
  const fromMiddle = ([x, y]) => { const u = (x-bun.middle[0])/bun.wide, v = (y-bun.middle[1])/bun.high; return Math.hypot(u, v)/uneven(Math.atan2(v, u)); }, rim = p => ease(Math.min(1, Math.max(0, (fromMiddle(p)-.86)/.28)));
  // The dark inside: broad soft strokes that nothing shines through.
  const inside = [];
  for (let k = 0; k < 12; k++) {
    const a = k/12*6.283, r = k%3 ? .38 : .14, from = add(bun.middle, [Math.cos(a)*bun.wide*r, Math.sin(a)*bun.high*r, -8]), to = add(bun.middle, [Math.cos(a+1.5)*bun.wide*r, Math.sin(a+1.5)*bun.high*r, -8]);
    inside.push({ width:58, body:true, swing:0, tone:.5, points:Array.from({ length:9 }, (_, i) => { const t = i/8; return [...from.map((v, j) => v+(to[j]-v)*t), 0, Math.sin(Math.PI*t)**.5]; }) });
  }
  // Locks that are wound around the bun, each on its own tilted ring, those farther out looser.
  for (let k = 0; k < 96; k++) {
    const far = .22+.70*Math.sqrt((k+.5)/96), loose = k > 74, tilt = between(-.95, .95), turn = 6.283*random(), start = 6.283*random(), sweep = between(1.5, 3.5)*(random() < .5 ? -1 : 1), bulge = loose ? between(.10, .30) : between(0, .10);
    const path = t => { const a = start+sweep*t, r = far*(1+bulge*Math.sin(Math.PI*t)), u = r*Math.cos(a), v = r*Math.sin(a)*Math.cos(tilt), z = r*Math.sin(a)*Math.sin(tilt); const x = u*Math.cos(turn)-v*Math.sin(turn), y = u*Math.sin(turn)+v*Math.cos(turn), wide = uneven(Math.atan2(y, x)); return add(bun.middle, [bun.wide*x*wide, bun.high*y*wide, 30*z]); };
    all.push(...lock(random, path, { hairs:loose ? 9 : 14, coil:between(2.4, loose ? 7.5 : 5.2), turns:Math.abs(sweep)*far*bun.wide/between(24, 42), thick:loose ? 2.0 : 3.6, outer:rim, swing:.25*far }));
  }
  // Over the middle others lie across each other.
  for (let k = 0; k < 34; k++) {
    const a = 6.283*random(), aside = between(-.42, .42), bends = between(-.35, .35), reach = between(.45, .75), [c, s] = [Math.cos(a), Math.sin(a)];
    const path = t => { const u = reach*(2*t-1), v = aside+bends*(1-(2*t-1)**2); return add(bun.middle, [bun.wide*(u*c-v*s), bun.high*(u*s+v*c), 30+8*(1-(2*t-1)**2)]); };
    all.push(...lock(random, path, { hairs:13, coil:between(2.6, 5.6), turns:between(1.6, 3.4), thick:3.4, outer:rim, swing:.08 }));
  }
  // The hair of the crown is drawn back and gathered into it.
  for (let k = 0; k < 30; k++) {
    const v = (k+random())/30, from = [between(262, 325), 27+84*v+between(-3, 3)], to = [between(196, 222), 56+44*v], sags = -between(4, 12)*(1-v);
    from[1] = Math.max(from[1], 27+.13*(325-from[0]));
    all.push(...lock(random, t => [from[0]+(to[0]-from[0])*t, from[1]+(to[1]-from[1])*t*(.6+.4*t)-sags*Math.sin(Math.PI*t)*.5, 4+6*t], { hairs:9, coil:between(1, 3), turns:between(.8, 2), thick:3.6, strays:.4, outer:() => 0, swing:.05, parts:20, comes:.75 }));
  }
  // Open loops: they leave the bun, turn once in the air and come back.
  for (const [a, size, lean] of [[-2.6, 31, .3], [-1.8, 27, -.4], [-1.05, 21, .5], [2.75, 29, -.2], [2.2, 22, .4], [-2.15, 19, 0], [3.1, 20, .2]]) {
    const root = [bun.middle[0]+.80*bun.wide*Math.cos(a), bun.middle[1]+.80*bun.high*Math.sin(a), bun.middle[2]+between(-6, 10)], out = [Math.cos(a), Math.sin(a)], aside = [-out[1], out[0]];
    const path = t => { const w = 6.283*(t*1.12-.06), away = size*(1-Math.cos(w))*.5*1.25, wide = size*.52*Math.sin(w)*(1+lean*t); return [root[0]+out[0]*away+aside[0]*wide, root[1]+out[1]*away+aside[1]*wide, root[2]+6*Math.sin(w)]; };
    all.push(...lock(random, path, { hairs:9, coil:1.3, turns:2.4, thick:1.7, strays:.12, outer:rim, swing:.7 }));
  }
  // Single curls on their own, which hang and wind like a corkscrew.
  for (const [x, y, dx, dy, size] of [[126, 104, -20, 46, 6.5], [134, 50, -30, 24, 5.5], [146, 126, -16, 58, 7]])
    all.push(...lock(random, t => [x+dx*(1.5*t-.5*t*t), y+dy*t*(.55+.45*t), bun.middle[2]], { hairs:7, coil:size, turns:2.0, thick:1.2, strays:.2, outer:() => 1, swing:1, parts:40 }));
  // Down the back of her head and in the nape. Beside the cup of the headset they stay short of it.
  const down = alongLine(back);
  for (let k = 0; k < 60; k++) {
    const s = (k+random())/60, [x, y] = down(s), inward = between(5, y > 205 && y < 385 ? 15 : 28), length = between(30, 82)*Math.min(1, (496-y)/66), outward = between(-15, 7);
    const from = [x+inward, y-6, between(-14, 4)], outer = p => ease(Math.min(1, Math.max(0, (13-(p[0]-down(Math.min(1, Math.max(0, s+(p[1]-y)/360)))[0]))/20)));
    all.push(...lock(random, t => [from[0]+outward*Math.sin(2.2*t)-inward*.55*t, from[1]+length*t, from[2]], { hairs:15, coil:between(3.5, 10), turns:length/between(30, 62), thick:between(2.6, 4.6), strays:.5, outer, swing:.35+.4*random() }));
  }
  // Over the top it is drawn back to the bun, with short waves that have come loose.
  const over = alongLine(crown);
  for (let k = 0; k < 40; k++) {
    const s = .04+.94*(k+random())/40, run = between(.05, .13), [x, y] = over(s), lift = between(-4, 3.5);
    all.push(...lock(random, t => { const [u, v] = over(Math.max(0, s-run*t)); return [u, v-lift*Math.sin(Math.PI*t)+3.5*(1-t), -6]; }, { hairs:6, coil:between(.7, 2.6), turns:between(.8, 1.8), thick:2.0, outer:() => .7, swing:.15, parts:20 }));
  }
  return [...inside, ...all.sort((a, b) => a.points[a.points.length>>1][2]-b.points[b.points.length>>1][2])];
}
