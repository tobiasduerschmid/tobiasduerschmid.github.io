/**
 * Kite's voice beside an exercise: plays his recorded lines (kite-clips.mjs) as the guide shows them.
 *
 * Each `say(texts)` plays the voiced texts in order, once: in place of what Kite was saying if the student pressed
 * something since he began, else after it (kite-turns.mjs: a board drawn again never cuts him off). Nothing plays before the
 * student's first press on the page, while `quiet()` holds (a crew line, a picture, an open interview), or while his
 * voice is switched off; a crew line that starts silences him. Playing never moves focus. The clips go through the
 * game's voice mix, so its volume applies, and the music ducks under him as it does under the crew.
 *
 * A line with a number has no clip of its own when the board can say it with many numbers: it is joined from
 * recorded pieces (kite-join.mjs) as it is about to be said, and then plays as one clip like any other. A wording
 * with neither a clip nor a complete plan stays text, as before.
 *
 * Every line plays at the speed the student chose (kite-speed.mjs), its pitch kept; `setSpeed` also retimes the line
 * playing now. The speed is his voice's alone: the crew's lines and the films play at their own pace.
 *
 * createKiteVoice({ on(), quiet(), signal? }) → { say(texts), replay(text), stop(), voiced(text), speaking(), saying(), silent(),
 *   interrupted(), presses(), setSpeed(speed), dispose() }
 * `kiteStarts` fires `start` as a clip of his begins, so a crew line on a board ends (board-crew-voice.mjs).
 */
import { kiteClip, kiteVoiced } from './kite-clips.mjs';
import { joinedSpeech, kitePlan } from './kite-join.mjs';
import { createTurns } from './kite-turns.mjs';
import { voices } from './mixer.mjs';
import { playerFor } from './players.mjs';
import { speech, voiceStarts } from './sound.mjs';
import { setUnderscore } from './score.mjs';

/** Whether Kite can say `text`: a clip of these words, or a plan that joins it. */
export const kiteSpeaks = text => Boolean(text) && (kiteVoiced(text) || Boolean(kitePlan(text)));

// A joined line as an element on the voice mix, as sound.mjs makes one for a clip.
const mixed = url => {
  const audio = playerFor(url);
  voices.connect(audio);
  return audio;
};
// A line's audio: its clip, or a promise of the joined line. Joining starts here, so it is ready sooner.
const audioOf = text => (kiteVoiced(text) ? speech(kiteClip(text)) : joinedSpeech(text, mixed));

// Until the student presses something, the page stays silent; the browser would block the sound anyway.
let pressed = Boolean(globalThis.navigator?.userActivation?.hasBeenActive);
if (!pressed && globalThis.document) {
  const arm = () => { pressed = true; };
  for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, arm, { capture: true, once: true });
}

export const kiteStarts = new EventTarget();

export function createKiteVoice({ on, quiet, signal }) {
  let disposed = false;
  let audio = null;
  let speed = 1;
  const retime = clip => {
    clip.preservesPitch = true;
    // A load resets the rate to the default one, so both carry the speed.
    clip.defaultPlaybackRate = speed;
    clip.playbackRate = speed;
  };
  let queue = [];
  // The lines of every say() he is still on, as keys: the same lines handed over again go on as they are.
  let saying = new Set();
  // Whether the student pressed since he began (kite-turns.mjs).
  const turns = createTurns();
  const press = event => { if (event.type === 'pointerdown' || event.key === 'Enter' || event.key === ' ') turns.press(); };
  if (globalThis.document) for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, press, { capture: true });
  // Lines that arrived under a crew line, said once it ends. A talk in a place says when it speaks but not when it
  // stops, so the wait also looks again every few tenths of a second.
  let waiting = null;
  let looking = null;
  const hold = lines => {
    waiting = lines;
    clearInterval(looking);
    looking = lines && setInterval(() => { if (!quiet()) resume(); }, 300);
  };

  // A joined line still being put together; stopping drops it.
  let waitingFor = null;
  // The board must keep his turn even while another speaker has the floor.
  const busy = () => Boolean(audio || waitingFor || queue.length || waiting);

  // Who waits for him to have said everything (`silent`).
  let listeners = [];
  const done = () => { for (const listener of listeners.splice(0)) listener(); };

  function stop() {
    queue = [];
    hold(null);
    waitingFor = null;
    if (audio) {
      audio.pause();
      audio.release?.();
      audio = null;
      setUnderscore(false);
    }
    done();
  }

  function next() {
    const text = queue.shift();
    if (!text) {
      if (audio) setUnderscore(false);
      audio = null;
      done();
      return;
    }
    const made = typeof text === 'string' ? audioOf(text) : text;
    if (made instanceof Promise) {
      // The pieces of a joined line are still loading: play it when they are in, unless something else came first.
      const ticket = made;
      waitingFor = ticket;
      ticket.then(clip => { if (waitingFor === ticket) { waitingFor = null; start(clip); } else clip.release?.(); },
        () => { if (waitingFor === ticket) { waitingFor = null; next(); } });
      return;
    }
    start(made);
  }

  function start(clip) {
    audio = clip;
    retime(clip);
    kiteStarts.dispatchEvent(new Event('start'));
    setUnderscore(true);
    clip.addEventListener('ended', () => { if (audio === clip) next(); });
    clip.addEventListener('error', () => { if (audio === clip) next(); });
    clip.play().catch(() => { if (audio === clip) stop(); });
  }

  /** Plays `texts` in order, the voiced ones, in place of whatever Kite was saying. */
  function say(texts, { asked = false } = {}) {
    if (disposed || signal?.aborted) return;
    const lines = [texts].flat().filter(kiteSpeaks);
    if (!lines.length) return;
    const key = JSON.stringify(lines);
    // The very lines he is on, handed over again (a board drawn twice): he goes on, not from the start. New lines with
    // no press of the student's since he began wait behind his; after a press they replace his.
    const move = turns.next(lines, { busy: busy(), asked, same: saying.has(key) });
    if (move === 'keep') return;
    if (move === 'append') {
      saying.add(key);
      if (audio || waitingFor || queue.length) queue.push(...lines);
      else hold([...waiting, ...lines]);
      return;
    }
    stop();
    saying = new Set([key]);
    // A replay is the student's own request: it plays even with his voice switched off.
    if (!asked && (!pressed || !on())) return;
    if (!asked && quiet()) {
      hold(lines);
      return;
    }
    play(lines);
  }

  function play(lines) {
    // Every clip of the line starts loading now, so none waits for the network when its turn comes.
    queue = lines.map((text, index) => {
      if (!index) return text;
      const clip = audioOf(text);
      if (clip instanceof HTMLMediaElement) clip.preload = 'auto';
      else clip.catch(() => {});
      return clip;
    });
    next();
  }

  // A held reply keeps its turn and its silent() listeners across speakers and into playback.
  const silence = () => { if (!waiting) stop(); };
  // A crew line that ends lets through what waited behind it, unless something else still keeps him quiet.
  function resume() {
    // Aborting a board ends the crew's line before the board can dispose this voice.
    if (signal?.aborted) return stop();
    const lines = waiting;
    if (!lines || quiet()) return;
    turns.begin();
    if (!on()) return stop();
    hold(null);
    play(lines);
  }
  voiceStarts.addEventListener('start', silence);
  voiceStarts.addEventListener('end', resume);

  return {
    say,
    /** The student asked to hear `text` again: it plays even if he spoke it before. */
    replay: text => say(text, { asked: true }),
    stop,
    voiced: kiteSpeaks,
    /** Whether one of his clips is playing now (his emblem on the board speaks while it does). */
    speaking: () => Boolean(audio && !audio.paused && !audio.ended),
    /** Whether he is still on the lines of his last say(): one plays, the next is loading, or more wait their turn. */
    saying: busy,
    /** Settles once he has said what he was given, or was stopped; at once if he says nothing. */
    silent: () => (busy() ? new Promise(resolve => { listeners.push(resolve); }) : Promise.resolve()),
    /** Speaks at `speed` from now on, the line playing now included. */
    setSpeed(next) {
      speed = next;
      if (audio) retime(audio);
    },
    /** Whether the student pressed something since the lines he is on were handed over. */
    interrupted: () => turns.interrupted(),
    presses: () => turns.presses(),
    begin: () => turns.begin(),
    dispose() {
      disposed = true;
      stop();
      if (globalThis.document) for (const kind of ['pointerdown', 'keydown']) document.removeEventListener(kind, press, { capture: true });
      voiceStarts.removeEventListener('start', silence);
      voiceStarts.removeEventListener('end', resume);
    },
  };
}
