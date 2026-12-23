const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let planGlances;
before(async () => ({ planGlances } = await import('../../js/face-engine/glances.mjs')));

const seeds = Array.from({length:40},(_,i) => i+1);
const directions = [[.5,-.3],[.42,.05],[.3,-.45]];
// Half a minute of speech with short and long pauses, and a run of stressed
// words without a gap for a look.
const phrases = [[0,3.1],[3.5,6.8],[7.1,11],[11.1,15.2],[15.8,19.9],[20.3,25],[25.4,30]];
const beats = [.6,2.4,4.3,6.1,7.9,8.5,9.4,10.2,12,13.9,14.6,16.9,18.2,19.4,21.2,23.1,24.2,26.3,27.9,29.2];
const keepClear = [[15,17],[22,22.8]];
const plan = seed => planGlances({ phrases, beats, keepClear, seed, directions });

test('the same seed gives the same looks after planning elsewhere', () => {
  const first = plan(3);
  for (const seed of seeds) plan(seed);
  assert.deepEqual(plan(3),first);
});

test('a look away leaves the words that matter to the listener', () => {
  for (const seed of seeds) for (const { from, to } of plan(seed)) {
    const name = `seed ${seed}, ${from.toFixed(2)} to ${to.toFixed(2)}`;
    assert.ok(from>=1.2 && to<=30-.8,name+': at the start or the end');
    assert.ok(to-from>=.4 && to-from<=1.25,name+': lasts '+(to-from));
    for (const at of beats) assert.ok(to<=at-.2+1e-9 || from>at,`${name}: away on the word at ${at}`);
    for (const [a,b] of keepClear) assert.ok(to<=a+1e-9 || from>=b-1e-9,`${name}: touches ${a} to ${b}`);
  }
});

test('somebody who talks for half a minute looks away now and then, never twice in the same direction', () => {
  for (const seed of seeds) {
    const glances = plan(seed);
    assert.ok(glances.length>=3 && glances.length<=7,`seed ${seed}: ${glances.length} looks`);
    glances.slice(1).forEach((glance,i) => {
      const last = glances[i], wait = glance.from-last.to;
      assert.ok(wait>=4 && wait<=9,`seed ${seed}: ${wait} s between two looks`);
      const along = Math.atan2(glance.down,glance.look)-Math.atan2(last.down,last.look);
      assert.ok(Math.abs(along)>.1,`seed ${seed}: the same direction twice`);
    });
  }
});

test('most looks away begin in a pause', () => {
  const all = seeds.flatMap(plan);
  const inPause = all.filter(({ from }) => phrases.some(([next],i) => i && from>=phrases[i-1][1] && from<next));
  assert.ok(inPause.length>.5*all.length,`${inPause.length} of ${all.length}`);
});

test('somebody who has no pause looks away between two words that are far apart', () => {
  for (const seed of seeds) {
    const glances = planGlances({ phrases:[[0,20]], beats:[1,2,3,5,6,7,9.4,10,11,14,15,16,19], seed, directions });
    assert.ok(glances.length>=2,`seed ${seed}: ${glances.length} looks`);
    for (const { from, to } of glances) {
      assert.ok([[3,5],[7,9.4],[11,14],[16,19]].some(([a,b]) => from>a && to<b),`seed ${seed}: between two close words at ${from}`);
    }
  }
});

test('somebody without a direction to look in stays with the listener', () => {
  assert.deepEqual(planGlances({ phrases, beats, seed:3, directions:[] }),[]);
});

test('a short line stays with the listener', () => {
  for (const seed of seeds) {
    assert.deepEqual(planGlances({ phrases:[[0,1.5],[2,3.9]], beats:[.5,2.4], seed, directions }),[]);
    assert.deepEqual(planGlances({ phrases:[], beats:[], seed, directions }),[]);
  }
});
