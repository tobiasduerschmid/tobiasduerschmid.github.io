// Check the fit itself, including slopes and gaps absent on the hero mesh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T } from './builders-on-paper.mjs';

const { room } = await import('/js/pair-lamps.mjs');
const up = new T.Vector3(0, 1, 0);

function back(strips, slope = 0) {
  const positions = [], index = [];
  for (const [left, right] of strips) {
    const i = positions.length/3;
    for (const x of [left, right]) for (const z of [-.12, .12]) positions.push(x, slope*x, z);
    index.push(i, i+1, i+2, i+2, i+1, i+3);
  }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  mesh.setIndex(index);
  mesh.computeVertexNormals();
  return mesh;
}

test('A broad patch holds a full lamp even on its internal diagonal', () => {
  const patch = back([[-.16, .16]]);
  assert.equal(room({ x:0, z:0, out:up }, [patch]), .064);
  assert.equal(room({ x:0, z:0 }, [patch]), .064);
});

test('The narrowest version of the wing limits a lamp through changes of detail', () => {
  const wide = back([[-.2, .2]]), narrow = back([[-.2, .086]]);
  const point = { x:.071, z:.025, out:up };
  const fit = room(point, [wide, narrow]);
  assert.ok(fit > .012 && fit <= .015, `radius ${fit} should just clear the wing tip`);
  assert.equal(fit, room(point, [narrow, wide]));
  assert.equal(room({ ...point, x:.09 }, [narrow, wide]), 0);
});

test('A gap narrower than a lamp stays open, including the underside of a fold', () => {
  const split = back([[-.2, -.002], [.004, .2]]);
  const underside = back([[-.2, .2]]);
  for (const y of [0, 1, 2, 3]) underside.attributes.normal.setY(y, -1);
  assert.equal(room({ x:0, z:0 }, [split]), 0);
  assert.equal(room({ x:0, z:0 }, [underside]), 0);
  const fit = room({ x:-.015, z:.023 }, [split]);
  assert.ok(fit > .010 && fit <= .013, `the glow crossed the slit at radius ${fit}`);
});

test('A raised lens follows the local slope at a rolled edge', () => {
  const wing = back([[-.2, .08]], .8);
  const point = { x:.061, z:0 };
  const flat = room(point, [wing]);
  const tilted = room({ ...point, out:new T.Vector3(-.8, 1, 0).normalize() }, [wing]);
  const lifted = room({ ...point, out:up }, [wing]);
  assert.ok(tilted >= flat && tilted <= .019 * Math.hypot(1, .8));
  assert.ok(lifted > 0 && lifted < .004, `the downhill edge hangs in the air at ${lifted}`);
});
