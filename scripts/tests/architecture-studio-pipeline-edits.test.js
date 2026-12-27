// The pipeline stage's edits (js/architecture-studio/pipeline-edits.mjs): what a box put into a pipe, taken out, moved
// along the chain or put on a processor does to the design, which of them it refuses and why, how a change the Studio
// made by its own means is named as one of these edits, and the sentence that says what changed.
const assert = require('node:assert/strict');
const test = require('node:test');
const { asFound, fullDesign } = require('./helpers/architecture-studio-pipeline-models.js');

const edits = import('../../js/architecture-studio/pipeline-edits.mjs');
const analysis = import('../../js/architecture-studio/analysis.mjs');

const sources = new Set(['camera', 'heat', 'laser']);
/** The chain from `start` as instance ids, following each box's first pipe out. */
function chainFrom(model, start) {
  const out = [start];
  for (let at = start; ;) {
    const next = model.connections.find(link => link.from.startsWith(`${at}.`));
    if (!next) return out;
    at = next.to.split('.')[0];
    out.push(at);
  }
}
const keys = model => model.connections.map(link => link.id).sort();

test('a box put into a pipe splits it in two, named by their ends, and runs where the filter beside it runs', async () => {
  const { applyPipelineEdit } = await edits;
  const { model, edit } = applyPipelineEdit(asFound(), { op: 'insert', type: 'Drop', connection: 'camera--calibrateA' }, { sources });
  assert.equal(edit.instance, 'drop-1');
  assert.deepEqual(chainFrom(model, 'camera'), ['camera', 'drop-1', 'calibrateA', 'dropA', 'measureA', 'detect', 'count', 'report']);
  assert.ok(keys(model).includes('camera--drop-1') && keys(model).includes('drop-1--calibrateA'));
  assert.ok(!keys(model).includes('camera--calibrateA'));
  assert.equal(model.instances.find(item => item.id === 'drop-1').host, 'Processor1', 'not the camera’s host');
  const { validateArchitecture } = await analysis;
  assert.deepEqual(validateArchitecture(model, { forRun: true }), []);
});

test('a box taken out joins the pipe that fed it to the pipe it fed', async () => {
  const { applyPipelineEdit } = await edits;
  const { model } = applyPipelineEdit(asFound(), { op: 'remove', instance: 'calibrateA' }, { sources });
  assert.deepEqual(chainFrom(model, 'camera'), ['camera', 'dropA', 'measureA', 'detect', 'count', 'report']);
  assert.ok(!model.instances.some(item => item.id === 'calibrateA'));
});

test('a Match taken out passes its counted stream on to what it fed, and its partner pipe goes with it', async () => {
  const { applyPipelineEdit } = await edits;
  const { model } = applyPipelineEdit(fullDesign(), { op: 'remove', instance: 'matchHeat' }, { sources });
  assert.ok(model.connections.some(link => link.from === 'detect.out' && link.to === 'matchLaser.dims'));
  assert.ok(!model.connections.some(link => link.from === 'heatMeasure.out'));
});

test('a box put after a source with no pipe yet takes its open output; after a box with one pipe out, goes into it', async () => {
  const { applyPipelineEdit } = await edits;
  const design = fullDesign();
  design.connections = design.connections.filter(link => !link.from.startsWith('heat.'));
  const open = applyPipelineEdit(design, { op: 'insert', type: 'UnpackB', after: 'heat' }, { sources });
  assert.equal(open.edit.instance, 'unpackB-1');
  assert.ok(open.model.connections.some(link => link.id === 'heat--unpackB-1' && link.to === 'unpackB-1.in'));
  assert.equal(open.model.instances.find(item => item.id === 'unpackB-1').host, 'Processor1');
  const into = applyPipelineEdit(asFound(), { op: 'insert', type: 'Drop', after: 'camera' }, { sources });
  assert.equal(into.edit.connection, 'camera--calibrateA');
});

test('a batch is one change: the store takes Count bursts’ place in one edit', async () => {
  const { applyPipelineEdit } = await edits;
  const { model, edit } = applyPipelineEdit(asFound(), { op: 'batch', edits: [
    { op: 'insert', type: 'Calibrate', connection: 'detect--count' }, { op: 'remove', instance: 'count' }] }, { sources });
  assert.deepEqual(edit.edits.map(step => step.op), ['insert', 'remove']);
  assert.ok(model.connections.some(link => link.from === 'calibrate-1.out' && link.to === 'report.in'));
  const refused = applyPipelineEdit(asFound(), { op: 'batch', edits: [{ op: 'remove', instance: 'camera' }] }, { sources });
  assert.equal(refused.code, 'source');
});

test('moving a box along the chain puts Drop before Calibrate in one edit', async () => {
  const { applyPipelineEdit } = await edits;
  const { model, edit } = applyPipelineEdit(asFound(), { op: 'move', instance: 'dropA', connection: 'camera--calibrateA' }, { sources });
  assert.equal(edit.op, 'move');
  assert.deepEqual(chainFrom(model, 'camera'), ['camera', 'dropA', 'calibrateA', 'measureA', 'detect', 'count', 'report']);
  assert.deepEqual(keys(model), ['calibrateA--measureA', 'camera--dropA', 'count--report', 'detect--count', 'dropA--calibrateA', 'measureA--detect']);
});

test('the edits it cannot make are refused with the reason', async () => {
  const { applyPipelineEdit } = await edits;
  const refusal = (model, edit) => { const { refused, code } = applyPipelineEdit(model, edit, { sources }); return `${code}: ${refused}`; };
  assert.match(refusal(asFound(), { op: 'move', instance: 'dropA', connection: 'calibrateA--dropA' }), /already/);
  assert.match(refusal(asFound(), { op: 'remove', instance: 'report' }), /completes|ends/);
  assert.match(refusal(asFound(), { op: 'insert', type: 'Nothing', connection: 'camera--calibrateA' }), /type/);
  assert.match(refusal(asFound(), { op: 'insert', type: 'Drop', connection: 'nowhere' }), /pipe/);
  assert.match(refusal(asFound(), { op: 'remove', instance: 'camera' }), /source/);
});

test('a branch is put on a processor as one edit, every box of it', async () => {
  const { applyPipelineEdit } = await edits;
  const laser = ['laserUnpack', 'laserDrop', 'laserCalibrate'];
  const { model } = applyPipelineEdit(fullDesign({ laserHost: 'Processor1' }), { op: 'host', instances: laser, host: 'Processor2' }, { sources });
  assert.deepEqual(model.instances.filter(item => laser.includes(item.id)).map(item => item.host), ['Processor2', 'Processor2', 'Processor2']);
});

test('a second pipe between the same two boxes gets its own key', async () => {
  const { pipeKey } = await edits;
  const model = asFound();
  assert.equal(pipeKey(model, 'dropA', 'measureA'), 'dropA--measureA--2');
  assert.equal(pipeKey(model, 'measureA', 'dropA'), 'measureA--dropA');
});

test('a change the Studio made by its own means is named as the edit it is', async () => {
  const { describeChange } = await edits;
  const before = asFound();
  const connected = structuredClone(before);
  connected.connections.push({ id: 'dropA--count', from: 'dropA.out', to: 'count.in', mode: 'queue', delayMs: 0 });
  assert.deepEqual(describeChange(before, connected), { op: 'connect', connection: 'dropA--count', from: 'dropA.out', to: 'count.in' });
  const cut = structuredClone(before);
  cut.connections = cut.connections.filter(link => link.id !== 'dropA--measureA');
  assert.deepEqual(describeChange(before, cut), { op: 'disconnect', connection: 'dropA--measureA' });
  const moved = structuredClone(before);
  moved.instances.find(item => item.id === 'dropA').host = 'Processor2';
  assert.deepEqual(describeChange(before, moved), { op: 'host', instances: ['dropA'], host: 'Processor2' });
  const changed = structuredClone(before);
  changed.instances.find(item => item.id === 'dropA').queue = 5;
  assert.deepEqual(describeChange(before, changed), { op: 'update', instances: ['dropA'] });
});

test('every edit is said in one sentence, in the stage’s names', async () => {
  const { editSentence } = await edits;
  const names = { camera: 'Optical camera', calibrateA: 'Calibrate A', dropA: 'Drop damaged A', 'drop-1': 'Drop', Processor2: 'Processor2' };
  const nameOf = id => names[id] ?? id;
  assert.equal(editSentence({ op: 'move', instance: 'dropA', between: ['camera', 'calibrateA'] }, nameOf),
    'Drop damaged A moved between Optical camera and Calibrate A.');
  assert.equal(editSentence({ op: 'insert', instance: 'drop-1', between: ['camera', 'calibrateA'] }, nameOf),
    'Drop put between Optical camera and Calibrate A.');
  assert.equal(editSentence({ op: 'remove', instance: 'calibrateA' }, nameOf), 'Calibrate A taken out.');
  assert.equal(editSentence({ op: 'host', instances: ['dropA'], host: 'Processor2' }, nameOf), 'Drop damaged A now runs on Processor2.');
  assert.equal(editSentence({ op: 'connect', from: 'camera.out', to: 'dropA.in' }, nameOf), 'Pipe from Optical camera to Drop damaged A added.');
});
