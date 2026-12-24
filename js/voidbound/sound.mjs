import { recordingRevision } from './interviewer.mjs';
import { voices } from './mixer.mjs';
import { fetchPatiently } from './patient-loading.mjs';
import { playerFor } from './players.mjs';
import { setUnderscore } from './score.mjs';

let enabled = false;

let speaking;

/** Fires `start` when a crew line begins and `end` when it stops, so Kite (kite-voice.mjs) can wait for it. */
export const voiceStarts = new EventTarget();

/** Whether a crew line is playing now. */
export const voiceSpeaking = () => Boolean(speaking);

export function stopVoice() {
  if (!speaking) return;
  const { audio, label, control } = speaking;
  control.classList.remove('speaking');
  speaking = undefined;
  audio.pause();
  setUnderscore(false);
  voiceStarts.dispatchEvent(new Event('end'));
  label.textContent = 'Play voice';
}

const recording = key => new URL('../../assets/voidbound/speech/' + key + '.mp3' + recordingRevision, import.meta.url).href;

/** Brings a recording into the browser's cache, before a player asks for it and has to queue. */
export function prepareSpeech(key) {
  if (!navigator.connection?.saveData) fetchPatiently(recording(key), true).catch(() => { /* The player asks again. */ });
}

export function speech(key) {
  const audio = playerFor(recording(key));
  voices.connect(audio);
  return audio;
}

function speak(control) {
  stopVoice();
  const audio = speech(control.dataset.clip);
  const label = control.querySelector('span') ?? control;
  speaking = { audio, label, control };
  voiceStarts.dispatchEvent(new Event('start'));
  setUnderscore(true);
  control.classList.add('speaking');
  label.textContent = 'Stop voice';
  audio.addEventListener('ended', () => {
    if (audio === speaking?.audio) stopVoice();
  });
  audio.play().catch(() => {
    if (audio !== speaking?.audio) return;
    stopVoice();
    label.textContent = 'Retry voice';
  });
}

/** Automatic playback is opt-in. A single line can always be played on demand. */
export function cueVoice(control, id, automatic = true) {
  control.dataset.clip = id;
  control.onclick = () => speaking?.control === control ? stopVoice() : speak(control);
  if (automatic && enabled) speak(control);
  else if (speaking?.control === control) stopVoice();
}

export function transmissionVoice() {
  return speaking?.control.id === 'transmission-audio' ? speaking.audio : undefined;
}

export function soundEnabled() { return enabled; }

// Every call to enableVoices is the student's own choice (the intro's sound or silent start, the
// header switch). A student who never chose hears the crew in an interview, where asking a
// question is the action that starts each reply.
let chosen = false;
export function interviewVoices() { return chosen ? enabled : true; }

export function enableVoices(active) {
  chosen = true;
  enabled = active;
  document.querySelector('#sound').setAttribute('aria-pressed', String(active));
  if (!active) stopVoice();
}

export function connectSound(control) {
  control.addEventListener('click', () => {
    enableVoices(!enabled);
    if (enabled) speak(document.querySelector('#transmission-audio'));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopVoice();
  });
}
