/**
 * Kite's voice beside an exercise: plays his recorded lines (kite-clips.mjs) as the guide shows them.
 *
 * Each `say(texts)` replaces what Kite was saying and plays the voiced texts in order, once. Nothing plays before the
 * student's first press on the page, while `quiet()` holds (a crew line, a picture, an open interview), or while his
 * voice is switched off; a crew line that starts silences him. Playing never moves focus. The clips go through the
 * game's voice mix, so its volume applies, and the music ducks under him as it does under the crew.
 *
 * createKiteVoice({ on(), quiet() }) → { say(texts), replay(text), stop(), voiced(text), dispose() }
 */
import { kiteClip, kiteVoiced } from './kite-clips.mjs';
import { speech, voiceStarts } from './sound.mjs';
import { setUnderscore } from './score.mjs';

// Until the student presses something, the page stays silent; the browser would block the sound anyway.
let pressed = Boolean(globalThis.navigator?.userActivation?.hasBeenActive);
if (!pressed && globalThis.document) {
  const arm = () => { pressed = true; };
  for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, arm, { capture: true, once: true });
}

export function createKiteVoice({ on, quiet }) {
  let audio = null;
  let queue = [];
  // Lines that arrived under a crew line, said once it ends. A talk in a place says when it speaks but not when it
  // stops, so the wait also looks again every few tenths of a second.
  let waiting = null;
  let looking = null;
  const hold = lines => {
    waiting = lines;
    clearInterval(looking);
    looking = lines && setInterval(() => { if (!quiet()) resume(); }, 300);
  };

  function stop() {
    queue = [];
    hold(null);
    if (!audio) return;
    audio.pause();
    audio = null;
    setUnderscore(false);
  }

  function next() {
    const text = queue.shift();
    if (!text) {
      if (audio) setUnderscore(false);
      audio = null;
      return;
    }
    const clip = text instanceof HTMLMediaElement ? text : speech(kiteClip(text));
    audio = clip;
    setUnderscore(true);
    clip.addEventListener('ended', () => { if (audio === clip) next(); });
    clip.addEventListener('error', () => { if (audio === clip) next(); });
    clip.play().catch(() => { if (audio === clip) stop(); });
  }

  /** Plays `texts` in order, the voiced ones, in place of whatever Kite was saying. */
  function say(texts, { asked = false } = {}) {
    const lines = [texts].flat().filter(text => text && kiteVoiced(text));
    if (!lines.length) return;
    stop();
    // A replay is the student's own request: it plays even with his voice switched off.
    if (!asked && (!pressed || !on())) return;
    if (!asked && quiet()) {
      hold(lines);
      return;
    }
    // Every clip of the line starts loading now, so none waits for the network when its turn comes.
    queue = lines.map((text, index) => {
      if (!index) return text;
      const clip = speech(kiteClip(text));
      clip.preload = 'auto';
      return clip;
    });
    next();
  }

  const silence = () => {
    const held = audio ? null : waiting;
    stop();
    hold(held);
  };
  // A crew line that ends lets through what waited behind it, unless something else still keeps him quiet.
  function resume() {
    const lines = waiting;
    if (!lines || quiet()) return;
    hold(null);
    say(lines);
  }
  voiceStarts.addEventListener('start', silence);
  voiceStarts.addEventListener('end', resume);

  return {
    say,
    /** The student asked to hear `text` again: it plays even if he spoke it before. */
    replay: text => say(text, { asked: true }),
    stop,
    voiced: text => Boolean(text) && kiteVoiced(text),
    dispose() {
      stop();
      voiceStarts.removeEventListener('start', silence);
      voiceStarts.removeEventListener('end', resume);
    },
  };
}
