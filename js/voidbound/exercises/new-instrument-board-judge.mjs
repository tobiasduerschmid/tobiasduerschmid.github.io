// Exercise 2 on one board: one replay of the student's design on both recordings, read for everything the board
// shows and Kite says (script sections 2 and 6). The kind of result is the engine's (kindOfResult, in the same order);
// this module replays each recording once instead of again, and adds what the lines need: which variant of a kind it
// is, every `{placeholder}`, and the deck's instruments. Every number on screen comes from here, so from the replay.
import { PRIMES, INSTRUMENTS, lastNight, tonight } from './new-instrument-board-recordings.mjs';
import { FILTERS, KINDS, msPerItem, emptyStore } from './new-instrument-board-filters.mjs';
import { checkPipes, replay } from './new-instrument-board-replay.mjs';
import { NEEDS, familyOf, minutesFor, stagesOf } from './new-instrument-board-design.mjs';
import { LIMITS, SAME_HEAT, measureLastNight, measureTonight } from './new-instrument-board-measure.mjs';
import { KIND_WORDS, SOURCE_WORDS, branchSources, joinWanted, kindsOf, nameOf, sameDesign, unusedSources } from './new-instrument-board-edits.mjs';

export { LIMITS };
/** Kite's minutes until dawn when the Design phase opens. */
export const DAWN_MINUTES = LIMITS.minutesToDawn;
/** A wait from which Kite blames the heat line's stalls rather than its lateness (x-few-stall). */
const STALL_WINDOW_MS = 1000;
const STAGE_WORDS = Object.freeze({ drop: 'Drop damaged', calibrate: 'Calibrate', measure: 'Measure the plate' });
const BETWEEN_MS = Object.freeze({ optical: INSTRUMENTS.opticalEveryMs, heat: INSTRUMENTS.heatEveryMs, laser: INSTRUMENTS.laserEveryMs });

const rounded = (value, places = 0) => Number(value.toFixed(places));
const percent = share => Math.round(share * 100);
/** "12", "12 and 19", "12, 19 and 23", "12, 19, 23 and 4 more". */
export function listed(items, most = 3) {
  const shown = items.slice(0, most).map(String);
  const more = items.length - shown.length;
  if (more > 0) return `${shown.join(', ')} and ${more} more`;
  return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
}

/** Each of the star's bursts with the report line that covers it most, and the time its line is due. */
function linesFor(result) {
  const { star } = result.recording;
  return star.bursts.map((burst, i) => {
    let line = null, most = 0;
    for (const item of result.report) { const overlap = Math.min(item.end, burst.end) - Math.max(item.start, burst.start); if (overlap > most) { most = overlap; line = item; } }
    return { burst, line, deadline: star.bursts[i + 1]?.end ?? Infinity };
  });
}

/** The boxes of each camera's branch, in order: { optical: [node], heat: [...], laser: [...] }. */
export function branchNodes(design) {
  const of = branchSources(design), out = {};
  for (const node of design.nodes) if (of[node.id]) (out[of[node.id]] ??= []).push(node);
  return out;
}
const matchesOf = design => design.nodes.filter(node => node.filter === 'match');
const matchFor = (design, sensor) => matchesOf(design).find(node => node.params?.name === sensor);

/**
 * The time one item takes on each camera's branch, ms: every filter it passes before it joins another stream, and
 * Match's cost of taking it in. An optical frame takes 5.75 ms through the old filters and 12 through general ones.
 */
export function msPerBranch(design) {
  const kinds = kindsOf(design), out = {};
  for (const [sensor, nodes] of Object.entries(branchNodes(design))) {
    let ms = 0;
    for (const node of nodes) if (['A', 'A2', 'B', 'C', 'frame', 'sample'].includes(kinds[node.in[0]])) ms += msPerItem(FILTERS[node.filter], kinds[node.in[0]]);
    const last = nodes.at(-1);
    const joins = design.nodes.find(node => node.in.indexOf(last?.id) > 0 && node.filter === 'match');
    if (joins) ms += msPerItem(FILTERS.match, kinds[last.id]);
    out[sensor] = rounded(ms, 2);
  }
  return out;
}

/** Which variant of a kind the result is, for the line Kite says (script section 6). */
function missingVariant(stages) {
  for (const [branch, has] of Object.entries(stages)) {
    const missing = NEEDS[branch].find(stage => !has.includes(stage));
    if (missing) return { variant: branch === 'optical' ? `optical-${missing}` : branch === 'laser' ? 'laser-drop' : 'heat', branch, stage: missing };
    const twice = has.find((stage, i) => has.indexOf(stage) !== i);
    if (twice) return { twice: true, variant: twice, branch, stage: twice };
  }
  return null;
}
function brokenVariant(stages) {
  const order = stages.optical ?? [];
  const at = stage => order.indexOf(stage);
  if (at('measure') >= 0 && at('drop') > at('measure')) return 'after-measure';
  if (at('measure') >= 0 && at('calibrate') > at('measure')) return 'cal-after';
  if (at('calibrate') >= 0 && at('drop') > at('calibrate')) return 'order';
  return 'other';
}

/**
 * Replay `design` on both recordings and read it. Options: `sources`, the cameras on the stage ('camera', 'heat',
 * 'laser'); `limits`, the student's measures; `minutes`, Kite's minutes the design would bring his total to;
 * `store`, a shared store kept from an earlier replay (the contrast replay). Returns
 *   { kind, variant?, family?, values, goals, deck }
 * where `kind` is kindOfResult's, `values` every placeholder the lines can need, `goals` whether each goal is met.
 */
export function judge(design, { sources = ['camera', 'heat'], limits = LIMITS, minutes = 0 } = {}) {
  const base = { design, sources, limits, minutes };
  const unused = unusedSources(design, sources);
  if (unused.length) return reading(base, { kind: 'open-port', variant: 'out', values: { filter: capital(SOURCE_WORDS[unused[0]]), node: unused[0], port: 'output' } });
  const { refusals } = checkPipes(design, lastNight());
  const refused = refusals.find(item => item.problem !== 'open-port');
  if (refused) return reading(base, { kind: 'refused-pipe', variant: 'other', values: { reason: refused.reason, node: refused.node, ...refusedWords(design, refused.node) } });
  if (refusals.length) {
    const open = refusals[0], node = design.nodes.find(item => item.id === open.node);
    const out = /output port/.test(open.reason);
    const port = out ? 'output' : node.filter === 'match' && node.in.length === 1 ? 'second input' : 'input';
    // A second camera's branch with nowhere to go: every box of the chain has its one input taken, so what it needs is a
    // filter that joins two streams (play-through 4, item 1: "connect it to whatever needs them" led nowhere).
    const join = out && ['heat', 'laser'].includes(branchSources(design)[node.id]) && joinWanted(design);
    return reading(base, { kind: 'open-port', variant: join ? 'join' : out ? 'out' : 'in', values: { filter: FILTERS[node.filter].job, port, node: node.id } });
  }
  const stages = stagesOf(design);
  const missing = missingVariant(stages);
  if (missing) {
    const values = { filter: STAGE_WORDS[missing.stage], branch: missing.branch, stage: missing.stage };
    return reading(base, missing.twice ? { kind: 'filter-twice', variant: missing.variant, values } : { kind: 'filter-missing', variant: missing.variant, values });
  }
  const night = replay(design, lastNight()), tail = replay(design, tonight());
  return reading(base, classify(design, stages, night, tail, limits, minutes), { night, tail });
}

function classify(design, stages, night, tail, limits, minutes) {
  const atNight = measureLastNight(night);
  if (!atNight.primesInOrder) return { kind: 'last-night-broken', variant: brokenVariant(stages) };
  const windows = matchesOf(design).map(node => node.params?.window ?? 0);
  if (atNight.lateLines) {
    const behind = night.processors[1].busy > 1 || night.processors[2].busy > 1;
    return { kind: 'last-night-late', variant: behind ? 'load' : windows.filter(ms => ms > 0).length > 1 ? 'two' : 'one' };
  }
  const atTail = measureTonight(tail);
  const laserWrong = stages.laser && atTail.laserMm.some(mm => mm === null || mm > -1 || mm < -10);
  if (!atTail.countsRight) return { kind: 'tonight-wrong', variant: 'counts' };
  if (atTail.heatSays.warmer || atTail.heatSays.cooler || atTail.heatDrifts) return { kind: 'tonight-wrong', variant: 'heat' };
  if (laserWrong) return { kind: 'tonight-wrong', variant: 'laser' };
  if (stages.heat && atTail.heatDims === 0) return { kind: 'no-heat-matched' };
  if (stages.heat && atTail.heatDims < limits.heatShare * atTail.dims) {
    return { kind: 'too-few-matched', variant: (matchFor(design, 'heat')?.params.window ?? 0) > STALL_WINDOW_MS ? 'stall' : 'few' };
  }
  if (atTail.longestWaitMs > limits.longestWaitMs) {
    const laserOnOne = (branchNodes(design).laser ?? []).some(node => (node.processor ?? 1) === 1 && FILTERS[node.filter].ports[0].includes('sample'));
    return { kind: 'not-keeping-up', variant: laserOnOne ? 'laser' : 'load' };
  }
  if (minutes > limits.minutesToDawn) return { kind: 'over-the-clock' };
  return { kind: 'holds', family: familyOf(design) };
}

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

/** A refused pipe in Kite's words: the filter, and what the pipe into it carries that it cannot read. */
function refusedWords(design, id) {
  const node = design.nodes.find(item => item.id === id);
  const filter = FILTERS[node?.filter];
  if (!filter) return {};
  const kinds = kindsOf(design);
  const ref = node.in.find((item, i) => !filter.ports[Math.min(i, filter.ports.length - 1)].includes(kinds[item]));
  return { filter: filter.job, carries: KIND_WORDS[kinds[ref]] ?? 'nothing it can read' };
}

/** The judged result with every value the lines and the deck can need. */
function reading({ design, sources, limits, minutes }, result, replays = null) {
  const values = { ...(result.values ?? {}), waitLimit: waitWords(limits.longestWaitMs), share: `${percent(limits.heatShare)} %` };
  const deck = { kind: result.kind };
  const goals = { heat: false, laser: false, scenarios: false };
  const windows = Object.fromEntries(matchesOf(design).map(node => [node.params?.name, node.params?.window ?? 0]));
  values.window = windows.heat ?? windows.partner ?? 0;
  values.laserWindow = windows.laser ?? 0;
  Object.assign(values, Object.fromEntries(Object.entries(msPerBranch(design)).map(([sensor, ms]) => [`ms_${sensor}`, ms])));
  if (replays) {
    const { night, tail } = replays;
    const atNight = measureLastNight(night), atTail = measureTonight(tail);
    const lines = linesFor(night);
    const late = lines.filter(item => item.line && item.line.at > item.deadline);
    const wrong = atNight.counts.filter((count, i) => count !== PRIMES[i]);
    const heatLines = tail.report.map(line => line.partners.heat).filter(Boolean);
    const laser = atTail.laserMm.filter(mm => mm !== null).map(mm => rounded(Math.abs(mm), 1));
    const busy = Object.fromEntries([1, 2].map(id => [id, Math.max(night.processors[id].busy, tail.processors[id].busy)]));
    Object.assign(values, {
      linesRight: atNight.counts.filter((count, i) => count === PRIMES[i]).length,
      wrongCounts: listed(wrong.length ? wrong : atNight.counts.length !== PRIMES.length ? [`${atNight.counts.length} lines`] : []),
      // The first line of the whole count that is wrong, and what it says: the one number Kite reads out (no lists aloud).
      ...firstWrong(atNight.counts),
      lateLines: late.length,
      ...(late.length && { lateBurst: late[0].burst.count, lateBy: Math.round(late[0].line.at - late[0].deadline) }),
      heatDims: atTail.heatDims, tailDims: atTail.dims, heatShare: `${percent(atTail.heatDims / atTail.dims)} %`,
      heatChange: heatWords(heatLines),
      heatLevels: listed(heatLines.map(h => Math.round(h.level)), 4),
      laserMm: laserWords(laser),
      // One movement for every burst, when the laser's lines agree to 0.3 mm: what Sophia reads out.
      ...(laser.length && Math.max(...laser) - Math.min(...laser) <= 0.3 && { laserMove: [...laser].sort((a, b) => a - b)[Math.floor(laser.length / 2)] }),
      longestWait: Math.round(atTail.longestWaitMs),
      load1: percent(busy[1]), load2: percent(busy[2]), loadMax: percent(Math.max(busy[1], busy[2])),
      // The report falls behind by as much as an item waits in a pipe.
      behind: rounded(atTail.longestWaitMs / 1000, 1),
      held: Math.max(0, ...Object.values(tail.held)),
      damagedIn: damagedInto(design, tail, result.variant === 'laser' ? 'laser' : 'heat'),
      // The probe's report lines that carry the laser's reading, for the Laser lamp after a replay (play-through 4, 14).
      laserLines: tail.report.filter(line => line.partners.laser).length, tailLines: tail.report.length,
    });
    const heatEveryLine = tail.report.length > 0 && tail.report.every(line => line.partners.heat);
    goals.heat = Boolean(stagesOf(design).heat) && atNight.primesInOrder && !atNight.lateLines && atTail.countsRight && heatEveryLine
      && !atTail.heatSays.warmer && !atTail.heatSays.cooler && !atTail.heatDrifts;
    goals.laser = goals.heat && tail.report.every(line => line.partners.laser) && !['tonight-wrong', 'not-keeping-up'].includes(result.kind);
    goals.scenarios = result.kind === 'holds' || (result.kind === 'over-the-clock');
    Object.assign(deck, deckOf(design, night, tail, limits, values));
  }
  return { ...result, values, goals, deck, minutes };
}

/** The laser's movement in mm: one number when the bursts agree within 0.3 mm (their middle), else each burst's. */
function firstWrong(counts) {
  const at = counts.findIndex((count, i) => count !== PRIMES[i]);
  return at < 0 ? {} : { wrongLine: at + 1, wrongCount: counts[at] };
}
function laserWords(mm) {
  if (!mm.length) return 'nothing';
  const sorted = [...mm].sort((a, b) => a - b);
  return sorted.at(-1) - sorted[0] <= 0.3 ? String(sorted[Math.floor(sorted.length / 2)]) : listed(mm, 4);
}
const waitWords = ms => (ms >= 1000 ? `${rounded(ms / 1000, 1)} s` : `${ms} ms`);
/** The heat lines in words: "no change" when every line is within SAME_HEAT; else how many say warmer or cooler. */
function heatWords(heat) {
  if (!heat.length) return 'nothing';
  const warmer = heat.filter(h => h.change > SAME_HEAT).length, cooler = heat.filter(h => h.change < -SAME_HEAT).length;
  const same = heat.length - warmer - cooler;
  if (same === heat.length) return 'no change';
  if (warmer === heat.length) return 'warmer';
  if (cooler === heat.length) return 'cooler';
  return listed([warmer && `warmer on ${warmer}`, cooler && `cooler on ${cooler}`, same && `no change on ${same}`].filter(Boolean));
}
/**
 * Damaged frames of `sensor`'s branch that its Measure turned into numbers on the probe's recording: they reach the
 * report, whether or not a checksum still marks them (Calibrate rewrites it). Counted as the stage's "damaged got in".
 */
function damagedInto(design, tail, sensor) {
  const of = branchSources(design);
  const measure = design.nodes.find(node => of[node.id] === sensor && FILTERS[node.filter].stage === 'measure');
  if (!measure) return 0;
  return tail.pipes[`${measure.in[0]}->${measure.id}`]?.dark ?? 0;
}

/**
 * The deck's instruments from the replays: the report of each recording, line by line, with whether its count is a
 * prime; every pipe's stream (kind, items, marked damaged, dark); the time per item of each filter against the time
 * between items of its camera, per processor; the scenario table's cells.
 */
function deckOf(design, night, tail, limits, values) {
  const kinds = kindsOf(design);
  const report = result => result.report.map((line, index) => ({
    count: line.count, prime: PRIMES.includes(line.count), expected: result === night ? PRIMES[index] ?? null : tail.recording.star.bursts[index]?.count ?? null,
    heat: line.partners.heat ? heatWords([line.partners.heat]) : null,
    heatLevel: line.partners.heat ? Math.round(line.partners.heat.level) : null,
    laserMm: line.partners.laser ? rounded(Math.abs(line.partners.laser.change), 1) : null,
    ...(line.exposure && { exposure: line.exposure }),
  }));
  const pipes = result => Object.fromEntries(Object.entries(result.pipes).map(([key, pipe]) => [key, { ...pipe, words: KINDS[pipe.kind] }]));
  const of = branchSources(design);
  const bars = [1, 2].map(id => ({
    processor: id, busy: values[`load${id}`],
    filters: tail.filters.filter(item => item.processor === id).map(item => ({
      id: item.id, job: item.job, msPerItem: rounded(item.msPerItem, 2), betweenMs: BETWEEN_MS[of[item.id]] ?? null,
      kind: kinds[design.nodes.find(node => node.id === item.id).in[0]] })),
  }));
  const table = {
    wait: { measured: values.longestWait, limit: limits.longestWaitMs, holds: values.longestWait <= limits.longestWaitMs },
    share: { measured: values.heatDims, of: tail.recording.star.dims.length, limit: limits.heatShare, holds: values.heatDims >= limits.heatShare * tail.recording.star.dims.length },
    // A processor past its whole time falls further behind with every item: never on time, whatever this replay's lines did.
    onTime: { lateLines: values.lateLines, busy: values.loadMax, holds: values.lateLines === 0 && values.loadMax <= 100 },
    primes: { linesRight: values.linesRight, holds: values.linesRight === PRIMES.length },
    // A check, as the primes are: damaged frames that reached the report through a branch without Drop damaged.
    damaged: { measured: values.damagedIn ?? 0, holds: !values.damagedIn },
  };
  return { report: { night: report(night), tail: report(tail) }, pipes: { night: pipes(night), tail: pipes(tail) }, bars, table };
}

// ---------------------------------------------------------------- Kite's clock and his estimate for the next instrument

const TO_LASER = Object.freeze({ dropB: 'dropC', calibrateB: 'calibrateC', measureB: 'measureC', unpackB: 'unpackC', drop: 'drop', calibrate: 'calibrate', measure: null });

/**
 * The design with one more instrument added the way heat was: its own copies, or its own Unpack and the general
 * filters, joined as heat is (a Match after heat's, or into the store). The laser stands in for it: it writes a format
 * of its own, as Mara expects every new instrument to. Null when the design has no heat branch to copy.
 */
export function withNextInstrument(design) {
  const heat = branchNodes(design).heat;
  if (!heat?.length) return null;
  const nodes = design.nodes.map(node => ({ ...node, in: [...node.in] }));
  let previous = 'laser';
  heat.forEach((node, i) => {
    const filter = TO_LASER[node.filter];
    if (!filter) return;
    const id = `next${i + 1}-${filter}`;
    nodes.push({ id, filter, in: [previous] });
    previous = id;
  });
  const onHeat = new Set(heat.map(node => node.id));
  const join = nodes.find(node => !onHeat.has(node.id) && node.in.includes(heat.at(-1).id));
  if (join?.filter === 'store') join.in.push(previous);
  else if (join?.filter === 'match') {
    const id = 'next-match';
    for (const node of nodes) if (node.in.includes(join.id)) node.in = node.in.map(ref => (ref === join.id ? id : ref));
    nodes.push({ id, filter: 'match', in: [join.id, previous], params: { window: 0, name: 'laser' } });
  } else return null;
  return order({ nodes });
}
function order(design) {
  const placed = new Set(), out = [];
  let rest = design.nodes;
  while (rest.length) {
    const ready = rest.find(node => node.in.every(ref => ['camera', 'heat', 'laser'].includes(ref) || placed.has(ref)));
    out.push(ready); placed.add(ready.id); rest = rest.filter(node => node !== ready);
  }
  return { nodes: out };
}

/**
 * Kite's clock for the design on the stage: what building it costs from what is built (`built`), what he has spent,
 * what is left, and his estimate for one more instrument on it. Each figure in minutes.
 */
export function clockFor(design, { built, spent = 0 }) {
  // The design Kite has built costs nothing more to build.
  const cost = sameDesign(built, design) ? { minutes: 0, written: [], changed: [], wiring: 0 } : minutesFor(built, design);
  // The next instrument is the laser: once the design reads it, there is no "one more" to estimate on it.
  const next = design.nodes.some(node => node.in.includes('laser')) ? null : withNextInstrument(design);
  const left = DAWN_MINUTES - spent;
  return {
    designMinutes: cost.minutes, written: cost.written, changed: cost.changed, wiring: cost.wiring,
    spentMinutes: spent, minutesLeft: left, leftAfter: left - cost.minutes,
    total: spent + cost.minutes, lateMinutes: Math.max(0, spent + cost.minutes - DAWN_MINUTES),
    ...(next && { nextEstimate: minutesFor(design, next).minutes, nextWritten: minutesFor(design, next).written }),
  };
}

/**
 * The Changing-it scenario's reading from Kite's clock: what he has spent, what the design on the stage costs him, and,
 * while the laser is still to come, his estimate for it, each said as what it is; `holds` whether their sum is within
 * his seventy minutes (null with nothing to sum yet). The same total gives the same answer before and after a build.
 */
export function changingReading({ spentMinutes, designMinutes, nextEstimate }) {
  if (!spentMinutes && nextEstimate === undefined) return { text: 'no estimate yet', holds: null };
  const parts = [
    ...(spentMinutes ? [`${spentMinutes} spent`] : []),
    ...(designMinutes || !spentMinutes ? [`${designMinutes} for this design`] : []),
    ...(nextEstimate === undefined ? [] : [`about ${nextEstimate} for one more instrument`]),
  ];
  return { text: parts.join(' + '), holds: spentMinutes + designMinutes + (nextEstimate ?? 0) <= DAWN_MINUTES };
}

/** The store's contrast (script, after x-hold-store): the whole count replayed twice without emptying the store. */
export function storeTwice(design) {
  const store = emptyStore();
  const first = replay(design, lastNight(), { store });
  const second = replay(design, lastNight(), { store });
  return { first: first.report.map(line => line.count), second: second.report.map(line => line.count) };
}

export { nameOf };
