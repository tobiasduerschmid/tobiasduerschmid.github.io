const { test } = require('node:test');
const assert = require('node:assert/strict');

const acting = import('../../js/voidbound/cold-plates-acting.mjs');
const dialogue = import('../../js/voidbound/cold-plates-lines.mjs');

test('Sophia and Minho see different things in the same discovery', async () => {
  const { interludes } = await import('../../js/voidbound/narrative.mjs');
  const { portraitCuts, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  function during(id, index) {
    const shot = interludes['dead-air'].find(shot => shot.id === id);
    const cut = portraitCuts(shot).find(cut => cut.indices.includes(index));
    const [,words] = openingPerformances[id+'-'+index];
    return (word, delay) => performanceAt(shot, cut, openingAudio[id].starts[index]+words[word]/100+delay);
  }
  const sophia = during('plates',3), minho = during('theories',3);
  const before = sophia('nobody',.6), joy = sophia('now',.45);
  assert.ok(before.smile < .05 && joy.smile > .4 && joy.squint > before.squint);
  const thinking = minho('catch',.2), fear = minho('flies',.4);
  assert.ok(thinking.squint > minho('webs',.4).squint+.12);
  assert.ok(fear.inner > thinking.inner+.2 && fear.squint < thinking.squint-.2);
});

// Watch one person at a word, even when somebody else is speaking.
async function watch(personLine) {
  const { actingAt } = await acting, { lines } = await dialogue;
  return (n, word, delay = 0) => {
    const { begins, at, words } = lines.find(line => line.n === n);
    const index = words.toLowerCase().replace(/[.,?!]/g,'').split(' ').indexOf(word);
    assert.ok(index >= 0, 'Missing “'+word+'” in '+words);
    return actingAt(personLine, begins+at[index]+delay);
  };
}

test('Minho loses his smile at “but” and Sophia takes in his warning before answering', async () => {
  const dad = await watch(13), sophia = await watch(14);
  assert.ok(dad(13,'seen').smile > dad(13,'build').smile+.15);
  const listening = sophia(13,'twice',.9), before = sophia(13,'think');
  assert.ok(listening.smile < before.smile-.15 && listening.inner > before.inner+.1);
  assert.ok(sophia(14,'wanted').smile > listening.smile+.2);
});

test('Sophia brightens at “library” and offers to go there with a second, smaller smile', async () => {
  const sophia = await watch(30);
  const thinking = sophia(30,'last'), idea = sophia(30,'library',.3);
  assert.ok(idea.smile > thinking.smile+.4 && idea.squint > 0);
  const offer = sophia(32,'there');
  assert.ok(offer.smile > sophia(32,'here').smile+.15 && offer.smile < idea.smile);
});

test('Minho answers with open eyes and Sophia returns his smile a moment later', async () => {
  const dad = await watch(44), sophia = await watch(43);
  const answer = dad(44,'it'), earlier = dad(43,'trap');
  assert.ok(answer.smile > earlier.smile+.12 && answer.squint > earlier.squint);
  assert.ok(answer.blink < .1, 'the lids should follow his downward gaze without a held blink');
  assert.ok(sophia(44,'it',1.15).smile > sophia(44,'it').smile+.2);
});

test('the listeners hold eye contact as the camera catches each reaction', async () => {
  const { actingAt } = await acting;
  for (const [n, from, until] of [[8,66.26,66.76],[13,99.8,100.57],[43,220,220.96]]) {
    for (let t = from; t < until; t += 1/60) {
      assert.ok(actingAt(n,t).blink < .1, 'interrupted look at '+t.toFixed(2));
    }
  }
  // Both turn back to the window. They blink on their own turns.
  const turns = [43,44].map(n => Array.from({ length:60 },(_,i) => actingAt(n,221+i/60).blink));
  for (const lids of turns) assert.ok(Math.max(...lids) > .9);
  assert.ok(turns[0].every((blink,i) => Math.min(blink, turns[1][i]) < .3));
});

test('Sophia makes one smooth turn between identifying the shell and explaining it', async () => {
  const { interludes } = await import('../../js/voidbound/narrative.mjs');
  const { portraitCuts, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const { headDegrees } = await import('../../js/voidbound/head-turn.mjs');
  const shot = interludes['dead-air'].find(shot => shot.id === 'plates');
  const cut = portraitCuts(shot).find(cut => cut.indices.includes(3));
  const start = openingAudio.plates.starts[3];
  const pose = t => performanceAt(shot,cut,start+t);
  assert.ok(headDegrees(pose(-.3),pose(.6)) > 2, 'she turns to explain');
  for (let t = -.3; t < .6; t += 1/120) {
    assert.ok(headDegrees(pose(t),pose(t+1/120))*120 < 70, 'a snap across the pause at '+t.toFixed(2));
  }
});

test('Mara admits her mistake, then Malik reacts to her retort after his own line ends', async () => {
  const mara = await watch(7), malik = await watch(8);
  assert.ok(mara(7,'wrong',.1).smile < mara(7,'look').smile-.1);
  const waiting = malik(9,'well'), reply = malik(9,'did',.35);
  assert.ok(reply.smile > waiting.smile+.15 && reply.squint > waiting.squint+.06);
});

test('Minho softens on Sophia’s name while keeping eye contact with the viewer', async () => {
  const dad = await watch(37);
  const before = dad(37,'sophia',-.3), after = dad(37,'sophia',.48);
  assert.ok(after.smile > before.smile+.12 && after.squint > before.squint+.1);
  assert.ok(Math.hypot(after.gazeX-before.gazeX, after.gazeY-before.gazeY) < .15);
});

test('a seek keeps the same expressions and hair motion through a turn', async () => {
  const { actingAt, hairLagAt } = await acting;
  const times = [[7,55.55], [14,99.61], [30,203.85], [44,218.55]];
  const sample = ([line,time]) => [actingAt(line,time), hairLagAt(line,time)];
  const forward = times.map(sample);
  assert.deepEqual(times.toReversed().map(sample), forward.toReversed());
  for (const [,lag] of forward) {
    assert.ok(lag.every(Number.isFinite) && Math.hypot(...lag) > .001);
  }
});
