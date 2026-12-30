// What is said in clip 3, how it is played and what the mouths do: the times, the acts and the mouths of every line, joined by its words. In the form of cold-plates-lines.mjs.
import { line, spoken } from './first-word-times.mjs';
import { acts, plain } from './first-word-crew-acts.mjs';
import { mouths } from './first-word-crew-mouths.mjs';

const actOf = words => acts[Object.keys(acts).find(begin => words.startsWith(begin))] ?? plain;
/** A line that is not recorded yet: the mouth stays closed, but eyes and brows know when each word will be said. */
function unspoken(words, at, lasts) {
  const said = words.toLowerCase().replace(/’/g, "'").split(/\s+/).map(word => word.replace(/[^a-z']/g, '').replace(/^'+|'+$/g, '')).filter(Boolean);
  // A word that comes twice goes by its first time, as in the cues of a recording.
  // A single M keeps the lips together. Without any sound the mouth would not know that this is a line.
  return ['0SIL 6M 12SIL', Object.fromEntries(said.map((word, i) => [word, Math.round(100*(at[i] ?? 0))]).reverse()), `0SIL 60M 120SIL ${Math.round(1000*lasts)}SIL`];
}
export const lines = spoken.map(({ n, who, begins, lasts, words, at }) => ({ n, who, begins, lasts, words, act:actOf(words), cue:mouths[words]?.cue ?? unspoken(words, at, lasts) }));
/** The line that contains PART of these words. */
export const lineWith = part => { const { words } = line(part); return lines.find(one => one.words === words); };
