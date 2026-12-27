// Exercise 2's design space, swept: every spoken line a student can hear with a value in it, and the values it names.
// The table of those values' domains (js/voidbound/exercises/new-instrument-board-spoken-values.mjs) is tested against
// this sweep, and the recordings' joiner is tested against the same one, so no reachable line is silent.
//
// Every design is built by edits from where Design starts (the fixed chain, or the chain as found for a student who
// skipped Understand), as a student builds it, so Kite's minutes are real. One factor at a time from sensible designs:
// the chain as found with each single move of its filters (Understand); the scenario cards with each number of parts
// left empty (Requirements); each optical filter moved before or after each other one, removed or doubled, with old
// filters and general ones; every heat family with every join; every step of the window dial; every edit a refusal can
// answer; every laser family on each heat family, with every placement of the three branches on the two processors and
// every step of the laser's window; and the review of every laser design that is built. Each situation is asked for its
// hint at each of the three strengths.
//
// sweepSpoken() → [{ id, text, values: { name: value } }]: every spoken line with a `{name}` in its template, filled.
import { LINES } from '../js/voidbound/exercises/new-instrument-board-script.mjs';
import { isSpoken } from '../js/voidbound/exercises/new-instrument-board-lines.mjs';
import { asFound } from '../js/voidbound/exercises/new-instrument-board-design.mjs';
import { applyEdit, branchSources } from '../js/voidbound/exercises/new-instrument-board-edits.mjs';
import { designLinesAfter, designResult, hintFor } from '../js/voidbound/exercises/new-instrument-board-goals.mjs';
import { fixedChain, understandLinesAfter } from '../js/voidbound/exercises/new-instrument-board-understand.mjs';
import { requirementsLinesAfter } from '../js/voidbound/exercises/new-instrument-board-requirements.mjs';
import { endingLinesAfter } from '../js/voidbound/exercises/new-instrument-board-ending.mjs';
import { WINDOWS } from '../js/voidbound/exercises/new-instrument-board-script.mjs';
import { FILTERS } from '../js/voidbound/exercises/new-instrument-board-filters.mjs';

const STRENGTHS = ['look', 'measure', 'change'];
const valued = Object.values(LINES).filter(line => isSpoken(line) && /\{\w+\}/.test(line.text));
const templates = new Map(valued.map(line => [line.id, line.text]));

/** The values a filled line names, read back against its template. */
export function valuesIn(template, text) {
  const names = [];
  const escape = part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = template.split(/(\{\w+\})/).map(part => {
    const name = part.match(/^\{(\w+)\}$/)?.[1];
    if (!name) return escape(part);
    if (names.includes(name)) return `\\k<${name}>`;
    names.push(name);
    return `(?<${name}>.+?)`;
  }).join('');
  const match = text.match(new RegExp(`^${pattern}$`));
  if (!match) throw new Error(`“${text}” does not fit its template “${template}”`);
  return { ...match.groups };
}

const lines = new Map();
function hear(items) {
  for (const item of items.flat()) {
    if (!item || !templates.has(item.id)) continue;
    const key = item.id + '\n' + item.text;
    if (!lines.has(key)) lines.set(key, { id: item.id, text: item.text, values: valuesIn(templates.get(item.id), item.text) });
  }
}
const linesOf = blocks => blocks.flatMap(block => block.lines);

/** Every reply along `events` (each prefix), and the hint at each strength after the whole of them. */
function design(events, start) {
  for (let i = 1; i <= events.length; i++) hear(linesOf(designLinesAfter(events.slice(0, i), { start })));
  for (const strength of STRENGTHS) hear([hintFor(events, strength, { start }).line]);
}

// ---------------------------------------------------------------- Understand and Requirements

function understand() {
  const chain = asFound();
  const filters = chain.nodes.filter(node => /^(calibrate|drop|measure)A$/.test(node.filter)).map(node => node.id);
  const moves = filters.flatMap(node => filters.filter(other => other !== node).flatMap(other => [{ op: 'move', node, before: other }, { op: 'move', node, after: other }]));
  const events = edit => ({ kind: 'move', edit });
  for (const first of [...moves, { op: 'move', node: 'detect', after: filters[0] }, { op: 'move', node: filters[0], after: filters[0] }]) {
    hear(linesOf(understandLinesAfter([events(first)])));
    for (const second of moves) hear(linesOf(understandLinesAfter([events(first), events(second)])));
  }
}

function requirements() {
  const talk = (who, ask) => [{ kind: 'talk', who }, { kind: 'ask', id: ask }, { kind: 'thanks' }];
  const before = [...talk('sophia', 's-q-see'), ...talk('mara', 'm-q-format'), { kind: 'malik' }, { kind: 'malik-done' }, { kind: 'sort', group: 'need' }, { kind: 'scenarios' }];
  const cards = [{ kind: 'card', scenario: 'changing', part: 'stimulus', card: 'next-instrument' }, { kind: 'card', scenario: 'changing', part: 'measure', card: 'minutes' },
    { kind: 'card', scenario: 'late-heat', part: 'environment', card: 'buoy' }];
  for (let filled = 0; filled < cards.length; filled++) hear(linesOf(requirementsLinesAfter([...before, ...cards.slice(0, filled), { kind: 'show' }])));
}

// ---------------------------------------------------------------- Design, built by edits as a student builds

/**
 * A design built by edits from where Design starts, as the student builds it: `apply(edit)` makes the edit if the game
 * allows it and returns the new box's id, `events` are the edits as the phase hears them.
 */
function builder(start) {
  let design = start;
  const events = [];
  return {
    get design() { return design; },
    events,
    apply(edit) {
      const result = applyEdit(design, edit);
      if (result.refused) return null;
      const added = result.design.nodes.find(node => !design.nodes.some(old => old.id === node.id))?.id ?? null;
      events.push({ kind: 'edit', edit });
      design = result.design;
      return added;
    },
    id: filter => design.nodes.find(node => node.filter === filter)?.id,
  };
}

const HEAT_FILTERS = {
  copy: ['dropB', 'calibrateB', 'measureB'], 'copy-nodrop': ['calibrateB', 'measureB'], 'copy-nocal': ['dropB', 'measureB'],
  general: ['unpackB', 'drop', 'calibrate', 'measure'], 'general-nodrop': ['unpackB', 'calibrate', 'measure'], 'general-nocal': ['unpackB', 'drop', 'measure'],
};
/** The heat branch of `family`, joined as `join` says with its window: Match after Detect dims or after Count bursts, or the store. */
function addHeat(build, family, { join = 'match', window = 600 } = {}) {
  let end = 'heat';
  for (const filter of HEAT_FILTERS[family] ?? []) end = build.apply({ op: 'add', filter, after: end }) ?? end;
  if (join === 'store') {
    const store = build.apply({ op: 'add', filter: 'store', after: 'detect' });
    if (store && end !== 'heat') build.apply({ op: 'connect', from: end, to: store });
    return;
  }
  const match = build.apply({ op: 'add', filter: 'match', after: join === 'after-count' ? 'count' : 'detect' });
  build.apply({ op: 'window', node: match, ms: window });
  if (end !== 'heat') build.apply({ op: 'connect', from: end, to: match });
}

const START = fixedChain();
const general = start => { const build = builder(start); build.apply({ op: 'general' }); return build; };
const replayed = [{ kind: 'replay' }];
const TABLE = [{ kind: 'replay' }, { kind: 'opened', what: 'table' }];

/** The optical branch changed one way: each filter moved before or after each other one, removed, or doubled. */
function opticalChanges(build) {
  const nodes = build.design.nodes.filter(node => ['drop', 'calibrate', 'measure'].includes(FILTERS[node.filter].stage) && branchSources(build.design)[node.id] === 'optical');
  return [
    ...nodes.flatMap(node => nodes.filter(other => other !== node).flatMap(other => [{ op: 'move', node: node.id, before: other.id }, { op: 'move', node: node.id, after: other.id }])),
    ...nodes.map(node => ({ op: 'remove', node: node.id })),
    ...nodes.map(node => ({ op: 'add', filter: node.filter, after: node.id })),
  ];
}

/** The edits a refusal answers: a general filter on raw frames, a copy on another format, a copy after Measure, a full port, a loop, a box that cannot move, a filter taken out, an Unpack before a copy, raw frames into Match. */
function refusalProbes(build) {
  const match = build.id('match'), measure = build.id('measureA') ?? build.id('measure');
  const heatEnd = build.design.nodes.find(node => node.in.includes('heat'))?.id;
  return [
    { op: 'add', filter: 'drop', after: 'heat' }, { op: 'add', filter: 'calibrateA', after: 'heat' }, { op: 'add', filter: 'detect', after: 'heat' },
    { op: 'add', filter: 'dropB', after: 'camera' },
    ...(measure ? [{ op: 'add', filter: 'dropA', after: measure }] : []),
    ...(match ? [{ op: 'connect', from: 'heat', to: match }, { op: 'move', node: match, after: 'detect' }, ...(heatEnd ? [{ op: 'connect', from: match, to: heatEnd }] : [])] : []),
    { op: 'move', node: 'report', after: 'detect' }, { op: 'remove', node: 'report' }, { op: 'move', node: 'count', after: 'count' },
    // A filter taken out that the next cannot do without; an Unpack put before a copy; raw frames into a free Match port.
    ...(measure ? [{ op: 'remove', node: measure }] : []), { op: 'add', filter: 'unpackA', after: 'camera' },
    // An Unpack put before the heat camera's copies: a swap to general filters begun at the wrong end.
    ...(heatEnd && /B$/.test(build.design.nodes.find(node => node.id === heatEnd).filter) ? [{ op: 'add', filter: 'unpackB', after: 'heat' }] : []),
    // Match's second pipe taken off, and the heat camera's raw frames joined there instead (two edits in turn).
    ...build.design.nodes.filter(node => node.filter === 'match' && node.in.length === 2)
      .map(node => [{ op: 'disconnect', from: node.in[1], to: node.id }, { op: 'connect', from: 'heat', to: node.id, port: 1 }]),
  ];
}

function heat() {
  for (const start of [START, asFound()]) {
    for (const base of [() => builder(start), () => general(start)]) {
      // Each optical change, with heat added and joined as it works best.
      for (const change of opticalChanges(base())) {
        const build = base();
        if (build.apply(change) === undefined) continue;
        addHeat(build, 'copy-nodrop');
        design([...build.events, ...replayed], start);
      }
      if (start !== START) continue;
      // Every heat family with every join.
      for (const family of [null, ...Object.keys(HEAT_FILTERS)]) {
        for (const join of ['match', 'after-count', 'store']) {
          const build = base();
          if (family) addHeat(build, family, { join });
          design([...build.events, ...TABLE], start);
          design([...build.events, ...TABLE, { kind: 'build' }], start);
        }
      }
      // Every step of the window dial, before and after Count bursts.
      for (const family of ['copy-nodrop', 'general']) {
        for (const join of ['match', 'after-count']) {
          for (const window of WINDOWS) {
            const build = base();
            addHeat(build, family, { join, window });
            design([...build.events, ...TABLE], start);
          }
        }
      }
      // Each refused edit, and the hints after it.
      for (const family of [null, 'copy-nodrop']) {
        const build = base();
        if (family) addHeat(build, family);
        for (const probe of refusalProbes(build)) design([...build.events, ...[probe].flat().map(edit => ({ kind: 'edit', edit }))], start);
      }
    }
  }
  // A Match with an empty second port, and Measure B with its output going nowhere.
  const build = builder(START);
  build.apply({ op: 'add', filter: 'match', after: 'detect' });
  design([...build.events, ...replayed], START);
  build.apply({ op: 'add', filter: 'measureB', after: 'heat' });
  design([...build.events, ...replayed], START);
  // Measure B with nowhere to go and no Match yet: what its readings need, a filter with two input ports.
  const open = builder(START);
  open.apply({ op: 'add', filter: 'measureB', after: 'heat' });
  design([...open.events, ...replayed], START);
}

// ---------------------------------------------------------------- Design: the laser (goal 3) and the review

const LASER_FILTERS = { copy: ['dropC', 'calibrateC', 'measureC'], 'copy-nocal': ['dropC', 'measureC'], 'copy-nodrop': ['calibrateC', 'measureC'],
  general: ['unpackC', 'drop', 'calibrate'], 'general-nocal': ['unpackC', 'drop'], 'general-nodrop': ['unpackC', 'calibrate'], 'general-measure': ['unpackC', 'drop', 'calibrate', 'measure'] };
const LASER_START = [{ kind: 'show-sophia' }, { kind: 'opened', what: 'mara-laser' }, { kind: 'ask', id: 'd-g3-q' }];
const PLACEMENTS = [[], ['laser'], ['heat'], ['optical'], ['heat', 'laser'], ['optical', 'laser'], ['optical', 'heat'], ['optical', 'heat', 'laser']];

/** The laser's branch added to `build`, joined as its heat is, with its window and each branch's processor. */
function addLaser(build, family, { window = 0 }) {
  let end = 'laser';
  for (const filter of LASER_FILTERS[family]) end = build.apply({ op: 'add', filter, after: end }) ?? end;
  const store = build.id('store');
  if (store) build.apply({ op: 'connect', from: end, to: store });
  else {
    const heatMatch = build.design.nodes.find(node => node.filter === 'match');
    const laserMatch = build.apply({ op: 'add', filter: 'match', after: heatMatch.id });
    build.apply({ op: 'window', node: laserMatch, ms: window });
    build.apply({ op: 'connect', from: end, to: laserMatch });
  }
}
/** Each branch in `onSpare` moved, filter by filter, to processor 2. */
function place(build, onSpare) {
  const branch = branchSources(build.design);
  for (const node of [...build.design.nodes]) {
    if (onSpare.includes(branch[node.id]) && !['match', 'store', 'report'].includes(node.filter)) build.apply({ op: 'runs-on', node: node.id, processor: 2 });
  }
}

function laser() {
  const heats = [
    { base: builder, family: 'copy-nodrop' }, { base: general, family: 'general' },
    { base: builder, family: 'copy-nodrop', join: 'after-count' }, { base: builder, family: 'copy-nodrop', join: 'store' },
    // Heat by three copies leaves too few minutes for three laser copies: the laser past dawn, and its hints.
    { base: builder, family: 'copy' },
  ];
  heats.forEach(({ base, family, join }, h) => {
    for (const laserFamily of Object.keys(LASER_FILTERS)) {
      const windows = h === 0 && laserFamily === 'copy-nocal' ? WINDOWS : [0];
      const placements = h < 2 ? PLACEMENTS : [[], ['laser']];
      for (const window of windows) {
        for (const onSpare of window === 0 ? placements : [[]]) {
          const build = base(START);
          addHeat(build, family, { join });
          const heatBuilt = [...build.events, ...TABLE, { kind: 'build' }, ...LASER_START];
          addLaser(build, laserFamily, { window });
          const laserEdits = build.events.slice(heatBuilt.filter(event => event.kind === 'edit').length);
          // Replayed on processor one first, as a student does before moving filters to Malik's spare.
          const before = build.events.length;
          place(build, onSpare);
          const moves = build.events.slice(before);
          const events = [...heatBuilt, ...laserEdits, ...(moves.length ? [{ kind: 'replay' }, ...moves] : []), { kind: 'replay' }];
          design(events, START);
          for (const how of [undefined, 'late']) {
            const finished = [...events, { kind: 'build', ...(how && { how }) }, { kind: 'show-sophia' }];
            design(finished, START);
            const result = designResult(finished, { start: START });
            // The review: Kite's patch kept or taken out, each with its replay on Mara's new camera.
            if (result.finished) for (const keep of [true, false]) {
              const events = [{ kind: 'patch' }, { kind: 'answer', question: 'patch', answer: 'p-a-right' }, { kind: 'answer', question: 'unpack', answer: 'a-unpack-port' }, { kind: 'patch-decision', keep }];
              for (let i = 1; i <= events.length; i++) hear(linesOf(endingLinesAfter(events.slice(0, i), result, { start: START })));
            }
          }
          if (join === 'store') design([...events, { kind: 'store-offer', accept: true }, { kind: 'store-predicted', answer: 'same' }], START);
        }
      }
    }
  });
}

let swept = null;
/** The sweep, once per process. */
export function sweepSpoken() {
  if (!swept) {
    understand();
    requirements();
    heat();
    laser();
    swept = [...lines.values()];
  }
  return swept;
}
/** Every spoken template with a value in it, by id. */
export const valuedTemplates = () => new Map(templates);
