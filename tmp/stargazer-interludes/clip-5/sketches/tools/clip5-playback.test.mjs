// Plan from the same 76-shot board that the player uses. No browser timers
// or assumed frame rate are needed to check which layouts the music needs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './sets/lounge/modules.mjs';
import { currentCut, timelineOf } from '../js/clip5-script.mjs';
import { runsFrom, firstViews, openingViews, nextRun, withinReach } from '../js/clip5-playback.mjs';
const { scenes } = await import('../js/clip5-scenes.mjs');

const read = path => JSON.parse(readFileSync(new URL('..'+path, import.meta.url)));
const script = read('/assets/clip5/' + currentCut + '.json');
const shots = timelineOf(script, read(script.lines)).scenes;
const runs = time => runsFrom(shots, shot => scenes[shot.scene], time);
const planned = time => openingViews(time, runs(time)).map(shot => shot.number);
const start = number => shots.find(shot => shot.number === number).from;

test('The ocean is queued at the trials and both waterlines are free of other scene builds', () => {
  assert.ok(planned(156).includes(17));
  const loaded = new Set();
  const next = t => nextRun(withinReach(runs(t), t, 2), t, loaded, () => true);
  for (const t of [178.24, 180.5, 182.94, 183.57]) assert.equal(next(t), undefined);
  const reaction = next(184.4);
  assert.equal(reaction.shots[0].number, 18);
  loaded.add(reaction.make);
  assert.equal(next(188).shots[0].number, 19, 'use the time at sea to prepare the gallery after the brief reaction');
});

test('Cold playback inside the continuous orbit prepares both flower rows and the Earth insert before the flute', () => {
  for (const t of [start(34), 396, start(35) - .001]) {
    const next = planned(t);
    assert.equal(next[0], 35);
    for (const needed of [36, 37, 38, 39]) assert.ok(next.includes(needed));
    assert.ok(next.every(n => n < 40), 'a later return to the reef has to wait');
  }
});

test('A seek on the cut respects the new set, even just after a dissolve', () => {
  for (const number of [8, 34, 35, 36, 37, 38, 44, 63, 66, 76]) {
    const at = start(number);
    assert.equal(runs(at - .001)[0].shots[0].number, number - 1);
    assert.equal(runs(at)[0].shots[0].number, number);
    assert.ok(planned(at).every(n => n > number));
  }
  assert.ok(planned(start(37)).includes(38), 'the return from Earth needs the longer row');
  assert.deepEqual(planned(start(76)), []);
});

test('Repeated names at different times cannot replace each other', () => {
  const visits = runs(396).filter(run => run.make === scenes[shots[34].scene]);
  const numbers = visits.map(run => firstViews(run).map(shot => shot.number));
  assert.deepEqual(numbers.map(views => views[0]), [35, 44, 63, 66]);
});

test('An ordinary run can use its opening view for the entire set', () => {
  const [flight, orbit] = runs(start(31));
  assert.equal(firstViews(flight).length, 1);
  assert.equal(firstViews(orbit).length, 1);
  assert.deepEqual(planned(start(31)), []);
  assert.deepEqual(planned(start(34) - .1), [34]);
});

test('The garden stays on the card during the window visit, then can leave after the feast', () => {
  const orchard = scenes[shots[34].scene];
  for (const budget of [2, 3, 4]) {
    const keptAt = time => withinReach(runs(time), time, budget).map(run => run.make);
    for (const shot of [40, 41, 42, 43, 44]) {
      assert.ok(keptAt(start(shot)).includes(orchard), 'return for the feast after shot ' + shot);
    }
    if (budget === 2) assert.ok(!keptAt(start(45)).includes(orchard), 'a small device can drop the distant return');
    assert.ok(keptAt(start(65)).includes(orchard), 'return from the brief reaction');
  }
});

test('A short insert leaves time to build the next view without touching the on-screen actors', () => {
  const garden = scenes[shots[34].scene];
  const time = start(40) + 3;
  const near = withinReach(runs(time), time, 2);
  const loaded = new Set([garden, scenes[shots[39].scene]]);
  const scheduled = () => nextRun(near, time, loaded, shot => shot.number === 44);
  assert.equal(scheduled().shots[0].number, 42);
  loaded.add(scheduled().make);
  assert.equal(scheduled().shots[0].number, 43, 'get through the short plate insert');
  loaded.add(scheduled().make);
  assert.equal(scheduled().shots[0].number, 44, 'return to the garden under evening light');
  assert.equal(nextRun(near, time, loaded, () => false), undefined);
  const at = start(39);
  const next = nextRun(withinReach(runs(at), at, 4), at, loaded, shot => shot.number === 44);
  assert.equal(next, undefined, 'the active garden keeps its own light');
});
