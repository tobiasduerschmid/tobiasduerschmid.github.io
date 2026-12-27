/**
 * The mission of a page that embeds the Studio in a frame (`frame.studioExercise.mission`). Pure.
 *
 * A mission says, as data, what of the Studio a student sees, and how that grows:
 * - `given`: the parts of the opening design a student's design must keep, as in an exercise file (exercise-given.mjs);
 * - `show`: what is shown at first. A key left out shows everything of its kind (see `showKeys`);
 * - `steps`: named steps, each `{ show, highlight, text }`: what it adds to `show`, the part of the Studio to point at
 *   (a guided tour's highlight target, tour-targets.mjs) and the words beside it;
 * - `revealed`: the names of the steps already taken, applied at once and without highlights (the page keeps them);
 * - `pipeline`: how a pipeline stage draws and names the design (pipeline-mission.mjs), or absent.
 * Steps only add. The result is shaped like an exercise (`{ offer, given, start: { design } }`), so the exercise page's
 * rules and refusals (exerciseRulesFor, exerciseRefusalFor) apply to it; its offer reads the visible set as it is now.
 */
import { styleProfiles, tacticDefinitions } from './analysis.mjs';
import { componentKinds } from './component-kinds.mjs';
import { lineModes, typedConnectorKinds } from './connector-catalog.mjs';
import { ensure } from './exercise-error.mjs';
import { givenFaults } from './exercise-given.mjs';
import { readPipeline } from './pipeline-mission.mjs';

/** `a`, `a or b`, `a, b or c`. */
const orList = items => (items.length < 3 ? items.join(' or ') : `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`);
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const missionKeys = ['given', 'show', 'steps', 'revealed', 'pipeline'];
const stepKeys = ['show', 'highlight', 'text'];

/**
 * Parts shown as a whole, or not at all. Then the editing parts a read-only mission leaves out: the squares on ports
 * that start a line, undo and redo, Overlays, More, the help buttons, the page's title bar, and passing messages drawn
 * as toasts (still said to a screen reader); and a network link's label (still its accessible name).
 */
export const shownUnits = ['menu', 'run', 'palette', 'properties', 'notation', 'canvas', 'guide', 'assistant',
  'ports', 'history', 'overlays', 'more', 'help', 'banner', 'toasts', 'linkLabels', 'announce'];

/**
 * How the Studio is laid out for a stage, each off by default: `cards: 'compact'` draws cards with what a student
 * reading where parts run and who talks to whom needs, `fill: true` gives the canvas the whole frame. A step may set
 * them again. A pipeline stage (the mission's `pipeline`, pipeline-mission.mjs) adds `layout: 'rows'` (a row per
 * branch), `cards: 'pipeline'` (a card's stage name, plain pipes) and `flow` (the stage moving with the simulator's run,
 * or with the page's).
 */
const layoutKeys = { cards: ['full', 'compact', 'pipeline'], fill: [true, false], layout: ['rows', 'columns', 'auto'], flow: ['simulator', 'page', false] };

/** The sections of Results a mission can show, by id; `outcome:<workload>` names one workload's outcome card. */
export const resultSections = [
  'outcomes', 'compare-with', 'run-checks', 'time', 'queue-depth', 'availability', 'availability-table', 'watchdogs', 'warm-spares',
  'availability-timeline', 'findings', 'limits', 'measurements', 'sequences', 'trace',
];

const known = {
  component_kinds: componentKinds.map(kind => kind.id),
  connectors: [...lineModes.map(line => line.mode), ...typedConnectorKinds.map(entry => entry.id)],
  tactics: Object.keys(tacticDefinitions),
  styles: Object.keys(styleProfiles),
  // A pipeline stage's edits the student may make now (pipeline-edits.mjs); every one when left out.
  edits: ['insert', 'remove', 'move', 'connect', 'disconnect', 'host'],
};

/** Every key of `show`. */
export const showKeys = ['views', ...Object.keys(known), 'fields', 'results', 'zoom', ...shownUnits, ...Object.keys(layoutKeys)];

/** A list of ids, each one of `allowed` (when given). */
function readList(value, where, allowed, matches = () => false) {
  ensure(Array.isArray(value) && value.every(id => typeof id === 'string'), where, 'Write a list of names.');
  const unknown = allowed && value.find(id => !allowed.includes(id) && !matches(id));
  ensure(!unknown, where, `Unknown "${unknown}"; use ${allowed?.join(', ')}.`);
  return value;
}

/** One `show` block, checked: a step's adds to the visible set, the mission's own sets it. */
function readShow(raw, where, { views }) {
  ensure(isRecord(raw), where, 'Write show as a map.');
  const unknown = Object.keys(raw).find(key => !showKeys.includes(key));
  ensure(unknown === undefined, where, `Unknown key "${unknown}"; use ${showKeys.join(', ')}.`);
  const show = {};
  if (raw.views !== undefined) show.views = readList(raw.views, `${where}.views`, views);
  for (const key of Object.keys(known)) {
    if (raw[key] !== undefined) show[key] = readList(raw[key], `${where}.${key}`, known[key]);
  }
  if (raw.results !== undefined) show.results = readList(raw.results, `${where}.results`, resultSections, id => /^outcome:.+/.test(id));
  if (raw.fields !== undefined) {
    ensure(isRecord(raw.fields), `${where}.fields`, 'Write fields as a map from a kind of element to a list of fields.');
    show.fields = Object.fromEntries(Object.entries(raw.fields).map(([kind, fields]) => [kind, readList(fields, `${where}.fields.${kind}`)]));
  }
  for (const unit of shownUnits) {
    ensure(raw[unit] === undefined || typeof raw[unit] === 'boolean', `${where}.${unit}`, 'Write true or false.');
    if (raw[unit] !== undefined) show[unit] = raw[unit];
  }
  for (const [key, allowed] of Object.entries(layoutKeys)) {
    if (raw[key] === undefined) continue;
    ensure(allowed.includes(raw[key]), `${where}.${key}`, `Write ${orList(allowed)}.`);
    show[key] = raw[key];
  }
  if (raw.zoom !== undefined) {
    ensure(raw.zoom === 'fit' || (Number.isFinite(raw.zoom) && raw.zoom >= 0.25 && raw.zoom <= 2), `${where}.zoom`,
      'Write fit, or a zoom from 0.25 to 2.');
    show.zoom = raw.zoom;
  }
  return show;
}

/**
 * The visible set `show` with `add` taken in: lists grow, a part shown stays shown, and a kind of element's fields grow.
 * A list that `show` leaves out already shows everything, and stays so.
 */
export function widenShow(show, add) {
  const next = structuredClone(show);
  for (const [key, value] of Object.entries(add)) {
    if (key === 'zoom') continue;
    if (key in layoutKeys) {
      next[key] = value;
      continue;
    }
    if (shownUnits.includes(key)) {
      if (value) next[key] = true;
    } else if (key === 'fields') {
      if (!next.fields) continue;
      for (const [kind, fields] of Object.entries(value)) {
        if (next.fields[kind]) next.fields[kind] = [...new Set([...next.fields[kind], ...fields])];
      }
    } else if (next[key]) {
      next[key] = [...new Set([...next[key], ...value])];
    }
  }
  return next;
}

/** Whether `show` lists `id` under `key`; a list left out shows every id. */
export const shows = (show, key, id) => show[key] === undefined || show[key].includes(id);

/** Whether a part shown as a whole (`shownUnits`) shows. */
export const showsUnit = (show, unit) => show[unit] !== false;

/** Whether field `field` of an element of kind `kind` shows: every field shows for a kind `fields` leaves out. */
export const showsField = (show, kind, field) => !show.fields?.[kind] || show.fields[kind].includes(field);

/**
 * Whether a Results section with `id` shows. A section shows when it is listed, when a section inside it is (the
 * outcome section for `outcome:a`), or when a section around it is (every part of `availability`); `inside` lists the
 * ids of the sections inside it, `around` those around it.
 */
export function showsResult(show, id, { inside = [], around = [] } = {}) {
  if (!show.results) return true;
  return [id, ...inside, ...around].some(entry => show.results.includes(entry));
}

/**
 * The fields a mission opens on parts it gives: a watchdog's timeout, which belongs to the watchdog's component type,
 * opens when `show.fields.instance` lists `timeoutMs`. Returns `candidate` with every opened field taken back to its
 * value in `start`, so that the given parts are checked on everything else.
 */
export function withoutOpenFields(candidate, start, show) {
  const fields = show.fields?.instance ?? [];
  if (!fields.includes('timeoutMs')) return candidate;
  const startTypes = new Map((start.types ?? []).map(type => [type.id, type]));
  return {
    ...candidate,
    types: candidate.types.map(type => {
      const before = startTypes.get(type.id)?.watch;
      return type.watch && before ? { ...type, watch: { ...type.watch, timeoutMs: before.timeoutMs } } : type;
    }),
  };
}

/** The offer of the visible set `show()` reads, as an exercise's offer is used (exercise-offer.mjs). */
function liveOffer(show) {
  return {
    componentKind: id => shows(show(), 'component_kinds', id),
    connector: id => shows(show(), 'connectors', id),
    tactic: id => shows(show(), 'tactics', id),
    get assistant() { return showsUnit(show(), 'assistant'); },
    get everyComponentKind() { return show().component_kinds === undefined; },
    get everyConnector() { return show().connectors === undefined; },
  };
}

/**
 * null without a mission; else the mission read against `design`, the design the frame opens with:
 * `{ offer, given, start: { design }, steps, show() }` where `show()` is the visible set now and `reveal(name)` widens
 * it by a step (returning the step). `views` lists the ids of the Studio's views. Throws an ExerciseError that says what
 * is wrong with a faulty mission.
 */
export function readMission(raw, design, { views } = {}) {
  if (raw === undefined) return null;
  ensure(isRecord(raw), 'mission', 'Write the mission as a map.');
  const unknown = Object.keys(raw).find(key => !missionKeys.includes(key));
  ensure(unknown === undefined, 'mission', `Unknown key "${unknown}"; use ${missionKeys.join(', ')}.`);
  const given = raw.given ?? [];
  ensure(Array.isArray(given), 'mission.given', 'Write the given parts as a list.');
  const [fault] = givenFaults(given, design);
  ensure(fault === undefined, 'mission.given', fault);
  let current = readShow(raw.show ?? {}, 'mission.show', { views });
  ensure(raw.steps === undefined || isRecord(raw.steps), 'mission.steps', 'Write the steps as a map from a name to a step.');
  const steps = Object.fromEntries(Object.entries(raw.steps ?? {}).map(([name, step]) => {
    const where = `mission.steps.${name}`;
    ensure(isRecord(step), where, 'Write a step as a map.');
    const extra = Object.keys(step).find(key => !stepKeys.includes(key));
    ensure(extra === undefined, where, `Unknown key "${extra}"; use ${stepKeys.join(', ')}.`);
    ensure(step.highlight === undefined || isRecord(step.highlight), `${where}.highlight`, 'Write the highlight as a target, as a tour names one.');
    ensure(step.text === undefined || (typeof step.text === 'string' && step.text.trim() !== ''), `${where}.text`, 'Write the text as words.');
    return [name, { show: readShow(step.show ?? {}, `${where}.show`, { views }), highlight: step.highlight, text: step.text }];
  }));
  const pipeline = raw.pipeline === undefined ? null : readPipeline(raw.pipeline, design);
  const revealed = raw.revealed ?? [];
  readList(revealed, 'mission.revealed', Object.keys(steps));
  for (const name of revealed) current = widenShow(current, steps[name].show);
  const show = () => current;
  return {
    offer: liveOffer(show), given: structuredClone(given), start: { design: structuredClone(design) }, steps, show, pipeline,
    /** Widen the visible set by step `name`; returns the step, or null when the mission has no such step. */
    reveal(name) {
      const step = steps[name];
      if (!step) return null;
      current = widenShow(current, step.show);
      return step;
    },
  };
}

/** The sentence of a fault that `readMission` threw, without the place it names. */
export function missionFaultSentence(error) {
  return error.where ? error.message.slice(error.where.length + 2) : error.message;
}
