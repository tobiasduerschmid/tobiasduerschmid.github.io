// The strings Dead Air's board can show or say, for the tests that scan its wording (film timing, terms): the
// script's lines, the board's beats and answers, and the string literals of the board's modules.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');

/**
 * The string and template literals of a JavaScript source, without its comments. Regular-expression literals are
 * skipped, so a quote inside one does not open a string.
 */
function stringLiterals(source) {
  const out = [];
  let i = 0;
  let previous = '';
  const regexMayStart = () => previous === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(previous) || /\b(return|typeof|case|of|in)$/.test(source.slice(Math.max(0, i - 6), i).trimEnd());
  while (i < source.length) {
    const c = source[i];
    const next = source[i + 1];
    if (c === '/' && next === '/') { i = source.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && next === '*') { i = source.indexOf('*/', i + 2) + 2; if (i < 2) break; continue; }
    if (c === '\'' || c === '"' || c === '`') {
      let j = i + 1;
      while (j < source.length && source[j] !== c) j += source[j] === '\\' ? 2 : 1;
      out.push(source.slice(i + 1, j));
      i = j + 1;
      previous = c;
      continue;
    }
    if (c === '/' && regexMayStart()) {
      let j = i + 1;
      let inClass = false;
      while (j < source.length && (inClass || source[j] !== '/') && source[j] !== '\n') {
        if (source[j] === '\\') j += 1;
        else if (source[j] === '[') inClass = true;
        else if (source[j] === ']') inClass = false;
        j += 1;
      }
      i = j + 1;
      previous = '/';
      continue;
    }
    if (!/\s/.test(c)) previous = c;
    i += 1;
  }
  return out;
}

/** Every string a value holds, its functions read by their source's literals. */
function stringsIn(value, out = [], seen = new Set()) {
  if (typeof value === 'string') out.push(value);
  else if (typeof value === 'function') out.push(...stringLiterals(value.toString()));
  else if (value && typeof value === 'object' && !seen.has(value)) {
    seen.add(value);
    for (const item of Object.values(value)) stringsIn(item, out, seen);
  }
  return out;
}

/** The board's own modules, whose string literals hold its labels, titles, notes and Malik's log. */
const boardSources = () => [
  ...fs.readdirSync(path.join(ROOT, 'js/voidbound')).filter(name => /^board-.*\.mjs$/.test(name)).map(name => `js/voidbound/${name}`),
  ...fs.readdirSync(path.join(ROOT, 'js/voidbound/exercises')).filter(name => /^dead-air-board.*\.mjs$/.test(name)).map(name => `js/voidbound/exercises/${name}`),
];

async function studentFacingStrings() {
  const [{ deadAirBoard }, { script }] = await Promise.all([
    import('../../js/voidbound/exercises/dead-air-board.mjs'),
    import('../../js/voidbound/exercises/dead-air-board-phases.mjs'),
  ]);
  const sources = boardSources().flatMap(file => stringLiterals(fs.readFileSync(path.join(ROOT, file), 'utf8')).map(text => ({ file, text })));
  return [
    ...stringsIn(deadAirBoard).map(text => ({ file: 'deadAirBoard', text })),
    ...stringsIn(script).map(text => ({ file: 'script', text })),
    ...sources,
  ];
}

module.exports = { stringLiterals, stringsIn, studentFacingStrings, boardSources };
