// Stargazer's survey instrument is called the survey probe (decided 24 December 2026); it used to be "the survey
// buoy". This scans the words a player reads or hears from the bridge, the older missions, exercise 4 and the ship's
// library: every string literal of those modules, and the classroom's Instructor Guide. Names in code that no player
// sees (`buoyFrame`, `surveyBuoy`) are not strings and stay. The library keeps "buoy" as one search word, so a student
// who still types the old name finds the lesson.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const root = path.join(__dirname, '../..');
const modules = [
  'js/voidbound/exercises/last-light.mjs', 'js/voidbound/exercises/last-light-interview.mjs',
  'js/voidbound/exercises/keep-watching.mjs', 'js/voidbound/drills.mjs', 'js/voidbound/crew-dialogue.mjs',
  'js/voidbound/frame-readout.mjs', 'js/voidbound/studio-model.mjs', 'js/voidbound/lattice.mjs',
  'js/voidbound/library-lessons.mjs', 'js/voidbound/library-dialogue.mjs', 'js/voidbound/library-coaching.mjs',
  'js/voidbound/acting.mjs',
];
const documents = ['scripts/tools/voidbound-classroom/Instructor Guide.md'];
const oldName = /\bbuoy/i;
// The one string that may hold the old name: the library's search word.
const searchWord = { file: 'js/voidbound/library-lessons.mjs', text: 'buoy' };

/** Every string literal and piece of template text in a module's source. */
function stringsOf(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const found = [];
  const visit = node => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

function oldNamesIn(file, source) {
  return stringsOf(file, source)
    .filter(text => oldName.test(text))
    .filter(text => !(file === searchWord.file && text === searchWord.text))
    .map(text => `${file}: "${text}"`);
}

test('the scan finds the old name in strings and template text, and not in names or comments', () => {
  const source = "// the buoy's lamp\nconst buoyFrame = 1;\nsay('Our survey buoy is out.', `pass of the ${x} buoy`);";
  assert.deepEqual(oldNamesIn('a.mjs', source), ['a.mjs: "Our survey buoy is out."', 'a.mjs: " buoy"']);
  assert.deepEqual(oldNamesIn('a.mjs', "const read = /[’']/g; say('the survey probe');"), []);
  assert.deepEqual(oldNamesIn(searchWord.file, "keywords: ['buoy', 'survey probe']"), []);
  assert.deepEqual(oldNamesIn('a.mjs', "keywords: ['buoy']"), ['a.mjs: "buoy"']);
});

test('nothing a player reads outside exercise 2 and the film calls the survey probe a buoy', () => {
  const found = modules.flatMap(file => oldNamesIn(file, fs.readFileSync(path.join(root, file), 'utf8')));
  for (const file of documents) {
    fs.readFileSync(path.join(root, file), 'utf8').split('\n').forEach((line, index) => {
      if (oldName.test(line)) found.push(`${file}:${index + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(found, [], 'call it "the survey probe" where it is first named, "the probe" after that');
});

test('a search for the old name or the new one still finds the lesson on message queues', async () => {
  const { topicOf } = await import('../../js/voidbound/library-dialogue.mjs');
  assert.equal(topicOf('What does the buoy send?')?.lessonId, 'queue');
  assert.equal(topicOf('What does the survey probe send?')?.lessonId, 'queue');
});
