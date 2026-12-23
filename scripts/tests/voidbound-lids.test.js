const { test } = require('node:test');
const assert = require('node:assert/strict');

const engine = import('../../js/face-engine/lids.mjs');

const degrees = Math.PI/180;
// A plain eye seen from ahead: corners 80 px apart, the lid a flat arch.
const arch = height => Array.from({ length:17 },(_,i) => [5*i,-height*Math.sin(Math.PI*i/16)]);
const eye = { inner:[0,0,0], outer:[80,0,0], forward:[0,0,1], open:30*degrees, wetAngle:28*degrees,
  foldAngle:36*degrees, roots:arch(20), wet:arch(17), fold:arch(24) };
const apart = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));

test('the open lid is the traced one', async () => {
  const { bindLid,lidShell } = await engine;
  const lid = bindLid(eye,16), columns = lidShell(lid,[0,eye.foldAngle-eye.open]).slice(1,-1);
  for (const [root,fold] of columns) {
    assert.ok(Math.abs(root.point[1]+20*Math.sin(Math.PI*root.point[0]/80)) < 1);
    assert.ok(Math.abs(fold.point[1]+24*Math.sin(Math.PI*fold.point[0]/80)) < 1.2);
    assert.equal(fold.shown,1);
  }
});

test('a lid turns about its corners as a stiff piece, and turning back undoes it', async () => {
  const { bindLid,lidShell,turned } = await engine;
  const lid = bindLid(eye,16), points = lidShell(lid,[-1,0,.1,.4]).flat().map(({ point }) => point);
  const shut = points.map(point => turned(lid,point,-40*degrees));
  for (const corner of [eye.inner,eye.outer]) assert.ok(apart(turned(lid,corner,-40*degrees),corner) < 1e-9);
  for (let i = 1; i < points.length; i++)
    assert.ok(Math.abs(apart(shut[i],shut[0])-apart(points[i],points[0])) < 1e-9,'the lid stretches');
  shut.forEach((point,i) => assert.ok(apart(turned(lid,point,40*degrees),points[i]) < 1e-9));
});

test('a lash stays on the lid and turns from up to down with it', async () => {
  const { bindLid,growLash,lashRoot,turned } = await engine;
  const lid = bindLid(eye,16), turn = -50*degrees;
  const path = growLash(lid,{ across:.5, tip:[1,4,6], bend:[0,1,0] },6,turn);
  assert.ok(apart(path[0],lashRoot(lid,.5)) < 1e-9);
  assert.ok(path.at(-1)[1] < path[0][1],'the lash of an open eye points up');
  const hangs = path.map(point => turned(lid,point,turn));
  assert.ok(apart(hangs.at(-1).map((v,i) => v-hangs[0][i]),[1,4,6]) < 1e-9);
});
