import '../narration-preferences.js';

export function recordingUrl(media, key) {
  const name = media?.clips?.[key];
  return name ? new URL(name, new URL(media.baseUrl, document.baseURI)).href : '';
}

export function speechCue(media, key, speaker) {
  return {speaker, src:recordingUrl(media, key), timings:media.sentences?.[media.clips[key]]};
}

export function exchangeRecordings(media, person, reply, student) {
  const cues = [];
  if (student) cues.push(speechCue(media, `student/${student.voice}/${student.id}`, 'student'));
  cues.push(speechCue(media, `${person}/${reply}`, 'stakeholder'));
  return cues;
}

export function bindSpeechSpeed(root, audio, signal, defaultSpeed) {
  const speed = root.querySelector('[data-setting="speed"]');
  const unsubscribe = window.NarrationPreferences.subscribe(preferences => {
    if (speed) speed.value = String(preferences.speed);
    audio.defaultPlaybackRate = preferences.speed;
    audio.playbackRate = preferences.speed;
  }, {defaultSpeed});
  speed?.addEventListener('change', () => window.NarrationPreferences.set({ speed: Number(speed.value) }), { signal });
  signal.addEventListener('abort', unsubscribe, { once: true });
}
