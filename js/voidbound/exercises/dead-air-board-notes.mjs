/**
 * Dead Air's status notes on the board for a student who moves between the phases by themself (board-navigation.mjs):
 * what stands in for a phase they skipped, and what a changed criterion left to do. Plain text in Kite's column, never
 * a line he says. Pure.
 */
import { phaseFinished, shownPosition } from '../board-navigation.mjs';
import { measuredSinceChange } from './dead-air-board-phases.mjs';
import { NOTES } from './dead-air-board-words.mjs';

/** The note for the phase on screen, or null when nothing needs saying. */
export function phaseNote(board, state) {
  const position = shownPosition(board, state);
  if (!position.stop) return null;
  const skipped = id => !phaseFinished(board, state, id);
  if (position.phase === 'criteria') return skipped('understand') && position.stop === 'crew' ? NOTES.skippedUnderstand : null;
  if (position.phase !== 'design') return null;
  const history = state.design?.history;
  // The notes about a skipped phase give their place to the first run's reply.
  if (!history?.events.length) {
    if (skipped('criteria')) return skipped('understand') ? NOTES.skippedBoth : NOTES.skippedRequirements;
    if (skipped('understand')) return NOTES.skippedUnderstand;
    return null;
  }
  const changed = history.events.some(event => event.kind === 'criterion-changed');
  return changed && !measuredSinceChange(history) ? NOTES.scenariosChanged : null;
}
