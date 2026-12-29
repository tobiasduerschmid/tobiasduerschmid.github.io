// The sound of a film comes in up to three recordings that begin together: the voices, the music and the sound effects. All go
// through the game's mixer, so the audio settings hold for each of them; there the effects belong to the music. The voices are the
// clock of the pictures, and the others keep to them.
import { music, prepareMixer, voices } from './mixer.mjs';

// Media clocks can update in steps. Measure sustained drift in seconds of
// dialogue, limiting how much a single missed picture can count towards it.
const astray = .06, grace = .75, longestStep = .125;
// Milliseconds that the beginning waits for the music. After that the voices begin, and the music joins them when it is there.
const longest = 3000;

/**
 * SPOKEN, SCORE and EFFECTS are audio elements. Without its music or its effects a film goes on, without its voices it cannot. A film can have no effects. STOPPED is told when somebody else has paused the voices.
 */
export function createFilmSound(spoken, score, effects, stopped) {
  let connected = false, sounds = false, waiting = false, musicAt, effectsAt, musicLevel = 1, effectsLevel = 1;
  const drift = new Map();
  /** The recordings that keep to the voices. */
  const others = () => [score, effects].filter(one => one.hasAttribute('src'));

  // A film can say for each of its moments how loud its music is, and in how many seconds it gets there.
  const setMusic = () => typeof musicLevel === 'function' ? musicAt(...musicLevel(spoken.currentTime)) : musicAt(musicLevel);
  // After an expensive draw the browser may refresh one clock before the
  // others. Seek only on repeated evidence in the same direction.
  function drifting(one, now) {
    const delta = one.currentTime-now;
    if (Math.abs(delta) <= astray) {
      drift.delete(one);
      return false;
    }
    const previous = drift.get(one), direction = Math.sign(delta);
    if (!previous || previous.direction !== direction || now < previous.last) {
      drift.set(one, { direction, last:now, elapsed:0 });
      return false;
    }
    previous.elapsed += Math.min(longestStep, now-previous.last);
    previous.last = now;
    return previous.elapsed >= grace;
  }
  function join(one) {
    drift.delete(one);
    // A shorter track must stay silent at the end. Calling play on an
    // ended media element can restart it at the beginning.
    if (spoken.paused || waiting || one.error || spoken.currentTime >= one.duration) return;
    if (one.ended && one.duration-spoken.currentTime <= astray) return;
    if (Math.abs(one.currentTime-spoken.currentTime) > astray) one.currentTime = spoken.currentTime;
    one.play().catch(() => { /* It tries again as soon as it has loaded something. */ });
  }
  for (const event of ['pause', 'waiting']) spoken.addEventListener(event, () => {
    // Buffering freezes the voice clock even though paused is still false.
    drift.clear();
    if (event === 'waiting') waiting = true;
    for (const one of others()) {
      one.pause();
      // It stopped a moment later. While it stands still nobody hears that it is put right.
      if (spoken.paused && one.readyState && one.currentTime !== spoken.currentTime) one.currentTime = spoken.currentTime;
    }
  });
  // A headset, a key of the keyboard or a phone call can stop the voices as well.
  spoken.addEventListener('pause', () => { if (sounds && spoken.paused && !spoken.ended) stopped(); });
  spoken.addEventListener('playing', () => {
    waiting = false;
    for (const one of others()) if (one.paused) join(one);
  });
  for (const one of [score, effects]) one.addEventListener('canplay', () => { if (one.paused) join(one); });

  return {
    get paused() { return spoken.paused; },
    get time() { return spoken.currentTime; },
    set time(seconds) {
      drift.clear();
      for (const one of [spoken, ...others()]) one.currentTime = seconds;
    },
    /** What the student wants to hear: the voices, and the music with the effects. */
    connect(wanted) {
      if (!connected) {
        connected = true;
        voices.connect(spoken);
        musicAt = music.connect(score);
        effectsAt = music.connect(effects);
      }
      spoken.muted = !wanted.voices;
      score.muted = effects.muted = !wanted.music;
      setMusic();
      effectsAt(effectsLevel);
    },
    load(film) {
      drift.clear();
      waiting = false;
      // The first picture comes first. Both recordings together are larger than everything that it needs.
      for (const one of [spoken, score, effects]) one.preload = 'metadata';
      spoken.src = film.sound;
      if (film.music) score.src = film.music;
      if (film.effects) effects.src = film.effects;
      musicLevel = film.musicLevel ?? 1;
      effectsLevel = film.effectsLevel ?? 1;
    },
    /** From now on the recordings may use the connection. */
    fetch() {
      // Opening the audio device can take a whole dim of the counting
      // star. Prepare it under the cover. Only Play connects the tracks.
      if (!connected) prepareMixer();
      for (const one of [spoken, ...others()]) one.preload = 'auto';
    },
    /** Once more, after a file could not be loaded. */
    reload() {
      for (const one of [spoken, ...others()]) if (one.error || one.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
        const reached = spoken.currentTime;
        one.load();
        one.currentTime = reached;
      }
    },
    unload() {
      for (const one of [spoken, ...others()]) {
        one.removeAttribute('src');
        one.load();
      }
    },
    /** Asks the browser whether the film may be heard. Browsers only let a sound begin right after a click, and loading takes longer than that, so the click starts all without a sound. */
    async allow() {
      const [begins, ...joins] = [spoken, ...others()].map(one => {
        const playing = one.play();
        one.pause();
        return playing;
      });
      for (const one of joins) one.catch(() => {});
      try { await begins; }
      catch (error) { return error.name !== 'NotAllowedError'; }
      return true;
    },
    /** Resolves when the music can play from here, when it cannot come, or when it has taken too long. */
    musicReady() {
      if (!score.hasAttribute('src') || score.error || score.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();
      return new Promise(resolve => {
        for (const event of ['canplay', 'error']) score.addEventListener(event, resolve, { once:true });
        setTimeout(resolve, longest);
      });
    },
    play() {
      sounds = true;
      const playing = spoken.play();
      others().forEach(join);
      return playing;
    },
    pause() {
      sounds = false;
      spoken.pause();
    },
    /** To be called for every picture. */
    keepTogether() {
      setMusic();
      if (spoken.seeking || spoken.paused || waiting) return;
      const now = spoken.currentTime;
      for (const one of others()) {
        if (now >= one.duration && !one.paused) one.pause();
        if (one.seeking || one.error || now >= one.duration) {
          drift.delete(one);
          continue;
        }
        if (one.paused && !one.ended && one.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) { join(one); continue; }
        if (drifting(one, now)) join(one);
      }
    },
  };
}
