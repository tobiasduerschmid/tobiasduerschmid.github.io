import { keyword, literalSyntax } from './studio-dsl-schema.mjs';
import { maximumBlockDepth, maximumSourceLength, referenceText, scanDsl } from './studio-dsl-syntax.mjs';
import { viewGrammar } from './studio-dsl-views.mjs';
import { visibleDslSymbols } from './studio-dsl-symbols.mjs';

const syntaxFor = new WeakMap();
const wordLike = new Set(['word', 'string', 'number']);
const named = (node, name) => keyword(node?.name.value, name);
const matchesKind = (token, kind) => token.kind === kind;

function argumentPatterns(form) {
  if (!syntaxFor.has(form)) {
    let patterns = [[]];
    for (const part of form.signature) {
      const sequences = typeof part === 'string' ? [[literalSyntax(part)]] : part[1].syntax;
      patterns = patterns.flatMap(prefix => sequences.map(sequence => [...prefix, ...sequence]));
    }
    syntaxFor.set(form, patterns);
  }
  return syntaxFor.get(form);
}

function accepts(specification, token) {
  const { kind, choices } = specification;
  if (choices) {
    const tokenKinds = kind === 'choice' ? ['word', 'string'] : kind === 'symbol' ? ['symbol'] : ['word'];
    return tokenKinds.includes(token.kind) && choices.some(value => keyword(token.value, value));
  }
  if (kind === 'reference' || kind === 'text') return token.kind === 'word' || token.kind === 'string';
  return token.kind === kind;
}

const startList = literalSyntax('[');
const endList = literalSyntax(']');
const comma = literalSyntax(',');

function afterList(item, tokens, start) {
  if (start === tokens.length) return [startList];
  if (!accepts(startList, tokens[start])) return -1;
  for (let index = start + 1; ; index += 2) {
    if (index === tokens.length) return [item, endList];
    if (accepts(endList, tokens[index])) return index + 1;
    if (!accepts(item, tokens[index])) return -1;
    if (index + 1 === tokens.length) return [comma, endList];
    if (accepts(endList, tokens[index + 1])) return index + 2;
    if (!accepts(comma, tokens[index + 1])) return -1;
  }
}

function nextArguments(pattern, tokens) {
  let index = 0;
  for (const specification of pattern) {
    if (specification.kind === 'list') {
      const after = afterList(specification.item, tokens, index);
      if (Array.isArray(after)) return after;
      if (after < 0) return [];
      index = after;
    } else {
      if (index === tokens.length) return [specification];
      if (!accepts(specification, tokens[index])) return [];
      index += 1;
    }
  }
  return [];
}

function nextIn(forms, args) {
  return forms.flatMap(form => argumentPatterns(form).flatMap(pattern => nextArguments(pattern, args)));
}

function hasMatchingHeader(form, args) {
  return argumentPatterns(form).some(pattern => pattern.length === args.length &&
    pattern.every((argument, index) => accepts(argument, args[index])));
}

function bodySlots(node) {
  const matching = node.forms.filter(form => hasMatchingHeader(form, node.args));
  return (matching.length ? matching : node.forms).flatMap(form => form.slots ?? []);
}

function childDeclarations(parent) {
  if (!parent.name) return parent.declarations;
  return bodySlots(parent).flatMap(slot => [
    { name: slot.name, forms: slot.codec.forms ?? [] },
    ...(slot.empty ? [{ name: slot.empty, forms: [] }] : []),
  ]);
}

function addStatement(parent, name, end) {
  const declaration = childDeclarations(parent).find(entry => keyword(name.value, entry.name));
  const node = { name, forms: declaration?.forms ?? [], parent, args: [], body: [], headerEnd: end, end, depth: parent.depth + 1 };
  parent.body.push(node);
  return node;
}

function isFollowingDeclaration(parent, node, token) {
  // A missing semicolon must not swallow subsequent, independently authored declarations.
  if (token.kind !== 'word' || token.at.column > node.name.at.column ||
      token.at.line <= (node.args.at(-1) ?? node.name).at.line) return false;
  if (nextIn(node.forms, node.args).some(expected => accepts(expected, token))) return false;
  return childDeclarations(parent).some(child => keyword(token.value, child.name));
}

function draftTree(tokens, length, declarations) {
  const root = { body: [], end: length, declarations, depth: 0 };
  let parent = root;
  let node;
  let skipped = 0;
  for (const token of tokens) {
    if (token.kind === 'space' || token.kind === 'comment' || token.kind === 'end') continue;
    const symbol = token.kind === 'symbol' ? token.value : '';
    if (skipped) {
      if (symbol === '{') skipped += 1;
      if (symbol === '}') skipped -= 1;
    } else if (symbol === '{' && node) {
      node.headerEnd = token.start;
      if (node.depth > maximumBlockDepth) {
        node.end = token.start;
        skipped = 1;
      } else {
        node.bodyStart = token.end;
        parent = node;
      }
      node = undefined;
    } else if (symbol === '}' || symbol === ';') {
      if (node) node.headerEnd = node.end = token.start;
      node = undefined;
      if (symbol === '}' && parent.parent) {
        parent.bodyEnd = token.start;
        parent.end = token.end;
        parent = parent.parent;
      }
    } else if (node && isFollowingDeclaration(parent, node, token)) {
      node.headerEnd = node.end = token.start;
      node = addStatement(parent, token, length);
    } else if (node) node.args.push(token);
    else if (token.kind === 'word') node = addStatement(parent, token, length);
  }
  return root;
}

function headerAt(parent, start) {
  for (const node of parent.body) {
    if (start < node.name.start) break;
    if (start <= node.headerEnd) return { parent, node };
    if (node.bodyStart !== undefined && start >= node.bodyStart && start <= (node.bodyEnd ?? node.end)) {
      return headerAt(node, start);
    }
  }
  return { parent };
}

function highlightTokens(tokens, root) {
  const kinds = new Map();
  function annotate(node) {
    if (node.forms.length || childDeclarations(node.parent).some(entry => named(node, entry.name))) {
      kinds.set(node.name.start, 'keyword');
    }
    const seen = [];
    for (const token of node.args) {
      const context = nextIn(node.forms, seen).find(spec => spec.choices && accepts(spec, token));
      if (context && token.kind === 'word') kinds.set(token.start, context.kind);
      seen.push(token);
    }
    for (const child of node.body) annotate(child);
  }
  for (const node of root.body) annotate(node);
  return tokens.flatMap(token => {
    const lexical = { comment: 'comment', string: 'string', number: 'number', symbol: 'symbol' }[token.kind];
    const kind = kinds.get(token.start) ?? lexical;
    return kind ? [{ kind, start: token.start, end: token.end }] : [];
  });
}

function tokenAt(tokens, start, end) {
  const first = tokens.find(token => token.start <= start && token.end >= end && wordLike.has(token.kind));
  if (first?.start === start && start === end) return first;
  return first ?? (start === end ? undefined : null);
}

function prefixOf(source, token, start) {
  if (!token) return '';
  const raw = source.slice(token.start, start);
  if (token.kind !== 'string' || !raw) return raw;
  if (!token.incomplete && start === token.end) return token.value;
  try { return JSON.parse(`${raw}"`); }
  catch { return raw.slice(1); }
}

function replacementEnd(source, token, end) {
  if (!token?.unterminated) return token?.end ?? end;
  // The lexer sees the remaining line as a string. Leave separators and later text intact.
  const remainingIdentifier = source.slice(end, token.end).match(/^[A-Za-z0-9_.@/-]*/u)[0];
  return end + remainingIdentifier.length;
}

function candidates(expected, catalog, selected) {
  if (expected.domain) return catalog(expected.domain).map(option => ({
    ...option, insert: selected?.kind === 'string' ? JSON.stringify(option.label) : referenceText(option.label),
  }));
  // Delimiters already have direct keys. Suggest only words, values, and units.
  return expected.kind === 'symbol' ? [] : (expected.choices ?? []).map(label => ({
    label, insert: expected.kind === 'choice' && selected?.kind === 'string' ? JSON.stringify(label) : label,
    detail: { keyword: 'Keyword', unit: 'Unit', choice: 'Value' }[expected.kind],
  }));
}

/** Read incomplete source without applying it. Ranges are UTF-16 offsets, as on a textarea. */
export function readArchitectureDslDraft(source, view) {
  const grammar = viewGrammar(view);
  if (!grammar || source.length > maximumSourceLength) return { highlights: [], suggest: () => null };
  const [name, codec] = grammar;
  const tokens = scanDsl(source, { tolerateEdits: true });
  const root = draftTree(tokens, source.length, [{ name, forms: codec.forms }]);

  function suggest(model, start, end = start) {
    const replaced = tokenAt(tokens, start, end);
    if (replaced === null || tokens.some(token => matchesKind(token, 'comment') &&
      start > token.start && (start < token.end || start === token.end && !token.value.endsWith('*/')))) return null;
    const from = replaced?.start ?? start;
    const to = replacementEnd(source, replaced, end);
    const { parent, node } = headerAt(root, from);
    const atName = !node || node.name.start === from;
    const before = atName ? [] : node.args.filter(token => token.end <= from);
    const expected = atName
      ? childDeclarations(parent).map(child => literalSyntax(child.name))
      : nextIn(node.forms, before);
    const prefix = prefixOf(source, replaced, start).toLowerCase();
    const catalog = visibleDslSymbols({ model, view, root, parent, node });
    const options = new Map();
    for (const option of expected.flatMap(item => candidates(item, catalog, replaced))) {
      if (option.label.toLowerCase().startsWith(prefix) && (start !== to || option.insert !== source.slice(from, to))) {
        options.set(option.insert, option);
      }
    }
    return options.size ? { from, to, options: [...options.values()] } : null;
  }

  return { highlights: highlightTokens(tokens, root), suggest };
}
