// Every stop of exercise 2's board that says something is spoken: its words resolve to Kite's clips, whole or line by
// line, through the lookup the board's voice uses (board-model.mjs spokenOf with kite-voice.mjs kiteSpeaks). Kite's
// walk joins two recorded lines into one stop; looked up by the joined text it found no clip and stayed silent.
const assert = require('node:assert/strict');
const { test } = require('node:test');

test('every stop of exercise 2 that says something resolves to recorded clips, through the board voice’s own lookup', async () => {
  const { newInstrumentBoard } = await import('../../js/voidbound/exercises/new-instrument-board.mjs');
  const { spokenOf, sayOf } = await import('../../js/voidbound/board-model.mjs');
  // kite-voice.mjs kiteSpeaks, without its page: a clip of the whole text, or a plan of recorded pieces.
  const { kiteVoiced } = await import('../../js/voidbound/kite-clips.mjs');
  const { kitePlan } = await import('../../js/voidbound/kite-join.mjs');
  const kiteSpeaks = text => Boolean(text) && (kiteVoiced(text) || Boolean(kitePlan(text)));
  const silent = [];
  for (const beat of newInstrumentBoard.beats) {
    for (const stop of beat.stops) {
      const words = sayOf(stop, {});
      if (!words?.trim?.()) continue;
      // An act's stop leaves its words to the act (board-kite.mjs: "an act that speaks for its stop"), unless it names
      // recorded lines of its own to say first (`spoken`, Understand's search).
      if ((stop.act?.kind ?? 'next') !== 'next' && !stop.spoken) continue;
      const spoken = spokenOf(stop, {}, kiteSpeaks);
      // Spoken whole: what is said is what is shown.
      if (!spoken.length || spoken.join(' ').replace(/\s+/g, ' ') !== words.replace(/\s+/g, ' ')) silent.push(`${beat.id}/${stop.id}: ${words}`);
    }
  }
  assert.deepEqual(silent, []);
});
