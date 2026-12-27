/**
 * The crew's voices on a board (design section 39): one line at a time, from its recording, found by the line's words
 * (crew-clips.mjs), so a line that is recorded again or reworded needs no change here. A line without a recording stays
 * text. The board plays the voice itself, whether a face shows or not; the face (board-crew-face.mjs) follows its audio.
 *
 * It obeys what the student chose for Kite's voice (`on()`, `speed()`), goes through the game's voice mix with the
 * music ducked under it, and says nothing before the student's first press on the page. A crew line silences Kite, who
 * waits for its end; a line of his that starts silences the crew.
 *
 * The student speaks too (board-student-voice.mjs): `ask(words)` says the student's line a pressed key stands for, and
 * the crew's next line, like Kite's, waits for its end. Any other press ends it, so it never holds anyone up.
 *
 * createCrewVoice({ on(), speed(), signal }) → { say(line, { ready }?) → Promise<boolean>, stop(), audio, line(), retime(), onChange(listener),
 *   ask(words), asked(), student }
 * - `line`: `{ id, speaker, text }`; `say` replaces the line before and settles when this one is over: true if it was
 *   heard to its end, false if it stayed text or was cut short. With `ready` (a face coming up) the sound waits for it.
 * - `ask(words)`: ends the student's line on now and says the one of these words, if they are one; `asked()`: `{ words,
 *   done }` of the last key that was a line of the student's, `done` settling when it is over or null if it is not heard;
 *   read once.
 * - `audio`: the one audio element of every crew line, `student`: that of the student's lines.
 * - `line()`: the line on now, `{ id, person?, text, clip | null }`, kept until the next one or `stop()`.
 */
import { chosenVoice, studentClip, studentLine } from './board-student-voice.mjs';
import { crewClip, crewVoiced } from './crew-clips.mjs';
import { recordingRevision } from './interviewer.mjs';
import { kiteStarts } from './kite-voice.mjs';
import { voices } from './mixer.mjs';
import { setUnderscore } from './score.mjs';
import { voiceStarts } from './sound.mjs';

const recording = clip => new URL('../../assets/voidbound/speech/' + clip + '.mp3' + recordingRevision, import.meta.url).href;

let speakingNow = false;
let askingNow = false;
/** Whether a crew member or the student is speaking on a board now, so Kite holds his next line. */
export const crewSpeaking = () => speakingNow || askingNow;

// A browser that cannot say whether the page was used blocks a sound that comes too soon by itself.
const usedByStudent = () => navigator.userActivation?.hasBeenActive ?? true;

export function createCrewVoice({ on, speed, signal }) {
  const audio = new Audio();
  audio.preload = 'auto';
  const listeners = new Set();
  let connected = false;
  let line = null;
  let settle = null;
  const changed = () => { for (const listener of listeners) listener(line); };

  // The student's own voice, and their line on now: `{ done, over }`.
  const own = new Audio();
  let ownConnected = false;
  let asking = null;
  let pressed = null;

  // Safari starts a sound that comes a while after the press that led to it only from a player made or loaded during a
  // press (players.mjs). These two are made as the board opens, so the first press loads them.
  function unlock() {
    for (const player of [audio, own]) if (!player.hasAttribute('src')) player.load();
    for (const kind of ['click', 'keydown']) document.removeEventListener(kind, unlock, { capture: true });
  }
  for (const kind of ['click', 'keydown']) document.addEventListener(kind, unlock, { capture: true, signal });

  const retime = () => {
    for (const player of [audio, own]) {
      player.preservesPitch = true;
      player.defaultPlaybackRate = speed();
      player.playbackRate = speed();
    }
  };

  /** Ends the student's line, heard to its end or not. */
  function hush() {
    if (!asking) return;
    const { over: finished } = asking;
    asking = null;
    askingNow = false;
    own.pause();
    own.removeAttribute('src');
    own.load();
    setUnderscore(false);
    voiceStarts.dispatchEvent(new Event('end'));
    finished();
  }

  function ask(words) {
    if (signal?.aborted) return;
    hush();
    if (!studentLine(words)) return;
    const clip = on() && usedByStudent() ? studentClip(words, chosenVoice()) : null;
    pressed = { words: studentLine(words).text, done: null };
    if (!clip) return;
    stop();
    if (!ownConnected) voices.connect(own);
    ownConnected = true;
    let settled;
    const mine = asking = { done: new Promise(resolve => { settled = resolve; }), over: () => settled() };
    pressed.done = mine.done;
    askingNow = true;
    voiceStarts.dispatchEvent(new Event('start'));
    setUnderscore(true);
    own.src = recording(clip);
    retime();
    own.play().catch(() => { if (asking === mine) hush(); });
  }
  function asked() {
    const last = pressed;
    pressed = null;
    return last;
  }

  function over(heard) {
    if (speakingNow && settle) {
      speakingNow = false;
      setUnderscore(false);
      voiceStarts.dispatchEvent(new Event('end'));
    }
    const done = settle;
    settle = null;
    done?.(heard);
  }

  /** Ends the line on now. Without its source the face lets go of the line instead of holding it as if paused. */
  function stop() {
    if (settle) {
      audio.pause();
      over(false);
    }
    if (audio.hasAttribute('src')) {
      audio.removeAttribute('src');
      audio.load();
    }
    if (!line) return;
    line = null;
    changed();
  }

  function say(next, { ready = null } = {}) {
    if (signal?.aborted) return Promise.resolve(false);
    stop();
    const voiced = crewVoiced(next.text) && on() && usedByStudent();
    line = { ...next, clip: voiced ? crewClip(next.text) : null };
    changed();
    if (!voiced) return Promise.resolve(false);
    if (!connected) voices.connect(audio);
    connected = true;
    const heard = new Promise(resolve => { settle = resolve; });
    speakingNow = true;
    voiceStarts.dispatchEvent(new Event('start'));
    setUnderscore(true);
    const mine = line;
    const start = () => {
      if (line !== mine) return;
      audio.src = recording(mine.clip);
      retime();
      audio.play().catch(() => { if (line === mine) over(false); });
    };
    const first = [ready, asking?.done].filter(Boolean);
    if (first.length) Promise.all(first).then(start);
    else start();
    return heard;
  }

  audio.addEventListener('ended', () => over(true), { signal });
  audio.addEventListener('error', () => over(false), { signal });
  for (const end of ['ended', 'error']) own.addEventListener(end, () => { if (own.hasAttribute('src')) hush(); }, { signal });
  const silence = () => { hush(); stop(); };
  kiteStarts.addEventListener('start', () => { hush(); if (settle) stop(); }, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) silence(); }, { signal });
  signal?.addEventListener('abort', silence, { once: true });

  return {
    say, stop, audio, student: own, retime, ask, asked, hush,
    line: () => line,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
