// Keep player volume downstream of the score's scene fades and dialogue ducking.
let context;

/** Opens the way to the loudspeakers ahead of the first sound, because that can take a second. */
export function prepareMixer() {
  try { context ??= window.AudioContext && new AudioContext(); } catch { /* The first sound tries again. */ }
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
    const apply = () => { audio.volume = level * trackLevel; };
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
      context ??= new AudioContext();
      if (!output) {
        output = context.createGain();
        output.gain.value = level;
        output.connect(context.destination);
      }
      const track = context.createGain();
      context.createMediaElementSource(audio).connect(track).connect(output);
      const resume = () => {
        if (context.state !== 'running') context.resume().catch(() => {});
      };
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
