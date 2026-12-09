/**
 * The student's own work on a guided tour, kept over the tour's designs: what the student changed, as a list of
 * operations on the Studio's structured project (its versions and their designs), so that it can be laid over every
 * scene the tour shows. Pure: no DOM, no storage.
 *
 * An operation is { path, base, value } or { path, base, deleted: true } or { path, added: true, value }:
 * - `path` addresses the spot by names, never by position: an object key is a string; a record of a list is
 *   { key, id }, the list's key field (`id`, `name` for versions, `input` for a type's handlers) and its value. A list
 *   whose items have no key field (responsibilities, outcomes, emitted ports) is one value.
 * - `base` is the tour's value there when the student changed it; an added record has none.
 *
 * Laying the operations over a scene (`applyDelta`): an operation applies only where the scene still has its `base`
 * (the tour has not changed that spot itself) and where its parent exists; any other is skipped for that scene and
 * kept for the others.
 *
 * Same records: a record the student added is the same record as one of the scene's with the same kind (list) and id,
 * never a second one; a connection is also the same as one that joins the same two ports, whatever its id, and then
 * takes the scene's id. The student's fields stand, except those the tour changed in that record after it first made
 * it (`firstOf`), which are the tour's. A merged record the scene's design cannot take (`accept`) leaves the tour's.
 *
 * Versions: an operation in a version's design also carries `versions`, the names of the project's versions when the
 * student made it. A version the tour makes later is a copy of the open one, which the student's work was part of, so
 * the operation applies to it too; a version that existed then keeps to its own work. A version the student made
 * carries `since`, the place in the tour where it was made, and shows only over scenes from there on. Which version is
 * open is never kept: every scene opens its own.
 *
 * Valid designs: where the student's work laid over a scene leaves a design that does not read (a component of a type
 * the student deleted or renamed), that work is set aside for that scene, record by record, the latest first, and
 * applyDelta reports it as `refused`, which `refusedParts` puts in words for the panel. A renaming of one of the
 * tour's records goes as one; where the tour has changed that record or refers to it, the tour's name comes back.
 */

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Whether `a` and `b` are the same data. */
export function sameData(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, index) => sameData(item, b[index]));
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}

/** The key field of a list whose items are all records named by it, or null for a list kept as one value. */
function keyOf(...lists) {
  const items = lists.flat();
  if (!items.length || !items.every(isRecord)) return null;
  return ['id', 'name', 'input'].find(key => items.every(item => typeof item[key] === 'string')) ?? null;
}

const sameStep = (a, b) => (isRecord(a) ? isRecord(b) && a.key === b.key && a.id === b.id : a === b);
const startsWith = (path, prefix) => prefix.length <= path.length && prefix.every((step, index) => sameStep(step, path[index]));

/** The value at `path` in `data`, or undefined. */
export function valueAt(data, path) {
  let value = data;
  for (const step of path) {
    if (isRecord(step)) value = Array.isArray(value) ? value.find(item => item?.[step.key] === step.id) : undefined;
    else value = isRecord(value) ? value[step] : undefined;
    if (value === undefined) return undefined;
  }
  return value;
}

/** The operations that turn `from` into `to`, addressed from `path`. */
export function diffData(from, to, path = []) {
  if (sameData(from, to)) return [];
  if (isRecord(from) && isRecord(to)) {
    return [...new Set([...Object.keys(from), ...Object.keys(to)])].flatMap(key => {
      if (!Object.hasOwn(to, key)) return [{ path: [...path, key], base: from[key], deleted: true }];
      if (!Object.hasOwn(from, key)) return [{ path: [...path, key], added: true, value: to[key] }];
      return diffData(from[key], to[key], [...path, key]);
    });
  }
  const key = Array.isArray(from) && Array.isArray(to) ? keyOf(from, to) : null;
  if (!key) return [{ path, base: from, value: to }];
  const ids = list => new Map(list.map(item => [item[key], item]));
  const before = ids(from);
  const after = ids(to);
  return [
    ...from.filter(item => !after.has(item[key])).map(item => ({ path: [...path, { key, id: item[key] }], base: item, deleted: true })),
    ...to.flatMap(item => {
      const step = { key, id: item[key] };
      if (!before.has(item[key])) return [{ path: [...path, step], added: true, value: item }];
      return diffData(before.get(item[key]), item, [...path, step]);
    }),
  ];
}

/** Whether `record` is a connection: it joins two ports, `from` and `to`. */
const joins = record => typeof record?.from === 'string' && typeof record?.to === 'string';

/**
 * The scene's record that is the same as the student's `record` in `list` (named by `key`): the same id, or, for a
 * connection, the same two ports.
 */
function sameRecordIn(list, key, record) {
  return list.find(item => item[key] === record[key])
    ?? (joins(record) ? list.find(item => joins(item) && item.from === record.from && item.to === record.to) : undefined);
}

/**
 * The student's `record` over the tour's `tours` (the scene's same record, `first` the tour's when it first made it):
 * the student's fields, the tour's id, and the tour's value wherever the tour changed it since it first made it.
 */
function mergedRecord(tours, record, key, first) {
  const merged = { ...tours, ...record, [key]: tours[key] };
  if (!first) return merged;
  for (const field of Object.keys(tours)) if (!sameData(tours[field], first[field])) merged[field] = tours[field];
  return merged;
}

/** `data` with `value` at `path` (deleted when `value` is undefined); its parent must exist. A copy on the way. */
function withValueAt(data, path, value) {
  if (!path.length) return value;
  const [step, ...rest] = path;
  if (isRecord(step)) {
    const index = data.findIndex(item => item?.[step.key] === step.id);
    if (!rest.length) {
      if (value === undefined) return data.filter((_item, at) => at !== index);
      return index < 0 ? [...data, value] : data.map((item, at) => (at === index ? value : item));
    }
    return data.map((item, at) => (at === index ? withValueAt(item, rest, value) : item));
  }
  if (!rest.length) {
    const { [step]: _gone, ...others } = data;
    return value === undefined ? others : { ...data, [step]: value };
  }
  return { ...data, [step]: withValueAt(data[step], rest, value) };
}

/** Whether `data` has the parent of `path`, the container an operation there changes. */
function hasParent(data, path) {
  const parent = valueAt(data, path.slice(0, -1));
  return isRecord(path.at(-1)) ? Array.isArray(parent) : isRecord(parent);
}

/**
 * The record an operation belongs to: its path up to the first record of a list below the project's versions (a whole
 * version for a version made or removed), as a key. The unit in which the student's work is set aside for a scene.
 */
function recordKey(path) {
  const index = path.findIndex((step, at) => at > 1 && isRecord(step));
  return JSON.stringify(index < 0 ? path : path.slice(0, index + 1));
}

/**
 * The student's renamings among `delta`: a record deleted and a record added in the same list with the same content
 * but the key, as Map(added operation → deleted operation).
 */
function renamings(delta) {
  const pairs = new Map();
  const deleted = delta.filter(operation => operation.deleted && isRecord(operation.path.at(-1)) && isRecord(operation.base));
  for (const added of delta.filter(operation => operation.added && isRecord(operation.path.at(-1)) && isRecord(operation.value))) {
    const { key } = added.path.at(-1);
    const same = deleted.find(gone => !pairs.has(gone) && startsWith(added.path.slice(0, -1), gone.path.slice(0, -1))
      && gone.path.length === added.path.length && sameData({ ...gone.base, [key]: '' }, { ...added.value, [key]: '' }));
    if (same) pairs.set(added, same).set(same, added);
  }
  return pairs;
}

/**
 * Lay `delta` over `data` (a scene's project). Returns { data, applied, delta, refused }: `applied` are the operations
 * that applied there, `delta` is `delta` with the scene's ids taken by records of the student's that are the same as
 * the scene's, and `refused` lists the parts of the student's work this scene shows the tour's records for instead, as
 * [{ operations, renamed?: { kind, from, to } }].
 *
 * Options: `firstOf(path)`, the tour's record at `path` in the first scene that has it (for same records); `accept(data)`,
 * whether the scene can take the result (every design in it still reads as valid); `at`, the scene's place in the
 * tour's order: a version the student made is laid only over scenes at or after the place it was made (`since`).
 *
 * Where the result is not accepted, the student's work is set aside for this scene record by record, the latest first,
 * until it is; it stays in `delta` for the other scenes. A student's renaming of one of the tour's records (deleted
 * and added again under another key, with the same content) goes as one: where the tour has changed or still refers to
 * that record, its own name comes back.
 */
export function applyDelta(data, delta, { firstOf = () => undefined, accept = () => true, at = Infinity } = {}) {
  const shown = delta.filter(operation => !(operation.since > at));
  const pairs = renamings(shown);
  const unitOf = operation => recordKey((pairs.has(operation) && operation.added ? pairs.get(operation) : operation).path);
  const setAside = new Set();
  let laid = layAll(data, delta, { firstOf, accept, pairs, skip: operation => !shown.includes(operation) || setAside.has(unitOf(operation)) });
  while (!accept(laid.data)) {
    const latest = laid.applied.map(operation => operation.source).filter(Boolean).at(-1);
    if (!latest) return { data, applied: [], delta: laid.delta, refused: [...laid.refused, ...setAsideParts()] };
    setAside.add(unitOf(latest));
    laid = layAll(data, delta, { firstOf, accept, pairs, skip: operation => !shown.includes(operation) || setAside.has(unitOf(operation)) });
  }
  return { data: laid.data, applied: laid.applied.map(({ source: _from, ...operation }) => operation), delta: laid.delta,
    refused: [...laid.refused, ...setAsideParts()] };

  /** The parts of the student's work set aside for this scene, one per record. */
  function setAsideParts() {
    return [...setAside].map(unit => {
      const operations = shown.filter(operation => unitOf(operation) === unit);
      const added = operations.find(operation => pairs.has(operation) && operation.added);
      return added ? { operations, renamed: renamedRecord(added, pairs.get(added)) } : { operations };
    });
  }
}

/** The kind of record of each list, in the words the Studio uses for it. */
const recordKinds = {
  types: 'type', instances: 'component', connections: 'connector', connectorInstances: 'connector', hosts: 'host',
  workloads: 'workload', requirements: 'requirement', scenarios: 'scenario', versions: 'version', connectorTypes: 'connector type',
};

/** The kind of the record an operation's path reaches, such as `type`, or the field it changes. */
function recordKind(path) {
  const index = path.findIndex((step, at) => at > 1 && isRecord(step));
  if (index < 0) return path.length <= 2 ? 'version' : String(path.at(-1));
  return recordKinds[path[index - 1]] ?? String(path[index - 1]);
}

/**
 * The parts of the student's work a scene could not take (`refused` of applyDelta), in words for the panel: "the type
 * Order", or for a renaming "the name Order for the type Orders".
 */
export function refusedParts(refused) {
  const parts = refused.map(({ operations, renamed }) => {
    if (renamed) return `the name ${renamed.to} for the ${renamed.kind} ${renamed.from}`;
    const [operation] = operations;
    const index = operation.path.findIndex((step, at) => at > 1 && isRecord(step));
    if (index < 0) return operation.path.length <= 2 ? `the version ${operation.path[1].id}` : `the ${recordKind(operation.path)}`;
    return `the ${recordKind(operation.path)} ${operation.path[index].id}`;
  });
  return [...new Set(parts)];
}

/**
 * `data` with the value `source` has at `path` (removed where `source` has none). Where `data` lacks the parent of
 * `path`, `data` as it is.
 */
export function withValueFrom(data, source, path) {
  return hasParent(data, path) ? withValueAt(data, path, valueAt(source, path)) : data;
}

/** A renaming as words: { kind, from, to }. */
function renamedRecord(added, deleted) {
  const last = added.path.at(-1);
  return { kind: recordKind(added.path), from: deleted.path.at(-1).id, to: last.id };
}

/** One laying of `delta` over `data` for applyDelta: operations `skip` names are left out (they stay in `delta`). */
function layAll(data, delta, { firstOf, accept, pairs, skip }) {
  let result = data;
  const applied = [];
  const refused = [];
  // `source`: the student's operation an applied one came from, the unit applyDelta sets aside.
  let source = null;
  const kept = delta.map(operation => {
    if (skip(operation)) return operation;
    source = operation;
    if (pairs.has(operation) && operation.added && !renamingApplies(pairs.get(operation))) return operation;
    const own = layOne(operation);
    for (const copy of laterCopies(operation)) layOne(copy);
    return own;
  });
  return { data: result, applied, delta: kept, refused };

  /**
   * Whether the deletion half of a renaming applies here: the scene's record is still the one the student renamed.
   * Where the tour has changed it since, its name comes back, and the student is told.
   */
  function renamingApplies(deleted) {
    if (applied.some(operation => operation.source === deleted)) return true;
    const here = valueAt(result, deleted.path);
    // A scene from before the tour made the record shows neither half; one that still has it unchanged, both.
    if (here === undefined || sameData(here, deleted.base)) return here !== undefined;
    refused.push({ operations: [deleted, pairs.get(deleted)], renamed: renamedRecord(pairs.get(deleted), deleted) });
    return false;
  }

  /** The operation for each version the tour made after the student's work: copies of the version it was made in. */
  function laterCopies(operation) {
    const [first, version, ...rest] = operation.path;
    if (first !== 'versions' || !operation.versions) return [];
    return (result.versions ?? []).map(entry => entry.name).filter(name => !operation.versions.includes(name))
      .map(name => ({ ...operation, path: [first, { ...version, id: name }, ...rest] }));
  }

  /** A record the student added, where the scene has the same record: merged into it, under the scene's id. */
  function layOnSame(operation, same) {
    const last = operation.path.at(-1);
    const path = [...operation.path.slice(0, -1), { ...last, id: same[last.key] }];
    const merged = mergedRecord(same, operation.value, last.key, firstOf(path));
    const named = { ...operation, path, value: { ...operation.value, [last.key]: same[last.key] } };
    if (sameData(merged, same)) return named;
    const next = withValueAt(result, path, merged);
    if (!accept(next)) {
      refused.push({ operations: [operation] });
      return named;
    }
    result = next;
    applied.push({ ...named, base: same, value: merged, source });
    return named;
  }

  /** Lay `operation` over `result`; returns it, with a fresh id when it added a record under one. */
  function layOne(operation) {
    const { path } = operation;
    if (!hasParent(result, path)) return operation;
    const here = valueAt(result, path);
    if (operation.added) {
      const last = path.at(-1);
      const same = isRecord(last) ? sameRecordIn(valueAt(result, path.slice(0, -1)), last.key, operation.value) : undefined;
      if (same) return layOnSame(operation, same);
      if (here !== undefined) return operation;
      result = withValueAt(result, path, operation.value);
      applied.push({ ...operation, source });
      return operation;
    }
    if (!sameData(here, operation.base)) return operation;
    result = withValueAt(result, path, operation.deleted ? undefined : operation.value);
    applied.push({ ...operation, source });
    return operation;
  }
}

/**
 * Fold the student's new work into `delta`. `shown` is the project the tour showed (its scene with the operations
 * that applied there laid over it), `pure` that scene alone and `live` the project now: the changes from `shown` to
 * `live` are the student's new work, each with the tour's own value (from `pure`) as its base.
 * - A change inside a record the student added changes that addition; deleting it drops it.
 * - A change where the student changed something before replaces that change; changed back to the tour's value, it is
 *   gone.
 * - A change that covers earlier changes (a record deleted whose fields were changed) replaces them.
 */
export function mergeDelta(delta, { shown, pure, live, at }) {
  let result = [...delta];
  const versions = (live.versions ?? []).map(entry => entry.name);
  const stamped = operation => {
    if (operation.path[0] !== 'versions') return operation;
    const madeHere = operation.added && operation.path.length === 2 && at !== undefined;
    return { ...operation, versions, ...(madeHere && { since: at }) };
  };
  for (const change of diffData(shown, live)) {
    const { path } = change;
    // Which version is open is where the student is, not their work: each scene opens its own.
    if (path[0] === 'open') continue;
    const owner = result.find(operation => operation.added && startsWith(path, operation.path) && path.length >= operation.path.length);
    if (owner) {
      const rest = path.slice(owner.path.length);
      if (!rest.length && change.deleted) {
        result = result.filter(operation => operation !== owner);
        continue;
      }
      const value = withValueAt(owner.value, rest, change.deleted ? undefined : change.value);
      result = result.map(operation => (operation === owner ? { ...owner, value } : operation));
      continue;
    }
    result = result.filter(operation => !startsWith(operation.path, path));
    const base = valueAt(pure, path);
    if (change.deleted) {
      if (base !== undefined) result.push(stamped({ path, base, deleted: true }));
    } else if (base === undefined) {
      result.push(stamped({ path, added: true, value: change.value }));
    } else if (!sameData(base, change.value)) {
      result.push(stamped({ path, base, value: change.value }));
    }
  }
  return result;
}

/** The canvas positions of every version of a project, by version name: { main: diagramLayout, … }. */
export const layoutsOf = project => Object.fromEntries((project?.versions ?? []).map(entry => [entry.name, entry.design?.diagramLayout]));

/**
 * `live` with the canvas positions that are the student's own: where the Studio placed an element by itself (on
 * showing a scene, or for an element the tour added) is not the student's work, so each design's `diagramLayout` is
 * the one `shown` had, with only the positions that differ from `seen` (the positions as the tour last left them)
 * taken from `live`. A layout is `{ <view>: { <element>: position } }`.
 */
export function withStudentLayout(live, shown, seen) {
  const shownLayouts = layoutsOf(shown);
  return {
    ...live,
    versions: live.versions.map(entry => {
      const { diagramLayout, ...design } = entry.design;
      const layout = structuredClone(shownLayouts[entry.name] ?? {});
      const before = seen?.[entry.name] ?? {};
      for (const [view, positions] of Object.entries(diagramLayout ?? {})) {
        for (const [element, position] of Object.entries(positions ?? {})) {
          if (sameData(before[view]?.[element], position)) continue;
          layout[view] = { ...layout[view], [element]: position };
        }
      }
      return { ...entry, design: Object.keys(layout).length ? { ...design, diagramLayout: layout } : design };
    }),
  };
}

/**
 * Whether an operation lies where it cannot change the simulation: a design's requirements and scenarios (`review`),
 * its title, its canvas positions, and a type's purpose and responsibilities.
 */
function harmless(path) {
  const inDesign = path.findIndex(step => step === 'design');
  if (inDesign < 0) return false;
  const [first, , field] = path.slice(inDesign + 1);
  if (first === 'review' || first === 'title' || first === 'diagramLayout') return true;
  return first === 'types' && (field === 'purpose' || field === 'responsibilities');
}

/** Whether operations that applied to a scene can change its results, so the narrated numbers may not hold. */
export const changesResults = applied => applied.some(operation => !harmless(operation.path));

/**
 * `delta` without the student's work on the records at `places` (paths of records, such as a type in a version): an
 * operation inside one of them is dropped, and one that covers one (a whole list or version it added or replaced)
 * keeps its value without that record. What a turn's task is about, where the tour finishes it with its own.
 */
export function withoutRecords(delta, places) {
  return delta.flatMap(operation => {
    if (places.some(place => startsWith(operation.path, place))) return [];
    let { value } = operation;
    for (const place of places.filter(candidate => startsWith(candidate, operation.path) && candidate.length > operation.path.length)) {
      const rest = place.slice(operation.path.length);
      if (value !== undefined && hasParent(value, rest)) value = withValueAt(value, rest, undefined);
    }
    return [value === operation.value ? operation : { ...operation, value }];
  });
}
