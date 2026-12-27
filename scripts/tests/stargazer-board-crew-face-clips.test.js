// A crew member's live face on a board acts the lines the board's voice says (js/voidbound/board-crew-face.mjs): it is
// handed the recorded clips of that person on every board, exercise 1's and each later exercise's. Exercise 2's
// Sophia was handed none, so her face held its painted pose with its mouth shut while she spoke.
const assert = require('node:assert/strict');
const { test } = require('node:test');

test('the face is handed every recorded clip of its person, on exercise 1’s board and on each later exercise’s', async () => {
  const { clipsFor } = await import('../../js/voidbound/board-crew-face.mjs');
  const { boardCrewLines, exerciseCrewLines, crewVoiced } = await import('../../js/voidbound/crew-clips.mjs');
  const sophia = Object.values(exerciseCrewLines).flat().filter(line => line.person === 'sophia' && crewVoiced(line.text)).map(line => line.clip);
  assert.ok(sophia.length > 0, 'exercise 2 has recorded lines of Sophia');
  assert.deepEqual(clipsFor('sophia').filter(clip => sophia.includes(clip)).sort(), [...sophia].sort());
  const captain = boardCrewLines.filter(line => line.person === 'captain' && crewVoiced(line.text)).map(line => line.clip);
  for (const clip of captain) assert.ok(clipsFor('captain').includes(clip), clip);
});
