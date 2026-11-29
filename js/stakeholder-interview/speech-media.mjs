import '../narration-preferences.js';

export function recordingUrl(media, key) {
  const name = media?.clips?.[key];
  return name ? new URL(name, new URL(media.baseUrl, document.baseURI)).href : '';
}

export function bindSpeechSpeed(root, audio, signal) {
  const speed = root.querySelector('[data-setting="speed"]');
  const unsubscribe = window.NarrationPreferences.subscribe(preferences => {
    if (speed) speed.value = String(preferences.speed);
    audio.defaultPlaybackRate = preferences.speed;
    audio.playbackRate = preferences.speed;
  });
  speed?.addEventListener('change', () => window.NarrationPreferences.set({ speed: Number(speed.value) }), { signal });
  signal.addEventListener('abort', unsubscribe, { once: true });
}
