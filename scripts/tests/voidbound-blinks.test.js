const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let planBlinks;
before(async () => ({ planBlinks } = await import('../../js/face-engine/blink-plan.mjs')));

const seeds = Array.from({length:40},(_,i) => i+1);
// A minute of speech: pauses at uneven distances, a stressed word every two
// or three seconds, and four looks at something else.
const rests = [1.6,2.9,5.8,7.2,11.4,12.6,16.1,19.8,21,24.7,26.3,30.5,31.9,35.2,39.6,40.9,44.4,48.3,49.5,53.6,57.1];
const stresses = Array.from({length:24},(_,i) => 2.4*i+2.6+.5*Math.sin(2*i));
const looks = [9.2,21.7,38.4,52.9];
const take = { start:0, end:60, rests, stresses, looks };
const plan = (seed,more) => planBlinks({ ...take, seed, ...more });
const gaps = blinks => blinks.slice(1).map(({ at },i) => at-blinks[i].at);

test('the same seed gives the same blinks after planning elsewhere', () => {
  const first = plan(3);
  for (const seed of seeds) plan(seed);
  assert.deepEqual(plan(3),first);
});

test('blinks come at uneven distances, and nobody stares', () => {
  for (const seed of seeds) {
    const blinks = plan(seed), waits = gaps(blinks);
    const mean = waits.reduce((sum,wait) => sum+wait)/waits.length;
    const spread = Math.sqrt(waits.reduce((sum,wait) => sum+(wait-mean)**2,0)/waits.length)/mean;
    const name = `seed ${seed}: ${waits.map(wait => wait.toFixed(1)).join(' ')}`;
    assert.ok(spread>=.35,`${name}, spread ${spread}`);
    assert.ok(Math.min(...waits)<1.8 && Math.max(...waits)>4.5,name);
    assert.ok(Math.max(blinks[0].at,...waits,60-blinks.at(-1).at)<=6.5+1e-9,name);
    assert.ok(blinks.length>=12 && blinks.length<=28,`${name}: ${blinks.length} blinks a minute`);
  }
});

test('some blinks close the lids only most of the way', () => {
  const all = seeds.flatMap(seed => plan(seed));
  const half = all.filter(({ depth }) => depth<1);
  assert.ok(half.length>=.1*all.length && half.length<=.3*all.length,`${half.length} of ${all.length}`);
  for (const { depth } of all) assert.ok(depth>=.6 && depth<=1);
});

test('no blink falls on a stressed word or on the first look at a new face', () => {
  for (const seed of seeds) for (const { at } of plan(seed,{ hold:.56, appears:.5 })) {
    for (const stress of stresses) assert.ok(at<=stress-.31 || at>=stress+.56,`seed ${seed}: ${at} on the word at ${stress}`);
    assert.ok(at>=1.1,`seed ${seed}: ${at}`);
  }
});

test('a change of gaze takes a blink along more often than not', () => {
  const ridden = seeds.map(seed => {
    const blinks = plan(seed,{ stresses:[] });
    return looks.filter(look => blinks.some(({ at }) => Math.abs(at-look)<.05)).length;
  });
  const share = ridden.reduce((sum,n) => sum+n)/(looks.length*seeds.length);
  assert.ok(share>.5 && share<1,'share '+share);
});

test('somebody who has just looked at something new does not blink twice', () => {
  for (const seed of seeds) {
    const blinks = plan(seed,{ stresses:[] });
    for (const look of looks) {
      const near = blinks.filter(({ at }) => at>look-.1 && at<look+.8);
      assert.ok(near.length<=1,`seed ${seed}: ${near.length} blinks at the look at ${look}`);
    }
  }
});

test('double blinks are rare and never come in a row', () => {
  let doubles = 0, all = 0;
  for (const seed of seeds) {
    const close = gaps(plan(seed)).map(wait => wait<.6);
    doubles += close.filter(Boolean).length;
    all += close.length;
    assert.ok(close.every((now,i) => !(now && (close[i-1] || close[i-2]))),`seed ${seed} flutters`);
  }
  assert.ok(doubles>0 && doubles<.15*all,`${doubles} of ${all}`);
});

test('blinks neither crowd nor tick like a clock, even with many looks', () => {
  // Two looks away a little more than a second long in every five.
  const many = Array.from({length:12},(_,i) => [5*i+2,5*i+3.1,5*i+4.2]).flat();
  for (const seed of seeds) for (const more of [{},{ looks:many }]) {
    const at = plan(seed,more).map(blink => blink.at), waits = gaps(plan(seed,more));
    const name = `seed ${seed}: ${at.map(t => t.toFixed(2)).join(' ')}`;
    for (const t of at) assert.ok(at.filter(other => other>=t && other<t+4).length<=3,name);
    for (let i=2; i<waits.length; i++) {
      const run = waits.slice(i-2,i+1);
      assert.ok(Math.max(...run)>=1.45*Math.min(...run),name);
    }
  }
});

test('nobody waits longer than the eyes can bear while a moment is free', () => {
  // The plan looks for a free moment in steps of .05 s. A shorter one counts for nothing.
  const slot = .06, limit = 6.5;
  let long = 0;
  for (let seed=1; seed<=1500; seed++) {
    const draw = n => { const x = Math.sin(seed*3.1+n*12.9898)*43758.5453; return x-Math.floor(x); };
    // Stressed words so close together that few moments are left between them.
    const words = [], away = [];
    for (let at=1; at<60; at+=.6+.6*draw(words.length)) words.push(at);
    for (let at=2; at<54; at=away.at(-1)) {
      const leaves = at+3+4*draw(300+away.length);
      away.push(leaves,leaves+.45+.7*draw(400+away.length));
    }
    const pauses = Array.from({length:20},(_,i) => 3*i+1.1);
    const at = planBlinks({ start:0, end:60, stresses:words, hold:.56, looks:away, rests:pauses, seed }).map(blink => blink.at);
    const free = words.map((word,i) => [word+.56,(words[i+1] ?? 61)-.31]).filter(([from,to]) => to-from>slot);
    [...at.slice(1),60-.25].forEach((next,i) => {
      if (next-at[i]<=limit+1e-6) return;
      long++;
      // The first moment that leaves room to the blinks before it.
      const room = Math.max(at[i]+1.5,(at[i-2] ?? -Infinity)+4);
      const [from] = free.find(([,to]) => to-room>slot) ?? [Infinity];
      const due = Math.max(at[i]+limit,from+slot,room+slot);
      assert.ok(next<=due,`seed ${seed}: open from ${at[i]} to ${next}, due at ${due}`);
    });
  }
  assert.ok(long>0,'some waits have no free moment within the limit');
});

test('a second blink never fills a short look', () => {
  for (let seed=1; seed<=400; seed++) {
    const at = planBlinks({ start:0, end:12, looks:[5,5.6], seed }).map(blink => blink.at);
    const during = at.filter(time => time>4.9 && time<5.9);
    assert.ok(during.length<=1,`seed ${seed}: ${during}`);
  }
});

test('a line of a second keeps its look, unless the eyes leave', () => {
  for (const seed of seeds) {
    assert.deepEqual(planBlinks({ start:5, end:6.2, rests:[5.7], seed }),[]);
    for (const { at } of planBlinks({ start:5, end:6.2, looks:[5.6], seed })) assert.ok(Math.abs(at-5.6)<.05);
  }
});

test('somebody who watches something blinks less', () => {
  const count = more => seeds.reduce((sum,seed) => sum+plan(seed,more).length,0);
  assert.ok(count({ absorbed:[[0,60]] })<.75*count());
});

test('a plan always ends, however little room there is', () => {
  assert.deepEqual(planBlinks({ start:0, end:60 }),[]);
  const everywhere = Array.from({length:120},(_,i) => i*.5);
  for (const seed of seeds) {
    assert.deepEqual(plan(seed,{ stresses:everywhere, looks:[], rests:[] }),[]);
    assert.deepEqual(planBlinks({ start:0, end:.3, seed }),[]);
    assert.deepEqual(planBlinks({ start:0, seed }),[]);
  }
});
