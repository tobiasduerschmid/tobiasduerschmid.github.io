export const maximumSourceLength = 2 * 1024 * 1024;
// Versioned project files contain several complete, indented System blocks.
export const maximumFileLength = 8 * 1024 * 1024;
export const maximumDesignBytes = 512 * 1024;
export const byteLength = text => new TextEncoder().encode(text).length;
export const maximumBlockDepth = 32;
const referencePattern = /^[A-Za-z_@][A-Za-z0-9_.@-]*(?:\/[A-Za-z0-9_.@-]+)*$/;

export class ArchitectureDslError extends Error {
  constructor(message, location = { line: 1, column: 1 }, path) {
    const { line, column } = location;
    super(`Line ${line}, column ${column}: ${message}`);
    this.name = 'ArchitectureDslError';
    this.line = line;
    this.column = column;
    if (path) this.path = path;
  }
}

/** Scan the language for both the strict parser and incomplete editor drafts. */
export function scanDsl(source, { tolerateEdits = false, skipTrivia = false } = {}) {
  const tokens = [];
  let offset = 0;
  let line = 1;
  let column = 1;
  const position = () => ({ line, column });
  const whitespace = /\s+/y;
  const comment = /\/\/[^\r\n]*/y;
  const string = /"(?:[^"\\\r\n]|\\[^\r\n])*(?:"|\\)?/y;
  const name = /[A-Za-z_@][A-Za-z0-9_.@-]*(?:\/[A-Za-z0-9_.@-]+)*/y;
  const number = /[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/y;

  function advance(text) {
    offset += text.length;
    const lines = text.split(/\r\n?|\n/);
    line += lines.length - 1;
    column = lines.length === 1 ? column + text.length : lines.at(-1).length + 1;
  }

  function match(pattern) {
    pattern.lastIndex = offset;
    return pattern.exec(source)?.[0];
  }

  while (offset < source.length) {
    const at = position();
    const start = offset;
    function push(kind, text, value = text) {
      advance(text);
      if (!skipTrivia || (kind !== 'space' && kind !== 'comment')) tokens.push({ kind, value, at, start, end: offset });
    }
    const space = match(whitespace);
    const lineComment = !space && match(comment);
    if (space) push('space', space);
    else if (lineComment) push('comment', lineComment);
    else if (source.startsWith('/*', offset)) {
      const end = source.indexOf('*/', offset + 2);
      if (end < 0 && !tolerateEdits) throw new ArchitectureDslError('Close this comment with */.', at);
      push('comment', source.slice(offset, end < 0 ? source.length : end + 2));
    } else if ('{}[]:;=,%'.includes(source[offset])) push('symbol', source[offset]);
    else if (source[offset] === '"') {
      const raw = match(string);
      try { push('string', raw, JSON.parse(raw)); }
      catch {
        // An escaped final quote does not finish the token.
        const closed = raw.length > 1 && /(?:^|[^\\])(?:\\\\)*"$/.test(raw);
        if (!tolerateEdits) throw new ArchitectureDslError(closed ? 'Use valid escapes in quoted text.' : 'Close this quoted text on the same line.', at);
        push('string', raw, raw.slice(1, closed ? -1 : undefined));
        tokens.at(-1).incomplete = true;
        tokens.at(-1).unterminated = !closed;
      }
    } else {
      let word = match(name);
      if (tolerateEdits && word && source[offset + word.length] === '/' && !'/\u002a'.includes(source[offset + word.length + 1] ?? ' ')) word += '/';
      const numeric = !word && match(number);
      if (word) push('word', word);
      else if (numeric) push('number', numeric, Number(numeric));
      else if (tolerateEdits) push('invalid', source[offset]);
      else throw new ArchitectureDslError(`Unexpected character ${JSON.stringify(source[offset])}.`, at);
    }
  }
  tokens.push({ kind: 'end', value: '', at: position(), start: offset, end: offset });
  return tokens;
}

/** Parse the common statement syntax shared by all architecture views. */
export function parseDslSyntax(source, limit = maximumSourceLength) {
  if (typeof source !== 'string' || source.length > limit) {
    throw new ArchitectureDslError(`Enter an architecture source file below ${limit / 1024 / 1024} MB.`);
  }
  const tokens = scanDsl(source, { skipTrivia: true });
  let index = 0;
  const peek = () => tokens[index];
  const take = () => tokens[index++];
  const is = symbol => peek().kind === 'symbol' && peek().value === symbol;

  function argument() {
    if (!is('[')) return take();
    const start = take();
    const value = [];
    while (!is(']')) {
      const item = peek();
      if (!['word', 'string', 'number'].includes(item.kind)) {
        throw new ArchitectureDslError('Use values separated by commas inside brackets.', item.at);
      }
      value.push(take());
      if (is(']')) break;
      if (!is(',')) throw new ArchitectureDslError('Use a comma between list values.', peek().at);
      take();
    }
    take();
    return { kind: 'list', value, at: start.at };
  }

  function statement(depth) {
    const keyword = take();
    if (keyword.kind !== 'word') throw new ArchitectureDslError('Start with a declaration keyword.', keyword.at);
    const args = [];
    while (peek().kind !== 'end' && !['{', '}', ';'].some(is)) args.push(argument());
    const end = peek().at;
    let body;
    if (is('{')) {
      if (depth >= maximumBlockDepth) throw new ArchitectureDslError('Use fewer nested blocks.', end);
      take();
      body = statements(depth + 1);
      if (!is('}')) throw new ArchitectureDslError(`Close ${keyword.value} with }.`, peek().at);
      take();
      if (is(';')) take();
    } else {
      if (!is(';')) throw new ArchitectureDslError(`End ${keyword.value} with ;.`, end);
      take();
    }
    return { name: keyword.value, at: keyword.at, end, args, ...(body && { body }) };
  }

  function statements(depth) {
    const result = [];
    while (peek().kind !== 'end' && !is('}')) result.push(statement(depth));
    return result;
  }

  const statementsAtRoot = statements(0);
  if (peek().kind !== 'end') throw new ArchitectureDslError('This closing brace has no opening block.', peek().at);
  return statementsAtRoot;
}

export const referenceText = value => referencePattern.test(value) ? value : JSON.stringify(value);
export const dslStatement = (name, args = [], body) => ({ name, args, body });

/** Format statements built by the canonical field descriptions. */
export function formatDsl(statement) {
  const lines = [];
  function write({ name, args, body }, depth) {
    const line = `${'  '.repeat(depth)}${[name, ...args].join(' ')}`;
    if (body === undefined) lines.push(`${line};`);
    else if (!body.length) lines.push(`${line} {}`);
    else {
      lines.push(`${line} {`);
      for (const child of body) write(child, depth + 1);
      lines.push(`${'  '.repeat(depth)}}`);
    }
  }
  write(statement, 0);
  return `${lines.join('\n')}\n`;
}

/** Record the closest authored token for a canonical validation path. */
export class DslLocations {
  #positions = new Map();
  #aliases = new Map();

  set(path, location) { this.#positions.set(path, location); }

  copyPrefix(from, to) {
    if (from !== to) this.#aliases.set(to, from);
  }

  get(path) {
    return this.#locate(path) ?? this.#positions.get('');
  }

  #locate(path) {
    let candidate = path;
    while (candidate) {
      const alias = this.#aliases.get(candidate);
      if (alias !== undefined) {
        const position = this.#locate(`${alias}${path.slice(candidate.length)}`);
        if (position) return position;
      }
      if (this.#positions.has(candidate)) return this.#positions.get(candidate);
      const parent = candidate.replace(/(?:\.[^.\[]+|\[\d+\]|^[^.\[]+)$/, '');
      if (parent === candidate) break;
      candidate = parent;
    }
    return undefined;
  }
}
