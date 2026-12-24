// Dead Air's vocabulary after the wording pass of 23 December (docs/stargazer-exercise-1-reworded-lines.md, sections
// 13 to 18): the table the student builds is "your scenarios", never a criterion; "limit" is only the number of ticks,
// never one of Mara's pins (a technical constraint); the captain's four ticks are a need, never a "wish"; "error" is
// only the state between a fault and a failure, said in the three places that define or use it; and every line that
// says what a requirement or a scenario demands of the ship says "shall". Each rule scans every string the board can
// show or say (stargazer-board-strings.js), so a later line that breaks it fails here.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { studentFacingStrings } = require('./stargazer-board-strings.js');

// A string the student reads: a sentence or a label with a capital, not an id, a CSS class or a key ('criterion').
const readable = text => /\s/.test(text.trim()) || /^[A-Z]/.test(text);
const CREW = new Set(['Captain', 'Mara', 'Malik']);
const listed = items => items.map(item => `${item.file}: ${item.text.slice(0, 110)}`);

// The ledgers describe the student's walk to the tests; they are not on screen.
const onScreen = item => !/-ledger\.mjs$/.test(item.file);
// A template literal's expressions are code: only the words around them are read.
const words = item => ({ ...item, text: item.text.replace(/\$\{[^}]*\}/g, '{…}') });
async function readableStrings() {
  return (await studentFacingStrings()).filter(onScreen).map(words).filter(item => readable(item.text));
}
async function lines() {
  const { scriptLines } = await import('../../js/voidbound/exercises/dead-air-board-phases.mjs');
  return scriptLines();
}

test('no string the board shows or says calls the student’s table a criterion, or its phase Criteria', async () => {
  const found = (await readableStrings()).filter(item => /criteri(on|a)/i.test(item.text));
  assert.deepEqual(listed(found), []);
});

test('“limit” is the ticks of the student’s scenarios, never one of Mara’s pins, outside her own voice', async () => {
  const crewTexts = new Set((await lines()).filter(item => CREW.has(item.speaker)).map(item => item.text));
  const pinAsLimit = /\b(Mara’s|her|the crew’s) (own )?limits?\b|\blimits? the crew\b|^Limit$/i;
  const found = (await readableStrings()).filter(item => !crewTexts.has(item.text) && pinAsLimit.test(item.text));
  assert.deepEqual(listed(found), []);
});

test('the captain’s four ticks are a need: no line or label calls them a wish', async () => {
  const found = (await readableStrings()).filter(item => /\bwish(es)?\b/i.test(item.text));
  assert.deepEqual(listed(found), []);
});

test('“error” is said only where the chain of fault, error and failure is defined or used', async () => {
  const { deadAirBoard } = await import('../../js/voidbound/exercises/dead-air-board.mjs');
  const said = Object.fromEntries((await lines()).map(item => [item.id, item.text]));
  const followUp = deadAirBoard.kite.followUps.failure;
  const allowed = new Set([said['crit-measure'], said['d-tactics'], followUp.question, followUp.answer]);
  const found = (await readableStrings()).filter(item => /\berrors?\b/i.test(item.text));
  assert.deepEqual(listed(found.filter(item => !allowed.has(item.text))), []);
  // The scan reads the strings it should: each allowed line is among them.
  for (const text of allowed) assert.ok(found.some(item => item.text === text), text);
});

test('every line that says what a requirement or a scenario demands of the ship says “shall”', async () => {
  const said = Object.fromEntries((await lines()).map(item => [item.id, item.text]));
  const { NOTES } = await import('../../js/voidbound/exercises/dead-air-board-words.mjs');
  const { cards } = await import('../../js/voidbound/handbook-cards.mjs');
  const requirementLines = ['sort-requirement-1', 'sort-requirement-2', 'crit-intro', 'd-scenario-3', 'rec-criterion', 'rec-criterion-crew'];
  for (const id of requirementLines) assert.match(said[id], /\bshall\b/, id);
  assert.match(NOTES.skippedRequirements, /\bshall\b/);
  assert.match(cards.find(card => card.id === 'requirement').definition, /\bshall\b/);
  // The sentence above the table, as the board writes it.
  const sources = await studentFacingStrings();
  assert.ok(sources.some(item => item.text === 'The fans shall never wait more than ${limit} for a command.'), 'the sentence above the table');
  // None of them states the demand with "must", "has to" or "needs to" instead.
  for (const id of requirementLines) assert.doesNotMatch(said[id], /\b(must|has to|needs to)\b/, id);
});

test('“Is a late message a fault?” is offered in Design only once the stall is a condition of the scenarios', async () => {
  const { deadAirBoard } = await import('../../js/voidbound/exercises/dead-air-board.mjs');
  const { followUpsAt } = await import('../../js/voidbound/board-model.mjs');
  const followUp = deadAirBoard.kite.followUps['late-message'];
  const design = deadAirBoard.beats.find(beat => beat.id === 'design');
  assert.ok(followUpsAt(design, design.stops[0]).includes('late-message'));
  assert.equal(followUp.when({}), false);
  assert.equal(followUp.when({ design: { history: { events: [{ kind: 'run' }] } } }), false);
  assert.equal(followUp.when({ design: { history: { events: [{ kind: 'run' }, { kind: 'condition-added' }] } } }), true);
  // Its answer is the book's: a late message is a timing fault, and here it is the condition the next fault meets.
  assert.deepEqual(followUp.answer, ['Architects count it as one: a timing fault.', 'Here it sets the scene: your scenarios ask what the next fault does to a ship in that state.']);
});
