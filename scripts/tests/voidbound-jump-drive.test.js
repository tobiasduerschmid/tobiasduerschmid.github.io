const { test } = require('node:test');
const assert = require('node:assert/strict');

const load = async () => ({
  ...await import('../../js/voidbound/jump-drive.mjs'),
  ...await import('../../js/voidbound/flight-time.mjs'),
  ...await import('../../js/voidbound/flight-clock.mjs'),
});
// Sixty moments a second on the clock of the voices.
const moments = (from, to) => Array.from({ length: Math.round((to-from)*60) }, (_, i) => from+i/60);

test('the drive sleeps until the captain says “brace”', async () => {
  const { driveAt, filmAt, onWord } = await load();
  for (const voice of moments(0, onWord(1, 'brace'))) {
    assert.ok(Object.values(driveAt(filmAt(voice))).every(part => part === 0), `at ${voice}`);
  }
});

test('both arches close to rings before he ends his order, and no light enters one that is open', async () => {
  const { driveAt, filmAt, jumpCommand, onWord, ringRuns, ringsClosed } = await load();
  const locked = ring => moments(0, jumpCommand).find(voice => ringsClosed(filmAt(voice))[ring] > .9999);
  assert.ok(locked(0) < locked(1), 'the aft ring leads');
  assert.ok(locked(1) < onWord(1, 'closer'));
  // The sound of the locks and its caption use the same times.
  ringRuns.forEach((run, i) => assert.ok(Math.abs(run.locked-locked(i)) < .05));
  for (const voice of moments(0, jumpCommand)) {
    const { aft, fore, feed, spin } = driveAt(filmAt(voice)), [aftRing, foreRing] = ringsClosed(filmAt(voice));
    if (feed > 0 || spin > 0) assert.ok(Math.min(aftRing, foreRing) > .9999, `lines at ${voice}`);
    if (aft > 0) assert.ok(aftRing > .9999, `aft at ${voice}`);
    if (fore > 0) assert.ok(foreRing > .9999, `fore at ${voice}`);
  }
});

test('an arm runs evenly between a slow start and a soft stop', async () => {
  const { filmAt, jumpCommand, ringsClosed } = await load();
  const run = moments(0, jumpCommand).map(voice => ringsClosed(filmAt(voice))[0]).filter(v => v > 0 && v < .985);
  const speed = run.slice(1).map((v, i) => v-run[i]), top = Math.max(...speed);
  assert.ok(speed[1] < .3*top && speed.at(-2) < .3*top);
  const middle = speed.slice(Math.round(.35*speed.length), Math.round(.65*speed.length));
  assert.ok(Math.min(...middle) > .85*top);
});

test('after the jump both rings open again completely, one after the other, once their light is out', async () => {
  const { collapseStart, driveAt, filmAt, fieldOff, ringsClosed } = await load();
  const after = moments(collapseStart, collapseStart+5);
  const unlocks = ring => after.find(voice => ringsClosed(filmAt(voice))[ring] < .9999);
  const open = ring => after.find(voice => ringsClosed(filmAt(voice))[ring] < 1e-6);
  assert.ok(unlocks(0) >= fieldOff && unlocks(1) > unlocks(0)+.5);
  assert.ok(open(0) < open(1) && open(1) < unlocks(1)+2);
  ['aft', 'fore'].forEach((part, ring) => {
    const { [part]:charge, spin } = driveAt(filmAt(unlocks(ring)));
    assert.ok(charge < .01 && spin < .01, `${part} ring is dark`);
  });
  let before = [1, 1];
  for (const voice of after) {
    const now = ringsClosed(filmAt(voice));
    now.forEach((ring, i) => assert.ok(ring <= before[i]+1e-9, `at ${voice}`));
    before = now;
  }
});

test('the light in the two rings runs in opposite directions, equally fast, at most a turn a second', async () => {
  const { driveAt, filmAt, fieldOff, ringSpin } = await load();
  for (const voice of moments(0, fieldOff+2)) {
    const [aft, fore] = ringSpin(filmAt(voice)), [nextAft] = ringSpin(filmAt(voice+1/60));
    assert.equal(aft, -fore);
    const speed = 60*(nextAft-aft);
    assert.ok(speed >= -1e-6 && speed <= 1, `${speed} turns a second at ${voice}`);
    if (voice > fieldOff+.5) assert.ok(driveAt(filmAt(voice)).spin < 1e-6 && speed < 1e-6, `still running at ${voice}`);
  }
});

test('the engines feed the lines, then the rings take up charge', async () => {
  const { driveAt, filmAt, jumpCommand } = await load();
  const first = part => moments(0, jumpCommand).find(voice => driveAt(filmAt(voice))[part] > 0);
  const order = ['feed', 'aft', 'fore'].map(first);
  assert.deepEqual(order, [...order].sort((a, b) => a-b));
  assert.ok(driveAt(filmAt(first('aft'))).feed > .85, 'the gold has reached the rings');
});

test('nothing in the drive falls back while it gathers, and all of it is ready on “now”', async () => {
  const { driveAt, filmAt, jumpCommand } = await load();
  let before = driveAt(0);
  for (const voice of moments(0, jumpCommand)) {
    const now = driveAt(filmAt(voice));
    for (const part in now) assert.ok(now[part] >= before[part]-1e-9, `${part} at ${voice}`);
    before = now;
  }
  const { aft, fore, feed } = driveAt(filmAt(jumpCommand+.1));
  for (const part of [aft, fore, feed]) assert.ok(part > .97);
});

test('the drive holds through the count and is asleep when the rock strikes', async () => {
  const { driveAt, filmAt, collapseStart, hullStrike, jumpCommand } = await load();
  for (const voice of moments(jumpCommand+.3, collapseStart)) {
    const { aft, fore, spin } = driveAt(filmAt(voice));
    assert.ok(Math.min(aft, fore, spin) > .97, `at ${voice}`);
  }
  const { aft, fore, spin } = driveAt(filmAt(hullStrike));
  assert.ok(Math.max(aft, fore, spin) < .01);
});
