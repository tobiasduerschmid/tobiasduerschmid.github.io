import { eyeTrack } from '../stakeholder-interview/portrait-eyes.mjs';

// The upper lid follows a vertical saccade over the next few frames.
// Sample the same fixation plan in the past so seeks need no warm-up.
export function lidFollow(eyes, time, down) {
  return .22*down+.5*eyes(time-.037).down+.28*eyes(time-.083).down;
}

// For the flight deck and engineering shots each mark is a stationary
// instrument. The eyes stay on it until the next cue and look around on it
// in tiny leaps, so a held look is not a stare. Blinks stay authored.
export function channelGaze(blocking,{ seed = 0, explore = 1 } = {}) {
  const eyes = eyeTrack(time => {
    const { eyes:[look,down] } = blocking(time);
    return { look, down, lock:1 };
  },{ seed, explore });
  return time => {
    const { look, down } = eyes(time);
    return { look, down, follow:lidFollow(eyes,time,down) };
  };
}
