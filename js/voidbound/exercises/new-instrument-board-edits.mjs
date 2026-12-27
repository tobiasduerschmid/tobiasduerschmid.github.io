// Exercise 2 on one board: the edits the student makes through Kite's column, one at a time (design section 3), on a
// design in the replay's shape (new-instrument-board-replay.mjs). Pure: an edit takes a design and gives a new one,
// or a refusal with its reason. The kinds of data are the game's own check, not the Studio's: a pipe whose ports do
// not agree is refused at the edit, with the reason; a port left without a pipe is allowed, and judged at the replay.
//
// Edits:
//   { op: 'add', filter, after: ref }   a new box in the pipe out of `ref` (a box or a camera); `before: id` takes the
//                                        box's first input instead
//   { op: 'remove', node }              the box goes; what it fed takes its first input
//   { op: 'move', node, after | before } a one-input box taken out of its place and put in another
//   { op: 'connect', from: ref, to }    a pipe from `ref`'s output into `to`'s next free input port; `port` (0 or 1)
//                                        names the input port instead (the Studio's `dims` or `readings`)
//   { op: 'disconnect', from, to }      the pipe from `from` into `to` removed; `to`'s port is left open
// An `add` or a `move` may name the pipe it goes into, `into: { from, to }` (the Studio's insert and move), and an
// `add` the new box's `id` (the Studio names it).
//   { op: 'runs-on', node, processor }  1, or 2 (the probe's spare)
//   { op: 'window', node, ms }          Match's wait, one of WINDOWS
//   { op: 'general' }                   Change to general: every branch's copies become its Unpack and the general
//                                        filters, in the same order, as one edit (review B3)
import { FILTERS, KINDS } from './new-instrument-board-filters.mjs';
import { SOURCES, checkPipes } from './new-instrument-board-replay.mjs';
import { DEFAULT_WINDOW, WINDOWS } from './new-instrument-board-script.mjs';

/** The kinds only need the optical camera's format; the telescope and the probe's camera both write format A. */
const AS_RECORDED = Object.freeze({ camera: 'A' });
const RAW = new Set(['A', 'A2', 'B', 'C']);
export const isSource = ref => ref in SOURCES;

/** What each camera's pipe carries, and each box's output, as checkPipes finds them. */
export const kindsOf = design => checkPipes(design, AS_RECORDED).kinds;

const copy = design => ({ nodes: design.nodes.map(node => ({ ...node, in: [...node.in], ...(node.params && { params: { ...node.params } }) })) });
const nodeOf = (design, id) => design.nodes.find(node => node.id === id);
const consumersOf = (design, ref) => design.nodes.filter(node => node.in.includes(ref));
/** How many input ports a box has: Match two, the store as many as are connected (at least one), the rest one. */
export const portsOf = filter => (FILTERS[filter].inputs === 'many' ? Infinity : FILTERS[filter].inputs ?? 1);

/** A fresh id for a box of `filter`. */
function freshId(design, filter) {
  for (let k = 1; ; k++) if (!nodeOf(design, `${filter}-${k}`)) return `${filter}-${k}`;
}

/** Everything downstream of `ref`, `ref` included. */
function downstream(design, ref) {
  const seen = new Set([ref]);
  for (let grew = true; grew;) {
    grew = false;
    for (const node of design.nodes) if (!seen.has(node.id) && node.in.some(input => seen.has(input))) { seen.add(node.id); grew = true; }
  }
  return seen;
}

/** The nodes in an order where every input comes before the box it feeds, keeping the given order where it can. */
function inOrder(design) {
  const placed = new Set(), out = [];
  let rest = [...design.nodes];
  while (rest.length) {
    const ready = rest.find(node => node.in.every(ref => isSource(ref) || placed.has(ref) || !nodeOf(design, ref)));
    if (!ready) throw new Error('The design loops back on itself');
    out.push(ready); placed.add(ready.id); rest = rest.filter(node => node !== ready);
  }
  return { nodes: out };
}

/**
 * Why a pipe refused: which kind of mismatch it is, for Kite's line (script section 6.1). `raw`: a general filter on a
 * raw format; `copy`: a copy on another camera's format; `sample`: a filter that reads a raw format, after Measure;
 * `other`: anything else.
 */
function mismatch(design, refusal, kinds) {
  const node = nodeOf(design, refusal.node);
  const filter = FILTERS[node.filter];
  const port = node.in.findIndex((ref, i) => !filter.ports[Math.min(i, filter.ports.length - 1)].includes(kinds[ref]));
  const ref = node.in[port], kind = kinds[ref];
  const takes = filter.ports[Math.min(port, filter.ports.length - 1)];
  const takesRaw = takes.some(item => RAW.has(item));
  const kindOfMismatch = !takesRaw && RAW.has(kind) && takes.includes('frame') ? 'raw'
    : takesRaw && RAW.has(kind) ? 'copy' : takesRaw ? 'sample' : 'other';
  const reason = `${filter.job} takes ${takes.map(item => KIND_WORDS[item]).join(' or ')}, but this pipe carries ${KIND_WORDS[kind]}`;
  return { kind: kindOfMismatch, node: node.id, filter: filter.job, from: ref, carries: kind, takes, reason,
    ...(RAW.has(kind) && { format: kind }) };
}

/** The kinds of item in the words Kite uses for them (the engine's KINDS name their fields). */
export const KIND_WORDS = Object.freeze({
  A: 'raw frames of format A', A2: 'raw frames of format A2', B: 'raw frames of format B', C: 'raw readings of format C',
  frame: 'common frames', sample: 'one number per item', dim: 'dims', burst: 'bursts',
});
/**
 * Every refusal that is not a pipe whose kinds disagree, in the one phrase Kite says for it (x-refused-fixed,
 * u-refused-fixed): a closed set, so that each can be recorded once. A mismatch names its filter and its kinds instead.
 */
export const REFUSAL_PHRASES = Object.freeze({
  loop: 'that pipe would loop back into the chain it comes from',
  unknownFilter: 'there is no such filter in the palette',
  noPlace: 'there is no such place on the stage',
  noBox: 'there is no such box on the stage',
  sink: 'Report is where the chain ends, and without it no line reaches Sophia',
  cannotMove: 'that box cannot move',
  joins: 'a filter that joins two streams moves only by Remove and Add',
  itself: 'a box cannot move next to itself',
  feedsAlready: 'that pipe is already there',
  bridge: 'Report works on the bridge, not on the probe',
  processors: 'the probe has two processors',
  window: 'only Match has a window',
  dial: 'the dial has no such setting',
  general: 'every branch already reads common frames',
  matchFirst: 'Match takes the counted stream on its first port, so add it after Detect dims or Count bursts, then connect this to its second port',
  unknownEdit: 'there is no such edit',
  noPipe: 'there is no such pipe on the stage',
  // What the stage refuses before the game is asked (studio-interface.md section 4, `code`), and the phases' limits.
  notYet: 'first look into the pipes, then a filter can move',
  notNow: 'the design is built; nothing on the stage changes now',
  source: 'nothing comes before a camera: it is the source',
  openOutput: 'that box feeds two pipes, so drop the filter onto one of them',
  given: 'that part of the chain stays where it is',
  // The stage's "Every input port of … has a pipe already." (usability review, 13: Kite said "no such place" beside it).
  portsTaken: 'every input port of that box has a pipe already',
});
/** The phrase for a refusal of the stage's own, by its code. */
export const STUDIO_REFUSALS = Object.freeze({
  'not-now': 'notNow', invalid: 'noPlace', given: 'given', 'no-type': 'unknownFilter', 'no-pipe': 'noPipe', 'no-box': 'noBox',
  'no-host': 'processors', 'already-there': 'feedsAlready', source: 'source', measured: 'noPlace', 'open-output': 'openOutput', 'no-port': 'portsTaken',
});
export const studioRefusalPhrase = code => REFUSAL_PHRASES[STUDIO_REFUSALS[code] ?? 'noPlace'];
const refuse = (kind, reason, extra = {}) => ({ refused: { kind, reason, ...extra } });

/** The design checked after an edit: refused if a pipe now joins ports that do not agree. */
function checked(before, after) {
  let ordered;
  try { ordered = inOrder(after); } catch { return refuse('loop', REFUSAL_PHRASES.loop); }
  const was = new Set(checkPipes(before, AS_RECORDED).refusals.filter(r => r.problem === 'pipe').map(r => r.node + r.reason));
  const { refusals, kinds } = checkPipes(ordered, AS_RECORDED);
  const fresh = refusals.find(r => (r.problem === 'pipe' || r.problem === 'unknown') && !was.has(r.node + r.reason));
  if (fresh?.problem === 'unknown') return refuse('other', REFUSAL_PHRASES.unknownFilter);
  if (fresh) return { refused: mismatch(ordered, fresh, kinds) };
  return { design: ordered };
}

/** Put box `node` (already in `design`, with no place yet) after `ref` or before box `before`. */
function place(design, node, { after, before, into }) {
  // Into one pipe, from `into.from` to `into.to`: the box goes between them, and nothing else changes.
  if (into) {
    const target = nodeOf(design, into.to);
    const at = target?.in.indexOf(into.from) ?? -1;
    if (at < 0) return false;
    node.in = [into.from];
    target.in[at] = node.id;
    return true;
  }
  if (before !== undefined) {
    const target = nodeOf(design, before);
    if (!target || !target.in.length) return false;
    node.in = [target.in[0]];
    target.in[0] = node.id;
    return true;
  }
  if (!isSource(after) && !nodeOf(design, after)) return false;
  for (const consumer of consumersOf(design, after)) if (consumer !== node) consumer.in = consumer.in.map(ref => (ref === after ? node.id : ref));
  node.in = [after];
  return true;
}

/** Take box `id` out of its place: what it fed takes its first input, or loses the pipe if it had none. */
function detach(design, id) {
  const node = nodeOf(design, id);
  for (const consumer of consumersOf(design, id)) consumer.in = node.in.length ? consumer.in.map(ref => (ref === id ? node.in[0] : ref)) : consumer.in.filter(ref => ref !== id);
  node.in = [];
}

const job = (design, ref) => (isSource(ref) ? SOURCE_WORDS[ref] : FILTERS[nodeOf(design, ref)?.filter]?.job ?? ref);
/** How a sentence names a camera. */
export const SOURCE_WORDS = Object.freeze({ camera: 'the optical camera', heat: 'the heat camera', laser: 'the ranging laser' });

/** The design after `edit`, or `{ refused: { kind, reason, ... } }`. */
export function applyEdit(design, edit) {
  const next = copy(design);
  switch (edit.op) {
    case 'add': {
      if (!FILTERS[edit.filter] || edit.filter === 'report') return refuse('other', REFUSAL_PHRASES.unknownFilter);
      if (edit.id && nodeOf(next, edit.id)) return refuse('other', REFUSAL_PHRASES.noPlace);
      const node = { id: edit.id ?? freshId(next, edit.filter), filter: edit.filter, in: [] };
      if (edit.filter === 'match') {
        node.params = { window: DEFAULT_WINDOW, name: 'partner' };
        // Added after a stream that only its second port takes (a camera's numbers), Match would be refused for its
        // first port: say instead where it goes, which is true (the play-through: a false reason misled).
        const kind = kindsOf(design)[edit.after ?? edit.into?.from];
        const [first, second] = FILTERS.match.ports;
        if (kind && !first.includes(kind) && second.includes(kind)) return refuse('other', REFUSAL_PHRASES.matchFirst);
      }
      next.nodes.push(node);
      if (!place(next, node, edit)) return refuse('other', REFUSAL_PHRASES.noPlace);
      // The store does Count bursts' job (it closes each burst when it asks for it): put after Detect dims, it takes
      // Count's place, so the chain needs no edit that leaves Report without bursts in between.
      if (edit.filter === 'store') for (const count of consumersOf(next, node.id).filter(item => item.filter === 'count')) {
        detach(next, count.id);
        next.nodes = next.nodes.filter(item => item !== count);
      }
      return named(checked(design, next));
    }
    case 'remove': {
      const node = nodeOf(next, edit.node);
      if (!node) return refuse('other', REFUSAL_PHRASES.noBox);
      if (FILTERS[node.filter].sink) return refuse('other', REFUSAL_PHRASES.sink);
      detach(next, edit.node);
      next.nodes = next.nodes.filter(item => item.id !== edit.node);
      const bridged = checked(design, next);
      if (!bridged.refused || bridged.refused.kind === 'loop') return named(bridged);
      // The box's input does not fit what it fed (a copy taken out between raw frames and Match): the box goes all
      // the same, and what it fed loses that input, so a branch can be taken apart and built again (play-through 3, B).
      const cut = copy(design);
      // Only where nothing is left without an input (Match keeps its counted stream; Report never goes without one).
      if (consumersOf(cut, edit.node).some(consumer => consumer.in.every(ref => ref === edit.node))) return named(bridged);
      for (const consumer of consumersOf(cut, edit.node)) consumer.in = consumer.in.filter(ref => ref !== edit.node);
      cut.nodes = cut.nodes.filter(item => item.id !== edit.node);
      return named(checked(design, cut));
    }
    case 'move': {
      const node = nodeOf(next, edit.node);
      if (!node || FILTERS[node.filter].sink) return refuse('other', REFUSAL_PHRASES.cannotMove);
      if (node.in.length > 1 || portsOf(node.filter) > 1) return refuse('other', REFUSAL_PHRASES.joins);
      const target = edit.before ?? edit.after ?? edit.into?.to;
      if (target === edit.node || edit.into?.from === edit.node) return refuse('other', REFUSAL_PHRASES.itself);
      detach(next, edit.node);
      if (!place(next, node, edit)) return refuse('other', REFUSAL_PHRASES.noPlace);
      return checked(design, next);
    }
    case 'connect': {
      const to = nodeOf(next, edit.to);
      if (!to || (!isSource(edit.from) && !nodeOf(next, edit.from))) return refuse('other', REFUSAL_PHRASES.noBox);
      if (downstream(next, edit.to).has(edit.from)) return refuse('loop', REFUSAL_PHRASES.loop);
      if (to.in.includes(edit.from)) return refuse('other', REFUSAL_PHRASES.feedsAlready);
      const port = edit.port ?? to.in.length;
      if (port >= portsOf(to.filter) || to.in[port] !== undefined) {
        return refuse('port', `${FILTERS[to.filter].job} has no free input port`, { node: to.id, filter: FILTERS[to.filter].job, uses: job(next, to.in[port] ?? to.in.at(-1)) });
      }
      // A second port before the first is filled stays open until it is: the first is the counted stream.
      if (port > to.in.length) return refuse('other', REFUSAL_PHRASES.matchFirst);
      to.in[port] = edit.from;
      return named(checked(design, next));
    }
    case 'disconnect': {
      const to = nodeOf(next, edit.to);
      if (!to || !to.in.includes(edit.from)) return refuse('other', REFUSAL_PHRASES.noPipe);
      to.in = to.in.filter(ref => ref !== edit.from);
      return { design: next };
    }
    case 'runs-on': {
      const node = nodeOf(next, edit.node);
      if (!node) return refuse('other', REFUSAL_PHRASES.noBox);
      if (FILTERS[node.filter].sink) return refuse('other', REFUSAL_PHRASES.bridge);
      if (![1, 2].includes(edit.processor)) return refuse('other', REFUSAL_PHRASES.processors);
      if (edit.processor === 2) node.processor = 2; else delete node.processor;
      return { design: next };
    }
    case 'window': {
      const node = nodeOf(next, edit.node);
      if (!node || node.filter !== 'match') return refuse('other', REFUSAL_PHRASES.window);
      if (!WINDOWS.includes(edit.ms)) return refuse('other', REFUSAL_PHRASES.dial);
      node.params = { ...node.params, window: edit.ms };
      return { design: next };
    }
    case 'general': {
      const changed = toGeneral(next);
      if (!changed) return refuse('other', REFUSAL_PHRASES.general);
      return named(checked(design, next));
    }
    default: return refuse('other', REFUSAL_PHRASES.unknownEdit);
  }
}

const GENERAL_OF = Object.freeze({ drop: 'drop', calibrate: 'calibrate', measure: 'measure' });
/**
 * Change to general, in place: on each camera's branch, the run of filters that read its raw format becomes Unpack
 * for that format, then the general filters in the same order. Unpack C already gives samples, so Measure C goes.
 * Returns whether anything changed.
 */
function toGeneral(design) {
  let changed = false;
  for (const source of Object.keys(SOURCES)) {
    const run = [];
    let at = source;
    for (;;) {
      const next = consumersOf(design, at).find(node => /^(drop|calibrate|measure)(A2?|B|C)$/.test(node.filter) && node.in.length === 1);
      if (!next) break;
      run.push(next); at = next.id;
    }
    if (!run.length) continue;
    changed = true;
    const format = run[0].filter.match(/(A2?|B|C)$/)[1];
    const unpack = { id: freshId(design, `unpack${format}`), filter: `unpack${format}`, in: [source] };
    design.nodes.push(unpack);
    let previous = unpack.id;
    for (const node of run) {
      const stage = node.filter.replace(/(A2?|B|C)$/, '');
      if (format === 'C' && stage === 'measure') { detach(design, node.id); design.nodes = design.nodes.filter(item => item !== node); continue; }
      node.filter = GENERAL_OF[stage];
      node.in = [previous];
      previous = node.id;
    }
  }
  return changed;
}

/**
 * Each Match named after the stream it pairs with ('heat', 'laser'), as Report's columns are: a Match whose second
 * port is empty keeps the name it had.
 */
function named(result) {
  if (!result.design) return result;
  const branch = branchSources(result.design);
  for (const node of result.design.nodes) {
    if (node.filter !== 'match' || node.in.length < 2) continue;
    const partner = branch[node.in[1]];
    if (partner) node.params = { ...node.params, name: partner === 'optical' ? 'partner' : partner };
  }
  return result;
}

/** For every ref, the camera its stream comes from: 'optical', 'heat' or 'laser', or null where streams meet. */
export function branchSources(design) {
  const of = { ...Object.fromEntries(Object.entries(SOURCES).map(([ref, sensor]) => [ref, sensor])) };
  for (const node of inOrder(design).nodes) {
    const from = [...new Set(node.in.map(ref => of[ref]))];
    of[node.id] = node.in.length && from.length === 1 ? from[0] : null;
  }
  return of;
}

/** The boxes whose output no pipe takes (Report aside): a branch's end with nowhere to go yet. */
export function openEnds(design) {
  const fed = new Set(design.nodes.flatMap(node => node.in));
  return design.nodes.filter(node => !FILTERS[node.filter].sink && !fed.has(node.id));
}
/**
 * Whether the design needs a filter that joins two streams: a branch ends open and no join on the stage (a Match with
 * its second port free, a store) can take it. Every other box has one input, and the chain has it taken already.
 */
export function joinWanted(design) {
  const freeJoin = design.nodes.some(node => node.filter === 'store' || (node.filter === 'match' && node.in.length < portsOf('match')));
  return !freeJoin && openEnds(design).length > 0;
}

/** The cameras whose output no box takes, of those on the stage. */
export const unusedSources = (design, sources) => sources.filter(ref => !design.nodes.some(node => node.in.includes(ref)));

/** The words of a pipe, for a sentence: "Calibrate A → Drop damaged A". */
export const pipeWords = (design, from, to) => `${job(design, from)} → ${job(design, to)}`;
export const nameOf = job;

/** What a pipe from `from` into `to` would carry, in words: "a raw frame A". */
export const carriedBy = (design, ref) => KINDS[kindsOf(design)[ref]];

/**
 * A design's shape without its box ids: each box as its filter, processor and settings, with what feeds it in the
 * same terms. Two designs are the same if their shapes are: a box moved back to where it was is the same chain.
 */
function shapeOf(design) {
  const of = { camera: 'camera', heat: 'heat', laser: 'laser' };
  for (const node of inOrder(design).nodes) {
    of[node.id] = `${node.filter}${node.processor === 2 ? '@2' : ''}${node.params ? JSON.stringify(Object.entries(node.params).sort()) : ''}(${node.in.map(ref => of[ref] ?? ref).join(',')})`;
  }
  return design.nodes.map(node => of[node.id]).sort().join('|');
}
export const sameDesign = (a, b) => shapeOf(a) === shapeOf(b);
