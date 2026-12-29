'use strict';

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');

// Use the shipped meshes, in metres and with the same transforms as the
// return shot. Only the transport changes, from an HTTP server to disk.
let T, mouth, shuttleDoor, hallInset;
const levels = { compact:0, fine:2 };
const ships = {};
before(async t => {
  T = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  ({ mouth, shuttleDoor, hallInset } = await import('../../js/voidbound/wanderer-fit.mjs'));
  const { fittedShip } = await import('../../js/voidbound/other-astronomers/ship-fittings.mjs');
  t.mock.method(globalThis,'fetch',async url => new Response(await readFile(new URL(url))));
  globalThis.window = {}; // no worker on this player
  t.after(() => { delete globalThis.window; });
  const finish = new T.MeshBasicMaterial({ side:T.DoubleSide });
  for (const [edition,level] of Object.entries(levels)) {
    const { about, sections, skin } = await fittedShip(level);
    const hull = [new T.Mesh(skin,finish)];
    for (const { part, geometry } of sections) {
      const mesh = new T.Mesh(geometry,finish);
      mesh.name = part.surface;
      mesh.position.set(...part.middle);
      mesh.scale.setScalar(part.half);
      mesh.updateMatrixWorld();
      hull.push(mesh);
    }
    ships[edition] = { hull, anchor:about.mouth, triangles:(skin.index ?? skin.attributes.position).count/3 };
  }
});

function throughSide(hull,x,y,z = shuttleDoor.face+25) {
  // The recessed chamber now extends past the ship's centre line.
  const ray = new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(0,0,-1));
  return ray.intersectObjects(hull,false);
}

test('the high detail exterior adds geometry without moving the shuttle flight anchor', () => {
  // A missing or unreadable fine model falls back to compact during playback.
  // Catch that here so the clearance checks cover both real editions.
  assert.ok(ships.fine.triangles > ships.compact.triangles,'missing high detail exterior');
  for (const { anchor } of Object.values(ships)) assert.deepEqual(anchor,mouth);
});

test('the close flight camera and the boarding cameras keep the same rollers and side rails', async () => {
  const { loadHull } = require('./helpers/voidbound-ship');
  const { keelPoint } = await import('../../js/voidbound/other-astronomers/flight/wanderer-frame.mjs');
  const { points, resting } = await loadHull('full');
  const metres = new Float32Array(resting*3);
  for (let i=0; i<resting; i++) {
    const [x,down,z] = keelPoint(points.subarray(6*i,6*i+3));
    metres.set([x,-down,z],i*3);
  }
  const skin = new T.BufferGeometry();
  skin.setAttribute('position',new T.BufferAttribute(metres,3));
  const sealed = [new T.Mesh(skin,ships.compact.hull[0].material)];
  const { along:[aft,fore], high:[floor,roof], face } = shuttleDoor;
  const mid = (aft+fore)/2, level = (floor+roof)/2;
  for (const [x,y] of [[mid,roof+1],[mid,floor-1],[aft-1.1,level],[fore+1.1,level]]) {
    const [track] = throughSide(sealed,x,y);
    assert.ok(Math.abs(track.point.z-face)<1,'guide at the closed door');
    for (const { hull } of Object.values(ships)) {
      const [open] = throughSide(hull,x,y);
      assert.ok(Math.abs(open.point.z-track.point.z)<.02,`trim moved at ${x},${y}`);
    }
  }
});

for (const edition of Object.keys(levels)) {
  test(`${edition} ship lets the shuttle approach at its actual oblique angle and continue into the hall`, () => {
    // The last leg still aims at the original flight mark inside the trim.
    // Check a corridor wider and taller than the 7 m pod until its turn
    // into the parking lane 38 m beyond that mark.
    const { hull, anchor:{ along:[aft,fore], face } } = ships[edition];
    const outside = 72, inside = 38;
    const mid = (aft+fore)/2, bearing = 142*Math.PI/180, elevation = 5*Math.PI/180;
    const approach = new T.Vector3(Math.cos(bearing),Math.tan(elevation),Math.sin(bearing)).normalize();
    for (const x of [mid-9,mid,mid+9]) for (const y of [-2,4,10]) {
      const from = new T.Vector3(x,y,face).addScaledVector(approach,outside);
      const swept = new T.Raycaster(from,approach.clone().negate(),0,outside+inside);
      const [hit] = swept.intersectObjects(hull,false);
      if (hit) assert.fail(`obstructed lane through ${x},${y} at ${hit.point.toArray().join(',')}`);
    }
  });

  test(`${edition} ship has plating immediately outside all four shuttle door edges`, () => {
    const { along:[aft,fore], high:[floor,roof], face } = shuttleDoor;
    const x = (aft+fore)/2, y = (floor+roof)/2;
    for (const [u,v] of [[aft-2.5,y],[fore+2.5,y],[x,roof+2.5],[x,floor-2.5]]) {
      const [rim] = throughSide(ships[edition].hull,u,v);
      assert.ok(Math.abs(rim?.point.z-face)<3,`missing rim at ${u},${v}`);
    }
  });

  test(`${edition} ship has a full-depth hangar and a glazed gallery facing the landing lane`, () => {
    const { hull, anchor:{ along:[aft,fore], face, deep } } = ships[edition];
    // Look in from just beyond the angled entrance. The outer frame can
    // legitimately hide the control room when viewed from space.
    const mid = (aft+fore)/2;
    const [wall] = throughSide(hull,mid,4,50);
    assert.ok(Math.abs(wall?.point.z-(face-hallInset-deep))<.5,'solid rear wall');
    const [gallery] = throughSide(hull,mid,12.7,50);
    assert.equal(gallery?.object.name,'glass','control room faces the landing lane');
    assert.ok(gallery.point.z>wall.point.z && gallery.point.z<wall.point.z+10);
  });

  test(`${edition} ship has bridge glazing on both sides of the central support`, () => {
    for (const x of [1009,1062]) {
      const [glazing] = throughSide(ships[edition].hull,x,122);
      assert.equal(glazing?.object.name,'glass',`missing or covered bridge window at station ${x}`);
      assert.ok(glazing.point.z > 20,`bridge glass recessed into support at station ${x}`);
    }
  });
}
