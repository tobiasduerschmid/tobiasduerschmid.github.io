/**
 * Exercise 2's ledger on one board (AGENTS.md, "Games and exercises"; the walker is student-ledger.mjs). Each path is a
 * student's play, as data: what they press, ask, edit and replay in each phase. The player sends those acts through
 * the phase logic (new-instrument-board-understand.mjs, -requirements.mjs, -goals.mjs, -ending.mjs) and collects, in
 * order, the lines it chooses, with the numbers the replays really give. The walk then checks every line against
 * what the student holds at that moment.
 *
 * - `CARRIED`: what the student holds on arrival, from the film, exercise 1 and clip 1 (script.md, section 1).
 * - `vocabulary`, `facts`, `findings`: as in student-ledger.mjs; `by` lists the lines that may introduce each, and the
 *   first a path plays is the moment. A path that plays none must not use the word at all.
 * - `QUESTIONS`: the lines that ask the student something, with the facts each needs.
 * - `UNREACHABLE`: lines no path reaches, kept as fallbacks, each with why.
 */
import { carriedLedger } from '../student-ledger.mjs';
import { understandLinesAfter, fixedChain, predictionBefore } from './new-instrument-board-understand.mjs';
import { designLinesAfter, designResult, designState } from './new-instrument-board-goals.mjs';
import { cameraPrediction, endingLinesAfter, endingState, draftRecord } from './new-instrument-board-ending.mjs';
import { comparisonsFor } from './new-instrument-board-comparisons.mjs';
import { asFound } from './new-instrument-board-design.mjs';
import { WALK, lineOf } from './new-instrument-board-script.mjs';
import { designWords, requirementsLinesAfter, requirementsState } from './new-instrument-board-requirements.mjs';
import { conceptBlocks, isSpoken, skipBlocks, wordsIn } from './new-instrument-board-lines.mjs';

const term = id => ({ id });
/** What the student holds on arrival: the film, exercise 1's board and clip 1. */
export const CARRIED = {
  vocabulary: ['dim', 'burst', 'prime', 'dawn', 'probe', 'optical camera', 'heat camera', 'plate', 'need', 'requirement', 'technical constraint',
    'idea', 'quality attribute scenario', 'stimulus', 'environment', 'response', 'response measure', 'artifact', 'source of a scenario', 'fault',
    'tactic', 'trade-off', 'allocation', 'decision record', 'risk', 'spare', 'simulation', 'drill', 'Requirements', 'Design', 'deck', 'Ask', 'Skip'].map(term),
  facts: [
    { id: 'primes', kind: 'told', by: 'carried', text: 'The star dims in groups that count the primes from 2 to 157, then starts again at two.' },
    { id: 'rock', kind: 'told', by: 'carried', text: 'During the jump a rock hit the ship.' },
    { id: 'cameras', kind: 'told', by: 'carried', text: 'The probe carries an optical camera and a heat camera nobody has used.' },
  ],
};
export const carried = () => carriedLedger([CARRIED]);

/** Words a line may use only from the first of its `by` lines on. */
export const vocabulary = [
  // Round 7's order: chain (walk 1), frame (walk 2), checksum (walk 5), filter and pipe (walk 9), port (the move).
  { id: 'chain', pattern: /\bchain\b/i, by: ['w-1a'] },
  { id: 'frame', pattern: /\bframes?\b/i, by: ['w-2'] },
  { id: 'checksum', pattern: /\bchecksums?\b/i, by: ['w-5a'] },
  { id: 'filter', pattern: /\bfilters?\b/i, by: ['w-9a'] },
  { id: 'pipe', pattern: /\bpipes?\b(?!-and)/i, by: ['w-9a'] },
  { id: 'source-sink', pattern: /\bsink\b/i, by: ['d-sources'] },
  // The deck's Stream page opens with the first pipe pressed in the search.
  { id: 'stream', pattern: /\bstreams?\b/i, by: ['u-see-1', 'u-see-2', 'u-see-3', 'u-see-4', 'u-see-5', 'u-see-6'] },
  { id: 'port', pattern: /\bports?\b/i, by: ['u-ports'] },
  { id: 'format', pattern: /\bformats?\b/i, by: ['m-a-format-1', 'm-a-after-1', 'm-a-after-2', 'k-idea', 'u-refused-1'] },
  { id: 'processor', pattern: /\bprocessors?\b/i, by: ['m-a-where-1', 'k-malik-0'] },
  { id: 'modifiability', pattern: /\bmodifiability\b/i, by: ['sc-intro-1'] },
  { id: 'performance', pattern: /\bperformance\b/i, by: ['sc-intro-1'] },
  { id: 'common-reading', pattern: /\bcommon (frames?|reading)\b|\bUnpack\b|\bgeneral\b/i, by: ['d-palette-1b', 'd-palette-2', 'h-change-3'] },
  { id: 'copies', pattern: /\bcop(y|ies)\b/i, by: ['k-idea', 'note-skipped'] },
  { id: 'match', pattern: /\bMatch(es)?\b/, by: ['d-match', 'h-port-2', 'h-open-3', 'h-port-3'] },
  { id: 'window', pattern: /\bwindows?\b/i, by: ['d-match'] },
  { id: 'store', pattern: /\bstore\b/i, by: ['d-store'] },
  { id: 'laser', pattern: /\blaser\b/i, by: ['d-g3-mara-1'] },
  { id: 'runs-on', pattern: /\bRuns on\b/, by: ['d-g3-kite-1'] },
  { id: 'clock', pattern: /\bclock\b/i, by: ['d-minutes', 'd-clock'] },
  { id: 'hidden-dependency', pattern: /\bhidden dependency\b/i, by: ['p-name'] },
  { id: 'style', pattern: /\bpipe-and-filter\b/i, by: ['rec-style-general', 'rec-style-copies', 'rec-style-store'] },
  { id: 'intermediary', pattern: /\bintermediary\b/i, by: ['rec-heat-general'] },
  { id: 'common-services', pattern: /\babstract common services\b/i, by: ['rec-heat-general'] },
  { id: 'restrict-dependencies', pattern: /\brestrict(s|ed)? dependencies\b/i, by: ['rec-heat-general', 'rec-heat-copies'] },
];

/** What questions need. */
export const facts = [
  { id: 'black-frame', kind: 'seen', by: ['u-see-1'], text: 'Straight from the camera, one frame of burst five doesn’t fit its checksum, and it is black; three in the whole count don’t.' },
  { id: 'checksums-pass', kind: 'seen', by: ['u-see-2'], text: 'After Calibrate every frame fits its checksum; one is still black.' },
  { id: 'in-order', kind: 'told', by: ['w-9b'], text: 'A pipe carries items in order from one filter to the next.' },
  { id: 'spare-need', kind: 'told', by: ['k-malik-2'], text: 'Malik steers with the second processor if the first quits; he would rather it stayed free.' },
  { id: 'more-instruments', kind: 'told', by: ['m-a-after-1'], text: 'More instruments will follow.' },
  { id: 'kite-minutes', kind: 'told', by: ['m-a-time-2'], text: 'Dawn is seventy of Kite’s minutes away.' },
  { id: 'buoy-recording', kind: 'told', by: ['m-open-2'], text: 'The probe recorded 139 to 157 on both cameras; the whole count is the telescope’s, optical only.' },
  { id: 'heat-targets', kind: 'told', by: ['d-g1-2'], text: 'At least nine in ten dims need heat and each line must arrive on time.' },
  { id: 'wait-trial', kind: 'seen', by: ['wait-prediction-setup'], text: 'A replay gave a heat count and a number of late lines. The trial changes only the wait.' },
  { id: 'prediction-made', kind: 'done', by: ['wait-prediction-feedback'], text: 'Predicted the effect on both recordings before choosing a wait.' },
  { id: 'two-forecasts', kind: 'seen', by: ['cost-choice-setup'], text: 'Two full branches have different costs for heat and for one more instrument.' },
  { id: 'camera-decision', kind: 'done', by: ['rec-patch-out', 'rec-risk-patch'], text: 'Kite’s patch was taken out or kept, as the decision record says.' },
  { id: 'patch', kind: 'told', by: ['p-2'], text: 'Kite let Report read the optical camera’s raw file around its pipe.' },
  { id: 'store-keeps', kind: 'told', by: ['d-store'], text: 'The store keeps every reading written into it.' },
];

/** What the student finds out at the first of `by`; no line before it may say it. */
export const findings = [
  { id: 'marks-lost', by: ['u-cal-why'], pattern: /\bfresh checksum\b|\bworks out a new one\b/i },
  { id: 'nothing-to-drop', by: ['u-see-3'], pattern: /\bit found none\b|\bnothing left to drop\b/i },
  { id: 'order-needs-more', by: ['a-order-checksum'], pattern: /\bneeds more than the kind\b|\bneeds more from its input\b|\bcamera’s own checksum\b/i },
  { id: 'camera-settling', by: ['s-drift', 'h-tonight-3'], pattern: /\bcamera settling\b|\bstill settling\b(?!:)/i },
  { id: 'copies-cost-later', by: [], pattern: /\bthe other way\b/i },
];

/** Lines that ask the student something, and what each needs. */
export const QUESTIONS = {
  'q-calibrate': ['black-frame', 'checksums-pass'],
  'q-fix': ['black-frame'],
  'r-sort': ['spare-need'],
  'sc-intro-2': ['more-instruments', 'kite-minutes'],
  'sc-p-parts': ['buoy-recording'],
  'wait-prediction': ['heat-targets', 'wait-trial', 'buoy-recording'],
  'wait-choice': ['heat-targets', 'prediction-made'],
  'cost-choice': ['kite-minutes', 'more-instruments', 'two-forecasts'],
  'camera-choice': ['patch', 'camera-decision'],
  'p-ask': ['patch'],
  'e2-2': ['in-order'],
  'q-store': ['store-keeps'],
};

/** The one thing each phase carries (rule 7). */
export const worthFindingOut = {
  understand: 'Filters can be moved without changing them, and the order still matters: Drop damaged needs a checksum nobody has rewritten; and nineteen looked right and was wrong.',
  requirements: 'A change is judged by what it costs Kite now and for the next instrument, and the chain by whether heat comes in time without breaking the primes.',
  design: 'Copies are cheaper now and dearer at every change after; the general chain costs a common format and a processor; a filter that waits holds up everything behind it.',
};

/** Lines no path reaches, kept as fallbacks. */
export const UNREACHABLE = {
  'e2-where': 'the task under Mara’s words while her power log waits for a press: the board shows it, no reply says it',
  'x-broken-other': 'every broken optical order the edits allow is one of the three named ones',
  'x-miss-opt-measure': 'without Measure the pipe into Detect dims is refused at the edit, so no design reaches a replay without it',
  'x-miss-heat': 'without Measure the pipe into Match is refused at the edit, so no design reaches a replay without it',
  'x-few-stall': 'every heat window over a second gets nine in ten dims on the probe’s recording',
  'x-load-1': 'only the laser overloads a processor, and its variant leads with x-load-laser',
  'h-load-1': 'not keeping up needs the laser, so its hint comes in goal 3, where the first step is the reaction’s second line',
  'x-hold-one': 'no path plays it: it holds with the old optical filters, general heat and a calibrated laser on processor one, 99 % busy',
  'h-miss-2': 'only the optical branch can miss a filter now (heat needs only Measure, which its pipe into Match demands), and it has its own wording',
  'h-clock-3': 'the fallback for a laser past dawn that is still late without its Calibrate: no path builds one',
  'x-open-in': 'a Match with an empty second port: every path that leaves one also leaves a camera or a branch end open, which Kite names first',
  ...Object.fromEntries(['x3-1-a', 'x3-1-b', 'x3-1-a-right', 'x3-1-r-right', 'x3-1-a-job', 'x3-1-r-job', 'x3-1-a-half', 'x3-1-r-half', 'x3-2-a', 'x3-2-a-general',
    'x3-2-r-general', 'x3-2-a-copies', 'x3-2-r-copies', 'x3-2-a-nothing', 'x3-2-r-nothing', 'x3-2-a-every', 'x3-2-r-every'].map(id => [id, 'said at exercise 3’s start']))
};

// ---------------------------------------------------------------- The paths

const u = event => ({ phase: 'understand', event });
const r = event => ({ phase: 'requirements', event });
const d = event => ({ phase: 'design', event });
const e = event => ({ phase: 'ending', event });
const edit = op => d({ kind: 'edit', edit: op });
const refusedEdit = op => ({ ...edit(op), refused: true });

// Sophia's opening, Kite's walk (heard at the hand-over), the search in any order, Kite's question, the move.
const OPENING = [u({ kind: 'line', line: 5 }), u({ kind: 'close' }), u({ kind: 'handover' })];
const UNDERSTAND = [
  ...OPENING, u({ kind: 'pipe', pipe: 1 }), u({ kind: 'pipe', pipe: 2 }), u({ kind: 'answer', answer: 'a-cal-checksum' }), u({ kind: 'answer', question: 'measure', answer: 'a-measure-zero' }),
  u({ kind: 'change', choice: 'move' }),
  u({ kind: 'move', edit: { op: 'move', node: 'optical2-dropA', before: 'optical1-calibrateA' } }),
  u({ kind: 'fix-predicted', answer: [5, 7] }), u({ kind: 'replay' }), u({ kind: 'show-sophia' }), u({ kind: 'answer', question: 'order', answer: 'a-order-checksum' }),
];
const UNDERSTAND_CAREFUL = [
  // Every kind of line pressed, the question to Sophia, then the search from Report backwards with every filter.
  u({ kind: 'line', line: 3 }), u({ kind: 'line', line: 7 }), u({ kind: 'line', line: 8 }), u({ kind: 'line', line: 5 }), u({ kind: 'ask', id: 'u-q-before' }),
  u({ kind: 'close' }), u({ kind: 'handover' }), u({ kind: 'ask', id: 'u-q-start' }),
  ...['calibrateA', 'dropA', 'measureA', 'detect', 'count'].map(filter => u({ kind: 'box', filter })),
  u({ kind: 'pipe', pipe: 6 }), u({ kind: 'pipe', pipe: 5 }), u({ kind: 'pipe', pipe: 4 }), u({ kind: 'pipe', pipe: 3 }), u({ kind: 'pipe', pipe: 2 }), u({ kind: 'pipe', pipe: 1 }),
  u({ kind: 'answer', answer: 'a-cal-repaired' }), u({ kind: 'answer', answer: 'a-cal-count' }), u({ kind: 'answer', answer: 'a-cal-checksum' }), u({ kind: 'answer', question: 'measure', answer: 'a-measure-skip' }), u({ kind: 'answer', question: 'measure', answer: 'a-measure-short' }), u({ kind: 'answer', question: 'measure', answer: 'a-measure-zero' }), u({ kind: 'change', choice: 'change' }), u({ kind: 'replay' }),
  u({ kind: 'move', edit: { op: 'move', node: 'optical3-measureA', before: 'optical1-calibrateA' } }),
  u({ kind: 'move', edit: { op: 'move', node: 'optical2-dropA', after: 'optical3-measureA' } }),
  u({ kind: 'move', edit: { op: 'move', node: 'optical2-dropA', before: 'optical1-calibrateA' } }),
  u({ kind: 'fix-predicted', answer: [5] }), u({ kind: 'replay' }),
  u({ kind: 'move', edit: { op: 'move', node: 'optical2-dropA', after: 'optical1-calibrateA' } }),
  u({ kind: 'move', edit: { op: 'move', node: 'optical2-dropA', before: 'optical1-calibrateA' } }),
  u({ kind: 'show-sophia' }), u({ kind: 'answer', question: 'order', answer: 'a-order-broke' }), u({ kind: 'answer', question: 'order', answer: 'a-order-kind' }),
  u({ kind: 'answer', question: 'order', answer: 'a-order-checksum' }),
];
const talk = (who, asks) => [r({ kind: 'talk', who }), ...asks.map(id => r({ kind: 'ask', id })), r({ kind: 'thanks' })];
const card = (scenario, part, id) => r({ kind: 'card', scenario, part, card: id });
/**
 * The scenarios filled right. `ask`: Sophia's answers the two performance measures need and the student did not ask in
 * her talk: Kite sends them back to her before the cards (pedagogy review, finding 4).
 */
const scenariosRight = (ask = []) => [
  r({ kind: 'scenarios' }), card('changing', 'stimulus', 'next-instrument'), card('changing', 'measure', 'minutes'),
  ...(ask.length ? talk('sophia', ask) : []),
  r({ kind: 'card', scenario: 'late-heat', part: 'environment', card: 'buoy' }), card('late-heat', 'measure', 'nine-in-ten'), card('no-heat', 'measure', 'next-burst'), r({ kind: 'show' }),
];
const SCENARIOS_RIGHT = scenariosRight();
const MALIK = [r({ kind: 'malik' }), r({ kind: 'malik-done' })];
// Mara asked only what the first scenario's cards rest on: what is coming, and Kite's minutes (play-through 5, item 1).
const REQUIREMENTS_SHORT = [...talk('sophia', ['s-q-see']), ...talk('mara', ['m-q-after', 'm-q-time']), ...MALIK, r({ kind: 'sort', group: 'need' }), ...scenariosRight(['s-q-every', 's-q-when'])];
// The fewest words: every question the scenarios' cards rest on asked in the first talk, so nobody sends the student back.
const REQUIREMENTS_SHORTEST = [...talk('sophia', ['s-q-see', 's-q-every', 's-q-when']), ...talk('mara', ['m-q-after', 'm-q-time']), ...MALIK, ...SCENARIOS_RIGHT];
// Mara asked one question, then sent back to her for what the first scenario needs, one answer at a time.
const SENT_BACK_TO_MARA = [r({ kind: 'scenarios' }), ...talk('mara', ['m-q-after']), ...talk('mara', ['m-q-time'])];
// Mara asked about the format and Kite's minutes: Kite names what is coming as the one thing still missing.
const REQUIREMENTS_TIME_ONLY = [...talk('sophia', ['s-q-see', 's-q-every', 's-q-when']), ...talk('mara', ['m-q-format', 'm-q-time']), ...MALIK,
  r({ kind: 'scenarios' }), ...talk('mara', ['m-q-after']), ...SCENARIOS_RIGHT.slice(1)];
// Sophia asked when and how many, not what she wants to see: Design's first goal says her heat column whole.
const REQUIREMENTS_NO_SEE = [...talk('sophia', ['s-q-every', 's-q-when']), ...talk('mara', ['m-q-format']), ...MALIK, ...SENT_BACK_TO_MARA, ...SCENARIOS_RIGHT.slice(1)];
const REQUIREMENTS_CAREFUL = [
  ...talk('mara', ['m-q-format', 'm-q-data', 'm-q-time', 'm-q-after', 'm-q-where']), ...talk('sophia', ['s-q-see', 's-q-when', 's-q-every']),
  ...MALIK, r({ kind: 'sort', group: 'constraint' }), r({ kind: 'sort', group: 'need' }), r({ kind: 'scenarios' }), r({ kind: 'show' }),
  r({ kind: 'card', scenario: 'changing', part: 'stimulus', card: 'new-camera' }), r({ kind: 'card', scenario: 'changing', part: 'stimulus', card: 'damaged-frame' }),
  r({ kind: 'card', scenario: 'changing', part: 'measure', card: 'boxes' }), r({ kind: 'card', scenario: 'changing', part: 'measure', card: 'speed' }),
  r({ kind: 'card', scenario: 'late-heat', part: 'environment', card: 'whole' }),
  card('late-heat', 'measure', 'every-dim'), card('late-heat', 'measure', 'in-time'), card('no-heat', 'measure', 'by-dawn'), card('no-heat', 'measure', 'tenth'),
  ...SCENARIOS_RIGHT,
];

// Heat by two copies (Calibrate B, Measure B), then the laser by two (Drop C, Measure C): in time (review A1).
const HEAT_COPIES = [
  d({ kind: 'opened', what: 'add' }), edit({ op: 'add', filter: 'measureB', after: 'heat' }), edit({ op: 'add', filter: 'calibrateB', after: 'heat' }),
  d({ kind: 'opened', what: 'match' }), edit({ op: 'add', filter: 'match', after: 'detect' }), edit({ op: 'connect', from: 'measureB-1', to: 'match-1' }),
  // Match starts with no wait: no dim gets heat, and the wait is set from Mara's numbers.
  d({ kind: 'replay' }), edit({ op: 'window', node: 'match-1', ms: 600 }),
  d({ kind: 'replay' }), d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }), d({ kind: 'ask', id: 'd-g3-q' }),
];
const LASER_COPIES = [
  edit({ op: 'add', filter: 'measureC', after: 'laser' }), edit({ op: 'add', filter: 'dropC', after: 'laser' }), edit({ op: 'add', filter: 'match', after: 'match-1' }),
  edit({ op: 'window', node: 'match-2', ms: 0 }), edit({ op: 'connect', from: 'measureC-1', to: 'match-2' }),
  d({ kind: 'replay' }), d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }),
];
const ENDING = [
  e({ kind: 'answer', question: 'patch', answer: 'p-a-right' }), e({ kind: 'patch-decision', keep: true }), e({ kind: 'call' }),
  e({ kind: 'answer', question: 'power', answer: 'e2-a-right' }), e({ kind: 'answer', question: 'alarm', answer: 'pipe-battery' }), e({ kind: 'record', sentence: '' }),
  e({ kind: 'record', sentence: 'We left the laser uncalibrated; Sophia needs the change at a dim.' }),
];
// The record written whole the first time.
const ENDING_SHORT = ENDING.filter(step => step.event.sentence !== '');
const ENDING_WRONG = [
  e({ kind: 'answer', question: 'patch', answer: 'p-a-nothing' }), e({ kind: 'answer', question: 'patch', answer: 'p-a-right' }), e({ kind: 'patch-decision', keep: false }), e({ kind: 'call' }),
  e({ kind: 'answer', question: 'power', answer: 'e2-a-once' }), e({ kind: 'answer', question: 'power', answer: 'e2-a-right' }), e({ kind: 'answer', question: 'alarm', answer: 'pipe-after' }), e({ kind: 'answer', question: 'alarm', answer: 'pipe-panels' }), e({ kind: 'answer', question: 'alarm', answer: 'pipe-battery' }), e({ kind: 'record', sentence: 'We use Malik’s spare for the laser, and he can take it back.' }),
];

// The general chain, by single edits and hints; three copies of heat first, then Change to general.
const GENERAL = [
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }),
  d({ kind: 'opened', what: 'add' }), refusedEdit({ op: 'add', filter: 'drop', after: 'heat' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }),
  d({ kind: 'hint', strength: 'change' }),
  edit({ op: 'add', filter: 'calibrate', after: 'drop-1' }), edit({ op: 'add', filter: 'measure', after: 'calibrate-1' }),
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  d({ kind: 'replay' }), d({ kind: 'opened', what: 'match' }), refusedEdit({ op: 'connect', from: 'measure-1', to: 'detect' }),
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  edit({ op: 'window', node: 'match-1', ms: 400 }), d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }),
  // The third step names both costs and leaves the window to the student, who sets it.
  d({ kind: 'hint', strength: 'change' }), edit({ op: 'window', node: 'match-1', ms: 600 }), d({ kind: 'replay' }),
  // Holds: copies of Drop and Calibrate would cost less; the student looks at Change to general's price, then builds.
  d({ kind: 'not-yet' }), edit({ op: 'window', node: 'match-1', ms: 2000 }), d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }),
  d({ kind: 'hint', strength: 'change' }), edit({ op: 'window', node: 'match-1', ms: 600 }), d({ kind: 'replay' }), d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }), d({ kind: 'ask', id: 'd-g3-q' }),
  d({ kind: 'opened', what: 'add' }), edit({ op: 'add', filter: 'unpackC', after: 'laser' }), edit({ op: 'add', filter: 'calibrate', after: 'unpackC-1' }),
  // Measure put on the laser's readings, which are one number each already (play-through 5, item 4).
  refusedEdit({ op: 'add', filter: 'measure', after: 'calibrate-2' }),
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  ...['unpackC-1', 'drop-2', 'calibrate-2'].map(node => edit({ op: 'runs-on', node, processor: 2 })), d({ kind: 'ask', id: 'k-malik-a' }),
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'change' }),
  d({ kind: 'replay' }), d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }),
];
// Three copies of heat, red, then three copies of the laser: past dawn, built late.
const LATE = [
  d({ kind: 'opened', what: 'add' }), edit({ op: 'add', filter: 'measureB', after: 'heat' }), edit({ op: 'add', filter: 'calibrateB', after: 'heat' }),
  edit({ op: 'add', filter: 'dropB', after: 'heat' }), d({ kind: 'opened', what: 'match' }), edit({ op: 'add', filter: 'match', after: 'detect' }),
  edit({ op: 'connect', from: 'measureB-1', to: 'match-1' }), edit({ op: 'window', node: 'match-1', ms: 600 }),
  // Drop damaged A put back after Calibrate A, the order the student fixed in Understand: replayed, then undone.
  edit({ op: 'move', node: 'optical1-dropA', after: 'optical2-calibrateA' }), d({ kind: 'replay' }), d({ kind: 'undo' }),
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }),
  d({ kind: 'hint', strength: 'change' }), d({ kind: 'build', how: 'as-is' }), d({ kind: 'show-sophia' }), d({ kind: 'ask', id: 'd-g3-q' }),
  edit({ op: 'add', filter: 'measureC', after: 'laser' }), edit({ op: 'add', filter: 'calibrateC', after: 'laser' }), edit({ op: 'add', filter: 'dropC', after: 'laser' }),
  edit({ op: 'add', filter: 'match', after: 'match-1' }), edit({ op: 'window', node: 'match-2', ms: 600 }), edit({ op: 'connect', from: 'measureC-1', to: 'match-2' }),
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  d({ kind: 'build', how: 'late' }),
];
// The shared store, and its contrast replay.
const STORE = [
  edit({ op: 'add', filter: 'unpackB', after: 'heat' }), edit({ op: 'add', filter: 'calibrate', after: 'unpackB-1' }), edit({ op: 'general' }),
  edit({ op: 'add', filter: 'measure', after: 'calibrate-1' }), d({ kind: 'opened', what: 'store' }), refusedEdit({ op: 'remove', node: 'count' }),
  edit({ op: 'add', filter: 'store', after: 'detect' }), edit({ op: 'connect', from: 'measure-1', to: 'store-1' }), d({ kind: 'replay' }),
  d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }), d({ kind: 'ask', id: 'd-g3-q' }),
  edit({ op: 'add', filter: 'unpackC', after: 'laser' }), edit({ op: 'add', filter: 'drop', after: 'unpackC-1' }), edit({ op: 'connect', from: 'drop-1', to: 'store-1' }),
  d({ kind: 'replay' }), d({ kind: 'store-offer', accept: true }), d({ kind: 'store-predicted', answer: 'primes' }), d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }),
];

// A student who tries what the others do not: every hint before a replay, Ask and Skip, refused edits, heat without
// Calibrate, too short a window, a filter twice, the order broken twice, two waits in a row, the laser's Drop misplaced.
const concept = id => ({ concept: id });
const UNDERSTAND_SKIPPING = [
  // Line five first, then seven after it; the pipe after Calibrate before the one before it; the deck doubted.
  u({ kind: 'line', line: 5 }), u({ kind: 'line', line: 7 }), u({ kind: 'close' }), u({ kind: 'handover' }), u({ kind: 'box', filter: 'calibrateA' }), concept('filter'),
  concept('pipe'), u({ kind: 'pipe', pipe: 2 }), concept('stream'), u({ kind: 'pipe', pipe: 1 }), u({ kind: 'answer', answer: 'a-cal-count' }), u({ kind: 'answer', answer: 'a-cal-checksum' }), u({ kind: 'answer', question: 'measure', answer: 'a-measure-zero' }),
  u({ kind: 'change', choice: 'move' }), u({ kind: 'move', edit: { op: 'move', node: 'optical1-calibrateA', after: 'optical2-dropA' } }),
  u({ kind: 'fix-predicted', answer: 'skip' }), u({ kind: 'replay' }), u({ kind: 'show-sophia' }), u({ kind: 'answer', question: 'order', answer: 'a-order-checksum' }),
];
const SWEEP = [
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }), { skipLine: true },
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'change' }), d({ kind: 'undo' }), d({ kind: 'redo' }), d({ kind: 'undo' }),
  refusedEdit({ op: 'add', filter: 'dropB', after: 'camera' }), concept('port'), refusedEdit({ op: 'add', filter: 'dropA', after: 'optical3-measureA' }),
  d({ kind: 'hint', strength: 'change' }), refusedEdit({ op: 'remove', node: 'report' }),
  // Refusals answered from the edit made: a filter that reads one number put on raw frames, Measure A taken out, Unpack A
  // put before Drop damaged A.
  refusedEdit({ op: 'add', filter: 'detect', after: 'heat' }), refusedEdit({ op: 'remove', node: 'optical3-measureA' }),
  refusedEdit({ op: 'add', filter: 'unpackA', after: 'camera' }),
  d({ kind: 'opened', what: 'add' }), edit({ op: 'general' }), edit({ op: 'add', filter: 'unpackB', after: 'heat' }), edit({ op: 'add', filter: 'measure', after: 'unpackB-1' }),
  d({ kind: 'opened', what: 'match' }), concept('wait'), edit({ op: 'add', filter: 'match', after: 'detect' }), d({ kind: 'replay' }),
  // Match on the stage with its second port free: the hints name the open end and its port, and the change is undone.
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }), d({ kind: 'undo' }),
  refusedEdit({ op: 'connect', from: 'heat', to: 'match-1', port: 1 }),
  edit({ op: 'connect', from: 'measure-1', to: 'match-1' }),
  // The pipe deleted on the stage, and joined again.
  edit({ op: 'disconnect', from: 'measure-1', to: 'match-1' }), edit({ op: 'connect', from: 'measure-1', to: 'match-1' }),
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'replay' }),
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }), d({ kind: 'replay' }),
  d({ kind: 'hint', strength: 'look' }), edit({ op: 'window', node: 'match-1', ms: 400 }), d({ kind: 'replay' }),
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  edit({ op: 'add', filter: 'drop', after: 'optical1-dropA' }), d({ kind: 'replay' }),
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  edit({ op: 'add', filter: 'calibrate', after: 'optical2-calibrateA' }), d({ kind: 'replay' }), d({ kind: 'undo' }),
  edit({ op: 'move', node: 'optical1-dropA', after: 'optical3-measureA' }), d({ kind: 'replay' }),
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }), d({ kind: 'replay' }),
  edit({ op: 'move', node: 'optical2-calibrateA', after: 'optical3-measureA' }), d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'undo' }),
  edit({ op: 'remove', node: 'optical1-dropA' }), d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }),
  d({ kind: 'hint', strength: 'change' }),
  edit({ op: 'remove', node: 'optical2-calibrateA' }), d({ kind: 'replay' }), d({ kind: 'undo' }),
  edit({ op: 'window', node: 'match-1', ms: 600 }),
  d({ kind: 'replay' }), d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }), d({ kind: 'ask', id: 'd-g3-q' }),
  edit({ op: 'add', filter: 'unpackC', after: 'laser' }), edit({ op: 'add', filter: 'calibrate', after: 'unpackC-1' }), edit({ op: 'add', filter: 'drop', after: 'calibrate-2' }),
  edit({ op: 'add', filter: 'match', after: 'match-1' }), edit({ op: 'window', node: 'match-2', ms: 1500 }), edit({ op: 'connect', from: 'drop-2', to: 'match-2' }),
  ...['unpackC-1', 'calibrate-2', 'drop-2'].map(node => edit({ op: 'runs-on', node, processor: 2 })), d({ kind: 'ask', id: 'k-malik-b' }),
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  edit({ op: 'window', node: 'match-2', ms: 1500 }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'replay' }),
  // The third step names the costs of the laser's wait; the student takes it to none (it set it before, round 8).
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }), edit({ op: 'window', node: 'match-2', ms: 0 }), d({ kind: 'replay' }),
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }), d({ kind: 'replay' }),
  d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }),
];
const ENDING_OTHER = [
  e({ kind: 'answer', question: 'patch', answer: 'p-a-refuse' }), e({ kind: 'answer', question: 'patch', answer: 'p-a-right' }), e({ kind: 'patch-decision', keep: true }), e({ kind: 'call' }),
  e({ kind: 'answer', question: 'power', answer: 'e2-a-never' }), e({ kind: 'answer', question: 'power', answer: 'e2-a-right' }), e({ kind: 'answer', question: 'alarm', answer: 'pipe-panels' }), e({ kind: 'answer', question: 'alarm', answer: 'pipe-battery' }), e({ kind: 'record', sentence: 'The laser waits for its own readings, and Malik can take his spare back.' }),
];
// Match after Count bursts, from the first goal on, and the laser on the second processor.
const AFTER_COUNT = [
  edit({ op: 'add', filter: 'unpackB', after: 'heat' }), edit({ op: 'add', filter: 'calibrate', after: 'unpackB-1' }), d({ kind: 'general-declined' }),
  edit({ op: 'add', filter: 'measure', after: 'calibrate-1' }), edit({ op: 'general' }), d({ kind: 'opened', what: 'match' }), edit({ op: 'add', filter: 'match', after: 'count' }),
  // A wait too short for the stalls: too few dims with heat, and the three hints (the third sets 600 ms); then, holding,
  // a hint names the heat branch's missing Drop damaged.
  edit({ op: 'connect', from: 'measure-1', to: 'match-1' }), edit({ op: 'window', node: 'match-1', ms: 400 }), d({ kind: 'replay' }),
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }), d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }), d({ kind: 'ask', id: 'd-g3-q' }),
  // The laser without its Calibrate, on processor one: Match after Count holds there (the model study).
  edit({ op: 'add', filter: 'unpackC', after: 'laser' }), edit({ op: 'add', filter: 'drop', after: 'unpackC-1' }),
  edit({ op: 'add', filter: 'match', after: 'match-1' }), edit({ op: 'connect', from: 'drop-1', to: 'match-2' }),
  d({ kind: 'replay' }), d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }),
];
// The store with copies, the heat branch in the order of Understand's fault (Calibrate before Drop damaged): Kite
// names the risk, and the record keeps it.
const STORE_COPIES = [
  edit({ op: 'add', filter: 'measureB', after: 'heat' }), edit({ op: 'add', filter: 'dropB', after: 'heat' }), edit({ op: 'add', filter: 'calibrateB', after: 'heat' }),
  edit({ op: 'add', filter: 'store', after: 'detect' }), edit({ op: 'connect', from: 'measureB-1', to: 'store-1' }), d({ kind: 'replay' }),
  d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }), d({ kind: 'ask', id: 'd-g3-q' }),
  edit({ op: 'add', filter: 'measureC', after: 'laser' }), edit({ op: 'add', filter: 'dropC', after: 'laser' }), edit({ op: 'connect', from: 'measureC-1', to: 'store-1' }),
  d({ kind: 'replay' }), d({ kind: 'store-offer', accept: false }), d({ kind: 'build', how: 'build' }), d({ kind: 'show-sophia' }),
];
// Three copies for heat, built with changing it red; two for the laser are enough, and in time (review A1).
const COPIES_THREE = [
  ...LATE.slice(0, 12).filter(step => step.event.kind !== 'hint'), d({ kind: 'build', how: 'as-is' }), d({ kind: 'show-sophia' }), d({ kind: 'ask', id: 'd-g3-q' }),
  ...LASER_COPIES,
];
// Three copies of heat, then a swap to general filters begun with Unpack B in front of them (play-through 3, item 7):
// refused, the three hints name the way out, and the student takes it: the copies deleted, Unpack B and the general
// filters in their place.
const SWAP = [
  ...LATE.slice(0, 8), refusedEdit({ op: 'add', filter: 'unpackB', after: 'heat' }),
  d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  ...['dropB-1', 'calibrateB-1', 'measureB-1'].map(node => edit({ op: 'remove', node })),
  edit({ op: 'add', filter: 'unpackB', after: 'heat' }), edit({ op: 'add', filter: 'drop', after: 'unpackB-1' }),
  edit({ op: 'add', filter: 'calibrate', after: 'drop-1' }), edit({ op: 'add', filter: 'measure', after: 'calibrate-1' }),
  edit({ op: 'connect', from: 'measure-1', to: 'match-1' }),
  d({ kind: 'replay' }), d({ kind: 'build', how: 'as-is' }), d({ kind: 'show-sophia' }), d({ kind: 'ask', id: 'd-g3-q' }),
  ...LASER_COPIES,
];

export const PATHS = {
  // The shortest sensible path: the questions the scenarios need, two copies for heat and two for the laser.
  short: [...UNDERSTAND, ...REQUIREMENTS_SHORTEST, ...HEAT_COPIES, ...LASER_COPIES, ...ENDING_SHORT],
  // Look at the first wait result, then compare the budgets as soon as Kite offers to build.
  comparisons: [...UNDERSTAND, ...REQUIREMENTS_SHORTEST, ...HEAT_COPIES.map(step => ({ ...step, compare: step.event.kind === 'replay' })), ...LASER_COPIES, ...ENDING_SHORT],
  // As short, with Sophia sent back for the two measures and a record left blank the first time.
  'short-sent-back': [...UNDERSTAND, ...REQUIREMENTS_SHORT, ...HEAT_COPIES, ...LASER_COPIES, ...ENDING],
  careful: [...UNDERSTAND_CAREFUL, ...REQUIREMENTS_CAREFUL, ...GENERAL, ...ENDING_WRONG],
  late: [...UNDERSTAND, ...REQUIREMENTS_SHORT, ...LATE, ...ENDING],
  store: [...UNDERSTAND, ...REQUIREMENTS_TIME_ONLY, ...STORE, ...ENDING],
  'store-declined': [...UNDERSTAND, ...REQUIREMENTS_SHORT, ...STORE.map(step => (step.event?.kind === 'store-offer' ? d({ kind: 'store-offer', accept: false }) : step))
    .filter(step => step.event?.kind !== 'store-predicted'), ...ENDING_OTHER],
  sweep: [...UNDERSTAND_SKIPPING, ...REQUIREMENTS_SHORT, ...SWEEP, ...ENDING_OTHER],
  'after-count': [...UNDERSTAND, ...REQUIREMENTS_NO_SEE, ...AFTER_COUNT, ...ENDING],
  'copies-three': [...UNDERSTAND, ...REQUIREMENTS_SHORT, ...COPIES_THREE, ...ENDING],
  'store-copies': [...UNDERSTAND, ...REQUIREMENTS_SHORT, ...STORE_COPIES, ...ENDING_WRONG],
  swap: [...UNDERSTAND, ...REQUIREMENTS_SHORT, ...SWAP, ...ENDING],
};
/** A student who goes straight to Design: the chain as found, the crew's scenarios, the status note. */
export const SKIPPING_PATHS = { 'straight-to-design': [{ skipTo: 'design' }, d({ kind: 'replay' }), d({ kind: 'hint', strength: 'look' }),
  ...HEAT_COPIES.slice(0, 7), d({ kind: 'hint', strength: 'look' }), d({ kind: 'hint', strength: 'measure' }), d({ kind: 'hint', strength: 'change' }),
  ...HEAT_COPIES.slice(6), ...LASER_COPIES, ...ENDING] };
/**
 * What that walk finds: lines that use a term or a fact of a phase the student skipped. They are not recorded yet;
 * as in exercise 1 they are listed, and the phases that define them stay one press away on the strip.
 */
const TERMS = 'the style’s terms (filter, pipe, port, stream, source and sink) come with Understand, open at any time';
const FORMAT = 'the heat camera’s own format comes with Mara’s talk in Requirements (the status note names it)';
const PROCESSOR = 'the probe’s two processors come with Mara’s and Malik’s words in Requirements (the status note names them)';
const QUALITIES = 'modifiability and performance come with the scenarios in Requirements';
// Round 7: the chain's words (frame, checksum, filter, pipe) come with Understand's walk, open at any time.
const WALK_TERMS = 'the chain’s words (frame, checksum, filter, pipe) come with Kite’s walk in Understand, open at any time';
export const SKIPPING_BREAKS = Object.freeze({
  'h-broken-1': WALK_TERMS, 'rec-costs': WALK_TERMS, 'rec-issue': WALK_TERMS, 'rec-risk-nodrop': WALK_TERMS,
  'x-broken-order-skipped-1': WALK_TERMS, 'x-noheat-1': WALK_TERMS, 'd-fold': WALK_TERMS, 'd-palette-1b': WALK_TERMS, 'd-sources': WALK_TERMS,
  'k-rename': WALK_TERMS, 'k-rename-2': WALK_TERMS, 'x-heat-nodrop': WALK_TERMS,
  'note-skipped': TERMS, 'd-open-2': TERMS, 'h-open-1': TERMS,
  'h-broken-2': TERMS, 'd-g3-mara-2': FORMAT, 'd-g3-kite-1': PROCESSOR, 'x-hold-uncal': PROCESSOR, 'p-2': TERMS, 'p-r-right-copies': TERMS,
  'p-name': TERMS, 'e2-2': 'leans on a pipe keeping its items in order, which Understand says',
  'e2-r-right': TERMS, 'p-decide': FORMAT, 'p-a-right': FORMAT, 'rec-style-copies': TERMS, 'rec-fix': 'the checksum comes with Understand',
  'rec-heat-copies': TERMS, 'rec-laser': PROCESSOR, 'rec-sc-change': QUALITIES, 'rec-sc-perf': QUALITIES, 'rec-tc': FORMAT, 'rec-given': PROCESSOR,
  'rec-spare': PROCESSOR, 'rec-risk-patch': TERMS, 'rec-evidence': PROCESSOR,
});

// ---------------------------------------------------------------- The player

const PHASES = {
  understand: events => understandLinesAfter(events),
  requirements: events => requirementsLinesAfter(events),
};

/** What a path plays: every line in order with where it was said, the blocks before each act, and the design result. */
export function play(pathId) {
  const path = PATHS[pathId] ?? SKIPPING_PATHS[pathId];
  const moments = [], blocks = [];
  let pending = [];
  const events = { understand: [], requirements: [], design: [], ending: [] };
  let start = fixedChain(), opened = new Set(), result = null;
  const act = label => { if (pending.length) blocks.push({ act: label, lines: pending }); pending = []; };
  const hear = (list, where) => {
    for (const block of list) {
      for (const item of block.lines) { moments.push({ ...item, where }); pending.push(item); }
      act(block.act.label ?? block.act.kind);
    }
  };
  // Read every option and its feedback, including the paths that try a different answer.
  const compare = (id, question, where) => {
    const screen = (key, text) => ({ id: key, text, speaker: 'Screen' });
    hear([{ lines: [screen(id, [question.prompt, ...question.choices.map(choice => choice.label)].join(' '))], act: { kind: 'answer' } },
      { lines: [screen(id + '-feedback', question.choices.map(choice => choice.feedback).join(' '))], act: { kind: 'retry' } }], where);
  };
  for (const step of path) {
    if (step.skipTo) {
      start = asFound();
      hear([{ lines: [{ ...lineOf('note-skipped') }], act: { kind: 'next' } }], 'design, the phases before it skipped');
      continue;
    }
    if (step.concept) { hear(conceptBlocks(step.concept), 'Ask'); continue; }
    if (step.skipLine) { hear(skipBlocks(), 'Skip'); continue; }
    const { phase, event } = step;
    if (!opened.has(phase)) {
      opened.add(phase);
      if (phase === 'design' && !path[0].skipTo) start = fixedChain();
      if (phase === 'ending') result = designResult(events.design, { start });
      const opening = linesOf(phase, [], { start, result, ...designWords(events.requirements) });
      hear(opening, phase);
      const waiting = opening.at(-1)?.act;
      const auto = waiting?.event ?? (waiting?.kind === 'press-heat' ? { kind: 'opened', what: 'heat' } : null);
      if (auto) { events[phase].push(auto); hear(linesOf(phase, events[phase], { start, result, ...designWords(events.requirements) }), phase); }
    }
    // The prediction a pipe's first look asks first.
    if (phase === 'understand' && event.kind === 'pipe') {
      const asked = predictionBefore(events.understand, event.pipe);
      if (asked) hear([{ lines: [{ ...lineOf(asked.id) }], act: { kind: 'predict' } }], phase);
    }
    events[phase].push(event);
    let reply = linesOf(phase, events[phase], { start, result, ...designWords(events.requirements) });
    hear(reply, phase);
    if (step.compare) {
      for (const option of comparisonsFor(designState(events.design, { start }))) {
        const example = option.open();
        const setup = { id: example.questions[0].id + '-setup', text: [example.title, option.current, example.setup].join(' '), speaker: 'Screen' };
        hear([{ lines: [setup], act: { kind: 'read' } }], option.label);
        for (const question of example.questions) compare(question.id, question, option.label);
      }
    }
    // Sophia's hand-over: Kite's walk, step by step with Next, then the search's task (new-instrument-board.mjs stops).
    if (phase === 'understand' && event.kind === 'handover') {
      hear(WALK.map(step => ({ lines: step.lines.map(id => ({ ...lineOf(id) })), act: { kind: 'next' } })), 'the walk');
      hear([{ lines: ['u-task-1', 'u-task-2'].map(id => ({ ...lineOf(id) })), act: { kind: 'search' } }], 'the search');
    }
    // The keys that only move on (read the table, take a call, show the patch, find the heat camera): the student
    // presses them as they come, so a path does not spell them out.
    for (let guard = 0; guard < 4; guard++) {
      const waiting = reply.at(-1)?.act;
      const auto = waiting?.event ?? (waiting?.kind === 'press-heat' ? { kind: 'opened', what: 'heat' } : null);
      if (!auto) break;
      events[phase].push(auto);
      reply = linesOf(phase, events[phase], { start, result, ...designWords(events.requirements) });
      hear(reply, phase);
    }
    // A path's edit is meant to be made, unless it says it is refused: a typo in a path fails loudly.
    if (phase === 'design' && event.kind === 'edit' && !step.refused) {
      const refusal = designState(events.design, { start }).lastRefusal;
      if (refusal) throw new Error(`${pathId}: edit ${JSON.stringify(event.edit)} refused: ${refusal.refused.reason}`);
    }
  }
  act('end');
  const record = result && draftRecord(result, { start, patchKept: endingState(events.ending ?? []).patchKept ?? true });
  if (record) for (const item of [...record.lines, { id: 'record-model', speaker: 'Record', text: record.model }, ...record.checks]) moments.push({ ...item, where: 'the record' });
  if (result?.finished && !path[0].skipTo) compare('camera-choice', cameraPrediction(result.design, endingState(events.ending).patchKept).prediction, 'the replacement camera in exercise 4');
  return { moments, blocks, result };
}
function linesOf(phase, list, { start, result, renamed = true, heardSee = true }) {
  if (PHASES[phase]) return PHASES[phase](list);
  if (phase === 'design') return designLinesAfter(list, { start, renamed, heardSee });
  return endingLinesAfter(list, result, { start });
}

/** Of `byList`, the line the path plays first, in the order it plays them; 'end' if it plays none. */
const firstPlayed = (byList, order) => byList.filter(id => order.has(id)).sort((a, b) => order.get(a) - order.get(b))[0] ?? 'end';

/** The ledger of one path, in student-ledger.mjs's shape, ready for walkProblems. */
export function ledgerFor(pathId) {
  const { moments: heard } = play(pathId);
  const seen = new Map();
  const moments = heard.map(item => {
    const count = (seen.get(item.id) ?? 0) + 1;
    seen.set(item.id, count);
    return { id: count === 1 ? item.id : `${item.id}#${count}`, lineId: item.id, where: item.where, speaker: item.speaker,
      text: () => [item.text], ...(QUESTIONS[item.id] && { question: true, needs: QUESTIONS[item.id] }) };
  });
  moments.push({ id: 'end', lineId: 'end', where: 'after the exercise', text: () => [] });
  const order = new Map(moments.map((item, index) => [item.id, index]));
  const resolve = items => items.map(item => ({ ...item, by: firstPlayed(item.by, order) }));
  return { vocabulary: resolve(vocabulary), facts: resolve(facts), findings: resolve(findings), moments, units: Object.keys(worthFindingOut), worthFindingOut };
}

/** Spoken words on a path: Kite's and the crew's, as said. */
export const spokenWords = pathId => play(pathId).moments.filter(isSpoken).reduce((sum, item) => sum + wordsIn(item.text), 0);
