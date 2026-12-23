/**
 * Dead Air on one board, phases 2 and 3 (design section 25 and its "Measured on the simulator"): the student's
 * criterion judged on Architecture Studio's simulator, the captain's reading of it, the design read back from the
 * Studio model the student edits, the steps of phase 3, hints, the debrief and the decision record's draft, and every
 * line the student reads or hears in them (`script`, below; docs/stargazer-exercise-1-script.md is generated from it
 * by scripts/write-stargazer-exercise-1-script.mjs). Pure: no DOM. The board (board-model.mjs, board-view.mjs) shows
 * the lines and passes back what the student did; it is wired to this module in a later step.
 *
 * Every number comes from a run of the measuring module (dead-air-board-measure.mjs). Two drills combine its drills:
 * "just after a jump, rail A fails" is "late heartbeats, then rail B fails" on the design with its rails swapped
 * (the model is symmetric, docs/stargazer-dead-air-design-space.md), and "just after a jump, the program stops" is
 * the program stop with the late-heartbeats stall in the same run.
 *
 * Phase 3's history, which the board keeps and saves: `{ criterion, events }`, `events` in order:
 *   { kind: 'run', record }             // runRecord(currentCriterion(history), studioModel, purpose)
 *   { kind: 'contrast-declined' } | { kind: 'condition-added' } | { kind: 'kept-warm-spare' }
 *   { kind: 'readiness-revealed' }      // the board showed Kite's introduction of the readiness switch (revealsReadiness)
 *   { kind: 'stretch-opened' } | { kind: 'recommended', choice: 'passive' | 'active' }
 */
import { asFound, RESERVE, HEARTBEAT } from './dead-air-board-design.mjs';
import { COAST_TICKS, CRITERION_DRILLS, measureDrill, steadyPowerW } from './dead-air-board-measure.mjs';
import { criterionGaps, judgeCriterion, judgeHardLimits, withCondition } from '../board-criteria.mjs';
import { PART_NAMES, saidOf } from './dead-air-board-parts.mjs';
import { script } from './dead-air-board-script.mjs';
import { counted, singularOf } from '../board-units.mjs';

export const POWER_LIMIT_W = 5;
/** The captain's stretch wish, which he pins himself once the exercise is done. */
export const CAPTAIN_WISH_TICKS = 4;

export const CONDITIONS = Object.freeze({
  calm: { label: 'A calm ship', said: 'on a calm ship' },
  'after-jump': { label: 'Just after a jump', said: 'just after a jump' },
});
export const FAILURES = Object.freeze({
  'program-stop': { label: 'The primary’s program stops', said: 'the primary’s program stops' },
  'rail-a': { label: 'Rail A fails', said: 'rail A fails', rail: 'rail A' },
  'rail-b': { label: 'Rail B fails', said: 'rail B fails', rail: 'rail B' },
  'watchdog-stop': { label: 'The watchdog’s program stops', said: 'the watchdog’s program stops' },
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

// ---------------------------------------------------------------- The script (dead-air-board-script.mjs)

export { script };

// The debrief's segments in the order Kite plays them, each advanced by the student (section 24: learner-paced).
const DEBRIEF_ORDER = ['single-point-of-failure', ['independence', 'independence-watchdog'], ['passive-active', 'passive-argued'],
  ['sensitivity-short', 'sensitivity-short-argued'], ['sensitivity-long', 'sensitivity-long-argued'], ['trade-off', 'trade-off-argued'],
  'scenario', 'scenario-measure', 'views', 'measured'];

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

// ---------------------------------------------------------------- Running a criterion on the ship

/** One run per drill key, `${condition}/${failure}`: the measuring module's drill for it. */
const runOf = key => model => measureDrill(model, CRITERION_DRILLS[key]);
/** Whether a criterion runs a drill for this condition and failure: every pair of CONDITIONS and FAILURES does. */
export const hasDrill = key => Boolean(CRITERION_DRILLS[key]);

/**
 * The criterion's drills run on `model` (a Studio model, as the board's snapshot gives it, or boardDesign(...)):
 * per drill the measured longest time without a command and whether it is within the limit, the rails' power, Mara's
 * two limits, and `meetsAll`. A design the simulator cannot run (a part deleted) is refused with a sentence.
 */
export function judgeOnShip(criterion, model) {
  const read = recogniseDesign(model);
  const blocking = read.outside.filter(item => !item.measurable);
  if (blocking.length) return { refused: blocking.map(item => item.words).join(' '), read };
  const judged = judgeCriterion(criterion, drill => runOf(drill.key)(model), { has: hasDrill });
  const powerW = steadyPowerW(model);
  const limits = judgeHardLimits(HARD_LIMITS, { powerW, onHost: read.onHost });
  return { ...judged, powerW, limits, read, meetsAll: judged.passes && limits.every(item => item.holds) && read.outside.length === 0 };
}

/** Whether `model` meets the criterion and both of Mara's limits, inside the exercise. */
export const meetsEverything = (criterion, model) => Boolean(judgeOnShip(criterion, model).meetsAll);

const drillOf = (judged, key) => judged.drills.find(drill => drill.key === key);

/**
 * "Try your criterion on last night's ship": what the run on the ship as it was shows. `ready` when last night's ship
 * fails the criterion where it failed and the limit is the fans' coast; otherwise `verdict` says, in the run's terms,
 * why the criterion cannot yet tell last night from a good night.
 */
export function selfCheck(criterion) {
  const gaps = criterionGaps(criterion);
  if (gaps.includes('failures')) return checked('no-failures', null, {});
  if (gaps.includes('limit')) return checked('no-limit', null, {});
  const judged = judgeOnShip(criterion, asFound());
  const values = { limit: criterion.limitTicks, coast: COAST_TICKS };
  const railA = drillOf(judged, 'calm/rail-a');
  if (!railA) {
    const yesterdayOnly = criterion.failures.length === 1 && criterion.failures[0] === 'program-stop';
    return checked('misses-last-night', judged, { ...values, ticks: judged.worst.ticks }, yesterdayOnly ? 'misses-yesterday' : 'misses-other');
  }
  values.ticks = railA.ticks;
  if (railA.within) return checked('limit-lets-it-pass', judged, values);
  if (criterion.limitTicks > COAST_TICKS) return checked('too-long', judged, values);
  if (criterion.limitTicks < COAST_TICKS) return checked('too-strict', judged, values);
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

/** The captain's concern, in the order he reads for it: last night's rail, the other rail, any program. */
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

/** The criterion as it stands in `history`: the student's, with the jump's condition once they added it. */
export function currentCriterion(history) {
  return history.events.some(event => event.kind === 'condition-added') ? withCondition(history.criterion, 'after-jump') : history.criterion;
}

/** One run of the student's design, as the board saves it: what the design was, and what the criterion's drills measured. */
export function runRecord(criterion, model, purpose = 'criterion') {
  const judged = judgeOnShip(criterion, model);
  return {
    purpose, conditions: criterion.conditions, limitTicks: criterion.limitTicks,
    choices: judged.read.choices, outside: judged.read.outside,
    judged: judged.refused ? null : { drills: judged.drills, passes: judged.passes, worst: judged.worst, meetsAll: judged.meetsAll },
    refused: judged.refused ?? null, powerW: judged.powerW ?? null,
  };
}

function shapeOf({ primary, spare, watchdog }) {
  if (primary === spare) return watchdog === primary ? 'one-rail' : 'watchdog-only';
  return watchdog === primary ? 'spare-only' : 'split';
}
const failingDrills = record => record.judged.drills.filter(drill => !drill.within);

/**
 * The lesson of each kind of failing run, wherever it happens (a step, the stretch): the step whose feedback holds
 * its lines, and their id there. A run of one of these kinds always gets its lesson, then the act `edit`.
 */
const LESSONS = Object.freeze({
  'one-rail': ['either-rail', 'one-rail'], 'spare-only': ['either-rail', 'spare-only'],
  'watchdog-only': ['either-rail', 'watchdog-only'], other: ['either-rail', 'other'],
  'too-long': ['after-jump', 'too-long'], 'too-short': ['after-jump', 'too-short'], 'jump-untouched': ['after-jump', 'jump-untouched'],
});
const isLesson = kind => Object.hasOwn(LESSONS, kind);
/** A timeout short enough that the stall just after a jump woke the spare for nothing. */
const FALSE_ALARMS = Object.freeze(['too-short', 'jump-untouched']);

/** Why a run inside the exercise failed its criterion: one of LESSONS' kinds. */
function failureKind(record, timeoutTouched) {
  // Both deciding fails only with both controllers on one rail computer: one rail takes them both, with nothing to wake.
  if (record.choices.readiness === 'active') return 'other';
  const shape = shapeOf(record.choices);
  if (shape !== 'split') return shape;
  // With the controllers apart and the watchdog beside the spare, only the timeout is left: a calm drill fails when
  // the spare is woken too late, a drill just after a jump when the stall made the watchdog suspect a working primary.
  const failing = failingDrills(record);
  if (failing.some(drill => drill.condition === 'calm')) return 'too-long';
  if (failing.some(drill => drill.wrongSuspicions > 0)) return timeoutTouched ? 'too-short' : 'jump-untouched';
  return 'other';
}

/**
 * What kind of run `record` was, from the design and what the run measured; `timeoutTouched` once any run changed it.
 * A failing run is the kind of its failure in every step and in the stretch, except that the stretch keeps its own
 * line for a warm spare's false alarm. Only a passing run's kind depends on what it was run for.
 */
function kindOf(record, timeoutTouched) {
  if (record.purpose === 'contrast') return 'contrast';
  if (record.outside.length || !record.judged) return 'outside';
  if (!record.judged.passes) {
    const failure = failureKind(record, timeoutTouched);
    return record.purpose === 'stretch' && FALSE_ALARMS.includes(failure) ? 'stretch-breaks-criterion' : failure;
  }
  const active = record.choices.readiness === 'active';
  if (record.purpose === 'stretch') {
    if (!active) return 'stretch-warm';
    if (record.judged.worst.ticks <= CAPTAIN_WISH_TICKS) return 'stretch-active';
    // A timeout of 4 or less can leave both deciding over his four ticks just after a jump. Its line names the jump,
    // so a longest wait on a calm ship (none in this design space) gets no line.
    const worst = record.judged.drills.filter(drill => drill.ticks === record.judged.worst.ticks);
    return worst.every(drill => drill.condition === 'after-jump') ? 'stretch-active-over-wish' : 'stretch-active-over-wish-calm';
  }
  return active ? 'active-over-power' : 'passes';
}

/**
 * Where the student is in phase 3, derived from `history` alone: the step, what the Studio lets them change, the
 * criterion, each run with its kind, the offers on the board (the contrast run, the jump's condition, Mara's idea,
 * the stretch, the recommendation), and whether the exercise is done.
 *
 * Steps: "either-rail" opens with the phase; "after-jump" opens on the first run that passes the criterion;
 * "how-ready" on the first run, after the jump's condition was added, that passes every drill; "done" on a warm spare
 * that meets everything once Mara's idea was tried or the student chose to keep the warm spare. Nothing is locked to
 * make a failure happen; a student who moved the watchdog with the spare is offered the run they avoided.
 */
export function phaseThree(history) {
  const runs = [];
  let step = 'either-rail';
  let conditionAdded = false;
  let triedActive = false;
  let kept = false;
  let contrast = 'none';
  let stretchOpened = false;
  let recommended = null;
  let timeoutTouched = false;
  let readinessRevealed = false;
  // Which sides of the timeout the student's criterion runs have shown, and whether Kite has named the window between.
  const sides = { short: false, long: false };
  let betweenSaid = false;
  const lastCriterionRun = () => runs.findLast(item => item.record.purpose === 'criterion');
  for (const event of history.events) {
    if (event.kind === 'run') {
      const { record } = event;
      if (record.purpose === 'criterion' && record.choices.timeoutTicks !== HEARTBEAT.timeoutMs) timeoutTouched = true;
      const kind = kindOf(record, timeoutTouched);
      // `between`: the first passing run after both sides were seen, which names the window between them.
      const between = record.purpose === 'criterion' && kind === 'passes' && sides.short && sides.long && !betweenSaid;
      if (between) betweenSaid = true;
      runs.push({ step, kind, record, between, sidesSeen: { ...sides } });
      if (record.purpose === 'criterion' && FALSE_ALARMS.includes(kind)) sides.short = true;
      if (record.purpose === 'criterion' && kind === 'too-long') sides.long = true;
      if (record.purpose === 'contrast') contrast = 'done';
      if (record.purpose !== 'criterion') continue;
      if (step === 'either-rail' && kind === 'passes') {
        step = 'after-jump';
        if (!runs.some(item => item.kind === 'spare-only') && shapeOf(record.choices) === 'split') contrast = 'offered';
      } else if (step === 'after-jump' && conditionAdded && kind === 'passes') step = 'how-ready';
      else if (step === 'how-ready') {
        if (record.choices.readiness === 'active') triedActive = true;
        if (kind === 'passes' && (triedActive || kept)) step = 'done';
      }
    } else if (event.kind === 'condition-added') conditionAdded = true;
    else if (event.kind === 'contrast-declined') contrast = 'done';
    else if (event.kind === 'readiness-revealed') readinessRevealed = true;
    else if (event.kind === 'kept-warm-spare') {
      kept = true;
      if (step === 'how-ready' && lastCriterionRun()?.kind === 'passes') step = 'done';
    } else if (event.kind === 'stretch-opened') stretchOpened = true;
    else if (event.kind === 'recommended') recommended = event.choice;
  }
  // A history saved before the reveal was recorded: trying the switch or keeping the warm spare means it was shown.
  readinessRevealed ||= triedActive || kept;
  const reached = step === 'done' ? STEP_IDS : STEP_IDS.slice(0, STEP_IDS.indexOf(step) + 1);
  // A step's control is there once Kite has introduced it: the timeout with the jump's condition, the switch with its reveal.
  const introduced = id => (id === 'after-jump' ? conditionAdded : id === 'how-ready' ? readinessRevealed : true);
  const editable = reached.flatMap(id => (introduced(id) ? EDITABLE[id] : []));
  const stretchKinds = new Set(runs.filter(item => item.record.purpose === 'stretch').map(item => item.kind));
  const done = step === 'done';
  return {
    step, done, runs, last: runs.at(-1) ?? null, criterion: currentCriterion(history), editable,
    flags: { conditionAdded, triedActive, kept, stretchOpened, recommended, timeoutTouched, readinessRevealed },
    gauges: ['criterion', 'mara-pins', ...(stretchOpened ? ['captain-wish'] : [])],
    offers: {
      contrast: contrast === 'offered',
      addCondition: step === 'after-jump' && !conditionAdded,
      readinessChip: readinessRevealed,
      stretch: done && !stretchOpened,
      // Both numbers: both deciding within his four ticks, and a warm spare that passes the criterion.
      recommend: stretchOpened && !recommended && stretchKinds.has('stretch-active') && stretchKinds.has('stretch-warm'),
    },
  };
}

// ---------------------------------------------------------------- What is said after each event

const railOf = drill => FAILURES[drill.failure].rail;
/** Kinds whose lines name a failure just after a jump, and a calm one. */
const AFTER_JUMP_FAILURES = Object.freeze([...FALSE_ALARMS, 'stretch-breaks-criterion']);

/**
 * The drill a failing run's lines name: a rail's drill that failed, just after a jump for a false alarm, on a calm ship
 * for a timeout too long, else calm first. Never a passing drill: a run with no failing rail drill names none.
 */
function namedFailure(record, kind) {
  const rails = record.judged ? failingDrills(record).filter(railOf) : [];
  const condition = AFTER_JUMP_FAILURES.includes(kind) ? 'after-jump' : 'calm';
  return rails.find(drill => drill.condition === condition) ?? rails[0] ?? null;
}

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
    ...(named && { rail: railOf(named), ticks: named.ticks }),
  };
}
const said3 = (items, values) => items.map(item => say(item, values));
const block = (lines, act) => ({ lines, act });
const steps = script.phase3.steps;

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
 * The lesson for a failing run, in whatever step or in the stretch: the lines of its kind (LESSONS), starting from
 * what the student probably expected; the first stall the student meets with the dial untouched also shows the
 * timeline of who was on duty.
 */
function lessonLines(run, before) {
  const [stepId, id] = LESSONS[run.kind];
  const feedback = steps[stepId].feedback;
  const reveal = run.kind === 'jump-untouched' && !before.runs.some(item => item.kind === 'jump-untouched') ? feedback['jump-untouched-reveal'] : [];
  return [block(said3([...feedback[id], ...reveal], runValues(run.record, run.kind)), { kind: 'edit' })];
}

/** Kite's lines after a criterion run: a failure's lesson in any step; a pass, what it means in the step it was made in. */
function feedbackLines(run, state, before) {
  const { record, kind, step } = run;
  if (kind === 'outside') return [block(outsideLines(record), { kind: 'edit' })];
  if (isLesson(kind)) return lessonLines(run, before);
  const values = runValues(record, kind);
  // Both deciding that passes is answered by its watts in whatever step it is run (the switch opens in how-ready).
  if (kind === 'active-over-power') return howReadyLines(run, state, before, values);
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

/** Kite's introduction of the readiness switch, with its choice: shown once (the board records `readiness-revealed`). */
const revealBlock = () => block(steps['how-ready'].opening, { kind: 'readiness', labels: ['Flip the switch', 'Keep the warm spare'] });
/** Whether `block` is the reveal of the readiness switch: the board records the event as it shows it. */
export const revealsReadiness = item => item.lines.some(line => line.id === 's3-reveal');
/** Whether the hint key is offered under a block's act: not while it ends with a plain way forward Kite just named. */
export const offersHint = act => !['next', 'contrast'].includes(act.kind);

function afterJumpLines(run, state, values) {
  const feedback = steps['after-jump'].feedback;
  if (!state.flags.conditionAdded) return [block(feedback['condition-first'], { kind: 'add-condition' })];
  // The invitation to try a longer timeout, unless the student has run one already.
  const invite = run.between || run.sidesSeen.long ? [] : feedback['passes-one-side'];
  return [block([...said3(feedback.passes, values), ...betweenLines(run, values), ...invite], { kind: 'next', label: steps['after-jump'].next.act }), revealBlock()];
}

function howReadyLines(run, state, before, values) {
  const feedback = steps['how-ready'].feedback;
  const between = betweenLines(run, values);
  values = { ...values, limit: POWER_LIMIT_W };
  if (run.kind === 'active-over-power') {
    const firstTime = !before.runs.some(item => item.kind === 'active-over-power');
    return [block(said3([...feedback['active-over-power'], ...(firstTime ? feedback['mara-reacts'] : [])], values), { kind: 'edit' })];
  }
  if (!state.flags.readinessRevealed) {
    // A pass in how-ready before the switch was introduced (the student explored the timeout instead of going on):
    // the pass, then the reveal.
    const feedbackJump = steps['after-jump'].feedback;
    return [block([...said3(feedbackJump.passes, values), ...between], { kind: 'next', label: steps['after-jump'].next.act }), revealBlock()];
  }
  if (state.done) {
    // The window gets a block of its own here: with the closing lines it would pass the 40 words before an act.
    const done = block(said3(feedback.passes, values), { kind: 'finish', labels: ['Hear the captain’s wish', 'Finish'] });
    return between.length ? [block(between, { kind: 'next', label: steps['after-jump'].next.act }), done] : [done];
  }
  return [block([...between, ...said3(feedback['passes-untried'], values)], { kind: 'readiness', labels: ['Flip the switch', 'Keep the warm spare'] })];
}

/**
 * Kite's lines after a run against the captain's four ticks: outside the exercise and a failure as in the steps (a warm
 * spare's false alarm keeps its own line), a pass by what it reached. The recommendation is offered once both numbers
 * are measured. `stretch-active-over-wish-calm` has no line: no design reaches it (see the design's section 27).
 */
function stretchLines(run, state, before) {
  if (run.kind === 'outside') return [block(outsideLines(run.record), { kind: 'edit' })];
  if (isLesson(run.kind)) return lessonLines(run, before);
  const values = { ...runValues(run.record, run.kind), limit: POWER_LIMIT_W };
  const lines = said3(script.phase3.stretch.feedback[run.kind] ?? [], values);
  return [block([...lines, ...(state.offers.recommend ? [script.phase3.stretch.bring] : [])],
    state.offers.recommend ? { kind: 'recommend', labels: ['The warm spare', 'Both deciding'] } : { kind: 'edit' })];
}

/** The first run of both deciding that passed the criterion: what Mara's idea measures, for the answers and the debrief. */
const activeRun = state => state.runs.find(item => item.record.choices.readiness === 'active' && item.record.judged?.passes);

function stretchValues(state) {
  const final = finalRun(state);
  const active = activeRun(state);
  return {
    passiveTicks: final?.record.judged.worst.ticks, passiveWatts: final?.record.powerW,
    activeTicks: active?.record.judged.worst.ticks, activeWatts: active?.record.powerW,
  };
}

/**
 * What the crew and Kite say after the last event of `history`, as blocks: each block's lines, then the act that
 * ends it (what the student does next). The board shows one block at a time.
 */
export function linesAfter(history) {
  const event = history.events.at(-1);
  if (!event) return phaseThreeOpening();
  const state = phaseThree(history);
  const before = phaseThree({ ...history, events: history.events.slice(0, -1) });
  switch (event.kind) {
    case 'run': {
      const run = state.last;
      if (run.kind === 'contrast') {
        return malikArrives([say(steps['either-rail'].contrast.result, runValues(run.record, run.kind))]);
      }
      if (run.record.purpose === 'stretch') return stretchLines(run, state, before);
      return feedbackLines(run, state, before);
    }
    case 'contrast-declined': return malikArrives([]);
    case 'condition-added': return [block(steps['after-jump'].conditionAdded, { kind: 'run' })];
    case 'readiness-revealed': return [revealBlock()];
    case 'kept-warm-spare': return [block([...steps['how-ready'].feedback.kept, steps['how-ready'].feedback.passes[1]], { kind: 'finish', labels: ['Hear the captain’s wish', 'Finish'] })];
    case 'stretch-opened': return [block(script.phase3.stretch.opening.map(item => say(item, { limit: history.criterion.limitTicks })), { kind: 'edit' })];
    case 'recommended': {
      const lines = said3(script.phase3.stretch.answers[event.choice], stretchValues(state));
      return [block(lines, { kind: 'finish', labels: ['Finish'] })];
    }
    default: return [];
  }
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
  const last = state.runs.findLast(item => item.record.purpose === 'criterion');
  const hints = script.phase3.hints;
  let kind = null;
  let outside = null;
  if (currentModel) {
    const now = recogniseDesign(currentModel);
    if (now.outside.length) [kind, outside] = ['outside', now.outside[0]];
    else if (last && !sameChoices(now.choices, last.record.choices)) kind = 'not-run';
  }
  if (!kind && !last) kind = 'no-run';
  // The condition added and no run since: run it first, without saying what that run will show.
  if (!kind && conditionNotRunYet(history)) kind = 'run-again';
  if (!kind && last?.kind === 'outside') [kind, outside] = ['outside', last.record.outside[0]];
  if (!kind) kind = hintKind(step, last, state);
  if (kind === 'outside' && strength === 'show') {
    const { deck } = script.phase3.outside[outside.kind].fix;
    return { kind, step, id: outside.fixId, speaker: 'Kite', text: outside.fix, ...(deck && { deck }) };
  }
  if (kind === 'run-again') return { kind, step, ...steps['after-jump'].conditionAdded.find(line => line.id === 's2-run-again') };
  // A failure's hints live in the step that first teaches it, and hold in every step after it.
  const table = hints[step]?.[kind] ?? Object.values(hints).find(kinds => kinds[kind])[kind];
  return { kind, step, ...table[strength] };
}

/** The hint for the last run: its failure's, in any step; after a pass, what this step asks for next. */
function hintKind(step, last, state) {
  if (isLesson(last.kind)) return last.kind;
  if (step === 'after-jump' && !state.flags.conditionAdded) return 'condition-missing';
  if (last.kind === 'active-over-power') return 'active-over-power';
  if (step === 'how-ready') return 'untried';
  // No pass stays in a step that has its condition (the next step opens), so these are fallbacks.
  return step === 'after-jump' ? 'jump-untouched' : 'one-rail';
}

/** Whether "just after a jump" was added and no criterion run has been made since. */
function conditionNotRunYet(history) {
  const added = history.events.findIndex(event => event.kind === 'condition-added');
  return added >= 0 && !history.events.slice(added + 1).some(event => event.kind === 'run' && event.record.purpose === 'criterion');
}

/**
 * Whether "Keep the warm spare" or "Finish" may stand for the design on the board: null when it is the design last
 * run on the criterion and that run passed; otherwise the blocks that ask for a run first.
 */
export function runFirst(history, currentModel) {
  const last = phaseThree(history).runs.findLast(item => item.record.purpose === 'criterion');
  const changed = !last || !currentModel || !sameChoices(recogniseDesign(currentModel).choices, last.record.choices);
  if (!changed && last.kind === 'passes') return null;
  // The same design, failing: the hint for what its run showed.
  if (!changed) return [block([hintFor(history, 'nudge', currentModel)], { kind: 'edit' })];
  const hint = script.phase3.hints.common['not-run'];
  return [block([hint.nudge, hint.show], { kind: 'edit' })];
}

// ---------------------------------------------------------------- The debrief and the decision record

function finalRun(state) {
  return state.runs.findLast(item => item.record.purpose === 'criterion' && item.record.judged?.meetsAll)
    ?? state.runs.findLast(item => item.record.purpose === 'criterion');
}
const railName = host => (host === 'RailA' ? 'rail A' : host === 'RailB' ? 'rail B' : said(host));

/**
 * The debrief from the student's runs: which concepts they used, in Kite's order, each named after it was used, with
 * their own numbers; what was only argued is said to be argued. Then the captain's last line and the decision
 * record's draft with the one sentence left for the student.
 */
export function debrief(history) {
  const state = phaseThree(history);
  const final = finalRun(state);
  const find = kinds => state.runs.find(item => kinds.includes(item.kind));
  const watchdogRun = find(['spare-only', 'contrast']);
  const active = activeRun(state);
  const short = find(['jump-untouched', 'too-short']);
  const long = find(['too-long']);
  const values = { ...stretchValues(state), limit: history.criterion.limitTicks, timeout: final.record.choices.timeoutTicks };
  const used = new Set(['single-point-of-failure', 'independence', 'scenario', 'scenario-measure', 'views', 'measured',
    active ? 'passive-active' : 'passive-argued', active ? 'trade-off' : 'trade-off-argued',
    short ? 'sensitivity-short' : 'sensitivity-short-argued', long ? 'sensitivity-long' : 'sensitivity-long-argued']);
  if (watchdogRun) used.add('independence-watchdog');
  const per = {
    'independence-watchdog': watchdogRun && { ticks: watchdogRun.record.judged.worst.ticks },
    'sensitivity-short': short && { shortTimeout: short.record.choices.timeoutTicks, ...afterJumpFailure(short.record) },
    'sensitivity-long': long && { longTimeout: long.record.choices.timeoutTicks, ticks: long.record.judged.worst.ticks },
  };
  const segments = DEBRIEF_ORDER.map(entry => [entry].flat().filter(id => used.has(id)))
    .filter(ids => ids.length)
    .map(ids => ({ concepts: ids, lines: ids.flatMap(id => said3(script.phase3.debrief[id], { ...values, ...(per[id] ?? {}) })) }));
  const concepts = segments.flatMap(segment => segment.concepts).filter(id => id !== 'scenario-measure');
  return {
    concepts, segments, lines: segments.flatMap(segment => segment.lines),
    ending: script.phase3.ending, record: draftRecord(history, state, final, active),
    numbers: { ...values, lastNightTicks: 24 },
  };
}
function afterJumpFailure(record) {
  const drill = namedFailure(record, 'too-short');
  return { rail: railOf(drill), ticks: drill.ticks };
}

function draftRecord(history, state, final, active) {
  const { record } = script.phase3;
  const { choices } = final.record;
  const criterion = currentCriterion(history);
  const or = items => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' or ' + items.at(-1));
  const and = items => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1));
  const filled = (item, values) => ({ id: item.id, text: fill(item.text, values) });
  const lines = [
    filled(record.decision, { primaryRail: railName(choices.primary), spareRail: railName(choices.spare), timeout: choices.timeoutTicks }),
    filled(record.criterion, { conditions: and(criterion.conditions.map(id => CONDITIONS[id].said)).replace(/^./, c => c.toUpperCase()),
      failures: or(criterion.failures.map(id => FAILURES[id].said)), limit: criterion.limitTicks }),
    ...((criterion.assumptions ?? []).includes('reserve-power') ? [filled(record.assumption, {})] : []),
    filled(record.limits, { watts: final.record.powerW }),
    filled(record.evidence, { count: final.record.judged.drills.length, worst: final.record.judged.worst.ticks }),
    ...(active ? [filled(record.considered, { activeTicks: active.record.judged.worst.ticks, activeWatts: active.record.powerW })] : []),
    ...(state.flags.recommended ? [filled(record.recommended, { choice: state.flags.recommended === 'active' ? 'both deciding' : 'the warm spare' })] : []),
  ];
  return { lines, blank: record.blank };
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
  out.push('## Phase 2: Criteria', '');
  section('Kite opens the phase', phase2.opening);
  for (const [who, talk] of Object.entries(phase2.talks)) {
    out.push(`### Talking to ${who === 'captain' ? 'the captain' : 'Mara'}`, '', ...talk.opening.map(md), '');
    for (const question of talk.questions) out.push(`- *The student asks (${question.kind}):* “${question.ask.text}”`, ...question.answer.map(item => '  ' + md(item)));
    out.push(...talk.closing.map(md), '');
    if (talk.reserve) out.push('*When the student adds the reserve computer’s power to the drill*', '', ...talk.reserve.map(md), '');
  }
  section('Building the criterion on the instruments', phase2.criterion);
  out.push('*When the student selects a part the drill cannot break by itself*', '', md(phase2.notBreakable), '');
  out.push('### Trying it on last night’s ship', '');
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
  out.push('### The stretch', '', ...phase3.stretch.opening.map(md), '');
  for (const [kind, items] of Object.entries(phase3.stretch.feedback)) out.push(`*After a run: ${kind}*`, '', ...items.map(md), '');
  out.push(md(phase3.stretch.bring), '');
  for (const [choice, items] of Object.entries(phase3.stretch.answers)) out.push(`*The student recommends: ${choice}*`, '', ...items.map(md), '');
  out.push('## Ending', '', '### The debrief, one segment at a time, each concept only if the student used it', '');
  for (const [concept, items] of Object.entries(phase3.debrief)) out.push(`*${concept}*`, '', ...items.map(md), '');
  out.push('### The captain and the record', '', ...phase3.ending.map(md), '', ...Object.values(phase3.record).filter(item => item.text).map(md),
    `- **Student:** (${phase3.record.blank.label}; the field’s hint reads “${phase3.record.blank.prompt}”)`, '');
  return out.join('\n');
}
