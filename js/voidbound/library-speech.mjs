import { voices as voiceChannel } from './mixer.mjs';

const unheard = 'I couldn’t hear a question. Try again or type it.';
const denied = 'Microphone access is blocked. You can type your question.';
const unavailable = 'Dictation is unavailable. Type your question or choose a prompt.';
const dictationErrors = {
  'no-speech': unheard,
  'not-allowed': denied,
  'service-not-allowed': denied,
  'audio-capture': 'Check your microphone or type your question.',
  network: 'Voice input couldn’t connect. You can still type your question.',
};

function fillQuestion(input, text) {
  if (!text) return unheard;
  if (input.value) return 'Kept your typed question.';
  if (input.maxLength >= 0 && text.length > input.maxLength) {
    return 'That question is too long. Try a shorter one.';
  }
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return 'Check your question before sending it.';
}

function dictate(Recognition, input, session) {
  try {
    const listener = new Recognition();
    listener.lang = 'en-US';
    listener.continuous = false;
    listener.interimResults = false;
    if (navigator.onLine === false) {
      if (!('processLocally' in listener)) return session.finish('You’re offline. Type your question or choose a prompt.');
      listener.processLocally = true;
    }
    listener.onresult = ({ results }) => {
      const result = results[0];
      if (session.signal.aborted || result?.isFinal === false) return;
      session.finish(fillQuestion(input, result?.[0]?.transcript.trim()));
    };
    listener.onerror = event => session.finish(dictationErrors[event.error] ?? unavailable);
    listener.onend = () => session.finish(unheard);
    listener.start();
    session.cancel = () => listener.abort();
  } catch (error) {
    session.finish(error.name === 'NotAllowedError' ? denied : unavailable);
  }
}

// Keep passages short like the book reader, but submit only one at a time.
// The browser has one shared queue and cancel() clears every waiting voice.
function* passages(text) {
  let rest = text;
  const maxLength = 165;
  while (rest.length > maxLength) {
    const phrase = rest.slice(0, maxLength);
    const sentence = Math.max(phrase.lastIndexOf('. '), phrase.lastIndexOf('? '), phrase.lastIndexOf('! '));
    const end = sentence >= 0 ? sentence + 1 : phrase.lastIndexOf(' ');
    const length = end > 0 ? end : phrase.length;
    yield rest.slice(0, length);
    rest = rest.slice(length).trimStart();
  }
  if (rest) yield rest;
}

function readReply(synth, text, session) {
  const lines = passages(text);
  const failed = () => session.finish('Read aloud couldn’t start. The reply is available as text.');
  const noVoice = () => session.finish('No local English voice is ready. Try again or read the reply.');

  function start() {
    // Some browsers populate the voice list asynchronously on first use.
    if (synth.getVoices().length) return next();
    const timeout = setTimeout(noVoice, 1800);
    session.signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
    synth.addEventListener('voiceschanged', () => {
      clearTimeout(timeout);
      next();
    }, { once: true, signal: session.signal });
  }

  function next() {
    if (session.signal.aborted) return;
    const { value, done } = lines.next();
    if (done) return session.finish();
    if (synth.speaking || synth.pending || synth.paused) {
      return session.finish('Another voice is busy. Try again when it finishes.');
    }
    try {
      const voices = synth.getVoices().filter(voice => voice.localService && /^en([-_]|$)/i.test(voice.lang));
      const voice = voices.find(item => item.default) ?? voices[0];
      if (!voice) return noVoice();
      const line = new window.SpeechSynthesisUtterance(value);
      line.volume = voiceChannel.level;
      line.voice = voice;
      line.lang = voice.lang;
      line.onstart = session.speaking;
      line.onend = () => {
        // Let the browser release its speaking flag before checking for other voices.
        session.cancel = undefined;
        setTimeout(next, 0);
      };
      line.onerror = failed;
      session.cancel = () => {
        if (!(synth.speaking && synth.pending)) synth.cancel();
      };
      synth.speak(line);
    } catch {
      failed();
    }
  }
  try {
    start();
  } catch {
    failed();
  }
}

/** One optional voice exchange at a time. stop() disarms both controls until the next explicit click. */
export function librarySpeech({ mic, read, input, status, onState }) {
  const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  const micLabel = mic.querySelector('span');
  mic.disabled = !Recognition;
  read.disabled = !synth || !window.SpeechSynthesisUtterance;
  read.querySelector('span').textContent = read.disabled ? 'Read aloud unavailable' : 'Read replies aloud';
  let latest = '';
  let reading = false;
  let current;

  function update(message) {
    micLabel.textContent = mic.disabled ? 'Dictation unavailable' : current?.listening ? 'Stop listening' : 'Speak question';
    read.setAttribute('aria-pressed', String(reading));
    status.textContent = message;
  }

  function end(message = '') {
    current?.controller.abort();
    current = undefined;
    update(message);
    onState('idle');
  }

  function interrupt(message) {
    const previous = current;
    end(message);
    previous?.cancel?.();
  }

  function stop() {
    reading = false;
    interrupt();
  }

  function begin(mode) {
    const listening = mode === 'listening';
    const controller = new AbortController();
    const { signal } = controller;
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }, { signal });
    const session = {
      listening, controller, signal,
      speaking() { if (!signal.aborted) onState('speaking'); },
      finish(message) {
        if (signal.aborted) return;
        if (!listening && message) reading = false;
        end(message);
      },
    };
    current = session;
    return session;
  }

  function toggleMic() {
    if (current?.listening) return interrupt('Listening stopped.');
    if (input.value) return update('Send or clear your draft before dictating.');
    interrupt();
    const session = begin('listening');
    update('Listening for one question…');
    onState('listening');
    dictate(Recognition, input, session);
  }

  function reply(text) {
    const replacingVoice = current && !current.listening && current.cancel;
    interrupt();
    latest = text.trim();
    if (!reading || !latest || document.hidden) return;
    if (!voiceChannel.level) return update('Voice volume is muted in Audio settings.');
    const session = begin('speaking');
    // Speech synthesis locks the volume of an utterance once it starts.
    // Stop immediately on mute and apply other changes at the next passage.
    voiceChannel.onChange(level => {
      if (!level) interrupt('Voice volume is muted in Audio settings.');
    }, session.signal);
    if (!replacingVoice) return readReply(synth, latest, session);
    // Like the book player, allow a cancelled utterance to clear before replacing it.
    setTimeout(() => {
      if (!session.signal.aborted) readReply(synth, latest, session);
    }, 50);
  }

  function toggleRead() {
    if (reading) return stop();
    reading = true;
    reply(latest);
    if (reading && voiceChannel.level) update('Read aloud is on.');
  }

  mic.addEventListener('click', toggleMic);
  read.addEventListener('click', toggleRead);
  update('');
  return { reply, stop };
}
