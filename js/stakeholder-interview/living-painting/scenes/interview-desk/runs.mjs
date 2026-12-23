/**
 * Where drops run down the wet window, and when. Every run follows from its pane and its number alone,
 * so any moment can be drawn without the moments before it.
 */

// The glass in painting pixels. The lower edge of each pane falls to the right, as the ledge is painted.
// A drop lets go every so many seconds. The left pane is further away: fewer drops, and swollen, as it is out of focus.
export const PANES = [
  {left: 1954, right: 2634, bottom: x => 374 + .1 * (x - 1960), first: 1.6, every: 2.6, swollen: 1.25},
  {left: 2772, right: 3836, bottom: x => 466 + .115 * (x - 2770), first: 0, every: .42, swollen: 1},
];
const GOLDEN = .618034;          // the next drop always lets go far from the last one
const STEP = .04;                // seconds between two points of a simulated path
const SPACING = 7;               // painting pixels between two kept points
const LONGEST_RUN = 9;           // seconds a drop may take to reach the ledge
const HURRY = 5;                 // seconds after which it no longer stops on its way
export const GROWTH = 1.3;       // seconds a hanging drop swells before it lets go
const KEPT_RUNS = 300;           // simulated paths worth remembering between frames
export const TRAIL_LIFE = 13;    // seconds until new rain has covered a cleared trail

/** A small seeded generator (mulberry32): the same seed always gives the same rain. */
function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A drop creeps, stops, then rushes as it swallows the beads in its way. */
function simulate(pane, number) {
  const random = randomFrom(PANES.indexOf(pane) * 104729 + number * 1299721 + 7919);
  // No drop hangs on the glass yet at time zero, when the painting is still whole.
  const start = GROWTH + pane.first + (number + .7 * random()) * pane.every;
  const across = (number * GOLDEN + .37 + .04 * random()) % 1;
  let x = pane.left + 14 + (pane.right - pane.left - 28) * across;
  let y = random() < .45 ? -24 : 10 + random() * 190;
  let size = (4.6 + 3.4 * random() ** 2) * pane.swollen;
  let speed = 0, target = 60, lean = 0, leanTarget = 0, change = .5;
  const points = [{x, y, time: start, size}];
  for (let time = STEP; time < LONGEST_RUN; time += STEP) {
    if (time > change) {
      const creeping = target > 90 && time < HURRY && random() < .6;
      target = creeping ? 8 + 30 * random() : 130 + 300 * random();
      leanTarget = (random() - .5) * (creeping ? .5 : .22);
      change = time + (creeping ? .3 + .8 * random() : .5 + .9 * random());
    }
    speed += (target - speed) * (target > speed ? .1 : .16);
    lean += (leanTarget - lean) * .12;
    y += speed * STEP;
    x += speed * STEP * lean;
    size = Math.min(10.5 * pane.swollen, size + speed * STEP * .0045);
    const landed = y > pane.bottom(x) - .7 * size;
    if (landed || y - points.at(-1).y >= SPACING) points.push({x, y, time: start + time, size});
    if (landed) break;
  }
  return {seed: random(), start, end: points.at(-1).time, points};
}

/** The runs whose drop, trail or water on the ledge can be seen at a given time. */
export function createRuns() {
  const known = new Map();
  const runOf = (pane, number) => {
    const key = `${pane.left}/${number}`;
    if (known.size > KEPT_RUNS) known.clear();
    if (!known.has(key)) known.set(key, simulate(pane, number));
    return known.get(key);
  };
  return function runsAt(time) {
    const runs = [];
    for (const pane of PANES) {
      const latest = Math.floor((time - pane.first) / pane.every);
      const earliest = Math.max(0, Math.floor((time - pane.first - GROWTH - LONGEST_RUN - TRAIL_LIFE) / pane.every) - 1);
      for (let number = earliest; number <= latest; number++) {
        const run = runOf(pane, number);
        if (time > run.start - GROWTH && time < run.end + TRAIL_LIFE) runs.push(run);
      }
    }
    return runs;
  };
}

/** Where the drop of a run is, how fast it falls, and how big it is. Null once it has reached the ledge. */
export function dropAt({points, start, end}, time) {
  if (time >= end) return null;
  const [first] = points;
  if (time <= start) return {...first, speed: 0, grown: Math.max(0, 1 - (start - time) / GROWTH)};
  let low = 0, high = points.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (points[middle].time <= time) low = middle; else high = middle;
  }
  const a = points[low], b = points[high];
  const t = (time - a.time) / (b.time - a.time);
  const mix = name => a[name] + (b[name] - a[name]) * t;
  const before = points[Math.max(0, low - 2)], after = points[Math.min(points.length - 1, high + 2)];
  return {x: mix('x'), y: mix('y'), size: mix('size'), speed: (after.y - before.y) / (after.time - before.time), grown: 1};
}
