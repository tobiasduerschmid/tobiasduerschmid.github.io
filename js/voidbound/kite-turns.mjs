/**
 * Whose turn it is in Kite's voice (kite-voice.mjs): lines handed to him while he speaks wait behind what he is saying,
 * unless the student pressed something since he began; only the student cuts him off, never a board drawn again.
 *
 * createTurns() → { press(), presses(), begin(), next(lines, { busy, asked, same }) → 'keep' | 'replace' | 'append', interrupted() }
 * - `press()`: the student pressed a key or the pointer, anywhere on the page.
 * - `next(lines, …)`: what the voice does with `lines` handed over now. `busy`: he is saying, loading or holding
 *   lines; `same`: they are the very lines he is on; `asked`: the student asked for them (Hear again, Why?).
 *   'keep' goes on as he is, 'append' says them after what he is saying, 'replace' stops him and says them.
 * - `interrupted()`: whether the student has pressed since the lines he is on were handed over; `begin()` starts a
 *   new turn now (a reply cut him off for that press).
 */
export function createTurns() {
  let presses = 0;
  let startedAt = 0;
  const interrupted = () => presses !== startedAt;
  return {
    press() { presses += 1; },
    /** How many presses so far: a reply remembers when it came (board-kite-reply.mjs). */
    presses: () => presses,
    interrupted,
    /** He was cut off for the student's press: what follows from that press is his new turn. */
    begin() { startedAt = presses; },
    next(lines, { busy = false, asked = false, same = false } = {}) {
      if (!lines.length) return 'keep';
      if (same && busy && !asked) return 'keep';
      if (busy && !asked && !interrupted()) return 'append';
      startedAt = presses;
      return 'replace';
    },
  };
}
