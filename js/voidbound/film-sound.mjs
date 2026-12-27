// The sound of a film comes in up to three recordings that begin together: the voices, the music and the sound effects. All go
// through the game's mixer, so the audio settings hold for each of them; there the effects belong to the music. The voices are the
// clock of the pictures, and the others keep to them.
import { music, voices } from './mixer.mjs';

// Seconds that the others may stray, and for how many pictures in a row, before it is put right. That leaves a small gap in it.
// Safari renews the times of the two recordings only a few times a second, so a single picture says little.
const astray = .06, often = 45;
// Milliseconds that the beginning waits for the music. After that the voices begin, and the music joins them when it is there.
const longest = 3000;

/**
 * SPOKEN, SCORE and EFFECTS are audio elements. Without its music or its effects a film goes on, without its voices it cannot. A film can have no effects. STOPPED is told when somebody else has paused the voices.
 */
export function createFilmSound(spoken, score, effects, stopped) {
  let connected = false, sounds = false, musicAt, effectsAt, musicLevel = 1, effectsLevel = 1;
  const strays = new Map();
  /** The recordings that keep to the voices. */
  const others = () => [score, effects].filter(one => one.hasAttribute('src'));

  // A film can say for each of its moments how loud its music is, and in how many seconds it gets there.
  const setMusic = () => typeof musicLevel === 'function' ? musicAt(...musicLevel(spoken.currentTime)) : musicAt(musicLevel);
  function join(one) {
    strays.set(one, 0);
    if (spoken.paused || one.error) return;
    if (Math.abs(one.currentTime-spoken.currentTime) > astray) one.currentTime = spoken.currentTime;
    one.play().catch(() => { /* It tries again as soon as it has loaded something. */ });
  }
  for (const event of ['pause', 'waiting']) spoken.addEventListener(event, () => {
    for (const one of others()) {
      one.pause();
      // It stopped a moment later. While it stands still nobody hears that it is put right.
      if (spoken.paused && one.readyState && one.currentTime !== spoken.currentTime) one.currentTime = spoken.currentTime;
    }
  });
  // A headset, a key of the keyboard or a phone call can stop the voices as well.
  spoken.addEventListener('pause', () => { if (sounds && spoken.paused && !spoken.ended) stopped(); });
  spoken.addEventListener('playing', () => { for (const one of others()) if (one.paused) join(one); });
  for (const one of [score, effects]) one.addEventListener('canplay', () => { if (one.paused) join(one); });

  return {
    get paused() { return spoken.paused; },
    get time() { return spoken.currentTime; },
    set time(seconds) { for (const one of [spoken, ...others()]) one.currentTime = seconds; },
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
      // The first picture comes first. Both recordings together are larger than everything that it needs.
      for (const one of [spoken, score, effects]) one.preload = 'metadata';
      spoken.src = film.sound;
      if (film.music) score.src = film.music;
      if (film.effects) effects.src = film.effects;
      musicLevel = film.musicLevel ?? 1;
      effectsLevel = film.effectsLevel ?? 1;
    },
    /** From now on the recordings may use the connection. */
    fetch() { for (const one of [spoken, ...others()]) one.preload = 'auto'; },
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
      if (spoken.seeking) return;
      for (const one of others()) {
        if (one.seeking) continue;
        if (one.paused && !one.ended && one.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) { join(one); continue; }
        strays.set(one, Math.abs(one.currentTime-spoken.currentTime) > astray ? (strays.get(one) ?? 0)+1 : 0);
        if (strays.get(one) > often) join(one);
      }
    },
  };
}
