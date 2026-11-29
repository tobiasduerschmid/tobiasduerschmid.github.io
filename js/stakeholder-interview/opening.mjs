import { createOpeningArt } from './opening-art.mjs';
import { bindSpeechSpeed, recordingUrl } from './speech-media.mjs';
import { createSpeechPlayback } from './speech-playback.mjs';

/** Each beat has one picture framing, caption, and optional recording. */
export function createOpening(root, beats, media, enterInterviews, showScenery) {
  const part = name => root.querySelector(`[data-opening-${name}]`);
  const scene = part('scene');
  const shots = new Map(Array.from(root.querySelectorAll('template[data-opening-shot]'), shot => [shot.dataset.openingShot, shot]));
  const audio = part('audio');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  bindSpeechSpeed(root, audio, listeners.signal);
  let index = 0;
  let phase = 'idle';
  let active = false;
  const art = createOpeningArt(scene, shots, showScenery);

  function advance(narrate) {
    if (index + 1 < beats.length) showBeat(index + 1, narrate);
    else enterInterviews();
  }

  function reflect(state) {
    if (!active) return;
    phase = state.phase;
    if (phase === 'ended') {
      advance(true);
      return;
    }
    const running = phase === 'loading' || phase === 'playing';
    part('play').disabled = !state.available;
    part('play').textContent = running ? 'Pause briefing' : phase === 'paused' ? 'Resume briefing' : 'Start briefing';
    part('replay').disabled = index === 0 && phase === 'idle';
    part('status').textContent = state.failed || !state.available
      ? 'Audio is unavailable for this scene. Read its caption and continue when you’re ready.' : '';
  }
  const playback = createSpeechPlayback(audio, reflect);

  function showBeat(position, narrate) {
    index = position;
    const beat = beats[index];
    const src = recordingUrl(media, 'opening/' + beat.id);
    // Spoken captions are available to screen readers on demand. Announce a
    // manually advanced caption when the learner is reading without sound.
    part('script').setAttribute('aria-live', narrate && src ? 'off' : 'polite');
    root.dataset.view = beat.artwork ? 'illustration' : (beat.view ?? 'wide');
    art.show(beat);
    part('count').textContent = `Scene ${index + 1} of ${beats.length}`;
    part('title').textContent = beat.title;
    part('caption').textContent = beat.text;
    part('next').textContent = index < beats.length - 1 ? 'Next scene' : 'Enter interviews';
    playback.select([{ speaker: 'narrator', src }]);
    if (narrate && src) playback.replay();
  }

  function open(narrate = false) {
    active = true;
    root.hidden = false;
    showBeat(0, narrate);
  }

  function close() {
    active = false;
    art.clear();
    playback.stop();
    root.hidden = true;
  }

  part('play').addEventListener('click', playback.toggle, options);
  part('replay').addEventListener('click', () => showBeat(0, true), options);
  part('next').addEventListener('click', () => advance(phase === 'playing' || phase === 'loading'), options);
  part('skip').addEventListener('click', enterInterviews, options);
  window.addEventListener('pagehide', playback.stop, options);
  return { open, close };
}
