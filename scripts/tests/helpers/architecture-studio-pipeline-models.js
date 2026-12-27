// Pipelines shaped like Stargazer's exercise 2, for the pipeline stage's unit tests and specs: three sources (an
// optical camera at 20 frames a second, a heat camera at 10, a ranging laser at 100), filters with their service times,
// Match with two inputs, Count and Report, on two processors. Every filter port carries `Item`; connection ids are the
// pipe keys `from--to`.

const host = (id, slots = 1) => ({ id, slots, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 });
const port = id => ({ id, event: 'Item' });

/** A filter type: `ms` per item; `passOn` is the share of items it passes on (Detect passes one in eight). */
function filter(id, ms, { passOn = 1, inputs = ['in'], output = 'out' } = {}) {
  const emitting = { probability: passOn, durationMs: ms, emit: output ? [output] : [] };
  const outcomes = passOn < 1 ? [emitting, { probability: 1 - passOn, durationMs: ms, emit: [] }] : [emitting];
  return {
    id, inputs: inputs.map(port), outputs: output ? [port(output)] : [],
    handlers: inputs.map((input, index) => ({ input, outcomes: index === 0 ? outcomes : [{ probability: 1, durationMs: ms, emit: [] }] })),
  };
}
const source = id => ({ id, inputs: [{ id: 'tick', event: 'Tick' }], outputs: [port('out')],
  handlers: [{ input: 'tick', outcomes: [{ probability: 1, durationMs: 0, emit: ['out'] }] }] });

const TYPES = [
  source('OpticalCamera'), source('HeatCamera'), source('RangingLaser'),
  filter('CalibrateA', 0.5), filter('DropA', 0.5), filter('MeasureA', 2),
  filter('UnpackA', 2.75), filter('UnpackB', 2.75), filter('UnpackC', 2.75),
  filter('Drop', 2.25), filter('Calibrate', 2.25), filter('Measure', 3.75),
  filter('Detect', 2.75, { passOn: 1 / 8 }), filter('Match', 2.25, { inputs: ['dims', 'partner'] }),
  filter('Count', 1.8, { passOn: 1 / 10 }), filter('Report', 0, { inputs: ['in'], output: 'done' }),
  filter('Store', 0.5),
];
const PERIOD = { camera: 50, heat: 100, laser: 10 };
const SOURCE_TYPE = { camera: 'OpticalCamera', heat: 'HeatCamera', laser: 'RangingLaser' };

/**
 * A design from `chain`: a list of [instance, type, host] in an order where every input comes first, and `pipes`, a
 * list of [from, to, port] (port defaults to `in`). Sources sit on host Buoy, Report on Bridge.
 */
function pipelineDesign(title, chain, pipes, { untilMs = 10000 } = {}) {
  const sources = chain.filter(([, type]) => Object.values(SOURCE_TYPE).includes(type)).map(([id]) => id);
  const used = new Set(chain.map(([, type]) => type));
  return {
    version: 1, title,
    // Every palette filter is a type of the design, placed or not.
    types: TYPES.filter(type => used.has(type.id) || !type.id.endsWith('Camera') && type.id !== 'RangingLaser').map(type => structuredClone(type)),
    hosts: [host('Buoy', 4), host('Processor1'), host('Processor2'), host('Bridge', 4)],
    instances: chain.map(([id, type, onHost]) => ({ id, type, host: onHost, queue: 10000 })),
    connections: pipes.map(([from, to, input = 'in']) => ({ id: `${from}--${to}`, from: `${from}.out`, to: `${to}.${input}`, mode: 'queue', delayMs: 0 })),
    workloads: sources.map(id => ({ id: `${id}-items`, target: `${id}.tick`, schedule: 'periodic', startMs: 0, intervalMs: PERIOD[id],
      untilMs, completion: 'report.done', deadlineMs: 500 })),
    experiment: { horizonMs: untilMs + 500, replications: 1, seed: 1 },
  };
}

/** The analysis as found: Calibrate A before Drop A, seven boxes in one row. */
function asFound() {
  return pipelineDesign('As found', [
    ['camera', 'OpticalCamera', 'Buoy'], ['calibrateA', 'CalibrateA', 'Processor1'], ['dropA', 'DropA', 'Processor1'],
    ['measureA', 'MeasureA', 'Processor1'], ['detect', 'Detect', 'Processor1'], ['count', 'Count', 'Processor1'], ['report', 'Report', 'Bridge'],
  ], [['camera', 'calibrateA'], ['calibrateA', 'dropA'], ['dropA', 'measureA'], ['measureA', 'detect'], ['detect', 'count'], ['count', 'report']]);
}

/** Three sources, general branches, a Match for heat and one for the laser, Count and Report; the laser on `laserHost`. */
function fullDesign({ laserHost = 'Processor2' } = {}) {
  const branch = (prefix, sourceId, unpack, filters, onHost) => [
    [`${prefix}Unpack`, unpack, onHost], ...filters.map(([name, type]) => [`${prefix}${name}`, type, onHost])];
  const chain = [
    ['camera', 'OpticalCamera', 'Buoy'], ['heat', 'HeatCamera', 'Buoy'], ['laser', 'RangingLaser', 'Buoy'],
    ...branch('optical', 'camera', 'UnpackA', [['Drop', 'Drop'], ['Calibrate', 'Calibrate'], ['Measure', 'Measure']], 'Processor1'),
    ['detect', 'Detect', 'Processor1'],
    ...branch('heat', 'heat', 'UnpackB', [['Drop', 'Drop'], ['Calibrate', 'Calibrate'], ['Measure', 'Measure']], 'Processor1'),
    ...branch('laser', 'laser', 'UnpackC', [['Drop', 'Drop'], ['Calibrate', 'Calibrate']], laserHost),
    ['matchHeat', 'Match', 'Processor1'], ['matchLaser', 'Match', 'Processor1'], ['count', 'Count', 'Processor1'], ['report', 'Report', 'Bridge'],
  ];
  const line = ids => ids.slice(1).map((id, index) => [ids[index], id]);
  return pipelineDesign('Full design', chain, [
    ...line(['camera', 'opticalUnpack', 'opticalDrop', 'opticalCalibrate', 'opticalMeasure', 'detect']),
    ...line(['heat', 'heatUnpack', 'heatDrop', 'heatCalibrate', 'heatMeasure']),
    ...line(['laser', 'laserUnpack', 'laserDrop', 'laserCalibrate']),
    ['detect', 'matchHeat', 'dims'], ['heatMeasure', 'matchHeat', 'partner'],
    ['matchHeat', 'matchLaser', 'dims'], ['laserCalibrate', 'matchLaser', 'partner'],
    ['matchLaser', 'count'], ['count', 'report'],
  ]);
}

/** Two rows, as the exercise's first goal has them: the optical branch and the heat branch, joined by one Match. */
function twoRowDesign() {
  const design = fullDesign();
  const gone = new Set(['laser', 'laserUnpack', 'laserDrop', 'laserCalibrate', 'matchLaser']);
  const of = address => address.split('.')[0];
  design.title = 'Two rows';
  design.instances = design.instances.filter(item => !gone.has(item.id));
  design.connections = design.connections.filter(link => !gone.has(of(link.from)) && !gone.has(of(link.to)));
  design.connections.push({ id: 'matchHeat--count', from: 'matchHeat.out', to: 'count.in', mode: 'queue', delayMs: 0 });
  design.workloads = design.workloads.filter(workload => !gone.has(of(workload.target)));
  return design;
}

const ROWS = [
  { id: 'optical', label: 'Optical branch', source: 'camera' },
  { id: 'heat', label: 'Heat branch', source: 'heat' },
  { id: 'laser', label: 'Laser branch', source: 'laser' },
];
const FOLDS = {
  optical: { label: 'Optical branch', members: ['opticalUnpack', 'opticalDrop', 'opticalCalibrate', 'opticalMeasure'] },
  heat: { label: 'Heat branch', members: ['heatUnpack', 'heatDrop', 'heatCalibrate', 'heatMeasure'] },
  laser: { label: 'Laser branch', members: ['laserUnpack', 'laserDrop', 'laserCalibrate'] },
};
const DOES = {
  UnpackB: ['reads the heat camera’s frames into the common format', '10 of Kite’s minutes'],
  Drop: ['takes damaged frames out', '5 of Kite’s minutes'],
  Calibrate: ['subtracts the sensor’s dark level', '5 of Kite’s minutes'],
  Measure: ['turns a frame into one number', '5 of Kite’s minutes'],
  Match: ['pairs each dim with another stream', '1 of Kite’s minutes'],
};
const PALETTE = [
  ...['UnpackB', 'Drop', 'Calibrate', 'Measure', 'Match'].map(type => ({ type, label: type.replace(/^Unpack(.)$/, 'Unpack $1'),
    does: DOES[type][0], cost: DOES[type][1] })),
  { type: 'Store', label: 'Shared store', group: 'Stores', does: 'keeps every stream’s items for its readers', cost: '10 of Kite’s minutes' },
];
const NAMES = {
  camera: 'Optical camera', heat: 'Heat camera', laser: 'Ranging laser', calibrateA: 'Calibrate A', dropA: 'Drop damaged A',
  measureA: 'Measure A', detect: 'Detect dims', count: 'Count bursts', report: 'Report', matchHeat: 'Match heat', matchLaser: 'Match laser',
};

/** The pipeline mission of the full design with `open` drawn open (or none). */
function fullPipeline(open = null) {
  return { rows: structuredClone(ROWS), folds: structuredClone(FOLDS), open, palette: structuredClone(PALETTE), names: { ...NAMES } };
}
/** The two-row design's pipeline, both branches folded unless `open`. */
function twoRowPipeline(open = null) {
  const pipeline = fullPipeline(open === 'laser' ? null : open);
  pipeline.rows = pipeline.rows.slice(0, 2);
  delete pipeline.folds.laser;
  return pipeline;
}
const asFoundPipeline = () => ({ rows: [structuredClone(ROWS[0])], palette: structuredClone(PALETTE), names: { ...NAMES } });

module.exports = { asFound, asFoundPipeline, fullDesign, fullPipeline, pipelineDesign, twoRowDesign, twoRowPipeline, PERIOD };
