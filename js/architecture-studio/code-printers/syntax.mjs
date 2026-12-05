// Syntax highlighting: the lexical classes of a language found in a text, for the Code view to color. It reads the
// design's printed code and the framework source alike, so it works on text and knows no model element. Its keyword
// lists are the words each language highlights, which differ from the names naming.mjs keeps a design from taking.

/** @typedef {'keyword'|'type'|'string'|'number'|'comment'|'meta'} SyntaxKind */
/** @typedef {{ start: number, end: number, kind: SyntaxKind }} SyntaxToken A range of one line. */

const words = text => new Set(text.split(/\s+/));

// A name with a capital first letter and a lower-case letter later is a type; one in capitals only is a constant.
const typeName = /^_?[A-Z]\w*[a-z]\w*$/;
// Digits with `_` (Python, Java, TypeScript) or `'` (C++) between them, a fraction, an exponent and a suffix.
const number = String.raw`\b\d(?:[_']?\d)*(?:\.\d+)?(?:[eE][+-]?\d+)?[A-Za-z]*\b`;
const quoted = quote => `${quote}(?:\\\\.|[^${quote}\\\\\\n])*${quote}`;
const blockComment = String.raw`\/\*[\s\S]*?(?:\*\/|$(?![\s\S]))`;
const lineComment = String.raw`\/\/[^\n]*`;

const curlyBraceKeywords = 'break case catch class const continue default do else enum extends false final finally for if '
  + 'new null private protected public return static super switch this throw true try void while';

const languages = {
  python: {
    keywords: words('False None True and as assert async await break class continue def del elif else except finally '
      + 'for from global if import in is lambda nonlocal not or pass raise return try while with yield'),
    comment: String.raw`#[^\n]*`,
    string: [String.raw`[rbfRBF]{0,2}"""[\s\S]*?(?:"""|$(?![\s\S]))`, String.raw`[rbfRBF]{0,2}'''[\s\S]*?(?:'''|$(?![\s\S]))`,
      `[rbfRBF]{0,2}${quoted('"')}`, `[rbfRBF]{0,2}${quoted("'")}`],
    meta: String.raw`@[\w.]+`,
  },
  typescript: {
    keywords: words(`${curlyBraceKeywords} abstract as async await declare export from function implements import in `
      + 'instanceof interface let of override readonly type typeof undefined var yield boolean number string unknown any never'),
    comment: `${blockComment}|${lineComment}`,
    string: [quoted('"'), quoted("'"), '`(?:\\\\.|[^`\\\\])*`'],
    meta: String.raw`@\w+`,
  },
  java: {
    keywords: words(`${curlyBraceKeywords} abstract assert boolean byte char double float implements import instanceof `
      + 'int interface long native package record sealed permits short synchronized throws transient var volatile yield'),
    comment: `${blockComment}|${lineComment}`,
    string: [quoted('"'), quoted("'")],
    meta: String.raw`@\w+`,
  },
  cpp: {
    keywords: words(`${curlyBraceKeywords} auto bool char co_await co_return co_yield concept consteval constexpr `
      + 'decltype delete double explicit float friend inline int long mutable namespace noexcept nullptr operator override '
      + 'requires short signed sizeof struct template thread_local typename unsigned using virtual'),
    comment: `${blockComment}|${lineComment}`,
    string: [quoted('"'), quoted("'")],
    // A preprocessor line, from its `#` to the end of the line.
    meta: String.raw`^[ \t]*#[^\n]*`,
  },
};

const patterns = new Map();

/** One regular expression per language, whose groups are tried in this order at each place of the text. */
function patternOf(language) {
  if (!patterns.has(language)) {
    const rules = languages[language];
    if (!rules) throw new Error(`No syntax rules for the language ${language}.`);
    const groups = [`(?<comment>${rules.comment})`, `(?<string>${rules.string.join('|')})`, `(?<meta>${rules.meta})`,
      `(?<number>${number})`, String.raw`(?<word>[A-Za-z_]\w*)`];
    patterns.set(language, new RegExp(groups.join('|'), 'gm'));
  }
  return patterns.get(language);
}

function kindOfWord(word, keywords) {
  if (keywords.has(word)) return 'keyword';
  return typeName.test(word) ? 'type' : null;
}

/**
 * The syntax tokens of `text`, one list per line in the order of the lines, each token a range of its line. A string
 * or comment over several lines is a token on each line it covers.
 * @param {string} language A language id of `codeLanguages`.
 * @param {string} text
 * @returns {SyntaxToken[][]}
 */
export function syntaxTokens(language, text) {
  const pattern = patternOf(language);
  const { keywords } = languages[language];
  const lineStarts = [0];
  for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) lineStarts.push(index + 1);
  const perLine = lineStarts.map(() => []);
  let line = 0;
  for (const match of text.matchAll(pattern)) {
    const { word, ...groups } = match.groups;
    const kind = word === undefined ? Object.keys(groups).find(name => groups[name] !== undefined) : kindOfWord(word, keywords);
    if (!kind) continue;
    const end = match.index + match[0].length;
    while (line + 1 < lineStarts.length && lineStarts[line + 1] <= match.index) line += 1;
    for (let at = line; at < lineStarts.length && lineStarts[at] < end; at += 1) {
      const lineEnd = at + 1 < lineStarts.length ? lineStarts[at + 1] - 1 : text.length;
      const start = Math.max(match.index, lineStarts[at]);
      const stop = Math.min(end, lineEnd);
      if (stop > start) perLine[at].push({ start: start - lineStarts[at], end: stop - lineStarts[at], kind });
    }
  }
  return perLine;
}
