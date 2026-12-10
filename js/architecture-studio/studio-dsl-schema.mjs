import { ArchitectureDslError, dslStatement, referenceText } from './studio-dsl-syntax.mjs';

export function keyword(value, expected) {
  return typeof value === 'string' && value.toLowerCase() === expected.toLowerCase();
}

export function fail(message, location, path) {
  throw new ArchitectureDslError(message, location, path);
}

const syntaxArgument = (kind, details = {}) => [[{ kind, ...details }]];
export const literalSyntax = value => ({ kind: /^[A-Za-z]/.test(value) ? 'keyword' : 'symbol', choices: [value] });

function argumentType(syntax, description, accepts, encode, decode = token => token.value) {
  return {
    syntax,
    read(cursor, path) {
      const token = cursor.peek();
      if (!token || !accepts(token)) fail(`Expected ${description}.`, token?.at ?? cursor.end, path);
      cursor.take();
      return decode(token);
    },
    write: value => [encode(value)],
  };
}

const textToken = token => token.kind === 'word' || token.kind === 'string';
export const reference = argumentType(syntaxArgument('reference'), 'an identifier or reference', textToken, referenceText);
export const symbolReference = domain => ({ ...reference, syntax: syntaxArgument('reference', { domain }) });
export const text = argumentType(syntaxArgument('text'), 'text', textToken, JSON.stringify);
export const number = argumentType(syntaxArgument('number'), 'a finite number', token => token.kind === 'number' && Number.isFinite(token.value), String);

export function alternatives(...values) {
  const bySpelling = new Map(values.map(value => [String(value).toLowerCase(), value]));
  return argumentType(syntaxArgument('choice', { choices: values.map(String) }), values.map(String).join(' or '),
    token => textToken(token) && bySpelling.has(token.value.toLowerCase()), String,
    token => bySpelling.get(token.value.toLowerCase()));
}

export function measured(type, unit) {
  return {
    syntax: [...type.syntax, ...type.syntax.map(sequence => [...sequence, { ...literalSyntax(unit), kind: 'unit' }])],
    read(cursor, path) {
      const value = type.read(cursor, path);
      if (cursor.peek()?.kind === 'word' && keyword(cursor.peek().value, unit)) cursor.take();
      return value;
    },
    write: value => [...type.write(value), unit],
  };
}

export const milliseconds = measured(number, 'ms');
export const watts = measured(number, 'W');

/** A share written as a percentage with an optional `%`: `95 %` reads as 0.95. */
export const percentage = {
  syntax: number.syntax.flatMap(sequence => [sequence, [...sequence, literalSyntax('%')], [...sequence, literalSyntax('fraction')]]),
  read(cursor, path) {
    const value = number.read(cursor, path);
    if (keyword(cursor.peek()?.value, 'fraction')) {
      cursor.take();
      return value;
    }
    if (cursor.peek()?.kind === 'symbol' && cursor.peek().value === '%') cursor.take();
    return value / 100;
  },
  write(value) {
    const percent = Number((value * 100).toPrecision(15));
    return percent / 100 === value ? [String(percent), '%'] : [String(value), 'fraction'];
  },
};

export function nullable(type, nullWord) {
  return {
    syntax: [...type.syntax, [literalSyntax(nullWord)]],
    read(cursor, path) {
      if (cursor.peek()?.kind === 'word' && keyword(cursor.peek().value, nullWord)) {
        cursor.take();
        return null;
      }
      return type.read(cursor, path);
    },
    write: value => value === null ? [nullWord] : type.write(value),
  };
}

/**
 * An optional argument introduced by a keyword, as in `Emit reply As Stored`. It is absent, and reads as undefined, when
 * the next token is not the keyword; an absent value prints nothing.
 */
export function introduced(word, type) {
  return {
    syntax: [[], ...type.syntax.map(sequence => [literalSyntax(word), ...sequence])],
    describe: describeToken => `(${word} ${describeSyntax(type, describeToken)})?`,
    read(cursor, path, context) {
      if (cursor.peek()?.kind !== 'word' || !keyword(cursor.peek().value, word)) return undefined;
      cursor.take();
      context?.locations.set(path, cursor.peek()?.at ?? cursor.end);
      return type.read(cursor, path, context);
    },
    write: value => value === undefined ? [] : [word, ...type.write(value)],
  };
}

const isComma = token => token?.kind === 'symbol' && token.value === ',';

/** One or more values separated by commas, as in `Is Large, Failed`. Suggest follows up to `limit` values. */
export function commaSeparated(type, limit) {
  const [item] = type.syntax;
  const sequence = count => Array.from({ length: count }, (_, index) => index ? [literalSyntax(','), ...item] : item).flat();
  return {
    syntax: Array.from({ length: limit }, (_, count) => sequence(count + 1)),
    describe: describeToken => `${describeSyntax(type, describeToken)}, ...`,
    read(cursor, path, context) {
      const values = [];
      do {
        if (values.length) cursor.take();
        const field = `${path}[${values.length}]`;
        context?.locations.set(field, cursor.peek()?.at ?? cursor.end);
        values.push(type.read(cursor, field, context));
      } while (isComma(cursor.peek()));
      return values;
    },
    write: values => values.map((value, index) => `${type.write(value).join(' ')}${index < values.length - 1 ? ',' : ''}`),
  };
}

/** The grammar of an argument type for the language reference, given how to describe one token. */
export function describeSyntax(type, describeToken) {
  return type.describe?.(describeToken) ?? type.syntax.map(sequence => sequence.map(describeToken).join(' ')).join(' or ');
}

function cursorFor(tokens, end) {
  let offset = 0;
  return { peek: () => tokens[offset], take: () => tokens[offset++], end };
}

export function listOf(type) {
  return {
    syntax: syntaxArgument('list', { item: type.syntax[0][0] }),
    read(cursor, path) {
      const token = cursor.peek();
      if (token?.kind !== 'list') fail('Expected a list in brackets.', token?.at ?? cursor.end, path);
      cursor.take();
      return token.value.map((value, index) => type.read(cursorFor([value], value.at), `${path}[${index}]`));
    },
    write: values => [`[${values.map(value => type.write(value).join(' ')).join(', ')}]`],
  };
}

export function fieldPath(path, key) {
  return path ? `${path}.${key}` : key;
}

export function argsOf(note, signature, context, path) {
  const cursor = cursorFor(note.args, note.end);
  const values = {};
  for (const part of signature) {
    if (typeof part === 'string') {
      const token = cursor.peek();
      if (!token || token.kind === 'string' || !keyword(token.value, part)) fail(`Expected ${part}.`, token?.at ?? cursor.end, path);
      cursor.take();
    } else {
      const [key, type] = part;
      const field = fieldPath(path, key);
      context.locations.set(field, cursor.peek()?.at ?? note.end);
      const value = type.read(cursor, field, context);
      if (value !== undefined) values[key] = value;
    }
  }
  if (cursor.peek()) fail(`Unexpected value in ${note.name}.`, cursor.peek().at, path);
  return values;
}

function printArgs(signature, values) {
  return signature.flatMap(part => typeof part === 'string' ? [part] : part[1].write(values[part[0]]));
}

export function id(key = 'id', domain) { return [key, domain ? symbolReference(domain) : reference]; }

/** A leaf or block codec is shared by the decoder and the view printer. */
export function record(signature = [], slots, { optionalBody = false } = {}) {
  return {
    forms: [{ signature, slots }],
    read(note, context, path) {
      context.locations.set(path, note.at);
      const header = argsOf(note, signature, context, path);
      if (!slots) {
        if (note.body !== undefined) fail(`${note.name} is a single declaration.`, note.end, path);
        return header;
      }
      if (note.body === undefined && !optionalBody) fail(`${note.name} needs a block in braces.`, note.end, path);
      return { ...header, ...readBody(note, slots, context, path) };
    },
    write(name, value) {
      const body = slots ? writeBody(value, slots) : undefined;
      return dslStatement(name, printArgs(signature, value), body);
    },
  };
}

export function slot(name, key, codec, { required = false, repeat = false, empty } = {}) {
  return { name, key, codec, required, repeat, empty };
}

export function property(name, key, type = reference, options) {
  const leaf = record([['value', type]]);
  const codec = {
    forms: leaf.forms,
    read(note, context, path) {
      const { value } = leaf.read(note, context, path);
      context.locations.set(path, note.args[0]?.at ?? note.at);
      return value;
    },
    write: (name, value) => leaf.write(name, { value }),
  };
  return slot(name, key, codec, options);
}

/** Convert only the domain-specific part of a grammar record. */
export function mapped(codec, decode, encode) {
  return {
    forms: codec.forms,
    read: (note, context, path) => decode(codec.read(note, context, path), note, context, path),
    write: (name, value) => codec.write(name, encode(value)),
  };
}

function readBody(note, slots, context, path) {
  const descriptors = new Map();
  for (const definition of slots) {
    descriptors.set(definition.name.toLowerCase(), definition);
    if (definition.empty) descriptors.set(definition.empty.toLowerCase(), definition);
  }
  const result = {};
  const explicitEmpty = new Set();
  for (const statement of note.body ?? []) {
    const definition = descriptors.get(statement.name.toLowerCase());
    if (!definition) fail(`${statement.name} cannot appear inside ${note.name}.`, statement.at, path);
    const { name, key, codec, repeat, empty } = definition;
    const field = fieldPath(path, key);
    const present = Object.hasOwn(result, key);
    if ((!repeat && present) || explicitEmpty.has(key)) fail(`Enter ${name} only once here.`, statement.at, field);
    if (!present) context.locations.set(field, statement.at);
    if (empty && keyword(statement.name, empty)) {
      const values = record([['values', listOf(reference)]]).read(statement, context, field).values;
      if (present || values.length) fail(`Use ${empty} [] only for an empty list.`, statement.at, field);
      explicitEmpty.add(key);
      result[key] = [];
    } else if (repeat) {
      const list = result[key] ??= [];
      list.push(codec.read(statement, context, `${field}[${list.length}]`));
    } else result[key] = codec.read(statement, context, field);
  }
  for (const { name, key, required, repeat } of slots) {
    if (!required || Object.hasOwn(result, key)) continue;
    if (repeat) result[key] = [];
    else fail(`Add ${name} inside ${note.name}.`, note.end, fieldPath(path, key));
  }
  return result;
}

function writeBody(value, slots) {
  const result = [];
  for (const { name, key, codec, repeat, empty } of slots) {
    const field = value[key];
    if (field === undefined) continue;
    if (repeat) {
      if (!field.length && empty) result.push(dslStatement(empty, ['[]']));
      for (const entry of field) result.push(codec.write(name, entry));
    } else result.push(codec.write(name, field));
  }
  return result;
}
