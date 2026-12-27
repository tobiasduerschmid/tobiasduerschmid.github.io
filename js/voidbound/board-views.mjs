import { viewsUpTo } from './board-model.mjs';
import { furthestBeat, shownPosition } from './board-navigation.mjs';

/** A phase offers every view the student has met, even while re-reading an earlier stop. */
export function createBoardViews(board, { state, requested }) {
  const offered = () => viewsUpTo(board, furthestBeat(board, state()));
  const beatView = () => viewsUpTo(board, shownPosition(board, state()).beat).at(-1) ?? 'topology';

  function mission(given) {
    const next = structuredClone({ ...board.studio.mission, ...(given ? { given } : {}) });
    const opening = next.show.views ?? [];
    next.revealed = offered().filter(view => !opening.includes(view) && next.steps?.[view]);
    return next;
  }

  // Hearing Kite again may supply a fresh copy of the same state. Only a change of progress ends a choice.
  let choice = null;
  const progress = () => JSON.stringify(state());
  function choose(view) {
    choice = view ? { view, progress: progress() } : null;
  }

  function current() {
    if (requested && offered().includes(requested)) return requested;
    if (choice && choice.progress !== progress()) choice = null;
    return choice?.view ?? beatView();
  }

  // The address applies once, when the first stage is ready. Relocking can replace that stage.
  function connect() {
    if (requested && offered().includes(requested)) choose(requested);
    requested = null;
    return current();
  }

  return { offered, mission, current, connect, choose };
}
