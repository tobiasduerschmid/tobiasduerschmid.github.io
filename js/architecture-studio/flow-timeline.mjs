/**
 * A run's flow as a pipeline stage draws it at a moment. Pure.
 *
 * A timeline is the simulator's flow of the first run (contracts.ts `RunFlow`) or a page's own, in the same shape:
 *   { windowMs, items: [{ connection, sentMs, mark? }], services: [{ instance, admittedMs, startMs, endMs, mark? }] }
 * and a page's annotations of it, which `withAnnotations` lays over it without touching the motion:
 *   marks  [{ connection, fromMs, toMs, mark }]  the items a pipe carried in that time carry `mark`
 *   holds  [{ instance, port, fromMs, toMs }]    a box holding items at a port, waiting
 *   labels { [instance]: words }                 a short line on a box
 *   traces { [instance]: [words] }               lasting counts under a box ("3 damaged passed"), the game's own
 * Times are model milliseconds from the loop's start.
 *
 * The drawing's one convention: every item moves along its pipe at one speed, a pipe of span 1 (the stage's shortest)
 * crossed in `pipeMs` of model time after the item was sent, so a pipe shows its stream's rate as its density and a
 * longer pipe holds more items, not faster ones. Everything else is the run's: an item crosses a box in its service time,
 * and the queue in front of a box is the items admitted there and not started.
 */
import { ensure } from './exercise-error.mjs';

export const flowMarks = Object.freeze(['damaged', 'late', 'unpaired', 'doubled']);
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isTime = value => Number.isFinite(value) && value >= 0;

/** The first index of sorted `values` above `bound` (with `inclusive`, at or above). */
function firstAbove(values, bound, inclusive = false) {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (inclusive ? values[middle] < bound : values[middle] <= bound) low = middle + 1;
    else high = middle;
  }
  return low;
}
const countUpTo = (values, bound) => firstAbove(values, bound);

/** `timeline` read: throws an ExerciseError that names what is wrong. */
export function readTimeline(raw) {
  ensure(isRecord(raw), 'timeline', 'Write the timeline as a map.');
  for (const [index, item] of (raw.items ?? []).entries()) {
    ensure(typeof item?.connection === 'string', `timeline.items[${index}].connection`, 'Name the connection.');
    ensure(isTime(item.sentMs), `timeline.items[${index}].sentMs`, 'Write sentMs as a time in ms.');
  }
  for (const [index, item] of (raw.services ?? []).entries()) {
    ensure(typeof item?.instance === 'string', `timeline.services[${index}].instance`, 'Name the instance.');
    ensure(['admittedMs', 'startMs', 'endMs'].every(key => isTime(item[key])) && item.admittedMs <= item.startMs && item.startMs <= item.endMs,
      `timeline.services[${index}]`, 'Write admittedMs ≤ startMs ≤ endMs, in ms.');
  }
  for (const [index, mark] of (raw.marks ?? []).entries()) {
    ensure(flowMarks.includes(mark?.mark), `timeline.marks[${index}].mark`, `Write one of ${flowMarks.join(', ')}.`);
    ensure(typeof mark.connection === 'string' && isTime(mark.fromMs) && isTime(mark.toMs), `timeline.marks[${index}]`, 'Give its connection, fromMs and toMs.');
  }
  for (const [index, hold] of (raw.holds ?? []).entries()) {
    ensure(typeof hold?.instance === 'string' && isTime(hold.fromMs) && isTime(hold.toMs), `timeline.holds[${index}]`, 'Give its instance, fromMs and toMs.');
  }
  ensure(raw.labels === undefined || (isRecord(raw.labels) && Object.values(raw.labels).every(text => typeof text === 'string')),
    'timeline.labels', 'Write a map from an instance to words.');
  ensure(raw.traces === undefined || (isRecord(raw.traces) && Object.values(raw.traces).every(lines => Array.isArray(lines)
    && lines.every(line => typeof line === 'string'))), 'timeline.traces', 'Write a map from an instance to a list of words.');
  ensure(raw.durationMs === undefined || (isTime(raw.durationMs) && raw.durationMs > 0), 'timeline.durationMs', 'Write durationMs in ms.');
  readRunState(raw);
  return {
    ...(raw.items && { items: raw.items }), ...(raw.services && { services: raw.services }),
    ...((raw.durationMs ?? raw.windowMs) && { windowMs: raw.durationMs ?? raw.windowMs }),
    marks: raw.marks ?? [], holds: raw.holds ?? [], labels: raw.labels ?? {}, traces: raw.traces ?? {},
    queues: raw.queues ?? [], states: raw.states ?? [], onBus: raw.onBus ?? [], lost: raw.lost ?? [],
  };
}

/** The tones a component can be in, each with its own sign on the stage and in the legend. */
export const runTones = Object.freeze(['works', 'waiting', 'paused', 'idle']);

/**
 * A connector stage's state in a page's run (exercise 3), every time in model ms:
 *   queues [{ connector, receiver?, atMs, held: [item] }]   what waits in a queue from then on
 *   states [{ instance, atMs, tone, words?, waitsFor? }]     what a component does from then on
 *   onBus  [{ connector, fromMs, toMs, item }]               a picture the bus is carrying
 *   lost   [{ connector, receiver?, atMs, item }]            a picture a full queue lost
 */
function readRunState(raw) {
  for (const [index, entry] of (raw.queues ?? []).entries()) {
    ensure(typeof entry?.connector === 'string' && isTime(entry.atMs) && Array.isArray(entry.held), `timeline.queues[${index}]`,
      'Give its connector, atMs and held (the items waiting, oldest first).');
  }
  for (const [index, entry] of (raw.states ?? []).entries()) {
    ensure(typeof entry?.instance === 'string' && isTime(entry.atMs), `timeline.states[${index}]`, 'Give its instance and atMs.');
    ensure(runTones.includes(entry.tone), `timeline.states[${index}].tone`, `Write one of ${runTones.join(', ')}.`);
  }
  for (const [index, entry] of (raw.onBus ?? []).entries()) {
    ensure(typeof entry?.connector === 'string' && isTime(entry.fromMs) && isTime(entry.toMs), `timeline.onBus[${index}]`, 'Give its connector, fromMs and toMs.');
  }
  for (const [index, entry] of (raw.lost ?? []).entries()) {
    ensure(typeof entry?.connector === 'string' && isTime(entry.atMs), `timeline.lost[${index}]`, 'Give its connector and atMs.');
  }
}

/** The key of a queue on the stage: a connector, or a bus's queue for one receiver. */
export const queueKey = (connector, receiver) => (receiver ? `${connector}:${receiver}` : connector);

/**
 * The run's state at `ms`: each queue's waiting items, each queue's losses so far, each component's tone, and what each
 * bus carries now.
 */
export function runStateAt(indexed, ms) {
  const latest = (list, keyOf) => {
    const found = new Map();
    for (const entry of list) {
      if (entry.atMs > ms) continue;
      const key = keyOf(entry);
      if (!found.has(key) || found.get(key).atMs <= entry.atMs) found.set(key, entry);
    }
    return found;
  };
  const queues = new Map([...latest(indexed.queues ?? [], entry => queueKey(entry.connector, entry.receiver))].map(([key, entry]) => [key, entry.held]));
  const lost = new Map();
  for (const entry of indexed.lost ?? []) {
    if (entry.atMs > ms) continue;
    const key = queueKey(entry.connector, entry.receiver);
    lost.set(key, (lost.get(key) ?? 0) + 1);
  }
  const states = latest(indexed.states ?? [], entry => entry.instance);
  const onBus = new Map();
  for (const entry of indexed.onBus ?? []) {
    if (entry.fromMs > ms || entry.toMs <= ms) continue;
    onBus.set(entry.connector, [...(onBus.get(entry.connector) ?? []), entry.item]);
  }
  return { queues, lost, states, onBus };
}

const groupBy = (list, key) => {
  const groups = new Map();
  for (const item of list) {
    if (!groups.has(item[key])) groups.set(item[key], []);
    groups.get(item[key]).push(item);
  }
  return groups;
};

/** `timeline` indexed for drawing: its items by pipe in sending order, its services by box in starting order. */
export function indexTimeline(timeline) {
  const pipes = new Map([...groupBy(timeline.items ?? [], 'connection')].map(([id, items]) => {
    const sorted = [...items].sort((left, right) => left.sentMs - right.sentMs);
    return [id, { items: sorted, sent: sorted.map(item => item.sentMs) }];
  }));
  const cards = new Map([...groupBy(timeline.services ?? [], 'instance')].map(([id, services]) => {
    const sorted = [...services].sort((left, right) => left.startMs - right.startMs);
    return [id, {
      services: sorted, starts: sorted.map(item => item.startMs),
      admitted: sorted.map(item => item.admittedMs).sort((left, right) => left - right),
    }];
  }));
  const durations = (timeline.services ?? []).map(item => item.endMs);
  return {
    windowMs: timeline.windowMs ?? Math.max(1, ...(timeline.items ?? []).map(item => item.sentMs), ...durations),
    pipes, cards, marks: [], holds: [], labels: new Map(), traces: new Map(),
  };
}

/** `indexed` with a page's annotations in place of any before (readTimeline's `marks`, `holds`, `labels`). */
export function withAnnotations(indexed, { marks = [], holds = [], labels = {}, traces = {}, queues = [], states = [], onBus = [], lost = [] } = {}) {
  return { ...indexed, marks: groupBy(marks, 'connection'), holds, labels: new Map(Object.entries(labels)), traces: new Map(Object.entries(traces)),
    queues, states, onBus, lost };
}

function markOf(indexed, connection, item) {
  if (item.mark) return item.mark;
  const marks = indexed.marks instanceof Map ? indexed.marks.get(connection) : undefined;
  return marks?.find(mark => item.sentMs >= mark.fromMs && item.sentMs < mark.toMs)?.mark;
}

/**
 * What to draw at model time `clockMs`: for each pipe the items on it (`at` from 0 at the sender to 1 at the receiver,
 * with any mark), for each box the items it serves (`at` across it) and how many wait in front of it, the holds and
 * labels in force. `spans` gives a pipe's length in spans (1 when left out). A pipe holding more than `densest` items
 * a span at once draws every k-th item; `thinned` names k.
 */
export function flowFrame(indexed, clockMs, { pipeMs, densest = 12, spans = new Map() }) {
  const pipes = new Map();
  const thinned = new Map();
  for (const [id, { items, sent }] of indexed.pipes) {
    const span = spans.get(id) ?? 1;
    const crossing = pipeMs * span;
    // The run loops: just after its start, the items sent just before its end are still crossing (no cut at the loop).
    const window = indexed.windowMs;
    const wrapped = window && clockMs < crossing ? [firstAbove(sent, window + clockMs - crossing), sent.length] : [0, 0];
    const from = firstAbove(sent, clockMs - crossing);
    const to = countUpTo(sent, clockMs);
    // Thinned by the pipe's rate over the run, not by the items on it now: the step, and the legend that states it, hold
    // still while a burst passes.
    const expected = window ? items.length / window * crossing : to - from;
    const step = Math.max(1, Math.ceil(expected / (densest * span)));
    if (step > 1) thinned.set(id, step);
    const shown = [];
    const add = (index, sentMs) => {
      const item = items[index];
      // Every k-th item by its place in the whole stream, so a thinned stream keeps its spacing as it moves.
      if (index % step) return;
      shown.push({ at: (clockMs - sentMs) / crossing, ...(markOf(indexed, id, item) && { mark: markOf(indexed, id, item) }) });
    };
    for (let index = wrapped[0]; index < wrapped[1]; index += 1) add(index, items[index].sentMs - window);
    for (let index = from; index < to; index += 1) add(index, items[index].sentMs);
    pipes.set(id, shown);
  }
  const cards = new Map();
  for (const [id, { services, starts, admitted }] of indexed.cards) {
    const serving = [];
    for (let index = countUpTo(starts, clockMs) - 1; index >= 0; index -= 1) {
      const service = services[index];
      if (service.endMs <= clockMs) {
        // Services start in order; one that ended long ago ends the search once the box is idle by then.
        if (clockMs - service.endMs > 1000) break;
        continue;
      }
      const span = service.endMs - service.startMs;
      serving.push({ at: span > 0 ? (clockMs - service.startMs) / span : 1, ...(service.mark && { mark: service.mark }) });
    }
    cards.set(id, { serving, queued: Math.max(0, countUpTo(admitted, clockMs) - countUpTo(starts, clockMs)) });
  }
  const holds = indexed.holds.filter(hold => clockMs >= hold.fromMs && clockMs < hold.toMs)
    .map(hold => ({ instance: hold.instance, port: hold.port }));
  return { pipes, cards, holds, labels: indexed.labels, thinned };
}

/**
 * The drawing time for one span of pipe that keeps a steady stream visible: the page's `pipeMs`, or more, so that a pipe
 * carrying the run's usual rate (the median over its pipes) holds at least STEADY_ITEMS items at every moment. With
 * fewer, each item crosses alone and every pipe of a periodic stream blinks empty in the same frame. One time for every
 * pipe, so the items still move at one speed and the density still shows each pipe's rate.
 */
export const STEADY_ITEMS = 2.5;
export function steadyCrossing(indexed, pipeMs) {
  const periods = [...indexed.pipes.values()].filter(pipe => pipe.items.length > 1)
    .map(pipe => indexed.windowMs / pipe.items.length).sort((left, right) => left - right);
  if (!periods.length) return pipeMs;
  const median = periods[Math.floor(periods.length / 2)];
  return Math.max(pipeMs, Math.round(median * STEADY_ITEMS));
}

/**
 * The still picture of `indexed`: each pipe's items a second over the window, and each box's longest queue, for reduced
 * motion and the game's still pictures, and for the stage's text alternative.
 */
export function flowSummary(indexed) {
  const seconds = indexed.windowMs / 1000;
  const pipes = new Map([...indexed.pipes].map(([id, { items }]) => [id, Math.round(items.length / seconds * 10) / 10]));
  const cards = new Map([...indexed.cards].map(([id, { services }]) => {
    // The queue is longest just before a start: count the items admitted before each start and not yet started.
    const admitted = services.map(item => item.admittedMs).sort((left, right) => left - right);
    let longestQueue = 0;
    services.forEach((service, started) => {
      longestQueue = Math.max(longestQueue, countUpTo(admitted, service.startMs) - started - 1);
    });
    return [id, { longestQueue: Math.max(0, longestQueue), served: services.length }];
  }));
  return { pipes, cards };
}
