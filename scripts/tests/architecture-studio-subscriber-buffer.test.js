// A queue of its own for each subscriber (named-connectors.ts `attachments[].buffer`): a publish-subscribe connector's
// receiving attachment may bring its own buffer, in place of the type's receiver buffer, so two subscribers on one bus
// can hold different amounts and follow different rules when full. Read, refused where it means nothing, simulated, kept.
const assert = require('node:assert/strict');
const test = require('node:test');

const analysis = import('../../js/architecture-studio/analysis.mjs');
const versions = import('../../js/architecture-studio/project-versions.mjs');

const port = id => ({ id, event: 'Picture' });
const component = (id, inputs, outputs, ms) => ({ id, inputs: inputs.map(port), outputs: outputs.map(port),
  handlers: inputs.map(input => ({ input, outcomes: [{ probability: 1, durationMs: ms, emit: outputs }] })) });

/** A camera every 10 ms into a bus; Sophia's archive and Malik's view each take 100 ms a picture. */
function busDesign({ archive, view, elements = true } = {}) {
  const roles = [{ id: 'publisher', event: 'Picture', direction: 'input' }, { id: 'subscriber', event: 'Picture', direction: 'output' }];
  return {
    version: 1, title: 'Bus', hosts: [{ id: 'Ship', slots: 8, mttfMs: null, mttrMs: null, idleW: 0, activeW: 0, downW: 0 }],
    types: [component('Camera', ['tick'], ['out'], 0), component('Archive', ['in'], ['stored'], 100), component('View', ['in'], ['shown'], 100)],
    instances: [['camera', 'Camera'], ['archive', 'Archive'], ['view', 'View']].map(([id, type]) => ({ id, type, host: 'Ship', queue: 0 })),
    connections: [],
    connectorTypes: [{ id: 'Bus', kind: 'publish-subscribe', roles, ...(elements && { elements: [
      { element: 'distribute', to: 'matching' }, { element: 'buffer', scope: 'receiver', capacity: 8, whenFull: 'drop-newest' },
      { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'wait' }] }) }],
    connectorInstances: [{ id: 'bus', type: 'Bus', attachments: [
      { role: 'publisher', endpoint: 'camera.out' },
      { role: 'subscriber', endpoint: 'archive.in', ...(archive && { buffer: archive }) },
      { role: 'subscriber', endpoint: 'view.in', ...(view && { buffer: view }) }] }],
    workloads: [{ id: 'flashes', target: 'camera.tick', schedule: 'periodic', startMs: 0, intervalMs: 10, untilMs: 500, completion: 'view.shown', deadlineMs: 100000 }],
    experiment: { horizonMs: 5000, replications: 1, seed: 1 },
  };
}
const served = (result, instance) => result.flow.services.filter(service => service.instance === instance).length;

test('each subscriber holds what its own queue holds: one place for Malik, the type’s eight for the archive', async () => {
  const { analyzeArchitecture } = await analysis;
  const result = analyzeArchitecture(busDesign({ view: { capacity: 1, whenFull: 'drop-newest' } }), {}, { flow: { windowMs: 5000, maxItems: 20000 } });
  assert.ok(result.simulated, JSON.stringify(result.issues));
  // 50 pictures in 0.5 s at 100 ms each: five served while they arrive, then what the queue held when they stopped.
  assert.equal(served(result, 'archive'), 5 + 8);
  assert.equal(served(result, 'view'), 5 + 1);
  const same = analyzeArchitecture(busDesign({}), {}, { flow: { windowMs: 5000, maxItems: 20000 } });
  assert.equal(served(same, 'view'), 5 + 8);
});

test('a buffer of its own is refused where it means nothing, and kept in a saved project', async () => {
  const { validateArchitecture } = await analysis;
  const issues = design => validateArchitecture(design);
  assert.ok(issues(busDesign({ view: { capacity: 1, whenFull: 'drop-newest' }, elements: false }))
    .some(issue => String(issue.path).endsWith('.buffer') && /receiver buffer/.test(issue.message)));
  assert.ok(issues(busDesign({ view: { capacity: 0, whenFull: 'drop-newest' } })).some(issue => String(issue.path).endsWith('.buffer.capacity')));
  assert.ok(issues(busDesign({ view: { capacity: 2, whenFull: 'later' } })).some(issue => String(issue.path).endsWith('.buffer.whenFull')));
  assert.deepEqual(issues(busDesign({ view: { capacity: 2, whenFull: 'drop-oldest' } })).filter(issue => /buffer/.test(issue.path)), []);
  const { projectOf } = await versions;
  const saved = JSON.parse(JSON.stringify(projectOf(busDesign({ view: { capacity: 2, whenFull: 'drop-oldest' } }))));
  const design = saved.versions?.[0]?.design ?? saved.design ?? Object.values(saved.versions ?? {})[0]?.design;
  const view = design.connectorInstances[0].attachments.find(item => item.endpoint === 'view.in');
  assert.deepEqual(view.buffer, { capacity: 2, whenFull: 'drop-oldest' });
});
