/**
 * The rules of a guided-tour script: checking it, timing its narration, applying its design changes as data, and
 * computing the scene the tour can return to at every cue.
 *
 * Pure: no DOM, no storage, no clock. The Studio functions the rules need (parsing and printing a design, and the
 * two commands `watch` and `convert`) are passed in as `studio`, so this module does not depend on the editor.
 */
import { branchVersion, openEntry, projectOf, switchVersion, withOpenDesign } from './project-versions.mjs';
import { applyTextEdit, textEditForms } from './tour-text-edits.mjs';
import { formSchedule } from './tour-form-timing.mjs';
import { TourError, ensure } from './tour-error.mjs';
import { expectFault } from './tour-expect.mjs';
import { checkTurn, completeActions } from './tour-turns.mjs';

export { TourError } from './tour-error.mjs';
export { checkExpectations } from './tour-expect.mjs';

export const tourViews = ['requirements', 'components', 'architecture', 'availability', 'deployment', 'workloads', 'results', 'comparison', 'tactics'];
export const tourOverlays = ['allocation', 'workloads', 'results'];
export const tourPanels = ['menu', 'views', 'run', 'build', 'properties', 'path', 'status', 'canvas'];
export const defaultPauseAfter = 0.55;

const actions = ['view', 'open', 'select', 'highlight', 'change', 'overlay', 'run', 'compare', 'wait', 'version', 'press'];
const elementKeys = ['type', 'component', 'port', 'connector', 'host', 'workload', 'requirement', 'scenario'];
const targetKeys = [...elementKeys, 'view', 'control', 'field', 'region', 'panel', 'path', 'card'];
/** The actions that press Studio controls, and so may say how with `by`. */
const pressingActions = ['change', 'view', 'select', 'run', 'overlay', 'version', 'compare'];
/** The rule sets a script may declare with `rules`: `teaching` adds the checks of `teachingRuleFaults`. */
const ruleSets = ['teaching'];
const scopeKeys = ['behavior', 'connector'];
const watchMethods = ['heartbeat', 'ping-echo'];
const commandForms = { watch: ['component', 'with'], convert: ['connector', 'to'] };
const idPattern = /^[a-z0-9-]+$/;
const wordsPerSecond = 2.6;
const shortestNarration = 1.5;
// YAML 1.1 (Jekyll's reader) turns `on` and `off` into booleans, so both spellings mean the same.
const overlaySwitch = new Map([['on', true], [true, true], ['off', false], [false, false]]);

const isText = value => typeof value === 'string' && value.trim() !== '';
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = value => typeof value === 'number' && Number.isFinite(value);


/** The one key of `record` that `allowed` lists, or a TourError that says what was expected. */
function onlyKey(record, allowed, where, what) {
  ensure(isRecord(record), where, `Write ${what} as a map.`);
  const keys = Object.keys(record);
  ensure(keys.length === 1 && allowed.includes(keys[0]), where, `Write ${what} with one of ${allowed.join(', ')}.`);
  return keys[0];
}

/** Check a script and fill its defaults. Returns a new object; throws TourError that names the place. */
export function checkTour(spec) {
  ensure(isRecord(spec), 'tour', 'A tour script is a map.');
  const tour = structuredClone(spec);
  ensure(tour.version === 1, 'version', 'Use version 1.');
  for (const key of ['id', 'title', 'summary']) ensure(isText(tour[key]), key, `Give the tour a ${key}.`);
  if (tour.given !== undefined) {
    const givenEntry = entry => isRecord(entry) && isNumber(entry.value) && isText(entry.unit);
    ensure(Array.isArray(tour.given) && tour.given.every(givenEntry), 'given',
      'List each of the example\'s given numbers with its unit, as { value: 250, unit: milliseconds }.');
  }
  ensure(tour.rules === undefined || ruleSets.includes(tour.rules), 'rules', `Declare rules as one of ${ruleSets.join(', ')}.`);
  tour.start = checkStart(tour.start ?? {});
  ensure(Array.isArray(tour.steps) && tour.steps.length > 0, 'steps', 'A tour needs at least one step.');
  const stepIds = new Set();
  tour.steps = tour.steps.map((step, index) => checkStep(step, `steps[${index}]`, stepIds));
  return tour;
}

function checkStart(start) {
  ensure(isRecord(start), 'start', 'Write start as a map.');
  ensure(start.design === undefined || typeof start.design === 'string', 'start.design', 'Write the start design as text.');
  const view = start.view ?? 'architecture';
  ensure(tourViews.includes(view), 'start.view', `Unknown view "${view}".`);
  const overlays = start.overlays ?? [];
  ensure(Array.isArray(overlays), 'start.overlays', 'List the overlays that are on.');
  overlays.forEach((kind, index) => ensure(tourOverlays.includes(kind), `start.overlays[${index}]`, `Unknown overlay "${kind}".`));
  return { ...start, view, overlays };
}

function checkId(id, where, used) {
  ensure(typeof id === 'string' && idPattern.test(id), where, 'Write an id of lowercase letters, digits and hyphens.');
  ensure(!used.has(id), where, `The id "${id}" is used twice.`);
  used.add(id);
}

function checkStep(step, where, used) {
  ensure(isRecord(step), where, 'Write a step as a map.');
  checkId(step.id, `${where}.id`, used);
  ensure(isText(step.title), `${where}.title`, 'Give the step a title.');
  ensure(Array.isArray(step.cues) && step.cues.length > 0, `${where}.cues`, 'A step needs at least one cue.');
  // The student's turn: the old free text `try`, or a `turn` with a task, checks and questions (tour-turns.mjs).
  ensure(isText(step.try) !== (step.turn !== undefined), `${where}.try`,
    'Give the step either a try text for its pause or a turn, not both.');
  if (step.expect !== undefined) checkExpectList(step.expect, `${where}.expect`);
  const cueIds = new Set();
  const checked = { ...step, cues: step.cues.map((cue, index) => checkCue(cue, `${where}.cues[${index}]`, cueIds)) };
  // `opens_turn`: the step's last cue may read the turn's instructions aloud while the turn is already open.
  step.cues.forEach((cue, index) => {
    if (cue.opens_turn === undefined) return;
    const place = `${where}.cues[${index}].opens_turn`;
    ensure(cue.opens_turn === true, place, 'Write opens_turn: true, or leave it out.');
    ensure(step.turn !== undefined, place, 'Only a step with a turn has a cue that opens it.');
    ensure(index === step.cues.length - 1, place, 'Only the step\'s last cue opens its turn.');
  });
  if (step.turn === undefined) return checked;
  return { ...checked, turn: checkTurn(step.turn, `${where}.turn`, {
    checkTarget: (value, place) => checkTarget(value, targetKeys, place, 'a target'),
    checkEdit,
  }) };
}

function checkCue(cue, where, used) {
  ensure(isRecord(cue), where, 'Write a cue as a map.');
  checkId(cue.id, `${where}.id`, used);
  ensure(isText(cue.say), `${where}.say`, 'Give the cue the narration it says.');
  const pauseAfter = cue.pause_after ?? defaultPauseAfter;
  ensure(isNumber(pauseAfter) && pauseAfter >= 0, `${where}.pause_after`, 'Give pause_after in seconds, 0 or more.');
  const entries = cue.do ?? [];
  ensure(Array.isArray(entries), `${where}.do`, 'List the cue\'s actions.');
  entries.forEach((entry, index) => {
    const place = `${where}.do[${index}]`;
    checkAction(entry, place);
    ensure(entry.at === undefined || typeof entry.at === 'string', `${place}.at`, 'Write at as words of the narration.');
  });
  actionAnchors({ ...cue, do: entries }, 1).forEach((anchors, index) => {
    const place = `${where}.do[${index}]`;
    ensure(anchors.at !== null, `${place}.at`, `"${entries[index].at}" does not occur in this cue's narration${index > 0 ? ' after the previous anchor' : ''}.`);
    anchors.fill.forEach((anchor, entryIndex) => ensure(anchor !== null, `${place}.by.fill[${entryIndex}].at`,
      `"${controlPath(entries[index]).fill[entryIndex].at}" does not occur in this cue's narration after the previous anchor.`));
    ensure(anchors.submit !== null, `${place}.by.submit_at`,
      `"${entries[index].by?.submit_at}" does not occur in this cue's narration after the change's own at and its fields' words.`);
  });
  if (cue.expect !== undefined) checkExpectList(cue.expect, `${where}.expect`);
  return { ...cue, do: entries, pause_after: pauseAfter };
}

function checkAction(entry, where) {
  ensure(isRecord(entry), where, 'Write an action as a map.');
  const unknown = Object.keys(entry).find(key => !actions.includes(key) && !['at', 'label', 'by', 'unspoken'].includes(key));
  ensure(unknown === undefined, where, `Unknown action "${unknown}".`);
  const named = actions.filter(key => key in entry);
  ensure(named.length === 1, where, `Write exactly one action in each entry of do; this one has ${named.join(', ') || 'none'}.`);
  const [action] = named;
  ensure(entry.label === undefined || (action === 'highlight' && typeof entry.label === 'string'), `${where}.label`,
    'Only a highlight has a label, and it is text.');
  ensure(entry.by === undefined || pressingActions.includes(action), `${where}.by`,
    `Only ${pressingActions.join(', ')} press the Studio's controls, so only they have by.`);
  ensure(entry.unspoken === undefined || isText(entry.unspoken), `${where}.unspoken`,
    'Say with unspoken why the narration does not name what this action rings or presses.');
  actionChecks[action](entry[action], where);
  if (entry.by !== undefined) checkBy(entry.by, `${where}.by`);
}

/**
 * A change's `by`: the Studio controls that show it being made, as { open?, fill?, submit?, submit_at? }. `open` and
 * `submit` are targets of controls; `fill` lists in order what is done there: { field, text } or { field, choose } for
 * a field named by its label, { press } for a control named by its name, each optionally `in` a region (a group or
 * fieldset, by its name) that holds it. With `submit` the form saves as a whole; `submit_at`, words of the cue's
 * narration (after the change's own `at`), is when. `open` may be left out when the fields are on screen already or
 * presses in `fill` open them; without `submit` (fields that save themselves, as Properties' do) so may `fill` (the
 * press makes the change).
 */
function checkBy(by, where) {
  ensure(isRecord(by), where, 'Write by as { open, fill, submit }.');
  const unknown = Object.keys(by).find(key => !['open', 'fill', 'submit', 'submit_at'].includes(key));
  ensure(unknown === undefined, where, `Unknown key "${unknown}" in by; use open, fill, submit and submit_at.`);
  ensure(by.submit_at === undefined || isText(by.submit_at), `${where}.submit_at`, 'Write submit_at as words of the narration.');
  ensure(by.submit_at === undefined || by.submit !== undefined, `${where}.submit_at`,
    'Only a form saved with submit has a submit_at; fields that save themselves are saved as they are filled in.');
  const savesItself = by.submit === undefined;
  if (!savesItself) checkTarget(by.submit, targetKeys, `${where}.submit`, 'the control that submits the form');
  if (by.open !== undefined) checkTarget(by.open, targetKeys, `${where}.open`, 'the control that opens the form');
  if (by.fill === undefined && savesItself) {
    ensure(by.open !== undefined, where, 'Name the control to press with open, or the fields to fill in with fill.');
    return;
  }
  ensure(by.open !== undefined || by.fill !== undefined, where, 'Name the control that opens the form with open, or the presses that open it in fill.');
  ensure(Array.isArray(by.fill) && by.fill.length > 0, `${where}.fill`, 'List the fields to fill in.');
  by.fill.forEach((entry, index) => checkFillEntry(entry, `${where}.fill[${index}]`));
}

/**
 * One entry of a `by`'s fill: { field, text }, { field, choose }, { press } (a control's name, or any target, such as
 * { port: checkout.charge }) or { look } (a field, control or group by its name, ringed and left as it is), each with
 * an optional `in`, `at` (words of the narration on which it starts) and `unspoken` (why the narration does not name it).
 */
function checkFillEntry(entry, place) {
  const shape = 'Write a fill entry as { field, text }, { field, choose }, { press }, { close } or { look }, each with an optional in, at and unspoken.';
  ensure(isRecord(entry), place, shape);
  ensure(entry.in === undefined || isText(entry.in), `${place}.in`, 'Name the region that holds it, as text.');
  ensure(entry.at === undefined || isText(entry.at), `${place}.at`, 'Write at as words of the narration.');
  ensure(entry.unspoken === undefined || isText(entry.unspoken), `${place}.unspoken`,
    'Say with unspoken why the narration does not name it.');
  const keys = Object.keys(entry).filter(key => !['in', 'at', 'unspoken'].includes(key));
  for (const key of ['press', 'close', 'look']) {
    if (!(key in entry)) continue;
    ensure(keys.length === 1, place, `A ${key} entry names one thing, alone.`);
    if (!isText(entry[key])) checkTarget(entry[key], targetKeys, `${place}.${key}`, `the thing to ${key === 'look' ? 'look at' : key}`);
    return;
  }
  ensure(isText(entry.field), place, 'Name the field to fill in by its label.');
  const values = ['text', 'choose'].filter(key => key in entry);
  ensure(values.length === 1 && keys.length === 2 && isText(entry[values[0]]), place,
    'Fill a field with exactly one of text or choose, as text.');
}

const actionChecks = {
  view: (value, where) => ensure(tourViews.includes(value), where, `Unknown view "${value}".`),
  open: (value, where) => {
    const key = onlyKey(value, scopeKeys, where, 'open');
    ensure(isText(value[key]), where, `Name the type whose ${key} to open.`);
  },
  select: (value, where) => { if (value !== 'none') checkTarget(value, elementKeys, where, 'an element'); },
  highlight: (value, where) => { if (value !== 'none') checkTarget(value, targetKeys, where, 'a target'); },
  change: (value, where) => {
    const edits = Array.isArray(value) ? value : [value];
    ensure(edits.length > 0, where, 'A change needs at least one edit.');
    edits.forEach(edit => checkEdit(edit, where));
  },
  overlay: (value, where) => {
    ensure(isRecord(value) && Object.keys(value).length === 1, where, 'Write overlay as { <kind>: on } or { <kind>: off }.');
    const [[kind, state]] = Object.entries(value);
    ensure(tourOverlays.includes(kind), where, `Unknown overlay "${kind}".`);
    ensure(overlaySwitch.has(state), where, `Switch overlay "${kind}" on or off.`);
  },
  run: (value, where) => ensure(value === 'simulation', where, 'The only run is run: simulation.'),
  compare: (value, where) => ensure(value === 'versions', where, 'The only comparison is compare: versions.'),
  wait: (value, where) => ensure(value === 'results' || (isNumber(value) && value > 0), where,
    'Wait for results or for a positive number of seconds.'),
  version: (value, where) => {
    const key = onlyKey(value, ['new', 'open'], where, 'version');
    ensure(isText(value[key]), where, `Name the version to ${key === 'new' ? 'make' : 'open'}.`);
  },
  press: (value, where) => checkTarget(value, targetKeys, where, 'the control to press'),
};

/**
 * A target: one of `keys` naming it, and optionally `in` (the region that holds it) and, on a region, `row` (a row of
 * its table, by its first cell) with an optional `cell` (that row's cell, by its column's header).
 */
function checkTarget(value, keys, where, what) {
  ensure(isRecord(value), where, `Write ${what} as a map.`);
  const { in: region, row, cell, ...named } = value;
  const key = onlyKey(named, keys, where, what);
  const name = named[key];
  ensure(isText(name), where, `Name the ${key}.`);
  ensure(region === undefined || isText(region), `${where}.in`, 'Name the region that holds it, as text.');
  ensure(row === undefined || (key === 'region' && isText(row)), `${where}.row`, 'Only a region has a row, named as text.');
  ensure(cell === undefined || (row !== undefined && isText(cell)), `${where}.cell`, 'A cell is named, as text, in a row.');
  if (key === 'view') ensure(tourViews.includes(name), where, `Unknown view "${name}".`);
  if (key === 'panel') ensure(tourPanels.includes(name), where, `Unknown panel "${name}".`);
  if (key === 'port') ensure(/^[^.]+\.[^.]+$/.test(name), where, 'Name a port as component.port.');
}

function checkEdit(edit, where) {
  const forms = [...Object.keys(textEditForms), ...Object.keys(commandForms)];
  ensure(isRecord(edit), where, 'Write an edit as a map.');
  const named = forms.filter(form => form in edit);
  ensure(named.length === 1, where, `Write each edit with exactly one of ${forms.join(', ')}.`);
  const [form] = named;
  if (form in textEditForms) {
    const partner = textEditForms[form];
    ensure(typeof edit[form] === 'string' && typeof edit[partner] === 'string', where, `A "${form}" edit needs "${partner}".`);
    return;
  }
  const command = edit[form];
  ensure(isRecord(command) && commandForms[form].every(key => isText(command[key])), where,
    `Write ${form} with ${commandForms[form].join(' and ')}.`);
  if (form === 'watch') ensure(watchMethods.includes(command.with), where, `Watch with ${watchMethods.join(' or ')}.`);
}

function checkExpectList(list, where) {
  ensure(Array.isArray(list), where, 'List the expectations.');
  // The forms and their paths are tour-expect.mjs's.
  list.forEach((entry, index) => {
    const fault = expectFault(entry);
    ensure(fault === undefined, `${where}[${index}]`, fault);
  });
}

/** Seconds a cue's narration lasts without audio: words / (2.6 × speed), at least 1.5. */
export function narrationSeconds(say, speed = 1) {
  const words = say.split(/\s+/).filter(Boolean).length;
  return Math.max(shortestNarration, words / (wordsPerSecond * speed));
}

const letterCount = text => text.replace(/\s+/g, '').length;

/**
 * The time at which the narration reaches character `offset`. `marks` are the recording's word times, [character
 * offset, time] in the unit of `duration`, in order; between two known times (the start, the marks, the end) time is
 * spread over the words by their length. Without marks that spreads the whole duration.
 */
function timeAt(say, offset, duration, marks = []) {
  const points = [[0, 0], ...marks.filter(([at, time]) => at <= say.length && time <= duration), [say.length, duration]];
  const before = points.findLast(([at]) => at <= offset);
  const after = points.find(([at]) => at >= offset);
  const letters = letterCount(say.slice(before[0], after[0]));
  if (!letters) return before[1];
  return before[1] + (after[1] - before[1]) * letterCount(say.slice(before[0], offset)) / letters;
}

/**
 * Seconds from the start of the narration at which `phrase` is reached, searching from character offset `from`;
 * undefined when it does not occur. `offset` is the character offset just after the phrase, where the search for
 * the next anchor continues. `marks`, the recording's word times, place it on the word as spoken (see timeAt).
 */
export function anchorTime(say, phrase, duration, from = 0, marks = []) {
  const start = say.indexOf(phrase, from);
  if (start < 0) return undefined;
  return { time: timeAt(say, start, duration, marks), start, offset: start + phrase.length };
}

/** The action of an entry of `do`. */
const actionOf = entry => actions.find(key => key in entry);

const overlayLabels = { allocation: 'Allocation', workloads: 'Workloads', results: 'Results' };

/**
 * The Studio controls an action presses, as a `by` ({ open?, fill, submit? }): its own `by`, or the path the Studio
 * offers for it (W4); null for an action that presses nothing (a highlight, a wait, a scope) or `select: none`.
 * - `view`: the view's button (through the folded "View: …" button where the row has folded);
 * - `select`: the element's own button on the canvas, or its entry in the Requirements list;
 * - `run`: Run simulation; `compare`: Version, Compare versions, Run and compare (the last press of these two starts
 *   the run through the Studio, which the tour then waits for);
 * - `overlay`: Overlays, then the overlay's checkbox;
 * - `version: { new }`: Menu, New version from this one, Version name, Create version;
 *   `version: { open }`: Version, then the version's radio button in Versions;
 * - `press`: that control.
 */
export function controlPath(entry) {
  if (entry.by !== undefined) return entry.by;
  const action = actionOf(entry);
  const value = entry[action];
  switch (action) {
    case 'view': return { fill: [{ press: { view: value } }] };
    case 'select': return value === 'none' ? null : { fill: [{ press: value }] };
    case 'press': return { fill: [{ press: value }] };
    case 'run': return { fill: [{ press: 'Run simulation' }] };
    case 'compare': return { fill: [{ press: 'Version' }, { press: 'Compare versions' }, { press: 'Run and compare' }] };
    case 'overlay': {
      const [[kind]] = Object.entries(value);
      return { fill: [{ press: 'Overlays' }, { press: overlayLabels[kind], in: 'Show from other views' },
        { close: 'Overlays', unspoken: 'the tour closes what it opened' }] };
    }
    case 'version': return value.new !== undefined
      ? { open: { control: 'Menu' }, fill: [{ press: 'New version from this one' }, { field: 'Version name', text: value.new }],
        submit: { control: 'Create version' } }
      : { fill: [{ press: 'Version' }, { press: value.open, in: 'Versions' }] };
    default: return null;
  }
}

/**
 * Where the words of a cue's actions fall, on the cue's time in the unit of `narration` (`marks`, see timeAt): for each
 * action { at, fill: [one per entry of its controlPath's fill], submit }, each an anchor ({ time, start, offset }),
 * undefined where no words are written, or null where the words do not occur where they must. Words are looked for in
 * order: an action's `at` after the previous anchor; its first fill entry's from the start of the action's own words
 * (so they may be the same words), each later one after the one before; `submit_at` after all of them.
 * `checkTour` and the player both use this, so a script that passes the check is played as it is written.
 */
export function actionAnchors(cue, narration, marks = []) {
  let from = 0;
  const find = (phrase, after) => {
    if (phrase === undefined) return undefined;
    const anchor = anchorTime(cue.say, phrase, narration, after, marks);
    if (!anchor) return null;
    from = Math.max(from, anchor.offset);
    return anchor;
  };
  return cue.do.map(entry => {
    const at = find(entry.at, from);
    let fillFrom = at ? at.start : from;
    const fill = (controlPath(entry)?.fill ?? []).map(item => {
      const anchor = find(item.at, fillFrom);
      if (anchor) fillFrom = anchor.offset;
      return anchor;
    });
    return { at, fill, submit: find(entry.by?.submit_at, from) };
  });
}

/**
 * When a cue's actions start and end as written, on the cue's time in the unit of `narration` (its length, in ms at
 * speed 1; `marks` are the recording's word times, see timeAt): an action without `at` starts when the one before it
 * has ended, an action with `at` when the narration reaches its words, if that is later. Waiting a number of seconds
 * takes that long; an action that presses Studio controls (controlPath) takes as long as its presses, looks and typing
 * (formSchedule), each fill entry with its own words starting no sooner than they, and a form saved at its `submit_at`
 * words ends no sooner than they; every other action is taken as instant, and so are runs and comparisons themselves.
 * Everything is at speed 1: the player runs the whole cue at the student's speed.
 * Returns { starts, ends: [of each action], entries and entryEnds: [for each action, the start and the end of each of
 * its fill entries, or null], late: [{ index, entry?, by, words }: an action or fill entry that starts `by` ms after its words because the
 * one before it still ran], end: when the narration and the actions are over }.
 */
export function cueSchedule(cue, narration, marks = []) {
  const anchors = actionAnchors(cue, narration, marks);
  let time = 0;
  const starts = [];
  const ends = [];
  const entries = [];
  const entryEnds = [];
  const late = [];
  cue.do.forEach((entry, index) => {
    const { at, fill, submit } = anchors[index];
    if (at) {
      if (time > at.time) late.push({ index, by: time - at.time, words: entry.at });
      time = Math.max(time, at.time);
    }
    starts.push(time);
    if (isNumber(entry.wait)) time += entry.wait * 1000;
    const path = controlPath(entry);
    if (path) {
      const placed = formSchedule(path, { start: time, anchors: fill.map(anchor => anchor?.time), submitAt: submit?.time });
      placed.entries.forEach((begin, entryIndex) => {
        const words = fill[entryIndex];
        if (words && begin > words.time) late.push({ index, entry: entryIndex, by: begin - words.time, words: path.fill[entryIndex].at });
      });
      entries.push(placed.entries);
      entryEnds.push(placed.ends);
      time = placed.end;
    } else {
      entries.push(null);
      entryEnds.push(null);
    }
    ends.push(time);
  });
  return { starts, ends, entries, entryEnds, late, end: Math.max(narration, time) };
}

/**
 * The tour's timeline, in milliseconds at speed 1: every cue's narration and actions as `cueSchedule` places them,
 * then its `pause_after`, one after the other through all steps; the student's turns take no time on it.
 * `narrationOf(cue)` gives a cue's narration at speed 1 as { narration: ms, marks: [[offset, ms]] }.
 * Returns { total, steps: [{ start, end, cues: [{ start, end, starts, ends, entries }]}] }, where a cue's `starts`,
 * `ends` and `entries` are when its actions and their fill entries start and end (cueSchedule), from the cue's own
 * start.
 */
export function tourTimeline(tour, narrationOf) {
  let time = 0;
  const steps = tour.steps.map(step => {
    const stepStart = time;
    const cues = step.cues.map(cue => {
      const { narration, marks } = narrationOf(cue);
      const { starts, ends, entries, entryEnds, end } = cueSchedule(cue, narration, marks);
      const start = time;
      time += end + cue.pause_after * 1000;
      return { start, end: time, starts, ends, entries, entryEnds };
    });
    return { start: stepStart, end: time, cues };
  });
  return { total: time, steps };
}

/** A timeline's length (`total`, ms) in whole minutes, at least one: what the tour page says the tour takes. */
export const tourMinutes = total => Math.max(1, Math.round(total / 60000));

/**
 * Where `time` (ms, clamped to the timeline) falls: { stepIndex, cueIndex, offset } with `offset` from the cue's start.
 * A time on the boundary between two steps is the start of the later one; the timeline's end is `{ end: true }` with
 * the last step's index, the end of the tour's last step.
 */
export function timelinePlace(timeline, time) {
  const at = Math.max(0, time);
  const stepIndex = timeline.steps.findIndex(step => at < step.end);
  if (stepIndex < 0) return { end: true, stepIndex: timeline.steps.length - 1 };
  const { cues } = timeline.steps[stepIndex];
  const cueIndex = cues.findIndex(cue => at < cue.end);
  return { end: false, stepIndex, cueIndex, offset: at - cues[cueIndex].start };
}

const longestSubtitle = 140;
// Where a long sentence may be shown in two parts, strongest break first: after a colon, semicolon or dash, then a comma.
const clauseBreaks = [/[:;—–](?=\s)/g, /,(?=\s)/g];

/**
 * `sentence` in parts of at most `longestSubtitle` characters where it has clause breaks: it is cut after the strongest
 * break that leaves both parts short enough, nearest its middle, or else after any break nearest its middle.
 */
function subtitleParts(sentence) {
  if (sentence.length <= longestSubtitle) return [sentence];
  const cutsOf = pattern => [...sentence.matchAll(pattern)].map(match => match.index + match[0].length);
  const nearestMiddle = cuts => cuts.sort((a, b) => Math.abs(a - sentence.length / 2) - Math.abs(b - sentence.length / 2))[0];
  const fits = cut => cut <= longestSubtitle && sentence.length - cut <= longestSubtitle;
  const cut = clauseBreaks.map(pattern => nearestMiddle(cutsOf(pattern).filter(fits))).find(Number.isFinite)
    ?? nearestMiddle(clauseBreaks.flatMap(cutsOf));
  if (cut === undefined) return [sentence];
  return [...subtitleParts(sentence.slice(0, cut).trim()), ...subtitleParts(sentence.slice(cut).trim())];
}

/**
 * The subtitles of a cue with the time each starts: [{ text, start }]. Each is a sentence (it ends at . ! or ? before a
 * space), or a part of one too long for the subtitle's lines, cut at a clause break.
 */
export function subtitleSentences(say, duration, marks = []) {
  const sentences = [];
  let from = 0;
  for (const text of say.trim().split(/(?<=[.!?]["')\]]*)\s+/).flatMap(subtitleParts)) {
    const offset = say.indexOf(text, from);
    sentences.push({ text, start: timeAt(say, offset, duration, marks) });
    from = offset + text.length;
  }
  return sentences;
}

/**
 * Apply a `change` (one edit or a list) to a design and return the new design. A list is one change: consecutive
 * text edits apply to the text one after another, and the text is parsed only before a command and at the end, so
 * the texts in between need not be designs.
 */
export function changeDesign(design, change, studio) {
  const edits = Array.isArray(change) ? change : [change];
  let current = design;
  let text;
  const settled = () => {
    if (text !== undefined) current = studio.parseDesign(text);
    text = undefined;
    return current;
  };
  for (const edit of edits) {
    if (edit.watch) current = studio.watch(settled(), edit.watch);
    else if (edit.convert) current = studio.convert(settled(), edit.convert);
    else text = applyTextEdit(text ?? studio.printDesign(current), edit);
  }
  return settled();
}

const snapshot = state => ({
  ...state, overlays: [...state.overlays], ranVersions: [...state.ranVersions], compared: state.compared && [...state.compared],
  opened: state.opened.map(target => ({ ...target })),
});

/** The script's element kinds that can be selected, and the records of a design that are of each kind. */
const elementLists = {
  type: design => design.types,
  component: design => design.instances,
  connector: design => [...(design.connections ?? []), ...(design.connectorInstances ?? [])],
  host: design => design.hosts,
  workload: design => design.workloads,
  requirement: design => design.review?.requirements,
  scenario: design => design.review?.scenarios,
};

/** A design's elements as the script names them, as `kind:id` keys. */
function designElementKeys(design) {
  return Object.entries(elementLists).flatMap(([kind, list]) => (list(design) ?? []).map(record => `${kind}:${record.id}`));
}

/**
 * The selection after a change from design `before` to `after`, as the Studio keeps it: a renamed selected element
 * stays selected under its new name, a removed one is no longer selected, and an element a press of the Studio's
 * controls makes (`throughControls`: the change has `by`) is selected, as the Studio selects what its Add buttons, port
 * presses and Define a component type make, and a requirement or scenario its form saves. A change applied at once selects nothing new.
 */
function selectionAfterChange(selection, before, after, throughControls) {
  const had = new Set(designElementKeys(before));
  const has = designElementKeys(after);
  const added = has.filter(key => !had.has(key)).map(key => key.split(/:(.*)/s));
  const [kind, id] = selection ? Object.entries(selection)[0] : [];
  if (kind in elementLists && !has.includes(`${kind}:${id}`)) {
    const renamed = added.filter(([addedKind]) => addedKind === kind);
    return renamed.length === 1 ? { [kind]: renamed[0][1] } : null;
  }
  // Placing the first component also makes its automatic host, which the Studio does not select.
  const made = added.length > 1 ? added.filter(([addedKind]) => addedKind !== 'host') : added;
  if (throughControls && made.length === 1) return { [made[0][0]]: made[0][1] };
  return selection;
}

/**
 * What stays open after an action that presses `path` (its controlPath), from `opened`, the targets of the controls the
 * tour pressed and has not closed. A press of a control adds it (only a disclosure among them, a `summary` or a control
 * that says it expands, is opened again when a scene is shown); `{ close }` and a press of *Close X* (a box's own close
 * button) take it away. A form saved as a whole closes what was opened for it, and presses that choose a view, an
 * element or a port open nothing that stays.
 */
function openedAfter(opened, path) {
  if (!path || path.submit !== undefined) return opened;
  let now = opened;
  const without = name => now.filter(target => target.control !== name);
  for (const item of [path.open && { press: path.open }, ...(path.fill ?? [])].filter(Boolean)) {
    if (item.close !== undefined) {
      now = without(typeof item.close === 'string' ? item.close : item.close.control);
      continue;
    }
    if (item.press === undefined) continue;
    const target = typeof item.press === 'string' ? { control: item.press, ...(item.in !== undefined && { in: item.in }) } : item.press;
    if (target.control === undefined) continue;
    const closes = /^Close (.+)$/.exec(target.control);
    if (closes) now = without(closes[1]);
    else if (!now.some(other => other.control === target.control && other.in === target.in)) now = [...now, { ...target }];
  }
  return now;
}

/** The last element `path`'s presses select (a diagram element or an entry of the Requirements list), or undefined. */
function pressedElement(path) {
  const targets = (path?.fill ?? []).map(item => item.press).filter(target => target && typeof target !== 'string');
  return targets.filter(target => Object.keys(target).some(key => key in elementLists)).at(-1);
}

/** The actions that show another view, where nothing opened in the one before stays open. */
const viewChanging = new Set(['view', 'open', 'compare']);

/** `compared` once the open version changed: a comparison that showed it is gone, as the Studio clears it. */
const comparedAfterChange = state => (state.compared?.includes(state.project.open) ? null : state.compared);

const sceneActions = {
  view: (state, view) => ({ ...state, view, scope: null, selection: null }),
  open: (state, scope) => ({ ...state, view: 'components', scope: { ...scope }, selection: null }),
  select: (state, element) => ({ ...state, selection: element === 'none' ? null : { ...element } }),
  highlight: (state, target, entry) => ({ ...state, highlight: target === 'none' ? null : { target: { ...target }, label: entry.label ?? null } }),
  change: (state, change, entry, studio) => {
    const before = openEntry(state.project).design;
    const after = changeDesign(before, change, studio);
    return {
      ...state, fresh: false, compared: comparedAfterChange(state), project: withOpenDesign(state.project, after),
      selection: selectionAfterChange(state.selection, before, after, entry.by !== undefined),
    };
  },
  overlay: (state, value) => {
    const [[kind, setting]] = Object.entries(value);
    const others = state.overlays.filter(item => item !== kind);
    return { ...state, overlays: (overlaySwitch.get(setting) ? [...others, kind] : others).sort() };
  },
  run: state => ({
    ...state, ran: true, fresh: true, ranVersions: [...new Set([...state.ranVersions, openEntry(state.project).name])],
  }),
  compare: state => {
    if (state.project.versions.length < 2) throw new Error('compare: versions needs two versions.');
    // Compare versions compares every version, the reference (the one the open version came from) first.
    const names = state.project.versions.map(version => version.name);
    const reference = openEntry(state.project).from;
    const compared = names.includes(reference) ? [reference, ...names.filter(name => name !== reference)] : names;
    return { ...state, view: 'comparison', scope: null, selection: null, ran: true, fresh: true, compared };
  },
  // Auto-run brings results only for a version that has been run before, so waiting is allowed only there.
  wait: (state, value) => {
    if (value !== 'results') return state;
    if (!state.ranVersions.includes(openEntry(state.project).name)) {
      throw new Error('wait: results needs an earlier run of this version. Use run: simulation.');
    }
    return { ...state, fresh: true };
  },
  // A press changes what the Studio shows (a disclosure, a list), not the design or the view the scene keeps.
  press: state => state,
  version: (state, value) => {
    if (value.open !== undefined) return { ...state, fresh: false, project: switchVersion(state.project, value.open) };
    const { project, issue } = branchVersion(state.project, { name: value.new });
    if (issue) throw new Error(issue);
    return { ...state, fresh: false, project };
  },
};

/** `state` after the action `entry` of the cue at `where`, as data; an action that cannot be applied is a TourError. */
function applyAction(state, entry, studio, where) {
  const action = actions.find(key => key in entry);
  try {
    const path = controlPath(entry);
    const pressed = pressedElement(path);
    const before = pressed ? { ...state, selection: { ...pressed } } : state;
    const next = sceneActions[action](before, entry[action], entry, studio);
    // Another view, or Properties drawn for another element, shows none of what was opened before.
    const redrawn = viewChanging.has(action) || (action === 'select' && JSON.stringify(next.selection) !== JSON.stringify(state.selection));
    return { ...next, opened: redrawn ? [] : openedAfter(state.opened, path) };
  } catch (error) {
    throw new TourError(where, error.message);
  }
}

/**
 * The scene within `cue` once its first `count` actions have been done: `scene` (the scene at the start of the cue,
 * from `tourScenes`) with those actions applied as data. A seek uses it to show the tour's state at a moment within a
 * cue without playing what came before.
 */
export function sceneWithin(scene, cue, count, studio) {
  return cue.do.slice(0, count).reduce((state, entry, index) => applyAction(state, entry, studio, `do[${index}]`), snapshot(scene));
}

/**
 * The scene at the start of every cue and at the end of every step of a checked tour (see `checkTour`):
 * `[{ id, scenes: Scene[], end: Scene, after: Scene }]` in step order: `end` is the scene of the step's turn, after its
 * last cue; `after` is `end` with the turn's `complete` applied (tour-turns.mjs), where the next step starts. A
 * highlight lasts until the end of its step. `compared` names the versions the last comparison shows, or is null; a
 * change of one of them clears it.
 * A scene's `ran` says a simulation (a run or a comparison) has been run at all; `fresh` says the results on screen
 * describe the design as it is (a run, a comparison or awaited results came after the last change or version switch);
 * `ranVersions` names the versions `run: simulation` has run, the only ones `wait: results` may wait on.
 */
export function tourScenes(tour, studio) {
  let state = {
    project: projectOf(startDesign(tour.start, studio)), view: tour.start.view, scope: null, selection: null,
    overlays: [...new Set(tour.start.overlays)].sort(), highlight: null, ran: false, fresh: false, ranVersions: [], compared: null,
    opened: [],
  };
  return tour.steps.map((step, stepIndex) => {
    state = { ...state, highlight: null };
    const scenes = step.cues.map((cue, cueIndex) => {
      const scene = snapshot(state);
      cue.do.forEach((entry, index) => {
        state = applyAction(state, entry, studio, `steps[${stepIndex}].cues[${cueIndex}].do[${index}]`);
      });
      return scene;
    });
    const end = snapshot(state);
    completeActions(step.turn?.complete ?? []).forEach((entry, index) => {
      state = applyAction(state, entry, studio, `steps[${stepIndex}].turn.complete (action ${index + 1})`);
    });
    return { id: step.id, scenes, end, after: snapshot(state) };
  });
}

function startDesign(start, studio) {
  if (start.design === undefined) return studio.blankDesign();
  try {
    return studio.parseDesign(start.design);
  } catch (error) {
    throw new TourError('start.design', error.message);
  }
}

// A number of the narration: digits with optional thousands commas and decimals, not part of a name like QS-1. A unit
// may follow it after a space, a hyphen ("7-second") or nothing at all ("500ms").
const statedNumber = /(?<![\w.,-])(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?!\d)/g;
const wordAfter = /^(?:\s*|-)(%|[A-Za-z]+)/;
// The unit after a measured number sets the scale of the value it states: seconds are read in milliseconds, a
// percentage as a fraction. Any other word leaves the number as it is.
const unitScales = { milliseconds: 1, millisecond: 1, seconds: 1000, second: 1000, percent: 0.01, '%': 0.01 };
const sameNumber = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** Every number of a narration, with the word that follows it: [{ text, value, unit }]. */
function narrationNumbers(say) {
  return [...say.matchAll(statedNumber)].map(match => {
    const word = wordAfter.exec(say.slice(match.index + match[0].length))?.[1];
    return { text: match[0], value: Number(match[0].replace(/,/g, '')), word };
  });
}

/**
 * The numbers of a checked tour's narration that nothing accounts for, as `step / cue: "number unit"`. A number is
 * accounted for by a `given` entry with the same value whose unit follows it directly, or as a measured value: an
 * `equals` or `about` value of its cue's `expect`, or of its step's when the cue has none, at the scale its unit sets.
 */
export function narrationNumberFaults(tour) {
  const given = tour.given ?? [];
  const faults = [];
  for (const step of tour.steps) {
    for (const cue of step.cues) {
      const expected = (cue.expect ?? step.expect ?? []).flatMap(entry => [entry.equals, entry.about].filter(isNumber));
      for (const { text, value, word } of narrationNumbers(cue.say)) {
        const isGiven = given.some(entry => entry.value === value && entry.unit === word);
        const measured = value * (unitScales[word] ?? 1);
        if (isGiven || expected.some(candidate => sameNumber(candidate, measured))) continue;
        faults.push(`${step.id} / ${cue.id}: "${word in unitScales ? `${text} ${word}` : text}"`);
      }
    }
  }
  return faults;
}

const viewLabels = {
  requirements: 'Requirements', components: 'Components', architecture: 'Architecture', availability: 'Availability',
  deployment: 'Deployment', workloads: 'Workloads', results: 'Results', comparison: 'Compare versions', tactics: 'Styles and tactics',
};

/** The words the narration names a target by: its name as the script writes it (a port by its own name, a row by its first cell). */
function targetLabel(target) {
  if (typeof target === 'string') return target;
  const { in: _region, row, cell, ...named } = target;
  const [[kind, name]] = Object.entries(named);
  if (row !== undefined) return [row, cell].filter(Boolean).join(' ');
  if (kind === 'view') return viewLabels[name];
  if (kind === 'port') return name.split('.')[1];
  if (kind === 'path' && name === 'summary') return 'path';
  return name;
}

/**
 * What an action rings or presses, each as { label, unspoken }: a highlight's target, and every control of the action's
 * controlPath (its opener, each fill entry, its save control). `unspoken` is the entry's reason for leaving it unsaid.
 */
function controlLabels(entry) {
  const action = actionOf(entry);
  if (action === 'highlight') return entry.highlight === 'none' ? [] : [{ label: targetLabel(entry.highlight), unspoken: entry.unspoken }];
  const path = controlPath(entry);
  if (!path) return [];
  const item = (target, unspoken = entry.unspoken) => ({ label: targetLabel(target), unspoken });
  return [
    ...(path.open ? [item(path.open)] : []),
    ...(path.fill ?? []).map(fill => item(fill.press ?? fill.close ?? fill.look ?? fill.field, fill.unspoken ?? entry.unspoken)),
    ...(path.submit ? [item(path.submit)] : []),
  ];
}

/** `text` as the rules compare it: lower case, white space collapsed, a trailing unit in brackets ("(ms)") left out. */
const spokenForm = text => text.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Whether `said` names `name` as words of its own, not inside a longer word ("mail" is not in "mailer"). */
function namesWord(said, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u').test(said);
}

/** How far past its speech a cue's editing may run, at 1×, in ms (rule W3). */
export const editingOverrunMs = 1000;

/**
 * The faults of a checked tour against the teaching rules, for a script that declares `rules: teaching` (none for
 * others), each as `step / cue / do[i] (action): what is wrong`:
 * - a step with a turn has a cue that opens it (`opens_turn`), and that cue names the turn's `show`;
 * - every action but a cue's first starts on words of the narration (`at`);
 * - the narration names what each action rings or presses (W1, W2), as the script names it, unless it says `unspoken`;
 * - at the pace of tour-form-timing.mjs, no action or fill entry still runs when its own words come (W1), and no cue's
 *   editing ends more than `editingOverrunMs` after its speech (W3).
 * `narrationOf(cue)` gives a cue's narration at speed 1 as { narration: ms, marks }; by default the silent estimate.
 */
export function teachingRuleFaults(tour, narrationOf = cue => ({
  narration: narrationSeconds(cue.say, tour.speech?.speed ?? 1) * 1000, marks: [],
})) {
  if (tour.rules !== 'teaching') return [];
  const faults = [];
  for (const step of tour.steps) {
    // A turn's instructions are read aloud by the cue that opens it, which names what the turn rings.
    const opening = step.cues.find(cue => cue.opens_turn);
    if (step.turn && !opening) faults.push(`${step.id}: the step has a turn, but no cue opens it (opens_turn).`);
    const shown = step.turn?.show && targetLabel(step.turn.show);
    if (opening && shown && !namesWord(spokenForm(opening.say), spokenForm(shown))) {
      faults.push(`${step.id} / ${opening.id} (opens_turn): the narration does not name "${shown}", which the turn rings.`);
    }
    for (const cue of step.cues) {
      const said = spokenForm(cue.say);
      const where = index => `${step.id} / ${cue.id} / do[${index}] (${actionOf(cue.do[index])})`;
      cue.do.forEach((entry, index) => {
        if (index > 0 && entry.at === undefined) faults.push(`${where(index)}: starts on no words; give it an at.`);
        for (const { label, unspoken } of controlLabels(entry)) {
          if (unspoken === undefined && !said.includes(spokenForm(label))) {
            faults.push(`${where(index)}: the narration does not name "${label}", which it rings or presses.`);
          }
        }
      });
      const { narration, marks } = narrationOf(cue);
      const { ends, late } = cueSchedule(cue, narration, marks);
      const seconds = ms => `${(ms / 1000).toFixed(2)} s`;
      for (const { index, entry, by, words } of late) {
        const what = entry === undefined ? '' : ` fill[${entry}]`;
        faults.push(`${where(index)}${what}: starts ${seconds(by)} after its words "${words}", because what comes before it still runs.`);
      }
      const editingEnd = Math.max(0, ...ends);
      if (editingEnd - narration > editingOverrunMs) {
        faults.push(`${step.id} / ${cue.id}: its editing ends ${seconds(editingEnd - narration)} after its speech.`);
      }
    }
  }
  return faults;
}
