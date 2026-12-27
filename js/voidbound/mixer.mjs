// Keep player volume downstream of the score's scene fades and dialogue ducking.
let context;

/** Opens the way to the loudspeakers ahead of the first sound, because that can take a second. */
export function prepareMixer() {
  try { context ??= window.AudioContext && createContext(); } catch { /* The first sound tries again. */ }
}

// Asking the sound card can take a moment, and its answer hardly ever changes.
let heardAfter = 0, askedAt = -Infinity;

/** Seconds from the mixer to the ear. Wireless headphones can take a fifth of a second. */
export function soundDelay() {
  if (context?.state !== 'running') return 0;
  const now = performance.now();
  if (now-askedAt > 1000) {
    askedAt = now;
    heardAfter = Math.min(.5, context.outputLatency || 0);
  }
  return heardAfter;
}

// Clips that are playing. The system can stop the whole context under them, for
// a call or because the loudspeakers have changed. In some browsers they then
// stand still, in others they go on without a sound.
const sounding = new Set();
function watch(audio) {
  audio.addEventListener('play', () => sounding.add(audio));
  for (const event of ['pause', 'ended', 'emptied', 'error']) audio.addEventListener(event, () => sounding.delete(audio));
}
function resume() {
  if (context.state !== 'running' && context.state !== 'closed') context.resume().catch(() => {});
}
function createContext() {
  const created = new AudioContext();
  created.addEventListener('statechange', () => { if (sounding.size) resume(); });
  return created;
}

function ramp(parameter, target, seconds) {
  const now = context.currentTime;
  const from = parameter.value;
  parameter.cancelScheduledValues(now);
  parameter.setValueAtTime(from, now);
  parameter.linearRampToValueAtTime(target, now + seconds);
}

function channel() {
  let level = 1;
  let output;
  const listeners = new Set();

  // Without Web Audio, mix on the element. Retain only playing clips and
  // pick up any changes made while a recording was queued or paused.
  function nativeVolume(audio) {
    let trackLevel = 1;
    // Unlike a Web Audio gain node, the element cannot amplify above unity.
    const apply = () => { audio.volume = Math.min(1, level * trackLevel); };
    const forget = () => listeners.delete(apply);
    audio.addEventListener('play', () => {
      listeners.add(apply);
      apply();
    });
    for (const event of ['pause', 'ended', 'emptied', 'error']) audio.addEventListener(event, forget);
    // Leaving an interview can remove its frame before the pause event fires.
    const owner = audio.ownerDocument.defaultView;
    if (owner !== window) owner.addEventListener('pagehide', forget, { once: true });
    apply();
    return target => {
      trackLevel = target;
      apply();
    };
  }

  function connect(audio) {
    if (!window.AudioContext) return nativeVolume(audio);
    try {
      context ??= createContext();
      if (!output) {
        output = context.createGain();
        output.gain.value = level;
        output.connect(context.destination);
      }
      const track = context.createGain();
      context.createMediaElementSource(audio).connect(track).connect(output);
      watch(audio);
      resume();
      audio.addEventListener('play', resume);
      let targetLevel;
      return (target, duration = 0) => {
        if (target === targetLevel) return;
        targetLevel = target;
        ramp(track.gain, target, duration);
      };
    } catch {
      return nativeVolume(audio);
    }
  }

  return {
    connect,
    onChange(listener, signal) {
      listeners.add(listener);
      signal.addEventListener('abort', () => listeners.delete(listener), { once: true });
    },
    get level() { return level; },
    set level(value) {
      level = value;
      if (output) ramp(output.gain, level, .025);
      for (const apply of listeners) apply(level);
    },
  };
}

export const music = channel();
export const voices = channel();
