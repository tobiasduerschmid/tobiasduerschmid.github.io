const { test } = require('node:test');
const assert = require('node:assert/strict');
const necks = import('../../js/face-engine/neck.mjs');
const heads = import('../../js/voidbound/head-data.mjs').then(module => module.default);

const people = ['captain','engineer','pilot','hana'];
// Where the two eyes and the chin of a skull are, in millimetres.
const leftEye = [-32,-15,62], rightEye = [32,-15,62], chin = [0,95,85];
const inCamera = (axes, [x,y,z]) => [0,1,2].map(j => x*axes[j]+y*axes[3+j]+z*axes[6+j]);
const turnBy = (m, [x,y,z]) => [0,1,2].map(j => m[j]*x+m[3+j]*y+m[6+j]*z);

async function moved(name, pose, point) {
  const { headTurn, neckAxes } = await necks, { axes } = (await heads).cameras[name];
  const from = inCamera(axes,point), to = turnBy(headTurn(neckAxes(axes),pose).skull,from);
  return to.map((v,i) => v-from[i]);
}

test('a nod brings both eyes down alike and does not tip the head to a shoulder', async () => {
  for (const name of people) {
    const [left, right] = await Promise.all([leftEye,rightEye].map(eye => moved(name,{ nod:.6 },eye)));
    assert.ok(left[1]>5 && right[1]>5,`${name}: the eyes do not come down`);
    assert.ok(Math.abs(left[1]-right[1])<.06*left[1],`${name}: one eye comes down ${left[1].toFixed(1)}, the other ${right[1].toFixed(1)}`);
  }
});

test('a nod and a turn go the way their numbers say', async () => {
  for (const name of people) {
    assert.ok((await moved(name,{ nod:.6 },chin))[1]>5,name+' lowers the chin');
    assert.ok((await moved(name,{ turn:-.45 },chin))[0]<-5,name+' turns to the left of the picture');
    assert.ok((await moved(name,{ incline:-1 },[0,-120,0]))[0]<0,name+' leans the crown to the left');
  }
});

test('the eyes are told how far the head has turned away', async () => {
  const { headTurn, neckAxes } = await necks, { cameras } = await heads;
  for (const name of people) {
    const { counter:[yaw,pitch] } = headTurn(neckAxes(cameras[name].axes),{ turn:-.45, nod:.6 });
    assert.ok(yaw<-.05 && pitch>.1,`${name}: ${yaw}, ${pitch}`);
  }
});
