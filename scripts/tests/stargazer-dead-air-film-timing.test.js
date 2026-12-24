// Dead Air and the opening film agree on when the air failed (design section 33): the ship jumped, arrived, and
// minutes later the fans stopped, so the failure is "the jump", never "last night" or "yesterday". The crew's drill
// was the day before, so either word may stand beside the drill or the test (wording file, section 11: "last night's
// drill", "I tested it yesterday"). The scan covers every string the board can show or say: the script's lines, the
// board's beats and answers, and the string literals of the board's modules.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { stringLiterals, studentFacingStrings } = require('./stargazer-board-strings.js');

const LAST_NIGHT = /last\s+night/i;
const WHEN = String.raw`(?:last\s+night|yesterday)`;
// "Yesterday's failure", "last night's ship": the time word owns something other than the drill or the test.
const OWNS_OTHER = new RegExp(String.raw`\b${WHEN}(?:’|')s\s+(?!drills?\b|tests?\b)\w+`, 'i');
// "What broke last night", "Yesterday the air stopped": the failure and the time word in one clause.
const FAILED_THEN = new RegExp(String.raw`\b(?:fail(?:ed|ure|s)?|broke|went wrong|air stopped)\b[^.;:?!]*\b${WHEN}\b|\b${WHEN}\b[^.;:?!]*\b(?:failure|failed|went wrong|air stopped)\b`, 'i');
const BESIDE_DRILL = /\b(drills?|tests?|tested)\b/i;
/** Whether `text` places the failure last night or yesterday; a clause that speaks of the drill or the test may. */
const placesFailureThen = text => text.split(/[.;:?!]/).some(clause => OWNS_OTHER.test(clause) || (FAILED_THEN.test(clause) && !BESIDE_DRILL.test(clause)));

test('no string Dead Air’s board shows or says puts the failure last night or yesterday: in the film it happened in the jump', async () => {
  const strings = await studentFacingStrings();
  assert.deepEqual(strings.filter(item => placesFailureThen(item.text)).map(item => `${item.file}: ${item.text.slice(0, 100)}`), []);
  // The scan reads the strings it should: the crew's drill of the day before is still there, by its name.
  assert.ok(strings.some(item => /yesterday’s drill/i.test(item.text)), 'the scan finds “yesterday’s drill”');
});

test('the failure is caught last night or yesterday, and the drill or the test may stand there', () => {
  for (const text of ['And yesterday’s failure, the program stopping?', 'We know what broke last night.', 'Last night’s ship fails.',
    'Now try it on last night’s ship.', 'Yesterday the air stopped.']) assert.ok(placesFailureThen(text), text);
  for (const text of ['Yesterday’s drill passed, and I trusted it.', 'I tested it yesterday and it worked.', 'Show me a test that would have failed yesterday.',
    'Last night’s drill passed.', 'Same as yesterday, but rougher. Yesterday I broke the gentlest thing I could think of.']) assert.ok(!placesFailureThen(text), text);
});

test('the literal scan finds a string, not a comment or a regular expression', () => {
  const source = "// last night in a comment\nconst a = /'last night'/; const b = 'In the jump it was rail A.'; /* last night */ const c = `the jump’s strip`;";
  assert.deepEqual(stringLiterals(source), ['In the jump it was rail A.', 'the jump’s strip']);
  assert.ok(stringLiterals("const label = 'Last night’s strip';").some(text => LAST_NIGHT.test(text)));
});
