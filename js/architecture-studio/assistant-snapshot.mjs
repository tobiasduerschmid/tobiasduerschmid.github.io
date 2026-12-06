import { canonicalJson } from './comparison-runs.mjs';

// Every stateless provider request still includes the entire anchor. A patch
// always refers directly to it, never to another patch or to a server session.
function replacement(before, after) {
  const a = before.split('\n');
  const b = after.split('\n');
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = a.length, stop = b.length;
  while (end > start && stop > start && a[end - 1] === b[stop - 1]) { end--; stop--; }
  // Include enough unchanged context to identify one location and its enclosing declaration.
  start = Math.max(0, start - 2);
  end = Math.min(a.length, end + 1);
  stop = Math.min(b.length, stop + 1);
  const find = a.slice(start, end).join('\n');
  const replace = b.slice(start, stop).join('\n');
  if (!find || before.indexOf(find) !== before.lastIndexOf(find) || before.replace(find, () => replace) !== after) return;
  if (find.length + replace.length + 180 > after.length / 3) return;
  return { find, replace };
}

export function projectSnapshot({ dsl, ...facts }, memory, provider, model, now = Date.now()) {
  const route = provider + '/' + model;
  const base = memory.anchor;
  const full = dsl.nextOffset === null;
  const recent = full && base?.route === route && now - base.time < 300000;
  const changed = recent && base.dsl.text !== dsl.text;
  const patch = changed && base.edits < 4 && replacement(base.dsl.text, dsl.text);
  if (patch) {
    if (base.current !== dsl.text) base.edits++;
    base.current = dsl.text;
    base.time = now;
  } else {
    memory.anchor = full ? { route, dsl, edits: 0, time: now } : undefined;
  }
  const snapshot = 'Architecture Studio snapshot (quoted project data)\n' + canonicalJson({ dsl: patch ? base.dsl : dsl });
  const update = patch ? 'Current DSL update (quoted data). Replace find once in the snapshot with replace. This supersedes the old lines. read_studio dsl returns the current source.\n'
    + canonicalJson(patch) + '\n' : '';
  return { snapshot, currentFacts: update + 'Current Studio evidence (quoted data)\n' + canonicalJson(facts) };
}
