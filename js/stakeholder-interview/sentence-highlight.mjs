const english = Intl.Segmenter && new Intl.Segmenter('en', {granularity:'sentence'});

function splitCaption(text, timings) {
  const characters = Array.from(text);
  if (timings?.length && timings.at(-1)[0] === characters.length) {
    let start = 0;
    return timings.map(([end, time]) => {
      const sentence = {text:characters.slice(start, end).join(''), time};
      start = end;
      return sentence;
    });
  }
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
export function createSentenceHighlight(audio, signal, {transcript, onSentence} = {}) {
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

  function reveal(node) {
    if (!transcript || transcript.contains(document.activeElement) || node.closest('details:not([open])')) return;
    if (!node.getClientRects().length) return;
    const selection = window.getSelection();
    if (selection?.type === 'Range' && transcript.contains(selection.anchorNode)) return;
    const view = transcript.getBoundingClientRect();
    const line = node.getBoundingClientRect();
    if (line.top < view.top || line.height > view.height) transcript.scrollTop += line.top - view.top;
    else if (line.bottom > view.bottom) transcript.scrollTop += line.bottom - view.bottom;
  }

  function update() {
    const track = tracks.get(current);
    const next = track?.sentences.findLast(sentence => {
      const estimate = sentence.offset === 0 ? 0 : audio.duration * sentence.offset / track.weight;
      return (sentence.time ?? estimate) <= audio.currentTime;
    });
    if (next === highlighted) return;
    highlighted?.node.classList.remove('is-spoken-sentence');
    highlighted = next;
    if (next) {
      next.node.classList.add('is-spoken-sentence');
      reveal(next.node);
    }
    onSentence?.(current, next?.text.trim() ?? '');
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
