import { openingAudio } from './opening-cues.mjs';
import { jumpStart } from './flight-clock.mjs';
import { music } from './mixer.mjs';

// One score spans the bridge, the interview player and the design editor.
const tracks = ['first-contact', 'hollow-signal', 'hollow-signal-2'];
const controls = new Set();
const openingLevel = .15;
let current;
let bridge;
let outgoing;
let fadeStart;
let fadeFrame;
let playing = false;
let level = 0.19;

function makeTrack(index, initialLevel = level) {
  const url = new URL('../../assets/voidbound/music/' + tracks[index] + '.mp3', import.meta.url);
  const audio = new Audio(url.href);
  audio.preload = 'auto';
  const volume = music.connect(audio);
  volume(initialLevel);
  audio.onended = () => {
    if (audio !== current?.audio) return;
    if (index === 0) setPlaying(false);
    else start(index === 1 ? 2 : 1);
  };
  return { audio, index, volume };
}

function endFade() {
  cancelAnimationFrame(fadeFrame);
  outgoing?.audio.pause();
  outgoing = undefined;
}

// The Hollow Signal's first strong note is 3.5 seconds in. Center an
// equal-power fade on that note. Its playback clock holds the mix steady
// during buffering, even when the player skips ahead on a slow connection.
function crossfade() {
  const seconds = current.audio.currentTime;
  if (seconds >= 4.8 || outgoing.audio.ended) {
    endFade();
    current.volume(level, .05);
    return;
  }
  const progress = Math.max(0, Math.min(1, (seconds - 2.3) / 2.4));
  const angle = progress * Math.PI / 2;
  // Ease the score under the first line even if the new track is still loading.
  const duck = Math.min(1, (outgoing.audio.currentTime - fadeStart) / .55);
  outgoing.volume((openingLevel + (level - openingLevel) * duck) * Math.cos(angle), .05);
  current.volume(level * Math.sin(angle), .05);
  fadeFrame = requestAnimationFrame(crossfade);
}

function setPlaying(on) {
  playing = on;
  for (const button of controls) button.setAttribute('aria-pressed', String(on));
  const clip = current?.audio;
  if (!clip) return;
  cancelAnimationFrame(fadeFrame);
  if (!on || document.hidden) {
    clip.pause();
    outgoing?.audio.pause();
    return;
  }
  if (outgoing) {
    if (outgoing.audio.paused && !outgoing.audio.ended) outgoing.audio.play().catch(() => {});
    fadeFrame = requestAnimationFrame(crossfade);
  }
  clip.play().catch(error => {
    if (current?.audio === clip && error.name !== 'AbortError') setPlaying(false);
  });
}

function start(index) {
  endFade();
  current?.audio.pause();
  current = makeTrack(index, index === 0 ? openingLevel : level);
  setPlaying(true);
  return current.audio;
}

// Whether the student has chosen music on or off: a Music switch, or starting the intro.
let chosen = false;

export function musicControl(button) {
  controls.add(button);
  button.hidden = false;
  button.setAttribute('aria-pressed', String(playing));
  button.onclick = () => {
    chosen = true;
    if (current) setPlaying(!playing);
    else start(1);
  };
  return () => controls.delete(button);
}

/** Opening an interview is a click, so the score may start there for a student who never chose. */
export function interviewMusic() {
  if (chosen || playing) return;
  if (current) setPlaying(true);
  else start(1);
}

export function setUnderscore(quiet) {
  level = quiet ? 0.08 : 0.19;
  // During the transition both tracks share this level under the dialogue.
  if (current?.index && !outgoing) current.volume(level, quiet ? 0.15 : 0.65);
}

export function startOpening() {
  const opening = start(0);
  bridge = makeTrack(1, 0);
  return opening;
}

// Give the power cuts room to register. Restore the bed slowly under
// the following line. The pilot's unspoken crossing is the only swell.
export function scoreScene(id, time) {
  if (current?.index !== 0) return;
  const exposed = id === 'crossing' && time >= jumpStart && time < openingAudio.crossing.starts[3]-1.6;
  const silence = id === 'crossing' && time >= openingAudio.crossing.duration
    || id === 'arrival-dark' && time < -.68
    || id === 'charter' && time >= -2.75 && time < openingAudio.charter.duration;
  current.volume(silence ? .052 : exposed ? .31 : openingLevel, silence ? .24 : exposed ? 2 : 1.3);
}

// A normal cut lets the strings carry through. Back, Replay and Next
// return to the same musical beat as an uninterrupted screening.
export function cueOpening(seconds) {
  if (current?.index !== 0) return;
  current.audio.currentTime = Math.max(0, seconds);
  current.volume(openingLevel, .08);
}

export function pauseOpening() {
  setPlaying(false);
}

export function continueOpening() {
  setPlaying(true);
}

export function finishOpening(withMusic) {
  chosen = true;
  if (!withMusic) {
    setPlaying(false);
    endFade();
    if (current?.index === 0) current = undefined;
    else current?.volume(level);
    bridge = undefined;
    return;
  }
  if (current?.index === 0 && !current.audio.paused) {
    outgoing = current;
    fadeStart = outgoing.audio.currentTime;
  }
  current = bridge && !bridge.audio.error ? bridge : makeTrack(1, 0);
  bridge = undefined;
  if (!outgoing) current.volume(level);
  setPlaying(true);
}

document.addEventListener('visibilitychange', () => setPlaying(playing));
window.addEventListener('pagehide', () => {
  cancelAnimationFrame(fadeFrame);
  outgoing?.audio.pause();
  current?.audio.pause();
});
window.addEventListener('pageshow', () => setPlaying(playing));
