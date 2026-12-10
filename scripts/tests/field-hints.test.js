// The site's rule for the hint an empty field shows (its placeholder): it says what belongs in the field, or what an
// empty field does; it never gives an example value. An example reads as a default the student may leave in place.
// This scans the site's own sources for hints that announce an example. It cannot recognise an unannounced sample
// value ("mission operator"), so the Studio's forms also take their hints from one table with tests of its own
// (scripts/tests/architecture-studio-field-definitions.test.js).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '../..');
// Sources that reach the browser as the site's own widgets. Third-party code, the UML library (a submodule with its own
// repository) and the sample applications inside tutorials (whose placeholders students locate in exercises) are not ours
// to word here.
const folders = ['_includes', '_layouts', 'js', 'SEBook', 'SEGym'];
const skipped = /(^|\/)(vendor|ArchUML|node_modules)(\/|$)|\.min\.js$|bundle\.js$/;
const sourceFile = /\.(html|js|mjs|md)$/;

function filesUnder(folder) {
  const start = path.join(root, folder);
  if (!fs.existsSync(start)) return [];
  return fs.readdirSync(start, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && sourceFile.test(entry.name))
    .map(entry => path.relative(root, path.join(entry.parentPath ?? entry.path, entry.name)))
    .filter(file => !skipped.test(file));
}

const announcesExample = /(^|[\s(])(e\.g\.|eg\.|for example|for instance|such as|example:)/i;
const stringLiteral = /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|`((?:\\.|[^`\\])*)`/g;

/** The hints a source line sets: every string literal on a line that sets a placeholder. */
function hintsOn(line) {
  if (!/placeholder\s*=|args_placeholder\s*:/.test(line) || /^\s*(\/\/|\*|#)/.test(line)) return [];
  const after = line.slice(line.search(/placeholder\s*=|args_placeholder\s*:/));
  return [...after.matchAll(stringLiteral)].map(match => match[1] ?? match[2] ?? match[3]);
}

function exampleHints(file, text) {
  return text.split('\n').flatMap((line, index) => hintsOn(line)
    .filter(hint => announcesExample.test(hint))
    .map(hint => `${file}:${index + 1}: "${hint}"`));
}

test('the scan recognises a hint that announces an example, and passes a definition', () => {
  assert.deepEqual(exampleHints('a.html', '<input placeholder="Type to filter (e.g. REST, ACID)">'),
    ['a.html:1: "Type to filter (e.g. REST, ACID)"']);
  assert.deepEqual(exampleHints('a.js', "input.placeholder = on ? 'Query variable (e.g. X)' : 'A Python expression to watch';"),
    ['a.js:1: "Query variable (e.g. X)"']);
  assert.deepEqual(exampleHints('t.yml', '    args_placeholder: "e.g. 124 1 90093 9193"'), ['t.yml:1: "e.g. 124 1 90093 9193"']);
  assert.deepEqual(exampleHints('a.html', '<input placeholder="The path or URL to request">'), []);
  assert.deepEqual(exampleHints('a.js', '// input.placeholder = "e.g. X" was the old hint'), []);
});

test('no field hint on the site announces an example', () => {
  const files = [...folders.flatMap(filesUnder), ...fs.readdirSync(root).filter(name => /\.html$/.test(name))];
  const found = files.flatMap(file => exampleHints(file, fs.readFileSync(path.join(root, file), 'utf8')));
  // A tutorial's sample application is the student's material; only the runtime's own argument field is the site's.
  const tutorials = path.join(root, '_data/tutorials');
  for (const name of fs.readdirSync(tutorials).filter(file => /\.ya?ml$/.test(file))) {
    const lines = fs.readFileSync(path.join(tutorials, name), 'utf8').split('\n');
    lines.forEach((line, index) => {
      if (!/^\s*args_placeholder\s*:/.test(line)) return;
      for (const hint of hintsOn(line)) {
        if (announcesExample.test(hint)) found.push(`_data/tutorials/${name}:${index + 1}: "${hint}"`);
      }
    });
  }
  assert.deepEqual(found, [], 'a hint defines its field; put a working example in a default value or in the help text instead');
});
