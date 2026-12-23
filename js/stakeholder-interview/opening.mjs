import { createOpeningArt } from './opening-art.mjs';
import { bindSpeechSpeed, speechCue } from './speech-media.mjs';
import { createSpeechPlayback } from './speech-playback.mjs';
import { createSentenceHighlight } from './sentence-highlight.mjs';

const finalSceneHoldMs = 2000;

/** Each beat has one picture framing, caption, and optional recording. */
export function createOpening(root, beats, media, enterInterviews, showScenery) {
  const part = name => root.querySelector(`[data-opening-${name}]`);
  const scene = part('scene');
  const shots = new Map(Array.from(root.querySelectorAll('template[data-opening-shot]'), shot => [shot.dataset.openingShot, shot]));
  const audio = part('audio');
  const unavailable = part('unavailable').dataset.openingMeasure;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const captions = createSentenceHighlight(audio, listeners.signal);
  bindSpeechSpeed(root, audio, listeners.signal);
  let index = 0;
  let phase = 'idle';
  let active = false;
  let handoffTimer;
  let fade;
  const art = createOpeningArt(scene, shots, showScenery);

  function cancelHandoff() {
    clearTimeout(handoffTimer);
    fade?.cancel();
    fade = undefined;
  }

  function handOff() {
    if (document.hidden || window.__prefersReducedMotion?.()) {
      enterInterviews();
      return;
    }
    fade = root.animate([{opacity:1}, {opacity:.4}], {duration:180, easing:'ease-in', fill:'forwards'});
    void fade.finished.then(() => enterInterviews(true), () => { /* A learner chose another action. */ });
  }

  function advance(narrate) {
    if (index + 1 < beats.length) showBeat(index + 1, narrate);
    else enterInterviews();
  }

  function reflect(state) {
    captions.reflect(state);
    if (!active) return;
    cancelHandoff();
    phase = state.phase;
    if (phase === 'ended') {
      if (index + 1 < beats.length) {
        advance(true);
        return;
      }
      handoffTimer = setTimeout(handOff, finalSceneHoldMs);
    }
    const running = phase === 'loading' || phase === 'playing';
    // Without a recording there is nothing to start, so nobody waits for it.
    if (running || !state.available) delete scene.dataset.waiting;
    part('play').disabled = !state.available;
    part('play-label').textContent = running ? 'Pause briefing' : phase === 'paused' ? 'Resume briefing'
      : phase === 'ended' ? 'Replay scene' : 'Start briefing';
    part('replay').disabled = index === 0 && phase === 'idle';
    part('status').textContent = state.failed || !state.available ? unavailable : '';
  }
  const playback = createSpeechPlayback(audio, reflect);

  function showBeat(position, narrate) {
    index = position;
    if (index > 0) delete scene.dataset.waiting;
    const beat = beats[index];
    const cue = speechCue(media, 'opening/' + beat.id, 'narrator');
    // Spoken captions are available to screen readers on demand. Announce a
    // manually advanced caption when the learner is reading without sound.
    part('script').setAttribute('aria-live', narrate && cue.src ? 'off' : 'polite');
    root.dataset.view = beat.artwork ? 'illustration' : (beat.view ?? 'wide');
    void art.show(beat, beats[index + 1]);
    // A short landscape screen scrolls the text alongside the illustration.
    part('script').parentElement.scrollTop = 0;
    part('count').textContent = `Scene ${index + 1} of ${beats.length}`;
    part('title').textContent = beat.title;
    captions.setText('narrator', part('caption'), beat.text, cue.timings);
    part('next-label').textContent = index < beats.length - 1 ? 'Next scene' : 'Enter interviews';
    playback.select([cue]);
    if (narrate && cue.src) playback.replay();
  }

  function open(narrate = false) {
    active = true;
    root.hidden = false;
    // The people in the first shot set to work once the learner starts the briefing.
    if (!narrate) scene.dataset.waiting = '';
    showBeat(0, narrate);
  }

  function close() {
    active = false;
    cancelHandoff();
    art.clear();
    playback.stop();
    root.hidden = true;
  }

  part('play').addEventListener('click', playback.toggle, options);
  part('replay').addEventListener('click', () => showBeat(0, true), options);
  part('next').addEventListener('click', () => advance(phase === 'playing' || phase === 'loading'), options);
  part('skip').addEventListener('click', () => enterInterviews(), options);
  window.addEventListener('pagehide', playback.stop, options);
  return { open, close };
}
