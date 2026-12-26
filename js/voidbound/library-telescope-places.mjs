import { bursts, dim, phrases } from './cold-plates-clock.mjs';
import { deep, ground, stone } from './crater-shape.mjs';

// Where the slabs of the city stand, what the telescope sees of them and the mirrors that light them. Built over a long time by somebody: some slabs are
// taller and one district stands askew.
/** The riddle: from one place of the grid to another no slabs stand inside a full block, only their footings are there. It is small, dark and beside the middle. `null` fills it. */
export const emptyPlace = { from:[-7, 4], to:[-3, 9] };
const total = 2584, rad = Math.PI/180;
const soft = x => { const t = Math.min(1, Math.max(0, x)); return t*t*(3-2*t); };
export const field = { apart:[1.20, .78], many:[8, 12], avenue:1.35, turnedBy:7*rad, turnedAt:[0, 0] };
const size = field.many.map((n, k) => n*field.apart[k]+field.avenue);
const lineAt = (n, k) => n < 0 ? -lineAt(-1-n, k) : field.apart[k]*(n+.5)+field.avenue*(Math.floor(n/field.many[k])+.5);
/** The middle of the empty place, and half its size. */
export const emptyPart = emptyPlace ? [0, 1].map(k => (lineAt(emptyPlace.from[k], k)+lineAt(emptyPlace.to[k], k))/2).concat([0, 1].map(k => (emptyPlace.to[k]-emptyPlace.from[k]+1)*field.apart[k]/2)) : [999, 999, 1, 1];
const middleOf = (a, b) => [size[0]*(a+.5), size[1]*(b+.5)], partOf = (n, k) => Math.floor(n/field.many[k]);
const turned = [-2, 0], tall = [-2, -1];
field.turnedAt = middleOf(...turned);
// The slab at which the telescope ends: far behind, near the crater's wall, and in the first row of its block. Nothing stands
// between that row and the mirrors, so its faces are lit from the top to the foot and one sees what is on them.
const lookedAt = [lineAt(-17, 0), lineAt(-21, 1)];
// Near it one leans.
const leaning = [-17, -19];
/** Which shape of library-telescope-shaders.mjs a slab carries, with 16 more in the first row, which is lit from top to foot. Nobody beside it or behind it carries the same. */
// With their shadow two of them would look like a P and an F, so they carry others.
const instead = { '-18,-13':3, '-18,-16':7,
  // The nearest ones, in the middle of the picture while Sophia speaks of marks: light lies all round their patches, so nobody takes them for shadows.
  '-17,-22':11, '-17,-21':9, '-17,-20':8, '-17,-19':11, '-17,-18':10, '-17,-17':9, '-17,-16':11, '-17,-15':8, '-17,-14':10 };
const markOf = (i, j) => (instead[`${i},${j}`] ?? ((3*i+j)%8+8)%8)+(i === -17 ? 16 : 0);
const chance = (i, j, salt) => { const x = Math.sin(i*127.1+j*311.7+salt*74.7)*43758.5453; return x-Math.floor(x); };
export const { city, reach } = (() => {
  const all = [];
  for (let i = -40; i < 40; i++) for (let j = -60; j < 60; j++) {
    const x = lineAt(i, 0), z = lineAt(j, 1), a = partOf(i, 0), b = partOf(j, 1), [mx, mz] = middleOf(a, b);
    if (emptyPlace && [i, j].every((n, k) => n >= emptyPlace.from[k] && n <= emptyPlace.to[k])) continue;
    let place = { i, j, x, z, turn:0, lean:0, mark:markOf(i, j), tall:stone.tall };
    if (a === turned[0] && b === turned[1]) { const c = Math.cos(field.turnedBy), s = Math.sin(field.turnedBy), u = x-mx, v = z-mz; place = { ...place, x:mx+u*c-v*s, z:mz+u*s+v*c, turn:field.turnedBy }; }
    const high = chance(i, j, 2);
    // No two are quite equally tall, so no shadow is like the next.
    place.tall *= .93+.14*chance(i, j, 5);
    if (a === tall[0] && b === tall[1]) place.tall *= 1.15+.85*Math.max(0, 1-Math.hypot(x-mx, z-mz)/6)*(.6+.4*high); else if (high > .955 && Math.hypot(x-lookedAt[0], z-lookedAt[1]) > 2.6) place.tall *= 1.18+.25*chance(i, j, 3);
    if (i === leaning[0] && j === leaning[1]) place.lean = 7*rad;
    all.push({ ...place, far:Math.hypot(x, z) });
  }
  all.sort((p, q) => p.far-q.far);
  return { reach:all[total-1].far, city:all.slice(0, total).map((p, number) => ({ ...p, number, y:ground(p.x, p.z) })) };
})();

// The ship's telescope. She stands in one place, a million kilometres away, so nothing converges and the direction never changes: only
// the size of the picture and its middle do, measured in kilometres to the right and up.
const around = 57*rad;
export const down = 28*rad;
/** crater-moon.mjs looks at the same crater from the same height, but from this far around it. */
export const beside = 90*rad-around;
export const away = 2000;
const right = [Math.sin(around), 0, -Math.cos(around)], up = [-Math.cos(around)*Math.sin(down), Math.cos(down), -Math.sin(around)*Math.sin(down)], back = [Math.cos(down)*Math.cos(around), Math.sin(down), Math.cos(down)*Math.sin(around)];
/** The seconds between which the telescope shows the library. The black crater fills the picture before that, and everything waits. */
export const shown = [158.7, phrases.decision];
const inPicture = p => [right, up].map(axis => axis.reduce((sum, v, i) => sum+v*p[i], 0));
// One move: the picture closes in on one place, slowly over the whole crater, then faster, and from 173 s on slower and slower until
// it rests before that slab. The middle of the picture and its size belong together, so the way there is one straight line. When the slabs are
// large enough to tell them apart it also drifts along their first row, past others, and comes only a little closer until Mara has spoken.
const first = { wide:74, middle:[3.5, 9.0] }, last = { wide:7.5, at:199.5, middle:inPicture([lookedAt[0], ground(...lookedAt)+1.4, lookedAt[1]]) };
const drift = { from:183, to:199.5, way:inPicture([0, 0, field.apart[1]*4.2]) };
const creep = .0096, tick = .02, begins = phrases.looks-1;
const quick = time => time < 166.5 ? 0 : soft((time-166.5)/7)*(Math.max(0, last.at-time)/(last.at-173.5))**1.7;
const slow = time => creep*(1-soft((time-166.5)/7));
/** How far the zoom has come at every tick, as the logarithm of the size. */
const closed = (() => {
  const sums = [[0, 0]];
  for (let time = begins; time < last.at; time += tick) { const [a, b] = sums.at(-1); sums.push([a+tick*slow(time+tick/2), b+tick*quick(time+tick/2)]); }
  const [a, b] = sums.at(-1), speed = (Math.log(first.wide/last.wide)-a)/b;
  return sums.map(([a, b]) => a+speed*b);
})();
function path(time) {
  const n = Math.min(closed.length-1, Math.max(0, (time-begins)/tick)), i = Math.min(closed.length-2, Math.floor(n)), size = Math.log(first.wide)-closed[i]-(closed[i+1]-closed[i])*(n-i);
  const left = (Math.exp(size)-last.wide)/(first.wide-last.wide), along = soft((time-drift.from)/(drift.to-drift.from));
  const back = waitsBack(time);
  return [size+Math.log(waiting.wide/first.wide)*back, ...last.middle.map((v, k) => v+(first.middle[k]-v)*left+drift.way[k]*along+(waiting.middle[k]-first.middle[k])*back)];
}
// Before the first light all of the crater is in the picture, in its middle. We come closer from the first dim on, and are on the path above when it begins to be quicker.
const waiting = { wide:91, middle:[0, 6.9] }, comesFrom = 159.4, comesTo = 167.8;
/** How much of the way from there to the path is still ahead, 1 to 0. */
const waitsBack = (() => {
  const speed = time => soft((time-comesFrom)/1.5)*(1-soft((time-comesFrom-1.7)/(comesTo-comesFrom-1.7))), sums = [0];
  for (let time = comesFrom; time < comesTo; time += tick) sums.push(sums.at(-1)+speed(time+tick/2));
  return time => {
    const n = Math.min(sums.length-1.001, Math.max(0, (time-comesFrom)/tick)), i = Math.floor(n);
    return time >= comesTo ? 0 : 1-(sums[i]+(sums[i+1]-sums[i])*(n-i))/sums.at(-1);
  };
})();
/** How much the crater still has the outline that the telescope showed before, 1 to 0. */
const outlineAt = time => 1-soft((time-160)/6);

/** Where the middle of the crater's crest stands in a picture of 1600 by 900, y down, and how many of its units are a kilometre. */
export function crestAt(time) {
  const { eye, wide } = viewAt(time), size = 1600/wide, [x, y] = inPicture([-eye[0], deep-eye[1], -eye[2]]);
  return { at:[800+x*size, 450-y*size], size };
}

// The mirrors, from the lowest to the highest: how high each stands, in degrees. Light falls into the crater only while the star is dimmed, and
// the telescope adds up every flash. The first dim turns six mirrors this way, so that its patch of light can be seen, the next nine
// one each. With the seven that begin on the great chord come seven at once, and then the last ones.
const heights = [4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 9.4, 9.8, 10.2, 10.6, 11.0, 11.4, 11.8, 12.2, 12.6, 13.0, 13.4, 13.7, 14.0, 14.3, 14.6, 14.8, 15.0];
const flashes = bursts.filter(({ at }) => at > phrases.looks && at < phrases.bridge-1).flatMap(({ size, at, step }) => Array.from({ length:size }, (_, k) => at+k*step));
const turnedIn = [6, ...Array(9).fill(1), 7, ...Array(6).fill(1)];
const starFrom = Math.atan2(-.6, .8), circle = 15*rad;
const all = turnedIn.flatMap((many, n) => Array(many).fill(flashes[n])).map((at, i) => ({ at, rise:heights[i]*rad }));
/**
 * The ways to the mirrors. All are equally far from the moon, or the light of one dim would arrive over many seconds. So they stand on a
 * circle round the star, 15 degrees wide, and how high a mirror stands says how far beside the star it is. The first ones stand low on
 * both sides, the others on the ship's side, up to the top. That side lays the border of the light as a diagonal through the picture.
 */
export const mirrorWays = all.map(({ rise }, i) => {
  const beside = Math.atan(Math.tan(circle)*Math.sin(Math.acos(Math.min(1, Math.sin(rise)/Math.sin(circle))))), a = starFrom+(i < turnedIn[0] && i%2 ? -beside : beside);
  return [Math.cos(rise)*Math.cos(a), Math.sin(rise), Math.cos(rise)*Math.sin(a)];
});
// The blur in pixels of a film 2560 wide. At first the mirrors give few photons, and the ship has few pictures to add up. Then
// each of three sums, while Mara speaks, makes it clearer. Closer in it is soft again, and stays as soft as it is when Sophia begins to speak. It never gets sharp. On the
// bridge's screen, from 205 s on, everything is a fifth smaller, so there it is softer by as much.
const blurs = [[159, 14], [164, 13], [168, 11.6], [171.3, 11], [174, 10.4], [177, 10.6], [179.2, 10.6], [179.9, 8.7], [181, 8.7], [181.7, 7.5], [182.7, 7.5], [183.4, 6.8], [184.6, 10.2], [203, 10.2], [205, 12.8], [210, 12.8]];
function blurAt(time) {
  const i = Math.max(0, Math.min(blurs.length-2, blurs.findLastIndex(([t]) => t <= time))), [a, from] = blurs[i], [b, to] = blurs[i+1], x = soft((time-a)/(b-a));
  return from*(to/from)**x;
}

// How the first light comes in, dim by dim. REACH: so low must the ridge towards the mirrors stand (as a slope) for the light to be there: at first only
// the top of the far wall has it, then the wall down to its foot, then the first slabs. STRONG: how much of its strength it has by then. RESTS: what is left of the picture by day, and LINE of the daylight on the rim.
const comesIn = { reach:[-.018, .014, .046, .082, .116, .216], strong:[.5, .5, .58, .70, .86, 1], rests:[1, .72, .48, .24, .1, 0], line:[0, .15, .4, .65, .85, 1] };
function firstLightAt(time) {
  // The very first waits until the picture is dark.
  const come = flashes.slice(0, 5).map((at, n) => n ? soft((time-at)/dim.lasts) : soft((time-at-.10)/.36));
  const now = steps => come.reduce((sum, c, n) => sum+c*(steps[n+1]-steps[n]), steps[0]), reach = now(comesIn.reach);
  return { strong:now(comesIn.strong), reach:reach > .2159 ? 9 : reach, rests:now(comesIn.rests), line:now(comesIn.line) };
}

/** The camera's axes: right, up and back. */
export const axes = [right, up, back];
/** What each mirror sends when it is turned fully this way. */
export const sent = all.map((_, i) => .056*(i < 20 ? .85 : 1.75));
const allSent = sent.reduce((sum, s) => sum+s, 0);
/** How bright the ship's exposure shows a part of all light: clear from the first dim on, with the great jump on the chord. */
const exposures = [[.164, 1.45], [.274, 1.22], [.41, .86], [.66, .90], [1, .86]];
function brightnessOf(part) {
  const i = Math.max(1, exposures.findIndex(([p]) => p >= part)), [a, dark] = exposures[i-1], [b, bright] = exposures[i];
  return dark+(bright-dark)*Math.max(0, (part-a)/(b-a));
}
/** The picture at a second of the film. LIT is how far each mirror has turned this way (0 to 1). */
export function viewAt(time) {
  const [size, u, v] = path(time), wide = Math.exp(size), closer = soft((Math.log(26)-size)/Math.log(26/3));
  // The telescope is never quite still.
  const tremble = .00045*wide, du = tremble*(Math.sin(.9*time)+.7*Math.sin(2.3*time+1)+.25*Math.sin(5.3*time)), dv = tremble*(Math.sin(1.1*time+2)+.6*Math.sin(2.9*time)+.25*Math.sin(6.1*time+1));
  const eye = [0, 1, 2].map(i => right[i]*(u+du)+up[i]*(v+dv)+back[i]*away);
  const lit = all.map(({ at }) => soft((time-at)/dim.lasts));
  // How much of all light has been collected. Everything that has to do with brightness follows it, so nothing changes between two dims.
  const collected = lit.reduce((sum, l, i) => sum+l*sent[i], 0)/allSent;
  // At first the telescope is wide open for the little light, and closes as more comes.
  const opened = brightnessOf(collected)/Math.max(collected, exposures[0][0])*(1-.55*closer);
  const { reach, strong, rests, line } = firstLightAt(time);
  return { eye, wide, closer, lit, reach, strong, rests, outline:outlineAt(time), opened, golden:1.03+(1.38-1.03)*soft((collected-.2)/.7), dayOutside:.20*line,
    gathered:(.03+.97*soft(1.25*collected))/opened,
    // Few photons at first: the grain is strong. It gets finer with every dim, and with every picture that the ship adds.
    grainy:.62+.35*(1-soft((time-179)/5))+5.2/Math.sqrt(1+.9*Math.max(turnedIn[0], lit.reduce((sum, l) => sum+l, 0))+Math.max(0, time-167)*1.2), blurred:blurAt(time), darkGrain:.016+.026*(1-soft((time-168.5)/3.5)) };
}
