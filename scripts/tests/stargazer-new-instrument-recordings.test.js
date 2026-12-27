// Exercise 2 (A New Instrument Before Dawn) is spoken everywhere: swept over the design space
// (scripts/stargazer-exercise-2-sweep.mjs), every line Kite says with a value has a recording or a complete plan that
// joins it from recorded pieces (js/voidbound/kite-join.mjs), and every other line of the exercise has its recording.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { existsSync } = require('node:fs');

const root = path.join(__dirname, '../..');
const load = file => import(path.join(root, file));
const recorded = clip => existsSync(path.join(root, 'assets/voidbound/speech', clip + '.mp3'));
const piece = id => existsSync(path.join(root, 'assets/voidbound/speech/kite-pieces', id + '.mp3'));

// Sophia's line with a value waits for a decision: her face needs one recording per line (mouth timing and its painted
// track), so it is not joined from pieces like Kite's.
const WAITING = new Set(['d-sophia-laser']);

test('swept over every design, each line with a value that Kite says resolves to recordings', { timeout: 600000 }, async () => {
  const [{ sweepSpoken }, { kiteVoiced }, { kitePlan }, { LINES }] = await Promise.all([
    load('scripts/stargazer-exercise-2-sweep.mjs'), load('js/voidbound/kite-clips.mjs'), load('js/voidbound/kite-join.mjs'),
    load('js/voidbound/exercises/new-instrument-board-script.mjs')]);
  const heard = sweepSpoken();
  assert.ok(heard.length > 100, 'the sweep hears only ' + heard.length + ' lines');
  const silent = heard.filter(line => LINES[line.id].speaker === 'Kite' && !WAITING.has(line.id))
    .filter(line => {
      if (kiteVoiced(line.text)) return false;
      const plan = kitePlan(line.text);
      return !plan || !plan.every(piece);
    })
    .map(line => `${line.id}: “${line.text}”`);
  assert.deepEqual([...new Set(silent)], []);
});

test('every line of the exercise without a value has its recording, in its speaker’s voice', { timeout: 600000 }, async () => {
  const [{ exercise2Lines }, { kiteClip }, { kitePlan }] = await Promise.all([
    load('scripts/stargazer-exercise-2-lines.mjs'), load('js/voidbound/kite-clips.mjs'), load('js/voidbound/kite-join.mjs')]);
  const { kite, crew, student } = await exercise2Lines();
  const missing = [
    ...kite.spoken.filter(line => !recorded(kiteClip(line.text)) && !kitePlan(line.text)).map(line => `Kite ${line.id}: “${line.text}”`),
    ...crew.filter(line => !WAITING.has(line.id) && !recorded(line.clip)).map(line => `${line.speaker} ${line.id}: “${line.text}”`),
    ...student.flatMap(line => ['female', 'male'].filter(voice => !recorded(`ask-${voice}-${line.id}`)).map(voice => `student (${voice}) ${line.id}`)),
  ];
  assert.deepEqual(missing, []);
});

test('in every joined line of the sweep, each piece comes to the line’s loudness, within 1.5 dB of its neighbours', { timeout: 600000 }, async () => {
  const [{ sweepSpoken }, { kitePlan, seamGains }, { kitePieces }] = await Promise.all([
    load('scripts/stargazer-exercise-2-sweep.mjs'), load('js/voidbound/kite-join.mjs'), load('js/voidbound/kite-pieces.mjs')]);
  const uneven = [];
  for (const line of sweepSpoken()) {
    const plan = kitePlan(line.text);
    if (!plan) continue;
    const loudness = seamGains(plan).map((gain, i) => kitePieces.levels[plan[i]] + gain);
    for (let i = 1; i < loudness.length; i++) {
      if (Math.abs(loudness[i] - loudness[i - 1]) > 1.5) uneven.push(`${line.id}: “${line.text}” at ${plan[i]}`);
    }
  }
  assert.deepEqual([...new Set(uneven)], []);
});
