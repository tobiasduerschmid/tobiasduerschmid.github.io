const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadHull } = require('./helpers/voidbound-ship');

const vertexSize = 6;
let compact, full;
test.before(async () => {
  compact = await loadHull('compact');
  full = await loadHull('full');
});

// The model, one entry for each corner of each solid triangle. The arms of the
// rings are kept apart, because their corners are places on the closed ring.
async function corners() {
  const { firstArm, instrumentStep } = await import('../../js/voidbound/wanderer-frame.mjs');
  const { points, opaque } = compact;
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
  assert.ok(top > 250 && bottom < 478,'the enlarged picture of the ship has room for her');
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
  assert.ok(compact.opaque/3 < 78000);
});

test('the instruments, jump arms and engine flares remain independently drawable', async () => {
  const { firstArm, instrumentStep } = await import('../../js/voidbound/wanderer-frame.mjs');
  for (const { points, resting, opaque } of [compact,full]) {
    assert.ok(resting>0 && resting<opaque && opaque*vertexSize<points.length);
    const parts = new Set(), flares = new Set();
    for (let i=0; i<points.length/vertexSize; i++) {
      const finish = points[i*vertexSize+3], part = Math.floor(finish/instrumentStep);
      if (i>=opaque) flares.add(Math.floor(finish));
      else {
        if ((i>=resting)!==(part>=firstArm)) assert.fail('moving arm in wrong draw range at '+i);
        parts.add(part);
      }
    }
    // Fixed hull, dish, dome, two stages on both sides of both arches.
    assert.deepEqual(parts,new Set([0,1,2,3,4,5,6,7,8,9,10]));
    assert.deepEqual(flares,new Set([10,11,12,13]),'three nozzles and one docking light');
  }
});

// Intersect the actual triangles on a line from port to starboard.
async function sideDepths({ points, resting },probes) {
  const { keelPoint, drawingPoint } = await import('../../js/voidbound/wanderer-frame.mjs');
  const lo = drawingPoint([500,0,0])[0], hi = drawingPoint([690,0,0])[0];
  const depths = probes.map(() => ({ starboard:-Infinity, port:Infinity }));
  const point = i => keelPoint(points.subarray(i,i+3));
  for (let i=0; i<resting*vertexSize; i+=3*vertexSize) {
    if (Math.max(points[i],points[i+6],points[i+12])<lo || Math.min(points[i],points[i+6],points[i+12])>hi) continue;
    const [x1,y1,z1] = point(i), [x2,y2,z2] = point(i+6), [x3,y3,z3] = point(i+12);
    const area = (y2-y3)*(x1-x3)+(x3-x2)*(y1-y3);
    if (!area) continue;
    for (let j=0; j<probes.length; j++) {
      const [x,up] = probes[j];
      const a = ((y2-y3)*(x-x3)+(x3-x2)*(-up-y3))/area;
      const b = ((y3-y1)*(x-x3)+(x1-x3)*(-up-y3))/area;
      if (a<0 || b<0 || a+b>1) continue;
      const z = a*z1+b*z2+(1-a-b)*z3;
      depths[j].starboard = Math.max(depths[j].starboard,z);
      depths[j].port = Math.min(depths[j].port,z);
    }
  }
  return depths;
}

test('only the boarding view opens the shuttle lane in the starboard plating', async () => {
  const { buildShip } = await import('../../js/voidbound/wanderer-geometry.mjs');
  const { closeDesign } = await import('../../js/voidbound/wanderer-detail.mjs');
  const { shuttleDoor } = await import('../../js/voidbound/wanderer-fit.mjs');
  const lane = [[578,4],[587,-2],[597,11],[605,4],[608,6]];
  const frame = [[529,9],[552,2],[625,25],[674,9],[597,26],[597,-19]];
  for (const [ship,design] of [[compact,undefined],[full,closeDesign]]) {
    const open = buildShip(design,{ openBay:true });
    // Compare the cut with the same bare hull. Blender fits rails over
    // both openings, with extra depth where the pipes cross the probes.
    const closed = await sideDepths(buildShip(design),[...lane,...frame]);
    const installed = await sideDepths(ship,[...lane,...frame]);
    const boarding = await sideDepths(open,[...lane,...frame]);
    for (const [i,{ starboard,port }] of closed.entries()) {
      assert.ok(installed[i].starboard>0 && installed[i].port<0,'closed pressure skin on both sides');
      assert.ok(Math.abs(installed[i].port-port)<.001,'fittings do not alter the port side');
      assert.ok(Math.abs(boarding[i].port-port)<.001,'unchanged port side');
      if (i<lane.length) {
        assert.ok(Math.abs(installed[i].starboard-shuttleDoor.face)<.5,'shut doors at the entrance in flight');
        assert.ok(boarding[i].starboard<0,'clear path to the hangar');
      } else assert.ok(Math.abs(boarding[i].starboard-starboard)<.001,'uncut plating beside hangar');
    }
  }
});

test('both illuminated names sit under the bridge, upright and reading left to right', async () => {
  const { marking } = await import('../../js/voidbound/wanderer-mesh.mjs');
  const { keelPoint } = await import('../../js/voidbound/wanderer-frame.mjs');
  for (const { points, resting } of [compact,full]) {
    const strokes = { port:[], starboard:[] };
    for (let i=0; i<resting*vertexSize; i+=vertexSize) {
      if (points[i+3]<marking+.5 || points[i+3]>=marking+1) continue;
      const [x,down,z] = keelPoint(points.subarray(i,i+3));
      assert.ok(x>890 && x<1110 && -down>55 && -down<80,'lettering below the command deck');
      strokes[z>0 ? 'starboard' : 'port'].push({ x, down, u:points[i+4], v:points[i+5] });
    }
    for (const [side,letters] of Object.entries(strokes)) {
      const left = letters.filter(p => p.u<.03), right = letters.filter(p => p.u>.97);
      const top = letters.filter(p => p.v<.04), bottom = letters.filter(p => p.v>.96);
      assert.ok(left.length && right.length && top.length && bottom.length,'complete name on '+side);
      // Seen from starboard the bow is to the right, from port to the left.
      const across = p => side==='starboard' ? p.x : -p.x;
      assert.ok(Math.max(...left.map(across))<Math.min(...right.map(across)),side+' text direction');
      assert.ok(Math.max(...top.map(p => p.down))<Math.min(...bottom.map(p => p.down)),side+' upright');
    }
  }
});

// The mesh uses one pair of material coordinates per corner. A camera
// cannot look through a pane whose whole image lies on a single line.
function mappedArea(points, i) {
  const u = i+4, v = i+5;
  const x = vertexSize, y = 2*vertexSize;
  return Math.abs((points[u+x]-points[u])*(points[v+y]-points[v])
    -(points[u+y]-points[u])*(points[v+x]-points[v]))/2;
}

test('a cabin has both width and height behind every pane of the flight hull', async () => {
  const { windows } = await import('../../js/voidbound/wanderer-mesh.mjs');
  const { points, resting } = compact;
  let count = 0;
  for (let i = 0; i < resting*vertexSize; i += 3*vertexSize) {
    if (Math.floor(points[i+3])!==windows) continue;
    count++;
    assert.ok(mappedArea(points,i) > 0,'collapsed pane at '+points.slice(i,i+3));
  }
  assert.ok(count > 0,'missing glass');
});

test('one nameplate receives one continuous field of light across all the bends of the hull', async () => {
  const { geometry } = await import('../../js/voidbound/wanderer-mesh.mjs');
  const { paintedField } = await import('../../js/voidbound/wanderer-markings.mjs');
  for (const [low,high] of [[.815,1.165],[-1.165,-.815]]) {
    const plate = geometry();
    paintedField(plate,{ from:1021, to:1111, low, high, lift:5.4 });
    const { points, opaque } = plate.finish();
    let area = 0;
    for (let i = 0; i < opaque*vertexSize; i += 3*vertexSize) area += mappedArea(points,i);
    assert.ok(Math.abs(area-1) < 1e-5,'expected one field at angle '+low+', saw '+area);
  }
});

test('the reflected light follows the curved surface after the perspective drawing is straightened', async () => {
  const { deckNormal, keelPoint } = await import('../../js/voidbound/wanderer-frame.mjs');
  const deck = p => {
    const [ahead,down,starboard] = keelPoint(p);
    return [starboard,-down,ahead];
  };
  for (const p of [[1076,330,32.4],[1100,392,-42]]) {
    const n = deckNormal(p,[1,2,-1]);
    assert.ok(Math.abs(Math.hypot(...n)-1) < 1e-6,'normal has unit length at '+p);
    for (const tangent of [[1,0,1],[2,-1,0]]) {
      const a = deck(p), b = deck(p.map((v,i) => v+tangent[i]));
      const towards = n.reduce((sum,v,i) => sum+v*(b[i]-a[i]),0);
      assert.ok(Math.abs(towards) < 1e-6,'normal is perpendicular to the surface at '+p);
    }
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
