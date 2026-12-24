const { test } = require('node:test');
const assert = require('node:assert/strict');
const softMove = import('../../js/face-engine/soft-move.mjs');

const pace = .07, rate = 60;

async function step() {
  const { createFollower } = await softMove, follow = createFollower(pace);
  follow({ turn:0 },0);
  return Array.from({ length:90 },() => follow({ turn:1 },1/rate).turn);
}

test('a head sets out softly however far its target leaps', async () => {
  const path = [0,...await step()], speeds = path.slice(1).map((at,i) => (at-path[i])*rate);
  const fastest = Math.max(...speeds);
  assert.ok(speeds[0]<.1*fastest,`starts with ${speeds[0]} of ${fastest}`);
  // Fast on the way, and at rest within a second without swinging past.
  assert.ok(fastest>2 && fastest<4,`${fastest} of the way in a second`);
  assert.ok(path.at(60)>.99 && Math.max(...path)<=1,`${path.at(60)} after a second`);
});

test('a live head takes the same time as one that knows the future', async () => {
  const { arrived } = await softMove, path = await step();
  for (const picture of [9,18,30,50]) {
    const known = arrived((picture+1)/rate/pace);
    assert.ok(Math.abs(path[picture]-known)<.08,`${path[picture]} against ${known} after picture ${picture}`);
  }
});

test('the first call puts the head where it is wanted', async () => {
  const { createFollower } = await softMove;
  assert.deepEqual(createFollower(pace)({ turn:.4, nod:-.2 },0),{ turn:.4, nod:-.2 });
});
