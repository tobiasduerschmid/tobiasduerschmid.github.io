// Exercise 2 on one board (tmp/stargazer-exercise-2/design.md, section 6): the kinds of data that flow in a pipe, and
// the filters of the palette. Each filter is a small step function over one item at a time; the replay
// (new-instrument-board-replay.mjs) decides when it runs and what it costs.
import { FRAME, checksumOf, darkLevelAt, millimetresOf, flightPsOf } from './new-instrument-board-recordings.mjs';

/** What flows in a pipe. The common format is everything after Unpack; passing it through a pipe costs PIPE_MS. */
export const KINDS = Object.freeze({
  A: 'a raw frame A', A2: 'a raw frame A2', B: 'a raw frame B', C: 'a raw reading C',
  frame: 'a common frame (the time, the picture, a mark if damaged)',
  sample: 'a sample (time, one number)',
  dim: 'a dim', burst: 'a burst',
});
export const COMMON_KINDS = Object.freeze(['frame', 'sample', 'dim', 'burst']);
const COMMON = new Set(COMMON_KINDS);
const isCommon = kind => COMMON.has(kind);
export const PIPE_MS = 1.75;
/** Each filter's work per item, in ms, before the pipe's cost. */
export const WORK_MS = Object.freeze({ unpack: 1, drop: 0.5, calibrate: 0.5, measure: 2, measureLaser: 0.5, detect: 1, count: 0.05, match: 0.5, store: 0.5 });
export const STORE_SCAN_MS_PER_ITEM = 0.0005;
/** Measure the plate: the light above this level, per pixel. */
export const EDGE_LEVEL = 10;
/** Detect dims: a sample below this is a dim. */
export const DIM_BELOW = 200;
/** Count bursts: a gap longer than this ends a burst. */
export const BURST_GAP_MS = 1500;
/** Match: the partner's samples this long before a dim are what it compares with. */
export const BEFORE_MS = 300;

const SENSOR = Object.freeze({ A: 'optical', A2: 'optical', B: 'heat', C: 'laser' });
const plateLight = pixels => { let s = 0; for (let i = 0; i < pixels.length; i++) if (pixels[i] > EDGE_LEVEL) s += pixels[i] - EDGE_LEVEL; return s; };
const pictureOf = raw => (raw.format === 'A' ? raw.pixels : raw.format === 'A2' ? raw.image.px : raw.thermal);
/**
 * Whether a raw frame's check holds. A garbled frame of format A arrives with a checksum that cannot match (-1); every
 * filter that writes format A writes the checksum of what it wrote, so checking the sign stands for recomputing it.
 */
const rawIsIntact = raw => (raw.format === 'A' ? raw.checksum >= 0 : raw.format === 'B' ? raw.check === 1 : raw.ok);
/** Whether an item carries a damage mark: a raw frame whose check fails, or a reading marked damaged. */
export const isMarked = item => (item.format ? !rawIsIntact(item) : item.damaged === true);
/** Whether a frame is dark all over, as a garbled frame reads. */
export const isDark = item => {
  const px = item.format ? (item.format === 'C' ? null : pictureOf(item)) : item.pixels;
  if (!px) return false;
  for (let i = 0; i < px.length; i++) if (px[i] > 0) return false;
  return true;
};
const darkOf = (context, sensor, t) => darkLevelAt(context.recording.dark[sensor], t);

/** A filter that turns one item into at most one. */
const each = (job, stage, ports, emits, work, transform) => ({
  job, stage, ports, emits: typeof emits === 'function' ? emits : () => emits, work,
  makeStep: context => ({ take(port, item, now, emit) { const out = transform(item, context); if (out) emit(out); } }),
});

// ---------------------------------------------------------------- general filters, over the common format
const unpack = format => each(`Unpack ${format}`, 'unpack', [[format]], format === 'C' ? 'sample' : 'frame', WORK_MS.unpack, raw => (format === 'C'
  ? { kind: 'sample', sensor: 'laser', unit: 'mm', t: raw.t, value: millimetresOf(raw.flightPs), damaged: !raw.ok }
  : { kind: 'frame', sensor: SENSOR[format], t: raw.t, pixels: pictureOf(raw), damaged: !rawIsIntact(raw) }));
const drop = each('Drop damaged', 'drop', [['frame', 'sample']], kinds => kinds[0], WORK_MS.drop, item => (item.damaged ? null : item));
/** Calibrate writes a fresh reading: a damage mark does not survive it. */
const calibrate = each('Calibrate', 'calibrate', [['frame', 'sample']], kinds => kinds[0], WORK_MS.calibrate, (item, context) => {
  const d = darkOf(context, item.sensor, item.t);
  return item.pixels
    ? { kind: 'frame', sensor: item.sensor, t: item.t, pixels: item.pixels.map(v => v - d) }
    : { kind: 'sample', sensor: item.sensor, unit: item.unit, t: item.t, value: item.value - d };
});
/** Measure makes a new sample from the picture: it does not carry a mark on. */
const measure = each('Measure the plate', 'measure', [['frame']], 'sample', WORK_MS.measure, frame =>
  ({ kind: 'sample', sensor: frame.sensor, unit: frame.sensor === 'heat' ? 'heat' : 'light', t: frame.t, value: plateLight(frame.pixels) }));

// ---------------------------------------------------------------- legacy filters and their copies: one raw format each
const dropRaw = format => each(`Drop damaged ${format}`, 'drop', [[format]], format, WORK_MS.drop, raw => (rawIsIntact(raw) ? raw : null));
/** Calibrate A writes a frame of format A again, with a fresh checksum over its new pixels. */
const calibrateRaw = format => each(`Calibrate ${format}`, 'calibrate', [[format]], format, WORK_MS.calibrate, (raw, context) => {
  const d = darkOf(context, SENSOR[format], raw.t);
  if (format === 'C') return { ...raw, flightPs: raw.flightPs - flightPsOf(d) };
  const px = pictureOf(raw).map(v => v - d);
  if (format === 'A') return { ...raw, pixels: px, checksum: checksumOf(px) };
  if (format === 'A2') return { ...raw, image: { ...raw.image, px } };
  return { ...raw, thermal: px };
});
const measureRaw = format => each(`Measure ${format}`, 'measure', [[format]], 'sample', format === 'C' ? WORK_MS.measureLaser : WORK_MS.measure, raw => (format === 'C'
  ? { kind: 'sample', sensor: 'laser', unit: 'mm', t: raw.t, value: millimetresOf(raw.flightPs) }
  : { kind: 'sample', sensor: SENSOR[format], unit: format === 'B' ? 'heat' : 'light', t: raw.t, value: plateLight(pictureOf(raw)) }));

// ---------------------------------------------------------------- the rest of the chain
const detect = {
  job: 'Detect dims', stage: 'detect', ports: [['sample']], emits: () => 'dim', work: WORK_MS.detect,
  makeStep: context => {
    let open = null;
    const frameMs = 50;
    const close = emit => { emit({ kind: 'dim', t: open.t, end: open.last + frameMs, partners: {} }); open = null; };
    return {
      take(port, sample, now, emit) {
        if (sample.value < DIM_BELOW) { if (!open) open = { t: sample.t, last: sample.t }; open.last = sample.t; }
        else if (open) close(emit);
      },
      finish(now, emit) { if (open) close(emit); },
    };
  },
};
const count = {
  job: 'Count bursts', stage: 'count', ports: [['dim']], emits: () => 'burst', work: WORK_MS.count,
  makeStep: () => {
    let dims = [];
    const close = emit => { emit({ kind: 'burst', t: dims[0].t, end: dims[dims.length - 1].end, count: dims.length, dims }); dims = []; };
    return {
      take(port, dim, now, emit) { if (dims.length && dim.t - dims[dims.length - 1].end > BURST_GAP_MS) close(emit); dims.push(dim); },
      finish(now, emit) { if (dims.length) close(emit); },
    };
  },
};

/** The first index in `rows` (sorted by t) whose t is at least `t`. */
function firstAtOrAfter(rows, t, from = 0) { let lo = from, hi = rows.length; while (lo < hi) { const m = (lo + hi) >> 1; if (rows[m].t < t) lo = m + 1; else hi = m; } return lo; }
/** The partner's samples over a dim against those just before it, or null when either is missing. */
export function compare(rows, dim, from = 0) {
  let during = 0, nDuring = 0, before = 0, nBefore = 0;
  for (let i = firstAtOrAfter(rows, dim.t - BEFORE_MS, from); i < rows.length && rows[i].t < dim.end; i++) {
    if (rows[i].t >= dim.t) { during += rows[i].value; nDuring++; } else { before += rows[i].value; nBefore++; }
  }
  if (!nDuring || !nBefore) return null;
  return { change: during / nDuring - before / nBefore, level: during / nDuring, samples: nDuring, unit: rows[0].unit };
}
const insertByTime = (rows, sample) => {
  let i = rows.length;
  while (i > 0 && rows[i - 1].t > sample.t) i--;
  if (i === rows.length) rows.push(sample); else rows.splice(i, 0, sample);
};

/**
 * Match: pairs each dim, or each dim of a burst, with the partner stream's samples over it. It keeps the partner's
 * samples, and lets items go in order: each as soon as the partner stream has passed the dim's end, or without a
 * partner once it has waited `window` ms. Waiting is not work. Its partner is named by `params.name`.
 */
const match = {
  job: 'Match', stage: 'match', ports: [['dim', 'burst'], ['sample']], emits: kinds => kinds[0], work: WORK_MS.match, inputs: 2,
  makeStep: context => {
    const window = context.params.window ?? 0, name = context.params.name ?? 'partner';
    let rows = [], head = 0, latest = -Infinity, lastEnd = -Infinity;
    const waiting = [];
    const pair = dim => ({ ...dim, partners: { ...dim.partners, [name]: compare(rows, dim, head) } });
    const unpaired = dim => ({ ...dim, partners: { ...dim.partners, [name]: null } });
    const letGo = (now, emit, timedOut) => {
      while (waiting.length) {
        const w = waiting[0], covered = latest >= w.end;
        if (!covered && !(timedOut && w.deadline <= now)) break;
        waiting.shift();
        const item = w.item, tie = covered ? pair : unpaired;
        emit(item.kind === 'burst' ? { ...item, dims: item.dims.map(tie) } : tie(item));
        lastEnd = Math.max(lastEnd, w.end);
      }
      while (head < rows.length && rows[head].t < lastEnd - BEFORE_MS) head++;
      if (head > 2048) { rows = rows.slice(head); head = 0; }
      context.stats.held = Math.max(context.stats.held ?? 0, rows.length - head);
    };
    return {
      take(port, item, now, emit) {
        if (port === 1) { insertByTime(rows, item); latest = Math.max(latest, item.t); }
        else { waiting.push({ item, end: item.end, deadline: now + window }); if (latest < item.end) context.setTimer(now + window); }
        letGo(now, emit, false);
      },
      timer(now, emit) { letGo(now, emit, true); },
      finish(now, emit) { letGo(Infinity, emit, true); },
    };
  },
};

/**
 * Report, on the bridge: one line per burst, with one column for each partner Match attached. With `kitesPatch` it
 * also prints the optical camera's exposure time, which it reads from the camera's raw recording around the pipe,
 * not through a port. A burst the store reports again replaces its line.
 */
const report = {
  job: 'Report', stage: 'report', ports: [['burst']], emits: () => 'report', work: 0, sink: true,
  makeStep: context => {
    const byStart = new Map();
    return {
      take(port, burst, now) {
        const partners = {};
        for (const name of new Set(burst.dims.flatMap(d => Object.keys(d.partners)))) {
          const got = burst.dims.map(d => d.partners[name]).filter(Boolean);
          // The change at a dim, and the level itself while the plates are closed (a mirror stays cold: a level).
          if (got.length) partners[name] = { dims: got.length, change: got.reduce((s, p) => s + p.change, 0) / got.length,
            level: got.reduce((s, p) => s + p.level, 0) / got.length, unit: got[0].unit };
        }
        const line = { start: burst.t, end: burst.end, count: burst.count, at: byStart.get(burst.t)?.at ?? now, lastAt: now, partners };
        if (context.params.kitesPatch) {
          const frames = context.recording.sources.optical, raw = frames[firstAtOrAfter(frames, burst.end)];
          line.exposure = raw?.exposureMs === undefined ? 'unreadable' : `${raw.exposureMs} ms`;
        }
        if (byStart.has(burst.t)) Object.assign(byStart.get(burst.t), line);
        else { byStart.set(burst.t, line); context.report.push(line); }
      },
    };
  },
};

/**
 * The shared store, in place of Match and Count: branches write dims and samples into it. Its reader closes a burst
 * when a dim arrives long after the last one and asks the store for the burst's dims with every other stream's samples
 * over them; a sample that lands in a burst already reported makes it ask again. Asking scans what the store holds.
 * The store keeps what it holds from one replay to the next unless it is emptied.
 */
export const emptyStore = () => ({ tables: {}, size: 0 });
const store = {
  job: 'Shared store', stage: 'store', ports: [['dim', 'sample']], emits: () => 'burst', work: WORK_MS.store, inputs: 'many',
  makeStep: context => {
    const db = context.store;
    let last = null, burstStart = null;
    const reported = [];
    const ask = (range, self) => { if (!range.asked) { range.asked = true; self({ kind: 'question', range }); } };
    const answer = range => {
      const dims = (db.tables.dims ?? []).filter(d => d.t >= range.from && d.t <= range.to);
      const others = Object.entries(db.tables).filter(([name]) => name !== 'dims');
      return { kind: 'burst', t: range.from, end: range.to, count: dims.length,
        dims: dims.map(d => ({ ...d, partners: Object.fromEntries(others.map(([name, rows]) => [name, compare(rows, d)])) })) };
    };
    return {
      workFor: item => (item.kind === 'question' ? db.size * STORE_SCAN_MS_PER_ITEM : null),
      take(port, item, now, emit, self) {
        if (item.kind === 'question') { item.range.asked = false; return emit(answer(item.range)); }
        const table = item.kind === 'dim' ? 'dims' : item.sensor;
        insertByTime(db.tables[table] ??= [], item); db.size++;
        if (item.kind === 'dim') {
          if (last && item.t - last.end > BURST_GAP_MS) { const range = { from: burstStart, to: last.end }; reported.push(range); ask(range, self); }
          if (!last || item.t - last.end > BURST_GAP_MS) burstStart = item.t;
          last = item;
        } else {
          const range = reported.find(r => item.t >= r.from - BEFORE_MS && item.t < r.to);
          if (range) ask(range, self);
        }
      },
      finish(now, emit, self) { if (last) { const range = { from: burstStart, to: last.end }; reported.push(range); ask(range, self); last = null; } },
    };
  },
};

/** The palette. The legacy filters read format A; their copies B, A2 and C; the general ones the common format. */
export const FILTERS = Object.freeze({
  unpackA: unpack('A'), unpackA2: unpack('A2'), unpackB: unpack('B'), unpackC: unpack('C'),
  drop, calibrate, measure,
  dropA: dropRaw('A'), calibrateA: calibrateRaw('A'), measureA: measureRaw('A'),
  dropA2: dropRaw('A2'), calibrateA2: calibrateRaw('A2'), measureA2: measureRaw('A2'),
  dropB: dropRaw('B'), calibrateB: calibrateRaw('B'), measureB: measureRaw('B'),
  dropC: dropRaw('C'), calibrateC: calibrateRaw('C'), measureC: measureRaw('C'),
  detect, count, match, store, report,
});
/** The time a filter spends on one item that reaches it in `kind`. */
export const msPerItem = (filter, kind) => filter.work + (isCommon(kind) ? PIPE_MS : 0);
