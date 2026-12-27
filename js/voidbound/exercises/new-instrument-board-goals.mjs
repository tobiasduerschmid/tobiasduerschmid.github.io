// Exercise 2 on one board, phase 3, Design: three goals in a row (script "Design"). The student edits the pipeline
// through Kite's column, replays both recordings, reads Kite's reaction to each kind of result, asks for hints in three
// steps, and has Kite build what holds, against his clock of seventy minutes. Pure: the state and every reply are
// derived from the student's acts alone (each replay is judged again from the design, once per design, memoised), so
// a half-built pipeline is resumed after a reload and undo is one more act.
//
// The acts (events), in order:
//   { kind: 'opened', what }              the palette ('add'), or its Match or store entry ('match', 'store')
//   { kind: 'edit', edit }                one edit (new-instrument-board-edits.mjs); a refused one changes nothing
//   { kind: 'connect-none', from }       Connect pressed on a box that no box on the stage can take a pipe from
//   { kind: 'undo' }                      the last accepted edit taken back
//   { kind: 'replay' }                    both recordings replayed through the design on the stage
//   { kind: 'hint', strength }            'look', 'measure' or 'change' (the last may change the design)
//   { kind: 'build', how }                'build', 'as-is' (goal 2 with changing it red) or 'late' (goal 3 past dawn)
//   { kind: 'not-yet' }                   Kite's offer to build turned down
//   { kind: 'show-sophia' }               the probe's heat lines, or the laser's, shown to Sophia
//   { kind: 'ask', id }                   'd-g3-q', 'k-malik-a'
//   { kind: 'store-offer', accept }       the store's contrast replay taken or turned down
//   { kind: 'store-predicted', answer }   the prediction before it ('primes', 'doubled', 'skip')
import { FILTERS } from './new-instrument-board-filters.mjs';
import { asFound, boardDesign, minutesFor } from './new-instrument-board-design.mjs';
import { DAWN_MINUTES, branchNodes, clockFor, judge, storeTwice, withNextInstrument } from './new-instrument-board-judge.mjs';
import { KIND_WORDS, REFUSAL_PHRASES, applyEdit, isSource, joinWanted, sameDesign, SOURCE_WORDS, nameOf, studioRefusalPhrase } from './new-instrument-board-edits.mjs';
import { PREDICTIONS, SCENARIO_MEASURES, WHY_ADDED } from './new-instrument-board-script.mjs';
import { GO_ON, block, pagedAll, said, saidAll } from './new-instrument-board-lines.mjs';

/** The kind of result → its variant → Kite's lines (the first only in goal 3) and any crew line that follows. */
const REACTIONS = Object.freeze({
  'refused-pipe': { other: ['x-refused-other'] },
  // A second camera's branch with nowhere to go: what it needs, a filter with two input ports (play-through 4, item 1).
  'open-port': { in: ['x-open-in'], out: ['x-open-out'], join: ['x-open-join', 'x-two-ports'] },
  'filter-missing': { 'optical-drop': ['x-miss-opt-drop'], 'optical-calibrate': ['x-miss-opt-cal'], 'optical-measure': ['x-miss-opt-measure'], heat: ['x-miss-heat'] },
  'filter-twice': { drop: ['x-twice-drop'], calibrate: ['x-twice-cal'], measure: ['x-twice-cal'] },
  'last-night-broken': { order: ['x-broken-order-1', 'x-broken-order-2'], 'order-unfixed': ['x-broken-order-skipped-1', 'x-broken-order-skipped-2'], 'after-measure': ['x-broken-after-measure-1', 'x-broken-after-measure-2'], 'cal-after': ['x-broken-cal-after-1', 'x-broken-cal-after-2'], other: ['x-broken-other'] },
  // A chain too busy for the whole count is too busy for the probe's recording first, and the probe's counts go wrong
  // only with the whole count's (review C1): those two variants keep a line that is true, never one of their own.
  'last-night-late': { one: ['x-late-1', 'x-late-2'], two: ['x-late-two-1', 'x-late-two-2'], load: ['x-load-1', 'x-load-2'] },
  'tonight-wrong': { counts: ['h-tonight-1'], heat: ['x-tonight-heat'], laser: ['x-tonight-laser'] },
  'no-heat-matched': { _: ['x-noheat-1', 'x-noheat-2'] },
  'too-few-matched': { few: ['x-few-1', 'x-few-2'], stall: ['x-few-stall'] },
  'not-keeping-up': { load: ['x-load-1', 'x-load-2'], laser: ['x-load-laser', 'x-load-2'] },
  'over-the-clock': { _: ['x-clock-other'] },
});
/** Crew lines that follow a reaction in every goal: Sophia on heat that seems to warm (review A2). */
const CREW_AFTER = Object.freeze({ 'tonight-wrong/heat': ['s-drift'] });
const HOLD_LINES = Object.freeze({ 'second-processor': 'x-hold-second', 'laser-uncalibrated': 'x-hold-uncal', 'match-after-count': 'x-hold-after-count', 'shared-store': 'x-hold-store', 'one-processor': 'x-hold-one' });
const REFUSED_LINES = Object.freeze({ raw: ['x-refused-raw-1', 'x-refused-raw-2'], copy: ['x-refused-copy'], sample: ['x-refused-sample'], port: ['x-refused-port'], other: ['x-refused-other'], loop: ['x-refused-other'] });
/** How many replays of one kind in a row before the hint key offers its third step (not in goal 3). */
const STUCK_REPLAYS = 3;

const SOURCES_FOR = goal => (goal >= 3 || ['laser-built', 'done'].includes(goal) ? ['camera', 'heat', 'laser'] : ['camera', 'heat']);
const judged = new Map();
/** The judged replay of `design` with the given sources and Kite's minutes, once per design. */
function judgeOnce(design, sources, minutes) {
  const key = JSON.stringify([design, sources, minutes]);
  if (!judged.has(key)) judged.set(key, judge(design, { sources, minutes, limits: { ...SCENARIO_MEASURES, longestWaitMs: 500 } }));
  return judged.get(key);
}

/** The style of the heat branch: 'store', 'general' (it has its Unpack) or 'copies'. */
function styleOf(design) {
  if (design.nodes.some(node => node.filter === 'store')) return 'store';
  const heat = branchNodes(design).heat ?? [];
  return heat.some(node => node.filter.startsWith('unpack')) ? 'general' : 'copies';
}

/**
 * The phase's state after `events`, starting from `start`, the chain as the student left it in Understand. Returns
 * the goal (1, 2, 3, or 'done'), the design on the stage, what Kite has built and spent, the last replay's judged
 * result and whether the design changed since, the clock, and the offers on the board.
 */
export function designState(events, { start = boardDesign({ optical: 'legacy' }) } = {}) {
  const stack = [start];
  const startUnfixed = sameDesign(start, asFound());
  // The designs taken back by Undo, for Redo; a new edit forgets them.
  const undone = [];
  let goal = 1, built = start, spent = 0, last = null, lastIndex = -1, changedSince = false;
  let heatShown = false, laserAsked = false, malikCalled = false, malikAnswered = false, late = false, finished = false;
  let sawOverload = false;
  let generalDeclined = false;
  let storeOffer = 'none', storeAnswer = null, buildOffered = null, sameKindRun = 0, firstEdit = false, joinSaid = false;
  // The goal in which the student turned down building: later replays in it read the table without the question.
  let declinedIn = null;
  const opened = new Set(), hintsTaken = [], costs = [];
  let lastRefusal = null, estimate = null;
  const current = () => stack.at(-1);
  let refusalBefore = null;
  events.forEach((event, index) => {
    refusalBefore = lastRefusal;
    // A refusal stays the student's situation through the hints that follow it, until the next edit, undo or replay.
    if (['edit', 'undo', 'redo', 'replay'].includes(event.kind) || (event.kind === 'hint' && event.strength === 'change')) lastRefusal = null;
    if (event.kind === 'opened') opened.add(event.what);
    // Connect pressed on a box no other box can take a pipe from: the student's situation is a full port, as a refused
    // pipe into one is (the stage says so in its bar before a box is chosen).
    else if (event.kind === 'connect-none') lastRefusal = { edit: { op: 'connect', from: event.from }, refused: { kind: 'port', reason: REFUSAL_PHRASES.portsTaken } };
    else if (event.kind === 'edit' || (event.kind === 'hint' && event.strength === 'change')) {
      // An edit event may carry several edits made as one (the Studio's "host" of a folded branch): one undo step.
      const edits = event.kind === 'edit' ? event.edits ?? [event.edit] : hintChange(stateSoFar()).edits ?? [];
      if (event.kind === 'hint') hintsTaken.push({ strength: 'change', at: index });
      let design = current(), added = null;
      for (const step of edits) {
        // '$new' names the box the edit before added (a hint's change adds a box, then connects to it).
        const edit = Object.fromEntries(Object.entries(step).map(([key, value]) => [key, value === '$new' ? added : value]));
        const result = applyEdit(design, edit);
        if (result.refused) { lastRefusal = { edit, refused: result.refused }; break; }
        added = result.design.nodes.find(node => !design.nodes.some(old => old.id === node.id))?.id ?? added;
        design = result.design;
      }
      if (!lastRefusal && edits.length) {
        stack.push(design); undone.length = 0; changedSince = true; firstEdit = true;
        if (!malikCalled && design.nodes.some(node => node.processor === 2)) malikCalled = index;
      }
    } else if (event.kind === 'undo') { if (stack.length > 1) { undone.push(stack.pop()); changedSince = true; } }
    else if (event.kind === 'redo') { if (undone.length) { stack.push(undone.pop()); changedSince = true; } }
    else if (event.kind === 'hint') hintsTaken.push({ strength: event.strength, at: index });
    else if (event.kind === 'replay') {
      const judged = judgeAt(current());
      // A student who skipped Understand starts from the chain as found and never saw it fixed: the order is not
      // "kept" and nothing happens "again" (variant `order-unfixed`).
      const next = judged.kind === 'last-night-broken' && judged.variant === 'order' && startUnfixed ? { ...judged, variant: 'order-unfixed' } : judged;
      sameKindRun = last && last.kind === next.kind ? sameKindRun + 1 : 1;
      if (next.kind === 'not-keeping-up') sawOverload = true;
      last = next; lastIndex = index; changedSince = false;
      if (goal === 1 && last.goals.heat) goal = 2;
      buildOffered = buildable(last);
    } else if (event.kind === 'build' && buildOffered) {
      const cost = clockFor(current(), { built, spent });
      costs.push(cost.designMinutes);
      if (goal === 2) { estimate = cost.nextWritten ?? null; spent += cost.designMinutes; built = current(); goal = 'heat-built'; }
      else if (goal === 3) { late = event.how === 'late'; spent += cost.designMinutes; built = current(); goal = 'laser-built'; }
      buildOffered = null;
    // Turned down, the offer stands while the design does: "Build it" stays one press away (play-through 5, item 3).
    } else if (event.kind === 'not-yet') declinedIn = goal;
    else if (event.kind === 'show-sophia') {
      if (goal === 'heat-built') { heatShown = true; goal = 'laser-intro'; }
      else if (goal === 'laser-built') { goal = 'done'; finished = true; }
    } else if (event.kind === 'ask' && event.id === 'd-g3-q' && goal === 'laser-intro') { laserAsked = true; goal = 3; }
    else if (event.kind === 'ask' && ['k-malik-a', 'k-malik-b'].includes(event.id) && malikCalled !== false) malikAnswered = true;
    else if (event.kind === 'store-offer') storeOffer = event.accept ? 'accepted' : 'declined';
    else if (event.kind === 'store-predicted') { storeAnswer = event.answer; storeOffer = 'shown'; }
    else if (event.kind === 'general-declined') generalDeclined = true;
    if (late && goal === 'laser-built') { goal = 'done'; finished = true; }
  });
  function judgeAt(design) {
    const minutes = typeof goal === 'number' && goal >= 3 ? spent + minutesFor(built, design).minutes : minutesFor(built, design).minutes;
    return judgeOnce(design, SOURCES_FOR(goal === 'laser-intro' ? 2 : goal), minutes);
  }
  function stateSoFar() {
    return { goal, design: current(), built, spent, last, changedSince, lastRefusal: refusalBefore, buildOffered,
      clock: clockFor(current(), { built, spent }), sources: SOURCES_FOR(goal === 'laser-intro' ? 2 : goal) };
  }
  function buildable(result) {
    if (goal === 2 && result.kind === 'holds') return { goal: 2, green: changingHolds(clockFor(current(), { built, spent })) };
    if (goal === 3 && result.goals.laser && result.kind === 'holds') return { goal: 3, late: false };
    if (goal === 3 && result.kind === 'over-the-clock' && result.goals.laser) return { goal: 3, late: true };
    return null;
  }
  const design = current();
  const clock = clockFor(design, { built, spent });
  return {
    goal, design, built, spent, costs, clock, last, lastIndex, changedSince, lastRefusal, buildOffered, buildDeclined: declinedIn === goal, late, finished, estimate,
    heatShown, laserAsked, sawOverload, malikCalled: malikCalled !== false, malikAnswered, storeOffer, storeAnswer, opened, firstEdit, joinSaid,
    sameKindRun, hintsTaken, canUndo: stack.length > 1, sources: SOURCES_FOR(goal === 'laser-intro' ? 2 : goal),
    generalDeclined, intros: introsSaid(events),
    offers: { general: !generalDeclined && generalOffered(design), changeHint: typeof goal === 'number' && goal < 3 && sameKindRun >= STUCK_REPLAYS && last?.kind !== 'holds', runsOn: goal === 3 || ['laser-built', 'done'].includes(goal) },
  };
}

/** The changing-it cell: heat and one more instrument within Kite's seventy minutes (review A1). */
const changingHolds = clock => clock.designMinutes + (clock.nextEstimate ?? Infinity) <= DAWN_MINUTES;

const ACTS = Object.freeze({
  edit: { kind: 'edit' },
  build: { kind: 'build', labels: ['Build it', 'Not yet'] },
  buildRed: { kind: 'build', how: 'as-is', labels: ['Build it as it is', 'Change it first'] },
  buildLaser: { kind: 'build', labels: ['Build it'] },
  buildOrChange: { kind: 'build', labels: ['Build it', 'Change it first'] },
  generalOffer: { kind: 'general-offer', labels: ['Switch the rest', 'I’ll do it myself'] },
  buildLate: { kind: 'build', how: 'late', labels: ['Build it late', 'Change it first'] },
  showSophia: { kind: 'show-sophia', label: 'Show Sophia the probe’s lines' },
  askLaser: { kind: 'ask', ask: ['d-g3-q'] },
  askMalik: { kind: 'ask', ask: ['k-malik-a'] },
  askMalikFree: { kind: 'ask', ask: ['k-malik-b'] },
  storeOffer: { kind: 'store-offer', labels: ['Replay it', 'No, go on'] },
  storePredict: { kind: 'store-predicted', keys: PREDICTIONS['q-store'] },
  finish: { kind: 'next-phase', label: 'On to the review' },
  pressHeat: { kind: 'press-heat' },
  readTable: { kind: 'look-table', label: 'Read the table', event: { kind: 'opened', what: 'table' } },
  callMara: { kind: 'call-mara', label: 'Take Mara’s call', event: { kind: 'opened', what: 'mara-laser' } },
});

/** The values every line of this phase can need: the last replay's, the clock's, and the phase's own. */
function valuesOf(state, result = state.last) {
  const clock = state.clock;
  return { ...(result?.values ?? {}), ...clock, msLaser: result?.values.ms_laser, msGeneral: 12, msLegacy: 5.75,
    designMinutes: clock.designMinutes, minutesLeft: clock.minutesLeft, leftAfter: clock.leftAfter, nextEstimate: clock.nextEstimate };
}

/** What is said when the phase opens: the tools, the first goal, then the column. */
// A student who reached Design without Mara's answer about the format hears the renaming first (it is said in
// Requirements once she has answered, new-instrument-board-requirements.mjs).
export const designOpening = ({ renamed = true } = {}) => [block(saidAll([...(renamed ? [] : ['k-rename', 'k-rename-2']), 'd-open-heat']), ACTS.pressHeat)];

/** Kite's and the crew's reply to the last of `events`, as blocks. */
export function designLinesAfter(events, options = {}) {
  if (!events.length) return pagedAll(designOpening(options));
  const before = designState(events.slice(0, -1), options);
  const state = designState(events, options);
  return pagedAll(reply(events.at(-1), before, state, events, options));
}

function reply(event, before, state, events, options) {
  switch (event.kind) {
    case 'opened': return openedReply(event, before, state, options);
    case 'edit': return editReply(before, state, event);
    // Undo and Redo are answered, as every act is (round 3, B7); a refusal of the stage's own is said once, by Kite.
    case 'undo': return before.canUndo ? [block([said('x-undone')], ACTS.edit)] : [];
    case 'redo': return state.design !== before.design ? [block([said('x-redone')], ACTS.edit)] : [];
    case 'studio-refused': return [block([said('x-refused-fixed', { reason: studioRefusalPhrase(event.code) })], ACTS.edit)];
    // The stage's bar says no box can take the pipe; Kite says what a second stream needs, where nothing on the stage can.
    case 'connect-none': return joinWanted(before.design) ? [block([said('x-two-ports')], ACTS.edit)] : [];
    case 'replay': return replayReply(before, state);
    case 'hint': return hintReply(event, before, state, options);
    case 'build': return buildReply(before, state);
    case 'not-yet': return [block([said('d-change-first')], ACTS.edit)];
    case 'general-declined': return [block([said('d-change-first')], ACTS.edit)];
    case 'show-sophia': {
      if (before.goal === 'heat-built') return [block([said('d-sophia-heat')], ACTS.callMara)];
      // The exact movement is on the report, which the line turns the deck to; a crew line carries no value.
      if (before.goal === 'laser-built') return [block([said('d-sophia-laser')], ACTS.finish)];
      return [];
    }
    case 'ask': {
      if (event.id === 'd-g3-q' && before.goal === 'laser-intro') return [block(saidAll(['d-g3-q', 'd-g3-sophia', 'd-g3-kite-1']), ACTS.edit)];
      if (event.id === 'k-malik-a' && before.malikCalled && !before.malikAnswered) return [block(saidAll(['k-malik-a', 'k-malik-ok', 'd-after-malik']), ACTS.edit)];
      if (event.id === 'k-malik-b' && before.malikCalled && !before.malikAnswered) return [block(saidAll(['k-malik-b', 'k-malik-ok-b', 'd-after-malik']), ACTS.edit)];
      return [];
    }
    case 'store-offer': return event.accept ? [block([said('q-store')], ACTS.storePredict)] : [block([], ACTS.buildLaser)];
    case 'store-predicted': {
      const twice = storeTwice(state.design);
      // The doubled counts are on the report now (the deck); the student may build, or change the design first.
      return [{ ...block([said('x-store-shown', { doubledFirst: twice.second[0] })], ACTS.buildOrChange), deck: 'report' }];
    }
    default: return [];
  }
}

function openedReply(event, before, state, { heardSee = true } = {}) {
  if (before.opened.has(event.what)) return [];
  // Steps 3 to 8: the sources and the sink (their marks come on), the fold, the first goal, then Filters.
  // The first goal points back to Sophia's answer where it stands on the Facts page, else says it whole.
  if (event.what === 'heat') return [block(saidAll(['d-sources', 'd-sink', 'd-fold', heardSee ? 'd-g1-1-back' : 'd-g1-1', 'd-g1-primes', 'd-g1-2', 'd-open-2']), ACTS.edit)];
  if (event.what === 'table' && state.goal === 2 && state.last) return goalTwoReaction(state, valuesOf(state));
  if (event.what === 'mara-laser' && state.goal === 'laser-intro') return [block(saidAll(['d-g3-mara-1', 'd-g3-mara-2']), ACTS.askLaser)];
  const intro = { match: 'd-match', store: 'd-store' }[event.what];
  if (intro && !before.intros.has(intro)) return [block(saidAll(INTRO_OF(event.what)), ACTS.edit)];
  return [];
}

/**
 * After an edit: what the student touched for the first time explained (Match, the store, copies, Unpack and the general
 * filters), whether the edit was refused or not; then the refusal's line, or one short line saying what changed; Kite's
 * clock after the first; Report's change the first time a stream joins; the store taking Count's place; the offer to
 * switch the other branches once one is generalised by hand; Malik.
 */
function editReply(before, state, event) {
  const lines = introsFor(event, before).map(id => said(id));
  if (state.lastRefusal) {
    const r = state.lastRefusal.refused;
    return [block([...lines, ...saidAll(refusalLineIds(state.lastRefusal.edit, r, before.design), refusalValues(r))], ACTS.edit)];
  }
  const changed = changeLine(event.edit ?? event.edits?.[0], before.design, state.design);
  if (changed) lines.push(changed);
  if (!before.firstEdit) lines.push(...saidAll(['d-clock', 'd-clock-2']));
  const joins = design => design.nodes.some(node => (node.filter === 'match' && node.in.length === 2) || (node.filter === 'store' && node.in.length > 1));
  if (!joins(before.design) && joins(state.design) && !reportChangedBefore(before)) lines.push(said('d-report-change'));
  const has = (design, filter) => design.nodes.some(node => node.filter === filter);
  if (has(before.design, 'count') && !has(state.design, 'count') && has(state.design, 'store')) lines.push(said('x-store-replaces'));
  // The student's answer is the one that is true: the laser could not keep up on one processor, or it could.
  if (state.malikCalled && !before.malikCalled) return [block([...lines, said('k-malik-call')], state.sawOverload ? ACTS.askMalik : ACTS.askMalikFree)];
  if (state.offers.general && !before.offers.general) return [block([...lines, said('d-general-offer')], ACTS.generalOffer)];
  return [block(lines, ACTS.edit)];
}

/** The first touch of a kind of filter, and the line that explains it, said once whatever happened before. */
// The list's two ways (copies or general filters) are said with the first filter taken from it, whatever it is.
const PALETTE = ['d-palette-1', 'd-palette-1b', 'd-palette-2'];
// A first filter taken from the general ones leaves out "I'd copy": the student has chosen already (play-through 5, item 26).
const INTRO_OF = filter => (filter === 'match' ? ['d-match', 'd-match-2'] : filter === 'store' ? ['d-store']
  : /^unpack/.test(filter) || /^(drop|calibrate|measure)$/.test(filter) ? PALETTE.slice(0, 2)
    : /^(drop|calibrate|measure)[BC]$/.test(filter) ? PALETTE : []);
function introsFor(event, before) {
  const filter = (event.edit ?? event.edits?.[0])?.filter ?? (event.edit?.op === 'general' ? 'unpackA' : null);
  return filter ? INTRO_OF(filter).filter(id => !before.intros.has(id)) : [];
}
/** The intros said by `events`: every filter added or tried, and Match or the store opened. */
function introsSaid(events) {
  const said = new Set();
  for (const event of events) {
    if (event.kind === 'opened' && ['match', 'store'].includes(event.what)) for (const id of INTRO_OF(event.what)) said.add(id);
    for (const id of event.kind === 'edit' ? introsFor(event, { intros: said }) : []) said.add(id);
    if (event.kind === 'hint') said.add('h-intro');
  }
  return said;
}

/** One short line saying what an accepted edit changed. */
function changeLine(edit, before, after) {
  if (!edit) return null;
  const job = (design, ref) => (isSource(ref) ? capital(SOURCE_WORDS[ref]) : FILTERS[design.nodes.find(node => node.id === ref)?.filter]?.job);
  switch (edit.op) {
    case 'add': {
      const added = after.nodes.find(node => !before.nodes.some(old => old.id === node.id));
      return added ? said('x-edit-added', { filter: FILTERS[added.filter].job }) : null;
    }
    case 'remove': return job(before, edit.node) ? said('x-edit-removed', { filter: job(before, edit.node) }) : null;
    case 'move': return job(after, edit.node) ? said('x-edit-moved', { filter: job(after, edit.node) }) : null;
    case 'connect': return said('x-edit-connected', { from: job(after, edit.from), filter: job(after, edit.to) });
    case 'disconnect': return said('x-edit-disconnected', { from: job(before, edit.from), filter: job(before, edit.to) });
    case 'window': return said('x-edit-window', { window: edit.ms });
    case 'runs-on': return said('x-edit-runs-on', { filter: job(after, edit.node), processor: edit.processor === 2 ? 'two' : 'one' });
    case 'general': return said('x-edit-general');
    default: return null;
  }
}
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

/** Whether one branch has been generalised by hand (its Unpack and a general filter) while another still reads raw. */
export function generalOffered(design) {
  const branches = Object.values(branchNodes(design));
  const general = nodes => nodes.some(node => /^unpack/.test(node.filter)) && nodes.some(node => ['drop', 'calibrate', 'measure'].includes(node.filter));
  const raw = nodes => nodes.some(node => /^(drop|calibrate|measure)(A|B|C)$/.test(node.filter));
  return branches.some(general) && branches.some(raw);
}

/** The values a refusal's line names: the filter, what the pipe carries, its format, what feeds a full port, or the phrase. */
/**
 * Kite's lines for a refused edit, chosen from the edit the student made: a port already fed; a box taken out, after
 * which another cannot read what reaches it; a pipe joined to a port of another kind; a box placed (added or moved)
 * that cannot read its own input, by the kind of mismatch; or a box placed that the box after it cannot read. Any
 * other refusal is one fixed phrase.
 */
export function refusalLineIds(edit, refused, before) {
  // A pipe into a box whose one input is taken: what a second stream needs instead, unless a join on the stage has room.
  if (refused.kind === 'port') return [...REFUSED_LINES.port, ...(joinWanted(before) ? ['x-two-ports'] : [])];
  if (!refused.carries) return ['x-refused-fixed'];
  if (edit.op === 'remove') return ['x-refused-remove'];
  if (edit.op === 'connect') return ['x-refused-connect'];
  const placed = edit.op === 'move' ? edit.node : edit.op === 'add' && !before.nodes.some(node => node.id === refused.node) ? refused.node : null;
  if (placed !== refused.node) return ['x-refused-next'];
  // A Measure where each item is one number already: nothing to measure, and what to do instead (play-through 5, item 4).
  const stage = Object.values(FILTERS).find(filter => filter.job === refused.filter)?.stage;
  if (refused.kind === 'other' && stage === 'measure' && refused.carries === 'sample') return ['x-refused-number'];
  return REFUSED_LINES[refused.kind] ?? REFUSED_LINES.other;
}

export const refusalValues = r => ({ filter: r.filter, format: r.format, uses: r.uses, carries: KIND_WORDS[r.carries], reason: r.reason.replace(/\.$/, '') });
const reportChangedBefore = state => state.built.nodes.some(node => node.filter === 'match' || node.filter === 'store');

/** Kite's reaction to a replay: by kind, from what the student probably meant; in goal 3 only its first line. */
function replayReply(before, state) {
  const result = state.last;
  const values = valuesOf(state);
  // Goal 1 met: the goal, the second goal's opening, then the reaction to the same replay in goal 2's terms.
  // Goal one met: the goal and the second goal's words; the table, read, gives the same replay's reaction in goal 2's terms.
  if (before.goal === 1 && state.goal === 2) {
    const [first, ...rest] = goalTwoReaction(state, values);
    return [{ ...first, lines: [...saidAll(['x-g1-done', 'd-g2-1']), ...first.lines], deck: 'table' }, ...rest];
  }
  if (state.goal === 2) return goalTwoReaction(state, values);
  if (state.goal === 3) return goalThreeReaction(state, values);
  return withLamps(before, reactionTo(result, values, { short: false }));
}

/**
 * The first replay of Design: the Scenarios page and the two lamps it lights, and the deck's page that adds up Kite's
 * minutes, said after the reaction: each when it first has something to show (pedagogy review, finding 5).
 */
const withLamps = (before, blocks) => (before.last || !blocks.length ? blocks
  : [...blocks.slice(0, -1), { ...blocks.at(-1), lines: [...blocks.at(-1).lines, ...saidAll(['d-lamps', 'd-minutes'])] }]);

function reactionTo(result, values, { short }) {
  const variants = REACTIONS[result.kind];
  if (!variants) return [block([], ACTS.edit)];
  const ids = variants[result.variant] ?? variants._ ?? Object.values(variants)[0];
  const kite = short ? ids.slice(0, 1) : ids;
  const crew = CREW_AFTER[`${result.kind}/${result.variant}`] ?? [];
  return [block(saidAll([...kite, ...crew], values), ACTS.edit)];
}

function goalTwoReaction(state, values) {
  const result = state.last;
  if (result.kind !== 'holds') return reactionTo(result, values, { short: false });
  const style = styleOf(state.design);
  // "Nothing that works is touched" holds only while the optical branch keeps its old filters (review C3).
  const untouched = !state.design.nodes.some(node => node.filter === 'unpackA');
  const green = state.buildOffered?.green;
  // Red: the copies' cost alone is said, so the question to build stays within the forty words.
  // The store's line names an Unpack only for a heat branch that has one.
  const unpacked = (branchNodes(state.design).heat ?? []).some(node => /^unpack/.test(node.filter));
  const cell = style === 'copies' ? [...(untouched && green ? ['x-g2-copy-1'] : []), 'x-g2-copy-2'] : style === 'store' ? [unpacked ? 'x-g2-store' : 'x-g2-store-copies'] : ['x-g2-general'];
  // Turned down once in this goal: the reading again, and "Build it" waits among the design controls.
  if (state.buildDeclined) return [block([...saidAll(cell, values), ...heatRisks(state.design, values)], ACTS.edit)];
  return [block([...saidAll(cell, values), ...heatRisks(state.design, values), said(green ? 'd-build-ask' : 'd-build-ask-red')], green ? ACTS.build : ACTS.buildRed)];
}

function goalThreeReaction(state, values) {
  const result = state.last;
  if (result.kind === 'over-the-clock' && result.goals.laser) return [block([said('x-clock-other', values)], ACTS.buildLate)];
  if (result.kind !== 'holds' || !result.goals.laser) return reactionTo(result, values, { short: true });
  // The laser on the spare is said so whatever else the design gives up (review C3: copies there are uncalibrated too).
  const onSpare = (branchNodes(state.design).laser ?? []).some(node => node.processor === 2);
  const lines = [said(onSpare ? HOLD_LINES['second-processor'] : HOLD_LINES[result.family], values), ...heatRisks(state.design, values, { once: true })];
  if (fewerThanEstimated(state)) lines.push(said('x-estimate-fewer'));
  if (result.family === 'shared-store' && state.storeOffer === 'none') return [block([...lines, said('x-store-offer')], ACTS.storeOffer)];
  return [block(lines, ACTS.buildLaser)];
}

/** The order fault of Understand, met again on the heat branch: Calibrate before Drop damaged. Named, and kept as a risk. */
export function hasHeatOrderRisk(design) {
  const stages = (branchNodes(design).heat ?? []).map(node => FILTERS[node.filter].stage);
  return stages.includes('drop') && stages.indexOf('calibrate') >= 0 && stages.indexOf('calibrate') < stages.indexOf('drop');
}
/**
 * The risks of the heat branch, said in the reaction before "Build it": the order fault of Understand again, or no
 * Drop damaged at all, with the damaged frames that reached the report (pedagogy review, finding 3: the cheapest
 * passing design repeated Understand's fault and Kite only praised it).
 */
// `once`: the warning about no Drop damaged was said before heat was built (goal 2); the laser's reaction leaves it out.
const heatRisks = (design, values, { once = false } = {}) => {
  const stages = (branchNodes(design).heat ?? []).map(node => FILTERS[node.filter].stage);
  if (hasHeatOrderRisk(design)) return [said('x-heat-order-risk')];
  return !once && stages.length && !stages.includes('drop') && values.damagedIn > 0 ? [said('x-heat-nodrop', values)] : [];
};

/** Whether the laser needed fewer new copies than Kite's estimate when heat was built (review A1). */
function fewerThanEstimated(state) {
  if (!state.estimate) return false;
  // Copies only: an Unpack C is not a copy, and a laser built that way is not "two copies" (review C3).
  const copy = filter => /^(drop|calibrate|measure)C$/.test(filter);
  const written = minutesFor(state.built, state.design).written;
  const estimated = state.estimate.filter(copy);
  if (written.some(filter => !copy(filter))) return false;
  return written.filter(copy).length > 0 && written.filter(copy).length < estimated.length;
}

function buildReply(before, state) {
  if (!before.buildOffered) return [];
  const values = valuesOf(state);
  if (before.buildOffered.goal === 2) {
    const lines = [said('d-built', values), ...(before.buildOffered.green ? [] : [said('d-built-red-mara')])];
    return [block(lines, ACTS.showSophia)];
  }
  if (before.buildOffered.late) return [block(saidAll(['x-clock-captain', 'x-clock-sophia']), ACTS.finish)];
  return [block([said('d-g3-built', values)], { ...ACTS.showSophia, label: 'Show Sophia the laser’s lines' })];
}

// ---------------------------------------------------------------- Hints

const HINTS = Object.freeze({
  'open-port': ['h-open-1', 'h-open-2', 'h-open-3'],
  'open-port/join': ['h-port-1', 'h-port-2', 'h-port-3'],
  'filter-missing': ['h-miss-1', 'h-miss-2', 'h-miss-3'],
  'filter-twice': ['h-twice-1', 'h-twice-2', 'h-twice-3'],
  'last-night-broken': ['h-broken-1', 'h-broken-2', 'h-broken-3'],
  'last-night-late': ['h-late-1', 'h-late-2', 'h-late-3'],
  'tonight-wrong': ['h-tonight-1', 'h-tonight-2', 'h-tonight-3'],
  'tonight-wrong/laser': ['h-tonight-1', 'h-tonight-2-laser', 'h-tonight-3-laser'],
  'no-heat-matched': ['h-noheat-1', 'h-noheat-2', 'h-noheat-3'],
  'too-few-matched': ['h-few-1', 'h-few-2', 'h-few-3'],
  'not-keeping-up': ['h-load-1', 'h-load-2', 'h-load-3'],
  'over-the-clock': ['h-clock-1', 'h-clock-2', 'h-clock-3'],
  'changing-red': ['h-change-1', 'h-change-2', 'h-change-3'],
  none: ['h-none-1', 'h-none-2', 'h-none-3'],
  'refused/raw': ['h-ref-1', 'h-ref-2', 'h-ref-3'],
  'refused/port': ['h-port-1', 'h-port-2', 'h-port-3'],
  'refused/swap': ['h-swap-1', 'h-swap-2', 'h-swap-3'],
  refused: ['h-ref-1', 'h-ref-2', 'h-ref-3-other'],
});
const STRENGTHS = Object.freeze(['look', 'measure', 'change']);

/**
 * A refusal met on the way from copies to general filters: common frames would reach a copy, which reads one raw
 * format only (Unpack put in front of the copies). Nothing added mends it; the copies have to go first (play-through 3,
 * item 7: the hints said only "put a filter there", and the way out was said nowhere).
 */
const swapsCopies = refused => refused.carries === 'frame' && (refused.takes ?? []).some(kind => kind in COPIED_FORMATS);
/** The raw formats of the copies (the optical camera's A filters are the chain's own, not copies), with their camera. */
const COPIED_FORMATS = Object.freeze({ B: 'heat', C: 'laser' });

/** Which hint the student's situation calls for: after a refused edit, before any replay, since a change, or the last replay's. */
function hintKind(state) {
  if (state.lastRefusal && swapsCopies(state.lastRefusal.refused)) return 'refused/swap';
  if (state.lastRefusal) return ['raw', 'port'].includes(state.lastRefusal.refused.kind) ? `refused/${state.lastRefusal.refused.kind}` : 'refused';
  if (!state.last) return 'none';
  if (state.changedSince) return 'not-replayed';
  const { kind, variant } = state.last;
  // Changing it is read from the clock, as the table beside the hints reads it (play-through 5, item 2).
  if (kind === 'holds' && state.goal === 2 && !changingHolds(state.clock)) return 'changing-red';
  if (kind === 'holds') return 'holds';
  if (kind === 'tonight-wrong' && variant === 'laser') return 'tonight-wrong/laser';
  if (kind === 'open-port' && variant === 'join') return 'open-port/join';
  return kind;
}

/**
 * The hint at `strength` for the state after `events`: { line, kind, changes } where `changes` says whether its third
 * step changes the design (the 'change' event then applies hintChange's edits). In goal 3 the first step is the
 * reaction's own second line where it has one (script: "the second line moves to the hint key").
 */
export function hintFor(events, strength, options = {}) {
  return hintFrom(designState(events, options), strength);
}
function hintFrom(state, strength) {
  const kind = hintKind(state);
  const values = { ...valuesOf(state), ...(strength === 'change' || kind === 'refused/swap' ? hintChange(state).values : {}) };
  if (kind === 'not-replayed') return { kind, line: said('x-not-replayed') };
  if (kind === 'holds') {
    const heat = branchNodes(state.design).heat ?? [];
    const noDrop = heat.length && !heat.some(node => FILTERS[node.filter].stage === 'drop');
    const next = state.goal === 2 && state.buildOffered ? 'd-build-ask' : HOLD_LINES[state.last.family] && state.goal === 3 ? HOLD_LINES[state.last.family] : 'x-g1-done';
    return { kind, line: said(noDrop ? 'h-drop-heat' : next, values) };
  }
  const ids = HINTS[kind] ?? HINTS.none;
  if (state.goal === 3 && strength === 'look' && state.last && kind === hintKind(state)) {
    const second = (REACTIONS[state.last.kind]?.[state.last.variant] ?? REACTIONS[state.last.kind]?._ ?? [])[1];
    if (second) return { kind, line: said(second, values) };
  }
  const hasLaser = state.design.nodes.some(node => node.filter === 'match' && node.params?.name === 'laser');
  const id = kind === 'open-port' && strength === 'change' && values.source ? 'h-open-3-source'
    : kind === 'last-night-late' && strength === 'change' && !hasLaser ? 'h-late-3-heat'
    : kind === 'last-night-late' && strength === 'measure' && !hasLaser ? 'h-late-2-heat'
    : kind === 'last-night-broken' && strength === 'look' && state.last.variant === 'cal-after' ? 'h-broken-1-cal'
    : kind === 'filter-missing' && strength === 'measure' && state.last.values.branch === 'optical' ? 'h-miss-2-optical'
    : kind === 'over-the-clock' && strength === 'change' && values.lighterMinutes !== undefined ? 'h-clock-3-cal' : ids[STRENGTHS.indexOf(strength)];
  const line = said(id, values);
  return { kind, line, changes: strength === 'change' && Boolean(hintChange(state).edits?.length) };
}

function hintReply(event, before, state) {
  // The change step was applied by designState; its line is the one the state before it called for.
  const hint = hintFrom(before, event.strength);
  // The first hint says how hints work: three steps, the last one a change Kite makes.
  // A Match the change put in is introduced as one the student adds is: its window comes up at the next replay.
  const hasMatch = design => design.nodes.some(node => node.filter === 'match');
  const matchIntro = !hasMatch(before.design) && hasMatch(state.design) && !before.intros.has('d-match') ? saidAll(['d-match', 'd-match-2']) : [];
  return [block([...(before.intros.has('h-intro') ? [] : [said('h-intro')]), hint.line, ...matchIntro], ACTS.edit)];
}

/**
 * The third step's change for `state`: the edits Kite makes and the values his line names. Where the choice is the
 * student's (not keeping up, over the clock, changing it red), there is no change, only what each way costs.
 */
export function hintChange(state) {
  const kind = hintKind(state);
  const design = state.design;
  const general = design.nodes.some(node => node.filter === 'unpackA');
  const heatNodes = branchNodes(design).heat ?? [];
  switch (kind) {
    case 'refused/raw': {
      const { edit, refused } = state.lastRefusal;
      const unpack = `unpack${refused.format}`;
      if (edit.op !== 'add' || !edit.after) return { values: { unpack: FILTERS[unpack].job, filter: refused.filter, format: refused.format } };
      return { edits: [{ op: 'add', filter: unpack, after: edit.after }, { ...edit, after: '$new' }], values: { unpack: FILTERS[unpack].job, filter: refused.filter, format: refused.format } };
    }
    case 'refused/port': {
      const { edit } = state.lastRefusal;
      const free = design.nodes.find(n => n.filter === 'match' && n.in.length < 2);
      if (design.nodes.some(n => n.filter === 'match' && n.in.includes(edit.from))) return { values: { from: nameOf(design, edit.from) } };
      if (free) return { edits: [{ op: 'connect', from: edit.from, to: free.id }], values: { from: nameOf(design, edit.from) } };
      return { edits: [{ op: 'add', filter: 'match', after: 'detect' }, { op: 'connect', from: edit.from, to: '$new' }], values: { from: nameOf(design, edit.from) } };
    }
    // The swap stays the student's: Kite names the way, the copies' format and the Unpack that comes after the camera.
    case 'refused/swap': {
      const format = state.lastRefusal.refused.takes.find(kind => kind in COPIED_FORMATS);
      return { values: { format, unpack: FILTERS[`unpack${format}`].job, source: SOURCE_WORDS[COPIED_FORMATS[format]] } };
    }
    // What the pipe there carries is what the filter that fits takes.
    case 'refused': return { values: { kind: KIND_WORDS[state.lastRefusal.refused.carries] ?? 'what that pipe carries' } };
    case 'open-port':
    case 'open-port/join': {
      const values = state.last.values;
      const unused = state.sources.find(ref => !design.nodes.some(node => node.in.includes(ref)));
      if (unused) {
        const format = unused === 'heat' ? 'B' : 'C';
        const filter = general ? `unpack${format}` : `measure${format}`;
        return { edits: [{ op: 'add', filter, after: unused }], values: { filter: FILTERS[filter].job, source: SOURCE_WORDS[unused], format } };
      }
      const node = design.nodes.find(n => n.id === values.node);
      if (values.port === 'second input') {
        const end = design.nodes.find(n => !design.nodes.some(m => m.in.includes(n.id)) && !FILTERS[n.filter].sink && n.id !== node.id);
        return { edits: end ? [{ op: 'connect', from: end.id, to: node.id }] : [], values: { from: end ? nameOf(design, end.id) : 'the branch', filter: FILTERS[node.filter].job, port: values.port, kind: 'readings' } };
      }
      const match = design.nodes.find(n => n.filter === 'match' && n.in.length < 2);
      const edits = match ? [{ op: 'connect', from: node.id, to: match.id }] : [{ op: 'add', filter: 'match', after: 'detect' }, { op: 'connect', from: node.id, to: '$new' }];
      return { edits, values: { from: FILTERS[node.filter].job, filter: 'Match', port: 'second input', kind: 'readings' } };
    }
    case 'filter-missing': {
      const { stage, branch } = state.last.values;
      const nodes = branchNodes(design)[branch] ?? [];
      const generalBranch = nodes.some(n => n.filter.startsWith('unpack'));
      const format = branch === 'optical' ? 'A' : branch === 'heat' ? 'B' : 'C';
      const filter = generalBranch ? stage : `${stage}${format}`;
      const source = branch === 'optical' ? 'camera' : branch;
      const cleaning = nodes.filter(n => ['unpack', 'drop', 'calibrate'].includes(FILTERS[n.filter].stage));
      const unpackNode = cleaning.find(n => FILTERS[n.filter].stage === 'unpack');
      const dropNode = cleaning.find(n => FILTERS[n.filter].stage === 'drop');
      const anchor = stage === 'drop' ? (unpackNode?.id ?? source) : stage === 'calibrate' ? (dropNode ?? unpackNode)?.id ?? source : cleaning.at(-1)?.id ?? source;
      return { edits: anchor ? [{ op: 'add', filter, after: anchor }] : [], values: { filter: FILTERS[filter].job, branch, why: WHY_ADDED[stage] } };
    }
    case 'filter-twice': {
      const { stage, branch } = state.last.values;
      const twice = (branchNodes(design)[branch] ?? []).filter(n => FILTERS[n.filter].stage === stage);
      return { edits: twice.length > 1 ? [{ op: 'remove', node: twice.at(-1).id }] : [], values: { filter: FILTERS[twice[0]?.filter]?.job ?? 'it', branch } };
    }
    case 'last-night-broken': return { edits: reorderOptical(design), values: {} };
    // Match's window is the student's number: the third step names what a longer and a shorter wait cost, and sets
    // nothing (pedagogy review, finding 7: it set 600 ms, the best performance lesson, for whoever pressed it).
    case 'last-night-late': return { values: {} };
    case 'tonight-wrong': {
      const unpackB = heatNodes.find(n => n.filter === 'unpackB');
      const filter = unpackB ? 'calibrate' : 'calibrateB';
      const anchor = heatNodes.find(n => FILTERS[n.filter].stage === 'drop')?.id ?? unpackB?.id ?? 'heat';
      return { edits: [{ op: 'add', filter, after: anchor }], values: {} };
    }
    case 'tonight-wrong/laser': {
      const laser = branchNodes(design).laser ?? [];
      const unpackC = laser.find(n => n.filter === 'unpackC');
      const drop = laser.find(n => FILTERS[n.filter].stage === 'drop');
      const head = unpackC?.id ?? 'laser';
      return { edits: [drop ? { op: 'move', node: drop.id, after: head } : { op: 'add', filter: unpackC ? 'drop' : 'dropC', after: head }], values: {} };
    }
    case 'no-heat-matched': return { values: {} };
    case 'too-few-matched': return { values: {} };
    // The laser past dawn: its two prices, as it is and without its Calibrate, where that makes dawn (play-through 5, item 2).
    case 'over-the-clock': {
      const calibrate = (branchNodes(design).laser ?? []).find(n => FILTERS[n.filter].stage === 'calibrate');
      const lighter = calibrate && applyEdit(design, { op: 'remove', node: calibrate.id }).design;
      const clock = lighter && clockFor(lighter, { built: state.built, spent: state.spent });
      return { values: clock && clock.lateMinutes === 0 ? { lateMinutes: state.clock.lateMinutes, lighterMinutes: clock.designMinutes } : {} };
    }
    case 'changing-red': {
      const other = applyEdit(design, { op: 'general' });
      const otherClock = other.design && clockFor(other.design, { built: state.built, spent: state.spent });
      return { values: { otherMinutes: otherClock?.designMinutes ?? state.clock.designMinutes, otherNext: otherClock?.nextEstimate ?? state.clock.nextEstimate } };
    }
    default: return { values: {} };
  }
}

/** The optical branch put in order (Drop damaged, Calibrate, Measure) by giving its boxes their filters in that order. */
function reorderOptical(design) {
  const nodes = (branchNodes(design).optical ?? []).filter(n => ['drop', 'calibrate', 'measure'].includes(FILTERS[n.filter].stage));
  if (nodes.length !== 3) return [];
  const general = nodes.some(n => n.filter === 'drop' || n.filter === 'calibrate' || n.filter === 'measure');
  const order = general ? ['drop', 'calibrate', 'measure'] : ['dropA', 'calibrateA', 'measureA'];
  // Moves, one box at a time: Drop to straight after what feeds the branch, then Calibrate after Drop.
  const byStage = stage => nodes.find(n => FILTERS[n.filter].stage === stage).id;
  const head = nodes[0].in[0];
  return [{ op: 'move', node: byStage('drop'), after: head }, { op: 'move', node: byStage('calibrate'), after: byStage('drop') }].filter(() => order.length);
}

/** What the phase leaves for the review and the record: the design built, its costs, its family and what it gave up. */
export function designResult(events, options = {}) {
  const state = designState(events, options);
  return { state, design: state.built, last: state.last, spent: state.spent, late: state.late, finished: state.finished, style: styleOf(state.built) };
}

export { sameDesign, withNextInstrument };
