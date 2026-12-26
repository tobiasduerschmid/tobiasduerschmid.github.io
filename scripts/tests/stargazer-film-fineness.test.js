'use strict';

// How finely a film that is drawn live draws its scenery (js/voidbound/film-fineness.mjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = async () => (await import(process.env.FILM_FINENESS ?? '../../js/voidbound/film-fineness.mjs')).createFineness();

/** Plays a shot of so many pictures, each of which takes TOOK milliseconds and the page OWN of them. Returns the fineness of every picture. */
const play = (fineness, shot, { took, own = 2, pictures = 40 }) => Array.from({ length: pictures }, () => fineness.next(shot, took, own));

test('a computer that keeps up sees the film as fine as it is', async () => {
  const fineness = await load();
  for (const shot of ['one', 'two', 'three']) assert.deepEqual(new Set(play(fineness, shot, { took: 16.7 })), new Set([1]));
});

test('a graphics card that is a little too slow gets fewer pixels from the next cut on, and never within a shot', async () => {
  const fineness = await load();
  assert.deepEqual(new Set(play(fineness, 'one', { took: 45 })), new Set([1]));
  const [second] = play(fineness, 'two', { took: 30 });
  assert.ok(second < 1, 'coarser after the cut');
  assert.deepEqual(new Set(play(fineness, 'two', { took: 30 })), new Set([second]));
});

test('a film that falters badly gets coarser at once', async () => {
  const fineness = await load(), shares = play(fineness, 'one', { took: 100 });
  assert.equal(shares[0], 1);
  assert.ok(shares.at(-1) < 1);
});

test('a few late pictures in a shot change nothing', async () => {
  const fineness = await load();
  for (const took of [16.7, 200, 16.7, 16.7, 200]) play(fineness, 'one', { took, pictures: 5 });
  assert.equal(fineness.next('two', 16.7, 2), 1);
});

test('fewer pixels are no answer when the page itself is slow', async () => {
  const fineness = await load();
  play(fineness, 'one', { took: 100, own: 80 });
  assert.equal(fineness.next('two', 100, 80), 1);
});

test('a computer that was busy for a moment in the middle of the film is back at full fineness after two cuts', async () => {
  const fineness = await load();
  const busy = play(fineness, 'busy', { took: 100, pictures: 15 }).at(-1);
  assert.ok(busy < 1);
  assert.equal(play(fineness, 'busy', { took: 16.7 }).at(-1), busy, 'not in the middle of the shot');
  play(fineness, 'free', { took: 16.7 });
  assert.equal(fineness.next('free again', 16.7, 2), 1);
});

test('a computer that was busy just when the film began is back at full fineness after two cuts', async () => {
  const fineness = await load();
  fineness.expect(100);
  for (const shot of ['one', 'two']) play(fineness, shot, { took: 16.7 });
  assert.equal(fineness.next('three', 16.7, 2), 1);
});

test('a slow graphics card finds one fineness that runs smoothly and stays there', async () => {
  const fineness = await load(), full = 90, refresh = 1000 / 60;
  // The time of a picture grows with its pixels, and it is shown at the next refresh of the screen.
  const shownAfter = share => refresh * Math.ceil(full * share ** 2 / refresh);
  fineness.expect(full);
  const shots = Array.from({ length: 12 }, (_, i) => {
    let share = fineness.next(`shot ${i}`, 0, 0);
    for (let k = 0; k < 60; k++) share = fineness.next(`shot ${i}`, shownAfter(share), 2);
    return share;
  }).slice(4);
  for (const share of shots) assert.ok(shownAfter(share) <= 36, `${share} is smooth`);
  assert.ok(Math.max(...shots) - Math.min(...shots) < .02, `it does not swing: ${shots}`);
  assert.ok(Math.min(...shots) > .5, 'and not coarser than it has to be');
});

test('a pause, a lost tab or the first picture of a shot says nothing about the computer', async () => {
  const fineness = await load();
  play(fineness, 'one', { took: 5000 });
  assert.equal(fineness.next('two', 5000, 2), 1);
});

test('the time of the first picture decides how fine a slow computer begins, within bounds', async () => {
  const [slow, slower, quick] = await Promise.all([load(), load(), load()]);
  slow.expect(104);
  assert.equal(slow.next('one', 0, 0), .5);
  slower.expect(60000);
  assert.ok(slower.next('one', 0, 0) > .3, 'never coarser than one can bear');
  quick.expect(3);
  assert.equal(quick.next('one', 0, 0), 1);
});
