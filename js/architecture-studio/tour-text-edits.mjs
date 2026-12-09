/**
 * Text edits of a tour script: small changes to a design's source text, written in the Studio's own text form.
 *
 * `add`, `set` and `remove` work on the statement tree of the source and name their block by the text before its
 * `{` (`ComponentType Mailer / On send / Outcome #2`); `replace` works on the source text itself. The result is
 * printed text, which the caller parses as a design. Pure: no DOM and no Studio state.
 */
import { parseDslSyntax } from './studio-dsl-syntax.mjs';

/** Each text edit's keyword and the key that names its block or its replacement. */
export const textEditForms = { add: 'to', set: 'in', remove: 'in', replace: 'with' };

const createdWhenMissing = 'Review';
const collapse = text => text.trim().replace(/\s+/g, ' ');

/** Apply one text edit to a design's source text and return the new source. Throws an Error whose message names the block or text it could not find. */
export function applyTextEdit(source, edit) {
  const forms = Object.keys(textEditForms).filter(form => edit?.[form] !== undefined);
  if (forms.length !== 1) throw new Error('A text edit has exactly one of add, set, remove, replace.');
  const [form] = forms;
  const partner = textEditForms[form];
  if (typeof edit[form] !== 'string' || typeof edit[partner] !== 'string') {
    throw new Error(`A "${form}" edit needs the text of "${form}" and of "${partner}".`);
  }
  if (form === 'replace') return replaceOnce(source, edit.replace, edit.with);
  const system = rootOf(source);
  const block = blockAt(system, edit[partner]);
  if (form === 'add') block.body.push(...parseDslSyntax(edit.add));
  else if (form === 'set') setStatements(block, parseDslSyntax(edit.set));
  else removeStatement(block, edit.remove);
  return printStatement(system);
}

function rootOf(source) {
  const statements = parseDslSyntax(source);
  if (statements.length !== 1 || statements[0].name !== 'System' || !statements[0].body) {
    throw new Error('The design text must be one System block.');
  }
  return statements[0];
}

/**
 * The block a path names. Its first segment is `System` (the whole design), a block of the design, or a block one
 * level further in (`ComponentType Mailer` inside `Library`), so a path need not spell out its container.
 */
function blockAt(system, path) {
  const segments = path.split(' / ').map(collapse);
  const [first, ...rest] = segments;
  let block = first === 'System' ? system : childBlock(system, first, true);
  for (const segment of rest) block = childBlock(block, segment, false);
  return block;
}

const blocksWithHeader = (statements, header) => statements.filter(child => child.body && headerOf(child) === header);

function childBlock(parent, segment, firstSegment) {
  const [, header, ordinal] = /^(.*?)(?: #(\d+))?$/.exec(segment);
  let matches = blocksWithHeader(parent.body, header);
  if (firstSegment && !matches.length) {
    matches = parent.body.filter(child => child.body).flatMap(child => blocksWithHeader(child.body, header));
  }
  if (ordinal !== undefined) {
    const chosen = matches[Number(ordinal) - 1];
    if (!chosen) throw new Error(`No block "${segment}" in "${headerOf(parent)}".`);
    return chosen;
  }
  if (matches.length > 1) throw new Error(`More than one block "${segment}" in "${headerOf(parent)}".`);
  if (matches.length === 1) return matches[0];
  if (firstSegment && segment === createdWhenMissing) {
    const created = { name: segment, args: [], body: [] };
    parent.body.push(created);
    return created;
  }
  throw new Error(`No block "${segment}" in "${headerOf(parent)}".`);
}

function setStatements(block, statements) {
  const named = new Set();
  for (const { name } of statements) {
    if (named.has(name)) throw new Error(`The set text names "${name}" twice; each statement it sets replaces one.`);
    named.add(name);
  }
  for (const statement of statements) {
    const same = block.body.filter(child => child.name === statement.name);
    if (same.length > 1) throw new Error(`"${statement.name}" occurs more than once in "${headerOf(block)}". Use replace.`);
    if (same.length === 1) block.body[block.body.indexOf(same[0])] = statement;
    else block.body.push(statement);
  }
}

function removeStatement(block, text) {
  const wanted = collapse(text);
  const matches = block.body.filter(child => {
    const header = headerOf(child);
    return header === wanted || header.startsWith(`${wanted} `);
  });
  if (matches.length !== 1) throw new Error(`"${text}" matches ${matches.length} statements in "${headerOf(block)}".`);
  block.body.splice(block.body.indexOf(matches[0]), 1);
}

function replaceOnce(source, text, replacement) {
  const pattern = text.trim().split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  const found = [...source.matchAll(new RegExp(pattern, 'g'))];
  if (found.length === 0) throw new Error(`"${text}" does not occur.`);
  if (found.length > 1) throw new Error(`"${text}" occurs ${found.length} times.`);
  const [{ index, 0: match }] = found;
  return `${source.slice(0, index)}${replacement}${source.slice(index + match.length)}`;
}

function tokenText(token) {
  if (token.kind === 'string') return JSON.stringify(token.value);
  if (token.kind === 'list') return `[${token.value.map(tokenText).join(', ')}]`;
  return String(token.value);
}

/** A statement's keyword and arguments joined by single spaces, strings quoted: the text before its `{` or `;`. */
const headerOf = statement => [statement.name, ...statement.args.map(tokenText)].join(' ');

function printStatement(statement, depth = 0) {
  const indent = '  '.repeat(depth);
  const line = `${indent}${headerOf(statement)}`;
  if (!statement.body) return `${line};\n`;
  if (!statement.body.length) return `${line} {}\n`;
  return `${line} {\n${statement.body.map(child => printStatement(child, depth + 1)).join('')}${indent}}\n`;
}
