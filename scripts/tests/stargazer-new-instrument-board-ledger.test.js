// Exercise 2 on one board: the script walked against the student's ledger on every path (AGENTS.md, "Games and
// exercises"), the word rules, the length the review asked for, and that every line is played, generated into the
// readable script, and listed for recording.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const ledgerModule = import('../../js/voidbound/exercises/new-instrument-board-ledger.mjs');
const studentLedger = import('../../js/voidbound/student-ledger.mjs');
const script = import('../../js/voidbound/exercises/new-instrument-board-script.mjs');
const lines = import('../../js/voidbound/exercises/new-instrument-board-lines.mjs');

test('every path keeps every line within what the student holds at that moment', async () => {
  const { PATHS, ledgerFor, carried } = await ledgerModule;
  const { walkProblems, ledgerProblems } = await studentLedger;
  for (const id of Object.keys(PATHS)) {
    const ledger = ledgerFor(id);
    assert.ok(ledger.moments.length > 100, id);
    assert.deepEqual(walkProblems(ledger, {}, carried()), [], id);
    // A term no path line introduces arrives at 'end', which is a moment; nothing else may be unsound.
    assert.deepEqual(ledgerProblems(ledger, carried()), [], id);
  }
});

test('a student who goes straight to Design meets the skipped phases’ terms only in the lines listed', async () => {
  const { SKIPPING_PATHS, SKIPPING_BREAKS, ledgerFor } = await ledgerModule;
  const { walkProblems } = await studentLedger;
  const found = new Set();
  for (const id of Object.keys(SKIPPING_PATHS)) for (const problem of walkProblems(ledgerFor(id), {})) found.add(problem.moment);
  assert.deepEqual([...found].sort(), Object.keys(SKIPPING_BREAKS).sort());
});

test('a line that gives away a finding before its moment is caught by the walk', async () => {
  const { ledgerFor, carried } = await ledgerModule;
  const { walkProblems } = await studentLedger;
  const ledger = ledgerFor('short');
  // In Sophia's opening, before Kite's walk says what a checksum is and before Calibrate's question is answered.
  const planted = { ...ledger, moments: [ledger.moments[0], { id: 'planted', where: 'test', text: () => ['It works out a new one for every checksum.'] }, ...ledger.moments.slice(1)] };
  assert.deepEqual(walkProblems(planted, {}, carried()).map(problem => problem.rule), ['uses checksum before w-5a', 'gives away marks-lost']);
});

test('every spoken line has at most 25 words, and at most 40 are said before the student acts', async () => {
  const { LINES } = await script;
  const { isSpoken, wordsIn } = await lines;
  const { PATHS, SKIPPING_PATHS, play } = await ledgerModule;
  for (const item of Object.values(LINES)) if (isSpoken(item)) assert.ok(wordsIn(item.text.replace(/\{\w+\}/g, 'N')) <= 25, `${item.id}: ${wordsIn(item.text)} words`);
  for (const id of Object.keys({ ...PATHS, ...SKIPPING_PATHS })) for (const block of play(id).blocks) {
    const total = block.lines.filter(isSpoken).reduce((sum, item) => sum + wordsIn(item.text), 0);
    assert.ok(total <= 40, `${id}, before ${block.act}: ${total} words (${block.lines.map(item => item.id).join(', ')})`);
  }
});

test('the shortest sensible path stays within 1,972 spoken words (review A3)', async () => {
  const { spokenWords } = await ledgerModule;
  const words = spokenWords('short');
  // Near 1,800 before round 7; its step-by-step opening (Sophia's report, Kite's nine-step walk, Design's eight
  // steps and the list's lines) added about 230 words, and round 9's cuts took about 60 off (1,972 with the books' wording). The owner
  // accepted that length (24 December): a line added must make room for itself.
  assert.ok(words <= 1972, `${words} words`);
});

test('the paths together play every line of the script, but for those listed with why no path reaches them', async () => {
  const { PATHS, SKIPPING_PATHS, UNREACHABLE, play } = await ledgerModule;
  const { LINES } = await script;
  const walked = new Set();
  for (const id of Object.keys({ ...PATHS, ...SKIPPING_PATHS })) for (const item of play(id).moments) walked.add(item.id);
  assert.deepEqual(Object.keys(LINES).filter(id => !walked.has(id)).sort(), Object.keys(UNREACHABLE).sort());
});

test('every number Kite or the crew says on a path comes from a placeholder, never from a line written for one design', async () => {
  const { PATHS, play } = await ledgerModule;
  const { LINES } = await script;
  for (const id of Object.keys(PATHS)) for (const item of play(id).moments) {
    const line = LINES[item.id];
    if (!line || line.text === item.text) continue;
    assert.match(line.text, /\{\w+\}/, `${item.id} was changed without a placeholder`);
  }
});

test('the readable script in docs is generated from the data and has not drifted', async () => {
  const { scriptMarkdown } = await import('../../js/voidbound/exercises/new-instrument-board-markdown.mjs');
  const file = readFileSync(path.join(__dirname, '../../docs/stargazer-exercise-2-script.md'), 'utf8');
  assert.equal(file, scriptMarkdown(), 'run node scripts/write-stargazer-exercise-2-script.mjs');
});

test('the recording list holds every line of Kite, the crew and the student, with Kite’s numbered lines as templates', async () => {
  const { exercise2Lines } = await import('../stargazer-exercise-2-lines.mjs');
  const { LINES } = await script;
  const found = await exercise2Lines();
  const said = new Set([...found.kite.spoken.map(item => item.text), ...found.crew.map(item => item.text)]);
  const templates = new Set([...found.kite.templates, ...found.crewTemplates].map(item => item.id));
  for (const item of Object.values(LINES)) {
    if (['Kite', 'Sophia', 'Mara', 'Malik', 'Captain'].includes(item.speaker)) assert.ok(said.has(item.text) || templates.has(item.id), item.id);
  }
  assert.deepEqual(found.student.map(item => item.text).sort(), Object.values(LINES).filter(item => item.speaker === 'Student').map(item => item.text).sort());
});
