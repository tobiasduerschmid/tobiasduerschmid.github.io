import { music } from './mixer.mjs';
import { retryTwice } from './patient-loading.mjs';
import { playerFor } from './players.mjs';

// One score spans the bridge, the interview player and the design editor. The films have music of their own.
const tracks = ['hollow-signal', 'hollow-signal-2'];
const controls = new Set();
let current;
let playing = false;
let level = 0.19;

function makeTrack(index, initialLevel = level) {
  const audio = playerFor(new URL('../../assets/voidbound/music/' + tracks[index] + '.mp3', import.meta.url).href);
  const volume = music.connect(audio);
  volume(initialLevel);
  audio.onended = () => { if (audio === current?.audio) start(1-index); };
  retryTwice(audio, () => playing && audio === current?.audio && !document.hidden);
  return { audio, index, volume };
}

function setPlaying(on) {
  playing = on;
  for (const button of controls) button.setAttribute('aria-pressed', String(on));
  const track = current?.audio;
  if (!track) return;
  if (!on || document.hidden) return track.pause();
  track.play().catch(error => {
    // A track that failed to load comes back by itself, see makeTrack.
    if (current?.audio === track && error.name !== 'AbortError' && !track.error) setPlaying(false);
  });
}

function start(index) {
  current?.audio.pause();
  current = makeTrack(index);
  setPlaying(true);
}

// Whether the student has chosen music on or off: with a Music switch, or by starting the intro.
let chosen = false;
export const chooseMusic = () => { chosen = true; };

export function musicControl(button) {
  controls.add(button);
  button.hidden = false;
  button.setAttribute('aria-pressed', String(playing));
  button.onclick = () => {
    chosen = true;
    if (current) setPlaying(!playing);
    else start(0);
  };
  return () => controls.delete(button);
}

/** Opening an interview is a click, so the score may start there for a student who never chose. */
export function interviewMusic() {
  if (chosen || playing) return;
  if (current) setPlaying(true);
  else start(0);
}

/** The theme of the bridge plays, after a film that had music. */
export function playTheme() {
  if (playing) return;
  if (current) setPlaying(true);
  else start(0);
}

/** Whether a film may play music: the student has not switched it off. */
export const musicWanted = () => !chosen || playing;

/** A film with music of its own is about to play. Returns what brings the score back after it, if it played before. */
export function makeWayForFilm() {
  if (!playing) return () => {};
  setPlaying(false);
  return () => setPlaying(true);
}

// Seconds of the theme between which it takes over from the music of a film, centered on its first strong note.
const rises = [2.3, 4.7];
let ready;
/** Loads the theme that leadInTheme will play. */
export function prepareTheme() {
  ready ??= makeTrack(0, 0);
  ready.audio.preload = 'auto';
}

/** The theme of the bridge begins under the last words of a film, and its first strong note takes over from the film's music. It simply plays on when the film is over. */
export function leadInTheme() {
  prepareTheme();
  const before = current, theme = current = ready;
  ready = undefined;
  let frame;
  setPlaying(true);
  (function rise() {
    const share = Math.min(1, Math.max(0, (theme.audio.currentTime-rises[0])/(rises[1]-rises[0])));
    theme.volume(level*Math.sin(share*Math.PI/2), .05);
    if (share < 1 && current === theme) frame = requestAnimationFrame(rise);
  })();
  return {
    takeBack() {
      cancelAnimationFrame(frame);
      setPlaying(false);
      current = before;
    },
  };
}

export function setUnderscore(quiet) {
  level = quiet ? 0.08 : 0.19;
  current?.volume(level, quiet ? 0.15 : 0.65);
}

/** A film without music of its own is about to play. The score goes on under it, softer. Returns what raises it again. */
export function underFilm() {
  setUnderscore(true);
  return () => setUnderscore(false);
}

document.addEventListener('visibilitychange', () => setPlaying(playing));
window.addEventListener('pagehide', () => current?.audio.pause());
window.addEventListener('pageshow', () => setPlaying(playing));
