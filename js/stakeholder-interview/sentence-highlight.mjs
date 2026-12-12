import {findLast} from './reverse-search.mjs';

const english = Intl.Segmenter && new Intl.Segmenter('en', {granularity:'sentence'});

function recordedSentences(characters, timings) {
  if (!Array.isArray(timings) || !timings.length) return;
  let start = 0;
  let previousTime = -1;
  const sentences = [];
  for (const timing of timings) {
    if (!Array.isArray(timing)) return;
    const [end, time] = timing;
    if (!Number.isInteger(end) || end <= start || end > characters.length ||
        !Number.isFinite(time) || time < 0 || time <= previousTime) return;
    if (end < characters.length && /\S/.test(characters[end - 1]) && /\S/.test(characters[end])) return;
    const text = characters.slice(start, end).join('');
    if (!text.trim()) return;
    sentences.push({text, time});
    start = end;
    previousTime = time;
  }
  if (start === characters.length) return sentences;
}

export function splitCaption(text, timings) {
  const recorded = recordedSentences(Array.from(text), timings);
  if (recorded) return recorded;
  if (!english) return text ? [{text}] : [];
  return Array.from(english.segment(text), ({segment}) => ({text:segment}));
}

function captionNode(text) {
  const [, leading, words, trailing] = /^([\s.…]*)([\s\S]*?)((?:[.…]+[”’"')\]]*)?\s*)$/.exec(text);
  const sentence = document.createElement('span');
  const underline = document.createElement('span');
  underline.textContent = words;
  sentence.append(leading, underline, trailing);
  return sentence;
}

/** Keep the script selectable and update only the sentence at the media clock. */
export function createSentenceHighlight(audio, signal) {
  const tracks = new Map();
  let current;
  let highlighted;

  function setText(speaker, element, text, timings) {
    const sentences = splitCaption(text, timings);
    const previous = tracks.get(speaker)?.sentences;
    const reuse = previous?.length === sentences.length &&
      sentences.every((sentence, index) => sentence.text === previous[index].text);
    let weight = 0;
    for (const [index, sentence] of sentences.entries()) {
      sentence.node = reuse ? previous[index].node : captionNode(sentence.text);
      sentence.offset = weight;
      weight += sentence.text.length;
    }
    if (!reuse) element.replaceChildren(...sentences.map(sentence => sentence.node));
    tracks.set(speaker, {sentences, weight});
  }

  function update() {
    const track = tracks.get(current);
    const next = track && findLast(track.sentences, sentence => {
      const estimate = sentence.offset === 0 ? 0 : audio.duration * sentence.offset / track.weight;
      return (sentence.time ?? estimate) <= audio.currentTime;
    });
    if (next === highlighted) return;
    highlighted?.node.classList.remove('is-spoken-sentence');
    highlighted = next;
    next?.node.classList.add('is-spoken-sentence');
  }

  function reflect({speaker, phase}) {
    current = phase === 'playing' || phase === 'paused' ? speaker : undefined;
    update();
  }

  for (const event of ['timeupdate', 'seeked', 'durationchange']) {
    audio.addEventListener(event, update, {signal});
  }
  return {setText, reflect};
}
