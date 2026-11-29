// The tracks are mixed quietly already. This keeps them a further 5 dB under the voices.
const musicVolume = 0.56;

/** Select a scene for the soundtrack, independently of the voice transport. */
export function bindMusic(root, tracks) {
  if (!tracks) return () => {};
  const button = root.querySelector('[data-interview-music]');
  const audio = root.querySelector('[data-music-audio]');
  const status = root.querySelector('#interview-music-status');
  audio.volume = musicVolume;
  const icon = button.querySelector('i');
  const siteRoot = root.dataset.siteRoot.replace(/\/$/, '');
  let track;
  let enabled = true;
  let activated = false;
  let playbackRequest = 0;

  function setEnabled(value) {
    enabled = value;
    button.setAttribute('aria-pressed', String(value));
    icon.classList.toggle('fa-music', value);
    icon.classList.toggle('fa-volume-xmark', !value);
  }

  function pause() {
    playbackRequest++;
    audio.pause();
  }

  function showFailure() {
    pause();
    setEnabled(false);
    status.textContent = 'Background music could not play. Press Music to try again.';
  }

  function update() {
    if (!enabled || !activated || !track || document.hidden) {
      pause();
      return;
    }
    if (audio.getAttribute('src') !== track || audio.error) audio.src = track;
    if (!audio.paused) return;
    const request = ++playbackRequest;
    audio.play().then(() => {
      if (request === playbackRequest) status.textContent = '';
    }, error => {
      if (request !== playbackRequest) return;
      if (error.name === 'NotAllowedError') {
        activated = false;
        status.textContent = 'The browser blocked background music. Use an interview control to try again.';
        return;
      }
      showFailure();
    });
  }

  // Keep the default on, but start sound on an interaction within the interview.
  root.addEventListener('click', event => {
    if (!event.isTrusted || !enabled || activated) return;
    activated = true;
    update();
  });
  button.addEventListener('click', () => {
    status.textContent = '';
    setEnabled(!enabled);
    if (enabled) activated = true;
    update();
  });
  audio.addEventListener('error', () => {
    if (enabled && audio.error && audio.getAttribute('src') === track) showFailure();
  });
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', update);
  button.hidden = false;
  return scene => {
    const next = Object.hasOwn(tracks, scene) ? siteRoot + tracks[scene] : null;
    if (next === track) return;
    pause();
    track = next;
    update();
  };
}
