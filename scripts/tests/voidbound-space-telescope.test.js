const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const load = name => import('file://' + path.join(__dirname, '../../js/voidbound', name + '.mjs'));

test('every exposure of a picture has its own light, and together they surround the telescope', async () => {
  const { exposure } = await load('space-telescope-light');
  for (const count of [8, 16, 48]) {
    const all = Array.from({ length: count }, (_, i) => exposure(i, count));
    for (const light of ['sun', 'sky']) {
      assert.equal(new Set(all.map(e => e[light].map(v => v.toFixed(6)).join())).size, count, `${light}, ${count} exposures`);
    }
    // An even sky has no preferred side.
    for (const axis of [0, 1, 2]) {
      const lean = all.reduce((sum, e) => sum + e.sky[axis], 0) / count;
      assert.ok(Math.abs(lean) < .12, `the sky leans ${lean} along axis ${axis}`);
    }
  }
});

test('the telescope is one sound mesh and the same on every visit', async () => {
  const [{ spaceTelescope, vertexSize }, { finishes }] = await Promise.all(['space-telescope-shape', 'space-telescope-finishes'].map(load));
  const model = spaceTelescope(), again = spaceTelescope();
  const count = model.vertices.length / vertexSize;
  assert.ok(Buffer.from(model.vertices.buffer).equals(Buffer.from(again.vertices.buffer)));
  assert.ok(model.indices.every(i => i < count));
  const view = new DataView(model.vertices.buffer);
  for (let i = 0; i < count; i++) {
    const at = i * vertexSize;
    for (const offset of [0, 4, 8, 16, 20]) assert.ok(Number.isFinite(view.getFloat32(at + offset, true)));
    assert.ok(model.vertices[at + 24] < Object.keys(finishes).length);
  }
});
