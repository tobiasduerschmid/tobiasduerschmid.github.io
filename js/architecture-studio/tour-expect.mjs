/**
 * The `expect` language of a guided-tour script: the facts a cue, a step or a turn's checks state about the design, its
 * results, its versions and the last comparison, and how each is read. Pure: what is read comes in as a `context`.
 *
 * An entry is one of:
 * - `{ value: <path>, equals: <number or text> }`, `{ value: <path>, about: <number>, within: <number> }`,
 *   `{ value: <path>, at_least: <number> }`, `{ value: <path>, at_most: <number> }` (both together for a range) or
 *   `{ value: <path>, exists: true }` (or `false`);
 * - `{ scenario: <id>, is: <status> }`, the scenario's check as the Requirements view shows it (Met, Missed, …);
 * - `{ run: current }` (or `stale`, `none`): whether the open version has run and its results describe it;
 * - `{ compared: [<version>, …] }`: every one of these versions is in the comparison shown last.
 * A value or scenario entry may name `version: <name>`; it then reads that version's design and that version's results
 * (as the comparison ran them when it is compared, else its own). Without it, it reads the open version.
 *
 * A path starts with `design.` (the model), `run.` (the engine's simulated result) or `project.` (the versions). Its
 * segments are separated by dots. On a record a segment is a field; on a list it is `length`, a record's `id` (or
 * `name`, for versions), a position (`0` is the first) where no record has that id, or a match written right after the
 * list's name, `connections[from=checkout.mail, to=mailer.mail]`: the first record whose fields have those values.
 *
 * The context an entry is read in: { design, run, project, runState, compared, versionDesign(name), versionRun(name),
 * scenarioStatus(id, version) }; anything it lacks reads as missing, so the entry does not hold.
 */

export const runStates = ['none', 'current', 'stale'];

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const isText = value => typeof value === 'string' && value.trim() !== '';
const pathRoots = ['design', 'run', 'project'];

/** The segments of a path: names, and { match: [[field, value]] } for a bracketed match; null when it is malformed. */
export function pathSegments(path) {
  const segments = [];
  const pattern = /\[([^\]]*)\]|([^.[\]]+)|(\.)/gy;
  let match;
  let previous = '.';
  while ((match = pattern.exec(path)) !== null) {
    const [, bracket, name, dot] = match;
    if (dot !== undefined) {
      if (previous === '.') return null;
      previous = '.';
    } else if (name !== undefined) {
      if (previous !== '.') return null;
      segments.push(name);
      previous = 'name';
    } else {
      const pairs = bracket.split(',').map(pair => pair.split('=').map(part => part.trim()));
      if (previous !== 'name' || !pairs.every(pair => pair.length === 2 && pair[0] && pair[1])) return null;
      segments.push({ match: pairs });
      previous = 'match';
    }
    if (pattern.lastIndex === path.length) break;
  }
  return pattern.lastIndex === path.length && previous !== '.' ? segments : null;
}

/** The one step of `segment` into `value` (a record or a list), or undefined. */
function stepInto(value, segment) {
  if (Array.isArray(value)) {
    if (isRecord(segment)) return value.find(item => isRecord(item) && segment.match.every(([field, wanted]) => String(item[field]) === wanted));
    if (segment === 'length') return value.length;
    const named = value.find(item => item?.id === segment || item?.name === segment);
    if (named !== undefined || !/^\d+$/.test(segment)) return named;
    return value[Number(segment)];
  }
  if (isRecord(segment)) return undefined;
  return isRecord(value) && Object.hasOwn(value, segment) ? value[segment] : undefined;
}

const segmentText = segment => (isRecord(segment) ? `[${segment.match.map(pair => pair.join('=')).join(', ')}]` : segment);

/** Follow `path` from `roots` ({ design, run, project }): { found, value } or { found: false, reached }. */
export function pathValue(roots, path) {
  const segments = pathSegments(path) ?? [];
  let value = roots;
  let reached = '';
  for (const segment of segments) {
    reached += isRecord(segment) || !reached ? segmentText(segment) : `.${segment}`;
    value = stepInto(value, segment);
    if (value === undefined || value === null) return { found: false, reached };
  }
  return { found: true, value };
}

const forms = 'Write an expectation as { value, equals }, { value, about, within }, { value, at_least }, { value, at_most }, '
  + '{ value, exists }, { scenario, is }, '
  + '{ run: current } or { compared: [versions] }; a value starts with design., run. or project.';

/** What is wrong with the shape of an `expect` entry, or undefined when it is well formed. */
export function expectFault(entry) {
  if (!isRecord(entry)) return forms;
  if (entry.version !== undefined && !isText(entry.version)) return 'Name the version to read as text.';
  if ('run' in entry) {
    if (!runStates.includes(entry.run)) return `Write run as one of ${runStates.join(', ')}.`;
    return entry.version === undefined ? undefined : 'A run state is the open version\'s; leave out version.';
  }
  if ('compared' in entry) {
    if (!Array.isArray(entry.compared) || entry.compared.length < 2 || !entry.compared.every(isText)) {
      return 'List at least two versions that the comparison shows, as { compared: [main, queued] }.';
    }
    return entry.version === undefined ? undefined : 'A comparison names its versions; leave out version.';
  }
  if ('scenario' in entry) return isText(entry.scenario) && isText(entry.is) ? undefined : forms;
  if (typeof entry.value !== 'string' || !pathRoots.includes(entry.value.split('.')[0]) || !pathSegments(entry.value)) return forms;
  if (entry.value.startsWith('project.') && entry.version !== undefined) return 'A project. path reads every version; leave out version.';
  const shaped = isNumber(entry.equals) || typeof entry.equals === 'string'
    || (isNumber(entry.about) && isNumber(entry.within) && entry.within >= 0)
    || isNumber(entry.at_least) || isNumber(entry.at_most)
    || typeof entry.exists === 'boolean';
  return shaped ? undefined : forms;
}

/** Whether an entry reads the open version's results, so it needs results that describe the design as it is. */
export const readsOpenResults = entry => entry.version === undefined
  && (entry.scenario !== undefined || (typeof entry.value === 'string' && entry.value.startsWith('run.')));

/** The roots a value entry reads: the open version's, or those of the version it names. */
function rootsOf(entry, context) {
  if (entry.version === undefined) return { design: context.design, run: context.run, project: context.project };
  return { design: context.versionDesign?.(entry.version), run: context.versionRun?.(entry.version) };
}

const inVersion = entry => (entry.version === undefined ? '' : ` in ${entry.version}`);

function readValue(entry, context) {
  const { found, value, reached } = pathValue(rootsOf(entry, context), entry.value);
  const named = `${entry.value}${inVersion(entry)}`;
  if (entry.exists !== undefined) {
    const ok = found === entry.exists;
    return { ok, message: found ? `${named} exists${ok ? '' : ', but should not'}.` : `There is nothing at "${reached}"${inVersion(entry)}.` };
  }
  if (!found) return { ok: false, message: `There is nothing at "${reached}"${inVersion(entry)}.` };
  if (entry.equals !== undefined) {
    const ok = value === entry.equals;
    return { ok, message: `${named} is ${value}${ok ? '' : `, not ${entry.equals}`}.` };
  }
  if (entry.at_least !== undefined || entry.at_most !== undefined) {
    // One bound, or both for a range; the message names the bound that does not hold.
    const below = entry.at_least !== undefined && !(isNumber(value) && value >= entry.at_least);
    const above = entry.at_most !== undefined && !(isNumber(value) && value <= entry.at_most);
    const missed = below ? `least ${entry.at_least}` : `most ${entry.at_most}`;
    return { ok: !below && !above, message: `${named} is ${value}${below || above ? `, not at ${missed}` : ''}.` };
  }
  const ok = isNumber(value) && Math.abs(value - entry.about) <= entry.within;
  return { ok, message: `${named} is ${value}${ok ? '' : `, not ${entry.about} ± ${entry.within}`}.` };
}

const readers = {
  run: (entry, context) => {
    const state = context.runState ?? 'none';
    return { ok: state === entry.run, message: `The open version's run is ${state}${state === entry.run ? '' : `, not ${entry.run}`}.` };
  },
  compared: (entry, context) => {
    const compared = context.compared ?? [];
    const missing = entry.compared.filter(name => !compared.includes(name));
    const shown = compared.length ? compared.join(', ') : 'nothing';
    return { ok: !missing.length, message: `The comparison shows ${shown}${missing.length ? `, not ${missing.join(', ')}` : ''}.` };
  },
  scenario: (entry, context) => {
    const status = context.scenarioStatus?.(entry.scenario, entry.version) ?? 'not in the design';
    const ok = status === entry.is;
    return { ok, message: `Scenario ${entry.scenario}${inVersion(entry)} is ${status}${ok ? '' : `, not ${entry.is}`}.` };
  },
  value: readValue,
};

/** Whether one entry holds in `context`: { ok, message }. */
export function evaluateExpectation(entry, context) {
  const form = ['run', 'compared', 'scenario'].find(key => key in entry) ?? 'value';
  return readers[form](entry, context);
}

/** Check an `expect` list in `context`; returns [{ ok, message }] in its order. */
export const checkExpectations = (expect, context) => expect.map(entry => evaluateExpectation(entry, context));
