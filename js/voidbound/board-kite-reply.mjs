/**
 * Kite's replies in a board's acts, handed to his one voice (board-kite.mjs): a reply appears on screen as a block of
 * his lines and is said the same way his stops are, by the same voice (kite-voice.mjs).
 *
 * createReplyVoice({ voice, setting(), onSaid(texts) }) → { speak(texts, { after }), drop() }
 * - `speak` stops whatever he was saying at once (a new block replaces the old), then, once `after` settles (the
 *   replay of the run the reply answers), says the lines, whole or not at all: if one of them has neither a clip nor a
 *   plan (`voice.voiced`), he says none of it. With the guide off he says nothing. A reply replaced, or dropped, before
 *   `after` settles is never said. `onSaid(texts)` hears what he says, for "Hear again".
 * - `drop()` forgets a reply still waiting (the stop it belonged to was left).
 */
export function createReplyVoice({ voice, setting, onSaid = () => {} }) {
  let ticket = null;
  return {
    speak(texts, { after = null } = {}) {
      const mine = {};
      ticket = mine;
      voice.stop();
      const lines = [texts].flat().filter(Boolean);
      if (setting() === 'off' || !lines.length || !lines.every(voice.voiced)) return Promise.resolve(false);
      return Promise.resolve(after).catch(() => {}).then(() => {
        if (ticket !== mine) return false;
        onSaid(lines);
        voice.say(lines);
        return true;
      });
    },
    drop() { ticket = null; },
  };
}
