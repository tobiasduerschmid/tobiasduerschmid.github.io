import { viewsUpTo } from './board-model.mjs';
import { furthestBeat, shownPosition } from './board-navigation.mjs';

/** A phase offers every view the student has met, even while re-reading an earlier stop. */
export function createBoardViews(board, { state, requested }) {
  const offered = () => viewsUpTo(board, furthestBeat(board, state()));
  const beatView = () => viewsUpTo(board, shownPosition(board, state()).beat).at(-1) ?? 'topology';
  // Design initializes its saved choices while the frame loads. The link still belongs to that opening stop.
  const opening = requested && offered().includes(requested) ? shownPosition(board, state()) : null;
  function pendingView() {
    if (!opening || !requested) return null;
    const { phase, beat, stop } = shownPosition(board, state());
    if (phase !== opening.phase || beat !== opening.beat || stop !== opening.stop) requested = null;
    return requested;
  }

  function mission(given) {
    const next = structuredClone({ ...board.studio.mission, ...(given ? { given } : {}) });
    const initial = next.show.views ?? [];
    next.revealed = offered().filter(view => !initial.includes(view) && next.steps?.[view]);
    return next;
  }

  // Hearing Kite again may supply a fresh copy of the same state. Only a change of progress ends a choice.
  let choice = null;
  const progress = () => JSON.stringify(state());
  function choose(view) {
    choice = view ? { view, progress: progress() } : null;
  }

  function current() {
    if (pendingView()) return requested;
    if (choice && choice.progress !== progress()) choice = null;
    return choice?.view ?? beatView();
  }

  // The address applies once, when the first stage is ready. Relocking can replace that stage.
  function connect() {
    if (pendingView()) choose(requested);
    requested = null;
    return current();
  }

  return { offered, mission, current, connect, choose };
}
