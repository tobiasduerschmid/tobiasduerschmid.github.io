// A story film (story-films.mjs) for those who read it: its captions, and its scenes in words. Everything here is pure.

const clock = seconds => Math.floor(seconds/60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

/** The scene that is on screen at a time of the film. */
export const sceneAt = (film, seconds) => film.scenes.findLast(({ at }) => at <= seconds) ?? film.scenes[0];

const captionsOf = film => film.englishCaptions ?? film.lines;

/** The caption at a time of the film, if there is one. A long line has several, one for each sentence. A sound has no speaker. */
export function lineAt(film, seconds) {
  return captionsOf(film).find(({ at, until }) => at <= seconds && seconds < until);
}

/** The captions as whole lines again: one goes on with the last if the same person speaks on without a pause. */
const wholeLines = captions => captions.reduce((lines, { at, until, speaker, words }) => {
  const last = lines.at(-1);
  if (speaker && last?.speaker === speaker && last.until === at) Object.assign(last, { until, words: last.words + ' ' + words });
  else lines.push({ at, until, speaker, words });
  return lines;
}, []);

/** Everything one sees and hears, in the order of the film. */
export function transcriptOf(film) {
  // Narrated takes can pause between clauses and remain one paragraph.
  // For dialogue, keep the sounds heard alongside the words in this cut.
  const narration = film.lines.some(line => line.phraseStarts);
  const spoken = wholeLines(narration ? film.lines : captionsOf(film));
  return film.scenes.map((scene, index) => {
    const end = film.scenes[index+1]?.at ?? Infinity;
    return { ...scene, time: clock(scene.at), lines: spoken.filter(({ at }) => at >= scene.at && at < end) };
  });
}

/** What the crew call somebody: the Captain by rank, everybody else by first name. */
export const calledName = ({ name, role }) => role === 'Captain' ? role : name.split(' ')[0];
