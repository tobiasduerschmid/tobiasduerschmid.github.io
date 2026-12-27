// Exercise 2 on one board (tmp/stargazer-exercise-2/design.md, sections 6 and 7): designs as data, the chain as
// found, what each branch needs, and what a change from one design to another costs Kite in minutes.
// The data shape is new-instrument-board-replay.mjs's.
import { FILTERS } from './new-instrument-board-filters.mjs';
import { SOURCES, branchesOf } from './new-instrument-board-replay.mjs';

const LEGACY = camera => [`drop${camera}`, `calibrate${camera}`, `measure${camera}`];
const GENERAL = camera => [`unpack${camera}`, 'drop', 'calibrate', 'measure'];
const HEAT = {
  copy: ['dropB', 'calibrateB', 'measureB'], 'copy-nodrop': ['calibrateB', 'measureB'], 'copy-nocal': ['dropB', 'measureB'], general: ['unpackB', 'drop', 'calibrate', 'measure'],
  'general-nodrop': ['unpackB', 'calibrate', 'measure'], 'general-nocal': ['unpackB', 'drop', 'measure'],
};
const LASER = {
  copy: ['dropC', 'calibrateC', 'measureC'], 'copy-nocal': ['dropC', 'measureC'], general: ['unpackC', 'drop', 'calibrate'],
  'general-nocal': ['unpackC', 'drop'], 'general-nodrop': ['unpackC', 'calibrate'],
};

/**
 * A design from a student's choices:
 *   optical        'legacy' (Drop, Calibrate and Measure read format A themselves) | 'general' (Unpack, then general filters)
 *   opticalFilters the optical branch's filters in order, in place of the choice above (a mis-arrangement, say)
 *   camera         'A' | 'A2', the optical camera's format
 *   heat, laser    a key of HEAT / LASER above, or absent
 *   join           'match' (each Match before Count) | 'match-after-count' | 'store'
 *   window         the heat Match's wait, ms; laserWindow the laser Match's (the heat one's unless given)
 *   laserProcessor 1 | 2; kitesPatch: Report reads the camera's exposure time around the pipe
 */
export function boardDesign(choices) {
  const { camera = 'A', heat, laser, join = 'match', window = 0 } = choices;
  const nodes = [];
  const add = (id, filter, input, extra = {}) => { nodes.push({ id, filter, in: [].concat(input), ...extra }); return id; };
  const chain = (prefix, source, filters, extra) => filters.reduce((previous, filter, i) => add(`${prefix}${i + 1}-${filter}`, filter, previous, extra), source);
  const opticalFilters = choices.opticalFilters ?? (choices.optical === 'general' ? GENERAL(camera) : LEGACY(camera));
  const dims = add('detect', 'detect', chain('optical', 'camera', opticalFilters));
  const heatEnd = heat && chain('heat', 'heat', HEAT[heat]);
  const laserEnd = laser && chain('laser', 'laser', LASER[laser], choices.laserProcessor === 2 ? { processor: 2 } : {});
  const reportParams = choices.kitesPatch ? { params: { kitesPatch: true } } : {};
  const matchOf = (input, partner, name, wait) => add(name === 'heat' ? 'matchHeat' : 'matchLaser', 'match', [input, partner], { params: { window: wait, name } });
  if (join === 'store' && (heatEnd || laserEnd)) {
    add('report', 'report', add('store', 'store', [dims, heatEnd, laserEnd].filter(Boolean)), reportParams);
  } else if (join === 'match-after-count') {
    let bursts = add('count', 'count', dims);
    if (heatEnd) bursts = matchOf(bursts, heatEnd, 'heat', window);
    if (laserEnd) bursts = matchOf(bursts, laserEnd, 'laser', choices.laserWindow ?? window);
    add('report', 'report', bursts, reportParams);
  } else {
    let matched = dims;
    if (heatEnd) matched = matchOf(matched, heatEnd, 'heat', window);
    if (laserEnd) matched = matchOf(matched, laserEnd, 'laser', choices.laserWindow ?? window);
    add('report', 'report', add('count', 'count', matched), reportParams);
  }
  return { nodes };
}

/** The analysis as found: the legacy chain with Calibrate A before Drop A, as it was written on Earth. */
export const asFound = () => boardDesign({ optical: 'legacy', opticalFilters: ['calibrateA', 'dropA', 'measureA'] });

/**
 * The stages each branch must have, in some order, before a replay is worth making. The laser needs none of its own:
 * without Calibrate its distances are not calibrated and its movement at a dim is still right, and without Drop the
 * replay shows the damage (script review C1). Heat needs only Measure (review A2): without Calibrate the replay shows
 * the plates seeming to warm, and Drop changes nothing tonight.
 */
export const NEEDS = Object.freeze({ optical: ['drop', 'calibrate', 'measure'], heat: ['measure'], laser: [] });

/** The stages on each source's branch: { optical: ['drop', ...], heat: [...], laser: [...] } (unpack and detect left out). */
export function stagesOf(design) {
  const branch = branchesOf(design), out = {};
  for (const node of design.nodes) for (const ref of node.in) if (ref in SOURCES) out[SOURCES[ref]] ??= [];
  for (const node of design.nodes) {
    const stage = FILTERS[node.filter]?.stage;
    if (out[branch[node.id]] && ['drop', 'calibrate', 'measure'].includes(stage)) out[branch[node.id]].push(stage);
  }
  return out;
}

/** The family of a design that holds, named by what it gives up (design section 6). */
export function familyOf(design) {
  const filterOf = id => design.nodes.find(n => n.id === id)?.filter;
  if (design.nodes.some(n => n.filter === 'store')) return 'shared-store';
  const afterCount = node => node.filter === 'match' && (filterOf(node.in[0]) === 'count' || (filterOf(node.in[0]) === 'match' && afterCount(design.nodes.find(n => n.id === node.in[0]))));
  if (design.nodes.some(afterCount)) return 'match-after-count';
  const laser = stagesOf(design).laser;
  if (laser && !laser.includes('calibrate')) return 'laser-uncalibrated';
  if (design.nodes.some(n => n.processor === 2)) return 'second-processor';
  return 'one-processor';
}

// ---------------------------------------------------------------- Kite's minutes
export const KITE_MINUTES = Object.freeze({ write: 10, change: 5, lastNightAgain: 2, wire: 1 });
/** Filters Kite does not write: they work already, or are on the ship's shelf. */
const ON_THE_SHELF = new Set(['detect', 'count', 'report', 'match', 'store']);
/** A general filter is the legacy one changed to take common frames. */
const CHANGED_FROM = Object.freeze({ drop: 'dropA', calibrate: 'calibrateA', measure: 'measureA' });
const filtersIn = design => new Set(design.nodes.map(n => n.filter));
const joinsAnotherStream = design => design.nodes.some(n => n.filter === 'match' || n.filter === 'store');

/**
 * What going from design `from` to design `to` costs Kite: { minutes, written, changed, wiring }. A filter the new
 * design needs is written, unless it exists or is on the shelf, or it is a legacy filter changed into a general one.
 * Report is changed once, for its first partner column. A change means last night's recording has to pass again.
 * Wiring is one minute for each box added or taken away (at least one), and two to move a branch to the other
 * processor.
 */
export function minutesFor(from, to) {
  const have = filtersIn(from), need = filtersIn(to);
  const written = [], changed = [];
  for (const filter of need) {
    if (have.has(filter) || ON_THE_SHELF.has(filter)) continue;
    const legacy = CHANGED_FROM[filter];
    if (legacy && have.has(legacy) && !need.has(legacy)) changed.push(filter); else written.push(filter);
  }
  if (!joinsAnotherStream(from) && joinsAnotherStream(to)) changed.push('report');
  const onSpare = design => design.nodes.some(n => n.processor === 2);
  const wiring = Math.max(1, Math.abs(to.nodes.length - from.nodes.length)) + (onSpare(from) !== onSpare(to) ? 2 : 0);
  const m = KITE_MINUTES;
  return { minutes: written.length * m.write + changed.length * m.change + (changed.length ? m.lastNightAgain : 0) + wiring * m.wire, written, changed, wiring };
}

/**
 * What Mara's new optical camera (format A2) costs a design. Last night's telescope still sends format A, so a design
 * keeps what reads A and gains what reads A2: Unpack A2 for a general optical branch, three copies for a legacy one.
 * Kite's patch reads the camera's file around the pipe and has to be changed as well.
 */
export function minutesForNewCamera(design) {
  const general = design.nodes.some(n => n.filter === 'unpackA');
  const written = general ? ['unpackA2'] : ['dropA2', 'calibrateA2', 'measureA2'];
  const changed = design.nodes.some(n => n.params?.kitesPatch) ? ['report'] : [];
  const m = KITE_MINUTES;
  return { minutes: written.length * m.write + changed.length * m.change + (changed.length ? m.lastNightAgain : 0) + m.wire, written, changed, wiring: 1 };
}
