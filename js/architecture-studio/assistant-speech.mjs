import { readAssistantPreferences, saveAssistantPreferences } from './assistant-preferences.mjs';

/** Speak only assistant replies. Reuse the book player's short utterances for long replies in Chrome. */
export function mountAssistantSpeech(root, summarize) {
  const chat = root.querySelector('[data-assistant-chat]');
  const options = root.querySelector('[data-assistant-options]');
  const find = name => chat.querySelector('[data-chat-' + name + ']') ?? options.querySelector('[data-chat-' + name + ']');
  const select = find('voice');
  const read = find('read');
  const stopButton = find('stop');
  const auto = find('auto-read');
  const status = find('speech-status');
  let latest;
  let summaryRequest;
  let playing = false;
  const saved = readAssistantPreferences();
  auto.checked = saved.autoRead;
  let preferred = saved.voiceURI;
  let previousVoice;

  function showPlaybackAction() {
    const active = playing || Boolean(summaryRequest);
    const focused = chat.ownerDocument.activeElement;
    read.hidden = active;
    read.disabled = !latest || active;
    stopButton.hidden = !active;
    stopButton.disabled = !active;
    if (active && focused === read) stopButton.focus({ preventScroll: true });
    else if (!active && focused === stopButton && latest) read.focus({ preventScroll: true });
  }

  function voices() {
    const choices = window.TTSPlayer?.getVoices() ?? [];
    const google = choices.find(({ voice }) => /^Google /i.test(voice.name) && /^en-US/i.test(voice.lang))
      ?? choices.find(({ voice }) => /^Google /i.test(voice.name));
    select.replaceChildren(new Option('Browser default', ''),
      ...choices.map(({ voice, label }) => new Option(label, voice.voiceURI)));
    const preferredAvailable = preferred === '' || choices.some(({ voice }) => voice.voiceURI === preferred);
    select.value = preferredAvailable ? preferred : (google ?? choices[0])?.voice.voiceURI ?? '';
  }

  function selectedVoice() {
    return window.TTSPlayer.getVoices().find(({ voice }) => voice.voiceURI === select.value)?.voice;
  }

  function stop() {
    summaryRequest?.abort();
    summaryRequest = undefined;
    status.textContent = '';
    if (playing) {
      playing = false;
      window.TTSPlayer.stop();
      window.TTSPlayer.setVoice(previousVoice);
    }
    showPlaybackAction();
  }
  async function speak() {
    const player = window.TTSPlayer;
    if (!latest || !player?.isSupported()) return;
    stop();
    let spoken = latest.spoken;
    if (!spoken) {
      const request = new AbortController();
      summaryRequest = request;
      showPlaybackAction();
      status.textContent = 'Preparing a spoken summary…';
      try {
        const summary = await summarize(latest.source, request.signal, latest.spending);
        if (request.signal.aborted) return;
        spoken = summary.trim();
        if (!spoken) throw new Error('The provider returned an empty spoken summary.');
        latest.spoken = spoken;
        status.textContent = '';
      } catch (error) {
        if (request.signal.aborted) return;
        // A temporary failure must not permanently replace the summary on replay.
        spoken = latest.fallback;
        status.textContent = 'Spoken summary unavailable. ' + (spoken ? 'Reading a short excerpt.' : error.message);
        if (!spoken) return;
      } finally {
        if (summaryRequest === request) {
          summaryRequest = undefined;
          showPlaybackAction();
        }
      }
    }
    previousVoice = player.getVoice();
    // The book reader and the chat share the browser's speech queue.
    player.stop();
    player.setVoice(selectedVoice());
    playing = true;
    showPlaybackAction();
    player.speak(spoken, {
      onUpdate() {
        if (!player.isSpeaking() && playing) {
          playing = false;
          showPlaybackAction();
          player.setVoice(previousVoice);
        }
      },
    });
  }
  select.addEventListener('change', () => {
    preferred = select.value;
    saveAssistantPreferences({ voiceURI: preferred });
    // The player resumes at the current word. Switching voices should never bill a summary.
    if (playing) window.TTSPlayer.setVoice(selectedVoice());
  });
  auto.addEventListener('change', () => {
    saveAssistantPreferences({ autoRead: auto.checked });
    if (!auto.checked) stop();
  });
  read.addEventListener('click', speak);
  stopButton.addEventListener('click', stop);
  window.speechSynthesis?.addEventListener('voiceschanged', () => { if (options.open || !chat.hidden) voices(); });
  return {
    refresh() {
      const supported = Boolean(window.TTSPlayer?.isSupported());
      find('speech').hidden = !supported;
      find('playback').hidden = !supported || !latest;
      voices();
    },
    reply(reading, { autoplay = true } = {}) {
      stop();
      latest = reading;
      find('playback').hidden = !reading || !window.TTSPlayer?.isSupported();
      showPlaybackAction();
      if (autoplay && reading && auto.checked) void speak();
    },
    stop,
  };
}
