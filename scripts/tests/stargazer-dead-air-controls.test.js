// Dead Air's phase 3 design controls under Kite's words: a line of Kite's, a task or a hint that asks for one of them
// (Move a part, the timeout dial, the readiness switch) marks that control until it is used. Which control a line asks
// for is data on the line (`control`), never found from its words at run time, so this scan walks every line.
const assert = require('node:assert/strict');
const { test } = require('node:test');

/** The words that ask for a design control, and the control each asks for. */
const NAMES = [
  { words: /\bswitch\b/i, control: 'readiness' },
  { words: /\bdial\b|\b(raise|lower|set) the timeout\b/i, control: 'timeout' },
  { words: /\bMove (a part|the)\b|\bmove it onto\b/, control: 'move' },
];
const named = text => NAMES.filter(item => item.words.test(text)).map(item => item.control);

async function kiteLines() {
  const { scriptLines } = await import('../../js/voidbound/exercises/dead-air-board-phases.mjs');
  return scriptLines().filter(line => line.speaker === 'Kite');
}

/** The lines that ask for a control without saying which, or say one they do not ask for. */
function unmarked(lines) {
  return lines.filter(line => (named(line.text).length || line.control !== undefined) && !named(line.text).includes(line.control))
    .map(line => `${line.id} (${named(line.text).join(' or ') || 'none'} / ${line.control}): ${line.text.slice(0, 80)}`);
}

test('every line of Kite’s that asks for a design control says which control it is', async () => {
  assert.deepEqual(unmarked(await kiteLines()), []);
});

test('“Flip the switch back to the warm spare” marks the readiness switch', async () => {
  const flipBack = (await kiteLines()).find(line => line.text === 'Flip the switch back to the warm spare and run your scenarios.');
  assert.equal(flipBack?.control, 'readiness');
});

test('the scan finds a line that asks for a control without its mark, or with the wrong one', () => {
  assert.equal(unmarked([{ id: 'new', text: 'Turn the dial to 6.' }]).length, 1);
  assert.equal(unmarked([{ id: 'new', text: 'Flip the switch.', control: 'timeout' }]).length, 1);
  assert.equal(unmarked([{ id: 'new', text: 'Nothing here asks for one.' }]).length, 0);
});
