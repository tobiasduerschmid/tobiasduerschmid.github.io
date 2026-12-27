/**
 * Exercise 2's stage as Architecture Studio in mission mode (tmp/stargazer-exercise-2/studio-interface.md): the game's
 * side, pure. The game's design stays the truth; the Studio draws it, the student edits it there, and every edit comes
 * back here to be judged.
 *
 * - studioId(gameId) / gameId(studioId): ids the Studio can hold (letters, digits, `_` and `-`, at most 18 characters).
 * - pipeKey(from, to): a pipe's id on the stage, `from--to` with Studio ids.
 * - studioDesign(design, { sources, measuredOn }): the Studio model the game hands it (one instance and type per box, the
 *   probe's processors, the instruments' periods; durations and pass-on ratios from one replay, so the simulator's motion
 *   and processor loads are the replay's).
 * - studioPipeline(design, { sources, goal, open }): `mission.pipeline` (rows, folds with the working branch open, at
 *   most MAX_COLUMNS columns, the palette of the goal, names, the kind of data on each pipe).
 * - fromStudioEdit(edit, design): the Studio's edit as the game's (new-instrument-board-edits.mjs), or null when the
 *   game has nothing to judge ('update').
 * - guardFor({ phase, sources }) → guard(edit, design): true, or the sentence Kite says for the refusal.
 * - timelineOf(design, { recording, windowMs, doubled }): what only the game knows, for `showFlow`: damaged, unpaired and
 *   late items on their pipes, Match holding, and a short line on a box.
 */
import { FILTERS, KINDS, msPerItem } from './new-instrument-board-filters.mjs';
import { INSTRUMENTS } from './new-instrument-board-recordings.mjs';
import { checkPipes, replay } from './new-instrument-board-replay.mjs';
import { applyEdit, branchSources, isSource, joinWanted, kindsOf, openEnds } from './new-instrument-board-edits.mjs';
import { DOES, PALETTE, PALETTE_GROUPS } from './new-instrument-board-script.mjs';
import { KITE_MINUTES } from './new-instrument-board-design.mjs';
import { said, saidAll } from './new-instrument-board-lines.mjs';
import { refusalLineIds, refusalValues } from './new-instrument-board-goals.mjs';
import { moveRefusalValues } from './new-instrument-board-understand.mjs';


/** The most columns the stage may have at 1280 by 720 (the Studio's measure for exercise 1's text size). */
export const MAX_COLUMNS = 7;
const SOURCE_NAMES = Object.freeze({ camera: 'Optical camera', heat: 'Heat camera', laser: 'Ranging laser' });
const ROW_OF = Object.freeze({ camera: 'optical', heat: 'heat', laser: 'laser' });
const ROW_LABELS = Object.freeze({ optical: 'Optical branch', heat: 'Heat branch', laser: 'Laser branch' });
const EVERY_MS = Object.freeze({ camera: INSTRUMENTS.opticalEveryMs, heat: INSTRUMENTS.heatEveryMs, laser: INSTRUMENTS.laserEveryMs });
const FOLDABLE = new Set(['unpack', 'drop', 'calibrate', 'measure']);

// ---------------------------------------------------------------- Ids

/** The game's box id as the Studio holds it: the long chain ids of the optical branch are shortened, reversibly. */
export const studioId = id => id.replace(/^optical(\d)-/, 'opt$1-');
export const gameId = id => id.replace(/^opt(\d)-/, 'optical$1-');
export const pipeKey = (from, to) => `${studioId(from)}--${studioId(to)}`;
/** A Studio pipe id back to the game's ends: `{ from, to }`. */
export function pipeEnds(connection) {
  const [from, to] = connection.replace(/--\d+$/, '').split('--');
  return to ? { from: gameId(from), to: gameId(to) } : null;
}
/** The Studio's type of a filter, as the palette names it: Calibrate A is `calibrateA`'s `CalibrateA`. */
export const typeOf = filter => filter.charAt(0).toUpperCase() + filter.slice(1);
export const filterOf = type => {
  const filter = type.charAt(0).toLowerCase() + type.slice(1);
  return FILTERS[filter] ? filter : null;
};
const SOURCE_TYPES = Object.freeze({ camera: 'OpticalCamera', heat: 'HeatCamera', laser: 'RangingLaser' });

// ---------------------------------------------------------------- The model

/**
 * The Studio model for `design`: every box an instance of its own type (its work plus the pipe's cost per item, and the
 * share of items it passes on, from one replay of `measuredOn`), the probe's two processors and a host each for the
 * cameras and the bridge, which cost the probe nothing, the cameras' periods, and room for ten thousand waiting items,
 * so an overloaded processor's queue grows as in the replay.
 */
export function studioDesign(design, { sources, measuredOn, palette = Object.keys(FILTERS) }) {
  const check = checkPipes(design, measuredOn);
  const kinds = check.kinds;
  // A design that cannot be replayed yet (a port still open while the student builds) is drawn with each box's work
  // and pipe, every item passed on.
  const measured = check.ok ? replay(design, measuredOn) : { pipes: {}, filters: [] };
  const { into, share: counts } = passCounts(design, measured);
  // Each box's time per item taken in, as the replay measured its work: the store's includes the queries it answers
  // and grows with what it holds, which the simulator knows only through this time.
  // Every other box's time is its work and the pipe's cost (Match's partner samples have their own handler).
  const stores = new Set(design.nodes.filter(node => node.filter === 'store').map(node => node.id));
  const intoAll = id => Object.values(measured.pipes).filter(pipe => pipe.to === id).reduce((sum, pipe) => sum + pipe.items, 0);
  const perItem = Object.fromEntries(measured.filters.filter(item => stores.has(item.id) && intoAll(item.id)).map(item => [item.id, (item.items * item.msPerItem) / intoAll(item.id)]));
  const types = [], instances = [], connections = [], workloads = [];
  for (const ref of sources) {
    types.push({ id: SOURCE_TYPES[ref], label: SOURCE_NAMES[ref], inputs: [{ id: 'tick', event: 'Tick' }], outputs: [{ id: 'out', event: 'Item' }],
      handlers: [{ input: 'tick', outcomes: [{ probability: 1, durationMs: 0, emit: ['out'] }] }] });
    instances.push({ id: ref, type: SOURCE_TYPES[ref], host: 'Probe', queue: 10000 });
    workloads.push({ id: `${ref}-items`, target: `${ref}.tick`, schedule: 'periodic', startMs: 0, intervalMs: EVERY_MS[ref], untilMs: 30000,
      completion: 'report.done', deadlineMs: 500 });
  }
  // Types are shared: a box uses its filter's own type (the palette's, `CalibrateB`) unless its time per item or its
  // share passed on differs, which gets a type of its own (`CalibrateB-2`); the Studio holds at most 32 types.
  const byKey = new Map();
  const typeFor = (filter, durationMs, ratio) => {
    const spec = typeSpec(filter, durationMs, ratio);
    // A design holds at most one store, and the Studio draws a box as a data store only when its type is the palette's
    // store type: the store keeps that one type, with the time its replay measured (the palette's entry shares it).
    const key = filter === 'store' ? 'store' : JSON.stringify([filter, spec]);
    if (!byKey.has(key)) {
      const base = typeOf(filter);
      const plain = filter === 'store' || JSON.stringify([filter, typeSpec(filter, defaultMs(filter), 1)]) === key;
      const id = plain ? base : `${base}-${[...byKey.values()].filter(type => type.id.startsWith(`${base}-`)).length + 2}`;
      byKey.set(key, { id, label: FILTERS[filter].job, ...spec });
    }
    return byKey.get(key).id;
  };
  for (const node of design.nodes) {
    const filter = FILTERS[node.filter];
    const durationMs = Math.round((perItem[node.id] ?? msPerItem(filter, kinds[node.in[0]])) * 1000) / 1000;
    const type = typeFor(node.filter, durationMs, counts[node.id] ?? 1);
    instances.push({ id: studioId(node.id), type, host: filter.sink ? 'Bridge' : node.processor === 2 ? 'Processor2' : 'Processor1', queue: 10000 });
  }
  // The palette's types, for a new box the student drops in: its work and pipe at the item it most likely takes, and
  // every item passed on. The game sends the measured type with the next design (`replaceDesign`).
  for (const filter of palette) if (FILTERS[filter] && !FILTERS[filter].sink) typeFor(filter, defaultMs(filter), 1);
  types.push(...byKey.values());
  const seen = new Map();
  for (const node of design.nodes) node.in.forEach((ref, port) => {
    const base = pipeKey(ref, node.id);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const toPort = portOf(node.filter, port);
    // The heat camera's frames come about 300 ms late: its pipe carries them so, and Match's holds follow.
    connections.push({ id: n > 1 ? `${base}--${n}` : base, from: `${studioId(ref)}.out`, to: `${studioId(node.id)}.${toPort}`, mode: 'queue', delayMs: ref === 'heat' ? INSTRUMENTS.heatLateMs : 0 });
  });
  const host = id => ({ id, slots: 1, idleW: 0, activeW: 0, downW: 0, mttfMs: null, mttrMs: null });
  return {
    version: 1, title: 'The probe’s analysis chain', types, instances,
    hosts: [host('Probe'), host('Processor1'), host('Processor2'), host('Bridge')],
    // No network links: with them the Studio wants a physical path between every pair of hosts (the cameras', the
    // processors', the bridge's); the crossing's 1 ms between the processors changes no load (CROSSING_MS).
    connections, workloads, experiment: { horizonMs: 30000, replications: 1, seed: 1 },
  };
}

/**
 * A filter's input ports on the stage: Match's two (the dims, and the other camera's readings, named in the words
 * Kite uses for them: play-through 4, item 15 found "partner" named nowhere), the store's one per camera (it takes
 * every stream written into it), and one for any other filter.
 */
const MATCH_INPUTS = Object.freeze(['dims', 'readings']);
const STORE_INPUTS = ['in', 'in2', 'in3'];
const inputsOf = filter => (FILTERS[filter].ports.length === 2 ? MATCH_INPUTS.map(id => ({ id, event: 'Item' }))
  : FILTERS[filter].inputs === 'many' ? STORE_INPUTS.map(id => ({ id, event: 'Item' })) : [{ id: 'in', event: 'Item' }]);
/** The port of `filter` that its `index`-th input pipe ends on. */
const portOf = (filter, index) => (FILTERS[filter].ports.length === 2 ? MATCH_INPUTS[index === 0 ? 0 : 1]
  : FILTERS[filter].inputs === 'many' ? STORE_INPUTS[index] ?? STORE_INPUTS.at(-1) : 'in');

/** A filter's time per item at the item it most likely takes, before a replay has measured it. */
const defaultMs = filter => Math.round(msPerItem(FILTERS[filter], FILTERS[filter].ports[0][0]) * 1000) / 1000;
/** A Studio type's ports and handlers for `filter`: Match passes a dim on, never a partner's sample; a box that passes
 *  on fewer items than it takes does so at that share. */
function typeSpec(filter, durationMs, ratio) {
  const spec = FILTERS[filter];
  const inputs = inputsOf(filter);
  const outputs = spec.sink ? [{ id: 'done', event: 'Item' }] : [{ id: 'out', event: 'Item' }];
  const passOn = [outputs[0].id];
  return { inputs, outputs, handlers: inputs.map(port => ({
    input: port.id,
    outcomes: port.id === MATCH_INPUTS[1] ? [{ probability: 1, durationMs, emit: [] }]
      : ratio < 1 ? [{ probability: ratio, durationMs, emit: passOn }, { probability: 1 - ratio, durationMs, emit: [] }]
        : [{ probability: 1, durationMs, emit: passOn }],
  })) };
}

/** Each box's share of items passed on, from one replay: items out over items into its first port (Report: none). */
function passCounts(design, { pipes }) {
  const into = {}, out = {};
  for (const pipe of Object.values(pipes)) {
    const node = design.nodes.find(item => item.id === pipe.to);
    if (node && node.in[0] === pipe.from) into[pipe.to] = (into[pipe.to] ?? 0) + pipe.items;
    out[pipe.from] = Math.max(out[pipe.from] ?? 0, pipe.items);
  }
  return { into, share: Object.fromEntries(design.nodes.filter(node => into[node.id]).map(node => [node.id, Math.min(1, (out[node.id] ?? 0) / into[node.id])])) };
}

// ---------------------------------------------------------------- The mission's pipeline

/**
 * Whether the list offers group `group` now. Design opens with the two ways to give heat what optical has (copies, or
 * general filters); the group that brings two cameras' data together comes once a branch ends open, with nothing
 * taking what its last filter hands on, or once a join is on the stage (pedagogy review, finding 6). From goal two on,
 * every group.
 */
export function groupOffered(group, design, goal) {
  if (group !== 'join' || goal !== 1) return true;
  return design.nodes.some(node => ['match', 'store'].includes(node.filter)) || openEnds(design).length > 0;
}

/**
 * `mission.pipeline` for `design`: a row per camera on the stage, each camera's run of filters folded into one card but
 * the branch being worked on (`open`), names, the kind of data on every pipe, and the palette of the goal. If the open
 * branch makes the stage wider than MAX_COLUMNS, it is folded too (the student can open it).
 */
export function studioPipeline(design, { sources, goal = 1, open = null, built = design }) {
  const branch = branchSources(design);
  const folds = {};
  for (const node of design.nodes) {
    const row = branch[node.id];
    if (!row || !FOLDABLE.has(FILTERS[node.filter].stage)) continue;
    // branchSources names a box's row: 'optical', 'heat' or 'laser'.
    (folds[row] ??= { label: ROW_LABELS[row], members: [] }).members.push(studioId(node.id));
  }
  let shown = open && folds[open] ? open : null;
  if (shown && columnsOf(design, folds, shown) > MAX_COLUMNS) shown = null;
  const palette = PALETTE.filter(entry => entry.from <= (typeof goal === 'number' ? goal : 3) && groupOffered(entry.group, design, goal));
  const kinds = kindsOf(design);
  const kindWords = {};
  for (const node of design.nodes) node.in.forEach(ref => { if (kinds[ref]) kindWords[pipeKey(ref, node.id)] = KINDS[kinds[ref]]; });
  const names = Object.fromEntries([...sources.map(ref => [ref, SOURCE_NAMES[ref]]), ...design.nodes.map(node => [studioId(node.id), nameOf(design, node)])]);
  return {
    rows: sources.map(ref => ({ id: ROW_OF[ref], label: ROW_LABELS[ROW_OF[ref]], source: ref })),
    folds, open: shown, names, kinds: kindWords,
    palette: palette.flatMap(entry => entry.filters.map(filter => ({ type: typeOf(filter), label: FILTERS[filter].job, does: DOES[filter],
      cost: costWords(filter, built), group: entry.group, ...(filter === 'store' && { store: true }) }))),
    // The list's groups that hold an entry of this goal, in the script's order; the join group first while it is wanted.
    groups: listOrder(design).filter(group => palette.some(entry => entry.group === group.id)),
  };
}

// The join group first while a branch ends open and no join on the stage has a free input for it: below the general
// filters it sat under the list's fold, and a student whose pipe into Report was refused never found it (play-through 4,
// item 1).
const listOrder = design => (joinWanted(design)
  ? [...PALETTE_GROUPS.filter(group => group.id === 'join'), ...PALETTE_GROUPS.filter(group => group.id !== 'join')]
  : PALETTE_GROUPS);

/**
 * What one more box of `filter` costs Kite from `built`, what he has built, as his clock counts it
 * (new-instrument-board-design.mjs minutesFor): wiring alone for a filter built already or on the ship's shelf; for a
 * general filter whose old optical one is built, a change of that one only once it goes, else writing it new; else
 * writing it (play-through 5, item 25: "1 min to wire" for an Unpack B only placed, "5 min" while the A filter stayed).
 */
export function costWords(filter, built) {
  const m = KITE_MINUTES;
  const have = new Set(built.nodes.map(node => node.filter));
  // In the list's words (the cost stands apart as a tag): what Kite spends on one more of these.
  if (have.has(filter) || ['detect', 'count', 'match', 'store'].includes(filter)) return `${m.wire} min to wire`;
  const legacy = { drop: 'dropA', calibrate: 'calibrateA', measure: 'measureA' }[filter];
  if (legacy && have.has(legacy)) return `new: ${m.write} min; or ${m.change} min as a change to ${FILTERS[legacy].job} once that goes, and ${m.lastNightAgain} min to run the whole count again`;
  return `new: ${m.write} min`;
}

/** A box's name on its card (and in Kite's column): its job, and for Match the stream it pairs (its window is the card's note). */
export function nameOf(design, node) {
  const filter = FILTERS[node.filter];
  if (node.filter !== 'match') return filter.job;
  // Named by the stream its second port pairs: what the student connected, whatever it was called when added.
  const partner = node.in[1] && (isSource(node.in[1]) ? ROW_OF[node.in[1]] : branchSources(design)[node.in[1]]);
  const of = partner ?? (node.params?.name && node.params.name !== 'partner' ? node.params.name : null);
  return of ? `Match (${of})` : 'Match';
}

/**
 * How many columns the stage takes with `folds`, only `open` drawn open: every box one column past the furthest box
 * feeding it, a fold's card in the column of its first member (as the Studio lays out a pipeline).
 */
export function columnsOf(design, folds, open) {
  const cardOf = new Map();
  for (const [id, fold] of Object.entries(folds)) if (id !== open) for (const member of fold.members) cardOf.set(gameId(member), `fold:${id}`);
  const card = ref => cardOf.get(ref) ?? ref;
  const column = new Map();
  const columnOf = (ref, seen = new Set()) => {
    const id = card(ref);
    if (column.has(id)) return column.get(id);
    if (isSource(ref)) { column.set(id, 0); return 0; }
    if (seen.has(ref)) return 0;
    seen.add(ref);
    const node = design.nodes.find(item => item.id === ref);
    // A folded card's column is its first member's; the members after it add none.
    const feeding = (node?.in ?? []).filter(input => card(input) !== id);
    const own = feeding.length ? Math.max(...feeding.map(input => columnOf(input, seen) + 1)) : 0;
    const at = id.startsWith('fold:') && column.has(id) ? Math.min(column.get(id), own) : own;
    column.set(id, at);
    return at;
  };
  for (const node of design.nodes) columnOf(node.id);
  return Math.max(...column.values()) + 1;
}

// ---------------------------------------------------------------- Edits and the guard

/** The Studio's edit as the game's edits (one, or several made as one), or null when the game has nothing to judge. */
export function fromStudioEdit(edit) {
  switch (edit.op) {
    case 'insert': {
      const filter = filterOf(edit.type);
      const into = edit.connection && pipeEnds(edit.connection);
      if (!filter) return { op: 'add', filter: edit.type };
      return into ? { op: 'add', filter, into, id: gameId(edit.instance) } : { op: 'add', filter, after: gameId(edit.after ?? ''), id: gameId(edit.instance) };
    }
    case 'remove': return { op: 'remove', node: gameId(edit.instance) };
    case 'move': return { op: 'move', node: gameId(edit.instance), into: pipeEnds(edit.connection) };
    case 'connect': {
      const [from] = edit.from.split('.');
      // Connect refused before a box was chosen (no box can take the pipe) names no `to`.
      if (!edit.to) return { op: 'connect', from: gameId(from) };
      const [to, port] = edit.to.split('.');
      return { op: 'connect', from: gameId(from), to: gameId(to), ...(MATCH_INPUTS.includes(port) ? { port: MATCH_INPUTS.indexOf(port) } : {}) };
    }
    case 'disconnect': return { op: 'disconnect', ...pipeEnds(edit.connection) };
    case 'host': {
      const processor = edit.host === 'Processor2' ? 2 : edit.host === 'Processor1' ? 1 : null;
      return { many: edit.instances.map(instance => ({ op: 'runs-on', node: gameId(instance), processor })) };
    }
    default: return null;
  }
}

/** What each phase lets the student change on the stage: Understand one move at a time, Design everything. */
const ALLOWED = Object.freeze({ understand: new Set(['move']), design: null });

/**
 * The guard the Studio asks before an edit: true, or the sentence Kite says for the refusal (the same words as his
 * line, so what is shown is what is said). `design()` is the game's design now.
 */
/**
 * The Studio's edits of one step (one edit, or a batch) as the game's edits, made in order on `design`. A removal of a
 * box that an earlier edit of the same step already took out is left out: the guard pairs a store with removing
 * Count bursts (`then`) so the Studio's design follows the game's, but the game's own "add store" takes Count out.
 */
export function gameEditsOf(studioEdits, design) {
  let next = design;
  const out = [];
  for (const one of studioEdits.map(fromStudioEdit).filter(Boolean).flatMap(edit => edit.many ?? [edit])) {
    if (one.op === 'remove' && !next.nodes.some(node => node.id === one.node)) continue;
    const result = applyEdit(next, one);
    if (!result.refused) next = result.design;
    out.push(one);
  }
  return out;
}

export function guardFor({ phase, design }) {
  return edit => {
    if (['undo', 'redo'].includes(edit.op)) return true;
    if (ALLOWED[phase] && !ALLOWED[phase].has(edit.op)) return said('x-refused-fixed', { reason: phase === 'understand' ? 'for now the chain only lets its filters be moved' : 'not here' }).text;
    const ours = fromStudioEdit(edit);
    if (!ours) return true;
    const was = design();
    let next = was;
    for (const one of ours.many ?? [ours]) {
      const result = applyEdit(next, one);
      // The words shown are the words Kite says: Understand's own line for a move whose kinds disagree.
      if (result.refused) return phase === 'understand' && result.refused.carries ? said('u-refused-1', moveRefusalValues(result.refused)).text : refusalSentence(result.refused, one, next);
      next = result.design;
    }
    // A box the game's edit also takes out (the store put after Detect dims takes Count bursts' place) goes in the
    // same step on the stage, so the Studio's design stays the game's.
    const gone = was.nodes.filter(node => !next.nodes.some(item => item.id === node.id) && !(ours.op === 'remove' && ours.node === node.id));
    return gone.length ? { then: gone.map(node => ({ op: 'remove', instance: studioId(node.id) })) } : true;
  };
}

/** Kite's words for a refusal of `edit` on `before`, as one sentence or two: the lines he says for it (goals.mjs). */
export function refusalSentence(refused, edit, before) {
  return saidAll(refusalLineIds(edit, refused, before), refusalValues(refused)).map(line => line.text).join(' ');
}

// ---------------------------------------------------------------- The flow: what only the game knows

/** When the window opens: two seconds before the first damaged item of the recording, or at the start. */
function windowStart(recording) {
  const firsts = Object.values(recording.sources).map(items => items.find(item => item.checksum !== undefined && item.checksum < 0)?.at).filter(Number.isFinite);
  return firsts.length ? Math.max(0, Math.min(...firsts) - 2000) : 0;
}

/**
 * The annotations for `showFlow` over a window of `windowMs` of `recording`, in model ms from the window's start: every
 * damaged item and every dim let go without its partner on its pipe, each line that reaches the report after the next
 * burst has ended, Match holding a dim, and `doubled` (the store read twice) as a line on the store.
 */
export function timelineOf(design, { recording, windowMs = 10000, doubled = false, pipeMs = 50, heat = null }) {
  if (!checkPipes(design, recording).ok) return { marks: [], holds: [], labels: {} };
  const fromMs = windowStart(recording), toMs = fromMs + windowMs;
  const run = replay(design, recording, { tap: { fromMs, toMs } });
  const rel = ms => Math.round(ms - fromMs);
  const marks = [];
  for (const item of run.tap.items) {
    const [from, to] = item.pipe.split('->');
    const mark = item.damaged ? 'damaged' : item.unpaired ? 'unpaired' : null;
    if (mark) marks.push({ connection: pipeKey(from, to), fromMs: rel(item.sentMs), toMs: rel(item.sentMs) + pipeMs, mark });
  }
  const report = design.nodes.find(node => FILTERS[node.filter].sink);
  const { star } = recording;
  for (const line of run.report) {
    const i = star.bursts.findIndex(burst => burst.start <= line.end && burst.end >= line.start);
    const deadline = star.bursts[i + 1]?.end ?? Infinity;
    if (line.at > deadline && line.at >= fromMs && line.at < toMs && report?.in[0]) marks.push({ connection: pipeKey(report.in[0], report.id), fromMs: rel(line.at), toMs: rel(line.at) + pipeMs, mark: 'late' });
  }
  const holds = run.tap.holds.filter(hold => hold.toMs - hold.fromMs > 1).map(hold => ({ instance: studioId(hold.node), port: MATCH_INPUTS[1], fromMs: Math.max(0, rel(hold.fromMs)), toMs: Math.min(windowMs, rel(hold.toMs)) }));
  const store = design.nodes.find(node => node.filter === 'store');
  return { marks, holds, labels: doubled && store ? { [studioId(store.id)]: 'counts twice' } : {}, traces: tracesOf(design, recording, { heat }) };
}

/**
 * The lasting counts under the cards, over the whole recording (studio-interface.md, round 6, `traces`): damaged frames
 * that reached a Measure, the dims that left the heat Match without a heat reading (`heat`: { got, of }, the deck's
 * reading of the last replay), and the lines that reached Report after the next burst had ended. Short, as the band under
 * a card is narrow.
 */
export function tracesOf(design, recording, { heat = null } = {}) {
  if (!checkPipes(design, recording).ok) return {};
  const run = replay(design, recording, { tap: { fromMs: -Infinity, toMs: Infinity } });
  const traces = {};
  const add = (id, words) => { (traces[studioId(id)] ??= []).push(words); };
  for (const node of design.nodes) {
    const into = Object.values(run.pipes).filter(pipe => pipe.to === node.id);
    const dark = into.reduce((sum, pipe) => sum + (pipe.dark ?? 0), 0);
    if (FILTERS[node.filter].stage === 'measure' && dark) add(node.id, `${dark} damaged got in`);
    // The heat Match reads as the deck does (the last replay's dims with heat), so the two never disagree.
    if (node.filter === 'match' && node.params?.name !== 'laser' && heat && heat.got < heat.of) add(node.id, `${heat.of - heat.got} of ${heat.of} dims without heat`);
  }
  const report = design.nodes.find(node => FILTERS[node.filter].sink);
  const { star } = recording;
  const late = run.report.filter(line => {
    const i = star.bursts.findIndex(burst => burst.start <= line.end && burst.end >= line.start);
    return line.at > (star.bursts[i + 1]?.end ?? Infinity);
  }).length;
  if (report && late) add(report.id, `${late} ${late === 1 ? 'line' : 'lines'} late`);
  return traces;
}
