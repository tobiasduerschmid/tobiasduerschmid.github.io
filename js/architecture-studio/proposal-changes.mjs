import { differenceSubject } from './design-differences.mjs';
import { canonicalJson } from './comparison-runs.mjs';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keyed = list => list.every(item => record(item) && typeof item.id === 'string') &&
  new Set(list.map(item => item.id)).size === list.length;
const pathName = part => record(part) ? part.id : String(part);

// These records are dictionaries of independent named values, even when one side omits the dictionary.
const dictionaryKeys = new Set(['eventSizes', 'weights', 'hosts', 'review']);

/** An existing anonymous item moving to a different position makes index-by-index field edits ambiguous. */
function movedItems(before, after, name) {
  function signature(item) {
    if (name === 'handlers') return canonicalJson([item.input, item.state, item.requestClass]);
    if (name === 'routes' || name === 'heartbeats' || name === 'assertions') return canonicalJson(item.output);
    if (name === 'elements') return canonicalJson([item.element, item.scope]);
    if (name === 'attachments') return canonicalJson([item.role, item.endpoint]);
    return canonicalJson(item);
  }
  const earlier = before.map(signature), later = after.map(signature);
  const displaced = new Set(earlier.filter((key, i) => key !== later[i]));
  return later.some((key, i) => key !== earlier[i] && displaced.has(key));
}

/** Insert items unique to the secondary order beside their nearest following member of the primary order. */
function combinedOrder(primary, secondary) {
  const incoming = new Set(primary);
  const before = new Map();
  let anchor;
  for (const id of [...secondary].reverse()) {
    if (incoming.has(id)) anchor = id;
    else {
      if (!before.has(anchor)) before.set(anchor, []);
      before.get(anchor).push(id);
    }
  }
  return [...primary.flatMap(id => [...(before.get(id) ?? []).reverse(), id]), ...(before.get(undefined) ?? []).reverse()];
}

/** Compare named elements by ID, independent settings by property, and ordered anonymous sequences by position.
 * Each merge reads the immutable originals, so revisiting a decision cannot shift a later edit onto another item. */
export function proposalChanges(baseline, candidate) {
  const changes = [];

  function hunk(before, after, segments, order = false) {
    const kind = segments[0];
    const id = record(segments[1]) ? segments[1].id : null;
    const path = segments.slice(id === null ? 1 : 2).map(pathName).join('.');
    const section = { requirements: 'Functional requirement', scenarios: 'Quality attribute scenario' }[segments[1]];
    const field = kind === 'review' && section && record(segments[2])
      ? [section + ' ' + segments[2].id, ...segments.slice(3).map(pathName)].join(' · ')
      : [differenceSubject(kind, id), path].filter(Boolean).join(' · ');
    const change = before === undefined ? 'added' : after === undefined ? 'removed' : 'changed';
    const index = changes.push({ kind, id, path, segments, before, after, change,
      label: order ? field + ' · order' : field }) - 1;
    return include => include(index) ? after : before;
  }

  function compare(before, after, path) {
    if (before === after) return () => before;
    // Switching a criterion between prose and Given/When/Then is a single decision.
    if (path.at(-2) === 'criteria' && record(before) && record(after) &&
        Object.hasOwn(before, 'markdown') !== Object.hasOwn(after, 'markdown')) {
      return hunk(before, after, path);
    }
    const start = changes.length;
    const optionalDictionary = dictionaryKeys.has(path.at(-1)) && (
      (before === undefined && record(after) && Object.keys(after).length > 0) ||
      (after === undefined && record(before) && Object.keys(before).length > 0));
    if ((record(before) && record(after)) || optionalDictionary) {
      const left = before ?? {}, right = after ?? {};
      const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])];
      const fields = keys.map(key => [key, compare(Object.hasOwn(left, key) ? left[key] : undefined,
        Object.hasOwn(right, key) ? right[key] : undefined, [...path, key])]);
      if (changes.length === start) return () => before;
      return include => {
        const entries = fields.map(([key, merge]) => [key, merge(include)]).filter(([, value]) => value !== undefined);
        return optionalDictionary && !entries.length ? undefined : Object.fromEntries(entries);
      };
    }
    const oldList = before ?? [], newList = after ?? [];
    if (Array.isArray(oldList) && Array.isArray(newList) && keyed(oldList) && keyed(newList) &&
        (oldList.length || newList.length) && before !== null && after !== null) {
      const oldItems = new Map(oldList.map(item => [item.id, item]));
      const newItems = new Map(newList.map(item => [item.id, item]));
      const oldIds = [...oldItems.keys()], newIds = [...newItems.keys()];
      const oldOrder = combinedOrder(oldIds, newIds), newOrder = combinedOrder(newIds, oldIds);
      const oldCommon = oldIds.filter(id => newItems.has(id)), newCommon = newIds.filter(id => oldItems.has(id));
      const reordered = oldCommon.some((id, i) => newCommon[i] !== id);
      const order = reordered ? hunk(oldCommon, newCommon, path, true) : null;
      const members = new Map(oldOrder.map(id => [id, compare(oldItems.get(id), newItems.get(id), [...path, { id }])]));
      if (changes.length === start) return () => before;
      return include => {
        const ids = order && order(include) === oldCommon ? oldOrder : newOrder;
        const values = ids.map(id => members.get(id)(include)).filter(value => value !== undefined);
        return values.length || (before !== undefined && after !== undefined) ? values : undefined;
      };
    }
    if (Array.isArray(before) && Array.isArray(after)) {
      if (canonicalJson(before) === canonicalJson(after)) return () => before;
      if (before.length === after.length && before.every(record) && after.every(record)) {
        if (movedItems(before, after, path.at(-1))) return hunk(before, after, path);
        const fields = before.map((item, index) => compare(item, after[index], [...path, index]));
        return include => fields.map(merge => merge(include));
      }
    }
    return hunk(before, after, path);
  }
  const compose = compare(baseline, candidate, []);
  return { changes, merge(include) {
    const selected = changes.map((_, index) => Boolean(include(index)));
    if (!selected.some(Boolean)) return baseline;
    if (selected.every(Boolean)) return candidate;
    return compose(index => selected[index]);
  } };
}
