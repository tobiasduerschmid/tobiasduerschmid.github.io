const { test } = require('node:test');
const assert = require('node:assert/strict');

const vertexSize = 6;
// The model, one entry for each corner of each solid triangle. The arms of the
// rings are kept apart, because their corners are places on the closed ring.
async function corners() {
  const { buildShip } = await import('../../js/voidbound/wanderer-geometry.mjs');
  const { firstArm, instrumentStep } = await import('../../js/voidbound/wanderer-frame.mjs');
  const { points, opaque } = buildShip();
  const all = Array.from({ length:opaque },(_,i) => {
    const [x,y,z,finish] = points.subarray(i*vertexSize,(i+1)*vertexSize);
    return { x, y, z, part:Math.floor(finish/instrumentStep) };
  });
  const arms = all.filter(p => p.part >= firstArm).map(({ x, y, z, part }) =>
    ({ along:x, angle:y, out:z, ring:Math.floor((part-firstArm)/4), port:(part-firstArm)%4 > 1 }));
  return { all, arms, solid:all.filter(p => p.part < firstArm) };
}
const solidCorners = async () => (await corners()).solid;

test('the ship keeps the size that every camera, light and jet is set up for', async () => {
  const solid = await solidCorners();
  assert.ok(solid.every(p => [p.x,p.y,p.z].every(Number.isFinite)));
  const extent = axis => solid.reduce(([low,high],p) => [Math.min(low,p[axis]),Math.max(high,p[axis])],[Infinity,-Infinity]);
  const [stern,bow] = extent('x'), [top,bottom] = extent('y');
  assert.equal(bow,1286,'the beam that opens the jump starts at her tip');
  assert.ok(stern > 455,'nothing hangs in the exhaust');
  assert.ok(top > 255 && bottom < 478,'the enlarged picture of the ship has room for her');
});

test('the probes at the bow frame the light at the tip and do not cover it', async () => {
  const { skin } = await import('../../js/voidbound/wanderer-mesh.mjs');
  for (const { x, y, z } of await solidCorners()) {
    if (x < 1267) continue;
    const [,axis] = skin(x,Math.PI/2);
    assert.ok(Math.hypot(y-axis,z) < 6,`only the spar itself reaches x = ${x}`);
  }
});

test('the ship stays light enough to draw three times in every picture', async () => {
  assert.ok((await corners()).all.length/3 < 78000);
});

test('her name reads from left to right on both sides', async () => {
  const { lettering } = await import('../../js/voidbound/wanderer-markings.mjs');
  // A one has a flag to the left of its stem. Where is the flag of the first letter?
  const strokes = side => {
    const quads = [];
    const band = side > 0 ? { low:.9, high:1.1 } : { low:-1.1, high:-.9 };
    lettering({ quad:(finish,...corners) => quads.push(corners) },'1',{ from:1000, to:1100, ...band, lift:1 });
    return quads.map(corners => corners.reduce((sum,[x]) => sum+x/4,0));
  };
  const flagSide = xs => Math.sign(xs[0]-xs.at(-1));
  // Seen from starboard the bow is to the right, seen from port it is to the left.
  assert.equal(flagSide(strokes(1)),-1);
  assert.equal(flagSide(strokes(-1)),1);
});

test('the name stands upright on both sides', async () => {
  const { lettering } = await import('../../js/voidbound/wanderer-markings.mjs');
  for (const band of [{ low:.9, high:1.1 },{ low:-1.1, high:-.9 }]) {
    const heights = [];
    // The bar of a T is its first stroke and belongs at the top, where y is small.
    lettering({ quad:(finish,...corners) => heights.push(corners.reduce((sum,[,y]) => sum+y/4,0)) },'T',{ from:1000, to:1100, ...band, lift:1 });
    assert.ok(heights[0] < heights.at(-1));
  }
});

test('the closed rings clear the hull all the way around and meet under the belly', async () => {
  const { archPoint, jumpArches } = await import('../../js/voidbound/jump-arches.mjs');
  const { skin } = await import('../../js/voidbound/wanderer-mesh.mjs');
  const { arms } = await corners();
  jumpArches.forEach((arch,ring) => [false,true].forEach(port => {
    const arm = arms.filter(p => p.ring === ring && p.port === port);
    const reach = arm.reduce((most,p) => Math.max(most,p.angle),0);
    assert.ok(Math.abs(reach-Math.PI) < .03,'both arms end at the lowest place of the ring');
    for (const { along, angle, out } of arm) {
      // Near the foot the arm still stands inside the arch and its mount.
      if (angle < 1.6) continue;
      const [x,y,z] = archPoint(arch,port ? -angle : angle,along,out);
      const [,top] = skin(x,0), [,bottom] = skin(x,Math.PI), width = skin(x,Math.PI/2)[2];
      const away = Math.hypot((y-.5*(top+bottom))/(.5*(bottom-top)),z/width);
      assert.ok(away > 1,`the arm touches the hull at ${angle.toFixed(2)}`);
    }
  }));
});
