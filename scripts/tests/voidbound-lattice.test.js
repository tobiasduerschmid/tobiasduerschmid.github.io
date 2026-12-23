const {test} = require('node:test');
const assert = require('node:assert/strict');
const lattice = import('../../js/voidbound/lattice-model.mjs');

test('a complete pulse leaves half the light at both observers and returns to baseline',async()=>{
  const {sample} = await lattice;
  for (const outer of [true,false]) {
    for (let i=0;i<7;i++) {
      const t=i*.43;
      assert.equal(sample('count',t,outer).index,i);
      assert.equal(sample('count',t+.32,outer).flux,1);
      assert.ok(Math.abs(sample('count',t+.12,outer).flux-.5)<1e-9);
    }
  }
});

test('the late sector is visible in aligned event records with different projected weights',async()=>{
  const {sample} = await lattice;
  const near=sample('fault',.12), far=sample('fault',.12,true);
  assert.equal(near.closure.filter(v=>v===1).length,11);
  assert.ok(near.closure[1]<.1);
  assert.equal(sample('fault',.22).closure[1],1);
  assert.equal(far.localTime-near.localTime,748.5);
  assert.deepEqual(near.closure,far.closure);
  assert.ok(near.flux>far.flux && far.flux>.5);
});

test('power budget compares electrical harvest and motor work over the same pulse',async()=>{
  const {powerBudget} = await lattice;
  const {area,drive,supply,share}=powerBudget();
  assert.ok(area>5.03e17 && area<5.05e17);
  assert.ok(drive>.265 && drive<.267);
  assert.ok(supply>91 && supply<92);
  assert.ok(share>.0028 && share<.003);
});
