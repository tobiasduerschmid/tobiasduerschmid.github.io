// Syntax highlighting of the Code view: each language's lexical classes (keywords, type names, strings, numbers,
// comments, and decorators, annotations or preprocessor lines) found in printed code and framework source, as ranges
// per line, so the view can color them around the links without changing a character.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const syntax = import('../../js/architecture-studio/code-printers/syntax.mjs');

/** The tokens of `text` as [line, token text, kind] triples, in reading order. */
async function tokensOf(language, text) {
  const { syntaxTokens } = await syntax;
  const lines = text.split('\n');
  return syntaxTokens(language, text).flatMap((tokens, line) => tokens
    .map(({ start, end, kind }) => [line, lines[line].slice(start, end), kind]));
}

const kindOf = (tokens, word) => tokens.filter(([, text]) => text === word).map(([, , kind]) => kind);

test('Python: keywords, type names, strings, numbers, comments and decorators', async () => {
  const tokens = await tokensOf('python',
    '@dataclass\nasync def on_ping(self, ping: Ping) -> None:\n    await self.echo.send(Echo(...), 1_000, "a # b")  # done');
  assert.deepEqual(kindOf(tokens, '@dataclass'), ['meta']);
  for (const word of ['async', 'def', 'None', 'await']) assert.deepEqual(kindOf(tokens, word), ['keyword'], word);
  assert.deepEqual(kindOf(tokens, 'Ping'), ['type']);
  assert.deepEqual(kindOf(tokens, 'Echo'), ['type']);
  assert.deepEqual(kindOf(tokens, '1_000'), ['number']);
  assert.deepEqual(kindOf(tokens, '"a # b"'), ['string'], 'a # inside a string starts no comment');
  assert.deepEqual(kindOf(tokens, '# done'), ['comment']);
  assert.deepEqual(kindOf(tokens, 'on_ping'), [], 'an ordinary name stays plain');
});

test('a name in capitals only is a constant, not a type name', async () => {
  const tokens = await tokensOf('python', 'if self.state is EchoState.READY:');
  assert.deepEqual(kindOf(tokens, 'EchoState'), ['type']);
  assert.deepEqual(kindOf(tokens, 'READY'), []);
});

test('a string or comment over several lines is marked on every line it covers', async () => {
  const python = await tokensOf('python', 'class A:\n    """One\n    two."""\n    x = 1');
  assert.deepEqual(python.filter(([, , kind]) => kind === 'string'), [[1, '"""One', 'string'], [2, '    two."""', 'string']]);
  assert.deepEqual(kindOf(python, '1'), ['number'], 'code after the string is read as code again');

  const java = await tokensOf('java', '/** A watch.\n * Rounds. */\nfinal int n = 2;');
  assert.deepEqual(java.filter(([, , kind]) => kind === 'comment').map(([line]) => line), [0, 1]);
  assert.deepEqual(kindOf(java, 'final'), ['keyword']);
  assert.deepEqual(kindOf(java, 'int'), ['keyword']);
});

test('TypeScript, Java and C++: line comments, strings, characters and annotations', async () => {
  const typescript = await tokensOf('typescript', 'override async began(): Promise<void> { const s = `a`; } // x');
  for (const word of ['override', 'async', 'const', 'void']) assert.deepEqual(kindOf(typescript, word), ['keyword'], word);
  assert.deepEqual(kindOf(typescript, 'Promise'), ['type']);
  assert.deepEqual(kindOf(typescript, '`a`'), ['string']);
  assert.deepEqual(kindOf(typescript, '// x'), ['comment']);

  const java = await tokensOf('java', '@Override public void began() { char c = \'"\'; }');
  assert.deepEqual(kindOf(java, '@Override'), ['meta']);
  assert.deepEqual(kindOf(java, '\'"\''), ['string'], 'a quote inside a character literal opens no string');

  const cpp = await tokensOf('cpp', '#include <deque>\nauto n = 20\'000; // ms');
  assert.deepEqual(kindOf(cpp, '#include <deque>'), ['meta']);
  assert.deepEqual(kindOf(cpp, '20\'000'), ['number'], 'a digit separator stays inside its number');
  assert.deepEqual(kindOf(cpp, '// ms'), ['comment']);
});

test('every framework source is tokenized into ordered ranges inside its lines', async () => {
  const { syntaxTokens } = await syntax;
  const root = path.join(__dirname, '../../js/architecture-studio/code-frameworks');
  const files = { python: 'python/studio_framework.py', typescript: 'typescript/studio-framework.ts',
    java: 'java/StudioFramework.java', cpp: 'cpp/studio_framework.hpp' };
  for (const [language, file] of Object.entries(files)) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const lines = text.split('\n');
    const tokens = syntaxTokens(language, text);
    assert.equal(tokens.length, lines.length, `${language}: one token list per line`);
    tokens.forEach((lineTokens, index) => {
      let end = 0;
      for (const token of lineTokens) {
        assert.ok(token.start >= end && token.end > token.start && token.end <= lines[index].length,
          `${language} line ${index + 1}: ${JSON.stringify(token)} in ${JSON.stringify(lines[index])}`);
        end = token.end;
      }
    });
    assert.ok(tokens.flat().some(token => token.kind === 'keyword'), `${language}: keywords found`);
  }
});

test('an unknown language is refused', async () => {
  const { syntaxTokens } = await syntax;
  assert.throws(() => syntaxTokens('cobol', 'x'), /cobol/);
});
