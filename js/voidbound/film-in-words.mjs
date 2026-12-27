// A story film (story-films.mjs) for those who read it: its captions, and its scenes in words. Everything here is pure.

const clock = seconds => Math.floor(seconds/60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

/** The scene that is on screen at a time of the film. */
export const sceneAt = (film, seconds) => film.scenes.findLast(({ at }) => at <= seconds) ?? film.scenes[0];

/** The caption at a time of the film, if there is one. A long line has several, one for each sentence. A sound has no speaker. */
export function lineAt(film, seconds) {
  const captions = film.englishCaptions ?? film.lines;
  return captions.find(({ at, until }) => at <= seconds && seconds < until);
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
  const spoken = wholeLines(film.lines);
  return film.scenes.map((scene, index) => {
    const end = film.scenes[index+1]?.at ?? Infinity;
    return { ...scene, time: clock(scene.at), lines: spoken.filter(({ at }) => at >= scene.at && at < end) };
  });
}

/** What the crew call somebody: the Captain by rank, everybody else by first name. */
export const calledName = ({ name, role }) => role === 'Captain' ? role : name.split(' ')[0];
