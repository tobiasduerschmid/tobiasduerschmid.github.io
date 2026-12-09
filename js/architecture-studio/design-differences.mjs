// What differs between two design documents: elements added, removed or changed, compared by id, with each changed
// property as a dotted path and both values. Diagram positions are not differences. Pure: two documents in, plain data out.

/** Element lists compared by id, in the order a difference list names them, with their words. */
const elementKinds = [
  ['types', 'Component type'], ['instances', 'Component'], ['connections', 'Connection'], ['connectorTypes', 'Connector type'],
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

/**
 * Every leaf of a value by dotted path. An empty list or object is a leaf of its own, so an explicit empty list
 * differs from an omitted one; an undefined value is the same as an omitted one.
 */
function leaves(value, path = '', found = new Map()) {
  if (value === undefined) return found;
  if (value && typeof value === 'object' && Object.keys(value).length) {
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
/** A property path as a student reads it: a component type's `responsibilities.0.kind` is "Responsibility 1: kind". */
function pathText(path) {
  const responsibility = /^responsibilities\.(\d+)(?:\.(\w+))?$/.exec(path);
  if (!responsibility) return path;
  const [, index, field] = responsibility;
  return `Responsibility ${Number(index) + 1}${field ? `: ${field}` : ''}`;
}

/** One difference as a sentence: "Host spare removed.", "Component type Decoder changed: path from 800 to 400." */
export function differenceText({ kind, id, change, properties }) {
  const subject = differenceSubject(kind, id);
  if (change !== 'changed') return `${subject} ${change}.`;
  const changes = properties.map(({ path, before, after }) => `${path ? `${pathText(path)} ` : ''}from ${valueText(before)} to ${valueText(after)}`);
  return `${subject} changed: ${changes.join('; ')}.`;
}
