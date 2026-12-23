// Dead Air's lines and the deck's instrument pages (design section 28): on a short window the board shows one
// instrument at a time, and a line of Kite's, a task or a hint that names an instrument turns the deck to it. Which
// instrument a line names is data on the line (`deck`), so this scan walks every one of them.
const assert = require('node:assert/strict');
const { test } = require('node:test');

/** The words that name an instrument of the deck, and the instrument each names. */
const NAMES = [
  { words: /\b(needles?|table|criterion)\b/i, deck: 'criterion' },
  { words: /\b(strip|timeline|on duty)\b/i, deck: 'air' },
  { words: /\bpins?\b/i, deck: 'pins' },
];
const named = text => NAMES.filter(item => item.words.test(text)).map(item => item.deck);

/** Kite's lines, the tasks and the hints of Dead Air's board: phase 1's stops, then every line of the script. */
async function kiteLines() {
  const [{ deadAirBoard }, { scriptLines }] = await Promise.all([
    import('../../js/voidbound/exercises/dead-air-board.mjs'),
    import('../../js/voidbound/exercises/dead-air-board-phases.mjs'),
  ]);
  const stops = deadAirBoard.beats.flatMap(beat => beat.stops.map(stop => ({
    id: `${beat.id}/${stop.id}`,
    // A stop whose words are filled from the runs is scanned by its source, where its words are written.
    text: [typeof stop.say === 'function' ? stop.say.toString() : stop.say, stop.todo].filter(Boolean).join(' '),
    deck: stop.deck,
  })));
  const script = scriptLines().filter(line => line.speaker === 'Kite').map(line => ({ id: line.id, text: line.text, deck: line.deck }));
  return [...stops, ...script];
}

/** The lines that name an instrument without saying which page it is, or say one they do not name. */
function unpaged(lines) {
  return lines.filter(line => named(line.text).length && !named(line.text).includes(line.deck))
    .map(line => `${line.id} (${named(line.text).join(' or ')}): ${line.text.slice(0, 80)}`);
}

test('every line of Kite’s, task and hint that names an instrument says which page of the deck it is', async () => {
  assert.deepEqual(unpaged(await kiteLines()), []);
});

test('the scan finds a new line that names an instrument without its page', () => {
  assert.equal(unpaged([{ id: 'new', text: 'Look at the strip again.' }]).length, 1);
  assert.equal(unpaged([{ id: 'new', text: 'Mara’s power pin is over.', deck: 'criterion' }]).length, 1);
  assert.equal(unpaged([{ id: 'new', text: 'Nothing here names one.' }]).length, 0);
});

test('a line’s page is one of the deck’s instruments', async () => {
  const wrong = (await kiteLines()).filter(line => line.deck !== undefined && !['criterion', 'air', 'pins'].includes(line.deck));
  assert.deepEqual(wrong.map(line => line.id), []);
});
