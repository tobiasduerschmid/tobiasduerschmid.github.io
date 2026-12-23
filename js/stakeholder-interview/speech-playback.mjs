import {findLastIndex} from './reverse-search.mjs';

/** One media element plays an ordered exchange; missing recordings remain readable. */
export function createSpeechPlayback(audio, changed) {
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let cues = [];
  let index = 0;
  let request = 0;
  let phase = 'idle';
  let currentSrc;
  let waitingForGesture;
  const failed = new Set();

  function publish(next) {
    phase = next;
    changed({
      phase, speaker: cues[index]?.speaker, dialogue: cues.length > 1,
      available: cues.some(cue => cue.src),
      missing: cues.filter(cue => !cue.src || failed.has(cue)).map(cue => cue.speaker),
      failed: failed.size > 0,
    });
  }

  function stop() {
    request++;
    waitingForGesture?.abort();
    index = 0;
    currentSrc = undefined;
    failed.clear();
    audio.pause();
    if (audio.hasAttribute('src')) {
      audio.removeAttribute('src');
      audio.load();
    }
    publish('idle');
  }

  function select(next) {
    cues = next;
    stop();
  }

  // A browser refuses sound that no click or key press asked for, as after a reload. That is not
  // a failed recording: the line stays ready and starts with the learner's next click or key press.
  function startWithNextGesture(start) {
    const attempt = request;
    publish('idle');
    waitingForGesture = new AbortController();
    const {signal} = waitingForGesture;
    const begin = () => {
      // A key that cannot unlock sound, such as Shift or Escape, leaves the line waiting.
      if (navigator.userActivation?.isActive === false) return;
      waitingForGesture?.abort();
      if (request === attempt) void start();
    };
    // A control that plays or changes the exchange handles its own click first, and this one stands down.
    for (const type of ['click', 'keydown']) document.addEventListener(type, begin, {signal});
  }

  function skipFailedCue() {
    failed.add(cues[index]);
    playFrom(index + 1);
  }

  // `pressed` marks sound the learner asked for with a control, as opposed to sound the page starts by itself.
  async function playFrom(start, {resume = false, time = 0, paused = false, source, pressed = false} = {}) {
    const attempt = ++request;
    waitingForGesture?.abort();
    index = cues.findIndex((cue, i) => i >= start && cue.src);
    if (index < 0) {
      publish(cues.every(cue => !cue.src || failed.has(cue)) ? 'failed' : 'ended');
      return;
    }
    const src = source ?? cues[index].src;
    currentSrc = src;
    publish('loading');
    // Paused jumps use a local copy that the seek bar already fetched.
    // With preload=none Firefox defers even the seek until playback,
    // leaving the portrait and timed captions on different speakers.
    audio.preload = source && paused ? 'metadata' : 'none';
    if (audio.getAttribute('src') !== src) audio.src = src;
    else if (audio.error) audio.load();
    // Some browsers reset the active rate when moving to another recording.
    audio.playbackRate = audio.defaultPlaybackRate;
    if (!resume) audio.currentTime = time;
    if (paused) {
      audio.pause();
      publish('paused');
      return;
    }
    try {
      await audio.play();
    } catch (error) {
      // Changing speakers, pausing and replaying all cancel a pending play().
      // The old promise must never advance the replacement conversation.
      if (request !== attempt) return;
      // A press that the browser still refuses is a failure the learner needs to hear about.
      // Sound the page started by itself, or a key that does not unlock sound, only needs another gesture.
      if (error?.name === 'NotAllowedError' && !pressed) {
        startWithNextGesture(() => playFrom(start, {resume, time, source}));
      } else skipFailedCue();
    }
  }

  function currentMedia() {
    return cues[index]?.src && audio.currentSrc === currentSrc;
  }

  function replay({pressed = false} = {}) {
    failed.clear();
    playFrom(0, {pressed});
  }

  /** The Play, Pause and Resume control. */
  function toggle() {
    if (phase === 'playing' || phase === 'loading') {
      request++;
      audio.pause();
      publish('paused');
    } else if (phase === 'paused') playFrom(index, {resume:true, source:currentSrc, pressed:true});
    else replay({pressed:true});
  }

  function changeStudentSource(src) {
    const student = cues.find(cue => cue.speaker === 'student');
    if (!student || student.src === src) return;
    student.src = src;
    failed.delete(student);
    if (cues[index] === student) stop();
    else publish(phase);
  }

  audio.addEventListener('playing', () => {
    if (currentMedia() && !audio.paused) publish('playing');
  }, options);
  audio.addEventListener('waiting', () => {
    if (currentMedia() && !audio.paused) publish('loading');
  }, options);
  audio.addEventListener('pause', () => {
    if (currentMedia() && audio.paused && !audio.ended && phase === 'playing') publish('paused');
  }, options);
  audio.addEventListener('ended', () => {
    if (currentMedia() && audio.ended && phase !== 'idle') playFrom(index + 1);
  }, options);
  audio.addEventListener('error', () => {
    if (currentMedia() && audio.error && (phase === 'loading' || phase === 'playing')) skipFailedCue();
  }, options);

  function destroy() {
    listeners.abort();
    select([]);
  }
  function position() {
    const cue = phase === 'ended' ? findLastIndex(cues, item => item.src) : index;
    return {cue, time:phase === 'idle' ? 0 : audio.currentTime, duration:audio.duration, phase};
  }

  return { select, toggle, replay, stop, changeStudentSource, position, seek:playFrom, destroy };
}
