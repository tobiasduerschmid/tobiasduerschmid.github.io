/**
 * A mission's `pipeline` (embedding-mission.mjs): how a pipeline stage draws and names the design. Pure.
 *
 *   rows     [{ id, label, source }]: a row per branch, in order, each started by the instance `source`
 *   folds    { [id]: { label, members } }: groups of instances drawn as one card while closed
 *   open     the id of the one fold drawn open, or null
 *   palette  [{ type, label }]: the filter types the student may put into a pipe
 *   names    { [instance id]: words }: the name a card shows (default: its type's palette label, else the type)
 *   notes    { [instance id]: words }: a quieter second line on a card (Match's window)
 *   kinds    { [connection id]: words }: what a pipe carries, said with its name and shown when it is selected
 *   slow     how many times slower than model time the stage's clock runs (default 10)
 *   pipeMs   how much model time an item is drawn crossing a pipe (default 50)
 *   unnamed  [instance]: cards drawn at their full size with no name or mark yet ("Step 3, not named yet")
 *   marks    false: no card shows its mark («source», «sink», «data store»); true (the default) shows them
 *   ports    false: no port squares are drawn (each pipe ends at its card's edge) until a page turns them on
 *   words    { connectNone }: the page's own sentence when Connect finds no box that can take the pipe ("{box}" is
 *            the box's name); { damaged, late, unpaired, doubled }: the legend's words for each mark
 *   foldable true: the chosen box offers Fold (default false; a folded branch still opens when chosen)
 *   readable the least size in px of a card's name on screen (default 12): a pipeline too wide for it pans instead
 *   samples  true: the stage keeps room under its last row for what travels in a pipe (handle.showSample)
 *   bypass   [{ id, from, to, label }]: dashed lines that are not pipes (a filter reading a source's file around its pipe)
 *   groups   [{ id, heading, line, collapsed? }]: the list's groups (default: 'Filters' and 'Stores'); a collapsed
 *            group opens when its heading is pressed
 *   palette entries may say what they do and cost (`does`, `cost`) and their group (an id of `groups`); an entry with
 *   `store: true` (or in group 'Stores') is a data store, and a box of its type is drawn as one
 *
 * The state the student changes while the stage is up (which fold is open, the names and kinds the page sets again)
 * lives in the editor; `withPipeline` gives the pipeline with those keys replaced.
 */
import { ensure } from './exercise-error.mjs';

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = ['rows', 'folds', 'open', 'palette', 'names', 'notes', 'kinds', 'slow', 'pipeMs', 'bypass', 'unnamed', 'marks', 'samples', 'ports', 'groups', 'words', 'foldable', 'readable', 'later', 'pressItems', 'clock'];

/** `unnamed`: the instances whose cards show no name or mark yet, checked against the design. */
function readUnnamed(raw, instances, where) {
  if (raw === undefined) return [];
  ensure(Array.isArray(raw) && raw.every(id => instances.has(id)), where, 'List the instances whose names are not shown yet.');
  return [...raw];
}
function readFlag(raw, where, otherwise) {
  ensure(raw === undefined || typeof raw === 'boolean', where, 'Write it as true or false.');
  return raw ?? otherwise;
}
const readMarks = (raw, where) => readFlag(raw, where, true);
/** `clock`: 'stage' (default: the bar says the pace and offers Pause) or 'page' (the page's own clock; the legend alone). */
function readClock(raw) {
  ensure(raw === undefined || raw === 'stage' || raw === 'page', 'mission.pipeline.clock', "Write clock as 'stage' or 'page'.");
  return raw ?? 'stage';
}
/**
 * `later`: programs that join later on a connector stage, each drawn from the start with a dashed line from where it
 * will be connected: `[{ instance, from }]`, `from` an instance (the feed) or a connector (the bus).
 */
function readLater(raw, instances, connectors) {
  if (raw === undefined) return [];
  ensure(Array.isArray(raw), 'mission.pipeline.later', 'List the programs that join later, each { instance, from }.');
  return raw.map((entry, index) => {
    ensure(isRecord(entry) && instances.has(entry.instance), `mission.pipeline.later[${index}].instance`, `There is no instance "${entry?.instance}".`);
    ensure(instances.has(entry.from) || connectors.has(entry.from), `mission.pipeline.later[${index}].from`, 'Name the instance or connector it joins from.');
    return { instance: entry.instance, from: entry.from };
  });
}
/** `readable`: the least size (CSS px) a card's name may have on screen; the stage pans rather than shrink it further. */
function readReadable(raw) {
  ensure(raw === undefined || (Number.isFinite(raw) && raw >= 8 && raw <= 40), 'mission.pipeline.readable', 'Write readable as a size in px, from 8 to 40.');
  return raw ?? 12;
}
/** The palette's groups, in this order when present: filters, and data stores (a repository the filters share). */
export const paletteGroups = Object.freeze(['Filters', 'Stores']);

/**
 * `groups`: the list's groups, in order, each `{ id, heading, line }` (the line under the heading, the page's words).
 * Without them, the list has 'Filters' and 'Stores' (paletteGroups), headed by their names.
 */
function readGroups(raw) {
  if (raw === undefined) return paletteGroups.map(id => ({ id, heading: id, line: '' }));
  ensure(Array.isArray(raw) && raw.length, 'mission.pipeline.groups', 'List the groups, each { id, heading, line }.');
  return raw.map((group, index) => {
    const where = `mission.pipeline.groups[${index}]`;
    ensure(isRecord(group) && typeof group.id === 'string' && group.id && typeof group.heading === 'string' && group.heading, where,
      'Give the group an id and a heading.');
    ensure(group.line === undefined || typeof group.line === 'string', where, 'Write the line as words.');
    ensure(group.collapsed === undefined || typeof group.collapsed === 'boolean', where, 'Write collapsed as true or false.');
    return { id: group.id, heading: group.heading, line: group.line ?? '', ...(group.collapsed && { collapsed: true }) };
  });
}

/** `bypass`: lines that are not pipes (a filter reading a source's file around its pipe), checked against the instances. */
function readBypass(raw, instances) {
  if (raw === undefined) return [];
  ensure(Array.isArray(raw), 'mission.pipeline.bypass', 'List the lines, each { id, from, to, label }.');
  return raw.map((line, index) => {
    const where = `mission.pipeline.bypass[${index}]`;
    ensure(isRecord(line) && typeof line.id === 'string' && line.id, where, 'Give the line an id.');
    for (const end of ['from', 'to']) ensure(instances.has(line[end]), `${where}.${end}`, `There is no instance "${line[end]}".`);
    return { id: line.id, from: line.from, to: line.to, label: typeof line.label === 'string' ? line.label : '' };
  });
}
export const pipelineDefaults = Object.freeze({ slow: 10, pipeMs: 50 });

function readWords(raw, where) {
  if (raw === undefined) return {};
  ensure(isRecord(raw) && Object.values(raw).every(value => typeof value === 'string' && value.trim()), where,
    'Write a map from an id to words.');
  return { ...raw };
}

function readFolds(raw, instances) {
  if (raw === undefined) return {};
  ensure(isRecord(raw), 'mission.pipeline.folds', 'Write the folds as a map from an id to { label, members }.');
  const seen = new Set();
  return Object.fromEntries(Object.entries(raw).map(([id, fold]) => {
    const where = `mission.pipeline.folds.${id}`;
    ensure(isRecord(fold) && typeof fold.label === 'string' && fold.label.trim(), where, 'Give the fold a label.');
    ensure(Array.isArray(fold.members) && fold.members.length > 0, `${where}.members`, 'List the instances the fold holds.');
    for (const member of fold.members) {
      ensure(instances.has(member), `${where}.members`, `There is no instance "${member}".`);
      ensure(!seen.has(member), `${where}.members`, `"${member}" is in two folds.`);
      seen.add(member);
    }
    return [id, { label: fold.label, members: [...fold.members] }];
  }));
}

/** The pipeline `raw` read against `design`; throws an ExerciseError that says what is wrong. */
export function readPipeline(raw, design) {
  ensure(isRecord(raw), 'mission.pipeline', 'Write the pipeline as a map.');
  const unknown = Object.keys(raw).find(key => !keys.includes(key));
  ensure(unknown === undefined, 'mission.pipeline', `Unknown key "${unknown}"; use ${keys.join(', ')}.`);
  const instances = new Set(design.instances.map(item => item.id));
  ensure(Array.isArray(raw.rows), 'mission.pipeline.rows', 'List the rows, each { id, label, source }.');
  const rows = raw.rows.map((row, index) => {
    const where = `mission.pipeline.rows[${index}]`;
    ensure(isRecord(row) && typeof row.id === 'string' && row.id, where, 'Give the row an id.');
    ensure(instances.has(row.source), `${where}.source`, `There is no instance "${row.source}".`);
    return { id: row.id, label: typeof row.label === 'string' ? row.label : row.id, source: row.source };
  });
  const folds = readFolds(raw.folds, instances);
  const open = raw.open ?? null;
  ensure(open === null || Object.hasOwn(folds, open), 'mission.pipeline.open', `There is no fold "${open}".`);
  const palette = raw.palette ?? [];
  ensure(Array.isArray(palette), 'mission.pipeline.palette', 'List the palette, each { type, label }.');
  const types = new Set(design.types.map(type => type.id));
  const groups = readGroups(raw.groups);
  const groupIds = groups.map(group => group.id);
  for (const entry of palette) {
    ensure(isRecord(entry) && types.has(entry.type), 'mission.pipeline.palette', `There is no component type "${entry?.type}".`);
    ensure(entry.group === undefined || groupIds.includes(entry.group), 'mission.pipeline.palette',
      `Write the group as ${groupIds.join(' or ')}.`);
  }
  for (const key of ['slow', 'pipeMs']) {
    ensure(raw[key] === undefined || (Number.isFinite(raw[key]) && raw[key] > 0 && raw[key] <= 1000), `mission.pipeline.${key}`,
      `Write ${key} as a number above 0, up to 1000.`);
  }
  return {
    rows, folds, open, bypass: readBypass(raw.bypass, instances),
    groups,
    palette: palette.map(entry => ({ type: entry.type, label: entry.label ?? entry.type, group: entry.group ?? groupIds[0],
      ...(entry.does && { does: entry.does }), ...(entry.cost && { cost: entry.cost }),
      ...((entry.store === true || entry.group === 'Stores') && { store: true }) })),
    words: readWords(raw.words, 'mission.pipeline.words'),
    names: readWords(raw.names, 'mission.pipeline.names'), notes: readWords(raw.notes, 'mission.pipeline.notes'), kinds: readWords(raw.kinds, 'mission.pipeline.kinds'),
    slow: raw.slow ?? pipelineDefaults.slow, pipeMs: raw.pipeMs ?? pipelineDefaults.pipeMs,
    unnamed: readUnnamed(raw.unnamed, instances, 'mission.pipeline.unnamed'), marks: readMarks(raw.marks, 'mission.pipeline.marks'),
    samples: readFlag(raw.samples, 'mission.pipeline.samples', false), ports: readFlag(raw.ports, 'mission.pipeline.ports', true),
    foldable: readFlag(raw.foldable, 'mission.pipeline.foldable', false), readable: readReadable(raw.readable),
    later: readLater(raw.later, instances, new Set((design.connectorInstances ?? []).map(item => item.id))),
    pressItems: readFlag(raw.pressItems, 'mission.pipeline.pressItems', false),
    clock: readClock(raw.clock),
  };
}

/** `pipeline` with the keys a page or the student changes later (`folds`, `open`, `names`, `notes`, `kinds`) replaced from `change`. */
export function withPipeline(pipeline, change, design) {
  const next = { ...pipeline };
  if (change.folds !== undefined) next.folds = readFolds(change.folds, new Set(design.instances.map(item => item.id)));
  if (change.names !== undefined) next.names = readWords(change.names, 'names');
  if (change.notes !== undefined) next.notes = readWords(change.notes, 'notes');
  if (change.kinds !== undefined) next.kinds = readWords(change.kinds, 'kinds');
  if (change.bypass !== undefined) next.bypass = readBypass(change.bypass, new Set(design.instances.map(item => item.id)));
  if (change.unnamed !== undefined) next.unnamed = readUnnamed(change.unnamed, new Set(design.instances.map(item => item.id)), 'unnamed');
  if (change.marks !== undefined) next.marks = readMarks(change.marks, 'marks');
  if (change.ports !== undefined) next.ports = readFlag(change.ports, 'ports', true);
  if (change.pressItems !== undefined) next.pressItems = readFlag(change.pressItems, 'pressItems', false);
  if (change.clock !== undefined) next.clock = readClock(change.clock);
  if (change.later !== undefined) {
    next.later = readLater(change.later, new Set(design.instances.map(item => item.id)), new Set((design.connectorInstances ?? []).map(item => item.id)));
  }
  if (change.foldable !== undefined) next.foldable = readFlag(change.foldable, 'foldable', false);
  if (change.readable !== undefined) next.readable = readReadable(change.readable);
  if (change.words !== undefined) next.words = readWords(change.words, 'words');
  if (change.open !== undefined) next.open = change.open;
  if (next.open !== null && !Object.hasOwn(next.folds, next.open)) next.open = null;
  return next;
}

/** The sources: the instances that start a row. */
export const pipelineSources = pipeline => new Set(pipeline.rows.map(row => row.source));

/** The name a card shows for instance `id` of `design`. */
export function stageName(pipeline, design, id) {
  if (pipeline.names[id]) return pipeline.names[id];
  const type = design.instances.find(item => item.id === id)?.type;
  return pipeline.palette.find(entry => entry.type === type)?.label ?? type ?? id;
}

/** The fold that holds instance `id`, or undefined. */
export const foldOf = (pipeline, id) => Object.keys(pipeline.folds).find(fold => pipeline.folds[fold].members.includes(id));

/**
 * The folds after `edit` made `design` from the design before: a box put into a pipe joins the fold of the box upstream
 * of it (else downstream), and a box taken out leaves its fold. Returns `pipeline.folds` unchanged when nothing moved.
 */
export function foldsAfter(pipeline, edit, design) {
  const present = new Set(design.instances.map(item => item.id));
  let changed = false;
  const folds = Object.fromEntries(Object.entries(pipeline.folds).map(([id, fold]) => {
    const members = fold.members.filter(member => present.has(member));
    changed ||= members.length !== fold.members.length;
    return [id, { ...fold, members }];
  }));
  if (edit.op === 'insert' || edit.op === 'move') {
    const [from, to] = edit.between ?? [];
    const home = foldOf(pipeline, from) ?? foldOf(pipeline, to);
    const current = foldOf({ folds }, edit.instance);
    if (home !== current) {
      if (current) folds[current].members = folds[current].members.filter(member => member !== edit.instance);
      if (home) folds[home].members.push(edit.instance);
      changed = true;
    }
  }
  return changed ? Object.fromEntries(Object.entries(folds).filter(([, fold]) => fold.members.length)) : pipeline.folds;
}

/** Whether instance `id` of `design` is a data store: its type is in the palette's group 'Stores'. */
export function isStore(pipeline, design, id) {
  const type = design.instances.find(item => item.id === id)?.type;
  return pipeline.palette.some(entry => entry.store && entry.type === type);
}
