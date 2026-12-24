'use strict';

// The student's SE Gym hero in Stargazer's conversations (js/voidbound/hero/): who gets a picture, and what its face
// does. The heroes are judged by the Gym's own code, on a storage of the test's.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const at = file => import('../../js/voidbound/hero/' + file);

const KEY = 'se-gym-hero-avatar';
const gymSource = readFileSync(path.join(__dirname, '../../js/se-gym-hero-avatar.js'), 'utf8');

/** The Gym's hero code and the storage it reads, holding `saved` (text, or a hero to save as the Gym does). */
function gymWith(saved) {
  const stored = new Map();
  const storage = {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem: key => stored.delete(key),
  };
  const context = { document: { readyState: 'loading', addEventListener() {} }, window: { addEventListener() {} }, localStorage: storage };
  vm.runInNewContext(gymSource, context, { filename: 'se-gym-hero-avatar.js' });
  const gym = context.window.HeroAvatar;
  if (typeof saved === 'string') storage.setItem(KEY, saved);
  else if (saved) gym.saveAvatar(saved(gym));
  return { gym, storage };
}
const theDefault = gym => JSON.parse(JSON.stringify(gym.DEFAULTS));
const changed = change => gym => { const hero = theDefault(gym); change(hero); return hero; };

/** Whether the student's own hero is shown, and whether its renderer is asked for at all. */
async function shown(saved) {
  const { mayBeOwnPerson, ownPerson } = await at('own-person.mjs');
  const { gym, storage } = gymWith(saved);
  return { asks: mayBeOwnPerson(storage), hero: ownPerson(gym) };
}

test('a person the student changed is shown, whatever the one change is', async () => {
  const changes = {
    hair: hero => { hero.appearance.hairStyle = 'locs'; },
    skin: hero => { hero.appearance.skin = '#512d22'; },
    'separate eyebrow colour': hero => { hero.appearance.eyebrowColor = '#d8b074'; },
    'hearing aids': hero => { hero.outfit.accessories = ['hearing-aids']; },
    body: hero => { hero.body.type = 'athletic'; },
    suit: hero => { hero.outfit.suit = '#bd2a2a'; },
    emblem: hero => { hero.outfit.emblem = '🚀'; },
    'fine tuning': hero => { hero.fineTune.nose.width = 1; },
  };
  for (const [what, change] of Object.entries(changes)) {
    const { asks, hero } = await shown(changed(change));
    assert.equal(asks, true, what);
    assert.equal(hero?.kind, 'human', what);
  }
});

test('the Bruin and the Prof are not shown, and nothing is downloaded for them', async () => {
  for (const kind of ['bruin', 'tobias']) {
    const { asks, hero } = await shown(changed(own => { own.kind = kind; own.appearance.hairStyle = 'locs'; }));
    assert.equal(asks, false, kind);
    assert.equal(hero, null, kind);
  }
});

test('the default person is not shown, also as the Gym’s form saves it, with its colours in small letters', async () => {
  assert.equal((await shown(theDefault)).hero, null);
  const { gym } = gymWith(null);
  const lowered = JSON.stringify(theDefault(gym)).replace(/#[0-9a-f]{6}/gi, colour => colour.toLowerCase());
  assert.equal((await shown(lowered)).hero, null);
});

test('without a hero that can be read, nothing is shown and nothing is downloaded', async () => {
  for (const saved of [null, '', '{"kind":']) {
    const { asks, hero } = await shown(saved);
    assert.equal(asks, false, String(saved));
    assert.equal(hero, null, String(saved));
  }
  const { mayBeOwnPerson } = await at('own-person.mjs');
  assert.equal(mayBeOwnPerson({ getItem() { throw new Error('storage is blocked'); } }), false);
});

test('a hero saved before the Gym had kinds is a person', async () => {
  const { gym } = gymWith(null);
  const old = theDefault(gym);
  delete old.kind;
  old.appearance.hairStyle = 'afro';
  const { asks, hero } = await shown(JSON.stringify(old));
  assert.equal(asks, true);
  assert.equal(hero.appearance.hairStyle, 'afro');
});

// ---------------------------------------------------------------- The mouth and the recording

const RATE = 8000;
/** A tone of `seconds` at `level`, as decoded samples. */
const tone = (seconds, level) => Float32Array.from({ length: seconds * RATE }, (_, i) => level * Math.sin(i * .5));
const joined = (...parts) => Float32Array.from(parts.flatMap(part => [...part]));

test('loudness follows a recording: none in its pauses, full in its loud part, less in a soft one', async () => {
  const { loudness } = await at('loudness.mjs');
  const level = loudness(joined(tone(.5, 0), tone(.5, .4), tone(.5, .05), tone(.5, 0)), RATE);
  assert.equal(level(.25), 0);
  assert.ok(level(.75) > .9, String(level(.75)));
  assert.ok(level(1.25) > .05 && level(1.25) < level(.75) / 2, String(level(1.25)));
  assert.equal(level(1.75), 0);
  assert.equal(level(60), 0);
});

test('a quiet recording opens the mouth as far as a loud one, and a silent one not at all', async () => {
  const { loudness } = await at('loudness.mjs');
  assert.ok(Math.abs(loudness(tone(1, .02), RATE)(.5) - loudness(tone(1, .8), RATE)(.5)) < .01);
  assert.equal(loudness(new Float32Array(RATE), RATE)(.5), 0);
});

/** The acting after `seconds` of the same situation, at thirty pictures a second. */
function after(act, seconds, situation) {
  let pose;
  for (let i = 0; i < seconds * 30; i++) pose = act(1 / 30, situation);
  return pose;
}
const quiet = { level: null, crewSpeaks: false };

test('the mouth is the hero’s own until they speak, opens with the recording, and is their own again afterwards', async () => {
  const { createActing } = await at('acting.mjs');
  const act = createActing();
  assert.equal(after(act, 1, quiet).sing, 0);
  const soft = after(act, .5, { level: .2, crewSpeaks: false }).sing;
  const loud = after(act, .5, { level: 1, crewSpeaks: false }).sing;
  const pause = after(act, .5, { level: 0, crewSpeaks: false }).sing;
  assert.ok(loud > soft && soft > pause, `${loud} ${soft} ${pause}`);
  assert.ok(pause > 0, 'in a pause the lips stay parted, so the smile does not flash up between two words');
  assert.equal(act(1 / 30, quiet).sing, 0, 'their own mouth is back at once, never two mouths over each other');
  assert.ok(act(1 / 30, { level: 0, crewSpeaks: false }).sing >= pause, 'the speaking mouth is whole from the first picture on');
});

test('the lips are narrower on a soft syllable than on a loud one', async () => {
  const { createActing } = await at('acting.mjs');
  const act = createActing();
  const soft = after(act, .5, { level: .2, crewSpeaks: false }).hush;
  assert.ok(soft > after(act, .5, { level: 1, crewSpeaks: false }).hush);
});

test('the hero looks at the crew, to the middle of the screen, while they speak, and at the student otherwise', async () => {
  const { createActing } = await at('acting.mjs');
  const act = createActing();
  const alone = after(act, 1, quiet);
  assert.ok(Math.abs(alone.look) < .05 && Math.abs(alone.turn) < .05);
  const listening = after(act, 1.5, { level: null, crewSpeaks: true });
  assert.ok(listening.look < -.3 && listening.turn < -.2, JSON.stringify(listening));
  const back = after(act, 2, quiet);
  assert.ok(Math.abs(back.look) < .05 && Math.abs(back.turn) < .05, JSON.stringify(back));
});

test('a turn is a movement, not a jump: the eyes go first and the head follows', async () => {
  const { createActing } = await at('acting.mjs');
  const act = createActing();
  after(act, 1, quiet);
  const listens = { level: null, crewSpeaks: true };
  const first = act(1 / 30, listens);
  const then = after(act, .1, listens);
  const end = after(act, 2, listens);
  assert.ok(first.look > end.look / 2, 'the eyes take more than one picture');
  assert.ok(then.look / end.look > then.turn / end.turn, 'the eyes are ahead of the head');
});
