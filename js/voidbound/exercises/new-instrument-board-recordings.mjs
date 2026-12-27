// Exercise 2 on one board (tmp/stargazer-exercise-2/design.md, section 6): the two recordings the replay runs over,
// generated from a fixed seed, so every replay of a design gives the same report.
//
// - Last night: the ship's telescope camera (raw format A), the star's whole count of 37 bursts, optical only. Three
//   of its frames came damaged over the hurt data line: one in the burst of 11, two in the burst of 17.
// - Tonight's tail: the probe's last four bursts before dawn (139, 149, 151, 157), with its optical camera (format A, or
//   A2 once Mara has replaced it), the heat camera (B) and the ranging laser's log (C).
//
// A recording: { id, camera, sources: { optical, heat, laser }, dark: { [sensor]: level per second }, star }, where
// `star` is the truth the measures compare with: { dims: [{ start, end, burst }], bursts: [{ count, start, end }], endMs }.
// Times are milliseconds from the start of the recording. A raw item carries `t` (when it was taken) and `at` (when it
// reached the probe's processors).

export const PRIMES = Object.freeze((() => { const out = []; for (let n = 2; n <= 157; n++) if (out.every(p => n % p)) out.push(n); return out; })());
export const isPrime = n => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };

/** The star and the instruments. */
export const STAR = Object.freeze({
  dimMs: 400, dimJitterMs: 40, gapMs: 400, burstGapMs: 2500, leadMs: 2000, tailMs: 3000,
});
export const INSTRUMENTS = Object.freeze({
  opticalEveryMs: 50, heatEveryMs: 100, laserEveryMs: 10,
  heatLateMs: 300, heatLateSdMs: 15,
  /** The heat camera's link stalls every half minute or so; frames taken in a stall arrive when it ends. */
  stallEveryMs: 30000, stallMinMs: 400, stallMaxMs: 2400,
  /** Tonight, the antenna garbles this share of each instrument's frames. */
  garbled: 0.002,
  exposureMs: 50,
});
/** A frame: 16 pixels, four of them on the plate. */
export const FRAME = Object.freeze({ pixels: 16, plate: Object.freeze([5, 6, 9, 10]), open: 100, closed: 20, heatPlate: 60, heatSky: 3 });
/** The truth the findings must recover: the plates stay as warm as before, and move this far at a dim. */
export const TRUTH = Object.freeze({ plateWarms: 0, plateMovesMm: -3, laserBaseMm: 25000 });
const SEED = 1;
const LAST_NIGHT_DAMAGED = Object.freeze([{ burst: 11, gap: 4 }, { burst: 17, gap: 3 }, { burst: 17, gap: 10 }]);
const TAIL_BURSTS = Object.freeze([139, 149, 151, 157]);

export function seededRandom(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare = null;
  next.normal = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u = 0; while (u === 0) u = next();
    const v = next(), r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
  return next;
}

/** The checksum a raw frame of format A carries over its pixels. */
export const checksumOf = pixels => { let s = 7; for (let i = 0; i < pixels.length; i++) s = (s * 31 + pixels[i] + i) % 65521; return s; };

/** A level that drifts from `from` to `to` over the recording, with a small random walk; one value per second. */
function drift(random, endMs, from, to, walkPerMin) {
  const n = Math.ceil(endMs / 1000) + 2, table = new Float64Array(n);
  let walk = 0;
  for (let i = 0; i < n; i++) { table[i] = from + (to - from) * (i * 1000 / endMs) + walk; walk += random.normal() * walkPerMin / Math.sqrt(60); }
  return table;
}
export const darkLevelAt = (table, t) => {
  const i = Math.min(table.length - 2, Math.max(0, Math.floor(t / 1000))), f = t / 1000 - i;
  return table[i] * (1 - f) + table[i + 1] * f;
};

function starSchedule(random, counts) {
  const dims = [], bursts = [];
  let t = STAR.leadMs;
  for (const count of counts) {
    const start = t;
    for (let i = 0; i < count; i++) {
      const len = STAR.dimMs + (random() * 2 - 1) * STAR.dimJitterMs;
      dims.push({ start: t, end: t + len, burst: bursts.length });
      t += len;
      if (i < count - 1) t += STAR.gapMs;
    }
    bursts.push({ count, start, end: t });
    t += STAR.burstGapMs;
  }
  return { dims, bursts, endMs: t - STAR.burstGapMs + STAR.tailMs };
}
function closedAt(dims) {
  return t => { let lo = 0, hi = dims.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (dims[m].end <= t) lo = m + 1; else if (dims[m].start > t) hi = m - 1; else return true; } return false; };
}
/** The middle of a chosen bright gap inside a chosen burst. */
const damagedTimes = (star, placed) => placed.map(({ burst, gap }) => {
  const index = star.bursts.findIndex(b => b.count === burst);
  const dims = star.dims.filter(d => d.burst === index);
  return (dims[gap].end + dims[gap + 1].start) / 2;
});

function opticalFrames(random, star, dark, { camera, garbled, damagedAt }) {
  const frames = [], closed = closedAt(star.dims), every = INSTRUMENTS.opticalEveryMs;
  for (let t = random() * every, seq = 0; t < star.endMs; t += every, seq++) {
    const bad = random() < garbled || damagedAt.some(d => d >= t - every / 2 && d < t + every / 2);
    const d = darkLevelAt(dark, t), isClosed = closed(t);
    const pixels = new Array(FRAME.pixels);
    for (let i = 0; i < FRAME.pixels; i++) pixels[i] = bad ? 0 : Math.round((FRAME.plate.includes(i) ? (isClosed ? FRAME.closed : FRAME.open) : 0) + d + random.normal() * 2);
    frames.push(camera === 'A2'
      ? { format: 'A2', seq, t, at: t, image: { px: pixels, exposureUs: INSTRUMENTS.exposureMs * 1000 }, ok: !bad }
      : { format: 'A', seq, t, at: t, pixels, exposureMs: INSTRUMENTS.exposureMs, checksum: bad ? -1 : checksumOf(pixels) });
  }
  return frames;
}
function heatFrames(random, star, dark) {
  const stalls = [];
  for (let s = random() * INSTRUMENTS.stallEveryMs; s < star.endMs; s += INSTRUMENTS.stallEveryMs * (0.5 + random()))
    stalls.push([s, s + INSTRUMENTS.stallMinMs + random() * (INSTRUMENTS.stallMaxMs - INSTRUMENTS.stallMinMs)]);
  const frames = [], closed = closedAt(star.dims), every = INSTRUMENTS.heatEveryMs;
  for (let t = random() * every, seq = 0; t < star.endMs; t += every, seq++) {
    const bad = random() < INSTRUMENTS.garbled;
    const d = darkLevelAt(dark, t), isClosed = closed(t);
    const thermal = new Array(FRAME.pixels);
    for (let i = 0; i < FRAME.pixels; i++) thermal[i] = bad ? 0 : Math.round((FRAME.plate.includes(i) ? FRAME.heatPlate + (isClosed ? TRUTH.plateWarms : 0) : FRAME.heatSky) + d + random.normal() * 2);
    const stall = stalls.find(([from, to]) => t >= from && t < to);
    const late = Math.max(250, Math.min(360, INSTRUMENTS.heatLateMs + random.normal() * INSTRUMENTS.heatLateSdMs));
    frames.push({ format: 'B', seq, t, at: (stall ? stall[1] : t) + late, thermal, check: bad ? 0 : 1 });
  }
  return frames.sort((x, y) => x.at - y.at);
}
const MM_PER_PS = 0.299792458;
function laserReadings(random, star, zero) {
  const readings = [], closed = closedAt(star.dims), every = INSTRUMENTS.laserEveryMs;
  for (let t = random() * every, seq = 0; t < star.endMs; t += every, seq++) {
    const bad = random() < INSTRUMENTS.garbled;
    const mm = TRUTH.laserBaseMm + (closed(t) ? TRUTH.plateMovesMm : 0) + darkLevelAt(zero, t) + random.normal() * 0.4;
    readings.push({ format: 'C', seq, t, at: t, flightPs: bad ? 0 : Math.round(mm * 2 / MM_PER_PS * 10) / 10, ok: !bad });
  }
  return readings;
}
export const millimetresOf = flightPs => flightPs * MM_PER_PS / 2;
export const flightPsOf = mm => mm * 2 / MM_PER_PS;

function generateLastNight() {
  const random = seededRandom(SEED * 7919 + 17);
  const star = starSchedule(random, PRIMES);
  const dark = { optical: drift(random, star.endMs, 0, 35, 0.3) };
  const optical = opticalFrames(random, star, dark.optical, { camera: 'A', garbled: 0, damagedAt: damagedTimes(star, LAST_NIGHT_DAMAGED) });
  return { id: 'last-night', camera: 'A', sources: { optical, heat: [], laser: [] }, dark, star };
}
function generateTonight(camera) {
  const random = seededRandom(SEED * 7919 + 4049);
  const star = starSchedule(random, TAIL_BURSTS);
  const dark = { optical: drift(random, star.endMs, 30, 33, 0.3), heat: drift(random, star.endMs, 5, 20, 0.3), laser: drift(random, star.endMs, 0, 5, 0.03) };
  const optical = opticalFrames(random, star, dark.optical, { camera, garbled: INSTRUMENTS.garbled, damagedAt: [] });
  return { id: 'tonight', camera, sources: { optical, heat: heatFrames(random, star, dark.heat), laser: laserReadings(random, star, dark.laser) }, dark, star };
}

const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) cache.set(key, deepFreeze(make())); return cache.get(key); };
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value) && !ArrayBuffer.isView(value)) { Object.freeze(value); Object.values(value).forEach(deepFreeze); }
  return value;
}
/** Last night's recording: the telescope's whole count. */
export const lastNight = () => once('last-night', generateLastNight);
/** Tonight's tail. `camera`: 'A' (as launched) or 'A2' (after Mara replaces the optical camera). */
export const tonight = ({ camera = 'A' } = {}) => once(`tonight-${camera}`, () => generateTonight(camera));
