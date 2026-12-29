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

test('the enlarged negative keeps every visible edge in the same place on the photograph', async () => {
  const [{ spaceTelescope, vertexSize }, { projection, plateProjection, plateZoom }] =
    await Promise.all(['space-telescope-shape', 'telescope-pose'].map(load));
  const { vertices, indices } = spaceTelescope();
  const data = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4);
  const x = new Float32Array(vertices.length / vertexSize), y = new Float32Array(x.length);
  let error = 0;
  for (let i = 0; i < x.length; i++) {
    const p = i * vertexSize / 4;
    const clip = (m, row) => m[row] * data[p] + m[row + 4] * data[p + 1] + m[row + 8] * data[p + 2] + m[row + 12];
    const where = (m, row) => clip(m, row) / clip(m, 3);
    x[i] = where(plateProjection, 0);
    y[i] = where(plateProjection, 1);
    error = Math.max(error, Math.abs(1 + (x[i] - 1) / plateZoom - where(projection, 0)),
      Math.abs(-1 + (y[i] + 1) / plateZoom - where(projection, 1)));
  }
  assert.ok(error * 4096 < 0.01, `shift of ${error * 4096} pixels on an 8K screen`);

  // The wings run out below and to the right. Check where their edges
  // cross the frame too, since both ends of a long edge can be offscreen.
  let left = 1, top = -1;
  for (let k = 0; k < indices.length; k++) {
    const a = indices[k], b = indices[k % 3 === 2 ? k - 2 : k + 1];
    if (y[a] >= -1) left = Math.min(left, x[a]);
    if ((y[a] < -1) !== (y[b] < -1)) left = Math.min(left, x[a] + (x[b] - x[a]) * (-1 - y[a]) / (y[b] - y[a]));
    if (x[a] <= 1) top = Math.max(top, y[a]);
    if ((x[a] > 1) !== (x[b] > 1)) top = Math.max(top, y[a] + (y[b] - y[a]) * (1 - x[a]) / (x[b] - x[a]));
  }
  assert.ok(left > -1 && top < 1, `telescope clipped at left ${left}, top ${top}`);
});

test('one Sun lights the telescope and the Earth beside it', async () => {
  const [{ earthViews }, { sun }, { projection }] = await Promise.all(['earth-views', 'space-telescope-light', 'telescope-pose'].map(load));
  // Follow the telescope's sunlight through the camera that photographs it.
  // Before the division by distance its picture is linear: right and up on
  // the 1672 by 941 gate, and the distance away.
  const seen = row => [0, 1, 2].reduce((sum, axis) => sum + projection[4 * axis + row] * sun[axis], 0);
  const onTelescope = [seen(0), seen(1) * 941 / 1672, seen(3)], onEarth = earthViews.photograph.sun;
  const cosine = onTelescope.reduce((sum, v, i) => sum + v * onEarth[i], 0) / Math.hypot(...onTelescope) / Math.hypot(...onEarth);
  const degrees = Math.acos(Math.min(1, cosine)) * 180 / Math.PI;
  assert.ok(degrees < 1, `the two directions differ by ${degrees.toFixed(1)} degrees`);
});

test('the telescope on the hill looks at the counting star', async () => {
  const [{ meshBuilder, refractor, finishes }, { guideStar, wideFocal }] = await Promise.all(['optical-instruments', 'discovery'].map(load));
  const mesh = meshBuilder();
  refractor(mesh);
  const { vertices } = mesh.finish();
  // The skin of the straight barrel, from its two ends: row 0 lies at the
  // eye, row 1 at the front lens. The mesh measures y down and looks along -Z.
  const ends = [0, 1].map(end => {
    let n = 0;
    const middle = [0, 0, 0];
    for (let i = 0; i < vertices.length; i += 9) {
      if (vertices[i + 6] !== finishes.barrel || vertices[i + 8] !== end || vertices[i + 7] === 1) continue;
      for (let axis = 0; axis < 3; axis++) middle[axis] += vertices[i + axis];
      n++;
    }
    return middle.map(v => v / n);
  });
  const axis = ends[1].map((v, i) => v - ends[0][i]);
  const star = [guideStar[0] - 1672 / 2, guideStar[1] - 941 / 2, -wideFocal];
  const cosine = axis.reduce((sum, v, i) => sum + v * star[i], 0) / Math.hypot(...axis) / Math.hypot(...star);
  const degrees = Math.acos(Math.min(1, cosine)) * 180 / Math.PI;
  assert.ok(degrees < .5, `the barrel points ${degrees.toFixed(2)} degrees past the star`);
});
