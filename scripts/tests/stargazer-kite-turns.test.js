// Kite's turns (kite-turns.mjs, used by kite-voice.mjs and board-kite-reply.mjs): lines handed to him while he speaks
// wait behind what he is saying; only a press of the student's cuts him off, never a board drawn again (round 9: two
// lines cut at 0.0 and 0.3 s, seven never said, in exercise 2's every-line test).
const assert = require('node:assert/strict');
const { test } = require('node:test');

const turns = import('../../js/voidbound/kite-turns.mjs');
const reply = import('../../js/voidbound/board-kite-reply.mjs');

function installVoiceBrowser(t) {
  let playing;
  class Audio extends EventTarget {
    ownerDocument = { defaultView: window };
    paused = true;
    async play() { this.paused = false; playing = this; }
    pause() { this.paused = true; }
  }
  // The voice checks for a prior press at import, when the score also subscribes to page events.
  const browser = {
    navigator: { userActivation: { hasBeenActive: true } },
    document: new EventTarget(), window: new EventTarget(), Audio,
  };
  for (const [name, value] of Object.entries(browser)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else delete globalThis[name];
    });
  }
  return () => playing.dispatchEvent(new Event('ended'));
}

async function heldReply(t, on = () => true) {
  let voice;
  t.after(() => voice?.dispose());
  const finishClip = installVoiceBrowser(t);
  const { createKiteVoice } = await import('../../js/voidbound/kite-voice.mjs?after-press');
  const { voiceStarts } = await import('../../js/voidbound/sound.mjs');
  const { lineOf } = await import('../../js/voidbound/exercises/new-instrument-board-script.mjs');
  let quiet = true;
  voice = createKiteVoice({ on, quiet: () => quiet });
  voice.say(lineOf('u-cal-repaired').text);
  return {
    voice, voiceStarts, finishClip,
    giveKiteTheFloor() { quiet = false; voiceStarts.dispatchEvent(new Event('end')); },
  };
}

test('Kite stays busy while the student is still saying the wrong answer', async t => {
  const { voice, giveKiteTheFloor } = await heldReply(t);
  assert.equal(voice.speaking(), false, 'Kite lets the student finish');
  assert.equal(voice.saying(), true, 'his reply still has to be heard');
  const silent = voice.silent();
  voice.stop();
  assert.equal(voice.saying(), false, 'stopping releases the held reply');
  await silent;
  giveKiteTheFloor();
  assert.equal(voice.saying(), false, 'the stopped reply never resumes');
});

test('the crew wait for Kite’s held reply to finish even after he starts speaking', async t => {
  const { voice, giveKiteTheFloor, finishClip } = await heldReply(t);
  const silent = voice.silent();
  giveKiteTheFloor();
  assert.equal(voice.speaking(), true);
  assert.equal(await Promise.race([silent, 'waiting']), 'waiting', 'the crew would cut off the reply');
  finishClip();
  await silent;
  assert.equal(voice.saying(), false);
});

test('another speaker taking a turn keeps Kite’s reply and its listeners waiting', async t => {
  const { voice, voiceStarts, giveKiteTheFloor, finishClip } = await heldReply(t);
  const silent = voice.silent();
  voiceStarts.dispatchEvent(new Event('start'));
  assert.equal(await Promise.race([silent, 'waiting']), 'waiting', 'another speaker cannot finish Kite’s turn');
  giveKiteTheFloor();
  assert.equal(voice.speaking(), true);
  finishClip();
  await silent;
});

test('turning Kite off before his turn lets the crew continue without playing his reply', async t => {
  let on = true;
  const { voice, giveKiteTheFloor } = await heldReply(t, () => on);
  const silent = voice.silent();
  on = false;
  giveKiteTheFloor();
  assert.equal(voice.saying(), false);
  await silent;
});

test('only a press since Kite started his held reply counts as an interruption', async t => {
  const { voice, giveKiteTheFloor } = await heldReply(t);
  document.dispatchEvent(new Event('pointerdown'));
  giveKiteTheFloor();
  assert.equal(voice.interrupted(), false, 'the earlier press belongs to the previous speaker');
  document.dispatchEvent(new Event('pointerdown'));
  assert.equal(voice.interrupted(), true, 'a new answer can now replace the reply');
});

test('lines handed over while Kite speaks, with no press since, are said after his; after a press they replace his', async () => {
  const { createTurns } = await turns;
  const kite = createTurns();
  assert.equal(kite.next(['First.']), 'replace', 'nothing on: he says it');
  assert.equal(kite.next(['Then this.'], { busy: true }), 'append', 'a redraw while he speaks: after his line');
  assert.equal(kite.next(['First.'], { busy: true, same: true }), 'keep', 'the very lines again: he goes on');
  kite.press();
  assert.equal(kite.interrupted(), true);
  assert.equal(kite.next(['The answer.'], { busy: true }), 'replace', 'the student pressed: the new lines at once');
  assert.equal(kite.interrupted(), false);
  assert.equal(kite.next(['Hear again.'], { busy: true, asked: true }), 'replace', 'asked for by the student');
  assert.equal(kite.next([], { busy: true }), 'keep', 'nothing to say stops nothing');
});

test('a reply handed over while Kite speaks, with no press since, does not stop him', async () => {
  const { createReplyVoice } = await reply;
  const calls = [];
  let pressed = false;
  const voice = { stop: () => calls.push('stop'), say: texts => calls.push(['say', texts]), voiced: () => true, interrupted: () => pressed };
  const replies = createReplyVoice({ voice, setting: () => 'full' });
  await replies.speak(['Redrawn.']);
  await replies.speak([]);
  assert.deepEqual(calls, [['say', ['Redrawn.']]], 'no stop without a press, not even for a block with nothing to say');
  pressed = true;
  await replies.speak(['After a press.']);
  assert.deepEqual(calls.slice(1), ['stop', ['say', ['After a press.']]]);
});

test('replies handed over with no press between them are said in order, and leaving a stop drops only those from before the last press', async () => {
  const { createReplyVoice } = await reply;
  const said = [];
  let presses = 1;
  const voice = { stop: () => said.push('stop'), say: texts => said.push(texts[0]), voiced: () => true, interrupted: () => false, presses: () => presses };
  const replies = createReplyVoice({ voice, setting: () => 'full' });
  let replayed;
  const replay = new Promise(resolve => { replayed = resolve; });
  const first = replies.speak(['After the replay.'], { after: replay });
  const second = replies.speak(['Drawn again.']);
  // The board moves to its next stop on the same press: the replies of that press stay.
  replies.drop();
  replayed();
  assert.deepEqual([await first, await second], [true, true]);
  assert.deepEqual(said, ['After the replay.', 'Drawn again.']);
  const stale = replies.speak(['From before.'], { after: new Promise(() => {}) });
  presses = 2;
  replies.drop();
  assert.equal(await Promise.race([stale, new Promise(resolve => setTimeout(() => resolve('waiting'), 20))]), 'waiting');
});

test('two replies from one press: the second follows the first instead of dropping it', async () => {
  const { createReplyVoice } = await reply;
  const { createTurns } = await turns;
  const kite = createTurns();
  const said = [];
  const voice = { stop: () => said.push('stop'), say: texts => said.push(texts[0]), voiced: () => true,
    interrupted: () => kite.interrupted(), presses: () => kite.presses(), begin: () => kite.begin() };
  const replies = createReplyVoice({ voice, setting: () => 'full' });
  kite.press();
  const first = replies.speak(['The answer.']);
  const again = replies.speak(['The board drawn again.']);
  assert.deepEqual([await first, await again], [true, true]);
  assert.deepEqual(said, ['stop', 'The answer.', 'The board drawn again.']);
});
