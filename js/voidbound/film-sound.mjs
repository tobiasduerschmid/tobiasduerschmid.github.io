// The sound of a film comes in two recordings that begin together: the voices and the music. Both go through the game's
// mixer, so the audio settings hold for each of them. The voices are the clock of the pictures, and the music keeps to them.
import { music, voices } from './mixer.mjs';

// Seconds that the music may stray, and for how many pictures in a row, before it is put right. That leaves a small gap in it.
// Safari renews the times of the two recordings only a few times a second, so a single picture says little.
const astray = .06, often = 45;
// Milliseconds that the beginning waits for the music. After that the voices begin, and the music joins them when it is there.
const longest = 3000;

/** SPOKEN and SCORE are audio elements. Without its music a film goes on, without its voices it cannot. STOPPED is told when somebody else has paused the voices. */
export function createFilmSound(spoken, score, stopped) {
  let connected = false, strays = 0, sounds = false;

  function join() {
    strays = 0;
    if (spoken.paused || score.error) return;
    if (Math.abs(score.currentTime-spoken.currentTime) > astray) score.currentTime = spoken.currentTime;
    score.play().catch(() => { /* It tries again as soon as it has loaded something. */ });
  }
  for (const event of ['pause', 'waiting']) spoken.addEventListener(event, () => {
    score.pause();
    // It stopped a moment later. While it stands still nobody hears that it is put right.
    if (spoken.paused && score.readyState && score.currentTime !== spoken.currentTime) score.currentTime = spoken.currentTime;
  });
  // A headset, a key of the keyboard or a phone call can stop the voices as well.
  spoken.addEventListener('pause', () => { if (sounds && spoken.paused && !spoken.ended) stopped(); });
  spoken.addEventListener('playing', () => { if (score.paused) join(); });
  score.addEventListener('canplay', () => { if (score.paused) join(); });

  return {
    get paused() { return spoken.paused; },
    get time() { return spoken.currentTime; },
    set time(seconds) { for (const one of [spoken, score]) one.currentTime = seconds; },
    /** Which of the two the student wants to hear. */
    connect(wanted) {
      if (!connected) {
        connected = true;
        voices.connect(spoken);
        music.connect(score);
      }
      spoken.muted = !wanted.voices;
      score.muted = !wanted.music;
    },
    load(film) {
      // The first picture comes first. Both recordings together are larger than everything that it needs.
      for (const one of [spoken, score]) one.preload = 'metadata';
      spoken.src = film.sound;
      score.src = film.music;
    },
    /** From now on the recordings may use the connection. */
    fetch() { for (const one of [spoken, score]) one.preload = 'auto'; },
    /** Once more, after a file could not be loaded. */
    reload() {
      for (const one of [spoken, score]) if (one.error || one.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
        const reached = spoken.currentTime;
        one.load();
        one.currentTime = reached;
      }
    },
    unload() {
      for (const one of [spoken, score]) {
        one.removeAttribute('src');
        one.load();
      }
    },
    /** Asks the browser whether the film may be heard. Browsers only let a sound begin right after a click, and loading takes longer than that, so the click starts both without a sound. */
    async allow() {
      const [begins, joins] = [spoken, score].map(one => {
        const playing = one.play();
        one.pause();
        return playing;
      });
      joins.catch(() => {});
      try { await begins; }
      catch (error) { return error.name !== 'NotAllowedError'; }
      return true;
    },
    /** Resolves when the music can play from here, when it cannot come, or when it has taken too long. */
    musicReady() {
      if (score.error || score.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();
      return new Promise(resolve => {
        for (const event of ['canplay', 'error']) score.addEventListener(event, resolve, { once:true });
        setTimeout(resolve, longest);
      });
    },
    play() {
      sounds = true;
      const playing = spoken.play();
      join();
      return playing;
    },
    pause() {
      sounds = false;
      spoken.pause();
    },
    /** To be called for every picture. */
    keepTogether() {
      if (score.seeking || spoken.seeking) return;
      if (score.paused && !score.ended && score.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return join();
      strays = Math.abs(score.currentTime-spoken.currentTime) > astray ? strays+1 : 0;
      if (strays > often) join();
    },
  };
}
