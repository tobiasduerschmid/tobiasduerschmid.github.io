'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

async function film() {
  const { plan } = await import('../../js/voidbound/other-astronomers/edit.mjs');
  const { timeline } = await import('../../js/voidbound/other-astronomers/times.mjs');
  const shots = plan(timeline);
  return {
    ...timeline,
    at: time => shots.findLast(shot => shot.from <= time),
    shot: name => shots.find(shot => shot.name === name),
  };
}

test('The moving archive holds until half a second before Sophia introduces the film', async () => {
  const { lines, at, shot } = await film();
  const introduction = lines.find(line => line.words.startsWith('This is the first bit of film'));
  assert.equal(at(31).name, 'library');
  assert.equal(shot('reef').from, 31.01);
  assert.equal(introduction.at - shot('reef').from, .5);
});

test('The observatory holds through the sky line and the dive begins before “Straight down”', async () => {
  const { lines, at, shot } = await film();
  const sky = lines.find(line => line.words.includes('the sky they saw'));
  const down = lines.find(line => line.words.startsWith('Straight down'));
  assert.equal(at(sky.until).name, 'window');
  assert.equal(at(80.74).name, 'window');
  assert.equal(shot('descent').from, 80.75);
  assert.equal(at(down.at).name, 'descent');
});

test('Sophia finishes each line before starting the next', async () => {
  const { lines } = await film();
  for (const [i, line] of lines.entries()) {
    assert.ok(line.until > line.at, line.words);
    if (i > 0) assert.ok(lines[i - 1].until <= line.at, 'Overlap before ' + line.words);
  }
});

test('The first weld lands on “Generations later” and the wide shot follows the invitation', async () => {
  const { cues, lines, at, shot } = await film();
  const { beat2: welding, beat3: assembly, swell } = cues;
  const invitation = lines.find(line => line.words.startsWith('Generations later'));
  const counting = lines.find(line => line.words.startsWith('They taught their star'));
  const builders = shot('building');
  const reveal = shot('star').from;
  const assemblySeconds = reveal - assembly;

  assert.ok(Math.abs(welding - builders.from - 6.02) < .001, 'Keep the full 6.02 seconds of the greeting');
  assert.equal(invitation.at, welding, 'Start the invitation on the first weld');
  assert.ok(welding < assembly && assembly < invitation.until, 'Start the truss while Sophia is still speaking');
  assert.equal(at(swell).name, 'building');
  assert.ok(assemblySeconds >= 5 && assemblySeconds <= 10, `Expected 5–10 seconds of assembly, got ${assemblySeconds}`);
  assert.equal(builders.from + builders.duration, reveal, 'Cut directly from assembly to the star');
  assert.ok(invitation.until < reveal && reveal < counting.at, 'Reveal the star in the musical pause');
  assert.equal(at(counting.at).name, 'star');
});
