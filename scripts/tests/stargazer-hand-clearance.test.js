'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const folder = join(__dirname, '../../assets/voidbound/other-astronomers/models');
const { meshes, bones } = JSON.parse(readFileSync(join(folder, 'builder.json')));
const model = readFileSync(join(folder, 'builder.bin'));

function builderMesh() {
  const body = meshes.find(part => part.name === 'near2');
  function attribute(name, ArrayType) {
    const { offset, count, size } = body.attributes[name];
    return new ArrayType(model.buffer, model.byteOffset + offset, count * size);
  }
  const points = attribute('position', Float32Array);
  const joints = attribute('bones', Uint8Array);
  const weights = attribute('held', Uint8Array);
  return { body,points,joints,weights };
}

const {body,points,joints,weights} = builderMesh();
// Keep the palm, knuckles and pads, including vertices shared with the wrist.
// A bone centre alone can miss a finger grazing the side of the snout.
function handVertices() {
  const hands = [];
  for (let i = 0; i < body.vertices; ++i) {
    const influences = [];
    for (let slot = 4*i; slot < 4*i+4; ++slot) {
      if (weights[slot]) influences.push({ bone:joints[slot], weight:weights[slot]/255 });
    }
    if (influences.some(({ bone }) => bone%25 >= 5)) {
      const [x,y,z] = points.subarray(3*i, 3*i+3);
      hands.push({ index:i, x,y,z,influences });
    }
  }
  for (const first of [0,25]) {
    const present = new Set(hands.flatMap(p => p.influences.map(j => j.bone)));
    for (let i = 6; i < 25; i++) assert.ok(present.has(first+i), `No vertices for joint ${first+i}`);
  }
  return hands;
}

const skin = handVertices();

// Sweep against the head in the rig's local frame, before the swimming stroke.
// Each cross section is a disc around the spine. Extend the envelope from
// the smallest adult to the longest juvenile nose, plus clearance for skin
// flexion. The scene test also checks the stroke and special hand constraints.
function crown() {
  const { vertices } = body;
  const rings = new Float32Array(160);
  for (let i = 0; i < vertices; i++) {
    const x = points[i*3], y = points[i*3+1], z = points[i*3+2];
    if (z > -.62 || Math.abs(x) > .2 || Math.abs(y) > .15) continue;
    const radius = 1.26*Math.hypot(x,y) + .02;
    const back = Math.floor(100*(-z-.5)*.94+48);
    const front = Math.ceil(100*(-z-.5)*1.26+52);
    for (let j = back; j <= front; j++) rings[j] = Math.max(rings[j],radius);
  }
  assert.ok(rings[80] > 0 && rings[110] > 0, 'Adult and child snouts must be represented');
  return rings;
}

const head = crown();
function deform(p,matrices) {
  let x = 0, y = 0, z = 0;
  for (const { bone, weight } of p.influences) {
    const m = matrices[bone].elements;
    x += weight*(m[0]*p.x + m[4]*p.y + m[8]*p.z + m[12]);
    y += weight*(m[1]*p.x + m[5]*p.y + m[9]*p.z + m[13]);
    z += weight*(m[2]*p.x + m[6]*p.y + m[10]*p.z + m[14]);
  }
  return {x,y,z};
}

test('Holding the girder keeps the loaded palm and all six fingers still while the free hand moves', async () => {
  const { arms } = await import('../../js/voidbound/other-astronomers/builder-arms.mjs');
  for (const side of ['right','left']) {
    const actor = arms(bones, { side, roll:.357 });
    function positions(time,look) {
      const hold = { reach:.93, spread:.70, palm:0, point:0, look };
      const free = { ...hold, reach:.036 };
      if (side === 'right') actor.pose(time,hold,free);
      else actor.pose(time,free,hold);
      return skin.map(p => deform(p,actor.matrices));
    }
    const start = positions(0,0);
    let drift = 0, motion = 0;
    for (const [time,look] of [[1.75,0],[5.55,.07],[9.50,.13],[4,0]]) {
      positions(time,look).forEach(({x,y,z},i) => {
        const p = start[i], distance = Math.hypot(x-p.x,y-p.y,z-p.z);
        if ((skin[i].x > 0) === (side === 'right')) drift = Math.max(drift,distance);
        else motion = Math.max(motion,distance);
      });
    }
    assert.ok(drift < .0001, `${side} grip shifted by ${drift} m`);
    assert.ok(motion > .001, 'The opposite hand must remain free to drift');
  }
});

function checkPose(matrices, time, reach) {
  for (const p of skin) {
    const { x,y,z } = deform(p,matrices);
    const r = head[Math.round(-100*z)] ?? 0;
    if (x*x+y*y < r*r || !Number.isFinite(x+y+z)) {
      const side = p.x < 0 ? 'left' : 'right';
      assert.fail(`${side} hand enters head at reach ${reach}, stroke time ${time.toFixed(3)} s`);
    }
  }
}

test('The asking hand clears the head, slows into contact and stays planted through the reply', async () => {
  const { arms } = await import('../../js/voidbound/other-astronomers/builder-arms.mjs');
  const { stoneGesture, touched } = await import('../../js/voidbound/other-astronomers/reef-reach.mjs');
  const actor = arms(bones, { side:'right' });
  const hand = skin.filter(p => p.x > 0);
  function pose(time) {
    const { hand:at, right, spread } = stoneGesture(time, 0);
    const free = { reach:.05, spread, point:0, palm:0, look:.08 };
    actor.pose(time, { ...free, reach:right, at }, free);
    checkPose(actor.matrices, time, right);
    return hand.map(p => deform(p,actor.matrices));
  }
  function travel(a,b) {
    return a.reduce((max,p,i) => Math.max(max, Math.hypot(p.x-b[i].x,p.y-b[i].y,p.z-b[i].z)),0);
  }
  const start = pose(-1);
  let previous = start;
  for (let frame = -59; frame <= touched*60; ++frame) {
    const current = pose(frame/60);
    const step = travel(previous,current);
    assert.ok(step < .05, `Hand jumped ${step} m on frame ${frame}`);
    if (frame === touched*60) assert.ok(step < .001, 'Fingers ease to a stop');
    previous = current;
  }
  assert.ok(travel(start,previous) > 1, 'The hand must extend from its trailing position');
  for (const seconds of [1, 5, .25]) assert.ok(travel(previous,pose(touched+seconds)) < .0001);
});

for (const [action,spread,palm,point] of [
  ['extending a relaxed arm', .8, 0, 0], ['asking a question', .72, .15, 0],
  ['opening the palm', .57, .6, 0], ['touching a pane', .75, 1, 0],
  ['pointing', 1, 0, 1], ['folding the fingers', 0, 0, 0],
]) {
  test(`Both hands clear adult and juvenile heads throughout ${action}`, async () => {
    const { arms } = await import('../../js/voidbound/other-astronomers/builder-arms.mjs');
    const actor = arms(bones);
    // A complete stroke cycle. Offset the return so the same joint angles
    // are exercised with different wrist, shoulder and fingertip motion.
    for (let frame = 0; frame <= 480; ++frame) {
      const reach = 1 - Math.abs(240-frame)/240;
      const pose = { reach, spread, palm, point };
      const time = frame*27/480;
      actor.pose(time, pose, pose);
      checkPose(actor.matrices, time, reach);
    }
  });
}

// The tail root is narrow and buried behind the palms in a side view.
// Bound the inside of the actual trunk by pairs of dorsal and ventral
// vertices in small columns, omitting the arms themselves.
function trunk() {
  const columns = new Map();
  const cell = (x,z) => Math.round(x*40)+128*Math.round(z*40);
  for (let i=0; i<body.vertices; ++i) {
    const x=points[3*i], y=points[3*i+1], z=points[3*i+2];
    if (Math.abs(x)>.25 || z<-.5 || z>1) continue;
    let arm = false;
    for (let j=4*i; j<4*i+4; ++j) if (joints[j] && weights[j]) arm = true;
    if (arm) continue;
    const key = cell(x,z);
    const column = columns.get(key) ?? { low:Infinity,high:-Infinity };
    column.low = Math.min(column.low,y);
    column.high = Math.max(column.high,y);
    columns.set(key,column);
  }
  return ({x,y,z}) => {
    const column = columns.get(cell(x,z));
    return column && y>column.low && y<column.high;
  };
}

test('Both hands emerge from the glide without crossing the belly or the tail root', async () => {
  const { arms } = await import('../../js/voidbound/other-astronomers/builder-arms.mjs');
  const actor = arms(bones), inside = trunk();
  assert.ok(inside({x:0,y:0,z:.5}), 'Tail root must be represented');
  for (const look of [0,.5,1]) {
    for (let i=0; i<=240; ++i) {
      const reach = .35*(1-Math.cos(Math.PI*i/120))/2;
      const pose = { reach,look,spread:1,palm:0,point:0 };
      actor.pose(i/10,pose,pose);
      for (const vertex of skin) {
        if (inside(deform(vertex,actor.matrices))) {
          assert.fail(`${vertex.x < 0 ? 'left' : 'right'} hand entered torso at reach ${reach}, look ${look}`);
        }
      }
    }
  }
});

// Sweep in and back in one second each at the delivery rate. Turning the
// palm towards a pane too early can make a half-turn abruptly change sign.
// Inspect the visible hand in world space, independent of quaternion sign.
test('Neither palm flips as an arm turns to face the glass', async () => {
  const { arms } = await import('../../js/voidbound/other-astronomers/builder-arms.mjs');
  const { Quaternion } = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const actor = arms(bones);
  for (const palm of [.15, .6, 1]) {
    const previous = new Map();
    for (let frame = 0; frame <= 120; frame++) {
      const pose = { reach:1-Math.abs(60-frame)/60, spread:.75, palm, point:0 };
      actor.pose(frame/60, pose, pose);
      for (const [side,slot] of [['right',6], ['left',31]]) {
        const current = new Quaternion().setFromRotationMatrix(actor.matrices[slot]).normalize();
        const last = previous.get(side);
        if (last) {
          const jump = last.angleTo(current);
          assert.ok(jump < Math.PI/4,
            `${side} palm turned ${Math.round(jump*180/Math.PI)} degrees in frame ${frame} at palm ${palm}`);
        }
        previous.set(side, current);
      }
    }
  }
});

function handTriangles() {
  const {index} = meshes.find(part => part.name === 'near2');
  const Type = index.type === 'uint16' ? Uint16Array : Uint32Array;
  return new Type(model.buffer, model.byteOffset+index.offset, index.count);
}

// A round hand can have every joint in the right place yet pinch or tear
// under the thumb. Compare adjacent triangles on the animated web itself.
function thumbWebs(T) {
  const palm = bones.find(bone => bone.name === 'hand');
  const base = new T.Vector3(...palm.at);
  const [across,,forward] = palm.axes.map(axis => new T.Vector3(...axis));
  const byIndex = new Map(), welded = new Map();
  for (const p of skin) {
    if (p.x >= 0) continue; // Both touch gestures use the left hand.
    const local = new T.Vector3(-p.x,p.y,p.z).sub(base);
    const x = local.dot(across), z = local.dot(forward) - palm.long;
    if (Math.abs(x)<.037 || Math.abs(x)>.113 || z<-.037 || z>.066) continue;
    // A UV seam can have multiple copies of the same point.
    const key = [p.x,p.y,p.z].join(',');
    if (!welded.has(key)) welded.set(key,{ id:p.index, x, copies:[], at:new T.Vector3() });
    byIndex.set(p.index,welded.get(key));
    welded.get(key).copies.push(p);
  }
  const ids = handTriangles();
  const faces = [], edges = new Map(), pairs = [];
  for (let i=0; i<ids.length; i+=3) {
    const a = byIndex.get(ids[i]), b = byIndex.get(ids[i+1]), c = byIndex.get(ids[i+2]);
    if (!a || !b || !c) continue;
    const normal = new T.Vector3();
    faces.push({a:a.at,b:b.at,c:c.at,normal});
    for (const [u,v] of [[a,b],[b,c],[c,a]]) {
      const key = u.id<v.id ? [u.id,v.id].join() : [v.id,u.id].join();
      if (edges.has(key)) pairs.push({normal,other:edges.get(key),side:Math.sign(u.x)});
      edges.set(key,normal);
    }
  }
  for (const side of [-1,1]) assert.ok(pairs.some(p=>p.side===side),'both webs are present');
  const edge = new T.Vector3();
  return (matrices, time) => {
    for (const {copies,at} of welded.values()) {
      at.copy(deform(copies[0],matrices));
      for (let j=1; j<copies.length; ++j) {
        if (at.distanceTo(deform(copies[j],matrices))>1e-6) assert.fail('Open thumb seam at '+time);
      }
    }
    for (const {a,b,c,normal} of faces) normal.subVectors(b,a).cross(edge.subVectors(c,a));
    // A right angle or a reversal on adjoining facets cuts a notch into the skin.
    for (const {normal,other,side} of pairs) {
      if (!(normal.dot(other)>0)) assert.fail(`Thumb ${side} folds back at ${time} s`);
    }
  };
}

// Reject a crossing anywhere along the finger, even when the two tips
// are clear. Each leaf holds a few triangles from one digit. Group them
// once in the rest pose and update only their bounds as the hand moves.
function fingerSurfaces(T) {
  const points = new Map();
  for (const p of skin) {
    if (p.x >= 0) continue;
    // Each hand has seven arm and palm matrices followed by three per digit.
    const digits = new Set(p.influences.map(j => Math.floor((j.bone%25-7)/3)));
    // Shared skin belongs to the web. It is checked for folds separately.
    const [digit] = digits;
    if (digits.size === 1 && digit >= 0) {
      points.set(p.index,{digit,p,at:new T.Vector3(p.x,p.y,p.z)});
    }
  }

  const faces = Array.from({length:6},()=>[]);
  const ids = handTriangles();
  for (let i=0; i<ids.length; i+=3) {
    const a = points.get(ids[i]), b = points.get(ids[i+1]), c = points.get(ids[i+2]);
    if (a && b && c && a.digit === b.digit && b.digit === c.digit) {
      faces[a.digit].push(new T.Triangle(a.at,b.at,c.at));
    }
  }

  function group(triangles) {
    const box = new T.Box3(), size = triangles.length;
    const corners = triangles.flatMap(t => [t.a,t.b,t.c]);
    box.setFromPoints(corners);
    if (size <= 8) return {box,size,triangles,update:()=>box.setFromPoints(corners)};
    const range = box.getSize(new T.Vector3());
    const axis = ['x','y','z'].reduce((a,b)=>range[a] > range[b] ? a : b);
    const centre = t => t.a[axis]+t.b[axis]+t.c[axis];
    triangles.sort((a,b)=>centre(a)-centre(b));
    const middle = Math.floor(size/2);
    const first = group(triangles.slice(0,middle)), second = group(triangles.slice(middle));
    return {box,size,first,second,update:()=>box.copy(first.update()).union(second.update())};
  }

  const ray = new T.Ray(), hit = new T.Vector3();
  function crosses(p,q,triangle) {
    ray.origin.copy(p);
    ray.direction.subVectors(q,p).normalize();
    if (!ray.intersectTriangle(triangle.a,triangle.b,triangle.c,false,hit)) return false;
    return p.distanceToSquared(hit) < p.distanceToSquared(q) && p.distanceToSquared(hit) > 0;
  }
  function cuts(t,u) {
    return crosses(t.a,t.b,u) || crosses(t.b,t.c,u) || crosses(t.c,t.a,u);
  }
  function overlap(a,b) {
    if (!a.box.intersectsBox(b.box)) return false;
    if (b.size > a.size) return overlap(b,a);
    if (a.first) return overlap(a.first,b) || overlap(a.second,b);
    for (const t of a.triangles) {
      for (const u of b.triangles) if (cuts(t,u) || cuts(u,t)) return true;
    }
    return false;
  }

  const fingers = faces.map((set,i)=>{
    assert.ok(set.length, 'Visible surface for digit '+i);
    return group(set);
  });
  return (matrices,time)=>{
    for (const {p,at} of points.values()) at.copy(deform(p,matrices));
    for (const finger of fingers) finger.update();
    for (let i=0;i<fingers.length;i++) {
      for (let j=0;j<i;j++) {
        if (overlap(fingers[i],fingers[j])) {
          assert.fail(`Digits ${j} and ${i} pass through one another at ${time.toFixed(4)} s`);
        }
      }
    }
  };
}

async function checkGlassGestures(surface) {
  const T = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { arms } = await import('../../js/voidbound/other-astronomers/builder-arms.mjs');
  const { timeline } = await import('../../js/voidbound/other-astronomers/times.mjs');
  const { plan } = await import('../../js/voidbound/other-astronomers/edit.mjs');
  const { workingHand } = await import('../../js/voidbound/other-astronomers/glass-hand.mjs');
  const { archiveGesture } = await import('../../js/voidbound/other-astronomers/glass-record.mjs');
  const { instrumentGesture } = await import('../../js/voidbound/other-astronomers/glass-machine.mjs');
  const rig = arms(bones), check = surface(T), other = {reach:0,palm:0,spread:1,point:0};
  const place = workingHand({
    root:new T.Group(), swim(t,{touch}) { rig.pose(t,other,{touch}); }
  },new T.Matrix4());
  const shots = plan(timeline);
  for (const [key,gesture] of [['check',instrumentGesture],['record',archiveGesture]]) {
    const {from,duration} = shots.find(shot=>shot.name===key);
    for (let i=Math.ceil(from*60); i<(from+duration)*60; ++i) {
      const {wrist,tips} = gesture(i/60-from);
      place(i/60,wrist,tips);
      check(rig.matrices,i/60);
    }
  }
}

test('Neither thumb buckles or splits where it joins the palm during either glass shot', () => checkGlassGestures(thumbWebs));

test('The six digits stay clear of each other through the pinches, exchanges and releases', () => checkGlassGestures(fingerSurfaces));

test('Both hands wrap the ascent rail and clear it before the swimmer crosses into the next bay', async () => {
  const T = await import('../../js/vendor/three/0.185.1/three.module.min.js');
  const { arms } = await import('../../js/voidbound/other-astronomers/builder-arms.mjs');
  const { station, swimFree } = await import('../../js/voidbound/other-astronomers/vessel-swim.mjs');
  const { moments } = await import('../../js/voidbound/other-astronomers/launch-path.mjs');
  const { crew } = JSON.parse(readFileSync(join(folder,'vessel.json')));
  const seat = station(crew,-Math.PI/4), swimmer = seat.base.clone(), rig = arms(bones);
  const point = new T.Vector3(), fingers = fingerSurfaces(T), web = thumbWebs(T);
  function at(time) {
    const { grip } = swimFree(seat,swimmer,time);
    rig.pose(time,{}, {},grip);
    swimmer.updateMatrix();
    fingers(rig.matrices,time);
    web(rig.matrices,time);
    checkPose(rig.matrices,time,'rail');
    // Measure the deforming skin against the 104 mm tube in the hull's
    // frame. Each hand should touch both the inner and outer half.
    const closest = [Infinity,Infinity,Infinity,Infinity];
    for (const vertex of skin) {
      point.copy(deform(vertex,rig.matrices)).applyMatrix4(swimmer.matrix);
      const across = Math.hypot(point.x,point.z)-crew.radius;
      const gap = Math.hypot(across,point.y-crew.height)-.052;
      const face = (vertex.x<0 ? 2 : 0) + (across<0 ? 1 : 0);
      closest[face] = Math.min(closest[face],gap);
    }
    assert.ok(closest.every(gap => gap >= 0), 'Hand crossed the rail at '+time);
    return closest;
  }
  const held = at(moments.out);
  assert.ok(held.every(gap => gap < .005), 'Both hands must curl around the tube');
  for (let frame=1; frame<=138; ++frame) at(moments.out+frame/60);
  const bearing = Math.atan2(swimmer.position.x,swimmer.position.z);
  assert.ok(Math.abs(bearing-seat.bearing) > Math.PI/12, 'Swim past the dividing rib');
  assert.ok(swimmer.position.y > crew.height, 'Glide above the rail');
  assert.deepEqual(at(moments.out-1),held,'Seeking back to ascent must restore the same grip');
});
