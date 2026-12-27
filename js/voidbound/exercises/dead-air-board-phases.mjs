/**
 * Dead Air on one board, phases 2 and 3 (design section 25 and its "Measured on the simulator"): the student's
 * criterion judged on Architecture Studio's simulator, the captain's reading of it, the design read back from the
 * Studio model the student edits, the steps of phase 3, hints, the debrief and the decision record's draft, and every
 * line the student reads or hears in them (`script`, below; docs/stargazer-exercise-1-script.md is generated from it
 * by scripts/write-stargazer-exercise-1-script.mjs). Pure: no DOM. The board (board-model.mjs, board-view.mjs) shows
 * the lines and passes back what the student did; it is wired to this module in a later step.
 *
 * Every number comes from a run of the measuring module (dead-air-board-measure.mjs). Each cell of the student's table
 * (a condition with a fault) is a scenario, tried at many moments: its wait is the longest over them (measureScenario,
 * design section 40), and a wrong suspicion counts if it happened at any of them.
 *
 * Phase 3's history, which the board keeps and saves: `{ criterion, events }`, `events` in order:
 *   { kind: 'run', record }             // runRecord(currentCriterion(history), studioModel, purpose)
 *   { kind: 'contrast-declined' } | { kind: 'condition-added' } | { kind: 'kept-warm-spare' }
 *   { kind: 'readiness-revealed' }      // the board showed Kite's introduction of the readiness switch (revealsReadiness)
 *   { kind: 'stretch-opened' } | { kind: 'recommended', choice: 'passive' | 'active' }
 *   { kind: 'criterion-changed', criterion }  // the student signed off another criterion after runs: what they measured no longer counts
 * `from: 'crew'` marks a history whose criterion is the crew's standard one, for a student who skipped Criteria.
 */
import { asFound, RESERVE, HEARTBEAT } from './dead-air-board-design.mjs';
import { COAST_TICKS, CRITERION_DRILLS, measureScenario, steadyPowerW } from './dead-air-board-measure.mjs';
import { criterionGaps, judgeCriterion, judgeHardLimits, withCondition } from '../board-criteria.mjs';
import { PART_NAMES, saidOf } from './dead-air-board-parts.mjs';
import { script } from './dead-air-board-script.mjs';
import { PHASE_NAMES } from './dead-air-board-words.mjs';
import { counted, singularOf } from '../board-units.mjs';

export const POWER_LIMIT_W = 5;
/** The captain's wish, which opens phase 3's third step: a second gauge on each needle. */
export const CAPTAIN_WISH_TICKS = 4;
/** Mara's power pin once both deciding is recommended: she moves it to six watts for the air loop. */
export const MOVED_POWER_LIMIT_W = 6;

export const CONDITIONS = Object.freeze({
  calm: { label: 'A calm ship', said: 'on a calm ship' },
  'after-jump': { label: 'Just after a jump', said: 'just after a jump' },
});
/** Each failure: its label, how a sentence says it happens, and how it says the fault is in place (`down`). */
export const FAILURES = Object.freeze({
  'program-stop': { label: 'The primary’s program stops', said: 'the primary’s program stops', down: 'the primary’s program stopped' },
  'rail-a': { label: 'Rail A fails', said: 'rail A fails', rail: 'rail A', down: 'rail A down' },
  'rail-b': { label: 'Rail B fails', said: 'rail B fails', rail: 'rail B', down: 'rail B down' },
  'watchdog-stop': { label: 'The watchdog’s program stops', said: 'the watchdog’s program stops', down: 'the watchdog’s program stopped' },
});

/**
 * What the student can point at in the Deployment view while building the criterion, and what it adds: a failure the
 * simulator can cause and measure, or, for the reserve computer, which no design survives, a stated assumption.
 */
export const POINTABLE = Object.freeze({
  RailA: { failure: 'rail-a', label: 'Rail A computer’s power' },
  RailB: { failure: 'rail-b', label: 'Rail B computer’s power' },
  primary: { failure: 'program-stop', label: 'Primary controller’s program' },
  monitor: { failure: 'watchdog-stop', label: 'Watchdog’s program' },
  Reserve: { assumption: 'reserve-power', label: 'Reserve computer’s power' },
});
export const ASSUMPTIONS = Object.freeze({
  'reserve-power': { label: 'Assumes the reserve computer has power', said: 'the reserve computer has power' },
});

/** Mara's two limits, pinned by her in phase 2 and shown on the board on what they limit. */
export const HARD_LIMITS = Object.freeze([
  { id: 'power', owner: 'mara', kind: 'at-most', quantity: 'powerW', limit: POWER_LIMIT_W, label: 'Rail computers for life support: at most 5 W', pinnedBy: 'mara-pin-power' },
  { id: 'reserve-only-loop', owner: 'mara', kind: 'only-these-on', host: RESERVE, allowed: ['sensor', 'cabin', 'fans'], label: 'Reserve computer: the sensor and the fans only', pinnedBy: 'mara-pin-reserve' },
]);
/** Mara's limits once she has moved her power pin for both deciding: at most 6 W, and it says it moved from 5. */
const MOVED_LIMITS = Object.freeze(HARD_LIMITS.map(limit => (limit.id === 'power'
  ? { ...limit, limit: MOVED_POWER_LIMIT_W, movedFrom: POWER_LIMIT_W, label: 'Rail computers for life support: at most 6 W, moved from 5 W' } : limit)));

// ---------------------------------------------------------------- The script (dead-air-board-script.mjs)

export { script };

// Preserve the saved indices of the debrief. New visits begin at the first transfer question. The optional review
// starts at index zero, each segment advanced by the student (section 24: learner-paced).
// A group's ids share a segment; its lines are paged at 40 words. The single point of failure first, then the scenario's
// four stops, the tactic (the book defines a tactic through a scenario), independence and the rest (wording file,
// section 12). Passive and active redundancy is said from the side the student recommended.
const DEBRIEF_ORDER = ['single-point-of-failure', 'scenario', 'scenario-parts', 'scenario-measure', 'scenario-unsaid', 'tactics',
  ['independence', 'independence-watchdog', 'independence-software'],
  ['passive-active', 'active-passive', 'redundancy-numbers'], ['sensitivity-short', 'sensitivity-short-argued'],
  ['sensitivity-long', 'sensitivity-long-argued'], 'trade-off', 'views', 'measured', 'transfer-1', 'transfer-2'];

/**
 * Fill `{name}` from `values`; `{Name}` gives the value with a capital. A placeholder without a value is an error.
 * A placeholder followed by its unit ("{limit} ticks", "{watts} watts") is said as a count of it: "1 tick".
 */
export function fill(text, values = {}) {
  return text.replace(/\{(\w+)\}( (?:ticks|watts)\b)?/g, (_, key, unit) => {
    const lower = key.charAt(0).toLowerCase() + key.slice(1);
    const value = values[key] ?? values[lower];
    if (value === undefined) throw new Error(`No value for {${key}} in “${text}”`);
    const shown = unit ? counted(value, singularOf(unit.trim())) : String(value);
    return key === lower ? shown : shown.charAt(0).toUpperCase() + shown.slice(1);
  });
}
const say = (item, values) => ({ ...item, text: fill(item.text, values) });

/** Every line of the script, with whether it is spoken: the student's questions and the record are read, not said. */
export function scriptLines() {
  const lines = [];
  const visit = value => {
    if (!value || typeof value !== 'object') return;
    if (typeof value.id === 'string' && typeof value.text === 'string' && typeof value.speaker === 'string') {
      lines.push({ ...value, spoken: !['Student', 'Record'].includes(value.speaker) });
      return;
    }
    for (const item of Object.values(value)) visit(item);
  };
  visit(script);
  return lines;
}

/** Mara's or the captain's closing line, given the questions the student asked: Mara volunteers an idea not asked for. */
export function talkClosing(person, asked) {
  const talk = script.phase2.talks[person];
  return talk.closingIdea && !asked.includes('mara-q-build') ? talk.closingIdea : talk.closing;
}

const wordsIn = text => text.split(/\s+/).filter(Boolean).length;
/** The most words shown before the student acts (the script's rule): more are split with "Go on". */
export const WORDS_BEFORE_ACT = 40;
/** `lines` as the pages Kite shows them, in order, each at most WORDS_BEFORE_ACT words; a page ends with "Go on". */
export function inPages(lines) {
  const out = [];
  for (const line of lines) {
    const page = out.at(-1);
    if (page && page.reduce((sum, item) => sum + wordsIn(item.text), 0) + wordsIn(line.text) <= WORDS_BEFORE_ACT) page.push(line);
    else out.push([line]);
  }
  return out;
}

// ---------------------------------------------------------------- Running a criterion on the ship

/** One scenario per drill key, `${condition}/${failure}`: its drill tried at every moment, and the longest wait. */
const runOf = key => model => measureScenario(model, key);
/** Whether a criterion runs a drill for this condition and failure: every pair of CONDITIONS and FAILURES does. */
export const hasDrill = key => Boolean(CRITERION_DRILLS[key]);

/**
 * The criterion's drills run on `model` (a Studio model, as the board's snapshot gives it, or boardDesign(...)):
 * per drill the measured longest time without a command and whether it is within the limit, the rails' power, Mara's
 * two limits, and `meetsAll`. A design the simulator cannot run (a part deleted) is refused with a sentence.
 */
export function judgeOnShip(criterion, model, hardLimits = HARD_LIMITS) {
  const read = recogniseDesign(model);
  const blocking = read.outside.filter(item => !item.measurable);
  if (blocking.length) return { refused: blocking.map(item => item.words).join(' '), read };
  const judged = judgeCriterion(criterion, drill => runOf(drill.key)(model), { has: hasDrill });
  const powerW = steadyPowerW(model);
  const limits = judgeHardLimits(hardLimits, { powerW, onHost: read.onHost });
  return { ...judged, powerW, limits, read, meetsAll: judged.passes && limits.every(item => item.holds) && read.outside.length === 0 };
}

/** Whether `model` meets the criterion and both of Mara's limits, inside the exercise. */
export const meetsEverything = (criterion, model) => Boolean(judgeOnShip(criterion, model).meetsAll);

const drillOf = (judged, key) => judged.drills.find(drill => drill.key === key);

/**
 * "Try your criterion on the ship as it was": what that run shows. `ready` when the ship as it was
 * fails the criterion where it failed and the limit is the fans' coast; otherwise `verdict` says, in the run's terms,
 * why the criterion cannot yet tell a broken ship from a sound one.
 */
export function selfCheck(criterion) {
  const gaps = criterionGaps(criterion);
  if (gaps.includes('failures')) return checked('no-failures', null, {});
  if (gaps.includes('limit')) return checked('no-limit', null, {});
  const judged = judgeOnShip(criterion, asFound());
  const values = { limit: criterion.limitTicks, coast: COAST_TICKS };
  const railA = drillOf(judged, 'calm/rail-a');
  if (!railA) {
    // A drill over the limit fails the ship as it was elsewhere: never "passes" beside a needle that reads "over".
    const over = judged.drills.filter(drill => !drill.within);
    if (over.length) return checked('fails-elsewhere', judged, { ...values, ticks: Math.max(...over.map(drill => drill.ticks)) });
    const yesterdayOnly = criterion.failures.length === 1 && criterion.failures[0] === 'program-stop';
    return checked('misses-last-night', judged, { ...values, ticks: judged.worst.ticks }, yesterdayOnly ? 'misses-yesterday' : 'misses-other');
  }
  values.ticks = railA.ticks;
  if (railA.within) return checked('limit-lets-it-pass', judged, values);
  if (criterion.limitTicks > COAST_TICKS) return checked('too-long', judged, values);
  // Its line says the coast as a length of time: "the air kept moving for 16 ticks".
  if (criterion.limitTicks < COAST_TICKS) return checked('too-strict', judged, { ...values, coast: counted(COAST_TICKS, 'tick') });
  return checked('catches', judged, values);
}
function checked(verdict, judged, values, linesId = verdict) {
  return { verdict, ready: verdict === 'catches', judged, lines: script.phase2.selfCheck[linesId].map(item => say(item, values)) };
}

/**
 * The student points at `id` (a selectionKey of dead-air-board-parts.mjs) in the Deployment view (or its list) while building the criterion: a failure the drill
 * can cause is added, or taken out again; the reserve computer's power becomes the criterion's stated assumption, with
 * Mara's line the first time; anything else gets Kite's line on what the drill can break. Returns the new criterion
 * and the lines to say.
 */
export function pointedAt(criterion, id) {
  const pointable = POINTABLE[id];
  const failures = criterion.failures ?? [];
  const assumptions = criterion.assumptions ?? [];
  if (pointable?.failure) {
    const has = failures.includes(pointable.failure);
    return { criterion: { ...criterion, failures: has ? failures.filter(item => item !== pointable.failure) : [...failures, pointable.failure] }, lines: [] };
  }
  if (pointable?.assumption) {
    if (assumptions.includes(pointable.assumption)) return { criterion, lines: [] };
    return { criterion: { ...criterion, assumptions: [...assumptions, pointable.assumption] }, lines: script.phase2.talks.mara.reserve };
  }
  return { criterion, lines: [say(script.phase2.notBreakable, { part: saidOf(id) })] };
}

/** The captain's concern, in the order he reads for it: the jump's rail, the other rail, any program. */
const CAPTAINS_CONCERN = ['rail-a', 'rail-b', 'program-stop'];

/** What the captain says back when shown the criterion: which part of his concern it leaves out, if any. */
export function captainsReading(criterion) {
  const missing = CAPTAINS_CONCERN.filter(failure => !criterion.failures.includes(failure));
  const { covers, missing: lines, fix } = script.phase2.captainsReading;
  // His other lines take rail A as covered ("This covers rail A"), so without it he names rail A alone.
  const named = missing.includes('rail-a') ? ['rail-a'] : missing;
  return { covers: missing.length === 0, missing, lines: missing.length ? [...named.map(failure => lines[failure]), fix] : covers };
}

// ---------------------------------------------------------------- Reading the design back from the Studio

const ROLE_OF_TYPE = Object.freeze({ AirSensor: 'sensor', CabinAir: 'cabin', FanDrive: 'fans', OxygenController: 'controller', HeartbeatWatchdog: 'monitor' });
const LOOP_PARTS = [['sensor', 'AirSensor'], ['cabin', 'CabinAir'], ['fans', 'FanDrive']];
const said = id => PART_NAMES[id]?.said ?? id;
const outsideItem = (kind, id, values, extra = {}) => {
  const { say: words, fix } = script.phase3.outside[kind];
  return { id: `${kind}:${id}`, kind, words: fill(words.text, values), fix: fill(fix.text, values), fixId: fix.id, measurable: true, ...extra };
};

/**
 * What the student's design is, read from a Studio model they edited (the board's snapshot): the rail of each
 * controller and of the watchdog, how ready the spare is kept, and the heartbeat timeout; `outside` lists, as plain
 * sentences with a fix, whatever is outside the exercise: a part on the reserve computer (Mara's limit), a part of
 * the loop moved off it, a part deleted (not measurable) or a part the exercise does not know. `onHost` lists the
 * roles on each computer, for the hard limits.
 *
 * The Studio places a warm spare with its tactic, Replicate and distribute, so its rail is the tactic's replica host;
 * two deciding controllers are two authored instances.
 */
export function recogniseDesign(model) {
  const instances = model.instances ?? [];
  const ofType = type => instances.filter(item => item.type === type);
  const outside = [];
  for (const [role, type] of LOOP_PARTS) {
    const [part] = ofType(type);
    if (!part) outside.push(outsideItem('gone', role, { part: said(role) }, { measurable: false }));
    else if (part.host !== RESERVE) outside.push(outsideItem('moved', role, { part: said(role), host: said(part.host) }));
  }
  const controllers = ofType('OxygenController');
  const [watchdog] = ofType('HeartbeatWatchdog');
  const tactic = (model.tacticApplications ?? []).find(item => item.request?.id === 'replicate-and-distribute');
  const standby = tactic?.request.replicas?.find(replica => replica.standby);
  const primary = controllers.find(item => item.id === tactic?.request.instanceId) ?? controllers[0];
  const second = standby ? null : controllers.find(item => item !== primary);
  if (!primary) outside.push(outsideItem('gone', 'primary', { part: said('primary') }, { measurable: false }));
  if (!watchdog) outside.push(outsideItem('gone', 'monitor', { part: said('monitor') }, { measurable: false }));
  if (primary && !standby && !second) outside.push(outsideItem('gone', 'spare', { part: said('spare') }, { measurable: false }));
  for (const item of instances.filter(part => !ROLE_OF_TYPE[part.type])) outside.push(outsideItem('extra', item.id, { part: item.id }, { measurable: false }));
  const onRails = [primary && { id: primary.id, host: primary.host }, standby && { id: 'spare', host: standby.host }, second && { id: 'spare', host: second.host },
    watchdog && { id: watchdog.id, host: watchdog.host }].filter(Boolean);
  for (const part of onRails.filter(item => item.host === RESERVE)) {
    outside.push(outsideItem('on-reserve', part.id, { part: said(part.id) }, { limit: 'reserve-only-loop' }));
  }
  const roleOf = item => (ROLE_OF_TYPE[item.type] === 'controller' ? item.id : ROLE_OF_TYPE[item.type] ?? item.id);
  const onHost = {};
  for (const item of instances) (onHost[item.host] ??= []).push(roleOf(item));
  if (standby) (onHost[standby.host] ??= []).push('spare');
  const timeoutTicks = model.types?.find(type => type.id === watchdog?.type)?.watch?.timeoutMs ?? null;
  return {
    choices: { primary: primary?.host ?? null, spare: standby?.host ?? second?.host ?? null, watchdog: watchdog?.host ?? null,
      readiness: standby ? 'passive' : second ? 'active' : null, timeoutTicks },
    outside, onHost,
  };
}

const sameChoices = (left, right) => Object.keys(left).every(key => left[key] === right[key]);

/** The run a student who moved the watchdog with the spare avoided: the same design with the watchdog on the primary's rail. */
export function contrastModel(model) {
  const copy = structuredClone(model);
  const watchdog = copy.instances.find(item => item.type === 'HeartbeatWatchdog');
  watchdog.host = recogniseDesign(model).choices.primary;
  return copy;
}

// ---------------------------------------------------------------- Phase 3: the steps

export const STEP_IDS = Object.freeze(['either-rail', 'after-jump', 'how-ready']);

/** What each step lets the student change, added to what the steps before it opened. */
const EDITABLE = {
  'either-rail': ['primary-host', 'spare-host', 'watchdog-host'],
  'after-jump': ['timeout'],
  'how-ready': ['readiness'],
};

/** What the crew would test, for a student who goes to Design without a criterion of their own: the captain's whole concern. */
export const CREW_CRITERION = Object.freeze({ conditions: ['calm'], failures: ['rail-a', 'rail-b', 'program-stop'], measure: 'longest-silence',
  limitTicks: COAST_TICKS, assumptions: [] });
export const crewHistory = () => ({ criterion: CREW_CRITERION, from: 'crew', events: [] });

const lastChange = history => history.events.findLast(event => event.kind === 'criterion-changed') ?? null;
/** The criterion as it stands in `history`: the one signed off last, with the jump's condition once the student added it. */
export function currentCriterion(history) {
  const signed = lastChange(history)?.criterion ?? history.criterion;
  return history.events.some(event => event.kind === 'condition-added') ? withCondition(signed, 'after-jump') : signed;
}
/** Whose criterion Design runs: 'crew' until the student signs off their own. */
export const criterionOwner = history => (history.from === 'crew' && !lastChange(history) ? 'crew' : 'student');

const sameSet = (left = [], right = []) => left.length === right.length && left.every(item => right.includes(item));
/** Whether two criteria run the same drills against the same limit, under the same assumptions. */
const testsTheSame = (left, right) => sameSet(left.failures, right.failures) && sameSet(left.assumptions, right.assumptions) && left.limitTicks === right.limitTicks;
/** Whether a run judged by the criterion as it stands exists. */
export const measuredSinceChange = history => history.events.slice(history.events.indexOf(lastChange(history)) + 1)
  .some(event => event.kind === 'run' && event.record.purpose === 'criterion');
/**
 * What signing off `criterion` costs in Design: 'needles' (the runs so far no longer count), 'recommendation' (and the
 * recommendation made from them), or null when it tests the same thing or nothing has run.
 */
export function criterionChangeCost(history, criterion) {
  const same = testsTheSame(lastChange(history)?.criterion ?? history.criterion, criterion);
  if (same || !history.events.some(event => event.kind === 'run')) return null;
  return recommendedIn(history) ? 'recommendation' : 'needles';
}
/** `history` with `criterion` signed off by the student: its runs stay as what happened, but measure nothing any more. */
export function criterionSigned(history, criterion) {
  if (criterionChangeCost(history, criterion)) return { ...history, events: [...history.events, { kind: 'criterion-changed', criterion }] };
  if (lastChange(history)) return history;
  const { from, ...own } = history;
  return { ...own, criterion };
}

/** The design the student recommended in `history`, 'passive' or 'active', or null before they did. */
const recommendedIn = history => history.events.findLast(event => ['recommended', 'criterion-changed'].includes(event.kind))?.choice ?? null;
/** Mara's limits as they stand in `history`: once both deciding is recommended, her power pin reads at most 6 W. */
export const limitsFor = history => (recommendedIn(history) === 'active' ? MOVED_LIMITS : HARD_LIMITS);

/** One run of the student's design, as the board saves it: what the design was, and what the criterion's drills measured. */
export function runRecord(criterion, model, purpose = 'criterion', hardLimits = HARD_LIMITS) {
  const judged = judgeOnShip(criterion, model, hardLimits);
  return {
    purpose, conditions: criterion.conditions, limitTicks: criterion.limitTicks,
    choices: judged.read.choices, outside: judged.read.outside,
    judged: judged.refused ? null : { drills: judged.drills, passes: judged.passes, worst: judged.worst, meetsAll: judged.meetsAll },
    refused: judged.refused ?? null, powerW: judged.powerW ?? null,
  };
}

/**
 * A history saved before the captain's wish moved onto the main path (wording of 23 December, section 9), in the new
 * flow's terms, at its nearest point: a run against his four ticks ran the criterion's own drills, so it is a run of
 * the criterion; keeping the warm spare or opening the wish showed the switch, so either is the switch's reveal; and
 * the old recommendation, which the crew answered differently, is asked again. A history of the new flow comes back as
 * it is.
 */
export function migratedHistory(history) {
  const old = history.events.some(event => ['kept-warm-spare', 'stretch-opened'].includes(event.kind) || event.record?.purpose === 'stretch');
  if (!old) return history;
  const events = [];
  let revealed = false;
  for (const event of history.events) {
    if (['kept-warm-spare', 'stretch-opened', 'readiness-revealed'].includes(event.kind)) {
      if (!revealed) events.push({ kind: 'readiness-revealed' });
      revealed = true;
    } else if (event.kind === 'recommended') continue;
    else if (event.record?.purpose === 'stretch') events.push({ ...event, record: { ...event.record, purpose: 'criterion' } });
    else events.push(event);
  }
  return { ...history, events };
}

function shapeOf({ primary, spare, watchdog }) {
  if (primary === spare) return watchdog === primary ? 'one-rail' : 'watchdog-only';
  return watchdog === primary ? 'spare-only' : 'split';
}
const failingDrills = record => record.judged.drills.filter(drill => !drill.within);

/**
 * The lesson of each kind of failing run, wherever it happens: the step whose feedback holds its lines, and their id
 * there. A run of one of these kinds always gets its lesson, then the act `edit`.
 */
const LESSONS = Object.freeze({
  'one-rail': ['either-rail', 'one-rail'], 'spare-only': ['either-rail', 'spare-only'],
  'watchdog-only': ['either-rail', 'watchdog-only'], other: ['either-rail', 'other'],
  'too-long': ['after-jump', 'too-long'], 'too-short': ['after-jump', 'too-short'], 'jump-untouched': ['after-jump', 'jump-untouched'],
});
const isLesson = kind => Object.hasOwn(LESSONS, kind);
/** A timeout short enough that the stall just after a jump woke the spare for nothing. */
const FALSE_ALARMS = Object.freeze(['too-short', 'jump-untouched']);
/** The kinds of a warm spare that passes the criterion (in the third step, by what it says against the captain's wish). */
const WARM_PASSES = Object.freeze(['passes', 'wish-warm', 'passes-untried']);

/** Why a run inside the exercise failed its criterion: one of LESSONS' kinds. */
function failureKind(record, timeoutTouched) {
  // Both deciding fails only with both controllers on one rail computer: one rail takes them both, with nothing to wake.
  if (record.choices.readiness === 'active') return 'other';
  const shape = shapeOf(record.choices);
  if (shape !== 'split') return shape;
  // With the controllers apart and the watchdog beside the spare, only the timeout is left: a scenario fails when the
  // stall made the watchdog suspect a working primary (too short), or when a real fault was noticed too late (too
  // long; at the fans' coast of 16 ticks, the primary's program stopping just after a jump, when the last heartbeats
  // the watchdog heard arrived late).
  const failing = failingDrills(record);
  if (failing.some(drill => drill.wrongSuspicions > 0)) return timeoutTouched ? 'too-short' : 'jump-untouched';
  return failing.length ? 'too-long' : 'other';
}

/**
 * What kind of run `record` was, from the design, what the run measured and where the student was (`at`): whether the
 * captain's wish was shown, whether both deciding was tried, whether a warm spare passed since the wish, and the
 * recommendation. A failing run is the kind of its failure in every step, except that a warm spare's false alarm
 * against the wish keeps its own line. A run after the recommendation that meets everything is the finished job again.
 */
function kindOf(record, timeoutTouched, at) {
  if (record.purpose === 'contrast') return 'contrast';
  if (record.outside.length || !record.judged) return 'outside';
  const active = record.choices.readiness === 'active';
  if (!record.judged.passes) {
    const failure = failureKind(record, timeoutTouched);
    return at.wishShown && !active && FALSE_ALARMS.includes(failure) ? 'wish-fails-scenario' : failure;
  }
  if (at.recommended && record.judged.meetsAll) return 'finished-again';
  if (active) {
    if (record.judged.worst.ticks <= CAPTAIN_WISH_TICKS) return 'active-over-power';
    // A timeout of 4 or less can leave both deciding over his four ticks just after a jump. Its line names the jump,
    // so a longest wait on a calm ship (none in this design space) gets no line.
    const worst = record.judged.drills.filter(drill => drill.ticks === record.judged.worst.ticks);
    return worst.every(drill => drill.condition === 'after-jump') ? 'wish-active-over' : 'wish-active-over-calm';
  }
  if (!at.wishShown) return 'passes';
  if (!at.warmSinceWish) return 'wish-warm';
  return at.triedActive ? 'passes' : 'passes-untried';
}

/** A warm spare that passed with the jump's condition: the warm spare's number for the recommendation. */
const warmWithJump = item => item.record.purpose === 'criterion' && item.record.choices.readiness === 'passive'
  && Boolean(item.record.judged?.passes) && item.record.conditions.includes('after-jump');
/** Both deciding that passed within the captain's four ticks: its number for the recommendation. */
const activeWithinWish = item => item.record.purpose === 'criterion' && item.record.choices.readiness === 'active'
  && Boolean(item.record.judged?.passes) && item.record.judged.worst.ticks <= CAPTAIN_WISH_TICKS;

/**
 * Where the student is in phase 3, derived from `history` alone: the step, what the Studio lets them change, the
 * criterion, each run with its kind, the gauges and the offers on the board (the contrast run, the jump's condition,
 * Mara's idea, the recommendation), and whether the exercise is done.
 *
 * Steps: "either-rail" opens with the phase; "after-jump" on the first run that passes the criterion; "how-ready" on
 * the first run, after the jump's condition was added, that passes every drill. Its opening shows the captain's wish
 * and the readiness switch (the board records `readiness-revealed` as it shows them). The recommendation is offered
 * once both numbers exist (a warm spare that passed with the jump's condition, both deciding within four ticks), and
 * the exercise is done when the student made it. Nothing is locked to make a failure happen; a student who moved the
 * watchdog with the spare is offered the run they avoided. A changed criterion keeps the step and marks the runs before
 * it (`earlier`): they happened, but both numbers are measured again before a recommendation.
 */
export function phaseThree(history) {
  const runs = [];
  let step = 'either-rail';
  let conditionAdded = false;
  let triedActive = false;
  let contrast = 'none';
  let recommended = null;
  let timeoutTouched = false;
  let readinessRevealed = false;
  let warmMeasured = false;
  let wishMet = false;
  let warmSinceWish = 0;
  const predicted = [];
  // Which sides of the timeout the student's criterion runs have shown, and whether Kite has named the window between.
  const sides = { short: false, long: false };
  let betweenSaid = false;
  for (const event of history.events) {
    if (event.kind === 'run') {
      const { record } = event;
      if (record.purpose === 'criterion' && record.choices.timeoutTicks !== HEARTBEAT.timeoutMs) timeoutTouched = true;
      const wishShown = readinessRevealed && step === 'how-ready';
      const kind = kindOf(record, timeoutTouched, { wishShown, triedActive, warmSinceWish, recommended });
      // `between`: the first passing warm spare after both sides were seen, which names the window between them.
      const between = record.purpose === 'criterion' && WARM_PASSES.includes(kind) && sides.short && sides.long && !betweenSaid;
      if (between) betweenSaid = true;
      runs.push({ step: recommended ? 'done' : step, kind, record, between, sidesSeen: { ...sides } });
      if (record.purpose === 'criterion' && FALSE_ALARMS.includes(kind)) sides.short = true;
      if (record.purpose === 'criterion' && kind === 'too-long') sides.long = true;
      if (record.purpose === 'contrast') contrast = 'done';
      if (record.purpose !== 'criterion') continue;
      if (step === 'either-rail' && kind === 'passes') {
        step = 'after-jump';
        if (!runs.some(item => item.kind === 'spare-only') && shapeOf(record.choices) === 'split') contrast = 'offered';
      } else if (step === 'after-jump' && conditionAdded && kind === 'passes') step = 'how-ready';
      if (step !== 'how-ready') continue;
      if (record.choices.readiness === 'active') triedActive = true;
      if (wishShown && WARM_PASSES.includes(kind)) warmSinceWish += 1;
      if (warmWithJump(runs.at(-1))) warmMeasured = true;
      if (activeWithinWish(runs.at(-1))) wishMet = true;
    } else if (event.kind === 'condition-added') conditionAdded = true;
    else if (event.kind === 'contrast-declined') contrast = 'done';
    else if (event.kind === 'readiness-revealed') readinessRevealed = true;
    else if (event.kind === 'recommended') recommended = event.choice;
    else if (event.kind === 'predicted') predicted.push(event.step);
    else if (event.kind === 'criterion-changed') {
      for (const run of runs) run.earlier = true;
      [recommended, warmMeasured, wishMet] = [null, false, false];
    }
  }
  // A history saved before the reveal was recorded: trying the switch means it was shown.
  readinessRevealed ||= triedActive;
  const done = recommended !== null;
  if (done) step = 'done';
  const reached = done ? STEP_IDS : STEP_IDS.slice(0, STEP_IDS.indexOf(step) + 1);
  // A step's control is there once Kite has introduced it: the timeout with the jump's condition, the switch with its reveal.
  const introduced = id => (id === 'after-jump' ? conditionAdded : id === 'how-ready' ? readinessRevealed : true);
  const editable = reached.flatMap(id => (introduced(id) ? EDITABLE[id] : []));
  const wishShown = readinessRevealed && ['how-ready', 'done'].includes(step);
  // Before the first run of each step, the student may say which needle they expect over the limit (section 10).
  const runIn = id => runs.some(item => item.record.purpose === 'criterion' && item.step === id);
  const predictStep = done || (step === 'how-ready' && !wishShown) ? null : step;
  return {
    step, done, runs, last: runs.at(-1) ?? null, criterion: currentCriterion(history), editable,
    flags: { conditionAdded, triedActive, recommended, timeoutTouched, readinessRevealed, warmMeasured, wishMet },
    gauges: ['criterion', 'mara-pins', ...(wishShown ? ['captain-wish'] : [])],
    offers: {
      contrast: contrast === 'offered',
      addCondition: step === 'after-jump' && !conditionAdded,
      readinessChip: readinessRevealed,
      recommend: wishShown && !done && warmMeasured && wishMet,
      predict: Boolean(predictStep) && !runIn(predictStep) && !predicted.includes(predictStep) ? predictStep : null,
    },
  };
}

// ---------------------------------------------------------------- What is said after each event

const railOf = drill => FAILURES[drill.failure].rail;
/** Kinds whose lines name a failure just after a jump, and a calm one. */
const AFTER_JUMP_FAILURES = Object.freeze([...FALSE_ALARMS, 'wish-fails-scenario']);

/** A timeout too long names this scenario when it breaks (f2-too-long-3), another one by where it is (f2-too-long-where). */
const TOO_LONG_NAMED = 'after-jump/program-stop';
/**
 * The drill a failing run's lines name: for a timeout too long, the failing scenario with the longest wait, the
 * program stopping just after a jump first; otherwise a rail's drill that failed, just after a jump for a false alarm,
 * else calm first. Never a passing drill: a run with no failing drill of those names none.
 */
function namedFailure(record, kind) {
  const failing = record.judged ? failingDrills(record) : [];
  if (kind === 'too-long') {
    const longest = Math.max(...failing.map(drill => drill.ticks));
    return failing.find(drill => drill.key === TOO_LONG_NAMED && drill.ticks === longest) ?? failing.find(drill => drill.ticks === longest) ?? null;
  }
  const rails = failing.filter(railOf);
  const condition = AFTER_JUMP_FAILURES.includes(kind) ? 'after-jump' : 'calm';
  return rails.find(drill => drill.condition === condition) ?? rails[0] ?? null;
}
/** Where a scenario's fault struck, as the start of a sentence: “Just after a jump, with rail A down”. */
const whereOf = drill => `${CONDITIONS[drill.condition].said}, with ${FAILURES[drill.failure].down}`;

/**
 * The numbers a run's lines need: the worst wait, the calm worst, the watts, the limit and the timeout; for a run that
 * failed, the rail and wait of the drill its lines name (namedFailure). A value a run does not have stays unset, so a
 * line that needs it fails loudly (fill) instead of saying an empty or borrowed number.
 */
function runValues(record, kind = null) {
  const judged = record.judged;
  const calm = judged?.drills.filter(drill => drill.condition === 'calm') ?? [];
  const named = namedFailure(record, kind);
  return {
    worst: judged?.worst?.ticks, calmWorst: calm.length ? Math.max(...calm.map(drill => drill.ticks)) : undefined,
    watts: record.powerW ?? undefined, limit: record.limitTicks, timeout: record.choices.timeoutTicks,
    ...(named && { rail: railOf(named), ticks: named.ticks, where: whereOf(named) }),
  };
}
const said3 = (items, values) => items.map(item => say(item, values));
const block = (lines, act) => ({ lines, act });
const steps = script.phase3.steps;
const wish = steps['how-ready'];
const EDIT = Object.freeze({ kind: 'edit' });
const GO_ON = Object.freeze({ kind: 'next', label: 'Go on' });
const RECOMMEND = Object.freeze({ kind: 'recommend', labels: ['Recommend the warm spare', 'Recommend both deciding'] });
const FINISH = Object.freeze({ kind: 'finish', labels: ['Finish'] });

/** What is said when phase 3 opens, before the student's first change. */
export function phaseThreeOpening() {
  return [block(steps['either-rail'].opening, { kind: 'edit', label: 'Move a part' })];
}

function outsideLines(record) {
  if (record.refused || record.outside.length) {
    // Each part outside the exercise: its plain sentence, then the way back.
    return record.outside.flatMap(item => {
      const { say: words, fix } = script.phase3.outside[item.kind];
      return [{ ...words, text: item.words }, { ...fix, text: item.fix }];
    });
  }
  return [];
}

/**
 * The lesson for a failing run, in whatever step: the lines of its kind (LESSONS), starting from what the student
 * probably expected; the first stall the student meets with the dial untouched also points at who was on duty.
 */
function lessonLines(run, before) {
  const [stepId, id] = LESSONS[run.kind];
  const feedback = steps[stepId].feedback;
  const reveal = run.kind === 'jump-untouched' && !before.runs.some(item => item.kind === 'jump-untouched') ? feedback['jump-untouched-reveal'] : [];
  return [block(said3([...lessonOf(feedback, id, run.record), ...reveal], runValues(run.record, run.kind)), EDIT)];
}
/** A lesson's lines: a timeout too long ends with the scenario that broke, named by where it struck unless it is its own. */
function lessonOf(feedback, id, record) {
  if (id !== 'too-long' || namedFailure(record, 'too-long')?.key === TOO_LONG_NAMED) return feedback[id];
  return [...feedback[id].slice(0, -1), ...feedback['too-long-elsewhere']];
}

/** Kite's lines after a criterion run: a failure's lesson in any step; a pass, what it means in the step it was made in. */
function feedbackLines(run, state, before) {
  const { record, kind, step } = run;
  if (kind === 'outside') return [block(outsideLines(record), EDIT)];
  if (isLesson(kind)) return lessonLines(run, before);
  const values = runValues(record, kind);
  if (step === 'either-rail') return passedEitherRail(state, before, values);
  if (step === 'after-jump') return afterJumpLines(run, state, values);
  return howReadyLines(run, state, before, values);
}

function passedEitherRail(state, before, values) {
  const feedback = steps['either-rail'].feedback;
  const lesson = before.runs.some(item => item.kind === 'spare-only') ? feedback['passes-after-spare-only'] : [];
  const lines = [...said3(feedback.passes, values), ...lesson];
  if (state.offers.contrast) return [block([...lines, steps['either-rail'].contrast.offer], { kind: 'contrast', labels: ['Run it', 'No, go on'] })];
  return [block(lines, { kind: 'next', label: steps['either-rail'].next.act }), ...malikArrives([])];
}

function malikArrives(lead) {
  const [first, second, third] = steps['after-jump'].opening;
  return [block([...lead, first], { kind: 'next', label: 'Show me the log' }), block([second, third], { kind: 'add-condition' })];
}

/** The window between too short and too long, said once (phaseThree's `between`). */
const betweenLines = (run, values) => (run.between ? said3(steps['after-jump'].feedback['passes-both-sides'], values) : []);

/** The wish and the switch, as Kite introduces them: shown once (the board records `readiness-revealed`). */
const wishBlock = () => block(wish.opening.filter(item => ['s3-wish', 's3-ask'].includes(item.id)), EDIT);
/**
 * The third step's opening after the pass that opens it: "inside, with nothing to spare" when the longest wait is the
 * limit, and the captain's wish; then, behind "Go on", the second gauge and the switch.
 */
function wishOpening(record) {
  const [margin, captain] = wish.opening;
  const values = { worst: record.judged.worst.ticks, limit: record.limitTicks };
  const lead = values.worst === values.limit ? [say(margin, values)] : [];
  return [block([...lead, say(captain, values)], GO_ON), wishBlock()];
}
/** Whether `block` shows the switch and the captain's gauge: the board records the event as it shows it. */
export const revealsReadiness = item => item.lines.some(line => line.id === 's3-wish');
/** Whether the hint key is offered under a block's act: not while it ends with a plain way forward Kite just named. */
export const offersHint = act => !['next', 'contrast', 'finish'].includes(act.kind);

function afterJumpLines(run, state, values) {
  const feedback = steps['after-jump'].feedback;
  if (!state.flags.conditionAdded) return [block(feedback['condition-first'], { kind: 'add-condition' })];
  // The invitation to try a longer timeout, unless the student has run one already.
  const invite = run.between || run.sidesSeen.long ? [] : feedback['passes-one-side'];
  return [block([...said3(feedback.passes, values), ...betweenLines(run, values), ...invite], GO_ON), ...wishOpening(run.record)];
}

/**
 * A run in the third step, against the captain's four ticks as well as the criterion: a warm spare by what it says
 * against the wish, both deciding by its wait and its watts. Both deciding within four ticks brings, the first time,
 * Mara's reaction, then behind "Go on" her sixth watt's price and the recommendation.
 */
function howReadyLines(run, state, before, values) {
  const feedback = wish.feedback;
  const between = betweenLines(run, values);
  const pins = { ...values, limit: POWER_LIMIT_W };
  switch (run.kind) {
    case 'finished-again': return [block(said3(feedback.done, values), FINISH)];
    case 'wish-fails-scenario': return [block(said3(feedback['wish-fails-scenario'], values), EDIT)];
    case 'wish-active-over': return [block(said3(feedback['wish-active-over'], values), EDIT)];
    case 'wish-active-over-calm': return [block([], EDIT)];
    case 'wish-warm': return [block([...between, ...said3(feedback['wish-warm'], values)], EDIT)];
    case 'passes-untried': return [block([...between, ...said3(feedback['passes-untried'], values)], EDIT)];
    case 'active-over-power': {
      const first = !before.runs.some(item => item.kind === 'active-over-power' && !item.earlier);
      const lead = said3([...feedback['active-over-power'], ...(first ? feedback['mara-reacts'] : [])], pins);
      if (!first || !state.offers.recommend) return [block(lead, EDIT)];
      return [block(lead, GO_ON), block([...said3(feedback['mara-sixth-watt'], pins), wish.bring], RECOMMEND)];
    }
    default: {
      // A warm spare that passes. Before the wish was shown (the student ran instead of going on): the pass, then the
      // wish's opening.
      if (!state.flags.readinessRevealed) {
        return [block([...said3(steps['after-jump'].feedback.passes, values), ...between], GO_ON), ...wishOpening(run.record)];
      }
      return [block([...between, ...said3(feedback.passes, pins)], EDIT)];
    }
  }
}

/** The runs that measured the criterion as it stands. */
const standing = state => state.runs.filter(item => !item.earlier);
/** Of `runs`, the one with the shortest wait. */
const quickest = runs => runs.reduce((best, item) => (!best || item.record.judged.worst.ticks < best.record.judged.worst.ticks ? item : best), null);
/**
 * What Mara's idea measures, for her chip: of the runs of both deciding that passed the criterion, the one with the
 * shortest wait, whichever came first or last.
 */
const activeRun = state => quickest(standing(state).filter(item => item.record.choices.readiness === 'active' && item.record.judged?.passes));
/** Mara's idea as its chip shows it (phaseThree of `history`): the run activeRun picks, or null before one passed. */
export const ideaRun = history => activeRun(phaseThree(history))?.record ?? null;
/** Both deciding as the recommendation measured it: the quickest run of it within his four ticks. */
const wishRun = state => quickest(standing(state).filter(activeWithinWish));
/** The warm spare as the recommendation measured it: the student's last warm spare that passed with the jump's condition. */
const warmRun = state => standing(state).findLast(warmWithJump) ?? null;

/** The two measured designs' numbers, for the crew's answers, the debrief and the record: never a run that did not qualify. */
function measuredValues(state) {
  const warm = warmRun(state);
  const active = wishRun(state) ?? activeRun(state);
  return {
    passiveTicks: warm?.record.judged.worst.ticks, passiveWatts: warm?.record.powerW,
    activeTicks: active?.record.judged.worst.ticks, activeWatts: active?.record.powerW,
  };
}

/** Use exactly the two qualifying runs the crew will answer. Matching each reason to the choice builds a draft. */
export function recommendation(history, choice) {
  const { readings, example, gain, cost } = script.phase3.recommendation;
  const values = { ...measuredValues(phaseThree(history)), limit: currentCriterion(history).limitTicks,
    needTicks: CAPTAIN_WISH_TICKS, powerLimit: POWER_LIMIT_W };
  const steps = [gain, cost].map(({ ask, hint, active, passive }) => ({
    ask, hint, options: [active, passive].map(item => ({ ...say(item, values), correct: item === (choice === 'active' ? active : passive) })),
  }));
  return { design: CHOICE_WORDS[choice], readings: readings.map(item => say(item, values)), example, steps };
}

/**
 * The run that stands for the finished design: the both-deciding run that met his wish, or the last warm spare that
 * passed with the jump's condition, as recommended. A game saved before the recommendation was on the main path, and
 * finished then, keeps its last run that met everything.
 */
function finishedRun(state) {
  if (state.flags.recommended === 'active') return wishRun(state);
  if (state.flags.recommended === 'passive') return warmRun(state);
  return standing(state).findLast(item => item.record.purpose === 'criterion' && item.record.judged?.meetsAll)
    ?? standing(state).findLast(item => item.record.purpose === 'criterion') ?? null;
}
/** The finished design's choices (recogniseDesign's), for the board to put back after the recommendation. */
export const finishedChoices = history => finishedRun(phaseThree(history))?.record.choices ?? null;

const CHOICE_WORDS = Object.freeze({ passive: 'the warm spare', active: 'both deciding' });

/**
 * What the crew and Kite say after the last event of `history`, as blocks: each block's lines, then the act that
 * ends it (what the student does next). The board shows one block at a time. A block of more than 40 words is split
 * with "Go on"; once both numbers exist, an edit also offers the recommendation, and once it is made, Finish.
 */
export function linesAfter(history) {
  const state = phaseThree(history);
  const blocks = replyBlocks(history, state).flatMap(paged);
  const last = blocks.at(-1);
  if (last?.act.kind === 'edit' && (state.offers.recommend || state.done)) last.act = { ...last.act, ...(state.done ? { finish: true } : { recommend: true }) };
  return blocks;
}
/** A block of more than 40 words as its pages: each but the last ends with "Go on" (the script's rule). */
function paged(item) {
  const split = inPages(item.lines);
  if (!split.length) return [item];
  return split.map((lines, index) => block(lines, index < split.length - 1 ? GO_ON : item.act));
}
function replyBlocks(history, state) {
  const event = history.events.at(-1);
  if (!event) return phaseThreeOpening();
  const before = phaseThree({ ...history, events: history.events.slice(0, -1) });
  switch (event.kind) {
    case 'run': {
      const run = state.last;
      if (run.kind === 'contrast') {
        return malikArrives([say(steps['either-rail'].contrast.result, runValues(run.record, run.kind))]);
      }
      // After a prediction, Kite says first whether the run went as expected (paged with the reply's first block).
      const [first, ...rest] = feedbackLines(run, state, before);
      return [block([...predictionLines(history, run), ...first.lines], first.act), ...rest];
    }
    case 'contrast-declined': return malikArrives([]);
    case 'condition-added': return [block(steps['after-jump'].conditionAdded, { kind: 'run' })];
    case 'readiness-revealed': return [wishBlock()];
    case 'recommended': {
      const lines = said3(wish.answers[event.choice], measuredValues(state));
      return [block([...lines, ...wish.feedback.done], FINISH)];
    }
    // A prediction is followed at once by its run; after a reload between the two, the board stands as before it.
    case 'predicted': return replyBlocks({ ...history, events: history.events.slice(0, -1) }, before);
    // The runs so far no longer count: run it, in the words of the hint before a first run that hold here too.
    case 'criterion-changed': return [block([script.phase3.hints.common['no-run'].show], EDIT)];
    default: return [];
  }
}

// ---------------------------------------------------------------- Predictions (wording of 23 December, section 10)

const predictLines = script.phase3.predict;
/** The cells a prediction can name: the criterion's drills, in the table's order, each with its label. */
export function predictionChoices(history) {
  const criterion = currentCriterion(history);
  const order = ['rail-a', 'rail-b', 'program-stop', 'watchdog-stop'];
  return criterion.conditions.flatMap(condition => order.filter(failure => criterion.failures.includes(failure))
    .map(failure => ({ key: `${condition}/${failure}`, label: `${CONDITIONS[condition].label}: ${FAILURES[failure].label.replace(/^The /, 'the ')}` })));
}
/**
 * Before the run that follows a prediction, what Kite says first: as expected, or not. Right is a needle the student
 * named that is over the limit, or "None" when no needle is. A skipped prediction says nothing.
 */
function predictionLines(history, run) {
  const prior = history.events.at(-2);
  if (prior?.kind !== 'predicted' || prior.answer === 'skip' || !run.record.judged) return [];
  const over = run.record.judged.drills.filter(drill => !drill.within).map(drill => drill.key);
  const right = prior.answer === 'none' ? !over.length : over.includes(prior.answer);
  return [right ? predictLines.right : predictLines.wrong];
}

// ---------------------------------------------------------------- Hints

/**
 * Kite's hint at `strength` ('nudge', 'where' or 'show'), chosen from the student's last run in this step and, when
 * the board passes it, the design as it stands now: a design outside the exercise gets the way back; before the first
 * run, "nothing has run yet"; a design changed since the last run, "run it". A hint is about this step only.
 */
export function hintFor(history, strength, currentModel) {
  const state = phaseThree(history);
  const step = state.step === 'done' ? 'how-ready' : state.step;
  const last = standing(state).findLast(item => item.record.purpose === 'criterion');
  const hints = script.phase3.hints;
  let kind = null;
  let outside = null;
  if (currentModel) {
    const now = recogniseDesign(currentModel);
    if (now.outside.length) [kind, outside] = ['outside', now.outside[0]];
    else if (last && !sameChoices(now.choices, last.record.choices)) kind = 'not-run';
  }
  if (!kind && !last) kind = 'no-run';
  // After a changed criterion the nudge ("Nothing has run here yet") would be wrong: where to look comes first.
  if (kind === 'no-run' && state.runs.length && strength === 'nudge') return { kind, step, ...hints.common['no-run'].where };
  // The condition added and no run since: run it first, without saying what that run will show.
  if (!kind && conditionNotRunYet(history)) kind = 'run-again';
  if (!kind && last?.kind === 'outside') [kind, outside] = ['outside', last.record.outside[0]];
  if (!kind) kind = hintKind(step, last, state);
  if (kind === 'outside' && strength === 'show') {
    const { deck } = script.phase3.outside[outside.kind].fix;
    return { kind, step, id: outside.fixId, speaker: 'Kite', text: outside.fix, ...(deck && { deck }) };
  }
  if (kind === 'run-again') return { kind, step, ...steps['after-jump'].conditionAdded.find(line => line.id === 's2-run-again') };
  // Both numbers measured and nothing to fix: every strength points at the recommendation, in st-bring's words.
  if (kind === 'recommend') return { kind, step, ...wish.bring };
  // A failure's hints live in the step that first teaches it, and hold in every step after it.
  const table = hints[step]?.[kind] ?? Object.values(hints).find(kinds => kinds[kind])[kind];
  return { kind, step, ...table[strength] };
}

/**
 * The hint for the last run: its failure's, in any step (a false alarm against the wish, and both deciding over his
 * four ticks after one, get the false alarm's); after a pass, what this step asks for next: in the third step Mara's
 * idea until it met the wish, then the recommendation.
 */
function hintKind(step, last, state) {
  if (isLesson(last.kind)) return last.kind;
  if (['wish-fails-scenario', 'wish-active-over'].includes(last.kind)) return 'too-short';
  if (step === 'after-jump' && !state.flags.conditionAdded) return 'condition-missing';
  if (step === 'how-ready') return state.offers.recommend ? 'recommend' : 'untried';
  // No pass stays in a step that has its condition (the next step opens), so these are fallbacks.
  return step === 'after-jump' ? 'jump-untouched' : 'one-rail';
}

/** Whether "just after a jump" was added and no criterion run has been made since. */
function conditionNotRunYet(history) {
  const added = history.events.findIndex(event => event.kind === 'condition-added');
  return added >= 0 && !history.events.slice(added + 1).some(event => event.kind === 'run' && event.record.purpose === 'criterion');
}

/**
 * Whether the design on the board is the one that stands: once the recommendation is made, the finished design;
 * before, the design last run, if it passed. Null when it is; otherwise the blocks that ask for a run first.
 */
export function runFirst(history, currentModel) {
  const state = phaseThree(history);
  const last = state.done ? finishedRun(state) : standing(state).findLast(item => item.record.purpose === 'criterion');
  const changed = !last || !currentModel || !sameChoices(recogniseDesign(currentModel).choices, last.record.choices);
  if (!changed && last.record.judged?.passes) return null;
  // The same design, failing: the hint for what its run showed.
  if (!changed) return [block([hintFor(history, 'nudge', currentModel)], EDIT)];
  const hint = script.phase3.hints.common['not-run'];
  return [block([hint.nudge, hint.show], EDIT)];
}

// ---------------------------------------------------------------- The debrief and the decision record

const railName = host => (host === 'RailA' ? 'rail A' : host === 'RailB' ? 'rail B' : said(host));

/**
 * The debrief from the student's runs: which concepts they used, in Kite's order, each named after it was used, with
 * their own numbers, and the design they recommended. Start with two questions away from the ship. The student
 * can read the full explanations or go straight to the captain's last line and their decision record.
 */
export function debrief(history) {
  const state = phaseThree(history);
  const final = finishedRun(state);
  const choice = state.flags.recommended ?? (final?.record.choices.readiness === 'active' ? 'active' : 'passive');
  const find = kinds => state.runs.find(item => kinds.includes(item.kind));
  const watchdogRun = find(['spare-only', 'contrast']);
  const measured = measuredValues(state);
  const both = [measured.passiveTicks, measured.activeTicks].every(Number.isFinite);
  const short = find(['jump-untouched', 'too-short']);
  const long = find(['too-long']);
  const values = { ...measured, limit: currentCriterion(history).limitTicks, timeout: final.record.choices.timeoutTicks, choice: CHOICE_WORDS[choice] };
  const used = new Set(['single-point-of-failure', 'independence', 'independence-software', ...SCENARIO_STOPS, 'tactics', 'views', 'measured',
    choice === 'active' ? 'active-passive' : 'passive-active', ...(both ? ['redundancy-numbers', 'trade-off'] : []),
    short ? 'sensitivity-short' : 'sensitivity-short-argued', long ? 'sensitivity-long' : 'sensitivity-long-argued', 'transfer-1', 'transfer-2']);
  if (watchdogRun) used.add('independence-watchdog');
  const per = {
    'independence-watchdog': watchdogRun && { ticks: watchdogRun.record.judged.worst.ticks },
    'sensitivity-short': short && { shortTimeout: short.record.choices.timeoutTicks, ...afterJumpFailure(short.record) },
    'sensitivity-long': long && { longTimeout: long.record.choices.timeoutTicks, ticks: long.record.judged.worst.ticks },
  };
  const transfers = script.phase3.transfer;
  const forChoice = debriefFor(choice);
  const segments = DEBRIEF_ORDER.map(entry => [entry].flat().filter(id => used.has(id)))
    .filter(ids => ids.length)
    .map(ids => ({ concepts: ids, lines: ids.flatMap(id => said3(forChoice(script.phase3.debrief[id]) ?? transfers[id].ask, { ...values, ...(per[id] ?? {}) })),
      ...(transfers[ids[0]] && { question: { id: ids[0], choices: transfers[ids[0]].choices, retry: transfers[ids[0]].retry } }) }))
    .flatMap(pages);
  // The scenario's later stops belong to the scenario's concept.
  const concepts = [...new Set(segments.flatMap(segment => segment.concepts))].filter(id => !SCENARIO_STOPS.slice(1).includes(id));
  return {
    concepts, segments, firstQuestion: segments.findIndex(segment => segment.question), lines: segments.flatMap(segment => segment.lines), choice,
    ending: script.phase3.ending, record: draftRecord(history, final, choice, measured),
    numbers: { ...values, lastNightTicks: 24 },
  };
}
/** The debrief's stops of the scenario, the first naming it, the others its parts (each shows the student's table). */
export const SCENARIO_STOPS = Object.freeze(['scenario', 'scenario-parts', 'scenario-measure', 'scenario-unsaid']);
/**
 * A debrief segment's lines for the design chosen: with both deciding, the timeout's lines say they speak of a warm
 * spare, and the lines that name the finished design's timeout are not said (script.phase3.debriefActive).
 */
const debriefFor = choice => lines => {
  if (choice !== 'active' || !lines) return lines;
  const { instead, omit } = script.phase3.debriefActive;
  return lines.filter(item => !omit.includes(item.id)).map(item => instead[item.id] ?? item);
};
/** A segment as the pages Kite shows it (inPages), each with the segment's concepts; a question stays on its last page. */
const pages = segment => {
  const split = inPages(segment.lines);
  return split.map((lines, index) => ({ concepts: segment.concepts, lines, ...(segment.question && index === split.length - 1 && { question: segment.question }) }));
};
function afterJumpFailure(record) {
  const drill = namedFailure(record, 'too-short');
  return { rail: railOf(drill), ticks: drill.ticks };
}

function draftRecord(history, final, choice, measured) {
  const { record } = script.phase3;
  const { choices } = final.record;
  const criterion = currentCriterion(history);
  const or = items => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' or ' + items.at(-1));
  const and = items => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1));
  const filled = (item, values) => ({ id: item.id, text: fill(item.text, values) });
  const both = [measured.passiveTicks, measured.activeTicks].every(Number.isFinite);
  // The two measured designs side by side: what the other one would have given, and the model sentence.
  const numbers = both && { ...measured, limit: criterion.limitTicks, fewer: measured.passiveTicks - measured.activeTicks,
    moreWatts: measured.activeWatts - measured.passiveWatts };
  const recommended = recommendedIn(history);
  const active = choice === 'active';
  const lines = [
    filled(record.issue, {}),
    active ? filled(record.decisionActive, { watchdogRail: railName(choices.watchdog) })
      : filled(record.decision, { primaryRail: railName(choices.primary), spareRail: railName(choices.spare), timeout: choices.timeoutTicks }),
    filled(criterionOwner(history) === 'crew' ? record.criterionCrew : record.criterion, { conditions: and(criterion.conditions.map(id => CONDITIONS[id].said)).replace(/^./, c => c.toUpperCase()),
      failures: or(criterion.failures.map(id => FAILURES[id].said)), limit: criterion.limitTicks,
      count: criterion.conditions.length * criterion.failures.length }),
    ...((criterion.assumptions ?? []).includes('reserve-power') ? [filled(record.assumption, {})] : []),
    filled(record.singleFault, {}),
    filled(active ? record.limitsActive : record.limits, { watts: final.record.powerW }),
    filled(record.evidence, { count: final.record.judged.drills.length, worst: final.record.judged.worst.ticks }),
    // A warm spare whose longest wait is the limit itself holds with no margin: the record names it as a risk.
    ...(!active && final.record.judged.worst.ticks === criterion.limitTicks ? [filled(record.noMargin, { worst: final.record.judged.worst.ticks })] : []),
    ...(numbers ? [filled(record.chosen, { choice: CHOICE_WORDS[choice], givenUp: fill(script.phase3.givenUp[choice], numbers) })] : []),
    ...(recommended ? [filled(record.recommended, { choice: CHOICE_WORDS[recommended] })] : []),
    filled(record.notCovered, {}),
    filled(record.sharedProgram, {}),
    filled(record.decideAgain, {}),
  ];
  return { lines, powerW: final.record.powerW, longestWait: final.record.judged.worst.ticks, blank: record.blank, model: numbers ? fill(script.phase3.modelSentence[choice], numbers) : null, check: script.phase3.selfCheck };
}

// ---------------------------------------------------------------- The readable script

const bracket = item => (item.does ? ` [${item.does}]` : '');
const md = item => `- **${item.speaker}:** ${item.text}${bracket(item)}`;

/** docs/stargazer-exercise-1-script.md, generated from `script` so it never drifts. */
export function scriptMarkdown() {
  const { phase2, phase3 } = script;
  const out = ['# Stargazer, exercise 1 (Dead Air): the script of phases 2 and 3', '',
    'Generated from `js/voidbound/exercises/dead-air-board-phases.mjs` by `node scripts/write-stargazer-exercise-1-script.mjs`. Edit the data, then run the script; a test fails when this file and the data differ.', '',
    'Each line: speaker, words, and in brackets what the student does or what the screen shows. `{name}` is filled from the student’s own runs; the walk (docs/stargazer-exercise-1-phases-walk.md) gives the numbers on three paths. All lines are new and on screen as text until they are recorded.', ''];
  const section = (title, items) => out.push(`### ${title}`, '', ...items.map(md), '');
  out.push('## Phase 1: Understand', '', 'Phase 1’s stops are the beats of `js/voidbound/exercises/dead-air-board.mjs`; this line belongs to the comparison with the student’s guess there.', '');
  out.push('*When three or more of the parts the student picked kept their power*', '', md(script.phase1.compared['kept-power-many']), '');
  out.push(`## Phase 2: ${PHASE_NAMES.criteria}`, '');
  section('Kite opens the phase', phase2.opening);
  for (const [who, talk] of Object.entries(phase2.talks)) {
    out.push(`### Talking to ${who === 'captain' ? 'the captain' : 'Mara'}`, '', ...talk.opening.map(md), '');
    for (const question of talk.questions) out.push(`- *The student asks (${question.kind}):* “${question.ask.text}”`, ...question.answer.map(item => '  ' + md(item)));
    out.push(...talk.closing.map(md), '');
    if (talk.reserve) out.push('*When the student adds the reserve computer’s power to the drill*', '', ...talk.reserve.map(md), '');
  }
  out.push('### Sorting what the crew said', '', md(phase2.sort.intro), '',
    ...phase2.sort.cards.map(card => `- *Card (${phase2.sort.groups[card.group]}):* “${card.text}”`), '',
    '*For a card placed in the wrong group: the line of the group it belongs to*', '', ...Object.values(phase2.sort.feedback).map(md), '',
    '*When all four are placed*', '', md(phase2.sort.done), '', '*After “Go on”, one page each*', '', ...phase2.sort.requirement.map(md), '');
  section('Building your scenarios on the instruments', phase2.criterion);
  out.push('*When the student selects a part the drill cannot break by itself*', '', md(phase2.notBreakable), '');
  out.push('### Trying them on the ship as it was', '');
  for (const [verdict, items] of Object.entries(phase2.selfCheck)) out.push(`*When the run shows: ${verdict}*`, '', ...items.map(md), '');
  out.push('### The captain reads it', '', '*When it covers his concern*', '', ...phase2.captainsReading.covers.map(md), '',
    '*For each part he misses, in this order, then Kite*', '', ...Object.values(phase2.captainsReading.missing).map(md), md(phase2.captainsReading.fix), '');
  out.push('## Phase 3: Design', '');
  for (const [id, stepScript] of Object.entries(phase3.steps)) {
    out.push(`### Step: ${id}`, '', ...stepScript.opening.map(md), '');
    if (stepScript.conditionAdded) out.push('*When the condition is added*', '', ...stepScript.conditionAdded.map(md), '');
    for (const [kind, items] of Object.entries(stepScript.feedback)) out.push(`*After a run: ${kind}*`, '', ...items.map(md), '');
    if (stepScript.contrast) out.push('*The contrast run*', '', md(stepScript.contrast.offer), md(stepScript.contrast.result), '');
  }
  out.push('### Outside the exercise', '');
  for (const [kind, item] of Object.entries(phase3.outside)) out.push(`*${kind}*`, '', md(item.say), md(item.fix), '');
  out.push('### Hints: a nudge, where to look, show me', '');
  for (const [step, kinds] of Object.entries(phase3.hints)) for (const [kind, strengths] of Object.entries(kinds)) {
    out.push(`*${step}, after: ${kind}*`, '', ...Object.values(strengths).map(md), '');
  }
  out.push('### The recommendation', '', '*Once both numbers exist: a warm spare that passed with the jump’s condition, and both deciding within four ticks*', '',
    md(phase3.steps['how-ready'].bring), '');
  const { readings, example, gain, cost } = phase3.recommendation;
  out.push('*Choose a design, then match its gain and cost to these readings. A worked example is available.*', '',
    ...readings.map(md), md(example), '');
  for (const step of [gain, cost]) out.push(md(step.ask), md(step.passive), md(step.active), md(step.hint), '');
  for (const [choice, items] of Object.entries(phase3.steps['how-ready'].answers)) out.push(`*The student recommends: ${choice}*`, '', ...items.map(md), '');
  out.push('### Predictions, before the first run of each step', '', ...Object.values(phase3.predict).map(md), '');
  out.push('## Ending', '', '### Two questions away from the ship (choices in a random order, not graded)', '');
  for (const [id, question] of Object.entries(phase3.transfer)) {
    out.push(`*${id}*`, '', ...question.ask.map(md), ...question.choices.flatMap(item => [`- *The student answers${item.correct ? ' (right)' : ''}:* “${item.ask.text}”`, '  ' + md(item.feedback)]),
      '*Reminder after a miss*', md(question.retry), '');
  }
  out.push('### Optional review, one segment at a time, each concept only if the student used it', '');
  for (const [concept, items] of Object.entries(phase3.debrief)) out.push(`*${concept}*`, '', ...items.map(md), '');
  out.push('*When the student recommended both deciding: said in place of the line named*', '',
    ...Object.entries(phase3.debriefActive.instead).map(([id, item]) => `${md(item)} (in place of ${id})`), '',
    `*Not said when the student recommended both deciding:* ${phase3.debriefActive.omit.join(', ')}`, '');
  out.push('### The captain and the record', '', ...phase3.ending.map(md), '', ...Object.values(phase3.record).filter(item => item.text).map(md),
    `- **Student:** Review “${phase3.record.blank.label}” and save or revise the prepared reason.`, '',
    '*“Given up”, by the design chosen*', '', ...Object.entries(phase3.givenUp).map(([choice, text]) => `- ${choice}: ${text}`), '',
    '*After saving: the model sentence beside the student’s, and three questions*', '', ...Object.entries(phase3.modelSentence).map(([choice, text]) => `- ${choice}: ${text}`),
    ...phase3.selfCheck.questions.map(text => `- ${text}`), '');
  return out.join('\n');
}
