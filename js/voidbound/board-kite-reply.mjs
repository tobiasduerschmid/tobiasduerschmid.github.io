/**
 * Kite's replies in a board's acts, handed to his one voice (board-kite.mjs): a reply appears on screen as a block of
 * his lines and is said the same way his stops are, by the same voice (kite-voice.mjs).
 *
 * createReplyVoice({ voice, setting(), onSaid(texts), signal? }) → { speak(texts, { after }), drop(), waiting() }
 * - `speak` stops whatever he was saying at once if the student pressed something since he began (`voice.interrupted`;
 *   a voice that cannot tell is stopped), else lets him finish (kite-turns.mjs); then, once `after` settles (the
 *   replay of the run the reply answers), says the lines, whole or not at all: if one of them has neither a clip nor a
 *   plan (`voice.voiced`), he says none of it. With the guide off he says nothing. A reply replaced, or dropped, before
 *   `after` settles is never said. `onSaid(texts)` hears what he says, for "Hear again".
 * - The lines he is saying now, handed over again, go on as they are: neither stopped nor said again.
 * - `drop()` forgets a reply still waiting (the stop it belonged to was left); `waiting()` says whether one is.
 */
export function createReplyVoice({ voice, setting, onSaid = () => {}, signal }) {
  // Replies handed over and not yet said, each with the count of the student's presses when it came (`voice.presses`;
  // a voice that cannot count is cut by every reply). A press of the student's drops the ones before it; a board drawn
  // again drops none: its reply waits behind the one before (round 9: lines dropped at a goal's change and at the
  // review's start, with no press of the student's).
  let pending = [];
  signal?.addEventListener('abort', () => { pending = []; }, { once: true });
  let chain = Promise.resolve();
  const presses = () => voice.presses?.() ?? Infinity;
  // The lines last handed to the voice: the same ones handed over again while he still says them (a board drawn
  // twice) go on, instead of being cut off by the stop below (round 8: u-see-2, u-see-4, d-lamps cut at 0.0 s).
  let saying = null;
  return {
    speak(texts, { after = null } = {}) {
      if (signal?.aborted) return Promise.resolve(false);
      const lines = [texts].flat().filter(Boolean);
      const key = JSON.stringify(lines);
      if (lines.length && key === saying && voice.speaking?.()) return Promise.resolve(true);
      saying = null;
      // Only the student cuts him off: a block drawn again lets him finish, and its lines follow his (kite-voice.mjs).
      if (voice.interrupted?.() ?? true) {
        pending = [];
        chain = Promise.resolve();
        voice.stop();
        // Whatever else this press brings follows this reply instead of cutting it (a board drawn twice on one press).
        voice.begin?.();
      }
      if (setting() === 'off' || !lines.length || !lines.every(voice.voiced)) return Promise.resolve(false);
      const mine = { at: voice.presses?.() ?? 0 };
      pending.push(mine);
      const ready = Promise.all([Promise.resolve(after).catch(() => {}), chain]);
      chain = ready.then(() => {});
      return ready.then(() => {
        if (!pending.includes(mine)) return false;
        pending = pending.filter(item => item !== mine);
        onSaid(lines);
        saying = key;
        voice.say(lines);
        return true;
      });
    },
    /** Whether a reply is handed over and not yet said (its replay still playing, or Kite still on the one before). */
    waiting: () => pending.length > 0,
    /** The stop was left: a reply from before the student's last press is not said. */
    drop() {
      const now = presses();
      pending = pending.filter(item => item.at >= now);
      saying = null;
    },
  };
}
