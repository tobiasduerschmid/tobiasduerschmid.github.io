import {splitCaption} from './sentence-highlight.mjs';
import {findLast} from './reverse-search.mjs';

const phraseLength = 32;
const weakEnding = /^(?:a|an|the|my|your|our|their|to|of|for|on|in|at|with|and|or|but|that|when|where|which|last|first|next)$/i;
const nextClause = /^(?:and|but|or|when|where|which|while|because|before|after|so|that)$/i;

// Balance the phrases of a long sentence, favoring punctuation and clause boundaries.
function splitPhrases(text) {
  const words = text.trim().split(/\s+/);
  const phrases = [];
  while (words.length) {
    const remaining = words.join(' ');
    if (remaining.length <= phraseLength) {
      if (remaining) phrases.push(remaining);
      break;
    }
    const target = remaining.length / Math.ceil(remaining.length / phraseLength);
    let bestEnd = 1;
    let bestCost = Infinity;
    let length = -1;
    for (const [index, word] of words.entries()) {
      length += word.length + 1;
      if (length > phraseLength) break;
      let cost = Math.abs(length - target);
      if (weakEnding.test(word)) cost += 9;
      if (/[,;:—–]$/.test(word) || nextClause.test(words[index + 1])) cost -= 4;
      if (cost < bestCost) {
        bestEnd = index + 1;
        bestCost = cost;
      }
    }
    phrases.push(words.splice(0, bestEnd).join(' '));
  }
  return phrases;
}

export function captionTrack(speaker, text, timings) {
  const sentences = splitCaption(text, timings);
  const cues = [];
  let offset = 0;
  for (const [index, sentence] of sentences.entries()) {
    let within = 0;
    const words = sentence.text.trim();
    for (const phrase of splitPhrases(words)) {
      const from = offset + within;
      cues.push({speaker, text:phrase, start:sentence.time, end:sentences[index + 1]?.time, from, to:from + phrase.length,
        sentenceFraction:within / words.length, trackFraction:from / text.length});
      within += phrase.length + 1;
    }
    offset += sentence.text.length;
  }
  return cues;
}

function cueTime(cue, duration) {
  if (cue.start === undefined) return cue.trackFraction ? cue.trackFraction * duration : 0;
  if (!cue.sentenceFraction) return cue.start;
  return cue.start + cue.sentenceFraction * ((cue.end ?? duration) - cue.start);
}

/**
 * Show one phrase, using the media clock for speech and buttons for silent reading.
 * `reading` hears which part of the reply a silent reader has on screen: its [from, to) place in the
 * reply's text, or null while the question is shown.
 */
export function createStageCaptions(root, audio, signal, reading = () => {}) {
  const part = name => root.querySelector(`[data-stage-${name}]`);
  const cc = part('cc');
  const overlay = part('subtitles');
  const line = part('cue');
  const transcript = part('transcript');
  const label = part('subtitle-speaker');
  const words = part('subtitle-text');
  const nav = part('caption-nav');
  const prev = part('previous-caption');
  const next = part('next-caption');
  const sound = root.querySelector('[data-sound]');
  const options = {signal};
  const readReplyFirst = root.hasAttribute('data-read-reply-first');
  let cues = [];
  let readingCues = [];
  let personName = '';
  let enabled = true;
  let ready = false;
  let state;
  let manualIndex = 0;
  let shownCue;
  let manualMode;

  function render() {
    const phase = state?.phase;
    const manual = phase === 'idle' || phase === 'failed' ||
      (phase === 'ended' && (!sound.checked || state.missing.length > 0));
    let cue;
    if (enabled && ready) {
      if (manual) cue = readingCues[manualIndex];
      else if (phase === 'playing' || phase === 'paused') {
        const duration = Number.isFinite(audio.duration) ? audio.duration : Infinity;
        cue = findLast(cues, item => item.speaker === state.speaker && cueTime(item, duration) <= audio.currentTime);
      }
    }
    if (shownCue === cue && manualMode === manual) return;
    shownCue = cue;
    manualMode = manual;
    if (cue && manual) reading(cue.speaker === 'stakeholder' ? [cue.from, cue.to] : null);
    if ((!cue || !manual) && overlay.contains(document.activeElement)) cc.focus({preventScroll:true});
    overlay.hidden = !cue;
    nav.hidden = !cue || !manual || readingCues.length <= 1;
    transcript.setAttribute('aria-live', !enabled && manual ? 'polite' : 'off');
    line.setAttribute('aria-live', manual ? 'polite' : 'off');
    line.setAttribute('aria-hidden', String(!manual));
    if (cue && manual) line.tabIndex = -1;
    else line.removeAttribute('tabindex');
    prev.setAttribute('aria-disabled', String(manualIndex === 0));
    next.setAttribute('aria-disabled', String(manualIndex >= readingCues.length - 1));
    label.textContent = cue ? (cue.speaker === 'student' ? 'You' : personName) + ':' : '';
    words.textContent = cue?.text ?? '';
  }

  function select(name, question, reply, recordings) {
    personName = name;
    const student = recordings.find(cue => cue.speaker === 'student');
    cues = [...captionTrack('student', question, student?.timings),
      ...captionTrack('stakeholder', reply, recordings.at(-1).timings)];
    // The game has short exchanges and room for the entire reply. Keep the
    // timed phrases for playback and the book's step-by-step caption mode.
    readingCues = readReplyFirst ? [
      {speaker:'student', text:question},
      {speaker:'stakeholder', text:reply, from:0, to:reply.length},
    ].filter(cue => cue.text) : cues;
    manualIndex = readReplyFirst ? readingCues.length - 1 : 0;
    part('student-line').hidden = !question;
    part('question').textContent = question;
    part('reply-speaker').textContent = name + ':';
    part('caption').textContent = reply;
  }

  function retimeQuestion(timings) {
    cues = [...captionTrack('student', part('question').textContent, timings),
      ...cues.filter(cue => cue.speaker === 'stakeholder')];
    if (!readReplyFirst) readingCues = cues;
    manualIndex = Math.min(manualIndex, Math.max(0, readingCues.length - 1));
    render();
  }

  function reflect(playback, sceneReady) {
    if (playback.phase !== state?.phase && ['failed', 'ended'].includes(playback.phase)) {
      const missing = readingCues.findIndex(cue => playback.missing.includes(cue.speaker));
      manualIndex = missing < 0 && readReplyFirst ? readingCues.length - 1 : Math.max(0, missing);
    }
    state = playback;
    ready = sceneReady;
    render();
  }

  for (const [button, step] of [[prev,-1], [next,1]]) {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      manualIndex += step;
      render();
    }, options);
  }
  for (const event of ['timeupdate', 'seeked', 'durationchange']) audio.addEventListener(event, render, options);
  const unsubscribe = window.NarrationPreferences.subscribe(({captions, captionSize}) => {
    enabled = captions;
    cc.setAttribute('aria-pressed', String(captions));
    root.style.setProperty('--vn-caption-scale', String(captionSize));
    render();
  });
  signal.addEventListener('abort', unsubscribe, {once:true});
  cc.addEventListener('click', () => window.NarrationPreferences.set({captions:!enabled}), options);

  function focusReading() {
    if (!line.hasAttribute('tabindex')) return false;
    line.focus();
    return true;
  }
  return {select, retimeQuestion, reflect, focusReading};
}
