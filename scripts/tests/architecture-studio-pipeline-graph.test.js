// The pipeline stage's drawing (js/architecture-studio/pipeline-graph.mjs): which cards the Architecture and Deployment
// show (a closed fold is one card), in which row and column each stands, and what a pipe and a card say. The layout's
// promises: a row per branch, every pipe left to right, no two cards in one cell, and few enough columns to read.
const assert = require('node:assert/strict');
const test = require('node:test');
const { asFound, asFoundPipeline, fullDesign, fullPipeline } = require('./helpers/architecture-studio-pipeline-models.js');

const graphModule = import('../../js/architecture-studio/pipeline-graph.mjs');
const missionModule = import('../../js/architecture-studio/pipeline-mission.mjs');
const projection = import('../../js/architecture-studio/diagram-projection.mjs');

async function drawn(design, raw, viewKind = 'topology') {
  const { pipelineGraph } = await graphModule;
  const { readPipeline } = await missionModule;
  const { diagramSnapshot } = await projection;
  const pipeline = readPipeline(raw, design);
  const graph = diagramSnapshot(design, { kind: viewKind });
  return pipelineGraph(graph, pipeline, design);
}
const cell = graph => new Map(graph.nodes.filter(node => node.row !== undefined).map(node => [node.id, [node.row, node.column]]));
const columns = graph => Math.max(...graph.nodes.map(node => node.column ?? 0)) + 1;

test('the chain as found is one row of seven, left to right', async () => {
  const graph = await drawn(asFound(), asFoundPipeline());
  const cells = cell(graph);
  assert.deepEqual(['camera', 'calibrateA', 'dropA', 'measureA', 'detect', 'count', 'report'].map(id => cells.get(`instance:${id}`)),
    [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6]]);
});

test('with every branch folded the full design is three rows and seven columns, and each pipe runs left to right', async () => {
  const graph = await drawn(fullDesign(), fullPipeline(null));
  assert.equal(columns(graph), 7);
  const cells = cell(graph);
  assert.deepEqual(cells.get('fold:heat'), [1, 1]);
  assert.deepEqual(cells.get('fold:laser'), [2, 1]);
  assert.equal(cells.get('instance:matchHeat')[0], 0, 'a join stands in its first input’s row');
  for (const edge of graph.edges) assert.ok(cells.get(edge.from.node)[1] < cells.get(edge.to.node)[1], `${edge.id} runs left to right`);
  const taken = [...cells.values()].map(String);
  assert.equal(new Set(taken).size, taken.length, 'no two cards in one cell');
});

test('an open fold shows every member in its row, and the chain behind it moves right by as many columns', async () => {
  for (const [open, expected] of [['optical', 10], ['heat', 9], ['laser', 7]]) {
    const graph = await drawn(fullDesign(), fullPipeline(open));
    assert.equal(columns(graph), expected, `${open} open`);
    const members = fullPipeline().folds[open].members;
    for (const id of members) assert.ok(graph.nodes.some(node => node.id === `instance:${id}`), `${id} drawn`);
    assert.ok(!graph.nodes.some(node => node.id === `fold:${open}`));
  }
});

test('a closed fold is one card whose ports carry the pipes that leave it, and the pipes inside it are not drawn', async () => {
  const graph = await drawn(fullDesign(), fullPipeline('optical'));
  const heat = graph.nodes.find(node => node.id === 'fold:heat');
  assert.equal(heat.label, 'Heat branch');
  assert.deepEqual(heat.ports.map(port => port.direction).sort(), ['input', 'output']);
  assert.ok(!graph.edges.some(edge => edge.id === 'connection:heatUnpack--heatDrop'));
  const into = graph.edges.find(edge => edge.id === 'connection:heatMeasure--matchHeat');
  assert.equal(into.from.node, 'fold:heat');
  assert.equal(into.to.node, 'instance:matchHeat');
});

test('a card carries its stage name and only a source’s or a sink’s stereotype; a pipe has no caption', async () => {
  const graph = await drawn(asFound(), asFoundPipeline());
  const node = id => graph.nodes.find(item => item.id === `instance:${id}`);
  assert.equal(node('dropA').label, 'Drop damaged A');
  assert.deepEqual(node('camera').stereotypes, ['source']);
  assert.deepEqual(node('report').stereotypes, ['sink']);
  assert.equal(node('dropA').stereotypes, undefined);
  const edge = graph.edges.find(item => item.id === 'connection:camera--calibrateA');
  assert.equal(edge.caption, false);
  assert.equal(edge.name, 'Pipe from Optical camera to Calibrate A');
});

test('a pipe named with its kind of data says it', async () => {
  const raw = { ...asFoundPipeline(), kinds: { 'camera--calibrateA': 'raw frames A' } };
  const graph = await drawn(asFound(), raw);
  assert.equal(graph.edges.find(item => item.id === 'connection:camera--calibrateA').name, 'Pipe from Optical camera to Calibrate A, raw frames A');
});

test('in Deployment a closed fold is one card on its processor, which a student moves as one', async () => {
  const graph = await drawn(fullDesign(), fullPipeline(null), 'deployment');
  const laser = graph.nodes.find(node => node.id === 'fold:laser');
  assert.deepEqual(laser.containers, [{ host: 'host:Processor2' }]);
  assert.ok(graph.edges.some(edge => edge.from.node === 'fold:laser' && edge.to.node === 'host:Processor2'));
  assert.ok(!graph.nodes.some(node => node.id === 'instance:laserDrop'));
});

test('a faulty pipeline says what is wrong', async () => {
  const { readPipeline } = await missionModule;
  assert.throws(() => readPipeline({ rows: [{ id: 'x', source: 'nowhere' }] }, asFound()), /nowhere/);
  assert.throws(() => readPipeline({ rows: [], folds: { a: { label: 'A', members: ['ghost'] } } }, asFound()), /ghost/);
  assert.throws(() => readPipeline({ rows: [], open: 'missing' }, asFound()), /missing/);
  assert.throws(() => readPipeline({ rows: [], palette: [{ type: 'Nope', label: 'Nope' }] }, asFound()), /Nope/);
  assert.throws(() => readPipeline({ rows: [], slow: 0 }, asFound()), /slow/);
});

test('a box whose output waits for its pipe keeps its output port and is no sink; Report, where the run ends, is', async () => {
  const design = fullDesign();
  design.connections = design.connections.filter(link => link.from !== 'heatMeasure.out');
  const graph = await drawn(design, fullPipeline('heat'));
  const measure = graph.nodes.find(node => node.id === 'instance:heatMeasure');
  assert.equal(measure.stereotypes, undefined);
  assert.ok(measure.ports.some(port => port.direction === 'output'));
  assert.deepEqual(graph.nodes.find(node => node.id === 'instance:report').stereotypes, ['sink']);
});

test('a card not named yet keeps its name and mark for its size, says it is a step not named yet, and is named in place', async () => {
  const graph = await drawn(asFound(), { ...asFoundPipeline(), unnamed: ['camera', 'dropA'] });
  const card = id => graph.nodes.find(node => node.id === `instance:${id}`);
  // The name and the mark are drawn (and hidden by the card's class), so the card has the size it will have with them.
  assert.equal(card('camera').label, 'Optical camera');
  assert.deepEqual(card('camera').stereotypes, ['source']);
  assert.match(card('camera').cardClass, /\bis-unnamed\b/);
  assert.equal(card('camera').labelName, 'Step 1, not named yet');
  assert.equal(card('dropA').labelName, 'Step 3, not named yet');
  assert.equal(card('calibrateA').labelName, undefined);
  assert.doesNotMatch(card('calibrateA').cardClass, /is-unnamed/);
  // A pipe between steps not named yet does not say their names either.
  const pipe = graph.edges.find(edge => edge.id === 'connection:camera--calibrateA');
  assert.equal(pipe.name, 'Pipe from step 1 to Calibrate A');
});

test('marks can be left out while names show: no «source» or «sink» until the page shows them', async () => {
  const hidden = await drawn(asFound(), { ...asFoundPipeline(), marks: false });
  assert.ok(hidden.nodes.every(node => !node.stereotypes?.length));
  const shown = await drawn(asFound(), { ...asFoundPipeline(), marks: true });
  assert.deepEqual(shown.nodes.find(node => node.id === 'instance:report').stereotypes, ['sink']);
});

test('a page’s own groups for the list: each with a heading and a line, entries in them, and a store marked as a store', async () => {
  const { readPipeline, isStore } = await missionModule;
  const design = fullDesign();
  design.types.push({ ...design.types.find(type => type.id === 'Count'), id: 'Store' });
  design.instances.push({ id: 'store', type: 'Store', host: 'Processor1', queue: 10000 });
  const groups = [{ id: 'join', heading: 'To bring two cameras’ data together', line: 'Two pipes in, one out.' },
    { id: 'chain', heading: 'In the chain already', line: '' }];
  const pipeline = readPipeline({ ...fullPipeline(null), groups, palette: [
    { type: 'Match', label: 'Match', group: 'join', does: 'pairs each dim', cost: '1 minute to wire' },
    { type: 'Store', label: 'Shared store', group: 'join', store: true },
    { type: 'Count', label: 'Count bursts', group: 'chain' }] }, design);
  assert.deepEqual(pipeline.groups, groups);
  assert.equal(isStore(pipeline, design, 'store'), true);
  assert.equal(isStore(pipeline, design, 'count'), false);
  assert.throws(() => readPipeline({ ...fullPipeline(null), groups, palette: [{ type: 'Match', group: 'nowhere' }] }, design), /group/);
  // Without groups of its own the list keeps Filters and Stores.
  assert.deepEqual(readPipeline(fullPipeline(null), design).groups.map(group => group.id), ['Filters', 'Stores']);
});

test('a folded branch’s ports are named by the boxes they lead into and out of, never by an id', async () => {
  const graph = await drawn(fullDesign(), fullPipeline(null));
  const fold = graph.nodes.find(node => node.id === 'fold:heat');
  for (const port of fold.ports.filter(port => port.id !== 'host')) assert.doesNotMatch(port.label, /^[a-z]+[A-Z]|-/, port.label);
});
