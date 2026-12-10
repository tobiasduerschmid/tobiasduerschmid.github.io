// The pace at which the guided tour fills in a Studio form (tour-form-timing.mjs, tour-form.mjs): one action at a
// time, slow enough to follow, scaled with the tour's speed, and its estimate on the tour's timeline.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const timing = () => import('../../js/architecture-studio/tour-form-timing.mjs');
const form = () => import('../../js/architecture-studio/tour-form.mjs');

test('a value without spaces is typed one character at a time, at about 13 characters a second', async () => {
  const { typingPieces, charactersPerSecond } = await timing();
  const { pieces, everyMs } = typingPieces('Orders');
  assert.deepEqual(pieces, ['O', 'Or', 'Ord', 'Orde', 'Order', 'Orders']);
  assert.equal(everyMs, 1000 / charactersPerSecond);
  assert.ok(charactersPerSecond >= 12 && charactersPerSecond <= 14);
});

test('a sentence is typed one character at a time at the same rate, and no field takes longer than the cap', async () => {
  const { typingPieces, charactersPerSecond, longestTypingMs } = await timing();
  const short = typingPieces('places an order');
  assert.deepEqual(short.pieces.slice(0, 3), ['p', 'pl', 'pla']);
  assert.equal(short.pieces.length, 15);
  assert.equal(short.pieces.at(-1), 'places an order');
  assert.ok(Math.abs(short.pieces.length * short.everyMs - 15 * 1000 / charactersPerSecond) < 1e-9);
  const long = typingPieces("Takes a customer's order and sees it through checkout, every step of the way");
  assert.equal(long.pieces.at(-1), "Takes a customer's order and sees it through checkout, every step of the way");
  assert.ok(Math.abs(long.pieces.length * long.everyMs - longestTypingMs) < 1e-9, 'capped');
  assert.equal(longestTypingMs, 3500);
});

test('under reduced motion a value is set at once', async () => {
  const { typingPieces } = await timing();
  assert.deepEqual(typingPieces('Orders', { instant: true }), { pieces: ['Orders'], everyMs: 0 });
});

// Worked examples, in seconds, of how long the tour takes over a form (W3 counts on these).
const near = (actual, seconds) => assert.ok(Math.abs(actual - seconds * 1000) < 1, `${actual} ms, not ${seconds} s`);

test('a form opened, its six-letter name typed and saved takes about 3.96 seconds', async () => {
  const { formFillMs } = await timing();
  // Look 0.8 + press 0.6; look 0.8 + "Orders" 6 / 13 s + hold 0.5; save's look 0.8.
  near(formFillMs({ open: { control: '+ Add' }, fill: [{ field: 'Name', text: 'Orders' }], submit: { control: 'Save' } }), 3.9615);
});

test('a choice takes 1.4 seconds, a press 1.4, a look 0.8, and a long sentence is capped at 3.5 seconds of typing', async () => {
  const { formFillMs } = await timing();
  near(formFillMs({ fill: [{ field: 'Mode', choose: 'Queued' }] }), 1.4);
  near(formFillMs({ fill: [{ press: 'Ports' }] }), 1.4);
  near(formFillMs({ fill: [{ look: 'Stimulus workload' }] }), 0.8);
  near(formFillMs({ fill: [{ field: 'Purpose', text: "Takes a customer's order and sees it through checkout, every step of the way" }] }), 4.8);
  near(formFillMs({ fill: [{ field: 'Name', text: 'Orders' }] }, { instant: true }), 1.3);
});

test('a fill entry with its own words starts on them, or when the entry before it has ended if that is later', async () => {
  const { formSchedule } = await timing();
  const by = { fill: [{ field: 'Name', text: 'Orders', at: 'x' }, { field: 'Mode', choose: 'Queued', at: 'y' }] };
  // On time: words at 2 s and 6 s, each after the entry before has ended.
  const onTime = formSchedule(by, { anchors: [2000, 6000] });
  near(onTime.entries[0], 2);
  near(onTime.entries[1], 6);
  near(onTime.end, 7.4);
  // Pushed back: the second entry's words come at 2.5 s, while the name is still typed (until 3.76 s).
  const pushed = formSchedule(by, { anchors: [2000, 2500] });
  near(pushed.entries[1], 2 + 0.8 + 6 / 13 + 0.5);
  // From a later start, without words, entries follow one another.
  near(formSchedule(by, { start: 1000 }).entries[1], 1 + 1.7615);
});

/**
 * A form on a fake page: a button that opens it, a text field and a save button. `wait(ms)` moves its clock, so the
 * times the field's value changes are recorded. (How the tour's speed scales these waits is the player's: its test
 * plays a form at 1.5×.)
 */
function fakeForm() {
  let now = 0;
  const log = [];
  const formElement = { isConnected: true, querySelectorAll: () => [], contains: () => false };
  const control = (props) => ({ isConnected: true, form: formElement, matches: () => false, getAttribute: () => null,
    dispatchEvent: () => true, click() {}, ...props });
  const field = control({});
  let value = '';
  Object.defineProperty(field, 'value', { get: () => value, set: next => { value = next; log.push([now, next]); } });
  const opener = control({ click() { log.push([now, 'open']); } });
  const save = control({ click() { log.push([now, 'save']); formElement.isConnected = false; } });
  const document = { activeElement: null, addEventListener() {}, removeEventListener() {} };
  const targets = { '+ Add': opener, Title: field, Save: save };
  return {
    log,
    options: {
      document,
      find: target => targets[target.control ?? target.field] ?? null,
      act: action => action(),
      wait: async ms => { now += ms; },
      ring: () => {},
      refocus: () => {},
    },
  };
}

test('a form is filled in one action at a time at the pace of its constants', async () => {
  const { fillTourForm } = await form();
  const t = await timing();
  const { log, options } = fakeForm();
  const by = { open: { control: '+ Add' }, fill: [{ field: 'Title', text: 'FR' }], submit: { control: 'Save' } };
  assert.equal(await fillTourForm(by, options), null);
  const char = 1000 / t.charactersPerSecond;
  const opened = t.lookBeforeMs;
  const first = opened + t.afterOpenMs + t.lookBeforeMs + char;
  assert.deepEqual(log.map(([time, what]) => [Math.round(time), what]), [
    [Math.round(opened), 'open'],
    [Math.round(first), 'F'],
    [Math.round(first + char), 'FR'],
    [Math.round(first + char + t.afterFieldMs + t.lookBeforeMs), 'save'],
  ]);
  assert.ok(Math.abs(log.at(-1)[0] - t.formFillMs(by)) < 1e-6, 'the estimate is the time it takes');
});

test('under reduced motion the text is set at once and the holds stay', async () => {
  const { fillTourForm } = await form();
  const t = await timing();
  const { log, options } = fakeForm();
  const by = { open: { control: '+ Add' }, fill: [{ field: 'Title', text: 'Orders' }], submit: { control: 'Save' } };
  await fillTourForm(by, { ...options, instant: true });
  assert.deepEqual(log.map(([, what]) => what), ['open', 'Orders', 'save']);
  assert.equal(log.at(-1)[0], t.formFillMs(by, { instant: true }));
});

test('the schedule says when each entry ends as well as when it starts', async () => {
  const { formSchedule } = await timing();
  const placed = formSchedule({ fill: [{ field: 'Name', text: 'Orders' }, { press: 'Ports' }] }, { start: 1000 });
  near(placed.entries[0], 1);
  near(placed.ends[0], 1 + 1.7615);
  near(placed.ends[1], 1 + 1.7615 + 1.4);
});

test('a form resumed inside a field goes on typing from the character it had reached', async () => {
  const { fillTourForm } = await form();
  const t = await timing();
  const { log, options } = fakeForm();
  const by = { open: { control: '+ Add' }, fill: [{ field: 'Title', text: 'Orders' }], submit: { control: 'Save' } };
  // 2.5 characters into the typing: "Or" is there, "Ord" comes half a character later.
  const char = 1000 / t.charactersPerSecond;
  assert.equal(await fillTourForm(by, { ...options, resume: 0, into: t.lookBeforeMs + 2.5 * char }), null);
  assert.deepEqual(log.map(([, what]) => what), ['open', 'Or', 'Ord', 'Orde', 'Order', 'Orders', 'save']);
  assert.ok(Math.abs(log[2][0] - 0.5 * char) < 1e-6, 'the next character comes when it would have');
});

test('a form resumed between entries rings the one before again, as it was when the narration reached it', async () => {
  const { fillTourForm } = await form();
  const rings = [];
  const { options } = fakeForm();
  const by = { fill: [{ look: 'Title' }, { field: 'Title', text: 'X' }], submit: { control: 'Save' } };
  await fillTourForm(by, { ...options, find: target => options.find(target.named ? { field: target.named } : target),
    resume: 1, ring: target => rings.push(target) });
  assert.deepEqual(rings[0], { named: 'Title' }, 'the look, still up, is ringed at once');
});

test('a form resumed inside its opener\'s look rings the opener and presses it when the look ends', async () => {
  const { fillTourForm } = await form();
  const t = await timing();
  const rings = [];
  const { log, options } = fakeForm();
  const by = { open: { control: '+ Add' }, fill: [{ field: 'Title', text: 'X' }], submit: { control: 'Save' } };
  await fillTourForm(by, { ...options, resume: 0, since: 300, ring: target => rings.push(target) });
  assert.deepEqual(rings[0], { control: '+ Add' });
  assert.equal(log[0][1], 'open');
  assert.ok(Math.abs(log[0][0] - (t.lookBeforeMs - 300)) < 1e-6, 'pressed when its look would have ended');
});
