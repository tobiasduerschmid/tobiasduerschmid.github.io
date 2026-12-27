// A New Instrument Before Dawn's architecture: the analysis that turns the survey probe's camera frames into
// Sophia's optical report, the named designs the exercise recognises, and Kite's patch. The words, steps and table
// live in new-instrument.mjs; counting what a change touches lives in measure-change.mjs.
//
// Each design has two faces, both in the Studio model:
// - the runtime, which the Studio simulates: components on the one analysis computer, joined by pipes (pipes and
//   filters) or reading and writing one store (shared repository). Last night's replay is its workload.
// - the crew's module list (`review.modules`), which the Studio's module rules check reads: each code module with its
//   layer (1 the cameras' drivers, 2 what turns a raw format into readings, 3 the analysis) and what it uses.
// What the Studio does not hold about a module, its public contract, settings and the record formats it reads and
// writes, is the exercise's module sheet (`MODULE_SHEET` below), which measure-change.mjs counts over.
import { behavior, claim, device, leg, member, offer, when } from '../../architecture-studio/example-constructors.mjs';
import { blankModel } from '../../architecture-studio/model.mjs';
import { assessArchitectureReview, evaluateStyleClaim } from '../../architecture-studio/analysis.mjs';

const HOST = 'Analysis';
const PIPE_CAPACITY = 8;
const WINDOW_MS = 100;

// ---------------------------------------------------------------- The module sheet

/**
 * What the Studio's module records do not hold, per module: its public contract (what other modules may rely on),
 * its settings, and the record formats it reads and writes. A module of one style that shares its name with one of
 * the other keeps its own row, keyed `<style>:<id>`; a row keyed by the id alone serves both.
 */
export const MODULE_SHEET = Object.freeze({
  opticalInstrument: { contract: 'Raw frames from the optical camera', writes: ['optical-raw'] },
  heatInstrument: { contract: 'Raw readings from the heat camera', writes: ['heat-raw'] },
  opticalInput: { contract: 'One frame for each raw frame', reads: ['optical-raw'], writes: ['frame'] },
  heatInput: { contract: 'One heat reading for each raw reading', reads: ['heat-raw'], writes: ['heat-reading'] },
  opticalAdapter: { contract: 'One frame observation in the store for each raw frame', reads: ['optical-raw'], writes: ['frame'] },
  heatAdapter: { contract: 'One heat observation in the store for each raw reading', reads: ['heat-raw'], writes: ['heat-observation'] },
  store: { contract: 'Keeps every kind of record and tells each reader when a record of its kind arrives' },
  normalize: { contract: 'Each frame evened out', reads: ['frame'], writes: ['normal-frame'] },
  detectPulses: { contract: 'One pulse for each dim of the star', reads: ['normal-frame'], writes: ['pulse'] },
  'pipeline:matchHeat': { contract: 'Each pulse passed on, and paired with the heat around it', params: { windowMs: WINDOW_MS }, reads: ['pulse', 'heat-reading'], writes: ['pulse', 'match'] },
  'repository:matchHeat': { contract: 'Each pulse paired with the heat around it', params: { windowMs: WINDOW_MS }, reads: ['pulse', 'heat-observation'], writes: ['match'] },
  report: { contract: 'One report line for each pulse', reads: ['pulse'], writes: ['report-line'] },
  matchLog: { contract: 'One log line for each pair', reads: ['match'], writes: ['match-line'] },
});

/** The record formats each design passes between its modules, with the version each is in. */
export const FORMATS = Object.freeze({
  'optical-raw': 'the optical camera’s raw format', 'heat-raw': 'the heat camera’s raw format', frame: 'frame', 'normal-frame': 'normalized frame',
  pulse: 'pulse', 'report-line': 'report line', 'heat-reading': 'heat reading', 'heat-observation': 'heat observation', match: 'pair', 'match-line': 'log line',
});

// ---------------------------------------------------------------- The runtime

const pipeType = (id, event) => ({
  id, kind: 'pipe', settings: { capacity: PIPE_CAPACITY },
  roles: [{ id: 'writer', event, direction: 'input' }, { id: 'reader', event, direction: 'output' }],
});
const pipe = (id, type, from, to) => ({ id, type, attachments: [{ role: 'writer', endpoint: from }, { role: 'reader', endpoint: to }] });
const on = (id, type) => member(id, type, HOST);
const moduleRow = (id, layer, uses = []) => ({ id, layer, uses });

// Last night's replay: one optical frame every 10 ms for 100 ms, and the report line each one gives.
const replay = { ...offer('replay', 'optical.frame', 'report.line', 0, 100), schedule: 'periodic', intervalMs: 10, untilMs: 100,
  observations: [{ id: 'lines', output: 'report.line' }] };
const heatReadings = completion => ({ ...offer('heat', 'heat.reading', completion, 0, 100), schedule: 'periodic', intervalMs: 10, untilMs: 100 });
const experiment = { horizonMs: 200, replications: 1, seed: 17 };

// The cameras' raw formats, as Mara described them: neither looks like the other.
const RAW = { optical: 'OpticalRaw', heat: 'HeatRaw' };

const pipelineTypes = {
  OpticalInput: () => behavior('OpticalInput', { frame: RAW.optical }, { out: 'Frame' }, [when('frame', ['out'], { durationMs: 1 })]),
  Normalize: () => behavior('Normalize', { in: 'Frame' }, { out: 'Frame' }, [when('in', ['out'], { durationMs: 1 })]),
  DetectPulses: () => behavior('DetectPulses', { in: 'Frame' }, { pulse: 'Pulse' }, [when('in', ['pulse'], { durationMs: 2 })]),
  Report: () => behavior('Report', { pulse: 'Pulse' }, { line: 'ReportLine' }, [when('pulse', ['line'], { durationMs: 1 })]),
  HeatInput: () => behavior('HeatInput', { reading: RAW.heat }, { out: 'HeatReading' }, [when('reading', ['out'], { durationMs: 1 })]),
  // The matcher passes every pulse on unchanged and pairs it with the heat readings it has kept.
  MatchHeat: () => behavior('MatchHeat', { pulse: 'Pulse', heat: 'HeatReading' }, { passed: 'Pulse', match: 'Match' },
    [when('pulse', ['passed', 'match'], { durationMs: 1 }), when('heat')]),
  MatchLog: () => behavior('MatchLog', { match: 'Match' }, { entry: 'LogEntry' }, [when('match', ['entry'], { durationMs: 1 })]),
};

/** Today's analysis, as the crew built it: optical input, normalize, detect pulses, report, joined by pipes. */
export function startingDesign() {
  const types = pipelineTypes;
  return {
    ...blankModel(),
    title: 'Stargazer · A New Instrument Before Dawn',
    hosts: [device(HOST)],
    types: [types.OpticalInput(), types.Normalize(), types.DetectPulses(), types.Report()],
    instances: [on('optical', 'OpticalInput'), on('normalize', 'Normalize'), on('detect', 'DetectPulses'), on('report', 'Report')],
    connections: [],
    connectorTypes: [pipeType('FramePipe', 'Frame'), pipeType('PulsePipe', 'Pulse')],
    connectorInstances: [
      pipe('p1', 'FramePipe', 'optical.out', 'normalize.in'), pipe('p2', 'FramePipe', 'normalize.out', 'detect.in'),
      pipe('p3', 'PulsePipe', 'detect.pulse', 'report.pulse'),
    ],
    workloads: [structuredClone(replay)],
    experiment: { ...experiment },
    styleClaims: [claim('pipes-and-filters', { source: ['optical'], filter: ['normalize', 'detect'], sink: ['report'] })],
    review: { modules: [
      moduleRow('opticalInstrument', 1), moduleRow('opticalInput', 2, ['opticalInstrument']),
      moduleRow('normalize', 3, ['opticalInput']), moduleRow('detectPulses', 3, ['normalize']), moduleRow('report', 3, ['detectPulses']),
    ] },
  };
}

const keepTitle = (from, design) => ({ ...design, title: from?.title ?? design.title });

/**
 * Pipes and filters with the heat stream: a heat input filter, and a matcher spliced into the pipe between the
 * detector and the report, which passes the pulses on and sends its pairs to a match log. The report's input now
 * comes from the matcher.
 */
export function pipelineWithHeat(design) {
  const start = startingDesign();
  const types = pipelineTypes;
  return keepTitle(design, {
    ...start,
    types: [...start.types, types.HeatInput(), types.MatchHeat(), types.MatchLog()],
    instances: [...start.instances, on('heat', 'HeatInput'), on('match', 'MatchHeat'), on('log', 'MatchLog')],
    connectorTypes: [...start.connectorTypes, pipeType('HeatPipe', 'HeatReading'), pipeType('MatchPipe', 'Match')],
    connectorInstances: [
      ...start.connectorInstances.filter(item => item.id !== 'p3'),
      pipe('p3', 'PulsePipe', 'detect.pulse', 'match.pulse'), pipe('p4', 'PulsePipe', 'match.passed', 'report.pulse'),
      pipe('p5', 'HeatPipe', 'heat.out', 'match.heat'), pipe('p6', 'MatchPipe', 'match.match', 'log.match'),
    ],
    workloads: [structuredClone(replay), heatReadings('heat.out')],
    styleClaims: [claim('pipes-and-filters', { source: ['optical', 'heat'], filter: ['normalize', 'detect', 'match'], sink: ['report', 'log'] })],
    review: { modules: [
      ...start.review.modules.filter(item => item.id !== 'report'),
      moduleRow('report', 3, ['matchHeat']),
      moduleRow('heatInstrument', 1), moduleRow('heatInput', 2, ['heatInstrument']),
      moduleRow('matchHeat', 3, ['detectPulses', 'heatInput']), moduleRow('matchLog', 3, ['matchHeat']),
    ] },
  });
}

// The store keeps every kind of record. Writing one sets its state and tells the readers of that kind; a separate
// read, guarded by the stored state, answers the report. The store's type is the same with or without the heat stream.
const STORE_KINDS = [['Frame', 'frame', 'Frame'], ['Normal', 'normal', 'Frame'], ['Pulse', 'pulse', 'Pulse'],
  ['Heat', 'heat', 'HeatObservation'], ['Match', 'match', 'Match']];
function storeType() {
  return {
    id: 'ObservationStore',
    inputs: [...STORE_KINDS.map(([kind, , event]) => ({ id: 'write' + kind, event })), { id: 'read', event: 'Query' }],
    outputs: [...STORE_KINDS.map(([, name, event]) => ({ id: name + 'Added', event })), { id: 'result', event: 'Pulse' }],
    states: ['Empty', 'Holding'], initialState: 'Empty',
    handlers: [...STORE_KINDS.map(([kind, name]) => when('write' + kind, [name + 'Added'], { nextState: 'Holding' })),
      when('read', ['result'], { state: 'Holding' })],
  };
}

const repositoryTypes = {
  OpticalAdapter: () => behavior('OpticalAdapter', { frame: RAW.optical }, { write: 'Frame' }, [when('frame', ['write'], { durationMs: 1 })]),
  Normalize: () => behavior('Normalize', { frame: 'Frame' }, { write: 'Frame' }, [when('frame', ['write'], { durationMs: 1 })]),
  DetectPulses: () => behavior('DetectPulses', { frame: 'Frame' }, { write: 'Pulse' }, [when('frame', ['write'], { durationMs: 2 })]),
  // The report hears of a new pulse, reads it from the store and writes its line.
  Report: () => behavior('Report', { pulse: 'Pulse', answer: 'Pulse' }, { ask: 'Query', line: 'ReportLine' },
    [when('pulse', ['ask']), when('answer', ['line'], { durationMs: 1 })]),
  HeatAdapter: () => behavior('HeatAdapter', { reading: RAW.heat }, { write: 'HeatObservation' }, [when('reading', ['write'], { durationMs: 1 })]),
  MatchHeat: () => behavior('MatchHeat', { pulse: 'Pulse', heat: 'HeatObservation' }, { write: 'Match' },
    [when('pulse', ['write'], { durationMs: 1 }), when('heat')]),
  MatchLog: () => behavior('MatchLog', { match: 'Match' }, { entry: 'LogEntry' }, [when('match', ['entry'], { durationMs: 1 })]),
};

/** Today's analysis moved onto a shared store, before the heat stream: the one-time move the table leaves out. */
export function repositoryBase(design) {
  const types = repositoryTypes;
  return keepTitle(design, {
    ...startingDesign(),
    types: [types.OpticalAdapter(), storeType(), types.Normalize(), types.DetectPulses(), types.Report()],
    instances: [on('optical', 'OpticalAdapter'), on('store', 'ObservationStore'), on('normalize', 'Normalize'),
      on('detect', 'DetectPulses'), on('report', 'Report')],
    connections: [
      leg('w1', 'optical.write', 'store.writeFrame'), leg('n1', 'store.frameAdded', 'normalize.frame'),
      leg('w2', 'normalize.write', 'store.writeNormal'), leg('n2', 'store.normalAdded', 'detect.frame'),
      leg('w3', 'detect.write', 'store.writePulse'), leg('n3', 'store.pulseAdded', 'report.pulse'),
      leg('r1', 'report.ask', 'store.read'), leg('r2', 'store.result', 'report.answer'),
    ],
    connectorTypes: [],
    connectorInstances: [],
    workloads: [structuredClone(replay)],
    styleClaims: [claim('repository', { writer: ['optical', 'normalize'], reader: ['detect', 'report'], store: ['store'] })],
    review: { modules: [
      moduleRow('opticalInstrument', 1), moduleRow('opticalAdapter', 2, ['opticalInstrument', 'store']), moduleRow('store', 2),
      moduleRow('normalize', 3, ['store']), moduleRow('detectPulses', 3, ['store']), moduleRow('report', 3, ['store']),
    ] },
  });
}

/**
 * Shared repository with the heat stream: each camera writes through its own adapter, and the matcher reads pulses
 * and heat observations from the store and writes its pairs back for the match log.
 */
export function repositoryWithHeat(design) {
  const base = repositoryBase(design);
  const types = repositoryTypes;
  return {
    ...base,
    types: [...base.types, types.HeatAdapter(), types.MatchHeat(), types.MatchLog()],
    instances: [...base.instances, on('heat', 'HeatAdapter'), on('match', 'MatchHeat'), on('log', 'MatchLog')],
    connections: [...base.connections,
      leg('n4', 'store.pulseAdded', 'match.pulse'), leg('w4', 'heat.write', 'store.writeHeat'), leg('n5', 'store.heatAdded', 'match.heat'),
      leg('w5', 'match.write', 'store.writeMatch'), leg('n6', 'store.matchAdded', 'log.match')],
    workloads: [structuredClone(replay), heatReadings('heat.write')],
    styleClaims: [claim('repository', { writer: ['optical', 'heat', 'normalize'], reader: ['detect', 'match', 'report'], store: ['store'] })],
    review: { modules: [...base.review.modules,
      moduleRow('heatInstrument', 1), moduleRow('heatAdapter', 2, ['heatInstrument', 'store']),
      moduleRow('matchHeat', 3, ['store']), moduleRow('matchLog', 3, ['store'])] },
  };
}

/** The matcher given a shortcut to the heat camera's raw format: its module now uses the camera's driver directly. */
function withRawHeat(design) {
  const copy = structuredClone(design);
  const matcher = copy.review.modules.find(item => item.id === 'matchHeat');
  matcher.uses = [...matcher.uses, 'heatInstrument'];
  return copy;
}

/** The control: the repository with the heat stream, whose matcher reads the heat camera's raw format. */
export function repositoryRawHeat(design) {
  return withRawHeat(repositoryWithHeat(design));
}

/** The designs the exercise recognises, in the order of its quality impact table. */
export const options = Object.freeze([
  { id: 'as-found', build: design => keepTitle(design, startingDesign()), style: 'pipeline' },
  { id: 'pipeline-heat', build: pipelineWithHeat, style: 'pipeline' },
  { id: 'repository-heat', build: repositoryWithHeat, style: 'repository' },
  { id: 'repository-raw-heat', build: repositoryRawHeat, style: 'repository' },
].map(Object.freeze));

// ---------------------------------------------------------------- Reading a design

const modulesOf = design => (Array.isArray(design?.review?.modules) ? design.review.modules : []);
const hasModule = (design, id) => modulesOf(design).some(item => item.id === id);

/** The style a design's modules follow: `repository` once a store holds the records, otherwise `pipeline`. */
export function styleOf(design) {
  return hasModule(design, 'store') ? 'repository' : 'pipeline';
}

/** Whether the heat stream has joined the analysis: the matcher is on the module list. */
export function heatJoined(design) {
  return hasModule(design, 'matchHeat');
}

/** Every use on the module list that skips a layer, from the Studio's module rules check. */
export function moduleViolations(design) {
  return assessArchitectureReview(design).filter(finding => finding.section === 'modules');
}

/** Every rule of the design's claimed styles it breaks, from the Studio's style check. */
export function styleViolations(design) {
  return (design.styleClaims ?? []).flatMap(item => evaluateStyleClaim(design, item));
}

/**
 * The module sheet of a design: each module on its list with its layer and uses from the Studio, its contract,
 * settings and formats from `MODULE_SHEET`, and the version of every format its modules pass.
 */
export function moduleSheet(design) {
  const style = styleOf(design);
  const modules = modulesOf(design).map(({ id, layer, uses = [] }) => {
    const row = MODULE_SHEET[style + ':' + id] ?? MODULE_SHEET[id] ?? {};
    return { id, layer, uses: [...uses], contract: row.contract ?? '', params: { ...row.params }, reads: [...row.reads ?? []], writes: [...row.writes ?? []] };
  });
  const formats = Object.fromEntries([...new Set(modules.flatMap(row => [...row.reads, ...row.writes]))].map(kind => [kind, 'v1']));
  return { modules, formats };
}

/** The design that the shape of `design` is compared with: its style, with or without the heat stream. */
function shapeOf(design) {
  const repository = styleOf(design) === 'repository';
  if (heatJoined(design)) return repository ? repositoryWithHeat() : pipelineWithHeat();
  return repository ? repositoryBase() : startingDesign();
}

/** The design with the crew's replay, heat readings and experiment, whatever the student did to them. */
export function normalize(design) {
  const { workloads, experiment: kept } = shapeOf(design);
  return { ...design, workloads: structuredClone(workloads), experiment: { ...kept } };
}

// Studio's text editor can reorder object fields while preserving array order (as in dead-air-design.mjs).
function equivalent(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const keys = Object.keys(left);
  return Array.isArray(left) === Array.isArray(right) && keys.length === Object.keys(right).length
    && keys.every(key => Object.hasOwn(right, key) && equivalent(left[key], right[key]));
}

const sorted = list => [...list].sort();
const sameList = (left, right) => left.length === right.length && left.every((item, index) => item === right[index]);
const moduleKey = ({ id, layer }) => `${id}:${layer}`;
const usesOf = (design, id) => modulesOf(design).find(item => item.id === id)?.uses ?? [];
const instanceKey = ({ id, type, host }) => `${id}:${type}:${host}`;
const connectionKey = ({ from, to }) => `${from}>${to}`;
const attachmentKeys = design => (design.connectorInstances ?? []).flatMap(item => (item.attachments ?? [])
  .map(({ role, endpoint }) => `${item.type}:${role}:${endpoint}`));
const inputEvent = (design, typeId, port) => design.types?.find(type => type.id === typeId)?.inputs?.find(item => item.id === port)?.event;
const RAW_PORTS = { pipeline: [['OpticalInput', 'frame', RAW.optical], ['HeatInput', 'reading', RAW.heat]],
  repository: [['OpticalAdapter', 'frame', RAW.optical], ['HeatAdapter', 'reading', RAW.heat]] };

// Each fixed part of the exercise, compared with the shape of the same style: whether a design keeps it, and the
// sentence that names it when it does not. The matcher's uses are the one part a design may change beyond its style.
const fixedParts = [
  {
    keeps: (design, shape) => sameList(sorted(modulesOf(design).map(moduleKey)), sorted(modulesOf(shape).map(moduleKey)))
      && modulesOf(shape).every(({ id }) => {
        const wanted = usesOf(shape, id);
        const uses = usesOf(design, id);
        const extra = id === 'matchHeat' ? uses.filter(use => use !== 'heatInstrument') : uses;
        return sameList(sorted(extra), sorted(wanted));
      }),
    sentence: 'A New Instrument counts changes against the crew’s module list, so it keeps the modules as they are named there.',
  },
  {
    keeps: (design, shape) => RAW_PORTS[styleOf(shape)].every(([type, port, event]) =>
      !shape.types.some(item => item.id === type) || inputEvent(design, type, port) === event),
    sentence: 'A New Instrument keeps each camera’s raw format as Mara described it.',
  },
  {
    keeps: design => (design.connectorInstances ?? []).every(item => {
      const type = design.connectorTypes?.find(candidate => candidate.id === item.type);
      if (type?.kind !== 'pipe') return true;
      return (item.attachments ?? []).filter(({ role }) => role === 'reader').length === 1 && type.settings?.capacity === PIPE_CAPACITY;
    }),
    sentence: 'A New Instrument keeps each pipe with one reader, as the crew wired them.',
  },
  {
    keeps: (design, shape) => Array.isArray(design.instances) && !design.assemblies?.length
      && sameList(sorted(design.instances.map(instanceKey)), sorted(shape.instances.map(instanceKey)))
      && sameList(sorted((design.connections ?? []).map(connectionKey)), sorted(shape.connections.map(connectionKey)))
      && sameList(sorted(attachmentKeys(design)), sorted(attachmentKeys(shape))),
    sentence: 'A New Instrument keeps the components and their connections as each style builds them. To change style, use the coach’s control.',
  },
  {
    keeps: (design, shape) => Array.isArray(design.types) && design.types.length === shape.types.length
      && shape.types.every(type => equivalent(design.types.find(item => item.id === type.id), type)),
    sentence: 'A New Instrument keeps every service time as the crew measured it.',
  },
];

const NO_HEAT_STORE = 'A New Instrument measures the analysis with the heat stream, or today’s pipeline as found. ' +
  'Add the heat camera’s adapter, the matcher and the match log, or go back to the pipeline.';

/**
 * Which named option a reported design is. A design that changes a part the exercise holds fixed is no option, and
 * `fixedPart` names that part. The module list says the style, whether the heat stream has joined and whether the
 * matcher uses the heat camera's driver.
 */
export function recognise(design) {
  if (!design || typeof design !== 'object') return { optionId: null, fixedPart: fixedParts[0].sentence };
  const shape = shapeOf(design);
  const broken = fixedParts.find(part => !part.keeps(design, shape));
  if (broken) return { optionId: null, fixedPart: broken.sentence };
  const style = styleOf(design);
  if (!heatJoined(design)) return style === 'pipeline' ? { optionId: 'as-found' } : { optionId: null, fixedPart: NO_HEAT_STORE };
  const raw = usesOf(design, 'matchHeat').includes('heatInstrument');
  if (style === 'repository') return { optionId: raw ? 'repository-raw-heat' : 'repository-heat' };
  return raw ? { optionId: null, fixedPart: fixedParts[0].sentence } : { optionId: 'pipeline-heat' };
}

/** The design the coach's style control builds: the heat stream joined as filters or through a shared store. */
export function withStyle(design, style) {
  return style === 'repository' ? repositoryWithHeat(design) : pipelineWithHeat(design);
}

/**
 * Kite's patch: the matcher reads the heat camera's raw format directly, skipping the module that turns it into
 * readings. Names the matcher and the module it skips.
 */
export function kitePatch(design) {
  return { design: withRawHeat(design), reader: 'matchHeat', skipped: styleOf(design) === 'repository' ? 'heatAdapter' : 'heatInput' };
}
