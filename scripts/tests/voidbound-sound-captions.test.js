const assert = require('node:assert/strict');
const { test } = require('node:test');

const load = name => import(`../../js/voidbound/${name}.mjs`);

test('a sound that is named alone stands long enough to be read', async () => {
  const [{ soundCaptions }, { openingAudio }, { pilotCues }, { prologue, laterShots }] =
    await Promise.all(['foley', 'opening-cues', 'flight-clock', 'narrative'].map(load));
  for (const [id, captions] of Object.entries(soundCaptions)) {
    const spoken = [...prologue, ...laterShots].find(shot => shot.id === id).lines.flatMap(({ words }, i) =>
      id === 'crossing' && pilotCues(i, words)?.map(cue => cue.start) || openingAudio[id].starts[i]);
    for (const [start, end, label] of captions) {
      // Beside a line it stays as long as the line.
      if (spoken.some(at => at >= start && at < end)) continue;
      assert.ok((label.length + 2) / (end - start) <= 20, `${id}: [${label}] for ${(end - start).toFixed(2)} s`);
    }
  }
});

test('the music that carries the jump without words is named', async () => {
  const [{ soundCaptions }, { openingAudio }] = await Promise.all(['foley', 'opening-cues'].map(load));
  const music = soundCaptions.crossing.filter(([, , label]) => /music/i.test(label));
  const ten = openingAudio.crossing.starts[3];
  assert.ok(music.some(([start, end]) => start < ten - 5 && end > ten - .5), 'It swells until the pilot counts');
  assert.ok(music.some(([start, end]) => start < openingAudio.crossing.duration && end > openingAudio.crossing.duration),
    'It fades as the ship falls dark');
});
