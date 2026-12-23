/**
 * The given parts of an exercise: what a student's design must keep as the exercise's given design has it. Pure.
 *
 * `given` is a list of `{ path, name }`. A path's segments, separated by dots, step into the design document: a field
 * of a record, the `id` of a record in a list, or `*`, which stands for every record (or key) the given design has at
 * that place. `name` is what a refusal calls the part; `{id}` in it is the record a star stood for.
 *
 * A design keeps a path when the value the path selects in the given design is still there and equal. A list of
 * records with ids is equal as a set, so its order is free; every other value is equal when it has the same content.
 * A path of two or more segments must also hold in the design as the simulator runs it (`elaborate`), where a recorded
 * tactic has taken effect; a path that gives a whole list is read as authored only, because a tactic adds records
 * (replicas and their connections) that the student did not author.
 */

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim() !== '';
const hasId = item => isRecord(item) && typeof item.id === 'string';
const isRecordList = value => Array.isArray(value) && value.every(hasId);

/** The value one segment further into `value`: a record of a list by its id, or a field. */
function step(value, segment) {
  if (Array.isArray(value)) return value.find(item => hasId(item) && item.id === segment);
  return isRecord(value) ? value[segment] : undefined;
}

const valueAt = (design, segments) => segments.reduce(step, design);

/** What a star stands for at `value`: the ids of a list's records, or a record's keys. */
function membersOf(value) {
  if (Array.isArray(value)) return value.filter(hasId).map(item => item.id);
  return isRecord(value) ? Object.keys(value) : [];
}

/** The same content, whatever the order of a record's keys. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).filter(key => value[key] !== undefined).sort()
      .map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

function same(left, right) {
  if (isRecordList(left) && isRecordList(right)) {
    const byId = list => canonical([...list].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
    return byId(left) === byId(right);
  }
  return canonical(left) === canonical(right);
}

/** The concrete paths an entry stands for in the given design, each with its name. */
function concretePaths(entry, start) {
  let paths = [{ segments: [], star: undefined }];
  for (const segment of entry.path.split('.')) {
    paths = paths.flatMap(({ segments, star }) => (segment === '*'
      ? membersOf(valueAt(start, segments)).map(member => ({ segments: [...segments, member], star: member }))
      : [{ segments: [...segments, segment], star }]));
  }
  return paths.map(({ segments, star }) => ({
    segments, path: segments.join('.'), name: entry.name.replaceAll('{id}', star ?? ''),
  }));
}

const wellFormed = entry => isRecord(entry) && isText(entry.path) && isText(entry.name)
  && entry.path.split('.').every(segment => segment !== '');

/** Every concrete given path, the most specific first; entries of one length keep the file's order. */
function givenPaths(given, start) {
  return given.flatMap(entry => concretePaths(entry, start))
    .map((entry, order) => ({ ...entry, order }))
    .sort((left, right) => right.segments.length - left.segments.length || left.order - right.order);
}

/** One sentence per entry that is malformed or selects nothing in the given design. */
export function givenFaults(given, start) {
  return given.flatMap(entry => {
    if (!wellFormed(entry)) return ['Write a given part as a path into the design and a name for it.'];
    const selected = concretePaths(entry, start).filter(({ segments }) => valueAt(start, segments) !== undefined);
    return selected.length ? [] : [`The given path "${entry.path}" selects nothing in the given design.`];
  });
}

const elaboratedStarts = new WeakMap();

/** The given design as the simulator runs it; the same for every check of one exercise, so it is worked out once. */
function elaboratedStart(start, elaborate) {
  if (!elaboratedStarts.has(start)) elaboratedStarts.set(start, elaborate(start).model);
  return elaboratedStarts.get(start);
}

/**
 * The most specific given path that `candidate` does not keep, as `{ path, name }`, or null when it keeps them all.
 * With `elaborate` (the engine's `elaborateArchitecture`) a path of two or more segments is also read in both designs
 * as the simulator runs them.
 */
export function brokenGiven(given, start, candidate, { elaborate } = {}) {
  const paths = givenPaths(given, start);
  let running;
  const asRun = () => (running ??= { start: elaboratedStart(start, elaborate), candidate: elaborate(candidate).model });
  for (const { segments, path, name } of paths) {
    const broken = !same(valueAt(start, segments), valueAt(candidate, segments))
      || (elaborate && segments.length > 1 && valueAt(asRun().start, segments) !== undefined
        && !same(valueAt(asRun().start, segments), valueAt(asRun().candidate, segments)));
    if (broken) return { path, name };
  }
  return null;
}

/** What a student reads when an edit would change a given part. */
export const givenSentence = name => `Given by the exercise: ${name} cannot be changed here.`;

const startsWith = (segments, prefix) => prefix.every((segment, index) => segments[index] === segment);

/**
 * The names of the given parts that cover the record `[list, id]`: its own (paths into the record) where it has any,
 * else the name of a given list it belongs to. `[key]` alone names a part that is one record, such as the experiment.
 * Empty for a record nothing gives.
 */
export function givenNames(given, start, [list, id]) {
  const paths = givenPaths(given, start);
  if (id === undefined) return [...new Set(paths.filter(({ segments }) => segments[0] === list).map(({ name }) => name))];
  if (step(start[list], id) === undefined) return [];
  const own = paths.filter(({ segments }) => segments.length > 1 && startsWith(segments, [list, id]));
  const covering = own.length ? own : paths.filter(({ segments }) => segments.length === 1 && segments[0] === list);
  return [...new Set(covering.sort((left, right) => left.order - right.order).map(({ name }) => name))];
}

/** Whether a given path covers the field `[list, id, field]` of a record of the given design. */
export function isGivenField(given, start, field) {
  return givenPaths(given, start).some(({ segments }) => startsWith(field, segments));
}

/** Whether the record `[list, id]` must stay in the design: a given path names it, or gives the list it is in. */
export function keepsRecord(given, start, [list, id]) {
  if (step(start[list], id) === undefined) return false;
  return givenPaths(given, start).some(({ segments }) => segments[0] === list
    && (segments.length === 1 || segments[1] === id));
}
