// Exercise 2 on one board, phase 1, Understand: the burst of twelve (script section 3). The chain as found is on the
// stage, read-only but for one move; the student presses boxes and pipes, predicts, moves one filter and replays the
// whole count. Pure: the phase's state and Kite's replies are derived from the student's acts alone, which the board
// keeps and saves, so a reload resumes where the student was.
//
// The acts (events), in order:
//   { kind: 'line', line }            a report line pressed in Sophia's opening (any line; five is the one she means)
//   { kind: 'close' }                 Go on after Sophia's two closing lines (and her answer, if asked)
//   { kind: 'handover' }              Go on after her last line: the report goes to the deck and Kite takes over
//   { kind: 'ask', id }               a student question picked: 'u-q-before' (Sophia), 'u-q-start'
//   { kind: 'box', filter }           a box pressed in the search, by its filter: 'calibrateA', 'dropA', 'measureA', 'detect', 'count'
//   { kind: 'pipe', pipe }            a pipe looked into in the search, 1 to 6 along the chain as found, in any order
//   { kind: 'answer', question, answer }  one of Kite's questions answered: 'calibrate' (the default) or 'order'
//   { kind: 'change', choice }        "What would you change?": 'move' or 'change'
//   { kind: 'move', edit }            a Move before or after (new-instrument-board-edits.mjs)
//   { kind: 'fix-predicted', answer } the lines expected to change: an array of line numbers, 'none' or 'skip'
//   { kind: 'replay' }                Replay the whole count
//   { kind: 'show-sophia' }
import { lastNight } from './new-instrument-board-recordings.mjs';
import { asFound, boardDesign } from './new-instrument-board-design.mjs';
import { replay } from './new-instrument-board-replay.mjs';
import { KIND_WORDS, applyEdit, sameDesign, studioRefusalPhrase } from './new-instrument-board-edits.mjs';
import { FILTERS, KINDS } from './new-instrument-board-filters.mjs';
import { LINES, PREDICTIONS, WALK } from './new-instrument-board-script.mjs';
import { GO_ON, block, pagedAll, said, saidAll } from './new-instrument-board-lines.mjs';

/** The chain once Drop damaged A is before Calibrate A: the order the phase ends with. */
export const fixedChain = () => boardDesign({ optical: 'legacy' });
/** The report lines that change with the fix: the bursts of eleven and seventeen. */
export const CHANGED_LINES = Object.freeze([5, 7]);
const LINE_FIVE = 5;
/** The six pipes of the chain as found, numbered from the camera. */
const AS_FOUND_PIPES = Object.freeze(['camera', 'optical1-calibrateA', 'optical2-dropA', 'optical3-measureA', 'detect', 'count']
  .map((from, i, all) => `${from}->${all[i + 1] ?? 'report'}`));

const reports = new Map();
/** The whole count replayed through `design`, once per design. */
function replayed(design) {
  const key = JSON.stringify(design);
  if (!reports.has(key)) reports.set(key, replay(design, lastNight()));
  return reports.get(key);
}

/** Where the whole count's damaged frames are: the burst each falls in. */
export function damagedBursts() {
  const { star, sources } = lastNight();
  return sources.optical.filter(frame => frame.checksum < 0).map(frame => star.bursts.find(b => frame.t >= b.start - 1500 && frame.t <= b.end + 1500)?.count);
}

/** What the deck shows for pipe `number` of the chain as found: its stream's kind, items, and marked and dark frames. */
export function pipeReadout(design, key) {
  const pipe = replayed(design).pipes[key];
  if (!pipe) return null;
  const raw = /^[A-C]/.test(pipe.kind);
  return { key, kind: pipe.kind, words: KINDS[pipe.kind], items: pipe.items, ...(raw && { marked: pipe.marked, dark: pipe.dark }),
    ...(key === AS_FOUND_PIPES[0] && { markedIn: damagedBursts() }) };
}

/** The window of one burst on the Stream page: the burst, and this much before and after it. Chosen here only. */
export const BURST_MARGIN_MS = 500;
// The count of a burst leaves Count bursts a second and a half after its last dim: the tap runs on past the window.
const BURST_TAIL_MS = 3000;
const bursts = new Map();

/**
 * What went through pipe `key` during burst `n` (1 for the first) of the whole count, replayed through `design`: for a
 * pipe of frames their number, how many fail their checksum and which are black (their place in the burst); for
 * numbers each value in order; for dims each one's length in seconds; for bursts the count. Items are counted by their
 * own time, so the window is the same in every pipe.
 */
export function burstReadout(design, key, n) {
  const recording = lastNight();
  const burst = recording.star.bursts[n - 1];
  const from = burst.start - BURST_MARGIN_MS, to = burst.end + BURST_MARGIN_MS;
  const cacheKey = JSON.stringify([design, n]);
  if (!bursts.has(cacheKey)) bursts.set(cacheKey, replay(design, recording, { tap: { fromMs: from, toMs: to + BURST_TAIL_MS, keep: true } }).tap.items);
  const items = bursts.get(cacheKey).filter(entry => entry.pipe === key && entry.item.t >= from && entry.item.t <= to);
  const first = items[0]?.item;
  if (!first) return { key, burst: n, empty: true };
  if (first.kind === 'sample') return { key, burst: n, numbers: items.map(entry => entry.item.value) };
  if (first.kind === 'dim') return { key, burst: n, dims: items.map(entry => (entry.item.end - entry.item.t) / 1000) };
  if (first.kind === 'burst') return { key, burst: n, count: first.count };
  return { key, burst: n, frames: items.length, failing: items.filter(entry => entry.damaged).length,
    black: items.map((entry, index) => (entry.dark ? index : -1)).filter(index => index >= 0) };
}

/**
 * What the walk shows under a pipe (script WALK `sample.show`), from the star's first burst through the chain as found:
 * frames as a strip of small pictures, the numbers as a chart with the first of them, the dims, the count.
 */
export function walkSample(show, key) {
  const readout = burstReadout(asFound(), key, 1);
  if (show === 'frames') return { text: 'frames, 20 a second', tiles: { count: 12, dark: [] } };
  if (show === 'numbers') {
    const values = readout.numbers.map(value => Math.round(value));
    const dips = values.filter((value, index) => value < 200 && (values[index - 1] ?? 999) >= 200).length;
    // The first numbers shown start just before the first dip, so a bright reading and a covered one are both among them.
    const from = Math.max(0, values.findIndex(value => value < 200) - 4);
    return { text: `${values.slice(from, from + 8).join(' ')} …`, chart: { values, alt: `The first burst’s brightness: about 360, with ${dips} dips to about 40` } };
  }
  if (show === 'dims') return { text: readout.dims.map(() => 'dim').join(' · ') };
  return { text: String(readout.count) };
}

/**
 * The walk's samples under the pipes, for the stops done (`done`, the board's '<beat>/<stop>' keys), keyed
 * 'from->to': each sample once its step is reached, and none once the walk is over. The samples are burst one, and in
 * the search the deck shows burst five (play-through 4, item 13: "dim · dim" and "2" stood beside "The count: 12").
 */
export function walkSamples(done) {
  const seen = new Set(done);
  const reached = WALK.findIndex(step => !seen.has(`chain/${step.id}`));
  if (reached < 0) return {};
  return Object.fromEntries(WALK.slice(0, reached + 1).filter(step => step.sample)
    .map(({ sample }) => [`${sample.from}->${sample.to}`, walkSample(sample.show, `${sample.from}->${sample.to}`)]));
}

/**
 * The phase's state after `events`: the design on the stage, what the student has pressed and seen, and what the
 * board offers (the move, the replay, the concepts Ask can explain, a prediction before a pipe's first look).
 */
export function understandState(events) {
  let design = asFound();
  // The designs before each move, for Undo on the stage.
  const before = [];
  // What the deck shows: the chain as last replayed, so a move is seen in the report only after its replay.
  let replayed = design;
  let lineFive = false, moved = false, fixShown = false, refusals = 0, sophiaShown = false, fixPredicted = null, foundSaid = false;
  let closed = false, handedOver = false, changeChoice = null, movedOnce = false;
  const asked = new Set(), boxes = new Set(), looked = new Set(), lines = new Set();
  // Kite's two questions, each answered until its right answer is found: the answers tried, and whether it was.
  const tries = Object.fromEntries(Object.keys(QUESTIONS).map(name => [name, { tried: new Set(), right: false }]));
  let lastMove = null;
  for (const event of events) {
    if (event.kind === 'line' && !handedOver) {
      lines.add(event.line);
      if (event.line === LINE_FIVE) lineFive = true;
    } else if (event.kind === 'close' && lineFive) closed = true;
    else if (event.kind === 'handover' && closed) handedOver = true;
    else if (event.kind === 'ask') asked.add(event.id);
    else if (event.kind === 'box') boxes.add(event.filter);
    else if (event.kind === 'pipe' && handedOver && sameDesign(design, asFound())) looked.add(event.pipe);
    // Kite's question on Calibrate is answered until the right answer is found: a wrong one is tried and stays out.
    else if (event.kind === 'answer' && QUESTIONS[event.question ?? 'calibrate'] && asks(event.question ?? 'calibrate', { sophiaShown, looked, tries })) {
      const question = event.question ?? 'calibrate';
      const answer = QUESTIONS[question].keyOf(event.answer);
      const record = tries[question];
      if (record.right || !QUESTIONS[question].answers.includes(event.answer)) continue;
      if (answer === QUESTIONS[question].right) record.right = true; else record.tried.add(answer);
    }
    else if (event.kind === 'change' && tries.measure.right && !changeChoice) changeChoice = event.choice;
    else if (event.kind === 'move') {
      movedOnce = true;
      const result = applyEdit(design, event.edit);
      if (result.refused) { refusals += 1; lastMove = { refused: result.refused }; continue; }
      const was = design;
      before.push(design);
      design = result.design;
      const fixed = sameDesign(design, fixedChain());
      lastMove = { fixed, back: !fixed && sameDesign(design, asFound()) && !sameDesign(was, design), same: sameDesign(was, design) };
      if (fixed) moved = true;
    } else if (event.kind === 'undo' && before.length) {
      design = before.pop();
      lastMove = { undone: true, fixed: sameDesign(design, fixedChain()) };
    } else if (event.kind === 'fix-predicted') fixPredicted = event.answer;
    else if (event.kind === 'replay') {
      replayed = design;
      if (sameDesign(design, fixedChain())) fixShown = true;
    }
    else if (event.kind === 'show-sophia') sophiaShown = true;
  }
  const fixed = sameDesign(design, fixedChain());
  const done = tries.order.right;
  const calAnswer = tries.calibrate.right ? QUESTIONS.calibrate.right : null;
  foundSaid = Boolean(changeChoice);
  return {
    design, replayed, fixed, done, lineFive, lines, closed, handedOver, asked, boxes, looked, moved, fixShown, sophiaShown, refusals, lastMove, fixPredicted, foundSaid,
    calAnswer, calTried: tries.calibrate.tried, orderTried: tries.order.tried, measureTried: tries.measure.tried, measured: tries.measure.right, changeChoice, movedOnce,
    // The ports are drawn from the first move on (refused or not): the move's reply explains them.
    controls: { pipes: handedOver, move: foundSaid, replay: foundSaid, ports: movedOnce },
    concepts: [...(handedOver ? ['filter', 'pipe', 'stream'] : []), ...(movedOnce ? ['port'] : [])],
  };
}

/**
 * Kite's two questions in Understand, each with its line, its answers (the student's lines) and the right one. A wrong
 * answer gets its feedback, `u-<prefix>-<key>`, and the others stay to be tried (pedagogy review, finding 2).
 * - calibrate: what Calibrate did, once the pipes on either side of it are seen.
 * - order: why the order mattered when both filters fit either way, once Sophia has the primes again (it was the
 *   student's own question to Kite before).
 */
const question = (prompt, prefix, keys, right) => Object.freeze({ kind: 'answer', prompt, prefix, right, answers: keys.map(key => `a-${prefix}-${key}`),
  keyOf: id => id.replace(new RegExp(`^a-${prefix}-`), '') });
const QUESTIONS = Object.freeze({
  calibrate: question('q-calibrate', 'cal', ['repaired', 'checksum', 'count'], 'checksum'),
  order: question('q-order', 'order', ['broke', 'checksum', 'kind'], 'checksum'),
  // What Measure makes of a black frame, asked once Calibrate's answer is found (pedagogy review, finding 8: it was said).
  measure: question('q-measure', 'measure', ['skip', 'zero', 'short'], 'zero'),
});
/** Whether question `name` is open: Calibrate's once both its pipes are seen, Measure's after it, the order's after Sophia. */
const asks = (name, { sophiaShown, looked, tries }) => (name === 'order' ? sophiaShown : name === 'measure' ? tries.calibrate.right : asksCalibrate(looked));
/** The act of a question: its answers not yet tried. */
const askNow = (name, tried) => ({ kind: 'answer', question: name, prompt: QUESTIONS[name].prompt,
  answers: QUESTIONS[name].answers.filter(id => !tried.has(QUESTIONS[name].keyOf(id))) });
/** Kite asks what Calibrate did once the pipe before it (1) and the pipe after it (2) have both been looked into. */
const asksCalibrate = looked => looked.has(1) && looked.has(2);

/** Every pipe can be looked into in the search, in any order, from the camera's to Report's. */
export const openPipes = events => (understandState(events).handedOver ? [1, 2, 3, 4, 5, 6] : []);
/** No prediction before a pipe in the search (round 7): the deck shows what went through it. */
export const predictionBefore = () => null;

const ACTS = Object.freeze({
  pressLine: { kind: 'press-line', line: LINE_FIVE, task: 'findLine' },
  handover: { kind: 'handover', label: 'Go on' },
  search: { kind: 'search', ask: ['u-q-start'] },
  change: { kind: 'change', answers: ['a-change-move', 'a-change-change'] },
  move: { kind: 'move', label: 'Move before or after' },
  replay: { kind: 'replay', label: 'Replay the whole count' },
  showSophia: { kind: 'show-sophia', label: 'Show Sophia' },
  next: { kind: 'next-phase', label: 'On to Requirements' },
});
const ask = (id, also = {}) => ({ kind: 'ask', ask: [id], ...also });
const filterName = filter => FILTERS[filter].job;

/** What is said when the phase opens, before the student's first act: Sophia, the report, and her task. */
export const understandOpening = () => pagedAll([block(saidAll(['u-open-1', 'u-open-1b', 'u-open-2', 'u-open-3', 'u-open-3b']), ACTS.pressLine)]);
/** Sophia's closing pair waits for Go on, or for the student's question first. */
const closing = state => ({ kind: 'sophia-close', ask: state.asked.has('u-q-before') ? [] : ['u-q-before'] });

/** Kite's and the crew's reply to the last of `events`, as blocks (new-instrument-board-lines.mjs). */
export function understandLinesAfter(events) {
  if (!events.length) return understandOpening();
  const event = events.at(-1);
  const before = understandState(events.slice(0, -1));
  const state = understandState(events);
  return pagedAll(reply(event, before, state, events));
}

/** What the student can do now, once the reply has been said: the act the phase waits for. */
function waiting(state) {
  if (!state.lineFive) return ACTS.pressLine;
  if (!state.closed) return closing(state);
  if (!state.handedOver) return ACTS.handover;
  if (!asksCalibrate(state.looked)) return state.asked.has('u-q-start') ? { ...ACTS.search, ask: [] } : ACTS.search;
  if (!state.calAnswer) return askNow('calibrate', state.calTried);
  if (!state.measured) return askNow('measure', state.measureTried);
  if (!state.changeChoice) return ACTS.change;
  if (!state.moved && !state.fixed) return ACTS.move;
  if (state.fixed && state.fixPredicted === null && !state.fixShown) return { kind: 'predict-fix', keys: PREDICTIONS['q-fix'] };
  if (!state.fixShown) return ACTS.replay;
  if (!state.sophiaShown) return ACTS.showSophia;
  if (!state.done) return askNow('order', state.orderTried);
  return ACTS.next;
}

function reply(event, before, state, events) {
  const act = waiting(state);
  switch (event.kind) {
    case 'line': return lineReply(event.line, before, state, act);
    case 'close': return state.closed && !before.closed ? [block([said('u-close-3')], ACTS.handover)] : [];
    case 'handover': return state.handedOver && !before.handedOver ? [block([], act)] : [];
    case 'ask': {
      if (before.asked.has(event.id)) return [];
      if (event.id === 'u-q-before') return [block(saidAll(['u-q-before', 'u-a-before']), act)];
      if (event.id === 'u-q-start') return [block(saidAll(['u-q-start', 'u-a-start']), act)];
      return [];
    }
    case 'box': {
      if (!before.handedOver || before.boxes.has(event.filter) || !LINES[`u-more-${event.filter}`]) return [];
      return [block([said(`u-more-${event.filter}`)], act)];
    }
    case 'pipe': return pipeReply(event, before, state, act);
    case 'answer': {
      const name = event.question ?? 'calibrate';
      const { prefix, right } = QUESTIONS[name] ?? {};
      const field = { calibrate: ['calTried', 'calAnswer'], order: ['orderTried', 'done'], measure: ['measureTried', 'measured'] }[name] ?? [];
      const [triedBefore, triedNow] = [before[field[0]], state[field[0]]];
      const [rightBefore, rightNow] = [before[field[1]], state[field[1]]];
      if (!prefix || rightBefore) return [];
      // A wrong answer: its feedback, and the answers left stay to be tried (pedagogy review, finding 2).
      const tried = [...triedNow].find(answer => !triedBefore.has(answer));
      if (tried) return [block(saidAll([`a-${prefix}-${tried}`, `u-${prefix}-${tried}`]), act)];
      if (!rightNow) return [];
      // The order's answer is the student's own words: Kite only confirms it (round 8's word pass).
      const explained = { order: [], calibrate: ['u-cal-why', 'q-measure'], measure: ['u-change-q'] }[name];
      return [block(saidAll([`a-${prefix}-${right}`, `u-${prefix}-${right}`, ...explained]), act)];
    }
    case 'change': {
      if (!state.changeChoice || before.changeChoice) return [];
      const said = state.changeChoice === 'change' ? ['u-change-change-1', 'u-change-change-2', 'u-change-change-3', 'u-change-move'] : ['u-change-move'];
      return [block(saidAll([`a-change-${state.changeChoice}`, ...said]), act)];
    }
    case 'move': return moveReply(state, act, before);
    case 'undo': return state.lastMove?.undone ? [block([said('x-undone')], act)] : [];
    case 'studio-refused': return [block([said('x-refused-fixed', { reason: studioRefusalPhrase(event.code) })], act)];
    // A line with the key, so the card is not a key alone (play-through 4, item 17).
    case 'fix-predicted': return [block([said('u-replay-go')], ACTS.replay)];
    case 'replay': return replayReply(before, state, act);
    // Kite asks why the order mattered, now that the fix has worked (it was the student's question before).
    case 'show-sophia': return before.sophiaShown ? [] : [block(saidAll(['u-sophia-fixed', 'u-cause', 'q-order']), act)];
    default: return [];
  }
}

/**
 * Sophia's reply to a report line pressed in the opening: five is the one she means, and her closing lines follow it;
 * seven is wrong too (before five she points up to it, after five she counts two wrong lines); eight is the right
 * nineteen; any other line is right. Each line is answered the first time it is pressed.
 */
function lineReply(line, before, state, act) {
  if (before.handedOver || before.lines.has(line)) return [];
  if (line === LINE_FIVE) return [block(saidAll(['u-line-5', 'u-close-1', 'u-close-2']), act)];
  if (line === 7) return [block([said(before.lineFive ? 'u-line-7-after' : 'u-line-7-first')], act)];
  if (line === 8) return [block([said('u-line-8')], act)];
  return [block([said('u-line-other')], act)];
}

/**
 * A pipe's first look in the search, in any order: Kite's line for it, and the deck shows what went through it during
 * burst five. Kite asks what Calibrate did once the pipes on either side of it have both been seen; after four pipes
 * without both, he says to compare them. A look after the move shows only the stream.
 */
function pipeReply(event, before, state, act) {
  if (!before.handedOver || !sameDesign(before.design, asFound()) || before.looked.has(event.pipe) || !LINES[`u-see-${event.pipe}`]) return [];
  const lines = [said(`u-see-${event.pipe}`)];
  if (asksCalibrate(state.looked) && !asksCalibrate(before.looked)) lines.push(said('q-calibrate'));
  else if (!asksCalibrate(state.looked) && state.looked.size === 4) lines.push(said('u-hint-compare'));
  return [block(lines.map(item => ({ ...item, deck: 'stream', pipe: AS_FOUND_PIPES[event.pipe - 1] })), act)];
}

function moveReply(state, act, before) {
  const move = state.lastMove;
  // The first move, refused or not, turns the ports on: Kite says what they are before anything names them.
  const ports = before.movedOnce ? [] : [said('u-ports')];
  const withPorts = blocks => (ports.length && blocks.length ? [{ ...blocks[0], lines: [...ports, ...blocks[0].lines] }, ...blocks.slice(1)] : blocks);
  return withPorts(moveLines(move, state, act));
}
/**
 * The values of Kite's words for a refused move in Understand. No "A": the formats come with Mara (Requirements), and
 * the filters take their letter then (play-through 5, item 15: the stage's bar showed it).
 */
export const moveRefusalValues = refused => ({ reason: refused.reason.replace(/\.$/, ''), filter: refused.filter?.replace(/ A$/, ''), carries: KIND_WORDS[refused.carries] });

function moveLines(move, state, act) {
  if (move.refused) {
    const values = moveRefusalValues(move.refused);
    // A move whose kinds disagree is explained by its ports; any other refusal is one fixed phrase.
    const id = !move.refused.carries ? 'x-refused-fixed' : state.refusals === 1 ? 'u-refused-1' : 'u-refused-2';
    return [block([said(id, values)], act)];
  }
  if (move.fixed && !state.fixShown && state.fixPredicted === null) return [block(saidAll(['u-moved', 'q-fix']), act)];
  if (move.fixed) return [block([said('u-moved')], act)];
  if (move.back && state.fixShown) return [block([said('u-move-back')], act)];
  return [];
}

function replayReply(before, state, act) {
  if (!state.fixed) return before.moved ? [] : [block([said('u-replay-early')], act)];
  if (before.fixShown) return [];
  const answer = state.fixPredicted;
  const expected = Array.isArray(answer) ? [...answer].sort((a, b) => a - b) : [];
  const id = expected.join() === CHANGED_LINES.join() ? 'u-fix-both' : expected.join() === '5' ? 'u-fix-five-only' : 'u-fix-other';
  return [block([{ ...said(id), deck: 'report' }, said('u-plausible'), said('u-count-lamp')], act)];
}

/** The report of the whole count through the design on the stage, line by line, for the deck. */
export function wholeCountReport(design) {
  return replayed(design).report.map(line => line.count);
}
export { AS_FOUND_PIPES, filterName };
