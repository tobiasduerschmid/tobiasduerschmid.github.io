import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';

// Narration takes in one thought at a time: each sentence gets its own
// caption from the recorded onset of its first word, on the voice clock.

// The same spelling as the word keys in speech-cues.mjs.
function words(text) {
  return text.toLowerCase().replace(/’/g, "'").match(/[a-z']+/g) ?? [];
}

function parse(phones) {
  return phones.split(' ').map(key => ({ at:parseInt(key, 10)/100, sound:key.replace(/^\d+/, '') }));
}

// The alignment keeps only the first onset of a repeated word. A sentence
// that opens with an earlier word starts after the pause before its first
// new word, provided that pause falls after the previous sentence began.
function onset(sentence, earlier, [phones, marks], previous) {
  const own = words(sentence);
  const anchor = own.findIndex(word => !earlier.includes(word) && Number.isFinite(marks[word]));
  if (anchor < 0) return;
  const at = marks[own[anchor]]/100;
  if (anchor === 0) return at;
  const track = parse(phones);
  const pause = track.findLastIndex(({ at:time, sound }) => sound === 'SIL' && time < at);
  const start = track[pause+1]?.at;
  return pause >= 0 && track[pause].at > previous && start <= at ? start : at;
}

/** Sentences of a line with their start times, or undefined if the recording cannot place them. */
export function sentenceCues(shot, index, {
  starts = openingAudio[shot.id].starts,
  performance = openingPerformances[shot.id+'-'+index],
} = {}) {
  const { words:text } = shot.lines[index];
  const line = starts[index];
  const sentences = text.split(/(?<=[.!?]) /);
  if (!performance) return;
  const cues = [];
  let earlier = [];
  for (const [j, sentence] of sentences.entries()) {
    const start = j ? onset(sentence, earlier, performance, cues[j-1].start-line) : 0;
    if (!(start > (j ? cues[j-1].start-line : -1))) return;
    cues.push({ words:sentence, start:line+start });
    earlier = earlier.concat(words(sentence));
  }
  return cues;
}
