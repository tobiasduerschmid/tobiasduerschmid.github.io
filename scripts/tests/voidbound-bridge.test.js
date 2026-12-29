const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadHull } = require('./helpers/voidbound-ship');

// Landmarks on Clip 4's ship in metres from the stern. These are common
// to both cuts regardless of how finely a circle is divided.
const galleries = [[33,116,118.6],[38.5,120.2,123],[45,124.6,127.5]];
const spires = [[1020,181.7,-4],[1033,197.7,0],[1047,175.7,5.5]];

async function bridge(kind) {
  const { keelPoint } = await import('../../js/voidbound/other-astronomers/flight/wanderer-frame.mjs');
  const { points, resting } = await loadHull(kind);
  const upperDeck = [];
  for (let i=0; i<resting*6; i+=6) {
    if (points[i+1]>340) continue;
    const [x,down,z] = keelPoint(points.subarray(i,i+3));
    // The twin antenna housings on the hull at x=958 remain aft of the tower.
    if (x < 975 || x > 1095 || -down < 114) continue;
    upperDeck.push({ x, y:-down, z, material:Math.floor(points[i+3]) });
  }
  return upperDeck;
}

for (const kind of ['compact','full']) {
  test(`the ${kind} bridge keeps the galleries, spires and navigation lights of the full ship`, async () => {
    const { windows, portLight, starboardLight, strobe } = await import('../../js/voidbound/other-astronomers/flight/wanderer-mesh.mjs');
    const { finishes } = await import('../../js/voidbound/wanderer-fit.mjs');
    const deck = await bridge(kind);
    assert.ok(deck.every(p => Math.hypot(p.x-1035,p.z) < 55), 'nothing sticks out beyond the rim and its lights');
    const panes = deck.filter(p => p.material === (kind==='compact' ? windows : finishes.glass));
    for (const [radius,base,top] of galleries) {
      const row = panes.filter(p => Math.abs(Math.hypot(p.x-1035,p.z)-radius) < .2);
      for (const y of [base,top]) {
        const edge = row.filter(p => Math.abs(p.y-y) < .1);
        for (let i=0; i<12; i++) {
          const a = i*Math.PI/6;
          assert.ok(edge.some(p => Math.cos(a)*(p.x-1035)+Math.sin(a)*p.z > radius-.5),
            `missing curved glass at height ${y}, bearing ${i*30}°`);
        }
      }
    }
    for (const [x,top,z] of spires) {
      const tips = deck.filter(p => Math.hypot(p.x-x,p.z-z) < .8);
      assert.ok(Math.abs(Math.max(...tips.map(p => p.y))-top) < .2, `spire at station ${x}`);
    }
    for (const [material,x,y,z] of [[portLight,1035,128.3,-52.9],[starboardLight,1035,128.3,52.9],[strobe,1033,197.4,0]]) {
      const light = deck.filter(p => p.material === material);
      assert.ok(light.length && light.every(p => Math.hypot(p.x-x,p.y-y,p.z-z) < 1.6),
        `navigation light attached at ${[x,y,z]}`);
    }
  });
}
