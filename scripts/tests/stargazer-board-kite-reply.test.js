// Kite speaks the replies of Dead Air's phases 2 and 3 (board-kite-reply.mjs, and the acts' queue in
// dead-air-board-play.mjs): what is handed to his voice, and when. The voice is a fake that records its calls.
const assert = require('node:assert/strict');
const { test } = require('node:test');

const reply = import('../../js/voidbound/board-kite-reply.mjs');
const play = import('../../js/voidbound/exercises/dead-air-board-play.mjs');

function fakeVoice(voiced = () => true) {
  const calls = [];
  return { calls, stop: () => calls.push(['stop']), say: texts => calls.push(['say', texts]), voiced };
}
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('a reply stops what Kite was saying at once, and is said once the replay it answers has played', async () => {
  const { createReplyVoice } = await reply;
  const voice = fakeVoice();
  const heard = [];
  const replies = createReplyVoice({ voice, setting: () => 'full', onSaid: texts => heard.push(texts) });
  const replay = deferred();
  const said = replies.speak(['First.', 'Second.'], { after: replay.promise });
  await Promise.resolve();
  assert.deepEqual(voice.calls, [['stop']]);
  replay.resolve();
  assert.equal(await said, true);
  assert.deepEqual(voice.calls, [['stop'], ['say', ['First.', 'Second.']]]);
  assert.deepEqual(heard, [['First.', 'Second.']]);
});

test('a reply is said whole or not at all, and never with the guide off', async () => {
  const { createReplyVoice } = await reply;
  const voice = fakeVoice(text => text !== 'Unrecorded.');
  assert.equal(await createReplyVoice({ voice, setting: () => 'full' }).speak(['Recorded.', 'Unrecorded.']), false);
  assert.equal(await createReplyVoice({ voice, setting: () => 'off' }).speak(['Recorded.']), false);
  assert.equal(await createReplyVoice({ voice, setting: () => 'instructions' }).speak(['Recorded.']), true);
  assert.deepEqual(voice.calls.filter(call => call[0] === 'say'), [['say', ['Recorded.']]]);
});

test('a reply replaced or dropped while its replay plays is never said', async () => {
  const { createReplyVoice } = await reply;
  const voice = fakeVoice();
  const replies = createReplyVoice({ voice, setting: () => 'full' });
  const replay = deferred();
  const old = replies.speak(['Old.'], { after: replay.promise });
  const fresh = replies.speak(['New.']);
  replay.resolve();
  assert.deepEqual([await old, await fresh], [false, true]);
  const dropped = replies.speak(['Left behind.'], { after: Promise.resolve() });
  replies.drop();
  assert.equal(await dropped, false);
  assert.deepEqual(voice.calls.filter(call => call[0] === 'say'), [['say', ['New.']]]);
});

test('the acts hand over Kite’s lines of a block once it is shown, never the crew’s, and nothing when silent', async () => {
  const { createQueue } = await play;
  const handed = [];
  const ctx = { kite: { say: (texts, options) => handed.push([texts, options.after ?? null]) }, crewVoice: { stop() {} } };
  const queue = createQueue({ crew: null, faces: [] }, ctx);
  const lines = [{ speaker: 'Kite', text: 'Both deciding.' }, { speaker: 'Mara', text: 'My own idea.' }, { speaker: 'Kite', text: 'Run it.' }];
  const after = Promise.resolve('replayed');
  let done = 0;
  queue.play(lines, { after, then: () => { done += 1; } });
  assert.deepEqual(handed, [[['Both deciding.', 'Run it.'], after]]);
  assert.equal(done, 1);
  queue.play(lines, { silent: true });
  queue.play([{ speaker: 'Mara', text: 'Go on.' }]);
  assert.equal(handed.length, 1);
  // A block of crew lines alone still stops what Kite was saying when the act asks for it.
  queue.play([{ speaker: 'Malik', text: 'Captain wants us moving.' }], { always: true });
  assert.deepEqual(handed.at(-1), [[], null]);
});

/** A block with a recorded remark between two of Kite's lines, and who has spoken so far. */
async function spokenBlock({ cut = false } = {}) {
  const { createQueue } = await play;
  const { boardCrewLines, crewVoiced } = await import('../../js/voidbound/crew-clips.mjs');
  const recorded = boardCrewLines.find(line => line.speaker === 'Mara' && crewVoiced(line.text));
  const order = [];
  const ctx = {
    kite: { say: async texts => { if (texts.length) order.push(...texts); }, silent: async () => { order.push('(Kite is done)'); } },
    crewVoice: { stop() {}, say: async line => { order.push(line.text); return !cut; } },
  };
  let settle;
  const after = new Promise(resolve => { settle = resolve; });
  const queue = createQueue({ crew: null, faces: [] }, ctx);
  queue.play([{ speaker: 'Kite', text: 'First.' }, recorded, { speaker: 'Kite', text: 'Last.' }], { after });
  const said = async () => { await new Promise(resolve => setTimeout(resolve, 5)); return order; };
  return { recorded, queue, settle, said };
}

test('a block with a recorded remark is said in the order it stands in, once the replay is over', async () => {
  const { recorded, settle, said } = await spokenBlock();
  assert.deepEqual(await said(), []);
  settle();
  assert.deepEqual(await said(), ['First.', '(Kite is done)', recorded.text, 'Last.', '(Kite is done)']);
});

test('a block that is replaced before its turn is not said, and after a remark cut short nothing follows', async () => {
  const replaced = await spokenBlock();
  replaced.queue.play([{ speaker: 'Kite', text: 'Something new.' }]);
  replaced.settle();
  assert.deepEqual(await replaced.said(), ['Something new.']);
  const cut = await spokenBlock({ cut: true });
  cut.settle();
  assert.deepEqual(await cut.said(), ['First.', '(Kite is done)', cut.recorded.text]);
});

test('the reply he is saying, handed over again (the board drawn twice), goes on: it is neither stopped nor started again', async () => {
  const { createReplyVoice } = await reply;
  const voice = { ...fakeVoice(), speaking: () => true };
  const replies = createReplyVoice({ voice, setting: () => 'full' });
  assert.equal(await replies.speak(['Twelve dips.', 'What did Calibrate do?']), true);
  const before = voice.calls.length;
  assert.equal(await replies.speak(['Twelve dips.', 'What did Calibrate do?']), true);
  assert.deepEqual(voice.calls.slice(before), [], 'no stop, no second say');
  // Other lines, or the same once he has finished them, are said as before.
  assert.equal(await replies.speak(['Another.']), true);
  assert.deepEqual(voice.calls.slice(before), [['stop'], ['say', ['Another.']]]);
  voice.speaking = () => false;
  assert.equal(await replies.speak(['Another.']), true);
  assert.deepEqual(voice.calls.slice(before + 2), [['stop'], ['say', ['Another.']]]);
});
