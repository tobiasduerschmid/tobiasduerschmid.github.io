const assert = require('node:assert/strict');
const { test } = require('node:test');
const outage = require('../../assets/voidbound/metahuman/outage.json');
const drill = require('../../assets/voidbound/metahuman/drill.json');
const performanceModule = import('../../js/voidbound/performance.mjs');

const solved = new Map([['outage', outage], ['drill', drill]]);

test('a glance to the lower gauge leads the eyelid, settles and replays after a seek', async () => {
  const { channelGaze } = await import('../../js/voidbound/eye-motion.mjs');
  // A quarter-second change in the direction of the head gives the
  // eyes time to acquire the new target before the turn is complete.
  const gaze = channelGaze(time => {
    const turn = Math.max(0,Math.min(1,(time-1)*4));
    return { eyes:[-.4*turn,.6*turn] };
  });
  const frames = Array.from({length:61}, (_,i) => gaze(1+i/120));
  const landed = frames.findIndex(p => p.down>.56 && p.look<-.36);
  assert.ok(landed>0 && landed<30, 'eyes land before the head');
  assert.ok(frames.some(p => p.down-p.follow>.1), 'lids trail the glance');
  for (const p of frames.slice(landed+12)) {
    assert.ok(Math.abs(p.follow-p.down)<.02);
    assert.ok(Math.abs(p.down-.6)<.02 && Math.abs(p.look+.4)<.02);
  }
  assert.deepEqual(gaze(1+landed/120), frames[landed]);
});

async function interview(tracks = solved) {
  const { createPerformance } = await performanceModule;
  const audio = { paused: false, ended: false, hasAttribute: key => key === 'src' };
  const dataset = { person: 'engineer', speaking: 'stakeholder' };
  const sample = createPerformance({
    dataset, querySelector: selector => selector === '[data-stage-audio]' ? audio : null,
  }, null, tracks);
  function play(reply, currentSrc, currentTime) {
    dataset.reply = reply;
    Object.assign(audio, { currentSrc, currentTime, duration: solved.get(reply).duration });
  }
  return { audio, dataset, sample, play };
}

for (const [mode, tracks] of [['recorded', solved], ['phonetic', new Map()]]) {
  test(`rewinding to an earlier reply keeps its ${mode} lip sync`, async () => {
    const direct = await interview(tracks);
    const rewind = await interview(tracks);
    rewind.play('drill', '/speech/drill.mp3', 2);
    rewind.sample(0);
    direct.play('outage', '/speech/outage.mp3?mix=8', 1);
    rewind.play('outage', 'blob:https://example.org/rewound', 1);

    const times = [1, 1.25, 1.5, 1.75, 2];
    const lips = scene => times.map(time => {
      scene.audio.currentTime = time;
      const { jaw, round, tongue } = scene.sample(time * 1000);
      return { jaw, round, tongue };
    });
    const expected = lips(direct);
    assert.ok(new Set(expected.map(frame => frame.jaw)).size > 1, 'The reply must articulate');
    assert.deepEqual(lips(rewind), expected);
  });
}

test('seeking from mid-word to a student question closes the crew member’s mouth immediately', async () => {
  const scene = await interview();
  scene.play('outage', '/speech/outage.mp3', 2);
  assert.ok(scene.sample(0).jaw > 0);

  scene.audio.currentSrc = 'blob:https://example.org/question';
  scene.dataset.speaking = 'student';
  for (const time of [0.5, 1, 1.5]) {
    scene.audio.currentTime = time;
    const { jaw, tongue, mandible } = scene.sample(time * 1000);
    assert.deepEqual([jaw, tongue, mandible], [0, 0, 0], 'Student speaking at ' + time);
  }
});

test('pause holds the exact face and a paused rewind resumes on the selected reply', async () => {
  const scene = await interview();
  scene.play('drill', '/speech/drill.mp3', 2);
  const spoken = scene.sample(0);
  scene.audio.paused = true;
  delete scene.dataset.speaking;
  assert.deepEqual(scene.sample(2000), spoken, 'Pause must hold the whole pose');

  scene.play('outage', 'blob:https://example.org/earlier', 2);
  const paused = scene.sample(3000);
  assert.equal(paused.jaw, 0, 'Do not hold a vowel from a different recording');
  assert.deepEqual(scene.sample(4000), paused);
  scene.audio.paused = false;
  scene.dataset.speaking = 'stakeholder';
  const direct = await interview();
  direct.play('outage', '/speech/outage.mp3', 2);
  assert.equal(scene.sample(5000).jaw, direct.sample(0).jaw);
});
