const { test } = require('node:test');
const assert = require('node:assert/strict');
const engine = import('../../js/face-engine/index.mjs');
const models = import('../../js/voidbound/head-model.mjs');

test('each viewpoint retains its actor’s 3D skull, including on the compact path', async () => {
  const { headModel } = await models;
  const cast = ['captain','engineer','hana','pilot'].map(name => headModel(name));
  for (const [i,head] of cast.entries()) {
    for (const surface of [head,head.hair,head.roots]) {
      assert.ok(surface.positions.every(Number.isFinite));
      assert.ok(surface.camera.every(Number.isFinite));
      assert.equal(surface.camera.length, surface.positions.length);
      assert.ok(surface.indices.every(index => index < surface.positions.length/3));
      assert.equal(surface.indices.length % 3, 0);
    }
    const compact = headModel(head.person,true);
    assert.deepEqual(compact.positions,head.positions);
    assert.ok(compact.hair.positions.length < head.hair.positions.length);
    for (const other of cast.slice(0,i)) assert.notDeepEqual(other.positions,head.positions);
  }
  for (const [i,scene] of ['signal','blackout'].entries()) {
    const shot = headModel(scene);
    assert.deepEqual(shot.positions,cast[i].positions);
    assert.notDeepEqual(shot.camera,cast[i].camera);
  }
});

test('a new character can reuse the renderer without registering a cast member', async () => {
  const { defineFace, bindHead } = await engine;
  const { faces } = await import('../../js/voidbound/crew-geometry.mjs');
  const { default:data } = await import('../../js/voidbound/head-data.mjs');
  const { margins } = await import('../../js/voidbound/head-loops.mjs');
  const lens = { ...data.cameras.pilot, person:'visitor' };
  const model = bindHead({ models:{visitor:data.models.pilot}, triangles:data.triangles,
    cameras:{reverse:lens} },'reverse',undefined,margins);
  const person = defineFace({ ...faces.pilot, column:0, model });
  assert.equal(person.model.person,'visitor');
  const { camera,positions } = person.model.geometry();
  assert.deepEqual(positions,faces.pilot.model.geometry().positions);
  assert.ok(camera.some((v,i)=>i%3===2 && v>110 && Math.abs(camera[i-2]-469)<12 &&
    Math.abs(camera[i-1]-321)<12),'missing projected nose');
  assert.throws(() => defineFace({ ...person, irises:[] }), /eyes/);
  assert.throws(() => defineFace({ ...person, lips:[5,30,2,31] }), /lips/);
});

test('speech, lip seals and brows remain independent between native keys', async () => {
  const { solvedPose, expressivePose } = await engine;
  const key = v => Array(12).fill(v);
  const track = { duration:11/30, fps:30, channels:{
    jawOpen:key(.55), mouthClose:key(1), mouthUpperLipRaise:key(.28),
    browRaiseInL:key(.1), browRaiseInR:key(.1), browRaiseOuterL:key(.7), browRaiseOuterR:key(.3),
  }};
  for (let i=0; i<=44; i++) {
    const pose = solvedPose(track,i/120);
    assert.equal(pose.jaw,0);
    assert.ok(Math.abs(pose.mandible-.55)<1e-6);
    assert.ok(pose.arch<0 && pose.tilt>0);
  }
  assert.equal(expressivePose({ gazeX:1, gazeY:-1 }).brow,0);
  assert.equal(expressivePose({ smile:1, blink:1 }).blink,1);
  assert.ok(expressivePose({ smile:.6 }).squint>0);
  assert.ok(expressivePose({ smile:-.4, brow:-.2 }).inner>0);
});
