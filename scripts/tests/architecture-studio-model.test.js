const assert = require('node:assert/strict');
const test = require('node:test');

const modelModule = import('../../js/architecture-studio/model.mjs');

async function draft() {
  const api = await modelModule;
  const model = api.blankModel();
  model.hosts = [{ id: 'cpu', slots: 2, mttfMs: null, mttrMs: null, idleW: 0, activeW: 1, downW: 0 }];
  model.types = [{
    id: 'worker',
    inputs: [{ id: 'input', event: 'task' }],
    outputs: [{ id: 'output', event: 'task' }],
    handlers: [{ input: 'input', outcomes: [{ probability: 1, durationMs: 10, emit: ['output'] }] }],
  }];
  model.instances = ['one', 'two'].map(id => ({ id, type: 'worker', host: 'cpu', queue: 0 }));
  model.workloads = [{
    id: 'load', target: 'one.input', schedule: 'once', startMs: 0,
    intervalMs: null, untilMs: null, completion: 'two.output', deadlineMs: 100,
  }];
  return { api, model };
}

test('a valid design round trips and a disconnected observation can be simulated', async () => {
  const { api, model } = await draft();
  assert.deepEqual(api.validateModel(model, { forRun: true }), []);
  const { printDesignDsl } = await import('../../js/architecture-studio/studio-dsl.mjs');
  assert.deepEqual(api.parseModel(printDesignDsl(model)), model);
  assert.deepEqual(api.parseModel(JSON.stringify(model)), model);
  assert.throws(() => api.parseModel('{"version":2}'), /version/i);
});

test('a behavior draft is editable, but an executable input needs a handler', async () => {
  const { api, model } = await draft();
  model.types[0].handlers = [];
  assert.deepEqual(api.validateModel(model), []);
  assert.match(api.validateModel(model, { forRun: true }).map(issue => issue.message).join(' '), /handler/);
});

test('alternative probabilities describe a complete distribution', async () => {
  const { api, model } = await draft();
  model.types[0].handlers[0].outcomes[0].probability = 0.9;
  assert.match(api.validateModel(model).map(issue => issue.message).join(' '), /sum to 1/);
});

test('connections enforce port direction and matching event types', async () => {
  const { api, model } = await draft();
  model.connections = [{ id: 'link', from: 'one.output', to: 'two.input', mode: 'queue', delayMs: 0 }];
  model.types[0].outputs[0].event = 'response';
  assert.match(api.validateModel(model).map(issue => issue.message).join(' '), /event type/);
  model.connections[0].from = 'one.input';
  assert.match(api.validateModel(model).map(issue => issue.message).join(' '), /output port/);
});

test('only blocking cycles are forbidden', async () => {
  const { api, model } = await draft();
  model.connections = [
    { id: 'forward', from: 'one.output', to: 'two.input', mode: 'call', delayMs: 0 },
    { id: 'back', from: 'two.output', to: 'one.input', mode: 'call', delayMs: 0 },
  ];
  assert.match(api.validateModel(model).map(issue => issue.message).join(' '), /cycle/);
  model.connections[1].mode = 'queue';
  assert.deepEqual(api.validateModel(model), []);
});
