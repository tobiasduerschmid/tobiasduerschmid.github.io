/** Which saved run belongs beside Kite's words. The same stimulus can occur at more than one stop. */
import { shownPosition, stopsOf } from './board-navigation.mjs';

export function replayOptions(board, { stimulus, kind, duty }) {
  return { title: board.stimuli[stimulus]?.label ?? stimulus, parts: kind === 'pick', duty: Boolean(duty) };
}

/**
 * Moving within a phase. Undefined leaves the exercise's own strip alone. Null clears it before the first run.
 * The stop itself counts only after its act is complete.
 */
export function evidenceAtStop(board, state) {
  if (!state.place) return undefined;
  const { phase, beat, stop } = shownPosition(board, state);
  const stops = stopsOf(board, phase);
  if (!stops.some(item => board.stimuli[item.stop.act?.stimulus])) return undefined;
  const here = stops.findIndex(item => item.key === `${beat}/${stop}`);
  const ran = stops.slice(0, here + 1).findLast(({ key, stop }) =>
    stop.act?.stimulus && state.done.includes(key) && state.runs[stop.act.stimulus]);
  if (!ran) return null;
  const { act } = ran.stop;
  return { key: ran.key, facts: state.runs[act.stimulus], options: replayOptions(board, act) };
}

/** The fallback on opening a board from a save. A saved place in Understand has its own evidence, possibly none. */
export function evidenceOnReturn(board, state) {
  const last = Object.keys(state.runs ?? {}).at(-1);
  if (!last) return null;
  const { phase } = shownPosition(board, state);
  if (phase !== 'criteria' && (phase !== 'understand' || state.place)) return null;
  const stops = board.phases.flatMap(({ id }) => stopsOf(board, id));
  const duty = phase === 'understand' && stops.some(({ stop }) => stop.act?.stimulus === last && stop.act.duty);
  // The guess is saved before its replay. An interrupted replay has not earned the lost-part rows yet.
  const parts = Boolean(state.expectation) && stops.some(({ stop, key }) =>
    stop.act?.kind === 'pick' && stop.act.stimulus === last && state.done.includes(key));
  return { facts: state.runs[last], options: { title: board.stimuli[last]?.label ?? last, parts, duty } };
}
