// Exercise 2 on one board (tmp/stargazer-exercise-2/design.md, sections 6 and 9): replaying a recording through the
// student's pipeline.
//
// A design is data: { nodes: [{ id, filter, in: [ref, ...], params?, processor? }] }, where `filter` is a key of
// FILTERS, a ref is 'camera' (the optical camera), 'heat', 'laser' or another node's id, and `processor` is 1 (the
// default) or 2, the probe's spare. Nodes are listed so that every input comes before the node it feeds.
//
// Each processor is one worker: it takes the items that reach any of its filters in the order they arrive, one at a
// time, for the filter's work plus the pipe's cost if the item comes in the common format. The report is on the
// bridge and costs the probe nothing. Crossing from one processor to the other takes CROSSING_MS and no work.
import { FILTERS, KINDS, isDark, isMarked, msPerItem, emptyStore } from './new-instrument-board-filters.mjs';

export { emptyStore, KINDS };
export const SOURCES = Object.freeze({ camera: 'optical', heat: 'heat', laser: 'laser' });
export const CROSSING_MS = 1;
const sourceKind = (recording, ref) => (ref === 'camera' ? recording.camera : ref === 'heat' ? 'B' : 'C');
const isSource = ref => ref in SOURCES;

/**
 * Whether every pipe joins ports that agree, every input port has a pipe and every output feeds something.
 * Returns { ok, refusals: [{ node, problem: 'pipe' | 'open-port' | 'unknown', reason }], kinds: { [ref]: kind } }.
 */
export function checkPipes(design, recording) {
  const kinds = { camera: sourceKind(recording, 'camera'), heat: 'B', laser: 'C' };
  const refusals = [];
  const fed = new Set(design.nodes.flatMap(node => node.in));
  for (const node of design.nodes) {
    const filter = FILTERS[node.filter];
    if (!filter) { refusals.push({ node: node.id, problem: 'unknown', reason: `There is no filter "${node.filter}".` }); continue; }
    const needs = filter.inputs === 'many' ? 1 : filter.inputs ?? 1;
    if (node.in.length < needs) refusals.push({ node: node.id, problem: 'open-port', reason: `${filter.job} has an input port with no pipe.` });
    node.in.forEach((ref, i) => {
      const kind = kinds[ref];
      if (kind === undefined) return refusals.push({ node: node.id, problem: 'open-port', reason: `${filter.job}'s pipe comes from "${ref}", which is not there.` });
      const port = filter.ports[Math.min(i, filter.ports.length - 1)];
      if (!port.includes(kind)) refusals.push({ node: node.id, problem: 'pipe', reason: `${filter.job} takes ${port.map(k => KINDS[k]).join(' or ')}, but this pipe carries ${KINDS[kind]}.` });
    });
    kinds[node.id] = filter.emits(node.in.map(ref => kinds[ref]));
    if (!filter.sink && !fed.has(node.id)) refusals.push({ node: node.id, problem: 'open-port', reason: `${filter.job}'s output port has no pipe.` });
  }
  return { ok: refusals.length === 0, refusals, kinds };
}

/** The branch a node belongs to: the source it is fed from, or 'join' where streams meet. */
export function branchesOf(design) {
  const branch = {};
  for (const node of design.nodes) {
    const from = node.in.map(ref => (isSource(ref) ? SOURCES[ref] : branch[ref]));
    branch[node.id] = from.length === 1 ? from[0] : 'join';
  }
  return branch;
}

/** A first-in, first-out queue of items with a time each, consumed from the front. */
class TimedQueue {
  constructor() { this.items = []; this.head = 0; }
  push(item) { this.items.push(item); }
  get next() { return this.head < this.items.length ? this.items[this.head] : null; }
  shift() { const item = this.items[this.head++]; if (this.head > 4096) { this.items = this.items.slice(this.head); this.head = 0; } return item; }
}

/**
 * Replay `recording` through `design`. Options: `store`, a shared store kept between replays (a fresh one otherwise).
 * Returns:
 *   report      one line per burst: { start, end, count, at, lastAt, partners: { [name]: { dims, change, unit } }, exposure? }
 *   pipes       { [`${from}->${to}`]: { from, to, kind, items, marked, dark } }
 *   processors  { 1: { busy, longestWaitMs }, 2: ... }: busy is work over the recording's length
 *   filters     [{ id, job, branch, processor, items, msPerItem }]
 *   held        { [match id]: most samples it kept at once }
 *   recording   the recording replayed
 *   tap         with `tap: { fromMs, toMs, keep? }`: what the stage draws for that window (`keep`: each item too) (new-instrument-board-studio.mjs
 *               timelineOf): { items: [{ pipe, sentMs, damaged, unpaired }], holds: [{ node, fromMs, toMs }] }
 * Throws if the pipes do not agree (see checkPipes).
 */
export function replay(design, recording, { store = emptyStore(), tap = null } = {}) {
  const tapped = tap && { items: [], holds: [] };
  const inTap = time => tapped && time >= tap.fromMs && time < tap.toMs && tapped.items.length < 20000;
  const check = checkPipes(design, recording);
  if (!check.ok) throw new Error(check.refusals.map(r => r.reason).join(' '));
  const { kinds } = check;
  const branch = branchesOf(design);
  const report = [];
  const processor = () => ({
    queue: new TimedQueue(), work: 0, longestWaitMs: 0, done: Infinity, target: null, port: 0, item: null,
  });
  const processors = [null, processor(), processor()];
  const crossings = [null, new TimedQueue(), new TimedQueue()];
  let clock = 0;

  // The nodes as they run: each with its step, its processor, the time an item costs on each port, and its pipes out.
  const nodes = new Map();
  const timers = [];
  for (const node of design.nodes) {
    const filter = FILTERS[node.filter];
    const run = { node, filter, processor: filter.sink ? null : node.processor ?? 1, work: 0, items: 0, outs: [], finished: false,
      portMs: node.in.map(ref => msPerItem(filter, kinds[ref])) };
    run.context = { recording, params: node.params ?? {}, report, store, stats: {}, setTimer: time => run.timers.push(time) };
    run.timers = new TimedQueue();
    run.step = filter.makeStep(run.context);
    run.emit = item => {
      // Match: the dim it lets go now came in at the head of its arrivals; the time between is its hold.
      if (tapped && filter.stage === 'match' && run.arrivals.length) {
        const from = run.arrivals.shift();
        if (inTap(clock) || inTap(from)) tapped.holds.push({ node: node.id, fromMs: from, toMs: clock });
      }
      deliver(run.outs, item);
    };
    run.arrivals = [];
    run.self = item => arrive(run, 0, item);
    if (run.step.timer) timers.push(run);
    nodes.set(node.id, run);
  }
  const pipes = {};
  const outsOf = { camera: [], heat: [], laser: [] };
  for (const node of design.nodes) node.in.forEach((ref, port) => {
    const pipe = (pipes[`${ref}->${node.id}`] = { from: ref, to: node.id, kind: kinds[ref], items: 0, marked: 0, dark: 0 });
    const target = nodes.get(node.id), fromProcessor = isSource(ref) ? null : nodes.get(ref).processor;
    const cross = fromProcessor !== null && target.processor !== null && fromProcessor !== target.processor;
    (isSource(ref) ? outsOf[ref] : nodes.get(ref).outs).push({ target, port, pipe, cross });
  });
  const ignore = () => {};

  function deliver(outs, item) {
    for (let i = 0; i < outs.length; i++) {
      const { target, port, pipe, cross } = outs[i];
      pipe.items++;
      if (isMarked(item)) pipe.marked++;
      if (isDark(item)) pipe.dark++;
      if (inTap(clock)) tapped.items.push({ pipe: `${pipe.from}->${pipe.to}`, sentMs: clock, damaged: isMarked(item),
        unpaired: Boolean(item.partners && Object.values(item.partners).some(partner => partner === null)),
        // `tap.keep`: the item itself too, for the deck's readout of one burst (understand.mjs burstReadout).
        ...(tap.keep && { item, dark: isDark(item) }) });
      if (target.processor === null) target.step.take(port, item, clock, ignore);
      else if (cross) crossings[target.processor].push({ time: clock + CROSSING_MS, target, port, item });
      else arrive(target, port, item);
    }
  }
  function arrive(target, port, item) {
    const p = processors[target.processor];
    // Only waiting jobs need queue entries. While a finished filter emits,
    // the processor can be idle with older arrivals still ahead of this one.
    if (!p.target && !p.queue.next) return begin(p, target, port, item);
    p.queue.push({ target, port, item, arrived: clock });
    if (!p.target) startNext(p);
  }
  function startNext(p) {
    if (!p.queue.next) return;
    const job = p.queue.shift();
    p.longestWaitMs = Math.max(p.longestWaitMs, clock - job.arrived);
    begin(p, job.target, job.port, job.item);
  }
  function begin(p, target, port, item) {
    const ms = item.kind === 'question' ? target.step.workFor(item) : target.portMs[port];
    target.work += ms; target.items++; p.work += ms;
    p.target = target; p.port = port; p.item = item; p.done = clock + ms;
  }
  function finish(p) {
    const { target, port, item } = p;
    p.target = null; p.item = null; p.done = Infinity;
    if (tapped && target.filter.stage === 'match' && port === 0) target.arrivals.push(clock);
    target.step.take(port, item, clock, target.emit, target.self);
    if (!p.target) startNext(p);
  }

  // The event loop. Every stream of events is in time order on its own, so the next event is the earliest head.
  const sources = Object.keys(SOURCES).filter(ref => outsOf[ref].length).map(ref => {
    const items = recording.sources[SOURCES[ref]];
    return { outs: outsOf[ref], items, i: 0, at: items[0]?.at ?? Infinity };
  });
  // Only a delivery from a recording can change which source is next. Keep
  // source order for ties, ahead of processor completions, crossings and timers.
  let nextAt, next;
  function readNext() {
    nextAt = Infinity;
    next = null;
    for (const source of sources) {
      if (source.at < nextAt) { nextAt = source.at; next = source; }
    }
  }
  readNext();
  const SOURCE = 1, DONE = 2, CROSSING = 3, TIMER = 4;
  for (;;) {
    let best = nextAt, what = next ? SOURCE : 0, which = next;
    for (let pid = 1; pid <= 2; pid++) {
      const p = processors[pid];
      if (p.done < best) { best = p.done; what = DONE; which = p; }
      const q = crossings[pid];
      if (q.head < q.items.length && q.items[q.head].time < best) { best = q.items[q.head].time; what = CROSSING; which = q; }
    }
    for (let k = 0; k < timers.length; k++) { const q = timers[k].timers; if (q.head < q.items.length && q.items[q.head] < best) { best = q.items[q.head]; what = TIMER; which = timers[k]; } }
    if (what === 0) {
      const holding = design.nodes.map(node => nodes.get(node.id)).find(run => run.step.finish && !run.finished);
      if (!holding) break;
      holding.finished = true;
      clock = Math.max(recording.star.endMs, clock);
      holding.step.finish(clock, holding.emit, holding.self);
      continue;
    }
    clock = best;
    if (what === SOURCE) {
      deliver(which.outs, which.items[which.i++]);
      which.at = which.items[which.i]?.at ?? Infinity;
      readNext();
    } else if (what === DONE) finish(which);
    else if (what === CROSSING) { const c = which.shift(); arrive(c.target, c.port, c.item); }
    else { which.timers.shift(); which.step.timer(clock, which.emit); }
  }

  const span = recording.star.endMs;
  return {
    report, pipes, recording, ...(tapped && { tap: tapped }),
    processors: Object.fromEntries([1, 2].map(pid => [pid, { busy: processors[pid].work / span, longestWaitMs: processors[pid].longestWaitMs }])),
    filters: [...nodes.values()].filter(n => n.processor !== null).map(n => ({ id: n.node.id, job: n.filter.job, branch: branch[n.node.id], processor: n.processor, items: n.items, msPerItem: n.items ? n.work / n.items : n.portMs[0] })),
    held: Object.fromEntries([...nodes.values()].filter(n => n.filter.stage === 'match').map(n => [n.node.id, n.context.stats.held ?? 0])),
  };
}
