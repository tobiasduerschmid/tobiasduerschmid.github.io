/**
 * The student's ledger for Dead Air's phases 2 and 3 (design section 23; the walker is student-ledger.mjs). Each path
 * is a student's play, as data: what they ask, the criterion they build, each design they run, each hint they take.
 * The player below sends those acts through the phase logic (dead-air-board-phases.mjs) and collects, in order, the
 * lines it chooses, so the walk checks the lines the logic really picks, with the numbers the runs really give.
 *
 * - `PHASE_ONE_HOLDS`: what the student holds at the end of phase 1. Phase 1's own ledger
 *   (dead-air-board-ledger.mjs, the board worker's) does not export it yet; the wiring step replaces this list with
 *   that import.
 * - `vocabulary`, `facts`, `findings`: as in student-ledger.mjs, except that `by` may list several lines. On a path
 *   the first of them that the path plays is the moment; a path that plays none must not use the word at all.
 * - `QUESTIONS`: the lines that ask the student something, with the facts each needs.
 * - `UNREACHABLE`: lines no valid design reaches, kept as fallbacks, each with why.
 * - `worthFindingOut`: the one thing each step carries (rule 7).
 */
import { carriedLedger } from '../student-ledger.mjs';
import { boardDesign } from './dead-air-board-design.mjs';
import { goToPhase } from '../board-navigation.mjs';
import { emptyBoardState } from '../board-model.mjs';
import { deadAirBoard } from './dead-air-board.mjs';
import { phaseNote } from './dead-air-board-notes.mjs';
import {
  captainsReading, contrastModel, currentCriterion, debrief, hintFor, inPages, limitsFor, linesAfter, phaseThree, pointedAt, revealsReadiness, runRecord, script, selfCheck,
  talkClosing, crewHistory, recommendation,
} from './dead-air-board-phases.mjs';

export const PHASE_ONE_HOLDS = {
  vocabulary: ['sensor', 'controller', 'fan drive', 'command', 'loop', 'Architecture view', 'Availability view', 'Deployment view', 'run', 'air strip',
    'tick', 'warm spare', 'primary', 'watchdog', 'heartbeat', 'drill', 'yesterday’s drill', 'jump', 'rail', 'rail A', 'rail B', 'breaker',
    'computer', 'reserve computer', 'coast', 'fault', 'failure', 'single point of failure', 'Requirements', 'Design'].map(id => ({ id })),
  facts: [
    { id: 'watchdog-wakes-spare', kind: 'told', by: 'carried', text: 'The watchdog listens for the primary’s heartbeat and wakes the spare when it stops.' },
    { id: 'rail-a-failed-in-jump', kind: 'told', by: 'carried', text: 'During the jump, rail A failed.' },
    { id: 'coast-seen', kind: 'seen', by: 'carried', text: 'After their last command the fans coasted for sixteen ticks, then the air stopped.' },
    { id: 'deployment-read', kind: 'seen', by: 'carried', text: 'The Deployment view shows which computer each part runs on.' },
    { id: 'spof-named', kind: 'told', by: 'carried', text: 'One fault reached both copies: a single point of failure.' },
  ],
};
export const carried = () => carriedLedger([PHASE_ONE_HOLDS]);

// A student who goes straight to Design reads the status note first, and Mara's pins and idea on the deck.
const SKIP_NOTE = 'note-skipped';
const SKIP_PANELS = 'panels-skipped';

/** Words a line may use only from the first of its `by` lines on. */
export const vocabulary = [
  { id: 'technical-constraint', pattern: /\btechnical constraints?\b/i, by: ['sort-intro'] },
  { id: 'requirement', pattern: /\brequirements?\b/, by: ['sort-requirement-1'] },
  { id: 'functional-requirement', pattern: /\bfunctional requirements?\b/i, by: ['sort-requirement-1'] },
  { id: 'quality-attribute-requirement', pattern: /\bquality attribute requirements?\b/i, by: ['sort-requirement-2'] },
  { id: 'scenario', pattern: /\bscenarios?\b/i, by: ['crit-intro', SKIP_NOTE] },
  // crit-intro says "under one condition" in its plain sense, one stop before crit-conditions names the rows.
  { id: 'conditions', pattern: /\bconditions?\b/i, by: ['crit-intro', 'crit-conditions'] },
  { id: 'error', pattern: /\berrors?\b/i, by: ['crit-measure'] },
  { id: 'calm-ship', pattern: /\bcalm ship\b/i, by: ['crit-conditions', SKIP_NOTE] },
  { id: 'pin', pattern: /\bpin(s|ned|ning)?\b/i, by: ['mara-open-1', SKIP_PANELS] },
  { id: 'watts', pattern: /\bwatts?\b|\b\d+ W\b/, by: ['mara-pin-power', SKIP_PANELS] },
  { id: 'needle', pattern: /\bneedles?\b|\bRun my scenarios\b/, by: ['s1-open'] },
  { id: 'both-deciding', pattern: /\bboth (controllers )?deciding\b/i, by: ['mara-a-build', 'mara-close-idea', SKIP_PANELS] },
  { id: 'stall', pattern: /\bstall(ed|s)?\b|\blate heartbeats?\b/i, by: ['s2-malik-2'] },
  { id: 'just-after-a-jump', pattern: /\bjust after a jump\b/i, by: ['s2-kite-condition'] },
  { id: 'timeout', pattern: /\btimeout\b/i, by: ['s2-reveal-timeout'] },
  { id: 'properties', pattern: /\bProperties\b/, by: ['s2-reveal-timeout'] },
  { id: 'timeline', pattern: /\btimeline\b/i, by: ['s2-reveal-timeline'] },
  { id: 'readiness', pattern: /\breadiness\b|\bswitch\b/i, by: ['s3-wish'] },
  { id: 'redundancy-kinds', pattern: /\b(passive|active) redundancy\b/i, by: ['d-passive-active', 'd-active-passive'] },
  { id: 'sensitivity-point', pattern: /\bsensitivity point\b/i, by: ['d-sensitivity', 'd-sensitivity-alone', 'd-sensitivity-active', 'd-sensitivity-alone-active'] },
  { id: 'trade-off', pattern: /\btrade-?off\b/i, by: ['d-tradeoff'] },
  { id: 'trade-off-point', pattern: /\btrade-?off point\b/i, by: ['d-tradeoff-point'] },
  // The scenario's parts, two a stop at most (wording file, sections 12 and 13).
  { id: 'quality-attribute-scenario', pattern: /\bquality attribute scenarios?\b|\bavailability\b(?! view)/i, by: ['d-scenario-1'] },
  { id: 'stimulus-environment', pattern: /\bstimulus\b|\benvironment\b/i, by: ['d-scenario-2'] },
  { id: 'response-measure', pattern: /\bresponse\b/i, by: ['d-scenario-3'] },
  { id: 'source-artifact', pattern: /\bartifact\b/i, by: ['d-scenario-4'] },
  { id: 'tactic', pattern: /\btactics?\b/i, by: ['d-tactics'] },
  { id: 'views-kinds', pattern: /\bcomponent-and-connector\b|\ballocation\b/i, by: ['d-views-2'] },
  { id: 'independence', pattern: /\bindependen/i, by: ['d-independence'] },
  { id: 'decision-record', pattern: /\bdecision record\b/i, by: ['st-bring', 'd-record-intro'] },
];

/** What questions need. */
export const facts = [
  { id: 'scenarios-built', kind: 'done', by: ['crit-try', SKIP_NOTE], text: 'The student built their scenarios and tried them on the ship as it was.' },
  { id: 'mara-pins', kind: 'told', by: ['mara-pin-reserve', SKIP_PANELS], text: 'Mara pinned two limits: 5 W for the rail computers, nothing more on the reserve computer.' },
  { id: 'jump-fail-seen', kind: 'seen', by: ['f2-untouched', 'f2-too-short-1'], text: 'Just after a jump, a design that passed on a calm ship failed.' },
  { id: 'warm-number-seen', kind: 'seen', by: ['f2-passes-1'], text: 'A warm spare that passes with the jump’s condition, and its longest wait.' },
  { id: 'active-number-seen', kind: 'seen', by: ['f3-active-1'], text: 'Both deciding within the captain’s four ticks, and its watts.' },
  { id: 'redundancy-met', kind: 'seen', by: ['f3-active-1', 'st-warm'], text: 'A warm spare waits to be woken; both deciding is already commanding.' },
  { id: 'delay-without-failure', kind: 'told', by: ['s2-kite-condition'], text: 'Messages can run late even if nothing broke.' },
  { id: 'timeout-known', kind: 'told', by: ['s2-reveal-timeout'], text: 'A timeout tells the watchdog how long to wait in silence before acting.' },
  { id: 'final-design', kind: 'done', by: ['f3-done'], text: 'The student’s design passes their scenarios and both pins.' },
];

/** What the student finds out at the first of `by`; no line before it may say it. */
export const findings = [
  // The student may now go straight to the shop case before opening the full explanations.
  { id: 'watchdog-dies-with-primary', by: ['c-result', 'f1-passes-watchdog-lesson', 'transfer-1-retry', 'transfer-1-a', 'd-spof', 'd-independence-watchdog'],
    pattern: /\bwatchdog\b[^.]*\b(lost power|died|dies|went dark)\b|\bnothing woke the ready spare\b|\bwhoever wakes it\b/i },
  { id: 'stall-false-alarm', by: ['s2-reveal-timeline', 'f2-too-short-1'],
    pattern: /\bfalse alarm\b|\bwoke the spare although nothing\b|\b(looks|looked) like a (failure|fault|stopped primary)\b/i },
  { id: 'active-power', by: ['f3-active-2'], pattern: /\b6 watts\b|\bsix watts\b|\b6 W\b/ },
];

/** Lines that ask the student something, and what each needs. */
export const QUESTIONS = {
  'sc-misses-yesterday-2': ['rail-a-failed-in-jump'],
  'sc-fails-elsewhere-2': ['rail-a-failed-in-jump'],
  'cr-missing-rail-b': ['scenarios-built'],
  'cr-missing-program': ['scenarios-built'],
  'f1-spare-only-2': ['watchdog-wakes-spare'],
  'f1-watchdog-only-2': ['deployment-read'],
  's2-reveal-timeline': ['jump-fail-seen'],
  'st-bring': ['warm-number-seen', 'active-number-seen'],
  'reason-gain': ['warm-number-seen', 'active-number-seen', 'mara-pins'],
  'reason-cost': ['warm-number-seen', 'active-number-seen', 'mara-pins'],
  'sort-intro': ['mara-pins'],
  'predict-ask': ['scenarios-built'],
  'transfer-1-ask': ['watchdog-wakes-spare'],
  // Even a student who set the timeout correctly on the first try can infer the false alarm from these two facts.
  'transfer-2': ['delay-without-failure', 'timeout-known'],
  'd-record-intro': ['final-design'],
  'h1-one-rail-nudge': ['spof-named'],
  'h1-spare-only-nudge': ['watchdog-wakes-spare'],
  'h1-watchdog-only-nudge': ['deployment-read'],
  'h1-other-nudge': ['deployment-read'],
  'h2-untouched-nudge': ['jump-fail-seen'],
  'h2-too-short-nudge': ['jump-fail-seen'],
  'h3-over-power-nudge': ['mara-pins'],
  'h-not-run-nudge': ['scenarios-built'],
  'h-no-run-nudge': ['scenarios-built'],
};

// f1-other and its hints were here until both deciding with both controllers on one rail computer got that lesson
// (design section 27); the spare-only path walks it now.
export const UNREACHABLE = {
  // At the fans' coast of 16 ticks a timeout too long breaks only the primary's program stopping just after a jump, in
  // every design of the space (docs/stargazer-dead-air-design-space.md), which f2-too-long-3 names; this line names
  // any other scenario that breaks instead, should a later change of the model make one (the phases test plays it).
  'f2-too-long-where': 'a timeout too long breaks only the program stopping just after a jump, which f2-too-long-3 names (design section 40)',
  // Both deciding that passes within four ticks always finds a warm spare measured (the pass that opened the step), so
  // its hint is the recommendation; after it, no hint is offered.
  'h3-over-power-nudge': 'both deciding over Mara’s watts now gets the recommendation’s hint (section 31)',
  'h3-over-power-where': 'both deciding over Mara’s watts now gets the recommendation’s hint (section 31)',
  'h3-over-power-show': 'both deciding over Mara’s watts now gets the recommendation’s hint (section 31)',
};

/** The one thing each step carries (rule 7). */
export const worthFindingOut = {
  criteria: 'By your own first scenarios, the ship as it was may look fine: a test has to fail the ship it should have caught.',
  'either-rail': 'A spare on a live rail stays asleep when whoever wakes it died with the primary.',
  'after-jump': 'A late heartbeat looks like a dead one: a timeout short enough to be quick turns the jump into dead air.',
  'how-ready': 'No warm spare reaches the captain’s four ticks without failing one of the scenarios; both deciding reaches them only with a sixth watt from the jump drive’s charger, so the student weighs the two and recommends one.',
};

// ---------------------------------------------------------------- The paths

const FULL = ['program-stop', 'rail-a', 'rail-b'];
const at = (p, s, w, timeoutTicks = 4, readiness = 'passive') => ({ p, s, w, timeoutTicks, readiness });
// Each path ends with a recommendation; careful, sweep and early-timeout-warm recommend the warm spare, the others both
// deciding.
const careful = [
  { talk: 'captain', asks: ['cap-q-never', 'cap-q-know', 'cap-q-build'] },
  { talk: 'mara', asks: ['mara-q-build', 'mara-q-never', 'mara-q-know'] },
  { sort: [] },
  { criterion: { failures: FULL, limitTicks: 16 } }, { point: ['monitor', 'Reserve'] }, { tryIt: true }, { showCaptain: true },
  { phaseThree: true },
  { predict: 'calm/rail-a' }, { run: at('A', 'B', 'B') }, { run: at('A', 'B', 'B'), purpose: 'contrast' },
  { event: 'condition-added' }, { predict: 'after-jump/rail-b' }, { run: at('A', 'B', 'B') }, { hint: 'nudge' },
  { run: at('A', 'B', 'B', 7) }, { run: at('A', 'B', 'B', 5) },
  // The third step: a warm spare's false alarm, both deciding within four ticks, then over them, then the warm spare.
  { predict: 'skip' }, { run: at('A', 'B', 'B', 2) }, { run: at('A', 'B', 'B', 5, 'active') },
  // Both deciding with the watchdog on the primary's rail and a short timeout: over his four just after a jump.
  { run: at('A', 'B', 'A', 2, 'active') }, { hint: 'nudge' }, { run: at('A', 'B', 'B', 5) },
  { recommend: 'passive' }, { debrief: true, answers: { 'transfer-1': [0], 'transfer-2': [0] } },
];
const narrow = [
  { talk: 'captain', asks: ['cap-q-build'] }, { talk: 'mara', asks: ['mara-q-know'] },
  // Every card first under the wrong group, then where it belongs.
  { sort: [['never-again', 'limit'], ['five-watts', 'need'], ['reserve-only', 'idea'], ['both-deciding', 'need']] },
  { criterion: { failures: ['program-stop'], limitTicks: 30 } }, { tryIt: true },
  { edit: { failures: ['program-stop', 'rail-a'] } }, { tryIt: true },
  { edit: { limitTicks: 20 } }, { tryIt: true },
  { edit: { limitTicks: 16 } }, { tryIt: true }, { showCaptain: true },
  { edit: { failures: FULL } }, { tryIt: true }, { showCaptain: true },
  { phaseThree: true },
  { predict: 'none' }, { run: at('A', 'A', 'B') }, { hint: 'where' },
  { run: at('A', 'B', 'B') }, { event: 'contrast-declined' },
  { run: at('A', 'B', 'B') }, { event: 'condition-added' },
  { predict: 'none' }, { run: at('A', 'B', 'B', 2) }, { hint: 'show' }, { run: at('A', 'B', 'B', 5) },
  { hint: 'nudge' }, { predict: 'none' }, { run: at('A', 'B', 'B', 5) }, { run: at('A', 'B', 'B', 6) },
  { run: at('A', 'B', 'B', 5, 'active') }, { recommend: 'active' }, { debrief: true, answers: { 'transfer-1': [1, 0], 'transfer-2': [2, 0] } },
];
const spareOnly = [
  { talk: 'mara', asks: ['mara-q-never', 'mara-q-build'] }, { talk: 'captain', asks: ['cap-q-know', 'cap-q-never'] },
  { sort: [] },
  { criterion: { failures: FULL, limitTicks: 8 } }, { tryIt: true },
  { edit: { limitTicks: 16 } }, { tryIt: true }, { showCaptain: true },
  { phaseThree: true },
  { run: at('A', 'B', 'A') }, { hint: 'nudge' }, { hint: 'where' },
  { run: at('A', 'B', 'R') }, { hint: 'show' },
  { run: at('A', 'B', 'B') },
  { event: 'condition-added' }, { run: at('A', 'B', 'B') }, { run: at('A', 'B', 'B', 8) }, { hint: 'where' },
  { run: at('A', 'B', 'B', 6) }, { run: at('A', 'B', 'B', 6, 'active') }, { hint: 'show' },
  // Both deciding with both controllers on one rail computer: one rail still takes them both.
  { run: at('A', 'A', 'B', 6, 'active') }, { hint: 'nudge' }, { hint: 'where' }, { hint: 'show' }, { run: at('A', 'B', 'B', 6) },
  { recommend: 'active' }, { debrief: true, answers: { 'transfer-1': [2, 0], 'transfer-2': [1, 0] } },
];
// A student who tries what the others do not: a criterion with only rail B, gaps in the card, the captain shown an
// unready criterion, the parts moved where they do not belong, every hint the other paths leave out.
const sweep = [
  { talk: 'mara', asks: [] }, { talk: 'captain', asks: ['cap-q-never'] },
  { sort: [] },
  { criterion: { failures: [], limitTicks: 16 } }, { point: ['fans'] }, { tryIt: true },
  // A limit under yesterday's longest wait without rail A: the ship as it was fails, but at another drill.
  { edit: { failures: ['program-stop'], limitTicks: 5 } }, { tryIt: true },
  { edit: { failures: ['rail-b'], limitTicks: null } }, { tryIt: true },
  { edit: { limitTicks: 16 } }, { tryIt: true }, { showCaptain: true },
  { edit: { failures: ['rail-a', 'rail-b'] } }, { tryIt: true }, { showCaptain: true },
  { edit: { failures: FULL } }, { tryIt: true }, { showCaptain: true },
  { phaseThree: true },
  // Every hint before the first run, the last with a part already moved; then every hint on the ship as found.
  { hint: 'nudge' }, { hint: 'where' }, { hint: 'show', now: at('A', 'B', 'B') },
  { run: at('A', 'A', 'A') }, { hint: 'nudge' }, { hint: 'where' }, { hint: 'show' },
  { run: at('A', 'A', 'A'), change: 'move-sensor' }, { hint: 'nudge' }, { hint: 'where' }, { hint: 'show' },
  { run: at('A', 'A', 'A'), change: 'delete-fans' }, { hint: 'show' }, { run: at('A', 'A', 'A'), change: 'add-part' }, { hint: 'show' },
  { run: at('A', 'A', 'A'), change: 'drop-spare' },
  { run: at('A', 'B', 'A') }, { hint: 'show' },
  { run: at('A', 'A', 'B') }, { hint: 'nudge' }, { hint: 'show' },
  { hint: 'nudge', now: at('A', 'B', 'B') }, { hint: 'where', now: at('A', 'B', 'B') }, { hint: 'show', now: at('A', 'B', 'B') },
  { run: at('A', 'B', 'B') },
  { hint: 'nudge' }, { hint: 'where' }, { hint: 'show' }, { event: 'condition-added' },
  { run: at('A', 'B', 'B') }, { hint: 'where' }, { hint: 'show' },
  { run: at('A', 'B', 'B', 3) }, { hint: 'nudge' }, { hint: 'where' },
  { run: at('A', 'B', 'B', 7) }, { hint: 'nudge' }, { hint: 'show' },
  { run: at('A', 'B', 'B', 5) },
  { hint: 'where' }, { hint: 'show' }, { run: at('A', 'B', 'B', 6) },
  { run: at('A', 'B', 'B', 6, 'active') }, { hint: 'nudge' }, { hint: 'where' }, { run: at('A', 'B', 'B', 6) },
  { recommend: 'passive' }, { run: at('A', 'B', 'B', 6) },
  { debrief: true, answers: { 'transfer-1': [], 'transfer-2': [] } },
];
// The timeout changed before the first run just after a jump: the stall never fools this student's watchdog.
const earlyTimeout = [
  { talk: 'captain', asks: ['cap-q-know'] }, { talk: 'mara', asks: ['mara-q-build'] },
  { sort: [] },
  { criterion: { failures: FULL, limitTicks: 16 } }, { tryIt: true }, { showCaptain: true },
  { phaseThree: true },
  { run: at('B', 'A', 'A') }, { event: 'contrast-declined' }, { event: 'condition-added' },
  { run: at('B', 'A', 'A', 6) }, { run: at('B', 'A', 'A', 6, 'active') }, { recommend: 'active' }, { debrief: true },
];
// The same student recommending the warm spare: with no timeout run on either side, the debrief argues both, and names
// the finished design's own timeout.
const earlyTimeoutWarm = [...earlyTimeout.slice(0, -2), { recommend: 'passive' }, { debrief: true }];

export const PATHS = { careful, narrow, 'spare-only': spareOnly, sweep, 'early-timeout': earlyTimeout, 'early-timeout-warm': earlyTimeoutWarm };

/**
 * A student who goes to Design first and skips Understand and Criteria: the crew's criterion, no talks. They hold
 * nothing of phase 1 but the opening's words (OPENING_HOLDS).
 */
export const SKIPPING_PATHS = { 'straight-to-design': [
  { skipTo: 'design' },
  { hint: 'nudge' }, { predict: 'skip' }, { run: at('A', 'B', 'A') }, { hint: 'nudge' }, { run: at('A', 'B', 'B') },
  { event: 'condition-added' }, { run: at('A', 'B', 'B') }, { run: at('A', 'B', 'B', 6) },
  { run: at('A', 'B', 'B', 6, 'active') }, { recommend: 'passive' }, { debrief: true },
] };
/**
 * What that walk finds: lines that assume a phase the student skipped. The first are recorded, so they are listed here
 * instead of reworded; the status note and the deck's panels say what is needed meanwhile. The last name a term that
 * Requirements defines (wording file, sections 14 to 16): the student who skipped it meets the word without its
 * definition, which Requirements, open at any time, gives.
 */
export const SKIPPING_BREAKS = Object.freeze({
  'f1-spare-only-2': 'asks who wakes a spare, which Understand shows (the question sends them to the Availability view, where it can be found)',
  'h1-spare-only-nudge': 'asks who decides that the spare takes over, which Understand shows',
  's2-kite-condition': '“your conditions”: the word comes with building your scenarios',
  's2-run-again': '“the new condition”: the same',
  'f2-untouched': '“new condition”: the same',
  'transfer-1-ask': 'rests on who wakes a spare, which Understand shows and the student’s runs repeat',
  's3-wish': '“a requirement”: the word comes with the sort in Requirements',
  'f3-done': '“technical constraint”: the word comes with the sort in Requirements (the panels say “Mara’s pins”)',
  'rec-limits': '“Technical constraints”: the same',
  'd-tactics': '“the error”: the word comes with measuring the gap in Requirements',
  'd-scenario-1': '“quality attribute requirements”: the word comes with the sort in Requirements',
  'd-scenario-2': '“the condition”: the word comes with building your scenarios',
  'rec-criterion-crew': '“one per condition”: the same',
});

// ---------------------------------------------------------------- The player

const host = letter => ({ A: 'RailA', B: 'RailB', R: 'Reserve' })[letter];
function modelOf({ p, s, w, timeoutTicks, readiness }, change) {
  const model = boardDesign({ primary: host(p), spare: host(s), detector: host(w), timeoutTicks, readiness });
  if (change === 'move-sensor') model.instances.find(item => item.id === 'sensor').host = 'RailB';
  if (change === 'delete-fans') model.instances = model.instances.filter(item => item.id !== 'fans');
  if (change === 'add-part') model.instances.push({ id: 'logger', type: 'CabinLogger', host: 'RailB' });
  if (change === 'drop-spare') model.tacticApplications = [];
  return model;
}

/** What a path plays: the lines in order with the act that ends each block, and the history phase 3 built. */
export function play(pathId) {
  const moments = [];
  const blocks = [];
  let pending = [];
  let criterion = null;
  let introduced = false;
  const history = { criterion: null, events: [] };
  let pendingPrediction = null;
  const where = { now: 'phase 2' };
  const hear = (lines, extra = {}) => {
    for (const item of lines) {
      moments.push({ ...item, where: where.now, ...extra });
      if (!extra.offBlock) pending.push(item);
    }
  };
  const act = label => {
    if (pending.length) blocks.push({ act: label, lines: pending });
    pending = [];
  };
  const hearBlocks = list => list.forEach(entry => { hear(entry.lines); act(entry.act.label ?? entry.act.kind); });
  const crit = script.phase2.criterion;
  const path = PATHS[pathId] ?? SKIPPING_PATHS[pathId];
  if (!path[0].skipTo) hear(script.phase2.opening);
  for (const move of path) {
    if (move.skipTo) {
      where.now = 'phase 3, the phases before it skipped';
      Object.assign(history, crewHistory());
      const limits = limitsFor(history).map(limit => limit.label).join('. ');
      hear([{ id: SKIP_NOTE, speaker: 'Note', text: phaseNote(deadAirBoard, goToPhase(deadAirBoard, emptyBoardState(), move.skipTo)) },
        { id: SKIP_PANELS, speaker: 'Panel', text: `Mara’s pins. ${limits}. Mara’s idea: both controllers deciding.` }], { offBlock: true });
      hearBlocks(linesAfter(history));
    } else if (move.talk) {
      act(`talk to ${move.talk}`);
      const talk = script.phase2.talks[move.talk];
      where.now = `phase 2, talking to ${move.talk}`;
      // The talk shows one line of the crew's at a time, each ended by "Go on" (Mara's second pin by "And the second?").
      const oneAtATime = (lines, between = () => 'Go on') => lines.forEach((item, index) => { if (index) act(between(index)); hear([item]); });
      oneAtATime(talk.opening, index => (move.talk === 'mara' && index === 2 ? 'And the second?' : 'Go on'));
      for (const id of move.asks) {
        const question = talk.questions.find(item => item.id === id);
        act('ask');
        hear([question.ask], { offBlock: true });
        oneAtATime(question.answer);
      }
      act('ask');
      hear(talkClosing(move.talk, move.asks));
    } else if (move.sort) {
      // After both talks, before the scenarios: each card as it is placed, a wrong group first where the path says, then
      // what a requirement is, one line a page.
      const sort = script.phase2.sort;
      where.now = 'phase 2, sorting what the crew said';
      act('go on'); hear([sort.intro]);
      hear(sort.cards.map(card => ({ id: `sort-card-${card.id}`, speaker: 'Card', text: card.text })), { offBlock: true });
      for (const [cardId, group] of move.sort) {
        const card = sort.cards.find(item => item.id === cardId);
        act(`place a card under ${group}`);
        if (group !== card.group) hear([sort.feedback[card.group]]);
      }
      act('place the last card'); hear([sort.done]);
      for (const item of sort.requirement) { act('go on'); hear([item]); }
    } else if (move.criterion || move.edit) {
      where.now = 'phase 2, the scenarios';
      criterion = { conditions: ['calm'], measure: 'longest-silence', ...(criterion ?? {}), ...(move.criterion ?? move.edit) };
      if (!introduced) {
        introduced = true;
        // One stop each, as the board shows them: a stop without a task of its own ends with Kite's Next.
        act('next'); hear(crit.slice(0, 1)); act('next'); hear(crit.slice(1, 2)); act('pick failures'); hear(crit.slice(2, 3)); act('next');
        hear(crit.slice(3, 4)); act('bracket the gap'); hear(crit.slice(4, 5)); act('mark the limit'); hear(crit.slice(5));
      }
    } else if (move.point) {
      for (const id of move.point) {
        act(`point at ${id}`);
        const pointed = pointedAt(criterion, id);
        criterion = pointed.criterion;
        hear(pointed.lines);
      }
    } else if (move.tryIt) {
      act('try it on the ship as it was');
      // More than 40 words are split with "Go on", as the board shows them.
      inPages(selfCheck(criterion).lines).forEach((page, index) => { if (index) act('Go on'); hear(page); });
    } else if (move.showCaptain) {
      act('show the captain');
      hear(captainsReading(criterion).lines);
    } else if (move.phaseThree) {
      act('on to the design');
      where.now = 'phase 3';
      history.criterion = criterion;
      hearBlocks(linesAfter(history));
    } else if (move.predict) {
      // Before the step's first run: the student names a needle, None, or skips; the run follows at once.
      act('run my scenarios');
      hear([script.phase3.predict.ask]);
      pendingPrediction = move.predict;
    } else if (move.run || move.event || move.recommend) {
      act(move.run ? 'run' : move.event ?? 'recommend');
      if (move.run) {
        const model = modelOf(move.run, move.change);
        const purpose = move.purpose ?? 'criterion';
        const ran = purpose === 'contrast' ? contrastModel(model) : model;
        if (pendingPrediction) history.events.push({ kind: 'predicted', step: phaseThree(history).offers.predict, answer: pendingPrediction });
        pendingPrediction = null;
        history.events.push({ kind: 'run', record: runRecord(currentCriterion(history), ran, purpose, limitsFor(history)) });
      } else if (move.event) history.events.push({ kind: move.event });
      else {
        const panel = recommendation(history, move.recommend);
        hear(panel.readings, { offBlock: true });
        if (pathId === 'careful') { act('read the worked example'); hear([panel.example], { offBlock: true }); }
        for (const step of panel.steps) {
          hear([step.ask]);
          hear(step.options, { offBlock: true });
          if (pathId === 'narrow') { act('choose the other design’s reason'); hear([step.hint]); }
          act('choose the reason supported by my runs');
        }
        act('send recommendation');
        history.events.push({ kind: 'recommended', choice: move.recommend });
      }
      where.now = `phase 3, ${phaseThree(history).step}`;
      const blocks = linesAfter(history);
      hearBlocks(blocks);
      // The student goes on through every block, so the board records the switch's reveal as it shows it.
      if (blocks.some(revealsReadiness) && !phaseThree(history).flags.readinessRevealed) history.events.push({ kind: 'readiness-revealed' });
    } else if (move.hint) {
      act(`hint: ${move.hint}`);
      const chosen = hintFor(history, move.hint, move.now && modelOf(move.now));
      hear([{ id: `${chosen.id}`, speaker: chosen.speaker, text: chosen.text }]);
    } else if (move.debrief) {
      act('finish');
      where.now = 'ending';
      const ending = debrief(history);
      const questions = ending.segments.slice(ending.firstQuestion);
      const review = pathId === 'narrow' ? [] : ending.segments.slice(0, ending.firstQuestion);
      for (const segment of [...questions, ...review]) {
        hear(segment.lines);
        // A question away from the ship: each answer the path gives, and its feedback; it never blocks going on.
        for (const index of segment.question ? move.answers?.[segment.question.id] ?? [0] : []) {
          const choice = segment.question.choices[index];
          act('answer'); hear([choice.ask], { offBlock: true }); hear([choice.feedback]);
          if (!choice.correct) hear([segment.question.retry], { offBlock: true });
        }
        act('next picture');
      }
      hear(ending.ending); act('review the prepared sentence');
      hear(ending.record.lines.map(item => ({ ...item, speaker: 'Record' })), { offBlock: true });
      // Once saved, the model sentence beside the student's, and three questions to check it against.
      act('save the record');
      hear([{ id: 'record-model', speaker: 'Record', text: ending.record.model ?? '' }, ...ending.record.check.questions
        .map((text, index) => ({ id: `record-check-${index + 1}`, speaker: 'Record', text }))], { offBlock: true });
    }
  }
  act('end');
  return { moments, blocks, history };
}

const firstPlayed = (byList, played) => byList.find(id => played.has(id)) ?? 'end';

/** The ledger of one path, in student-ledger.mjs's shape, ready for walkProblems. */
export async function ledgerFor(pathId) {
  const { moments: heard } = play(pathId);
  const seen = new Map();
  const moments = heard.map(item => {
    const count = (seen.get(item.id) ?? 0) + 1;
    seen.set(item.id, count);
    return { id: count === 1 ? item.id : `${item.id}#${count}`, lineId: item.id, where: item.where, speaker: item.speaker,
      text: () => [item.text], ...(QUESTIONS[item.id] && { question: true, needs: QUESTIONS[item.id] }) };
  });
  moments.push({ id: 'end', lineId: 'end', where: 'after the exercise', text: () => [] });
  const played = new Set(moments.map(item => item.id));
  const resolve = items => items.map(item => ({ ...item, by: firstPlayed(item.by, played) }));
  return { vocabulary: resolve(vocabulary), facts: resolve(facts), findings: resolve(findings), moments };
}

/** The blocks of one path: the lines before each act, for the 40-word rule. */
export async function blocksOf(pathId) {
  return play(pathId).blocks;
}
