const { test } = require('node:test');
const assert = require('node:assert/strict');

const acting = import('../../js/voidbound/cold-plates-acting.mjs');
const dialogue = import('../../js/voidbound/cold-plates-lines.mjs');

async function during(id, index) {
  const { prologue, interludes } = await import('../../js/voidbound/narrative.mjs');
  const { portraitCuts, performanceAt } = await import('../../js/voidbound/opening-acting.mjs');
  const { openingPerformances } = await import('../../js/voidbound/speech-cues.mjs');
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const shot = [...prologue,...interludes['dead-air']].find(shot => shot.id === id);
  const cut = portraitCuts(shot).find(cut => cut.indices.includes(index));
  const [,words] = openingPerformances[id+'-'+index];
  return (word, delay = 0) => performanceAt(shot, cut, openingAudio[id].starts[index]+words[word]/100+delay);
}

test('Mara’s grin gives way to wonder at Earth before she shares the sunrise', async () => {
  const mara = await during('preface',5);
  const hello = mara('hey',.32), earth = mara('earth',.26), smile = mara('beautiful',.55);
  assert.ok(hello.asymmetry > earth.asymmetry+.16 && hello.smile > earth.smile+.2);
  assert.ok(earth.gazeY < 0 && earth.squint < hello.squint-.18);
  assert.ok(smile.smile > earth.smile+.35 && smile.squint > earth.squint+.25);
});

test('Mara listens for the fans, meets our eyes and only then smiles in relief', async () => {
  const mara = await during('still-turning',1);
  const listening = mara('still',-.7), glance = mara('still',-.23), answer = mara('still'), relief = mara('turning',.56);
  assert.ok(listening.gazeY < .4 && glance.gazeY > 1.7, 'her eyes stay on the vent until the turn');
  assert.ok(glance.turn > answer.turn+.12, 'the head follows the eyes');
  assert.ok(answer.smile < 0 && answer.blink < .1, 'eye contact before the smile');
  assert.ok(relief.smile > .4 && relief.inner < answer.inner-.15 && relief.squint > answer.squint+.15);
});

test('Malik narrows his eyes to check the second gauge and opens them at the antenna loss', async () => {
  const pilot = await during('arrival-dark',0);
  const alarm = pilot('exit'), checking = pilot('lost',-.31), loss = pilot('antenna',.3);
  assert.ok(checking.squint > alarm.squint+.25 && checking.squint > loss.squint+.2,
    'the alarm stays frozen on his face while he reads');
  assert.ok(loss.inner > checking.inner+.12 && loss.smile < 0, 'his concern returns on “antenna”');
});

test('Malik looks up and registers the unfamiliar sight in the pause before “something”', async () => {
  const pilot = await during('arrival-dark',2);
  const orbit = pilot('kilometres'), glance = pilot('above'), sight = pilot('something',-.15);
  assert.ok(glance.gazeY < orbit.gazeY-.5 && glance.nod > sight.nod+.14, 'the eyes lead his chin');
  assert.ok(sight.inner > orbit.inner+.23 && sight.squint < orbit.squint-.16 && sight.blink < .1);
});

test('Malik’s reassuring smile fades when he thinks about the twelve years to home', async () => {
  const pilot = await during('far-from-home',1);
  const promise = pilot('them',.22), distance = pilot('years');
  assert.ok(promise.smile > .2 && distance.smile < 0, 'the promise and its cost read differently');
  assert.ok(distance.inner > promise.inner+.12 && distance.gazeX > promise.gazeX+.45);
});

test('Malik glances down at his readings before his head follows and then checks the identical plates', async () => {
  const pilot = await during('plates',1);
  const captain = pilot("i'm",-.36), glance = pilot("i'm",-.1), reading = pilot('reading',.12);
  assert.ok(glance.gazeY > captain.gazeY+.32 && glance.turn < reading.turn-.17, 'his eyes reach the display first');
  const multitude = pilot('thousands'), identical = pilot('identical',.44), meaning = pilot('nature',.4);
  assert.ok(identical.squint > multitude.squint+.18 && identical.squint > meaning.squint+.22);
});

test('Sophia and Minho see different things in the same discovery', async () => {
  const sophia = await during('plates',3), minho = await during('theories',3);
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

test('Sophia blinks as she turns to the window, after hearing her father', async () => {
  const { actingAt } = await acting;
  const sophia = time => actingAt(30,time);
  assert.ok(sophia(202.06).blink > .9, 'the blink before the discovery remains');
  for (let t = 205.2; t < 206; t += 1/60) {
    assert.ok(sophia(t).blink < .1 && sophia(t).gazeX < 0, 'lost the listener at '+t.toFixed(2));
  }
  assert.ok(sophia(206.31).blink > .9);
  const dad = actingAt(31,207);
  assert.ok(sophia(207).gazeX > .5 && dad.gazeX > .4, 'both look towards the window');
  assert.ok(sophia(207).gazeY < 0 && dad.gazeY > 0, 'the window is between their eye levels');
});

test('Sophia’s smile reaches her eyes as the lens returns to her and eases as she turns away', async () => {
  const { actingAt } = await acting;
  const [listening, smiling, turning] = [220.18,220.82,221.75].map(time => actingAt(43,time));
  assert.ok(smiling.smile > listening.smile+.18 && smiling.squint > listening.squint+.15);
  assert.ok(turning.smile < smiling.smile-.12 && turning.squint < smiling.squint-.1);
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

test('Malik looks from Mara to the star and back before his smile reaches his eyes', async () => {
  const pilot = await watch(8);
  const start = pilot(8,'you'), star = pilot(8,'star',.18), back = pilot(8,'bubbles');
  assert.ok(start.gazeX < 0 && star.gazeX > .3 && star.gazeY < 0 && back.gazeX < 0);
  const smile = pilot(9,'did'), eyes = pilot(9,'did',.52);
  assert.ok(smile.smile > pilot(9,'well').smile+.1 && eyes.squint > smile.squint+.1);
  assert.ok(smile.blink < .1 && eyes.blink < .1);
});

test('Malik shares his relief with the crew and keeps their gaze through “hope for us”', async () => {
  const pilot = await watch(12);
  const concern = pilot(12,'destroying',.32), hope = pilot(12,'gives',.05);
  assert.ok(hope.smile > concern.smile+.2 && hope.blink < .1);
  assert.ok(hope.gazeX < 0 && hope.gazeY > concern.gazeY+.2);
  const end = pilot(12,'us',.1);
  assert.ok(end.gazeX < 0 && end.blink < .1 && end.smile > concern.smile+.1);
});

test('Malik checks the instruments and looks back up for “dark” and the end of the countdown', async () => {
  const crater = await watch(22), count = await watch(24);
  for (const [before, down, up] of [
    [crater(22,'crater'), crater(22,'always'), crater(22,'dark')],
    [count(24,'three'), count(24,'two',.22), count(24,'one',.08)],
  ]) {
    assert.ok(down.gazeY > before.gazeY+.3 && down.gazeY > up.gazeY+.3);
    assert.ok(up.blink < .1 && up.gazeY < 0);
  }
});

test('Mara turns to Malik and tries to keep a straight face until “soap bubbles”', async () => {
  const mara = await watch(7);
  const before = mara(8,'you'), objection = mara(8,'wrap'), smirk = mara(8,'soap',.23), grin = mara(8,'bubbles',.32);
  assert.ok(before.gazeX > .3 && objection.gazeX < 0 && objection.tilt > before.tilt+.18);
  assert.ok(smirk.asymmetry > objection.asymmetry+.2 && smirk.smile < grin.smile-.25);
  assert.ok(grin.blink < .1 && grin.squint > smirk.squint+.1 && grin.jaw < .08);
});

test('Mara acknowledges Sophia’s “nearly all?” before checking the exception', async () => {
  const mara = await watch(17);
  const ray = mara(17,'back'), question = mara(18,'nearly',.58), nod = mara(18,'them'), reading = mara(19,'few');
  assert.ok(ray.gazeX > .3 && question.gazeX < 0 && question.tilt < ray.tilt-.1);
  assert.ok(nod.nod > question.nod+.1 && nod.asymmetry < question.asymmetry-.15);
  assert.ok(reading.gazeY > nod.gazeY+.12 && reading.smile < nod.smile-.2);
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
