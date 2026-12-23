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
import {
  captainsReading, contrastModel, currentCriterion, debrief, hintFor, linesAfter, phaseThree, pointedAt, revealsReadiness, runRecord, script, selfCheck,
  talkClosing,
} from './dead-air-board-phases.mjs';

export const PHASE_ONE_HOLDS = {
  vocabulary: ['sensor', 'controller', 'fan drive', 'command', 'loop', 'Architecture view', 'Availability view', 'Deployment view', 'run', 'air strip',
    'tick', 'warm spare', 'primary', 'watchdog', 'heartbeat', 'drill', 'yesterday’s drill', 'jump', 'rail', 'rail A', 'rail B', 'breaker',
    'computer', 'reserve computer', 'coast', 'single point of failure', 'Criteria', 'Design'].map(id => ({ id })),
  facts: [
    { id: 'watchdog-wakes-spare', kind: 'told', by: 'carried', text: 'The watchdog listens for the primary’s heartbeat and wakes the spare when it stops.' },
    { id: 'rail-a-failed-in-jump', kind: 'told', by: 'carried', text: 'During the jump, rail A failed.' },
    { id: 'coast-seen', kind: 'seen', by: 'carried', text: 'After their last command the fans coasted for ten ticks, then the air stopped.' },
    { id: 'deployment-read', kind: 'seen', by: 'carried', text: 'The Deployment view shows which computer each part runs on.' },
    { id: 'spof-named', kind: 'told', by: 'carried', text: 'One fault reached both copies: a single point of failure.' },
  ],
};
export const carried = () => carriedLedger([PHASE_ONE_HOLDS]);

/** Words a line may use only from the first of its `by` lines on. */
export const vocabulary = [
  { id: 'criterion', pattern: /\bcriterion\b/i, by: ['crit-intro'] },
  { id: 'conditions', pattern: /\bconditions?\b/i, by: ['crit-conditions'] },
  { id: 'calm-ship', pattern: /\bcalm ship\b/i, by: ['crit-conditions'] },
  { id: 'pin', pattern: /\bpin(s|ned|ning)?\b/i, by: ['mara-open-1'] },
  { id: 'watts', pattern: /\bwatts?\b|\b\d+ W\b/, by: ['mara-pin-power'] },
  { id: 'needle', pattern: /\bneedles?\b|\bRun my criterion\b/, by: ['s1-open'] },
  { id: 'both-deciding', pattern: /\bboth (controllers )?deciding\b/i, by: ['mara-a-build', 'mara-close-idea', 's3-reveal'] },
  { id: 'stall', pattern: /\bstall(ed|s)?\b|\blate heartbeats?\b/i, by: ['s2-malik-2'] },
  { id: 'just-after-a-jump', pattern: /\bjust after a jump\b/i, by: ['s2-kite-condition'] },
  { id: 'timeout', pattern: /\btimeout\b/i, by: ['s2-reveal-timeout'] },
  { id: 'properties', pattern: /\bProperties\b/, by: ['s2-reveal-timeout'] },
  { id: 'timeline', pattern: /\btimeline\b/i, by: ['s2-reveal-timeline'] },
  { id: 'readiness', pattern: /\breadiness\b|\bswitch\b/i, by: ['s3-reveal'] },
  { id: 'redundancy-kinds', pattern: /\b(passive|active) redundancy\b/i, by: ['d-passive-active', 'd-passive-argued'] },
  { id: 'sensitivity-point', pattern: /\bsensitivity point\b/i, by: ['d-sensitivity', 'd-sensitivity-alone'] },
  { id: 'trade-off', pattern: /\btrade-?off\b/i, by: ['d-tradeoff', 'd-tradeoff-argued'] },
  { id: 'scenario-parts', pattern: /\bquality attribute scenario\b|\bstimulus\b|\bresponse measure\b|\bartifact\b|\benvironment\b/i, by: ['d-scenario-1'] },
  { id: 'independence', pattern: /\bindependen/i, by: ['d-independence'] },
  { id: 'decision-record', pattern: /\bdecision record\b/i, by: ['d-record-intro'] },
];

/** What questions need. */
export const facts = [
  { id: 'criterion-built', kind: 'done', by: ['crit-try'], text: 'The student built a criterion and tried it on last night’s ship.' },
  { id: 'mara-pins', kind: 'told', by: ['mara-pin-reserve'], text: 'Mara pinned two limits: 5 W for the rail computers, nothing more on the reserve computer.' },
  { id: 'jump-fail-seen', kind: 'seen', by: ['f2-untouched', 'f2-too-short-1'], text: 'Just after a jump, a design that passed on a calm ship failed.' },
  { id: 'stretch-warm-seen', kind: 'seen', by: ['st-warm', 'st-warm-fails'], text: 'A warm spare against the captain’s four ticks.' },
  { id: 'stretch-active-seen', kind: 'seen', by: ['st-active'], text: 'Both deciding against the captain’s four ticks, and its watts.' },
  { id: 'final-design', kind: 'done', by: ['f3-done'], text: 'The student’s design meets the criterion and both pins.' },
];

/** What the student finds out at the first of `by`; no line before it may say it. */
export const findings = [
  { id: 'watchdog-dies-with-primary', by: ['c-result', 'f1-passes-watchdog-lesson', 'd-independence-watchdog'],
    pattern: /\bwatchdog\b[^.]*\b(lost power|died|dies|went dark)\b|\bnothing woke the ready spare\b|\bwhoever wakes it\b/i },
  { id: 'stall-false-alarm', by: ['s2-reveal-timeline', 'f2-too-short-1'],
    pattern: /\bfalse alarm\b|\bwoke the spare although nothing\b|\bstall looks like a failure\b|\blooked like a failure\b/i },
  { id: 'active-power', by: ['f3-active-2', 'st-active'], pattern: /\b6 watts\b|\bsix watts\b|\b6 W\b/ },
];

/** Lines that ask the student something, and what each needs. */
export const QUESTIONS = {
  'sc-misses-yesterday-2': ['rail-a-failed-in-jump'],
  'cr-missing-rail-b': ['criterion-built'],
  'cr-missing-program': ['criterion-built'],
  'f1-spare-only-2': ['watchdog-wakes-spare'],
  'f1-watchdog-only-2': ['deployment-read'],
  's2-reveal-timeline': ['jump-fail-seen'],
  'st-bring': ['stretch-warm-seen', 'stretch-active-seen'],
  'd-record-intro': ['final-design'],
  'h1-one-rail-nudge': ['spof-named'],
  'h1-spare-only-nudge': ['watchdog-wakes-spare'],
  'h1-watchdog-only-nudge': ['deployment-read'],
  'h1-other-nudge': ['deployment-read'],
  'h2-untouched-nudge': ['jump-fail-seen'],
  'h2-too-short-nudge': ['jump-fail-seen'],
  'h3-over-power-nudge': ['mara-pins'],
  'h-not-run-nudge': ['criterion-built'],
  'h-no-run-nudge': ['criterion-built'],
};

// f1-other and its hints were here until both deciding with both controllers on one rail computer got that lesson
// (design section 27); the spare-only path walks it now.
export const UNREACHABLE = {};

/** The one thing each step carries (rule 7). */
export const worthFindingOut = {
  criteria: 'By your own first criterion, last night may look fine: a test has to fail the night it should have caught.',
  'either-rail': 'A spare on a live rail stays asleep when whoever wakes it died with the primary.',
  'after-jump': 'A late heartbeat looks like a dead one: a timeout short enough to be quick turns the jump into dead air.',
  'how-ready': 'Mara’s own idea is the quickest and breaks her own limit: the wait is bought with watts.',
  stretch: 'Four ticks is out of reach within 5 W; the choice goes back to the people who own the two numbers.',
};

// ---------------------------------------------------------------- The paths

const FULL = ['program-stop', 'rail-a', 'rail-b'];
const at = (p, s, w, timeoutTicks = 4, readiness = 'passive') => ({ p, s, w, timeoutTicks, readiness });
const careful = [
  { talk: 'captain', asks: ['cap-q-never', 'cap-q-know', 'cap-q-build'] },
  { talk: 'mara', asks: ['mara-q-build', 'mara-q-never', 'mara-q-know'] },
  { criterion: { failures: FULL, limitTicks: 10 } }, { point: ['monitor', 'Reserve'] }, { tryIt: true }, { showCaptain: true },
  { phaseThree: true },
  { run: at('A', 'B', 'B') }, { run: at('A', 'B', 'B'), purpose: 'contrast' },
  { event: 'condition-added' }, { run: at('A', 'B', 'B') }, { hint: 'nudge' },
  { run: at('A', 'B', 'B', 7) }, { run: at('A', 'B', 'B', 5) },
  { run: at('A', 'B', 'B', 5, 'active') }, { run: at('A', 'B', 'B', 5) },
  { event: 'stretch-opened' }, { run: at('A', 'B', 'B', 2), purpose: 'stretch' }, { run: at('A', 'B', 'B', 5, 'active'), purpose: 'stretch' },
  // Both deciding with the watchdog on the primary's rail and a short timeout: over his four just after a jump.
  { run: at('A', 'B', 'A', 2, 'active'), purpose: 'stretch' }, { run: at('A', 'B', 'B', 5), purpose: 'stretch' },
  { recommend: 'passive' }, { debrief: true },
];
const narrow = [
  { talk: 'captain', asks: ['cap-q-build'] }, { talk: 'mara', asks: ['mara-q-know'] },
  { criterion: { failures: ['program-stop'], limitTicks: 30 } }, { tryIt: true },
  { edit: { failures: ['program-stop', 'rail-a'] } }, { tryIt: true },
  { edit: { limitTicks: 15 } }, { tryIt: true },
  { edit: { limitTicks: 10 } }, { tryIt: true }, { showCaptain: true },
  { edit: { failures: FULL } }, { tryIt: true }, { showCaptain: true },
  { phaseThree: true },
  { run: at('A', 'A', 'B') }, { hint: 'where' },
  { run: at('A', 'B', 'B') }, { event: 'contrast-declined' },
  { run: at('A', 'B', 'B') }, { event: 'condition-added' },
  { run: at('A', 'B', 'B', 2) }, { hint: 'show' }, { run: at('A', 'B', 'B', 5) },
  { hint: 'nudge' }, { event: 'kept-warm-spare' }, { debrief: true },
];
const spareOnly = [
  { talk: 'mara', asks: ['mara-q-never', 'mara-q-build'] }, { talk: 'captain', asks: ['cap-q-know', 'cap-q-never'] },
  { criterion: { failures: FULL, limitTicks: 8 } }, { tryIt: true },
  { edit: { limitTicks: 10 } }, { tryIt: true }, { showCaptain: true },
  { phaseThree: true },
  { run: at('A', 'B', 'A') }, { hint: 'nudge' }, { hint: 'where' },
  { run: at('A', 'B', 'R') }, { hint: 'show' },
  { run: at('A', 'B', 'B') },
  { event: 'condition-added' }, { run: at('A', 'B', 'B') }, { run: at('A', 'B', 'B', 8) }, { hint: 'where' },
  { run: at('A', 'B', 'B', 6) }, { run: at('A', 'B', 'B', 6, 'active') }, { hint: 'show' },
  // Both deciding with both controllers on one rail computer: one rail still takes them both.
  { run: at('A', 'A', 'B', 6, 'active') }, { hint: 'nudge' }, { hint: 'where' }, { hint: 'show' }, { run: at('A', 'B', 'B', 6) },
  { event: 'stretch-opened' }, { run: at('A', 'B', 'B', 6, 'active'), purpose: 'stretch' }, { run: at('A', 'B', 'B', 6), purpose: 'stretch' },
  { recommend: 'active' }, { debrief: true },
];
// A student who tries what the others do not: a criterion with only rail B, gaps in the card, the captain shown an
// unready criterion, the parts moved where they do not belong, every hint the other paths leave out.
const sweep = [
  { talk: 'mara', asks: [] }, { talk: 'captain', asks: ['cap-q-never'] },
  { criterion: { failures: [], limitTicks: 10 } }, { point: ['fans'] }, { tryIt: true },
  { edit: { failures: ['rail-b'], limitTicks: null } }, { tryIt: true },
  { edit: { limitTicks: 10 } }, { tryIt: true }, { showCaptain: true },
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
  { debrief: true },
];
// The timeout changed before the first run just after a jump: the stall never fools this student's watchdog.
const earlyTimeout = [
  { talk: 'captain', asks: ['cap-q-know'] }, { talk: 'mara', asks: ['mara-q-build'] },
  { criterion: { failures: FULL, limitTicks: 10 } }, { tryIt: true }, { showCaptain: true },
  { phaseThree: true },
  { run: at('B', 'A', 'A') }, { event: 'contrast-declined' }, { event: 'condition-added' },
  { run: at('B', 'A', 'A', 6) }, { event: 'kept-warm-spare' }, { debrief: true },
];

export const PATHS = { careful, narrow, 'spare-only': spareOnly, sweep, 'early-timeout': earlyTimeout };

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
  hear(script.phase2.opening);
  for (const move of PATHS[pathId]) {
    if (move.talk) {
      act(`talk to ${move.talk}`);
      const talk = script.phase2.talks[move.talk];
      where.now = `phase 2, talking to ${move.talk}`;
      if (move.talk === 'mara') {
        hear(talk.opening.slice(0, 2)); act('And the second?'); hear(talk.opening.slice(2));
      } else hear(talk.opening);
      for (const id of move.asks) {
        const question = talk.questions.find(item => item.id === id);
        act('ask');
        hear([question.ask], { offBlock: true });
        hear(question.answer);
      }
      act('ask');
      hear(talkClosing(move.talk, move.asks));
    } else if (move.criterion || move.edit) {
      where.now = 'phase 2, the criterion';
      criterion = { conditions: ['calm'], measure: 'longest-silence', ...(criterion ?? {}), ...(move.criterion ?? move.edit) };
      if (!introduced) {
        introduced = true;
        act('next'); hear(crit.slice(0, 2)); act('pick failures'); hear(crit.slice(2, 4)); act('bracket the gap'); hear(crit.slice(4, 5)); act('mark the limit'); hear(crit.slice(5));
      }
    } else if (move.point) {
      for (const id of move.point) {
        act(`point at ${id}`);
        const pointed = pointedAt(criterion, id);
        criterion = pointed.criterion;
        hear(pointed.lines);
      }
    } else if (move.tryIt) {
      act('try it on last night’s ship');
      hear(selfCheck(criterion).lines);
    } else if (move.showCaptain) {
      act('show the captain');
      hear(captainsReading(criterion).lines);
    } else if (move.phaseThree) {
      act('on to the design');
      where.now = 'phase 3';
      history.criterion = criterion;
      hearBlocks(linesAfter(history));
    } else if (move.run || move.event || move.recommend) {
      act(move.run ? 'run' : move.event ?? 'recommend');
      if (move.run) {
        const model = modelOf(move.run, move.change);
        const purpose = move.purpose ?? 'criterion';
        const ran = purpose === 'contrast' ? contrastModel(model) : model;
        history.events.push({ kind: 'run', record: runRecord(currentCriterion(history), ran, purpose) });
      } else if (move.event) history.events.push({ kind: move.event });
      else history.events.push({ kind: 'recommended', choice: move.recommend });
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
      for (const segment of ending.segments) { hear(segment.lines); act('next picture'); }
      hear(ending.ending); act('write the last sentence');
      hear(ending.record.lines.map(item => ({ ...item, speaker: 'Record' })), { offBlock: true });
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
