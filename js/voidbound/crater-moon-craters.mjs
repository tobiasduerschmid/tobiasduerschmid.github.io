import { ahead, craterRadius, nearby, pole, radius } from './crater-moon-shape.mjs';

// Where the craters of the moon lie, how large and how old they are.
function random(seed) {
  return () => {
    seed = seed+0x6D2B79F5 | 0;
    let t = Math.imul(seed^seed>>>15, 1|seed);
    t = t+Math.imul(t^t>>>7, 61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function fromPole([x, y]) {
  const a = Math.hypot(x, y)/radius, s = a > 1e-6 ? Math.sin(a)/a/radius : 1/radius;
  return pole.map((p, i) => p*Math.cos(a)+ahead[i]*y*s+(i === 0 ? x*s : 0));
}

// On old ground each size of crater covers about the same share of it, so there are four times
// as many of half the size. LEAST and MOST are radii, what is smaller than SEEN is thrown but not
// kept, so that the same places are hit however fine the maps are. PLACE gives a random place, and YOUNG are
// large craters that have wiped out what was there before. There are some hundred thousand, so
// this rests again and again for the film to go on.
const crowding = .034;
export const atOnce = generator => { let step; do step = generator.next(); while (!step.done); return step.value; };
function* craters(next, area, least, seen, most, place, share, young = []) {
  const list = [], bare = young.map(({ m, r, fresh }) => [...m, Math.cos(1.05*r/radius), .25+.72*fresh]);
  for (let n = Math.round(crowding*share*area/(least*least)); n > 0; n--) {
    if (n%450 === 0) yield;
    const r = least/Math.sqrt(1-next()), m = place(), luck = next(), seed = next(), worn = next(), when = next();
    if (r > most || r < seen || r > 11 && luck > .55) continue;
    const away = Math.acos(Math.min(1, dot(m, pole)))*radius;
    // The polar crater is younger than most: hardly anything has hit it since.
    if (bare.some(([x, y, z, edge, part]) => worn < part && m[0]*x+m[1]*y+m[2]*z > edge)) continue;
    if (away < (r > 1.6 ? craterRadius+(r > 4 ? 9 : 3)+1.3*r : craterRadius-6) || away < craterRadius*1.03 && luck > .30) continue;
    // Most are old and shallow with round rims, a few are fresh.
    const small = r < 1, fresh = worn < (small ? .02 : .07) ? 1 : worn < (small ? .08 : .3) ? .55 : .04+.30*worn*worn;
    list.push({ m, r, seed, fresh:r > 14 ? Math.min(fresh, .5) : fresh, rays:0 });
  }
  return list;
}

export function* globeCraters(least, seen = least) {
  const next = random(4117), cap = 1-Math.cos(105*Math.PI/180);
  const place = () => { const z = 1-cap*next(), a = 2*Math.PI*next(), s = Math.sqrt(1-z*z); return [s*Math.cos(a), s*Math.sin(a), z]; };
  const area = 2*Math.PI*radius*radius*cap, list = yield* craters(next, area, 4, 4, 40, place, 1);
  // Old giants, whose rims the later ones have worn away.
  for (const [x, y, r, fresh] of [[.17,.13,40,.55],[.44,-.60,30,.5],[.70,.40,23,.45],[.16,-.36,17,.50],[-.42,.30,41,.3],[-.3,-.45,27,.4]]) list.push({ m:[x,y,Math.sqrt(1-x*x-y*y)], r, seed:x+.4, fresh, rays:0 });
  // Three late impacts have thrown bright dust far over the ground.
  for (const [x, y, r] of [[.56,-.33,6.5],[.30,.52,3.4],[.86,.12,4.2]]) list.push({ m:[x,y,Math.sqrt(1-x*x-y*y)], r, seed:x, fresh:1, rays:1, kept:true });
  // The rim of the polar crater has been hit too.
  for (const [x, y, r, fresh] of [[-30.5,31.5,2.6,.6],[36,25,2.0,.9],[-43.5,-9,2.2,.5],[41,-14,1.7,.8],[60,33,7.6,.7],[74,-6,5.4,.5],[30,-66,6.8,.45],[-22,-70,5.2,.7],[-58,36,6.2,.4],[24,66,8.2,.42]]) list.push({ m:fromPole([x,y]), r, seed:y/50, fresh, rays:0, kept:true });
  // Around it lie a few young ones, whose bright dust still covers what is older.
  for (const [x, y, r] of [[72,17,1.5],[96,-44,2.3],[-39,-62,1.35],[7,-88,1.9],[128,48,3.1],[-104,-58,2.4],[63,96,2.2]]) list.push({ m:fromPole([x,y]), r, seed:x/70+.3, fresh:1, rays:1, kept:true });
  return [...list, ...yield* craters(next, area, least, seen, 4, place, 1, list)];
}

/** All craters as numbers for the graphics card: first those of the whole moon, then the finer ones of each nearer map. */
export function* allCraters(quality) {
  // The least radii that the finest maps can show, and what maps of this QUALITY can.
  const least = [.675, .243, .128, .0743], seen = [.5, .18, .095, .055].map((radius_, i) => Math.max(least[i], radius_/quality));
  const lists = [yield* globeCraters(least[0], seen[0])];
  for (const [i, { from, to }] of nearby.entries()) {
    const next = random(71+i), size = to.map((t, k) => t-from[k]);
    const young = lists[0].filter(({ m, r }) => r > 2.5 && Math.acos(dot(m, pole))*radius < 60+to[1]);
    yield;
    lists.push(yield* craters(next, size[0]*size[1], least[i+1], seen[i+1], least[i], () => fromPole(from.map((f, k) => f+size[k]*next())), [.6, .42, .34][i], young));
  }
  const packed = [];
  for (const list of lists) {
    const data = new Float32Array(8*list.length);
    for (const [i, { m, r, seed, fresh, rays }] of list.entries()) { data.set([...m, r, fresh, seed, rays, 0], 8*i); if (i%8000 === 7999) yield; }
    packed.push({ data, count:list.length });
    yield;
  }
  return packed;
}
