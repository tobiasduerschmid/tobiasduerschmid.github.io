const { test } = require('node:test');
const assert = require('node:assert/strict');
const cues = import('../../js/voidbound/reaction-cues.mjs');

test('each note brackets just the dips already observed in that group', async () => {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { dims, dimLength } = await import('../../js/voidbound/count.mjs');
  const { records, tracePosition, traceEnd } = await cues;
  const sky = prologue.find(shot => shot.id === 'lost');
  assert.deepEqual(records.map(row => row.count), sky.count);
  assert.deepEqual(records.flatMap(row => row.pulses), dims(sky));
  for (const [i, row] of records.entries()) {
    const last = row.pulses.at(-1) + dimLength;
    const next = records[i+1]?.pulses[0] ?? traceEnd;
    assert.equal(row.pulses.length, row.count);
    assert.ok(row.end >= last && row.end < next, 'write the count in the bright interval');
    assert.ok(tracePosition(row.pulses[0]) < row.centre && row.centre < tracePosition(last));
  }
});

test('the papers hold through the question and the desk leads into the telescope on Sophia’s voice clock', async () => {
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { reactionStill } = await cues;
  function picture(line, word) {
    const time = openingAudio.shipyard.starts[line] + openingPerformances['shipyard-'+line][1][word]/100;
    return reactionStill(time)?.shot;
  }
  assert.equal(picture(0,'primes'), 'press');
  assert.equal(picture(1,'whole'), 'press');
  assert.equal(picture(1,'who'), 'question');
  assert.equal(picture(1,'counting'), 'question');
  assert.equal(picture(1,'astrophysicist'), 'study');
  assert.equal(picture(1,'find'), 'study');
  assert.equal(picture(2,'telescopes'), 'telescope');
  assert.equal(picture(2,'opens'), 'telescope');
  assert.equal(reactionStill(openingAudio.shipyard.starts[3]), undefined);
  assert.equal(reactionStill(undefined), undefined, 'the idle shipyard has no montage');
});
