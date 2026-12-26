import { openingAudio } from './opening-cues.mjs';
import { pieceBegins } from './clip-clock.mjs';
import { mixedFor } from './foley.mjs';
import { hullStrike, jumpStart } from './flight-clock.mjs';
import { music, soundDelay } from './mixer.mjs';
import { retryTwice } from './patient-loading.mjs';
import { playerFor } from './players.mjs';

// One score spans the bridge, the interview player and the design editor.
const tracks = ['first-contact', 'hollow-signal', 'hollow-signal-2', 'clip-1'];
const controls = new Set();
const openingLevel = .15;
// The clip after the first exercise has music of its own.
const clipTrack = 3, clipLevel = .42;
const filmLevel = () => current?.index === clipTrack ? clipLevel : openingLevel;
// What played before the clip, and goes on after it.
let aside;
let current;
let bridge;
// The music of the film, once it has passed the score on to the theme.
let passed;
let outgoing;
let fadeStart;
let fadeFrame;
let playing = false;
let level = 0.19;

function makeTrack(index, initialLevel = level) {
  const url = new URL('../../assets/voidbound/music/' + tracks[index] + '.mp3', import.meta.url);
  // A new cut has a new address, so that no browser plays the old one to it.
  if (index === clipTrack) url.search = 'mix=' + mixedFor.music;
  const audio = playerFor(url.href);
  const volume = music.connect(audio);
  volume(initialLevel);
  audio.onended = () => {
    if (audio !== current?.audio) return;
    if (index === 0) setPlaying(false);
    else if (index !== clipTrack) start(index === 1 ? 2 : 1);
  };
  retryTwice(audio, () => playing && audio === current?.audio && !document.hidden);
  return { audio, index, volume };
}

function endFade() {
  cancelAnimationFrame(fadeFrame);
  outgoing?.audio.pause();
  outgoing = undefined;
}

// Center an equal-power fade on the first strong note of The Hollow Signal. Its
// playback clock holds the mix steady during buffering, even when the player
// skips ahead on a slow connection.
function crossfade() {
  const seconds = current.audio.currentTime;
  if (seconds >= 4.8 || outgoing.audio.ended) {
    endFade();
    current.volume(level, .05);
    return;
  }
  const progress = Math.max(0, Math.min(1, (seconds - 2.3) / 2.4));
  const angle = progress * Math.PI / 2;
  // Ease the score under the first line even if the new track is still loading,
  // but never raise it under the last line of the film.
  const duck = Math.min(1, (outgoing.audio.currentTime - fadeStart) / .55);
  outgoing.volume((openingLevel + Math.min(0, level - openingLevel) * duck) * Math.cos(angle), .05);
  current.volume(level * Math.sin(angle), .05);
  fadeFrame = requestAnimationFrame(crossfade);
}

// Seconds into The Hollow Signal at which that note sounds.
const firstNote = 3.5;
// The music of the film dies away under Mara's last words. The note takes over
// right after them and carries the hold on the bridge.
const passAt = openingAudio['your-watch'].duration + .05 - firstNote;

function passOn() {
  outgoing = passed = current;
  fadeStart = outgoing.audio.currentTime;
  current = bridge;
  bridge = undefined;
  setPlaying(true);
}

// The viewer went back into the film, whose own music returns.
function takeBack() {
  endFade();
  bridge = current;
  bridge.audio.pause();
  bridge.audio.currentTime = 0;
  bridge.volume(0);
  current = passed;
  passed = undefined;
  if (playing) setPlaying(true);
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
    // A track that failed to load comes back by itself, see makeTrack.
    if (current?.audio === clip && error.name !== 'AbortError' && !clip.error) setPlaying(false);
  });
}

function start(index) {
  endFade();
  current?.audio.pause();
  current = makeTrack(index, index === clipTrack ? clipLevel : index === 0 ? openingLevel : level);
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

/** Whether a film may play music: the student has not switched it off. */
export const musicWanted = () => !chosen || playing;

/** A film with music of its own is about to play. Returns what brings the score back after it, if it played before. */
export function makeWayForFilm() {
  if (!playing) return () => {};
  setPlaying(false);
  return () => setPlaying(true);
}

export function setUnderscore(quiet) {
  level = quiet ? 0.08 : 0.19;
  // During the transition both tracks share this level under the dialogue.
  if (current?.index && !outgoing) current.volume(level, quiet ? 0.15 : 0.65);
}

export function startOpening() {
  const opening = start(0);
  // This press of a button also allows the music after the film. That is
  // needed in minutes, so it does not compete with the pictures until then.
  bridge = makeTrack(1, 0);
  bridge.audio.preload = 'none';
  return opening;
}

/** Loads the music that follows the film. */
export function prepareTheme() {
  if (bridge) bridge.audio.preload = 'auto';
}

/** The music of the clip. The theme of the bridge steps back for it, unless the student has switched the music off. */
export function startClip() {
  if (chosen && !playing) return;
  if (current?.index === clipTrack) return;
  endFade();
  aside = current;
  current = undefined;
  if (aside) {
    const theme = aside.audio;
    aside.volume(0,.5);
    setTimeout(() => { if (theme !== current?.audio) theme.pause(); },1800);
  }
  start(clipTrack);
}

/** The bridge returns, and its theme with it. */
export function finishClip() {
  if (current?.index !== clipTrack) return;
  const { audio, volume } = current;
  volume(0,.7);
  setTimeout(() => audio.pause(),2500);
  current = aside;
  aside = undefined;
  if (!current) return void start(1);
  current.volume(level,.8);
  setPlaying(true);
}

// Give the power cuts room to register. Restore the bed slowly under
// the following line. The pilot's unspoken crossing is the only swell.
// The music ducks for half a second, so that the rock hits into a quiet.
export function scoreScene(id, time) {
  if (current?.index !== 0) return;
  const exposed = id === 'crossing' && time >= jumpStart && time < openingAudio.crossing.starts[3]-1.6;
  const silence = id === 'crossing' && time >= openingAudio.crossing.duration
    || id === 'crossing' && time >= hullStrike-.2 && time < hullStrike+.35
    || id === 'arrival-dark' && time < -.68
    || id === 'charter' && time >= -2.75 && time < openingAudio.charter.duration;
  current.volume(silence ? .052 : exposed ? .31 : openingLevel, silence ? .24 : exposed ? 2 : 1.3);
  if (id === 'your-watch' && time >= passAt && bridge && !bridge.audio.error) passOn();
}

// A normal cut lets the strings carry through. Back, Replay and Next
// return to the same musical beat as an uninterrupted screening.
export function cueOpening(seconds) {
  if (passed) takeBack();
  if (current?.index !== 0 && current?.index !== clipTrack) return;
  placed = 0;
  current.audio.currentTime = Math.max(0, seconds + (current.index === clipTrack ? soundDelay() : 0));
  current.volume(filmLevel(), .08);
}

// A scene that had to wait, or a computer that slept, can leave the score far
// away from the picture. Small differences are better than a jump in the music.
const farAway = 1.5;
// The music of a clip plays untouched. Faster or slower, even by a few hundredths, one hears it in every
// long note, and every step repeats or swallows some of it. The pictures come back to it by themselves
// within a cut or two, see edit.mjs. Only after a real standstill, as when the computer has slept,
// does it go after them, in one step under a short fade.
const leapsAfter = farAway, fades = .05;
// Before its first note nobody hears a step. There it is put in its place, a few times at most.
const unheard = pieceBegins-1, exact = .04;
let leaping = false, placed = 0;
// After one such step the music is left in peace for this many milliseconds, whatever happens.
const peace = 20000;
let leapt = -Infinity;
function goAfter(seconds) {
  if (leaping) return;
  leaping = true;
  const { audio, volume } = current, asked = performance.now();
  volume(0,fades/3);
  setTimeout(() => {
    leaping = false;
    if (current?.audio !== audio) return;
    audio.currentTime = Math.max(0,seconds+(performance.now()-asked)/1000);
    volume(filmLevel(),fades);
  },1000*fades);
}
export function alignOpening(seconds) {
  const film = current?.index === 0 || current?.index === clipTrack;
  // Something outside the page has paused the music alone.
  if (film && playing && current.audio.paused && !current.audio.ended && !current.audio.error) setPlaying(true);
  if (!film || current.audio.paused || current.audio.seeking || !current.audio.readyState) return;
  // The pictures of the clip are cut to its music, and the ear is behind the player.
  if (current.index === clipTrack) {
    const off = Math.abs(current.audio.currentTime-seconds-soundDelay());
    const silent = Math.max(seconds,current.audio.currentTime) < unheard;
    if (silent) {
      if (off > exact && placed < 4 && !leaping) { placed++; goAfter(seconds+soundDelay()); }
    } else if (off > leapsAfter && performance.now()-leapt > peace) {
      leapt = performance.now();
      goAfter(seconds+soundDelay());
    }
  } else if (Math.abs(current.audio.currentTime-seconds) > farAway) cueOpening(seconds);
}

export function pauseOpening() {
  setPlaying(false);
}

export function continueOpening() {
  // Whoever has switched the music off sees the clip without any. Then the theme of the
  // bridge is still the current track, and it must not start instead.
  const film = current?.index === 0 || current?.index === clipTrack || !!passed;
  if (film) setPlaying(true);
}

export function finishOpening(withMusic) {
  chosen = true;
  const already = passed;
  passed = undefined;
  if (!withMusic) {
    setPlaying(false);
    endFade();
    if (current?.index === 0) current = undefined;
    else current?.volume(level);
    bridge = undefined;
    return;
  }
  if (!already) {
    if (current?.index === 0 && !current.audio.paused) {
      outgoing = current;
      fadeStart = outgoing.audio.currentTime;
    }
    current = bridge && !bridge.audio.error ? bridge : makeTrack(1, 0);
    bridge = undefined;
  }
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
