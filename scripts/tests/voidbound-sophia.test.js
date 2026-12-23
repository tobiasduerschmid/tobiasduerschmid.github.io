const { test } = require('node:test');
const assert = require('node:assert/strict');
const bundle = require('../../assets/voidbound/opening-performances.json');

// Observe the thought after its first syllable, on the clock used for lip sync.
async function narration(scene, recordings) {
  const { prologue } = await import('../../js/voidbound/narrative.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { coverage, openingTracks, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const shot = prologue.find(s => s.id === scene);
  const take = coverage(shot, openingTracks(shot,recordings)).find(c => c.person === 'hana');
  return (line,word) => {
    const { start, clip } = take.lines.find(l => l.clip === scene+'-'+line);
    const mark = openingPerformances[clip][1][word];
    assert.ok(Number.isFinite(mark), 'missing cue for '+word);
    return performanceAt(shot,take,start+mark/100+.55);
  };
}

for (const [mode, recordings] of [['current cut',bundle], ['phonemes only',null]]) {
  test('Sophia draws us into the puzzle before sharing the answer ('+mode+')', async () => {
    const at = await narration('lost', recordings);
    const puzzled = at(1,'dimming'), intrigued = at(2,'interesting'), pleased = at(5,'numbers');
    assert.ok(intrigued.brow > puzzled.brow && intrigued.squint < puzzled.squint,
      'her eyes brighten as she hints at a pattern');
    assert.ok(pleased.smile > intrigued.smile && pleased.squint > intrigued.squint,
      'the smile reaches her eyes on the reveal');
  });

  test('Sophia pulls back from the danger before taking pride in the ship ('+mode+')', async () => {
    const at = await narration('shipyard', recordings);
    const curious = at(3,'curious'), scared = at(3,'scared'), proud = at(4,'named');
    assert.ok(curious.smile > 0 && scared.smile < 0 && scared.lean < curious.lean,
      'she loses the smile and draws back on “scared”');
    assert.ok(proud.smile > curious.smile && proud.inner < scared.inner,
      'the worry lifts as she names the ship');
  });

  test('Sophia’s thanks gives way to concern for the crew ('+mode+')', async () => {
    const at = await narration('preface', recordings);
    const thanks = at(3,'you'), danger = at(4,'space');
    assert.ok(thanks.smile > 0 && danger.smile < 0, 'the smile has gone by “outer space”');
  });
}
