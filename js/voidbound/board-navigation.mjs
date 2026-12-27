/**
 * Moving between the phases of a board and among the stops already seen. Pure: it reads the board's data
 * (board-model.mjs) and the student's board state, and gives back where they are or the state after a move. Moving
 * never undoes a stop: `done` only grows.
 *
 * The board state gains `place` once the student first moves by themself:
 *   place: { phase, stops: { [phaseId]: '<beat>/<stop>' | null } }
 * `phase` is the phase on screen. `stops` has every phase visited since, with the seen stop the student is re-reading in
 * it, or null at its open stop. A state without `place` (a game that was only ever played forward, or saved before this
 * existed) is at its first open stop, as boardPosition says.
 */
import { boardPosition, emptyBoardState, located, stopKey } from './board-model.mjs';

/** The stops of a phase in order, each with its beat and key. */
export const stopsOf = (board, phaseId) => board.beats.filter(beat => beat.phase === phaseId)
  .flatMap(beat => beat.stops.map(stop => ({ beat, stop, key: stopKey(beat, stop) })));

const openIn = (board, state, phaseId) => stopsOf(board, phaseId).find(item => !state.done.includes(item.key)) ?? null;
/** Whether every stop of a phase is done; a phase without stops yet is not. */
export const phaseFinished = (board, state, phaseId) => stopsOf(board, phaseId).length > 0 && openIn(board, state, phaseId) === null;

/**
 * Where the student is: `{ phase, beat, stop, revisited }`, with `revisited` for a stop done before that they are
 * re-reading. A finished phase opens at the stop they left it at, else its last; one with a `holding` text (the last
 * phase, once the exercise is finished) shows that instead.
 */
export function shownPosition(board, state) {
  const { place } = state;
  if (!place) return { ...boardPosition(board, state), revisited: false };
  const at = (item, revisited) => ({ phase: place.phase, beat: item.beat.id, stop: item.stop.id, revisited });
  const stops = stopsOf(board, place.phase);
  const reread = stops.find(item => item.key === place.stops[place.phase] && state.done.includes(item.key));
  if (reread) return at(reread, true);
  const open = openIn(board, state, place.phase);
  if (open) return at(open, false);
  const { holding } = board.phases.find(phase => phase.id === place.phase);
  if (holding || !stops.length) return { phase: place.phase, beat: null, stop: null, holding: holding ?? '', revisited: false };
  return at(stops.at(-1), true);
}

const keyAt = position => (position.revisited ? `${position.beat}/${position.stop}` : null);

/** The state with the phase `phaseId` on screen, where the student left it; the phase left behind keeps its place too. */
export function goToPhase(board, state, phaseId) {
  const from = shownPosition(board, state);
  const stops = { ...state.place?.stops, [from.phase]: keyAt(from) };
  return { ...state, place: { phase: phaseId, stops: { ...stops, [phaseId]: stops[phaseId] ?? null } } };
}

const following = (board, phaseId) => board.phases[board.phases.findIndex(phase => phase.id === phaseId) + 1] ?? null;
const placeInPhase = (board, state) => {
  const position = shownPosition(board, state);
  const stops = stopsOf(board, position.phase);
  return { position, stops, index: stops.findIndex(item => item.beat.id === position.beat && item.stop.id === position.stop) };
};
const atStop = (state, phase, key) => ({ ...state, place: { phase, stops: { ...state.place?.stops, [phase]: key } } });

/**
 * Whether the phase on screen has a stop before the one shown that Back may go to. A stop that `holdsBack(state)`
 * keeps the student once its act has changed what the stops before it describe (exercise 2's search: the walk's
 * words over a chain already looked into or moved; play-through 3, item 14).
 */
export const canStepBack = (board, state) => {
  const { stops, index } = placeInPhase(board, state);
  return index > 0 && !stops[index]?.stop.holdsBack?.(state);
};
/** The state one stop back in the phase on screen, or `state` at its first stop (or at a stop that holds Back). */
export function stepBack(board, state) {
  const { position, stops, index } = placeInPhase(board, state);
  return canStepBack(board, state) ? atStop(state, position.phase, stops[index - 1].key) : state;
}
/**
 * The state one stop on from a stop being re-read: the next seen stop, then the open one; past the last stop of a
 * finished phase, the phase after it. At an open stop only its act moves on, so `state` comes back as it is.
 */
export function stepOn(board, state) {
  const { position, stops, index } = placeInPhase(board, state);
  if (!position.revisited) return state;
  const next = stops[index + 1];
  if (next) return atStop(state, position.phase, state.done.includes(next.key) ? next.key : null);
  const after = following(board, position.phase);
  return after ? goToPhase(board, state, after.id) : state;
}

/**
 * The state with the stops `keys` done. Once that finishes the phase on screen, a student who moved by themself goes on
 * to the phase after it, wherever they had been in it.
 */
export function completeStops(board, state, keys) {
  const before = shownPosition(board, state);
  const next = { ...state, done: [...new Set([...state.done, ...keys])] };
  if (!next.place || before.revisited || !phaseFinished(board, next, before.phase)) return next;
  const after = following(board, before.phase);
  return after ? goToPhase(board, next, after.id) : next;
}

/** The phases the student has been in: those on screen since they moved by themself, and those with a stop done. */
function visitedPhases(board, state) {
  const shown = shownPosition(board, state).phase;
  return board.phases.map(phase => phase.id).filter(id => id === shown || (state.place && id in state.place.stops)
    || stopsOf(board, id).some(item => state.done.includes(item.key)));
}

/**
 * Each phase for its key: `state` is done, open (in progress: the phase on screen if it is unfinished, else the last
 * unfinished one visited), skipped (unfinished, with a later phase visited) or locked (still to come); `shown` is the
 * phase on screen.
 */
export function phaseStates(board, state) {
  const shown = shownPosition(board, state).phase;
  const visited = visitedPhases(board, state);
  const furthest = board.phases.findLastIndex(phase => visited.includes(phase.id));
  const unfinished = id => !phaseFinished(board, state, id);
  const open = unfinished(shown) ? shown : visited.findLast(unfinished) ?? board.phases.map(phase => phase.id).find(unfinished) ?? null;
  return board.phases.map((phase, index) => ({
    ...phase, shown: phase.id === shown,
    state: !unfinished(phase.id) ? 'done' : phase.id === open ? 'open' : index < furthest ? 'skipped' : 'locked',
  }));
}

/** Whether the phase `phaseId` was passed over: a later phase is or was on screen, and it is unfinished. */
export const phaseSkipped = (board, state, phaseId) => {
  const states = phaseStates(board, state);
  const index = states.findIndex(phase => phase.id === phaseId);
  return states[index].state === 'skipped' || (states[index].state === 'open' && !states[index].shown && states.slice(index + 1).some(phase => phase.shown));
};

/** The furthest beat met: one with a stop done, or the open stop of a phase the student has been in. Its views stay on offer. */
export function furthestBeat(board, state) {
  const openBeats = visitedPhases(board, state).map(id => openIn(board, state, id)?.beat);
  return board.beats.findLast(beat => openBeats.includes(beat) || beat.stops.some(stop => state.done.includes(stopKey(beat, stop))))?.id ?? null;
}

/** What the bridge says the student does next in a board exercise: the open stop's task, or the phase still to come. */
export function boardNowLine(content, products) {
  const { board } = content;
  const position = shownPosition(board, products.board ?? emptyBoardState());
  const phase = board.phases.find(item => item.id === position.phase);
  if (!position.stop) return { text: phase.holding || phase.label, where: content.title };
  const { stop } = located(board, position);
  // A stop's own task, without its full stop, else what the phase is about (`now`), else the phase's name.
  const task = position.revisited ? null : stop.todo?.replace(/\.$/, '').replace(/^Press /, 'press ');
  return { text: 'Next: ' + (task ?? phase.now ?? phase.label.toLowerCase()), where: content.title };
}
