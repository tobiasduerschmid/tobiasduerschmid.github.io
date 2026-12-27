import { evidenceAtStop, evidenceOnReturn, replayOptions } from './board-evidence.mjs';
import { stopKey } from './board-model.mjs';

/** Run on a fresh exercise model. The student's editable design never receives the fault. */
export async function simulateBoardRun({ entry, studio, mood }, stimulus, signal) {
  await studio.ready();
  if (signal?.aborted) return;
  const model = entry.board.prepare(entry.board.design(), stimulus);
  mood('working');
  try {
    const { analyzeArchitecture } = await import('../architecture-studio/analysis.mjs');
    if (signal?.aborted) return;
    return entry.board.read(analyzeArchitecture(model), model, stimulus);
  } finally {
    mood('idle');
  }
}

/** Tracks the stop whose evidence is on the strip for this phase. */
export function createBoardPlayback({ content: { board }, state, change, strip, studio }) {
  let shown = null;

  function showStop() {
    const evidence = evidenceAtStop(board, state());
    if (evidence === undefined) return;
    const key = evidence?.key ?? null;
    if (shown === key && (strip.facts() || !evidence)) return;
    shown = key;
    if (!evidence) return strip.clear();
    void strip.play(evidence.facts, { ...evidence.options, instant: true });
  }

  function restore() {
    if (strip.facts()) return;
    const evidence = evidenceOnReturn(board, state());
    if (evidence) void strip.play(evidence.facts, { ...evidence.options, instant: true });
  }

  async function perform(beat, stop, { signal, finish, onReady }) {
    const { stimulus } = stop.act;
    const facts = await studio.run(stimulus, signal);
    if (signal.aborted) return;
    shown = stopKey(beat, stop);
    const cancel = () => strip.clear();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      await strip.play(facts, { ...replayOptions(board, stop.act), ...onReady?.(facts) });
    } finally {
      // A successful finish retires this act too. Its completed replay stays on the strip.
      signal.removeEventListener('abort', cancel);
    }
    if (signal.aborted) return;
    change(current => ({ ...current, runs: { ...current.runs, [stimulus]: facts } }));
    if (!signal.aborted) finish();
  }

  return { showStop, restore, perform };
}
