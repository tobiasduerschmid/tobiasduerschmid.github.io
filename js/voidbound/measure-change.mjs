// The measuring adapter of A New Instrument Before Dawn: what a change request touches in a design. Exercise 2 has no
// measured column; its stimuli are change requests, counted over the design's module sheet
// (exercises/new-instrument-design.mjs moduleSheet), with the counting rules the exercises document states:
//
// - every existing module whose row differs counts one edit (a changed `uses`, `params` or `contract`);
// - every changed contract counts one more;
// - every reader of a record format whose shape changed counts one;
// - added modules and added formats are listed, not counted.
//
// Beside the count, a measurement carries the Studio's own verdicts on the design: its module rules check, and last
// night's replay from one Studio run. A measurement says nothing about how it was obtained.
import { analyzeArchitecture } from '../architecture-studio/analysis.mjs';
import {
  heatJoined, moduleSheet, moduleViolations, normalize, pipelineWithHeat, repositoryBase, startingDesign, styleOf,
} from './exercises/new-instrument-design.mjs';

export const REPLAY_FRAMES = 10;
const WIDER_WINDOW_MS = 200;

const rowById = sheet => new Map(sheet.modules.map(row => [row.id, row]));
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

/** What changed between two module sheets, by the counting rules. */
export function changeFootprint(before, after) {
  const earlier = rowById(before);
  const added = after.modules.filter(row => !earlier.has(row.id)).map(row => row.id);
  const existing = after.modules.filter(row => earlier.has(row.id));
  const edited = existing.filter(row => {
    const old = earlier.get(row.id);
    return !same(old.uses, row.uses) || !same(old.params, row.params) || old.contract !== row.contract;
  }).map(row => row.id);
  const contracts = existing.filter(row => earlier.get(row.id).contract !== row.contract).map(row => row.id);
  const changedFormats = Object.keys(after.formats).filter(kind => Object.hasOwn(before.formats, kind) && before.formats[kind] !== after.formats[kind]);
  const schemaReaders = existing.filter(row => row.reads.some(kind => changedFormats.includes(kind))).map(row => row.id);
  return { added, edited, contracts, schemaReaders, counted: edited.length + contracts.length + schemaReaders.length };
}

/** Widening the matcher's window from 100 to 200 ms: one setting of one module. */
export function widenWindow(sheet) {
  const copy = structuredClone(sheet);
  for (const row of copy.modules) if (Object.hasOwn(row.params, 'windowMs')) row.params.windowMs = WIDER_WINDOW_MS;
  return copy;
}

/** Replacing the optical camera: its driver comes with the new camera, and its raw format changes shape. */
export function replaceOptical(sheet) {
  const copy = structuredClone(sheet);
  if (Object.hasOwn(copy.formats, 'optical-raw')) copy.formats['optical-raw'] = 'v2';
  return copy;
}

/**
 * The design with the heat stream joined: the design itself once it has the matcher, otherwise the pipeline as Kite
 * would add the stream to it, which Diagnose runs on the design as found.
 */
function withHeat(design) {
  return heatJoined(design) ? design : pipelineWithHeat(design);
}

/** Each count starts from the same style without the heat stream. */
const withoutHeat = design => (styleOf(design) === 'repository' ? repositoryBase() : startingDesign());

const changes = {
  'add-heat': design => [moduleSheet(withoutHeat(design)), moduleSheet(design)],
  'widen-window': design => [moduleSheet(design), widenWindow(moduleSheet(design))],
  'replace-optical': design => [moduleSheet(design), replaceOptical(moduleSheet(design))],
};

/** How many of last night's report lines a design gives on the replay, from one Studio run. */
export function replayLines(design) {
  const model = { ...structuredClone(normalize(design)), styleClaims: [] };
  return analyzeArchitecture(model).simulated.workloads.find(workload => workload.id === 'replay').observed;
}

/**
 * One change request against one design: `add-heat`, `widen-window` or `replace-optical`. Returns the footprint, the
 * module sheet after the change, the module rules the design breaks (`rulesBroken`, `rules`) and the replay's report
 * lines. `heatJoined` is false for a design without the heat stream, which is measured as Kite would add it.
 */
export function measure(design, { stimulusId }, lines = null) {
  const joined = withHeat(design);
  const [before, after] = changes[stimulusId](joined);
  const rules = moduleViolations(joined).map(violation => violation.message);
  return {
    stimulusId,
    heatJoined: heatJoined(design),
    style: styleOf(joined),
    ...changeFootprint(before, after),
    before,
    after,
    rulesBroken: rules.length,
    rules,
    replayLines: lines ?? replayLines(joined),
    replayFrames: REPLAY_FRAMES,
  };
}

/** The card's change requests, each measured on `design`; the replay runs once for all three. */
export function measureAll(design) {
  const lines = replayLines(withHeat(design));
  return Object.fromEntries(Object.keys(changes).map(stimulusId => [stimulusId, measure(design, { stimulusId }, lines)]));
}

/** One change against the card: no public contract changes, no module rule breaks, and the replay gives every line. */
export function meetsMeasure({ heatJoined: joined, contracts, rulesBroken, replayLines: lines }) {
  return joined && contracts.length === 0 && rulesBroken === 0 && lines === REPLAY_FRAMES;
}

/** The card is met when adding the heat stream changes no public contract, breaks no module rule and keeps the replay. */
export function meetsCard(all) {
  return meetsMeasure(all['add-heat']);
}
