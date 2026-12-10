// What differs between two design documents: elements added, removed or changed, compared by id, with each changed
// property as a dotted path and both values. Diagram positions are not differences. Pure: two documents in, plain data out.
import { mixText } from './workload-summary.mjs';

/** Element lists compared by id, in the order a difference list names them, with their words. */
const elementKinds = [
  ['eventTypes', 'Event type'], ['types', 'Component type'], ['instances', 'Component'], ['connections', 'Connection'], ['connectorTypes', 'Connector type'],
  ['connectorInstances', 'Connector'], ['hosts', 'Host'], ['networkLinks', 'Network link'], ['sites', 'Site'], ['siteLinks', 'Site link'],
  ['workloads', 'Workload'], ['assemblyLibrary', 'Assembly definition'], ['assemblies', 'Assembly'], ['tacticApplications', 'Tactic'],
  ['styleClaims', 'Style claim'],
];
/** Other top-level keys, each one entry; a key not named here is listed under its own name, after these. */
const settingKinds = [['experiment', 'Run settings'], ['title', 'Design name'], ['eventSizes', 'Event sizes'], ['review', 'Architecture review']];
/** The document format and the diagram positions are not differences in the design. */
const ignoredKeys = new Set(['version', 'diagramLayout']);

const words = new Map([...elementKinds, ...settingKinds]);

export function differenceSubject(kind, id) {
  return [words.get(kind) ?? kind, id].filter(value => value != null).join(' ');
}

/** Properties compared as one value, since they read as one: an event type's parents and a workload's arrival mix. */
const wholeValues = new Set(['parents', 'mix']);

/**
 * Every leaf of a value by dotted path. An empty list or object is a leaf of its own, so an explicit empty list
 * differs from an omitted one; an undefined value is the same as an omitted one.
 */
function leaves(value, path = '', found = new Map()) {
  if (value === undefined) return found;
  if (value && typeof value === 'object' && Object.keys(value).length && !wholeValues.has(path)) {
    for (const [key, item] of Object.entries(value)) leaves(item, path ? `${path}.${key}` : key, found);
  } else {
    found.set(path, value);
  }
  return found;
}

/** The properties that differ, the reference's paths first: `{ path, before, after }`, undefined for an unset side. */
function changedProperties(before, after) {
  const earlier = leaves(before);
  const later = leaves(after);
  const paths = [...new Set([...earlier.keys(), ...later.keys()])];
  return paths
    .filter(path => JSON.stringify(earlier.get(path)) !== JSON.stringify(later.get(path)))
    .map(path => ({ path, before: earlier.get(path), after: later.get(path) }));
}

function difference(kind, id, before, after) {
  if (before === undefined) return after === undefined ? null : { kind, id, change: 'added', properties: [] };
  if (after === undefined) return { kind, id, change: 'removed', properties: [] };
  const properties = changedProperties(before, after);
  return properties.length ? { kind, id, change: 'changed', properties } : null;
}

function elementDifferences(kind, reference, other) {
  const byId = list => new Map((Array.isArray(list) ? list : []).map(element => [element.id, element]));
  const before = byId(reference[kind]);
  const after = byId(other[kind]);
  return [...new Set([...before.keys(), ...after.keys()])].map(id => difference(kind, id, before.get(id), after.get(id)));
}

function settingKeys(reference, other) {
  const listed = new Set(elementKinds.map(([kind]) => kind));
  const named = settingKinds.map(([kind]) => kind);
  const rest = [...new Set([...Object.keys(reference), ...Object.keys(other)])]
    .filter(key => !listed.has(key) && !ignoredKeys.has(key) && !named.includes(key))
    .sort();
  return [...named, ...rest];
}

/**
 * What `other` changes against `reference`: `[{ kind, id, change: 'added' | 'removed' | 'changed', properties }]`.
 * Elements are compared by id and listed by kind; every other top-level key is one entry with `id` null.
 */
export function designDifferences(reference, other) {
  return [
    ...elementKinds.flatMap(([kind]) => elementDifferences(kind, reference, other)),
    ...settingKeys(reference, other).map(key => difference(key, null, reference[key], other[key])),
  ].filter(Boolean);
}

const valueText = value => (value === undefined ? 'unset' : typeof value === 'string' ? value : JSON.stringify(value));
const ordinal = index => Number(index) + 1;
const typeValue = unset => value => (value === undefined ? unset : value);

/**
 * Paths that read as words, each with how its values read: `[pattern, label(match), value]`. The event type paths say
 * what an unset type means.
 */
const pathWords = [
  [/^responsibilities\.(\d+)(?:\.(\w+))?$/, ([, index, field]) => `Responsibility ${ordinal(index)}${field ? `: ${field}` : ''}`, valueText],
  [/^parents$/, () => 'Is a', value => (value?.length ? value.join(' and ') : 'none')],
  [/^handlers\.(\d+)\.event$/, ([, rule]) => `Rule ${ordinal(rule)}: type`, typeValue('any')],
  [/^handlers\.(\d+)\.outcomes\.(\d+)\.emitAs\.([^.]+)$/,
    ([, rule, outcome, output]) => `Rule ${ordinal(rule)}, outcome ${ordinal(outcome)}: type sent on ${output}`, typeValue('the default')],
  [/^mix$/, () => 'Arrival mix', value => (value === undefined ? 'the target’s type' : mixText(value))],
  [/^completionEvent$/, () => 'Completion type', typeValue('any')],
  [/^observations\.(\d+)\.event$/, ([, milestone]) => `Milestone ${ordinal(milestone)}: type`, typeValue('any')],
];

/** A property path as a student reads it, and how its values read: `responsibilities.0.kind` is "Responsibility 1: kind". */
function pathReading(path) {
  for (const [pattern, label, value] of pathWords) {
    const match = pattern.exec(path);
    if (match) return { label: label(match), value };
  }
  return { label: path, value: valueText };
}

/** One difference as a sentence: "Host spare removed.", "Component type Decoder changed: path from 800 to 400." */
export function differenceText({ kind, id, change, properties }) {
  const subject = differenceSubject(kind, id);
  if (change !== 'changed') return `${subject} ${change}.`;
  const changes = properties.map(({ path, before, after }) => {
    const { label, value } = pathReading(path);
    return `${label ? `${label} ` : ''}from ${value(before)} to ${value(after)}`;
  });
  return `${subject} changed: ${changes.join('; ')}.`;
}
