// The clock of a film whose pictures are drawn for its sound: what one hears right now, in seconds of the film.
import { soundDelay } from './mixer.mjs';

// Seconds that a recording may be off before the clock jumps, and how quickly it makes up for less than that.
const jump = .15, patience = .08;

/**
 * Browsers renew the time of a recording in steps, some of them four times a second. In between the clock runs on by itself,
 * so that pictures move evenly. Wireless headphones play late, and the lips wait for them.
 */
export function createFilmClock(sound, delay = soundDelay) {
  let at = 0, since, shown = 0;
  /** STAMP is the time of the picture that is about to be drawn, as requestAnimationFrame gives it. */
  return function heard(stamp) {
    const reading = sound.currentTime;
    if (sound.paused || sound.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
      // The picture stands where the sound was last heard, unless somebody has moved the sound.
      if (since === undefined || Math.abs(reading-at) > jump) shown = at = reading;
      since = undefined;
      return shown;
    }
    const expected = since === undefined ? reading : at+(stamp-since)/1000*sound.playbackRate, off = reading-expected;
    at = Math.abs(off) > jump ? reading : expected+patience*off;
    since = stamp;
    return shown = Math.max(0, at-delay());
  };
}
